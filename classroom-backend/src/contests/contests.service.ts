import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Logger,
  Inject,
  forwardRef,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateContestDto } from './dto/create-contest.dto';
import { UpdateContestDto } from './dto/update-contest.dto';
import { ExtendContestDto } from './dto/extend-contest.dto';
import { Contest, ContestStatus, ScoringMode, SessionStatus, ActivityAction } from '@prisma/client';
import { ArenaGateway } from '../arena/arena.gateway';
import { ArenaService } from '../arena/arena.service';
import { LogsService } from '../logs/logs.service';

@Injectable()
export class ContestsService implements OnModuleInit {
  private readonly logger = new Logger(ContestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    @Inject(forwardRef(() => ArenaGateway))
    private readonly arenaGateway: ArenaGateway,
    @Inject(forwardRef(() => ArenaService))
    private readonly arenaService: ArenaService,
    private readonly logsService: LogsService,
  ) {}

  onModuleInit() {
    this.logger.log('Starting background contest status scheduler...');
    setInterval(() => {
      this.checkAndHandleContestTransitions().catch(err => {
        this.logger.error(`Error in contest transition scheduler: ${err.message}`);
      });
    }, 10000);
  }

  private readonly creatorSelect = {
    id: true,
    name: true,
    email: true,
    role: true,
  } as const;

  private assertOlympicContestOwner(
    contest: { isOlympic: boolean; createdBy: string },
    userId?: string,
    role?: string,
  ): void {
    if (!contest.isOlympic) return;
    if (!userId || role === 'ADMIN') return;
    if (contest.createdBy !== userId) {
      throw new ForbiddenException('Bạn chỉ có quyền chỉnh sửa hoặc quản trị cuộc thi Olympic do chính mình tạo.');
    }
  }

  private async assertOlympicContestReadAccess(
    contest: { id: string; isOlympic: boolean; createdBy: string },
    userId?: string,
    role?: string,
    userEmail?: string,
  ): Promise<void> {
    if (!contest.isOlympic) return;
    if (!userId || role === 'ADMIN' || contest.createdBy === userId) return;

    const normalizedEmail = (userEmail || '').trim().toLowerCase();
    const perm = await this.prisma.userContestPermission.findFirst({
      where: {
        contestId: contest.id,
        OR: [
          { userId },
          { studentId: userId },
          ...(normalizedEmail ? [{ userEmail: normalizedEmail }] : []),
        ],
      },
      select: { id: true },
    });

    if (!perm) {
      throw new ForbiddenException('Bạn không có quyền truy cập cuộc thi Olympic này.');
    }
  }

  async createContest(createdByUserId: string, dto: CreateContestDto, ipAddress?: string, userAgent?: string): Promise<Contest> {
    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);

    if (start >= end) {
      throw new BadRequestException('Thời gian bắt đầu phải nhỏ hơn thời gian kết thúc.');
    }

    const existing = await this.prisma.contest.findFirst({
      where: { title: dto.title },
    });
    if (existing) {
      throw new ConflictException(`Cuộc thi với tiêu đề "${dto.title}" đã tồn tại.`);
    }

    const contest = await this.prisma.contest.create({
      data: {
        title: dto.title,
        description: dto.description || null,
        startTime: start,
        endTime: end,
        scoringMode: dto.scoringMode,
        createdBy: createdByUserId,
        status: ContestStatus.PENDING,
        isOlympic: dto.isOlympic ?? false,
        joinPassword: dto.joinPassword || null,
      },
      include: {
        creator: {
          select: this.creatorSelect,
        },
      },
    });

    const user = await this.prisma.user.findUnique({ where: { id: createdByUserId } });
    if (user) {
      await this.logsService.createAuditLog({
        userId: user.id,
        actorEmail: user.email,
        actorName: user.name,
        actorRole: user.role,
        action: 'CREATE_CONTEST',
        entity: 'CONTEST',
        entityId: contest.id,
        ipAddress,
        userAgent,
        details: `Tạo cuộc thi mới: "${contest.title}"`,
      });
    }

