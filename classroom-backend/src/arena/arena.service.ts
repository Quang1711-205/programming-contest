import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ArenaGateway } from './arena.gateway';
import { RedisService } from '../redis/redis.service';
import { AuthService } from '../auth/auth.service';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { v4 as uuidv4 } from 'uuid';
import { ContestStatus, SessionStatus, JoinCodeStatus, ActivityAction, SubmissionStatus } from '@prisma/client';
import { SubmitCodeDto } from './dto/submit-code.dto';
import { CompileCodeDto } from './dto/compile-code.dto';
import { ConfigService } from '@nestjs/config';
import { LogsService } from '../logs/logs.service';
import { JudgeService } from './judge.service';
import { SqlJudgeService } from './sql-judge.service';

@Injectable()
export class ArenaService {
  private readonly logger = new Logger(ArenaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
    private readonly logsService: LogsService,
    @InjectQueue('submissions') private readonly submissionsQueue: Queue,
    private readonly judgeService: JudgeService,
    private readonly sqlJudgeService: SqlJudgeService,
    private readonly arenaGateway: ArenaGateway,
  ) {}

  async joinContest(code: string, ipAddress: string): Promise<any> {
    const lockoutKey = `lockout_join:${ipAddress}`;
    const failedAttemptsKey = `failed_join_attempts:${ipAddress}`;

    const isLocked = await this.redisService.get(lockoutKey);
    if (isLocked) {
      throw new HttpException(
        'Bạn đã nhập sai mã dự thi quá 5 lần. Vui lòng thử lại sau 1 giờ.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const codeRecord = await this.prisma.contestJoinCode.findUnique({
      where: { code },
      include: {
        student: {
          include: {
            avatar: true,
            cccd: true,
          },
        },
        contest: true,
      },
    });

    const now = new Date();
    if (!codeRecord || codeRecord.status !== JoinCodeStatus.UNUSED || codeRecord.expiresAt < now) {
      const failedCountStr = await this.redisService.get(failedAttemptsKey);
      let failedCount = failedCountStr ? parseInt(failedCountStr, 10) : 0;
      failedCount += 1;

      if (failedCount >= 5) {
        await this.redisService.set(lockoutKey, '1', 3600);
        await this.redisService.del(failedAttemptsKey);
        this.logger.warn(`IP ${ipAddress} locked out due to multiple failed join attempts.`);
        throw new HttpException(
          'Bạn đã nhập sai mã dự thi quá 5 lần. Vui lòng thử lại sau 1 giờ.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      } else {
        await this.redisService.set(failedAttemptsKey, failedCount.toString(), 900);
        throw new UnauthorizedException('Mã dự thi không hợp lệ hoặc đã hết hạn.');
      }
    }

    const contest = codeRecord.contest;
    if (contest.status === ContestStatus.COMPLETED) {
      throw new BadRequestException('Cuộc thi đã kết thúc. Không thể tham gia.');
    }

    await this.redisService.del(failedAttemptsKey);

    await this.prisma.contestJoinCode.update({
      where: { id: codeRecord.id },
      data: { status: JoinCodeStatus.USED },
    });

    const lobbyToken = await this.authService.signStudentLobbyToken(
      codeRecord.student.id,
      codeRecord.student.email || '',
      contest.id,
    );

    await this.logsService.createAuditLog({
      studentId: codeRecord.student.id,
      actorEmail: codeRecord.student.email || '',
      actorName: codeRecord.student.name,
      actorRole: 'STUDENT',
      action: 'JOIN_LOBBY',
      entity: 'CONTEST',
      entityId: contest.id,
      ipAddress,
      details: `Nhập mã phòng thi vào sảnh chờ cuộc thi "${contest.title}"`,
    });

    this.logger.log(`Student "${codeRecord.student.name}" (SBD: ${codeRecord.student.sbd}) joined Contest Lobby for "${contest.title}" (ID: ${contest.id})`);

    return {
      lobby_token: lobbyToken,
      student: {
        id: codeRecord.student.id,
        sbd: codeRecord.student.sbd,
        name: codeRecord.student.name,
        email: codeRecord.student.email,
        phone: codeRecord.student.phone || '',
        school: codeRecord.student.school,
        class: codeRecord.student.class,
        avatar: codeRecord.student.avatar ? { id: codeRecord.student.avatar.id, url: codeRecord.student.avatar.url } : null,
        cccd: codeRecord.student.cccd ? { id: codeRecord.student.cccd.id, url: codeRecord.student.cccd.url } : null,
      },
      contest: {
        id: contest.id,
        title: contest.title,
        startTime: contest.startTime,
        endTime: contest.endTime,
        status: contest.status,
        scoringMode: contest.scoringMode,
      },
    };
  }

  async startContest(
    studentId: string,
    contestId: string,
    ipAddress: string,
    userAgent: string,
  ): Promise<any> {
    if (!contestId) {
      throw new BadRequestException('Mã cuộc thi không hợp lệ hoặc thiếu trong phiên đăng nhập.');
    }
    if (!studentId) {
      throw new BadRequestException('Mã học sinh không hợp lệ hoặc thiếu trong phiên đăng nhập.');
    }

    const [contest, student] = await Promise.all([
      this.prisma.contest.findUnique({ where: { id: contestId } }),
      this.prisma.student.findUnique({ where: { id: studentId } }),
    ]);

    this.logger.log(`DIAGNOSTIC: contestId=${contestId}, studentId=${studentId}`);
    this.logger.log(`DIAGNOSTIC: contest=${JSON.stringify(contest)}`);
    this.logger.log(`DIAGNOSTIC: student=${JSON.stringify(student)}`);

    if (!contest) {
      throw new NotFoundException('Cuộc thi không tồn tại.');
    }
    if (!student) {
      throw new NotFoundException('Thông tin học sinh không tồn tại trên hệ thống.');
    }

    const existingSession = await this.prisma.contestSession.findUnique({
      where: {
        studentId_contestId_isVirtual: { studentId, contestId, isVirtual: false },
      },
    });

    this.logger.log(`DIAGNOSTIC: existingSession=${JSON.stringify(existingSession)}`);

    if (existingSession) {
      if (contest.status === ContestStatus.COMPLETED && existingSession.status !== SessionStatus.STARTED) {
        throw new BadRequestException('Cuộc thi đã kết thúc. Không thể bắt đầu làm bài.');
      }

      if (
        existingSession.status === SessionStatus.STARTED &&
        existingSession.ipAddress === ipAddress &&
        existingSession.userAgent === userAgent
      ) {
        const ttlSeconds = Math.max(
          7200,
          Math.floor((contest.endTime.getTime() - Date.now()) / 1000) + 7200,
        );

        const sessionToken = await this.authService.signStudentSessionToken(
          studentId,
          student.email || '',
          contestId,
          existingSession.jti,
          ttlSeconds,
        );

        await this.logsService.createAuditLog({
          studentId,
          actorEmail: student.email || '',
          actorName: student.name,
          actorRole: 'STUDENT',
          action: 'RECOVER_SESSION',
          entity: 'CONTEST',
          entityId: contestId,
          ipAddress,
          userAgent,
          details: `Khôi phục phiên làm bài thi kỳ thi "${contest.title}"`,
        });

        this.logger.log(`Student ID: ${studentId} reloaded and recovered session for Contest ID: ${contestId}`);
        return {
          session_token: sessionToken,
          sessionId: existingSession.id,
        };
      }

      if (existingSession.status === SessionStatus.STARTED) {
        await this.prisma.contestActivityLog.create({
          data: {
            sessionId: existingSession.id,
            action: ActivityAction.MULTIPLE_TAB,
            payload: `Phát hiện truy cập bất thường. IP cũ: ${existingSession.ipAddress}, IP mới: ${ipAddress}. UA cũ: ${existingSession.userAgent}, UA mới: ${userAgent}`,
          },
        });

        this.logger.warn(`Multiple tabs / illegal access detected for student ID: ${studentId} on contest ID: ${contestId}`);
        throw new ForbiddenException(
          'Phát hiện tài khoản đang được đăng nhập hoặc có tab thi khác đang hoạt động trên hệ thống.',
        );
      }

      if (existingSession.status === SessionStatus.COMPLETED) {
        throw new BadRequestException('Bạn đã nộp bài và kết thúc cuộc thi này.');
      }

      if (existingSession.status === SessionStatus.EXPIRED) {
        throw new BadRequestException('Phiên làm bài thi của bạn đã hết hạn.');
      }
    }

    if (contest.status !== ContestStatus.ACTIVE) {
      throw new BadRequestException('Cuộc thi chưa bắt đầu hoặc đã kết thúc.');
    }

    const sessionId = uuidv4();
    const sessionJti = uuidv4();

    await this.prisma.$transaction(async (tx) => {
      await tx.contestSession.create({
        data: {
          id: sessionId,
          jti: sessionJti,
          studentId,
          contestId,
          ipAddress,
          userAgent,
          status: SessionStatus.STARTED,
          startedAt: new Date(),
        },
      });

      await tx.contestActivityLog.create({
        data: {
          sessionId,
          action: ActivityAction.START,
          payload: `Bắt đầu làm bài thi từ IP: ${ipAddress}`,
        },
      });
    });

    const ttlSeconds = Math.max(
      7200,
      Math.floor((contest.endTime.getTime() - Date.now()) / 1000) + 7200,
    );

    const sessionToken = await this.authService.signStudentSessionToken(
      studentId,
      student.email || '',
      contestId,
      sessionJti,
      ttlSeconds,
    );

    await this.logsService.createAuditLog({
      studentId,
      actorEmail: student.email || '',
      actorName: student.name,
      actorRole: 'STUDENT',
      action: 'START_CONTEST',
      entity: 'CONTEST',
      entityId: contestId,
      ipAddress,
      userAgent,
      details: `Bắt đầu làm bài thi kỳ thi "${contest.title}"`,
    });

    this.logger.log(`Student "${student.name}" (SBD: ${student.sbd}) started Contest ID: ${contestId}. Session ID: ${sessionId}`);

    return {
      session_token: sessionToken,
      sessionId: sessionId,
    };
  }

  async submitCode(
    studentId: string,
    jti: string | null | undefined,
    dto: SubmitCodeDto,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<any> {
    const { problemId, code, language, durationSeconds } = dto;

    const session = jti
      ? await this.prisma.contestSession.findUnique({
          where: { jti },
          include: { contest: true },
        })
      : null;

    if (!session) {
      let problem = await this.prisma.contestProblem.findUnique({
        where: { id: problemId },
      });
      if (!problem) {
        const aiExercise = await this.prisma.aiInsertedExercise.findUnique({
          where: { id: problemId },
        });

        if (aiExercise) {
          const lesson = await this.prisma.lesson.findUnique({
            where: { id: aiExercise.lessonId },
            include: { topic: true },
          });

          problem = await this.prisma.contestProblem.upsert({
            where: { id: aiExercise.id },
            create: {
              id: aiExercise.id,
              title: aiExercise.title,
              description: aiExercise.description,
              category: aiExercise.knowledgeTag || 'Basic Code',
              subtopic: aiExercise.knowledgeTag || 'Basic Code',
              problemType: 'ALGORITHM',
              timeLimitMs: 1000,
              memoryLimitMb: 256,
              lessonId: aiExercise.lessonId,
              topicId: lesson?.topicId || null,
              subjectId: lesson?.topic?.subjectId || 'bd6039a8-2b0d-40dd-8957-a8688718ca55',
            },
            update: {
              title: aiExercise.title,
              description: aiExercise.description,
            },
          });

          const existingTestCase = await this.prisma.contestTestCase.findFirst({
            where: { problemId: aiExercise.id },
          });
          if (!existingTestCase) {
            await this.prisma.contestTestCase.create({
              data: {
                problemId: aiExercise.id,
                input: aiExercise.sampleInput || '10 20',
                expectedOutput: aiExercise.sampleOutput || '20 10',
                isSample: true,
              },
            });
          }
        } else {
          const bankProblem = await this.prisma.remedialProblemBank.findUnique({
            where: { id: problemId },
          });

          if (!bankProblem) {
            throw new NotFoundException('Bài toán không tồn tại.');
          }

          problem = await this.prisma.contestProblem.upsert({
            where: { id: bankProblem.id },
            create: {
              id: bankProblem.id,
              title: bankProblem.title,
              description: bankProblem.description,
              category: bankProblem.skillTag,
              subtopic: bankProblem.skillTag,
              problemType: (bankProblem.problemType as any) || 'ALGORITHM',
              timeLimitMs: bankProblem.timeLimitMs || 1000,
              memoryLimitMb: bankProblem.memoryLimitMb || 256,
              subjectId: bankProblem.subjectId,
            },
            update: {
              title: bankProblem.title,
              description: bankProblem.description,
            },
          });

          const existingTestCase = await this.prisma.contestTestCase.findFirst({
            where: { problemId: bankProblem.id },
          });

          if (!existingTestCase) {
            let tcList: any[] = [];
            if (bankProblem.testCasesJson) {
              try {
                tcList = JSON.parse(bankProblem.testCasesJson);
              } catch {}
            }
            if (tcList.length > 0) {
              for (const tc of tcList) {
                await this.prisma.contestTestCase.create({
                  data: {
                    problemId: bankProblem.id,
                    input: tc.input || '',
                    expectedOutput: tc.expectedOutput || tc.output || '',
                    isSample: Boolean(tc.isSample),
                  },
                });
              }
            } else if (bankProblem.sampleInput || bankProblem.sampleOutput) {
              await this.prisma.contestTestCase.create({
                data: {
                  problemId: bankProblem.id,
                  input: bankProblem.sampleInput || '',
                  expectedOutput: bankProblem.sampleOutput || '',
                  isSample: true,
                },
              });
            }
          }
        }
      } else if (problem.contestId !== null) {
        throw new ForbiddenException('Bài toán này thuộc về một kỳ thi. Bạn phải tham gia kỳ thi để nộp bài.');
      }

      if (problem && problem.groupId !== null) {
        const membership = await this.prisma.groupMember.findUnique({
          where: {
            groupId_studentId: {
              groupId: problem.groupId,
              studentId,
            },
          },
        });
        if (!membership) {
          throw new ForbiddenException('Bạn không thuộc nhóm/tổ chức chứa bài tập này.');
        }
      }

      const cooldownKey = `submission_cooldown:${studentId}`;
      const onCooldown = await this.redisService.get(cooldownKey);
      if (onCooldown) {
        throw new HttpException(
          'Bạn phải đợi 10 giây giữa các lần nộp bài.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      await this.redisService.set(cooldownKey, '1', 10);

      const submissionId = uuidv4();
      const submission = await this.prisma.contestSubmission.create({
        data: {
          id: submissionId,
          contestId: null,
          problemId,
          studentId,
          code,
          language,
          status: SubmissionStatus.PENDING,
          isVirtual: false,
          durationSeconds: typeof durationSeconds === 'number' && durationSeconds > 0 ? durationSeconds : null,
        },
      });

      await this.submissionsQueue.add('evaluate', {
        submissionId: submission.id,
        code,
        language,
        problemId,
        scoringMode: 'IOI',
        durationSeconds,
        groupId: dto.groupId || problem?.groupId || null,
      });

      const student = await this.prisma.student.findUnique({ where: { id: studentId } });
      await this.logsService.createAuditLog({
        studentId,
        actorEmail: student?.email || student?.username || '',
        actorName: student?.name || 'Học sinh',
        actorRole: 'STUDENT',
        action: 'SUBMIT_PRACTICE_CODE',
        entity: 'SUBMISSION',
        entityId: submission.id,
        ipAddress,
        userAgent,
        details: code,
      });

      this.logger.log(`Public practice submission ${submission.id} queued for student ${studentId} on problem ${problemId}`);
      return {
        success: true,
        submissionId: submission.id,
        status: 'PENDING',
      };
    }

    if (session.studentId !== studentId || session.status !== SessionStatus.STARTED) {
      if (session.status === SessionStatus.COMPLETED) {
        throw new BadRequestException('Bạn đã nộp bài và kết thúc cuộc thi này.');
      }
      throw new BadRequestException('Phiên làm bài thi của bạn không hợp lệ hoặc đã hết hạn.');
    }

    const isBlacklisted = await this.redisService.get(`revoked_jti:${jti}`);
    if (isBlacklisted) {
      throw new BadRequestException('Phiên làm bài thi của bạn đã hết hạn.');
    }

    const contest = session.contest;
    const contestId = contest.id;

    if (session.isVirtual) {
      const virtualDurationMs = contest.endTime.getTime() - contest.startTime.getTime();
      const virtualEndTime = new Date(session.joinedAt.getTime() + virtualDurationMs);
      if (new Date() > virtualEndTime) {
        throw new ForbiddenException('Phiên thi ảo của bạn đã kết thúc. Không thể nộp bài.');
      }
    } else {
      if (new Date() > contest.endTime) {
        throw new ForbiddenException('Cuộc thi đã kết thúc. Không thể nộp bài.');
      }
    }

    const cooldownKey = `submission_cooldown:${studentId}`;
    const onCooldown = await this.redisService.get(cooldownKey);
    if (onCooldown) {
      throw new HttpException(
        'Bạn phải đợi 10 giây giữa các lần nộp bài.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.redisService.set(cooldownKey, '1', 10);

    if (!session.isVirtual) {
      const existingScoreboard = await this.prisma.contestScoreboard.findUnique({
        where: {
          contestId_studentId_problemId_isVirtual: {
            contestId,
            studentId,
            problemId,
            isVirtual: false,
          },
        },
      });

      if (existingScoreboard && existingScoreboard.isSolved && existingScoreboard.bestScore === 100) {
        throw new ForbiddenException('Bài toán này đã được giải quyết hoàn toàn với điểm số tối đa.');
      }
    }

    const submissionId = uuidv4();
    const submission = await this.prisma.contestSubmission.create({
      data: {
        id: submissionId,
        contestId,
        problemId,
        studentId,
        code,
        language,
        status: SubmissionStatus.PENDING,
        isVirtual: session.isVirtual,
        durationSeconds: typeof durationSeconds === 'number' && durationSeconds > 0 ? durationSeconds : null,
      },
    });

    await this.logsService.createActivityLog({
      sessionId: session.id,
      action: ActivityAction.SUBMIT,
      payload: `Nộp bài cho Problem ID: ${problemId}, Language: ${language}${session.isVirtual ? ' (Thi ảo)' : ''}`,
    });

    await this.submissionsQueue.add('evaluate', {
      submissionId: submission.id,
      code,
      language,
      problemId,
      scoringMode: contest.scoringMode,
      durationSeconds,
    });

    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    await this.logsService.createAuditLog({
      studentId,
      actorEmail: student?.email || student?.username || '',
      actorName: student?.name || 'Học sinh',
      actorRole: 'STUDENT',
      action: 'SUBMIT_CODE',
      entity: 'SUBMISSION',
      entityId: submission.id,
      ipAddress,
      userAgent,
      details: code,
    });

    this.logger.log(`Submission ${submission.id} queued for student ${studentId} on problem ${problemId}`);
    return {
      success: true,
      submissionId: submission.id,
      status: 'PENDING',
    };
  }

  async compileCode(
    studentId: string,
    jti: string | null | undefined,
    dto: CompileCodeDto,
  ): Promise<any> {
    if (jti) {
      const session = await this.prisma.contestSession.findUnique({
        where: { jti },
      });
      if (session && session.status !== SessionStatus.STARTED) {
        throw new ForbiddenException('Phiên làm bài thi của bạn không hợp lệ hoặc đã kết thúc.');
      }
    }

    const cooldownKey = `compile_cooldown:${studentId}`;
    const onCooldown = await this.redisService.get(cooldownKey);
    if (onCooldown) {
      throw new HttpException(
        'Bạn phải đợi 3 giây giữa các lần chạy thử.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.redisService.set(cooldownKey, '1', 3);

    try {
      const compileResult = await this.judgeService.compile(
        dto.code,
        dto.language,
        dto.input,
        5000,
      );

      if (compileResult.error === 'COMPILATION_ERROR') {
        return {
          success: false,
          error: 'COMPILATION_ERROR',
          stderr: compileResult.stderr,
          stdout: compileResult.stdout,
          time: compileResult.time,
          memory: compileResult.memory,
        };
      }

      if (compileResult.error === 'TIME_LIMIT_EXCEEDED') {
        return {
          success: false,
          error: 'TIME_LIMIT_EXCEEDED',
          stderr: 'Chương trình chạy quá thời gian cho phép (5000ms). Thuật toán có thể bị lặp vô hạn hoặc có độ phức tạp thời gian quá lớn.',
          stdout: compileResult.stdout || '',
          time: compileResult.time,
          memory: compileResult.memory,
        };
      }

      if (compileResult.error === 'OUTPUT_LIMIT_EXCEEDED') {
        return {
          success: false,
          error: 'OUTPUT_LIMIT_EXCEEDED',
          stderr: 'Chương trình in ra quá nhiều dữ liệu (vượt 64KB). Kiểm tra lại thuật toán: có thể đang in trong vòng lặp vô hạn.',
          stdout: compileResult.stdout || '',
          time: compileResult.time,
          memory: compileResult.memory,
        };
      }

      return {
        success: true,
        ...compileResult,
      };
    } catch (err) {
      this.logger.error(`Local compile error: ${err.message}`);
      throw new HttpException(
        'Lỗi biên dịch nội bộ. Vui lòng thử lại sau.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async runSqlQuery(problemId: string, studentQuery: string, sqlInitScript?: string): Promise<any> {
    let initScript = sqlInitScript || '';

    if (!initScript && problemId) {
      const problem = await this.prisma.contestProblem.findUnique({
        where: { id: problemId },
      });
      if (problem) {
        initScript = problem.sqlInitScript || '';
        if (!initScript) {
          const testCases = await this.prisma.contestTestCase.findMany({
            where: { problemId },
          });
          if (testCases.length > 0) {
            initScript = testCases[0].input;
          }
        }
      }
    }

    if (!initScript) {
      initScript = `
CREATE TABLE IF NOT EXISTS NhanVien (
  id INT PRIMARY KEY,
  ho_ten VARCHAR(100),
  phong_ban VARCHAR(50),
  luong INT
);
INSERT OR IGNORE INTO NhanVien VALUES
(1, 'Nguyễn An', 'IT', 18000000),
(2, 'Trần Bình', 'Marketing', 12000000),
(3, 'Lê Chi', 'IT', 22000000),
(4, 'Phạm Dũng', 'HR', 14000000),
(5, 'Hoàng Lan', 'IT', 16000000),
(6, 'Mai Hương', 'Finance', 25000000);

CREATE TABLE IF NOT EXISTS SanPham (
  id INT PRIMARY KEY,
  ten_san_pham VARCHAR(100),
  danh_muc VARCHAR(50),
  gia INT,
  so_luong INT
);
INSERT OR IGNORE INTO SanPham VALUES
(1, 'Laptop Dell XPS 13', 'Laptop', 19500000, 15),
(2, 'Laptop MacBook Air M2', 'Laptop', 24900000, 8),
(3, 'Chuột không dây Logitech', 'Phụ kiện', 450000, 50),
(4, 'Bàn phím cơ Keychron', 'Phụ kiện', 1850000, 20);

CREATE TABLE IF NOT EXISTS nhan_vien (
  id INT PRIMARY KEY,
  ho_ten VARCHAR(50),
  phong_ban VARCHAR(50),
  luong INT
);
INSERT OR IGNORE INTO nhan_vien VALUES
(1, 'Nguyen Van A', 'IT', 18000000),
(2, 'Tran Thi B', 'Marketing', 12000000),
(3, 'Le Van C', 'IT', 22000000);

CREATE TABLE IF NOT EXISTS san_pham (
  id INT PRIMARY KEY,
  ten_san_pham VARCHAR(100),
  danh_muc VARCHAR(50),
  gia INT
);
INSERT OR IGNORE INTO san_pham VALUES
(1, 'Laptop Dell XPS 13', 'Laptop', 19500000),
(2, 'Laptop MacBook Air M2', 'Laptop', 24900000);
`;
    }

    return this.sqlJudgeService.runQuery(initScript, studentQuery);
  }

  async quitContest(
    studentId: string,
    jti: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<any> {
    const session = await this.prisma.contestSession.findUnique({
      where: { jti },
    });

    if (!session || session.studentId !== studentId) {
      throw new NotFoundException('Phiên làm bài thi không tồn tại.');
    }

    if (session.status === SessionStatus.COMPLETED) {
      return { success: true, status: 'COMPLETED' };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.contestSession.update({
        where: { id: session.id },
        data: {
          status: SessionStatus.COMPLETED,
          submittedAt: new Date(),
        },
      });

      await tx.contestActivityLog.create({
        data: {
          sessionId: session.id,
          action: ActivityAction.COMPLETE,
          payload: 'Thí sinh chủ động nộp bài và thoát phòng thi.',
        },
      });
    });

    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (session.contestId) {
      this.arenaGateway.server.to(`contest:${session.contestId}`).emit('student_completed', {
        studentId,
        sbd: student?.sbd ?? '',
        name: student?.name ?? '',
        submittedAt: new Date(),
      });
      this.logger.log(`Emitted student_completed to contest:${session.contestId} for student ${student?.sbd}`);
    }

    await this.logsService.createAuditLog({
      studentId,
      actorEmail: student?.email || student?.username || '',
      actorName: student?.name || 'Học sinh',
      actorRole: 'STUDENT',
      action: 'QUIT_CONTEST',
      entity: 'CONTEST',
      entityId: session.contestId,
      ipAddress,
      userAgent,
      details: `Nộp bài và rời khỏi phòng thi sớm.`,
    });

    this.logger.log(`Student ID: ${studentId} manually completed and quit session. JTI: ${jti}`);

    return {
      success: true,
      status: 'COMPLETED',
    };
  }

  async getContestProblems(studentId: string | undefined, contestId: string): Promise<any> {
    let session: any = null;
    if (studentId) {
      session = await this.prisma.contestSession.findFirst({
        where: { studentId, contestId },
        orderBy: { joinedAt: 'desc' },
      });
    }

    if (!session) {
      const contest = await this.prisma.contest.findUnique({
        where: { id: contestId },
        select: { status: true },
      });
      if (!contest || contest.status !== 'COMPLETED') {
        throw new ForbiddenException('Bạn không có quyền truy cập danh sách bài tập của kỳ thi này.');
      }
    } else if (session.status !== SessionStatus.STARTED && session.status !== SessionStatus.COMPLETED) {
      throw new ForbiddenException('Bạn không có phiên làm bài hoạt động trong cuộc thi này.');
    }

    const problems = await this.prisma.contestProblem.findMany({
      where: { contestId },
      orderBy: { orderIndex: 'asc' },
      include: {
        scoreboards: {
          where: { studentId: studentId || '' },
        },
        testCases: {
          where: { isSample: true },
          select: {
            id: true,
            input: true,
            expectedOutput: true,
            isSample: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return problems.map(p => {
      const score = p.scoreboards[0] || null;
      return {
        id: p.id,
        title: p.title,
        description: (session && (session.status === SessionStatus.STARTED || session.status === SessionStatus.COMPLETED)) ? p.description : (session ? '' : p.description),
        timeLimitMs: p.timeLimitMs,
        memoryLimitMb: p.memoryLimitMb,
        orderIndex: p.orderIndex,
        isSolved: score?.isSolved || false,
        bestScore: score?.bestScore || 0,
        attemptCount: score?.attemptCount || 0,
        penaltyMinutes: score?.penaltyMinutes || 0,
        category: p.category,
        points: p.points,
        testCases: p.testCases || [],
      };
    });
  }

  async getMySubmissions(studentId: string, contestId: string): Promise<any> {
    const sessions = await this.prisma.contestSession.findMany({
      where: { studentId, contestId },
    });

    if (sessions.length === 0) {
      const contest = await this.prisma.contest.findUnique({
        where: { id: contestId },
        select: { status: true },
      });
      if (contest && contest.status === 'COMPLETED') {
        return [];
      }
      throw new ForbiddenException('Bạn không có phiên làm bài trong cuộc thi này.');
    }

    const officialSession = sessions.find(s => !s.isVirtual);
    const virtualSession = sessions.find(s => s.isVirtual);

    const submissions = await this.prisma.contestSubmission.findMany({
      where: { studentId, contestId },
      orderBy: { createdAt: 'desc' },
      include: {
        result: true,
      },
    });

    return submissions.map(sub => {
      const targetSession = sub.isVirtual ? virtualSession : officialSession;
      let sessionStartedAt = targetSession?.startedAt || targetSession?.joinedAt;
      if (sessionStartedAt && new Date(sub.createdAt).getTime() < new Date(sessionStartedAt).getTime()) {
        sessionStartedAt = sub.createdAt;
      }
      return {
        ...sub,
        session: targetSession ? {
          startedAt: sessionStartedAt,
          joinedAt: targetSession.joinedAt,
          isVirtual: targetSession.isVirtual,
        } : null,
      };
    });
  }

  async getScoreboard(contestId: string, isVirtual = false): Promise<any> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      select: {
        id: true,
        title: true,
        startTime: true,
        endTime: true,
        status: true,
        scoringMode: true,
      },
    });

    if (!contest) {
      throw new NotFoundException('Cuộc thi không tồn tại.');
    }

    const cacheKey = `scoreboard:${contestId}:${isVirtual ? 'virtual' : 'official'}`;
    const cached = await this.redisService.get(cacheKey);
    let scoreboardData;
    if (cached) {
      scoreboardData = JSON.parse(cached);
    } else {
      scoreboardData = await this.calculateScoreboard(contestId, contest.scoringMode, isVirtual);
      await this.redisService.set(cacheKey, JSON.stringify(scoreboardData), 60);
    }

    return {
      scoringMode: scoreboardData.scoringMode,
      scoreboard: scoreboardData.scoreboard,
      contest,
    };
  }

  async calculateScoreboard(contestId: string, scoringMode: string, isVirtual = false): Promise<any> {
    const [sessions, problems, scoreboards, contest] = await Promise.all([
      this.prisma.contestSession.findMany({
        where: { contestId, isVirtual },
        include: {
          student: {
            select: { id: true, sbd: true, name: true },
          },
        },
      }),
      this.prisma.contestProblem.findMany({
        where: { contestId },
        orderBy: { orderIndex: 'asc' },
        select: { id: true },
      }),
      this.prisma.contestScoreboard.findMany({
        where: { contestId, isVirtual },
      }),
      this.prisma.contest.findUnique({
        where: { id: contestId },
        select: { startTime: true },
      }),
    ]);

    const scoreboardMap = new Map<string, any>();

    for (const session of sessions) {
      const sessionStart = session.startedAt || session.joinedAt;
      scoreboardMap.set(session.studentId, {
        studentId: session.studentId,
        sbd: session.student.sbd,
        name: session.student.name,
        startedAt: sessionStart ? sessionStart.toISOString() : null,
        solvedCount: 0,
        totalPenalty: 0,
        totalBestScore: 0,
        lastAchievedAt: session.joinedAt.toISOString(),
        problems: problems.map(p => ({
          id: p.id,
          isSolved: false,
          penaltyMinutes: 0,
          attemptCount: 0,
          bestScore: 0,
          lastScore: 0,
          solvedAt: null as Date | null,
        })),
      });
    }

    for (const score of scoreboards) {
      const entry = scoreboardMap.get(score.studentId);
      if (!entry) continue;

      const probEntry = entry.problems.find(p => p.id === score.problemId);
      if (probEntry) {
        probEntry.isSolved = score.isSolved;
        probEntry.penaltyMinutes = score.penaltyMinutes;
        probEntry.attemptCount = score.attemptCount;
        probEntry.bestScore = score.bestScore;
        probEntry.lastScore = score.lastScore;
        probEntry.solvedAt = score.solvedAt;

        if (scoringMode === 'ICPC' && score.isSolved) {
          entry.solvedCount += 1;
          entry.totalPenalty += score.penaltyMinutes;
        } else if (scoringMode === 'IOI') {
          entry.totalBestScore += score.bestScore;
          if (score.bestScore > 0 && score.solvedAt) {
            const startTime = isVirtual && entry.startedAt
              ? new Date(entry.startedAt)
              : (contest?.startTime || new Date());
            const elapsedSec = Math.floor(Math.max(0, new Date(score.solvedAt).getTime() - startTime.getTime()) / 1000);
            entry.totalPenalty = Math.max(entry.totalPenalty, elapsedSec);
          }
        }
      }
    }

    const result = Array.from(scoreboardMap.values());

    if (scoringMode === 'ICPC') {
      result.sort((a, b) => {
        if (b.solvedCount !== a.solvedCount) {
          return b.solvedCount - a.solvedCount;
        }
        return a.totalPenalty - b.totalPenalty;
      });

      return {
        scoringMode,
        scoreboard: result.map(r => ({
          studentId: r.studentId,
          sbd: r.sbd,
          name: r.name,
          startedAt: r.startedAt,
          solvedCount: r.solvedCount,
          totalPenalty: r.totalPenalty,
          problems: r.problems.map(p => ({
            id: p.id,
            isSolved: p.isSolved,
            penaltyMinutes: p.penaltyMinutes,
            attemptCount: p.attemptCount,
            solvedAt: p.solvedAt,
          })),
        })),
      };
    } else {
      result.sort((a, b) => {
        if (b.totalBestScore !== a.totalBestScore) {
          return b.totalBestScore - a.totalBestScore;
        }
        return a.totalPenalty - b.totalPenalty;
      });

      return {
        scoringMode,
        scoreboard: result.map(r => ({
          studentId: r.studentId,
          sbd: r.sbd,
          name: r.name,
          startedAt: r.startedAt,
          totalBestScore: r.totalBestScore,
          totalPenalty: r.totalPenalty,
          lastAchievedAt: r.lastAchievedAt,
          problems: r.problems.map(p => ({
            id: p.id,
            bestScore: p.bestScore,
            lastScore: p.lastScore,
            attemptCount: p.attemptCount,
            solvedAt: p.solvedAt,
            penaltyMinutes: p.penaltyMinutes,
          })),
        })),
      };
    }
  }

  async getSessionByJti(jti: string) {
    return this.prisma.contestSession.findUnique({
      where: { jti },
    });
  }

  async getContestMetadata(contestId: string): Promise<any> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      select: {
        id: true,
        title: true,
        startTime: true,
        endTime: true,
        status: true,
        scoringMode: true,
        isOlympic: true,
      },
    });
    if (!contest) {
      throw new NotFoundException('Kỳ thi không tồn tại.');
    }
    return contest;
  }

  async getContestsList(studentId?: string): Promise<any> {
    const contests = await this.prisma.contest.findMany({
      orderBy: { startTime: 'desc' },
      select: {
        id: true,
        title: true,
        description: true,
        startTime: true,
        endTime: true,
        status: true,
        scoringMode: true,
        isOlympic: true,
        joinPassword: true,
        _count: {
          select: {
            sessions: true,
          },
        },
      },
    });

    let studentSessions: any[] = [];
    if (studentId) {
      studentSessions = await this.prisma.contestSession.findMany({
        where: { studentId },
        select: { contestId: true },
      });
    }

    return contests.map((c) => {
      const session = studentSessions.find((s) => s.contestId === c.id);
      return {
        id: c.id,
        title: c.title,
        description: c.description,
        startTime: c.startTime,
        endTime: c.endTime,
        status: c.status,
        scoringMode: c.scoringMode,
        isOlympic: c.isOlympic,
        hasPassword: !!c.joinPassword,
        hasParticipated: !!session,
        participantCount: c._count?.sessions ?? 0,
      };
    });
  }

  async joinOlympicContest(
    studentId: string,
    contestId: string,
    password?: string,
  ): Promise<any> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
    });

    if (!contest) {
      throw new NotFoundException('Kỳ thi không tồn tại.');
    }

    if (!contest.isOlympic) {
      throw new BadRequestException('Đây không phải là kỳ thi Olympic.');
    }

    if (contest.status === ContestStatus.COMPLETED) {
      throw new BadRequestException('Kỳ thi đã kết thúc. Không thể tham gia.');
    }

    if (contest.joinPassword && contest.joinPassword !== password) {
      throw new ForbiddenException('Mật khẩu tham gia kỳ thi không chính xác.');
    }

    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundException('Thông tin sinh viên không tồn tại.');
    }

    const lobbyToken = await this.authService.signStudentLobbyToken(
      student.id,
      student.email || '',
      contest.id,
    );

    this.logger.log(`Student "${student.name}" (SBD: ${student.sbd}) joined Olympic Contest "${contest.title}" (ID: ${contest.id})`);

    return {
      lobby_token: lobbyToken,
      student: {
        id: student.id,
        sbd: student.sbd,
        name: student.name,
        email: student.email || '',
        phone: student.phone || '',
        school: student.school || '',
        class: student.class || '',
      },
      contest: {
        id: contest.id,
        title: contest.title,
        startTime: contest.startTime,
        endTime: contest.endTime,
        status: contest.status,
        scoringMode: contest.scoringMode,
        isOlympic: contest.isOlympic,
      },
    };
  }

  async startVirtualContest(
    studentId: string,
    contestId: string,
    ipAddress: string,
    userAgent: string,
    password?: string,
    isNew?: boolean,
  ): Promise<any> {
    if (!contestId) {
      throw new BadRequestException('Mã cuộc thi không hợp lệ hoặc thiếu trong phiên đăng nhập.');
    }
    if (!studentId) {
      throw new BadRequestException('Mã học sinh không hợp lệ hoặc thiếu trong phiên đăng nhập.');
    }

    const [contest, student] = await Promise.all([
      this.prisma.contest.findUnique({ where: { id: contestId } }),
      this.prisma.student.findUnique({ where: { id: studentId } }),
    ]);

    if (!contest) {
      throw new NotFoundException('Cuộc thi không tồn tại.');
    }
    if (!student) {
      throw new NotFoundException('Thông tin học sinh không tồn tại trên hệ thống.');
    }

    const now = new Date();
    if (contest.endTime > now && contest.status !== ContestStatus.COMPLETED) {
      throw new BadRequestException('Không thể bắt đầu làm bài ảo khi cuộc thi vẫn đang diễn ra.');
    }

    const rawDurationMs = Math.abs(contest.endTime.getTime() - contest.startTime.getTime());
    const virtualDurationMs = rawDurationMs > 0 ? rawDurationMs : 3600000;

    const existingSession = await this.prisma.contestSession.findUnique({
      where: {
        studentId_contestId_isVirtual: { studentId, contestId, isVirtual: true },
      },
    });

    if (existingSession && !isNew) {
      const virtualStartTime = existingSession.startedAt || existingSession.joinedAt;
      const virtualEndTime = new Date(virtualStartTime.getTime() + virtualDurationMs);
      
      if (now <= virtualEndTime && existingSession.status !== SessionStatus.COMPLETED) {
        const ttlSeconds = Math.max(
          7200,
          Math.floor((virtualEndTime.getTime() - Date.now()) / 1000),
        );

        const sessionToken = await this.authService.signStudentSessionToken(
          studentId,
          student.email || '',
          contestId,
          existingSession.jti,
          ttlSeconds,
        );

        this.logger.log(`Student ID: ${studentId} reloaded and recovered active virtual session for Contest ID: ${contestId}`);
        return {
          session_token: sessionToken,
          sessionId: existingSession.id,
          isVirtual: true,
          student: {
            id: student.id,
            sbd: student.sbd,
            name: student.name,
            email: student.email || '',
            phone: student.phone || '',
            school: student.school || '',
            class: student.class || '',
          },
          contest: {
            id: contest.id,
            title: contest.title,
            startTime: virtualStartTime,
            endTime: virtualEndTime,
            status: 'ACTIVE',
            scoringMode: contest.scoringMode,
            isOlympic: contest.isOlympic,
            isVirtual: true,
          },
        };
      }
    }

    const [contestProblems, studentScoreboards] = await Promise.all([
      this.prisma.contestProblem.findMany({
        where: { contestId },
        select: { id: true }
      }),
      this.prisma.contestScoreboard.findMany({
        where: { studentId, contestId },
        select: { problemId: true, isSolved: true, bestScore: true }
      })
    ]);

    const isAllSolved = contestProblems.length > 0 && contestProblems.every(p => {
      const sc = studentScoreboards.find(s => s.problemId === p.id);
      return sc?.isSolved || sc?.bestScore === 100;
    });

    if (isAllSolved) {
      if (existingSession) {
        const virtualStartTime = existingSession.startedAt || existingSession.joinedAt;
        const virtualEndTime = existingSession.submittedAt || new Date(virtualStartTime.getTime() + virtualDurationMs);
        const sessionToken = await this.authService.signStudentSessionToken(
          studentId,
          student.email || '',
          contestId,
          existingSession.jti,
          7200,
        );
        return {
          session_token: sessionToken,
          sessionId: existingSession.id,
          isVirtual: true,
          isCompleted: true,
          isAllSolved: true,
          redirectUrl: `/results/${contestId}`,
          student: {
            id: student.id,
            sbd: student.sbd,
            name: student.name,
            email: student.email || '',
            phone: student.phone || '',
            school: student.school || '',
            class: student.class || '',
          },
          contest: {
            id: contest.id,
            title: contest.title,
            startTime: virtualStartTime,
            endTime: virtualEndTime,
            status: 'COMPLETED',
            scoringMode: contest.scoringMode,
            isOlympic: contest.isOlympic,
            isVirtual: true,
          },
        };
      }
      throw new BadRequestException('Bạn đã hoàn thành 100% tất cả các bài tập trong kỳ thi này với điểm tối đa.');
    }

    if (contest.joinPassword && contest.joinPassword !== password) {
      throw new ForbiddenException('Mật khẩu tham gia kỳ thi không chính xác.');
    }

    if (existingSession) {
      await this.prisma.contestSession.delete({
        where: { id: existingSession.id },
      });
    }

    const sessionId = uuidv4();
    const sessionJti = uuidv4();
    const virtualStartTime = new Date();
    const virtualEndTime = new Date(virtualStartTime.getTime() + virtualDurationMs);

    await this.prisma.$transaction(async (tx) => {
      await tx.contestSession.create({
        data: {
          id: sessionId,
          jti: sessionJti,
          studentId,
          contestId,
          ipAddress,
          userAgent,
          status: SessionStatus.STARTED,
          startedAt: virtualStartTime,
          isVirtual: true,
        },
      });

      await tx.contestActivityLog.create({
        data: {
          sessionId,
          action: ActivityAction.START,
          payload: `Bắt đầu làm bài thi ảo từ IP: ${ipAddress}`,
        },
      });
    });

    const virtualDurationSeconds = Math.floor(virtualDurationMs / 1000);
    const ttlSeconds = Math.max(7200, virtualDurationSeconds);

    const sessionToken = await this.authService.signStudentSessionToken(
      studentId,
      student.email || '',
      contestId,
      sessionJti,
      ttlSeconds,
    );

    this.logger.log(`Student "${student.name}" (SBD: ${student.sbd}) started FRESH Virtual Contest ID: ${contestId}. Session ID: ${sessionId}`);

    return {
      session_token: sessionToken,
      sessionId: sessionId,
      isVirtual: true,
      student: {
        id: student.id,
        sbd: student.sbd,
        name: student.name,
        email: student.email || '',
        phone: student.phone || '',
        school: student.school || '',
        class: student.class || '',
      },
      contest: {
        id: contest.id,
        title: contest.title,
        startTime: virtualStartTime,
        endTime: virtualEndTime,
        status: 'ACTIVE',
        scoringMode: contest.scoringMode,
        isOlympic: contest.isOlympic,
        isVirtual: true,
      },
    };
  }
}
