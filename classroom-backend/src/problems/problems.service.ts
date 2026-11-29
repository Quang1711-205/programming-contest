import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateProblemDto } from './dto/create-problem.dto';
import { UpdateProblemDto } from './dto/update-problem.dto';
import { CreateTestCaseDto } from './dto/create-test-case.dto';
import { UpdateTestCaseDto } from './dto/update-test-case.dto';
import { ReorderProblemsDto } from './dto/reorder-problems.dto';
import { CreateSubtaskDto, UpdateSubtaskDto } from './dto/subtask.dto';
import { ContestProblem, ContestTestCase, ContestStatus, ContestSubtask } from '@prisma/client';
import { LogsService } from '../logs/logs.service';

@Injectable()
export class ProblemsService {
  private readonly logger = new Logger(ProblemsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly logsService: LogsService,
  ) {}

  private async assertOlympicContestOwner(
    contestId: string | null | undefined,
    userId?: string,
    role?: string,
  ): Promise<void> {
    if (!contestId || contestId === 'public-practice') return;
    if (!userId || role === 'ADMIN') return;
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      select: { isOlympic: true, createdBy: true },
    });
    if (contest?.isOlympic && contest.createdBy !== userId) {
      throw new ForbiddenException('Bạn chỉ có quyền quản lý đề thi thuộc cuộc thi Olympic do chính mình tạo.');
    }
  }

  private async assertOlympicContestReadAccess(
    contestId: string | null | undefined,
    userId?: string,
    role?: string,
    userEmail?: string,
  ): Promise<void> {
    if (!contestId || contestId === 'public-practice') return;
    if (!userId || role === 'ADMIN') return;
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      select: { isOlympic: true, createdBy: true },
    });
    if (!contest?.isOlympic || contest.createdBy === userId) return;

    const normalizedEmail = (userEmail || '').trim().toLowerCase();
    const permission = await this.prisma.userContestPermission.findFirst({
      where: {
        contestId,
        OR: [
          { userId },
          { studentId: userId },
          ...(normalizedEmail ? [{ userEmail: normalizedEmail }] : []),
        ],
      },
    });

    if (!permission) {
      throw new ForbiddenException('Bạn không có quyền xem đề thi thuộc cuộc thi Olympic này.');
    }
  }

  async createProblem(dto: CreateProblemDto, creatorId?: string, ipAddress?: string, userAgent?: string, creatorRole?: string): Promise<ContestProblem> {
    if (dto.contestId) {
      const contest = await this.prisma.contest.findUnique({
        where: { id: dto.contestId },
      });
      if (!contest) {
        throw new NotFoundException('Kỳ thi không tồn tại trên hệ thống.');
      }

      if (contest.isOlympic && creatorId && creatorRole && creatorRole !== 'ADMIN' && contest.createdBy !== creatorId) {
        throw new ForbiddenException('Bạn chỉ có quyền thêm bài thi vào cuộc thi Olympic do chính mình tạo.');
      }

      if (contest.status === ContestStatus.COMPLETED) {
        throw new BadRequestException('Không thể thêm bài toán vào kỳ thi đã kết thúc.');
      }
    }

    if (dto.groupId) {
      const group = await this.prisma.group.findUnique({
        where: { id: dto.groupId },
      });
      if (!group) {
        throw new NotFoundException('Nhóm/tổ chức không tồn tại.');
      }
    }

    let orderIndex = dto.orderIndex;
    if (orderIndex === undefined) {
      const count = await this.prisma.contestProblem.count({
        where: { 
          contestId: dto.contestId || null,
          groupId: dto.groupId || null,
        },
      });
      orderIndex = count;
    }

    const problem = await this.prisma.contestProblem.create({
      data: {
        contestId: dto.contestId || null,
        groupId: dto.groupId || null,
        title: dto.title,
        description: dto.description,
        timeLimitMs: dto.timeLimitMs,
        memoryLimitMb: dto.memoryLimitMb,
        orderIndex,
        category: dto.category || null,
        subtopic: dto.subtopic || null,
        points: dto.points !== undefined ? dto.points : 1.0,
        subjectId: dto.subjectId || null,
        topicId: dto.topicId || null,
        problemType: dto.problemType || 'ALGORITHM',
        sqlInitScript: dto.sqlInitScript || null,
        expectedOutputJson: dto.expectedOutputJson || null,
        webTemplateCode: dto.webTemplateCode || null,
        session: dto.session !== undefined ? Number(dto.session) : 1,
        isLocked: dto.isLocked !== undefined ? Boolean(dto.isLocked) : false,
      },
    });

    if (creatorId) {
      const user = await this.prisma.user.findUnique({ where: { id: creatorId } });
      if (user) {
        await this.logsService.createAuditLog({
          userId: user.id,
          actorEmail: user.email,
          actorName: user.name,
          actorRole: user.role,
          action: 'CREATE_PROBLEM',
          entity: 'PROBLEM',
          entityId: problem.id,
          ipAddress,
          userAgent,
          details: `Tạo đề bài mới "${problem.title}" (Kỳ thi ID: ${problem.contestId || 'Luyện tập công khai'})`,
        });
      }
    }

    this.logger.log(`Problem "${problem.title}" (ID: ${problem.id}) created successfully.`);
    return problem;
  }

  async getProblemsByContest(contestId: string, userId?: string, role?: string, userEmail?: string): Promise<ContestProblem[]> {
    if (contestId === 'public-practice') {
      const defaultSubj = await this.prisma.subject.findFirst({
        where: { OR: [{ isDefault: true }, { code: 'DSA' }] },
      });
      const defaultSubjId = defaultSubj?.id || null;

      return this.prisma.contestProblem.findMany({
        where: {
          contestId: null,
          lessonId: null,
          groupId: null,
          OR: [
            { subjectId: defaultSubjId },
            { subjectId: null },
          ],
        },
        orderBy: { orderIndex: 'asc' },
      });
    }
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
    });
    if (!contest) {
      throw new NotFoundException('Kỳ thi không tồn tại.');
    }

    if (contest.isOlympic) {
      await this.assertOlympicContestReadAccess(contestId, userId, role, userEmail);
    }

    return this.prisma.contestProblem.findMany({
      where: { contestId },
      orderBy: { orderIndex: 'asc' },
    });
  }

  async getProblemById(id: string, userId?: string, role?: string, userEmail?: string): Promise<ContestProblem & { testCases: ContestTestCase[]; subtasks: ContestSubtask[] }> {
    const problem = await this.prisma.contestProblem.findUnique({
      where: { id },
      include: {
        testCases: {
          orderBy: { createdAt: 'asc' },
        },
        subtasks: {
          orderBy: { subtaskNum: 'asc' },
        },
      },
    });

    if (!problem) {
      throw new NotFoundException('Bài toán không tồn tại trên hệ thống.');
    }

    await this.assertOlympicContestReadAccess(problem.contestId, userId, role, userEmail);

    return problem;
  }

  async updateProblem(id: string, dto: UpdateProblemDto, updaterId?: string, ipAddress?: string, userAgent?: string, updaterRole?: string): Promise<ContestProblem> {
    const problem = await this.prisma.contestProblem.findUnique({ where: { id } });
    if (!problem) {
      throw new NotFoundException('Bài toán không tồn tại trên hệ thống.');
    }

    await this.assertOlympicContestOwner(problem.contestId, updaterId, updaterRole);

    if (dto.contestId && dto.contestId !== problem.contestId) {
      const destContest = await this.prisma.contest.findUnique({ where: { id: dto.contestId } });
      if (!destContest) {
        throw new NotFoundException('Kỳ thi đích không tồn tại.');
      }
      if (destContest.isOlympic && updaterId && updaterRole && updaterRole !== 'ADMIN' && destContest.createdBy !== updaterId) {
        throw new ForbiddenException('Bạn chỉ có quyền chuyển bài thi vào cuộc thi Olympic do chính mình tạo.');
      }
      if (destContest.status === ContestStatus.COMPLETED) {
        throw new BadRequestException('Không thể chuyển bài toán sang kỳ thi đã kết thúc.');
      }
    }

    if (dto.groupId && dto.groupId !== problem.groupId) {
      const group = await this.prisma.group.findUnique({ where: { id: dto.groupId } });
      if (!group) {
        throw new NotFoundException('Nhóm/tổ chức đích không tồn tại.');
      }
    }

    const updated = await this.prisma.contestProblem.update({
      where: { id },
      data: {
        contestId: dto.contestId !== undefined ? (dto.contestId || null) : problem.contestId,
        groupId: dto.groupId !== undefined ? (dto.groupId || null) : problem.groupId,
        title: dto.title !== undefined ? dto.title : problem.title,
        description: dto.description !== undefined ? dto.description : problem.description,
        timeLimitMs: dto.timeLimitMs !== undefined ? dto.timeLimitMs : problem.timeLimitMs,
        memoryLimitMb: dto.memoryLimitMb !== undefined ? dto.memoryLimitMb : problem.memoryLimitMb,
        orderIndex: dto.orderIndex !== undefined ? dto.orderIndex : problem.orderIndex,
        category: dto.category !== undefined ? (dto.category || null) : problem.category,
        subtopic: dto.subtopic !== undefined ? (dto.subtopic || null) : problem.subtopic,
        points: dto.points !== undefined ? dto.points : problem.points,
        subjectId: dto.subjectId !== undefined ? (dto.subjectId || null) : problem.subjectId,
        topicId: dto.topicId !== undefined ? (dto.topicId || null) : problem.topicId,
        problemType: dto.problemType !== undefined ? dto.problemType : problem.problemType,
        sqlInitScript: dto.sqlInitScript !== undefined ? (dto.sqlInitScript || null) : problem.sqlInitScript,
        expectedOutputJson: dto.expectedOutputJson !== undefined ? (dto.expectedOutputJson || null) : problem.expectedOutputJson,
        webTemplateCode: dto.webTemplateCode !== undefined ? (dto.webTemplateCode || null) : problem.webTemplateCode,
        session: dto.session !== undefined ? Number(dto.session) : problem.session,
        isLocked: dto.isLocked !== undefined ? Boolean(dto.isLocked) : problem.isLocked,
      },
    });

    if (updaterId) {
      const user = await this.prisma.user.findUnique({ where: { id: updaterId } });
      if (user) {
        await this.logsService.createAuditLog({
          userId: user.id,
          actorEmail: user.email,
          actorName: user.name,
          actorRole: user.role,
          action: 'EDIT_PROBLEM',
          entity: 'PROBLEM',
          entityId: updated.id,
          ipAddress,
          userAgent,
          details: `Chỉnh sửa đề bài "${updated.title}"`,
        });
      }
    }

    this.logger.log(`Problem ID: ${id} updated successfully.`);
    return updated;
  }

  async deleteProblem(id: string, deleterId?: string, ipAddress?: string, userAgent?: string, deleterRole?: string): Promise<void> {
    const problem = await this.prisma.contestProblem.findUnique({ where: { id } });
    if (!problem) {
      throw new NotFoundException('Bài toán không tồn tại trên hệ thống.');
    }

    await this.assertOlympicContestOwner(problem.contestId, deleterId, deleterRole);

    await this.prisma.contestProblem.delete({
      where: { id },
    });

    if (deleterId) {
      const user = await this.prisma.user.findUnique({ where: { id: deleterId } });
      if (user) {
        await this.logsService.createAuditLog({
          userId: user.id,
          actorEmail: user.email,
          actorName: user.name,
          actorRole: user.role,
          action: 'DELETE_PROBLEM',
          entity: 'PROBLEM',
          entityId: id,
          ipAddress,
          userAgent,
          details: `Xóa đề bài "${problem.title}" (ID: ${id})`,
        });
      }
    }

    this.logger.log(`Problem ID: ${id} deleted successfully.`);
  }

  async deleteProblems(ids: string[], userId?: string, role?: string): Promise<void> {
    if (!ids || ids.length === 0) return;

    if (userId && role && role !== 'ADMIN') {
      const targetProblems = await this.prisma.contestProblem.findMany({
        where: { id: { in: ids } },
        select: { contestId: true },
      });
      const contestIds = Array.from(new Set(targetProblems.map(p => p.contestId).filter((cid): cid is string => Boolean(cid))));
      for (const cid of contestIds) {
        await this.assertOlympicContestOwner(cid, userId, role);
      }
    }

    await this.prisma.contestProblem.deleteMany({
      where: {
        id: { in: ids },
      },
    });

    this.logger.log(`Problems IDs: ${ids.join(', ')} deleted successfully.`);
  }

  async reorderProblems(contestId: string, dto: ReorderProblemsDto, userId?: string, role?: string): Promise<void> {
    const contest = await this.prisma.contest.findUnique({ where: { id: contestId } });
    if (!contest) {
      throw new NotFoundException('Kỳ thi không tồn tại.');
    }

    if (contest.isOlympic && userId && role && role !== 'ADMIN' && contest.createdBy !== userId) {
      throw new ForbiddenException('Bạn chỉ có quyền sắp xếp bài thi thuộc cuộc thi Olympic do chính mình tạo.');
    }

    const problems = await this.prisma.contestProblem.findMany({
      where: { contestId },
      select: { id: true },
    });

    const existingIds = new Set(problems.map(p => p.id));
    for (const problemId of dto.order) {
      if (!existingIds.has(problemId)) {
        throw new BadRequestException(`ID bài toán "${problemId}" không thuộc kỳ thi này.`);
      }
    }

    if (existingIds.size !== dto.order.length) {
      throw new BadRequestException('Số lượng bài toán sắp xếp lại không khớp với số lượng bài hiện có trong kỳ thi.');
    }

    await this.prisma.$transaction(
      dto.order.map((problemId, index) =>
        this.prisma.contestProblem.update({
          where: { id: problemId },
          data: { orderIndex: index },
        }),
      ),
    );

    this.logger.log(`Reordered ${dto.order.length} problems for Contest ID: ${contestId}`);
  }

  async addTestCase(problemId: string, dto: CreateTestCaseDto, userId?: string, role?: string): Promise<ContestTestCase> {
    const problem = await this.prisma.contestProblem.findUnique({ where: { id: problemId } });
    if (!problem) {
      throw new NotFoundException('Bài toán không tồn tại trên hệ thống.');
    }

    await this.assertOlympicContestOwner(problem.contestId, userId, role);

    const testCase = await this.prisma.contestTestCase.create({
      data: {
        problemId,
        input: dto.input,
        expectedOutput: dto.expectedOutput,
        isSample: dto.isSample !== undefined ? dto.isSample : false,
        isHidden: dto.isHidden !== undefined ? dto.isHidden : true,
        subtaskId: dto.subtaskId !== undefined ? dto.subtaskId : null,
      },
    });

    this.logger.log(`Testcase ID: ${testCase.id} added for Problem ID: ${problemId}`);
    return testCase;
  }

  async getTestCases(problemId: string, userId?: string, role?: string, userEmail?: string): Promise<ContestTestCase[]> {
    const problem = await this.prisma.contestProblem.findUnique({ where: { id: problemId } });
    if (!problem) {
      throw new NotFoundException('Bài toán không tồn tại.');
    }

    await this.assertOlympicContestReadAccess(problem.contestId, userId, role, userEmail);

    return this.prisma.contestTestCase.findMany({
      where: { problemId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async updateTestCase(id: string, dto: UpdateTestCaseDto, userId?: string, role?: string): Promise<ContestTestCase> {
    const testCase = await this.prisma.contestTestCase.findUnique({ where: { id } });
    if (!testCase) {
      throw new NotFoundException('Test case không tồn tại.');
    }

    if (userId && role && role !== 'ADMIN') {
      const problem = await this.prisma.contestProblem.findUnique({
        where: { id: testCase.problemId },
        select: { contestId: true },
      });
      await this.assertOlympicContestOwner(problem?.contestId, userId, role);
    }

    const updated = await this.prisma.contestTestCase.update({
      where: { id },
      data: {
        input: dto.input !== undefined ? dto.input : testCase.input,
        expectedOutput: dto.expectedOutput !== undefined ? dto.expectedOutput : testCase.expectedOutput,
        isSample: dto.isSample !== undefined ? dto.isSample : testCase.isSample,
        isHidden: dto.isHidden !== undefined ? dto.isHidden : testCase.isHidden,
        subtaskId: dto.subtaskId !== undefined ? dto.subtaskId : testCase.subtaskId,
      },
    });

    this.logger.log(`Testcase ID: ${id} updated successfully.`);
    return updated;
  }

  async deleteTestCase(id: string, userId?: string, role?: string): Promise<void> {
    const testCase = await this.prisma.contestTestCase.findUnique({ where: { id } });
    if (!testCase) {
      throw new NotFoundException('Test case không tồn tại.');
    }

    if (userId && role && role !== 'ADMIN') {
      const problem = await this.prisma.contestProblem.findUnique({
        where: { id: testCase.problemId },
        select: { contestId: true },
      });
      await this.assertOlympicContestOwner(problem?.contestId, userId, role);
    }

    await this.prisma.contestTestCase.delete({
      where: { id },
    });

    this.logger.log(`Testcase ID: ${id} deleted successfully.`);
  }

  async createSubtask(problemId: string, dto: CreateSubtaskDto, userId?: string, role?: string): Promise<ContestSubtask> {
    const problem = await this.prisma.contestProblem.findUnique({ where: { id: problemId } });
    if (!problem) {
      throw new NotFoundException('Bài toán không tồn tại trên hệ thống.');
    }

    await this.assertOlympicContestOwner(problem.contestId, userId, role);

    const duplicate = await this.prisma.contestSubtask.findUnique({
      where: {
        problemId_subtaskNum: {
          problemId,
          subtaskNum: dto.subtaskNum,
        },
      },
    });
    if (duplicate) {
      throw new BadRequestException(`Subtask số ${dto.subtaskNum} đã tồn tại cho bài toán này.`);
    }

    const subtask = await this.prisma.contestSubtask.create({
      data: {
        problemId,
        subtaskNum: dto.subtaskNum,
        points: dto.points,
        name: dto.name || null,
      },
    });

    this.logger.log(`Subtask ID: ${subtask.id} (Num: ${subtask.subtaskNum}) created for Problem ID: ${problemId}`);
    return subtask;
  }

  async getSubtasksByProblem(problemId: string, userId?: string, role?: string, userEmail?: string): Promise<ContestSubtask[]> {
    const problem = await this.prisma.contestProblem.findUnique({ where: { id: problemId } });
    if (!problem) {
      throw new NotFoundException('Bài toán không tồn tại.');
    }

    await this.assertOlympicContestReadAccess(problem.contestId, userId, role, userEmail);

    return this.prisma.contestSubtask.findMany({
      where: { problemId },
      orderBy: { subtaskNum: 'asc' },
    });
  }

  async updateSubtask(id: string, dto: UpdateSubtaskDto, userId?: string, role?: string): Promise<ContestSubtask> {
    const subtask = await this.prisma.contestSubtask.findUnique({ where: { id } });
    if (!subtask) {
      throw new NotFoundException('Subtask không tồn tại.');
    }

    if (userId && role && role !== 'ADMIN') {
      const problem = await this.prisma.contestProblem.findUnique({
        where: { id: subtask.problemId },
        select: { contestId: true },
      });
      await this.assertOlympicContestOwner(problem?.contestId, userId, role);
    }

    if (dto.subtaskNum !== undefined && dto.subtaskNum !== subtask.subtaskNum) {
      const duplicate = await this.prisma.contestSubtask.findUnique({
        where: {
          problemId_subtaskNum: {
            problemId: subtask.problemId,
            subtaskNum: dto.subtaskNum,
          },
        },
      });
      if (duplicate) {
        throw new BadRequestException(`Subtask số ${dto.subtaskNum} đã tồn tại cho bài toán này.`);
      }
    }

    const updated = await this.prisma.contestSubtask.update({
      where: { id },
      data: {
        subtaskNum: dto.subtaskNum !== undefined ? dto.subtaskNum : subtask.subtaskNum,
        points: dto.points !== undefined ? dto.points : subtask.points,
        name: dto.name !== undefined ? dto.name : subtask.name,
      },
    });

    this.logger.log(`Subtask ID: ${id} updated successfully.`);
    return updated;
  }

  async deleteSubtask(id: string, userId?: string, role?: string): Promise<void> {
    const subtask = await this.prisma.contestSubtask.findUnique({ where: { id } });
    if (!subtask) {
      throw new NotFoundException('Subtask không tồn tại.');
    }

    if (userId && role && role !== 'ADMIN') {
      const problem = await this.prisma.contestProblem.findUnique({
        where: { id: subtask.problemId },
        select: { contestId: true },
      });
      await this.assertOlympicContestOwner(problem?.contestId, userId, role);
    }

    await this.prisma.contestSubtask.delete({
      where: { id },
    });

    this.logger.log(`Subtask ID: ${id} deleted successfully.`);
  }

  async importProblems(groupId: string, problems: any[]): Promise<number> {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
    });
    if (!group) {
      throw new NotFoundException('Nhóm/tổ chức không tồn tại.');
    }

    let count = 0;
    for (const item of problems) {
      const problemCount = await this.prisma.contestProblem.count({
        where: { groupId },
      });

      const problem = await this.prisma.contestProblem.create({
        data: {
          groupId,
          title: item.title || 'Bài tập không tên',
          description: item.description || '',
          timeLimitMs: item.timeLimitMs !== undefined ? Number(item.timeLimitMs) : 1000,
          memoryLimitMb: item.memoryLimitMb !== undefined ? Number(item.memoryLimitMb) : 256,
          category: item.category || null,
          subtopic: item.subtopic || null,
          points: item.points !== undefined ? Number(item.points) : 1.0,
          session: item.session !== undefined ? Number(item.session) : (item.buoi !== undefined ? Number(item.buoi) : 1),
          isLocked: item.isLocked !== undefined ? Boolean(item.isLocked) : (item.locked !== undefined ? Boolean(item.locked) : false),
          orderIndex: problemCount,
        },
      });

      if (Array.isArray(item.testCases)) {
        for (let i = 0; i < item.testCases.length; i++) {
          const tc = item.testCases[i];
          await this.prisma.contestTestCase.create({
            data: {
              problemId: problem.id,
              input: tc.input || '',
              expectedOutput: tc.output || tc.expectedOutput || '',
              isSample: tc.isSample || false,
              isHidden: tc.isHidden !== undefined ? tc.isHidden : false,
            },
          });
        }
      }
      count++;
    }

    this.logger.log(`Imported ${count} problems for Group ID: ${groupId} successfully.`);
    return count;
  }

  async startOrResumeProblemSession(studentId: string, problemId: string, lessonId?: string) {
    let problem = await this.prisma.contestProblem.findUnique({ where: { id: problemId } });
    let effectiveLessonId = lessonId || (problem ? problem.lessonId : null) || null;

    if (!problem) {
      const aiExercise = await this.prisma.aiInsertedExercise.findUnique({
        where: { id: problemId },
        include: { lesson: { include: { topic: true } } },
      });
      if (!aiExercise) {
        const bankProblem = await this.prisma.remedialProblemBank.findUnique({
          where: { id: problemId },
        });

        if (!bankProblem) {
          throw new NotFoundException('Bài tập không tồn tại.');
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
            lessonId: effectiveLessonId,
            subjectId: bankProblem.subjectId,
          },
          update: {
            title: bankProblem.title,
            description: bankProblem.description,
            lessonId: effectiveLessonId,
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
      } else {
        effectiveLessonId = lessonId || aiExercise.lessonId || null;

        const lessonObj = (aiExercise as any).lesson;
        const topicObj = lessonObj?.topic;
        const subjectId = topicObj?.subjectId || 'bd6039a8-2b0d-40dd-8957-a8688718ca55';

        problem = await this.prisma.contestProblem.upsert({
          where: { id: aiExercise.id },
          create: {
            id: aiExercise.id,
            title: aiExercise.title,
            description: aiExercise.description,
            category: aiExercise.knowledgeTag || 'Bài Bổ Trợ AI',
            subtopic: aiExercise.knowledgeTag || 'AI Remedial',
            problemType: 'ALGORITHM',
            timeLimitMs: 1000,
            memoryLimitMb: 256,
            lessonId: effectiveLessonId,
            topicId: topicObj?.id || null,
            subjectId: subjectId,
          },
          update: {
            title: aiExercise.title,
            description: aiExercise.description,
            lessonId: effectiveLessonId,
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
      }
    }

    const now = new Date();

    const existingActiveSession = await this.prisma.studentProblemSession.findFirst({
      where: {
        studentId,
        problemId,
        endTime: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existingActiveSession) {
      return existingActiveSession;
    }

    await this.prisma.studentProblemSession.deleteMany({
      where: {
        studentId,
        problemId,
        durationSeconds: { lte: 3 },
        verdict: null,
      },
    });

    await this.prisma.studentProblemSession.updateMany({
      where: {
        studentId,
        problemId,
        endTime: null,
      },
      data: {
        endTime: now,
      },
    });

    const totalPreviousSessions = await this.prisma.studentProblemSession.count({
      where: { studentId, problemId },
    });

    return this.prisma.studentProblemSession.create({
      data: {
        studentId,
        problemId,
        lessonId: effectiveLessonId,
        startTime: now,
        lastActiveAt: now,
        attemptCount: totalPreviousSessions + 1,
        isSolved: false,
        durationSeconds: 0,
      },
    });
  }

  async updateProblemSessionHeartbeat(studentId: string, sessionId: string, _clientDurationSeconds: number) {
    const session = await this.prisma.studentProblemSession.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.studentId !== studentId) {
      throw new NotFoundException('Phiên làm bài không tồn tại.');
    }

    if (session.endTime) {
      return session;
    }

    const elapsedFromStart = Math.floor((Date.now() - new Date(session.startTime).getTime()) / 1000);
    const newDuration = Math.max(session.durationSeconds, elapsedFromStart);

    return this.prisma.studentProblemSession.update({
      where: { id: sessionId },
      data: {
        lastActiveAt: new Date(),
        durationSeconds: newDuration,
      },
    });
  }

  async endProblemSession(studentId: string, sessionId: string) {
    const session = await this.prisma.studentProblemSession.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.studentId !== studentId) {
      return null;
    }

    if (session.endTime) {
      return session;
    }

    const now = new Date();
    const elapsedFromStart = Math.floor((now.getTime() - new Date(session.startTime).getTime()) / 1000);
    const finalDuration = Math.max(session.durationSeconds, elapsedFromStart);

    if (!session.verdict && finalDuration <= 3) {
      await this.prisma.studentProblemSession.delete({ where: { id: sessionId } }).catch(() => {});
      return null;
    }

    return this.prisma.studentProblemSession.update({
      where: { id: sessionId },
      data: {
        endTime: now,
        lastActiveAt: now,
        durationSeconds: finalDuration,
      },
    });
  }

  async recordProblemSubmissionAttempt(
    studentId: string,
    problemId: string,
    isSolved: boolean,
    score: number,
    verdict: string,
    clientDurationSeconds?: number,
  ) {
    const activeSession = await this.prisma.studentProblemSession.findFirst({
      where: {
        studentId,
        problemId,
        endTime: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();

    if (activeSession) {
      const elapsedFromStart = Math.floor((now.getTime() - new Date(activeSession.startTime).getTime()) / 1000);
      const targetDuration = typeof clientDurationSeconds === 'number' && clientDurationSeconds > 0
        ? clientDurationSeconds
        : Math.max(activeSession.durationSeconds, elapsedFromStart);

      return this.prisma.studentProblemSession.update({
        where: { id: activeSession.id },
        data: {
          lastActiveAt: now,
          durationSeconds: targetDuration,
          isSolved: activeSession.isSolved || isSolved,
          score: Math.max(activeSession.score, score),
          verdict,
        },
      });
    }

    const fallbackDuration = typeof clientDurationSeconds === 'number' && clientDurationSeconds > 0
      ? clientDurationSeconds
      : 0;

    return this.prisma.studentProblemSession.create({
      data: {
        studentId,
        problemId,
        startTime: now,
        endTime: now,
        lastActiveAt: now,
        durationSeconds: fallbackDuration,
        attemptCount: 1,
        isSolved,
        score,
        verdict,
      },
    });
  }

  async getTeacherProblemSessions(subjectId?: string, lessonId?: string, problemId?: string) {
    const where: any = {};
    if (problemId) {
      where.problemId = problemId;
    }
    if (lessonId) {
      where.lessonId = lessonId;
    }
    if (subjectId) {
      where.problem = { subjectId };
    }

    where.NOT = [
      { durationSeconds: { lte: 3 }, verdict: null },
    ];

    const rawSessions = await this.prisma.studentProblemSession.findMany({
      where,
      include: {
        student: {
          select: { id: true, name: true, sbd: true, username: true, email: true },
        },
        problem: {
          select: { id: true, title: true, problemType: true, points: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const subWhere: any = {};
    if (problemId) subWhere.problemId = problemId;
    if (subjectId) subWhere.problem = { subjectId };

    const rawSubmissions = await this.prisma.contestSubmission.findMany({
      where: subWhere,
      include: {
        student: {
          select: { id: true, name: true, sbd: true, username: true, email: true },
        },
        problem: {
          select: { id: true, title: true, problemType: true, points: true },
        },
        result: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const allSessionsList: any[] = [...rawSessions];

    for (const sub of rawSubmissions) {
      const subTime = new Date(sub.createdAt).getTime();
      const hasMatchingSession = rawSessions.some((sess) => {
        if (sess.studentId !== sub.studentId || sess.problemId !== sub.problemId) return false;
        const sTime = new Date(sess.startTime).getTime();
        const eTime = sess.endTime ? new Date(sess.endTime).getTime() : sTime;
        return subTime >= sTime - 300000 && subTime <= eTime + 300000;
      });

      if (!hasMatchingSession) {
        allSessionsList.push({
          id: `sub_${sub.id}`,
          studentId: sub.studentId,
          problemId: sub.problemId,
          lessonId: null,
          startTime: sub.createdAt,
          endTime: sub.createdAt,
          lastActiveAt: sub.createdAt,
          durationSeconds: 0,
          attemptCount: 1,
          isSolved: sub.result?.verdict === 'AC' || sub.result?.verdict === 'ACCEPTED' || sub.result?.success === true,
          score: sub.result?.score ?? 0,
          verdict: sub.result?.verdict || 'CHƯA_ĐẠT',
          createdAt: sub.createdAt,
          student: sub.student,
          problem: sub.problem,
          submissionId: sub.id,
        });
      }
    }

    allSessionsList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const uniqueSessions: typeof allSessionsList = [];
    const seenMap = new Map<string, typeof allSessionsList[0]>();

    for (const sess of allSessionsList) {
      const startKey = `${sess.studentId}_${sess.problemId}_${new Date(sess.startTime).toISOString().substring(0, 16)}`;
      if (!seenMap.has(startKey)) {
        seenMap.set(startKey, sess);
        uniqueSessions.push(sess);
      } else {
        const existing = seenMap.get(startKey)!;
        if ((sess.verdict && !existing.verdict) || (sess.durationSeconds > existing.durationSeconds)) {
          const idx = uniqueSessions.indexOf(existing);
          if (idx !== -1) uniqueSessions[idx] = sess;
          seenMap.set(startKey, sess);
        }
      }
    }

    return uniqueSessions;
  }
}