    this.logger.log(`Contest "${contest.title}" (ID: ${contest.id}) created by User ID: ${createdByUserId}`);
    return contest;
  }

  async getContests(params: {
    search?: string;
    status?: ContestStatus;
    scoringMode?: ScoringMode;
    skip?: number;
    take?: number;
    userId?: string;
    role?: string;
    userEmail?: string;
  }): Promise<{ data: Contest[]; total: number }> {
    const { search, status, scoringMode, skip = 0, take = 1000, userId, role, userEmail } = params;
    const andConditions: any[] = [];

    if (search) {
      andConditions.push({
        OR: [
          { title: { contains: search } },
          { description: { contains: search } },
          { creator: { name: { contains: search } } },
        ],
      });
    }

    if (status) {
      andConditions.push({ status });
    }

    if (scoringMode) {
      andConditions.push({ scoringMode });
    }

    if (userId && role && role !== 'ADMIN') {
      const normalizedEmail = (userEmail || '').trim().toLowerCase();
      const permitted = await this.prisma.userContestPermission.findMany({
        where: {
          OR: [
            { userId },
            { studentId: userId },
            ...(normalizedEmail ? [{ userEmail: normalizedEmail }] : []),
          ],
        },
        select: { contestId: true },
      });
      const permittedContestIds = Array.from(new Set(permitted.map(p => p.contestId)));

      andConditions.push({
        OR: [
          { isOlympic: false },
          { isOlympic: true, createdBy: userId },
          ...(permittedContestIds.length > 0 ? [{ isOlympic: true, id: { in: permittedContestIds } }] : []),
        ],
      });
    }

    const where: any = andConditions.length > 0 ? { AND: andConditions } : {};

    const [data, total] = await Promise.all([
      this.prisma.contest.findMany({
        where,
        skip,
        take,
        orderBy: { startTime: 'desc' },
        include: {
          creator: {
            select: this.creatorSelect,
          },
        },
      }),
      this.prisma.contest.count({ where }),
    ]);

    return { data, total };
  }

  async getContestById(id: string, userId?: string, role?: string, userEmail?: string): Promise<Contest> {
    const contest = await this.prisma.contest.findUnique({
      where: { id },
      include: {
        creator: {
          select: this.creatorSelect,
        },
        problems: {
          orderBy: { orderIndex: 'asc' },
        },
      },
    });

    if (!contest) {
      throw new NotFoundException('Cuộc thi không tồn tại trên hệ thống.');
    }

    await this.assertOlympicContestReadAccess(contest, userId, role, userEmail);

    return contest;
  }

  async updateContest(id: string, dto: UpdateContestDto, updaterId?: string, ipAddress?: string, userAgent?: string, updaterRole?: string): Promise<Contest> {
    const contest = await this.getContestById(id, updaterId, updaterRole);
    this.assertOlympicContestOwner(contest, updaterId, updaterRole);

    if (dto.isOlympic && !contest.isOlympic) {
      this.assertOlympicContestOwner({ isOlympic: true, createdBy: contest.createdBy }, updaterId, updaterRole);
    }

    const start = dto.startTime ? new Date(dto.startTime) : contest.startTime;
    const end = dto.endTime ? new Date(dto.endTime) : contest.endTime;

    if (start >= end) {
      throw new BadRequestException('Thời gian bắt đầu phải nhỏ hơn thời gian kết thúc.');
    }

    if (dto.status && dto.status !== contest.status) {
      if (contest.status === ContestStatus.COMPLETED) {
        throw new BadRequestException('Không thể thay đổi trạng thái của cuộc thi đã kết thúc.');
      }
    }

    const updated = await this.prisma.contest.update({
      where: { id },
      data: {
        title: dto.title !== undefined ? dto.title : contest.title,
        description: dto.description !== undefined ? dto.description : contest.description,
        startTime: start,
        endTime: end,
        scoringMode: dto.scoringMode !== undefined ? dto.scoringMode : contest.scoringMode,
        status: dto.status !== undefined ? dto.status : contest.status,
        isOlympic: dto.isOlympic !== undefined ? dto.isOlympic : contest.isOlympic,
        joinPassword: dto.joinPassword !== undefined ? (dto.joinPassword || null) : contest.joinPassword,
      },
      include: {
        creator: {
          select: this.creatorSelect,
        },
      },
    });

    await this.redisService.set(`contest:metadata:${id}`, JSON.stringify(updated), 86400);

    if (updaterId) {
      const user = await this.prisma.user.findUnique({ where: { id: updaterId } });
      if (user) {
        await this.logsService.createAuditLog({
          userId: user.id,
          actorEmail: user.email,
          actorName: user.name,
          actorRole: user.role,
          action: 'EDIT_CONTEST',
          entity: 'CONTEST',
          entityId: updated.id,
          ipAddress,
          userAgent,
          details: `Cập nhật cuộc thi "${contest.title}"`,
        });
      }
    }

    this.logger.log(`Contest ID: ${id} updated successfully.`);
    return updated;
  }

  async deleteContest(id: string, deleterId?: string, ipAddress?: string, userAgent?: string, deleterRole?: string): Promise<void> {
    const contest = await this.prisma.contest.findUnique({
      where: { id },
    });

    if (!contest) {
      throw new NotFoundException('Cuộc thi không tồn tại trên hệ thống.');
    }

    this.assertOlympicContestOwner(contest, deleterId, deleterRole);

    await this.prisma.contest.delete({
      where: { id },
    });

    await this.redisService.del(`contest:metadata:${id}`);

    if (deleterId) {
      const user = await this.prisma.user.findUnique({ where: { id: deleterId } });
      if (user) {
        await this.logsService.createAuditLog({
          userId: user.id,
          actorEmail: user.email,
          actorName: user.name,
          actorRole: user.role,
          action: 'DELETE_CONTEST',
          entity: 'CONTEST',
          entityId: id,
          ipAddress,
          userAgent,
          details: `Xóa cuộc thi "${contest.title}" (ID: ${id})`,
        });
      }
    }

    this.logger.log(`Contest ID: ${id} deleted successfully.`);
  }

  async activateContest(id: string, updaterId?: string, ipAddress?: string, userAgent?: string, updaterRole?: string): Promise<Contest> {
    const contest = await this.getContestById(id, updaterId, updaterRole);
    this.assertOlympicContestOwner(contest, updaterId, updaterRole);

    if (contest.status !== ContestStatus.PENDING) {
      throw new BadRequestException('Chỉ có thể kích hoạt cuộc thi đang ở trạng thái PENDING.');
    }

    const updated = await this.prisma.contest.update({
      where: { id },
      data: {
        status: ContestStatus.ACTIVE,
      },
      include: {
        creator: {
          select: this.creatorSelect,
        },
      },
    });

    await this.redisService.set(`contest:metadata:${id}`, JSON.stringify(updated), 86400);

    if (updaterId) {
      const user = await this.prisma.user.findUnique({ where: { id: updaterId } });
      if (user) {
        await this.logsService.createAuditLog({
          userId: user.id,
          actorEmail: user.email,
          actorName: user.name,
          actorRole: user.role,
          action: 'ACTIVATE_CONTEST',
          entity: 'CONTEST',
          entityId: id,
          ipAddress,
          userAgent,
          details: `Kích hoạt cuộc thi "${contest.title}" (Trạng thái: ACTIVE)`,
        });
      }
    }

    this.logger.log(`Contest ID: ${id} activated (Status: ACTIVE).`);
    return updated;
  }

  async endContest(id: string, updaterId?: string, ipAddress?: string, userAgent?: string, updaterRole?: string): Promise<Contest> {
    const contest = await this.getContestById(id, updaterId, updaterRole);
    this.assertOlympicContestOwner(contest, updaterId, updaterRole);

    if (contest.status !== ContestStatus.ACTIVE) {
      throw new BadRequestException('Chỉ có thể kết thúc cuộc thi đang ở trạng thái ACTIVE.');
    }

    const now = new Date();
    let updated: Contest;

    await this.prisma.$transaction(async (tx) => {
      updated = await tx.contest.update({
        where: { id },
        data: {
          status: ContestStatus.COMPLETED,
          endTime: now,
        },
      });

      const unsubmittedSessions = await tx.contestSession.findMany({
        where: {
          contestId: id,
          status: { in: [SessionStatus.JOINED, SessionStatus.STARTED] },
        },
      });

      if (unsubmittedSessions.length > 0) {
        const sessionIds = unsubmittedSessions.map(s => s.id);
        await tx.contestSession.updateMany({
          where: { id: { in: sessionIds } },
          data: {
            status: SessionStatus.COMPLETED,
            submittedAt: now,
          },
        });

        for (const session of unsubmittedSessions) {
          await tx.contestActivityLog.create({
            data: {
              sessionId: session.id,
              action: ActivityAction.COMPLETE,
              payload: 'Hệ thống tự động nộp bài khi cuộc thi kết thúc sớm bởi giáo viên.',
            },
          });
          await this.redisService.set(`revoked_jti:${session.jti}`, '1', 21600);
        }
      }
    });

    await this.redisService.set(`contest:metadata:${id}`, JSON.stringify(updated!), 86400);
    
    this.arenaGateway.emitContestEnded(updated!.id, updated!.endTime);

    if (updaterId) {
      const user = await this.prisma.user.findUnique({ where: { id: updaterId } });
      if (user) {
        await this.logsService.createAuditLog({
          userId: user.id,
          actorEmail: user.email,
          actorName: user.name,
          actorRole: user.role,
          action: 'END_CONTEST_EARLY',
          entity: 'CONTEST',
          entityId: id,
          ipAddress,
          userAgent,
          details: `Kết thúc sớm cuộc thi "${contest.title}"`,
        });
      }
    }
    
    this.logger.log(`Contest ID: ${id} completed early by teacher, all student sessions auto-submitted.`);
    return updated!;
  }

  async checkAndHandleContestTransitions() {
    const now = new Date();

    const pendingToActivate = await this.prisma.contest.findMany({
      where: {
        status: ContestStatus.PENDING,
        startTime: { lte: now },
      },
    });

    for (const contest of pendingToActivate) {
      try {
        const updated = await this.prisma.contest.update({
          where: { id: contest.id },
          data: { status: ContestStatus.ACTIVE },
        });
        await this.redisService.set(`contest:metadata:${contest.id}`, JSON.stringify(updated), 86400);
        this.logger.log(`[Auto-Scheduler] Activated Contest: ${contest.title} (ID: ${contest.id})`);
      } catch (e) {
        this.logger.error(`[Auto-Scheduler] Failed to auto-activate contest ${contest.id}: ${e.message}`);
      }
    }

    const activeToComplete = await this.prisma.contest.findMany({
      where: {
        status: ContestStatus.ACTIVE,
        endTime: { lte: now },
      },
    });

    for (const contest of activeToComplete) {
      try {
        let updated: Contest;
        await this.prisma.$transaction(async (tx) => {
          updated = await tx.contest.update({
            where: { id: contest.id },
            data: { status: ContestStatus.COMPLETED },
          });

          const unsubmittedSessions = await tx.contestSession.findMany({
            where: {
              contestId: contest.id,
              status: { in: [SessionStatus.JOINED, SessionStatus.STARTED] },
            },
          });

          if (unsubmittedSessions.length > 0) {
            const sessionIds = unsubmittedSessions.map(s => s.id);
            await tx.contestSession.updateMany({
              where: { id: { in: sessionIds } },
              data: {
                status: SessionStatus.COMPLETED,
                submittedAt: now,
              },
            });

            for (const session of unsubmittedSessions) {
              await tx.contestActivityLog.create({
                data: {
                  sessionId: session.id,
                  action: ActivityAction.COMPLETE,
                  payload: 'Hệ thống tự động nộp bài khi cuộc thi kết thúc.',
                },
              });
              await this.redisService.set(`revoked_jti:${session.jti}`, '1', 21600);
            }
          }
        });

        await this.redisService.set(`contest:metadata:${contest.id}`, JSON.stringify(updated!), 86400);

        this.arenaGateway.emitContestEnded(contest.id, contest.endTime);
        this.logger.log(`[Auto-Scheduler] Auto-completed Contest: ${contest.title} (ID: ${contest.id})`);
      } catch (e) {
        this.logger.error(`[Auto-Scheduler] Failed to auto-complete contest ${contest.id}: ${e.message}`);
      }
    }
  }

  async extendContest(id: string, dto: ExtendContestDto, updaterId?: string, ipAddress?: string, userAgent?: string, updaterRole?: string): Promise<Contest> {
    const contest = await this.getContestById(id, updaterId, updaterRole);
    this.assertOlympicContestOwner(contest, updaterId, updaterRole);

    if (contest.status === ContestStatus.COMPLETED) {
      throw new BadRequestException('Không thể gia hạn cuộc thi đã kết thúc.');
    }

    const newEndTime = new Date(contest.endTime.getTime() + dto.extendMinutes * 60000);

    const updated = await this.prisma.contest.update({
      where: { id },
      data: {
        endTime: newEndTime,
      },
    });

    await this.redisService.set(`contest:metadata:${id}`, JSON.stringify(updated), 86400);
    
    this.arenaGateway.emitContestExtended(updated.id, updated.endTime);

    if (updaterId) {
      const user = await this.prisma.user.findUnique({ where: { id: updaterId } });
      if (user) {
        await this.logsService.createAuditLog({
          userId: user.id,
          actorEmail: user.email,
          actorName: user.name,
          actorRole: user.role,
          action: 'EXTEND_CONTEST',
          entity: 'CONTEST',
          entityId: id,
          ipAddress,
          userAgent,
          details: `Gia hạn cuộc thi "${contest.title}" thêm ${dto.extendMinutes} phút.`,
        });
      }
    }
    
    this.logger.log(`Contest ID: ${id} extended by ${dto.extendMinutes} minutes. New EndTime: ${newEndTime.toISOString()}`);
    return updated;
  }

  async getClassroomSurveillance(contestId: string, userId?: string, role?: string, userEmail?: string): Promise<any[]> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
    });
    if (!contest) {
      throw new NotFoundException('Cuộc thi không tồn tại.');
    }

    await this.assertOlympicContestReadAccess(contest, userId, role, userEmail);

    let uniqueStudents: any[] = [];

    if (contest.isOlympic) {
      const activeSessions = await this.prisma.contestSession.findMany({
        where: { contestId, isVirtual: false },
        include: {
          student: {
            include: {
              avatar: true,
              cccd: true,
            },
          },
        },
      });
      const uniqueStudentsMap = new Map<string, any>();
      for (const s of activeSessions) {
        if (s.student) {
          uniqueStudentsMap.set(s.student.id, s.student);
        }
      }
      uniqueStudents = Array.from(uniqueStudentsMap.values());
    } else {
      const joinCodes = await this.prisma.contestJoinCode.findMany({
        where: { contestId },
        include: {
          student: {
            include: {
              avatar: true,
              cccd: true,
            },
          },
        },
      });

      const uniqueStudentsMap = new Map<string, any>();
      for (const jc of joinCodes) {
        if (jc.student) {
          uniqueStudentsMap.set(jc.student.id, jc.student);
        }
      }
      uniqueStudents = Array.from(uniqueStudentsMap.values());
    }

    const studentGridList: any[] = [];

    const problemsCount = await this.prisma.contestProblem.count({
      where: { contestId },
    });

    const sessions = await this.prisma.contestSession.findMany({
      where: { contestId, isVirtual: false },
    });
    const sessionsMap = new Map(sessions.map(s => [s.studentId, s]));

    const scoreboardRecords = await this.prisma.contestScoreboard.findMany({
      where: { contestId, isVirtual: false },
    });
    const solvedCountsMap = new Map<string, number>();
    const attemptedCountsMap = new Map<string, number>();
    for (const record of scoreboardRecords) {
      if (record.isSolved) {
        const currentSolved = solvedCountsMap.get(record.studentId) || 0;
        solvedCountsMap.set(record.studentId, currentSolved + 1);
      }
      if (record.attemptCount > 0) {
        const currentAttempted = attemptedCountsMap.get(record.studentId) || 0;
        attemptedCountsMap.set(record.studentId, currentAttempted + 1);
      }
    }

    const sessionIds = sessions.map(s => s.id);
    const activityLogs = await this.prisma.contestActivityLog.findMany({
      where: {
        sessionId: { in: sessionIds },
        action: {
          in: [
            'TAB_BLUR',
            'RIGHT_CLICK',
            'DEVTOOLS',
            'SCREENSHOT',
            'FULLSCREEN_EXIT',
            'IDLE',
            'MULTIPLE_TAB',
          ],
        },
      },
    });
    const warningCountsMap = new Map<string, number>();
    for (const log of activityLogs) {
      const current = warningCountsMap.get(log.sessionId) || 0;
      warningCountsMap.set(log.sessionId, current + 1);
    }

    for (const student of uniqueStudents) {
      const session = sessionsMap.get(student.id);

      let isOnline = false;
      if (this.arenaGateway && this.arenaGateway.server) {
        try {
          const sockets = await this.arenaGateway.server.in(`student:${student.id}`).fetchSockets();
          isOnline = sockets && sockets.length > 0;
        } catch (e) {
        }
      }

      studentGridList.push({
        studentId: student.id,
        sessionId: session?.id || null,
        sbd: student.sbd,
        name: student.name,
        class: student.class || 'Lớp mẫu',
        school: student.school || 'Trường mẫu',
        email: student.email || '',
        phone: student.phone || '',
        avatar: student.avatar ? { id: student.avatar.id, url: student.avatar.url } : null,
        cccd: student.cccd ? { id: student.cccd.id, url: student.cccd.url } : null,
        status: isOnline ? 'ONLINE' : 'OFFLINE',
        sessionStatus: session ? session.status : 'JOINED',
        solvedCount: solvedCountsMap.get(student.id) || 0,
        attemptedCount: attemptedCountsMap.get(student.id) || 0,
        totalProblems: problemsCount,
        warningCount: session ? (warningCountsMap.get(session.id) || 0) : 0,
        ipAddress: session?.ipAddress || '',
        userAgent: session?.userAgent || '',
      });
    }

    return studentGridList;
  }

  async exportContestResultsToCsv(contestId: string, userId?: string, role?: string, userEmail?: string): Promise<{ csvContent: Buffer; filename: string }> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
    });
    if (!contest) {
      throw new NotFoundException('Cuộc thi không tồn tại.');
    }

    await this.assertOlympicContestReadAccess(contest, userId, role, userEmail);

    const problems = await this.prisma.contestProblem.findMany({
      where: { contestId },
      orderBy: { orderIndex: 'asc' },
    });

    const scoreboardObj = await this.arenaService.calculateScoreboard(contestId, contest.scoringMode);
    const rankings = scoreboardObj.scoreboard || [];

    const csvRows: string[] = [];
    let header = ['Thứ hạng', 'Số báo danh (SBD)', 'Họ và tên', 'Trường học', 'Lớp học'];

    if (contest.scoringMode === 'ICPC') {
      header.push('Số bài giải đúng', 'Tổng Penalty (phút)');
    } else {
      header.push('Tổng điểm', 'Thời gian đạt được cuối');
    }

    for (let i = 0; i < problems.length; i++) {
      header.push(`Bài ${i + 1}: ${problems[i].title}`);
    }

    csvRows.push(header.map(h => `"${h.replace(/"/g, '""')}"`).join(','));

    for (let index = 0; index < rankings.length; index++) {
      const entry = rankings[index];
      
      const studentDetail = await this.prisma.student.findUnique({
        where: { id: entry.studentId },
      });

      let row = [
        (index + 1).toString(),
        entry.sbd,
        entry.name,
        studentDetail?.school || 'N/A',
        studentDetail?.class || 'N/A',
      ];

      if (contest.scoringMode === 'ICPC') {
        row.push(entry.solvedCount.toString(), entry.totalPenalty.toString());
      } else {
        const lastAchieved = entry.lastAchievedAt ? new Date(entry.lastAchievedAt).toLocaleString('vi-VN') : 'N/A';
        row.push(entry.totalBestScore.toString(), lastAchieved);
      }

      for (const problem of problems) {
        const probStat = entry.problems.find(p => p.id === problem.id);
        if (probStat) {
          if (contest.scoringMode === 'ICPC') {
            const detail = probStat.isSolved 
              ? `Đồng ý (${probStat.penaltyMinutes}m / ${probStat.attemptCount} lần)`
              : `Từ chối (${probStat.attemptCount} lần)`;
            row.push(detail);
          } else {
            const detail = `Điểm: ${probStat.bestScore} (${probStat.attemptCount} lần)`;
            row.push(detail);
          }
        } else {
          row.push('Chưa làm');
        }
      }

      csvRows.push(row.map(r => `"${r.replace(/"/g, '""')}"`).join(','));
    }

    const csvString = csvRows.join('\n');
    
    const bom = Buffer.from([0xef, 0xbb, 0xbf]);
    const csvBuffer = Buffer.concat([bom, Buffer.from(csvString, 'utf-8')]);

    const sanitizedTitle = contest.title.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_');
    const filename = `Ket_qua_${sanitizedTitle}.csv`;

    return {
      csvContent: csvBuffer,
      filename,
    };
  }

  async getContestSubmissions(contestId: string, problemId?: string, userId?: string, role?: string, userEmail?: string): Promise<any[]> {
    if (contestId !== 'public-practice' && userId && role && role !== 'ADMIN') {
      const contest = await this.prisma.contest.findUnique({
        where: { id: contestId },
        select: { id: true, isOlympic: true, createdBy: true },
      });
      if (contest) {
        await this.assertOlympicContestReadAccess(contest, userId, role, userEmail);
      }
    }

    const whereClause: any = contestId === 'public-practice' 
      ? { contestId: null } 
      : { contestId, isVirtual: false };

    if (problemId) {
      whereClause.problemId = problemId;
    }

    return this.prisma.contestSubmission.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: {
        student: {
          select: { id: true, sbd: true, name: true },
        },
        problem: {
          select: { title: true },
        },
        result: true,
      },
    });
  }
}
