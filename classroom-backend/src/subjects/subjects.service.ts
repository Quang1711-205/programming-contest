import { Injectable, NotFoundException, ConflictException, BadRequestException, OnModuleInit, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateSubjectDto, UpdateSubjectDto } from './dto/create-subject.dto';
import { CreateTopicDto, UpdateTopicDto } from './dto/create-topic.dto';
import { CreateLessonDto, UpdateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonProgressDto } from './dto/update-lesson-progress.dto';

@Injectable()
export class SubjectsService implements OnModuleInit {
  private readonly logger = new Logger(SubjectsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.seedDefaultSubjects();
  }

  async seedDefaultSubjects() {
    try {
      const subjectCount = await this.prisma.subject.count();
      
      if (subjectCount > 0) {
        const defaultSubject = (await this.prisma.subject.findFirst({
          where: { isDefault: true },
        })) || (await this.prisma.subject.findFirst());

        if (defaultSubject) {
          await this.prisma.contestProblem.updateMany({
            where: { subjectId: null },
            data: { subjectId: defaultSubject.id },
          });
        }
        return;
      }

      const defaultSubject = await this.prisma.subject.create({
        data: {
          name: 'Cấu trúc dữ liệu & Giải thuật',
          code: 'DSA',
          description: 'Các bài tập cấu trúc dữ liệu, thuật toán lập trình C/C++, Java, Python.',
          icon: 'Code2',
          isDefault: true,
          topics: {
            create: [
              { name: 'Mảng & Chuỗi', orderIndex: 0 },
              { name: 'Con trỏ & Hàng đợi / Ngăn xếp', orderIndex: 1 },
              { name: 'Quy hoạch động & Đồ thị', orderIndex: 2 },
              { name: 'Cây nhị phân & Tìm kiếm', orderIndex: 3 },
            ],
          },
        },
      });
      this.logger.log('Đã khởi tạo môn học mặc định: Cấu trúc dữ liệu & Giải thuật (DSA)');

      await this.prisma.subject.create({
        data: {
          name: 'Cơ sở dữ liệu (SQL)',
          code: 'SQL',
          description: 'Các bài tập truy vấn dữ liệu SQL (SELECT, JOIN, GROUP BY, Subquery).',
          icon: 'Database',
          topics: {
            create: [
              { name: 'Truy vấn SELECT & Lọc dữ liệu WHERE', orderIndex: 0 },
              { name: 'Kỹ thuật kết nối bảng JOIN', orderIndex: 1 },
              { name: 'Gom nhóm GROUP BY & HAVING', orderIndex: 2 },
              { name: 'Truy vấn con Subquery & View', orderIndex: 3 },
            ],
          },
        },
      });
      this.logger.log('Đã khởi tạo môn học: Cơ sở dữ liệu (SQL)');

      await this.prisma.subject.create({
        data: {
          name: 'Lập trình Web Frontend',
          code: 'WEB_FE',
          description: 'Các bài tập thiết kế giao diện HTML, CSS Layout và xử lý JavaScript.',
          icon: 'Layout',
          topics: {
            create: [
              { name: 'HTML Semantic & Cấu trúc trang', orderIndex: 0 },
              { name: 'CSS Flexbox & Grid Layout', orderIndex: 1 },
              { name: 'JavaScript DOM Manipulation', orderIndex: 2 },
              { name: 'Fetch API & Async JavaScript', orderIndex: 3 },
            ],
          },
        },
      });
      this.logger.log('Đã khởi tạo môn học: Lập trình Web Frontend (WEB_FE)');

      const updatedCount = await this.prisma.contestProblem.updateMany({
        where: { subjectId: null },
        data: { subjectId: defaultSubject.id },
      });

      if (updatedCount.count > 0) {
        this.logger.log(`Đã gán ${updatedCount.count} bài tập hiện có vào môn mặc định DSA.`);
      }
    } catch (error) {
      this.logger.error('Lỗi khi seed môn học mặc định:', error);
    }
  }

  async findAll(user?: { sub?: string; role?: string; email?: string }) {
    let permissionFilter: any = null;

    if (user && user.role === 'ADMIN') {
      permissionFilter = null;
    } else if (user && user.role === 'TEACHER') {
      const perms = await this.prisma.userSubjectPermission.findMany({
        where: {
          OR: [
            { userId: user.sub },
            { studentId: user.sub },
            ...(user.email ? [{ userEmail: user.email }] : []),
          ],
        },
        select: { subjectId: true },
      });
      const permittedIds = perms.map((p) => p.subjectId);

      permissionFilter = {
        OR: [
          { createdById: user.sub },
          { id: { in: permittedIds } },
        ],
      };
    } else if (user && user.role === 'STUDENT') {
      const perms = await this.prisma.userSubjectPermission.findMany({
        where: {
          OR: [
            { userId: user.sub },
            { studentId: user.sub },
            ...(user.email ? [{ userEmail: user.email }] : []),
          ],
        },
        select: { subjectId: true },
      });
      const permittedIds = perms.map((p) => p.subjectId);

      permissionFilter = {
        id: { in: permittedIds },
      };
    }

    const where: any = {
      AND: [
        { code: { not: 'DSA' } },
        { name: { not: 'Cấu trúc dữ liệu & Giải thuật' } },
        ...(permissionFilter ? [permissionFilter] : []),
      ],
    };

    const subjects = await this.prisma.subject.findMany({
      where,
      include: {
        topics: {
          orderBy: { orderIndex: 'asc' },
          include: {
            lessons: {
              orderBy: { orderIndex: 'asc' },
              include: {
                attachmentFile: true,
                problems: {
                  select: { id: true, title: true, problemType: true, points: true },
                },
              },
            },
          },
        },
        _count: {
          select: { problems: true },
        },
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });

    return Promise.all(
      subjects.map(async (subj) => {
        let realProblemCount = subj._count.problems;
        if (subj.isDefault) {
          realProblemCount = await this.prisma.contestProblem.count({
            where: {
              OR: [
                { subjectId: subj.id },
                { subjectId: null }
              ]
            }
          });
        }
        return {
          ...subj,
          _count: {
            ...subj._count,
            problems: realProblemCount,
          },
        };
      })
    );
  }

  async findOne(id: string) {
    const subject = await this.prisma.subject.findUnique({
      where: { id },
      include: {
        topics: {
          orderBy: { orderIndex: 'asc' },
          include: {
            lessons: {
              orderBy: { orderIndex: 'asc' },
              include: {
                attachmentFile: true,
                problems: {
                  select: { id: true, title: true, problemType: true, points: true },
                },
              },
            },
          },
        },
        _count: {
          select: { problems: true },
        },
      },
    });

    if (!subject) {
      throw new NotFoundException('Môn học không tồn tại.');
    }

    let realProblemCount = subject._count.problems;
    if (subject.isDefault || subject.code === 'DSA') {
      realProblemCount = await this.prisma.contestProblem.count({
        where: {
          OR: [
            { subjectId: subject.id },
            { subjectId: null }
          ]
        }
      });
    }

    return {
      ...subject,
      _count: {
        ...subject._count,
        problems: realProblemCount,
      },
    };
  }

  async create(dto: CreateSubjectDto, userId?: string) {
    const existing = await this.prisma.subject.findUnique({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException(`Mã môn học "${dto.code}" đã tồn tại.`);
    }

    if (dto.isDefault) {
      await this.prisma.subject.updateMany({
        data: { isDefault: false },
      });
    }

    return this.prisma.subject.create({
      data: {
        ...dto,
        createdById: userId || null,
      },
      include: { topics: true },
    });
  }

  async update(id: string, dto: UpdateSubjectDto) {
    const subject = await this.prisma.subject.findUnique({ where: { id } });
    if (!subject) {
      throw new NotFoundException('Môn học không tồn tại.');
    }

    if (dto.code && dto.code !== subject.code) {
      const existing = await this.prisma.subject.findUnique({ where: { code: dto.code } });
      if (existing) {
        throw new ConflictException(`Mã môn học "${dto.code}" đã tồn tại.`);
      }
    }

    if (dto.isDefault) {
      await this.prisma.subject.updateMany({
        data: { isDefault: false },
      });
    }

    return this.prisma.subject.update({
      where: { id },
      data: dto,
      include: { topics: true },
    });
  }

  async remove(id: string) {
    const subject = await this.prisma.subject.findUnique({ where: { id } });
    if (!subject) {
      throw new NotFoundException('Môn học không tồn tại.');
    }
    if (subject.isDefault) {
      throw new ConflictException('Không thể xóa môn học mặc định của hệ thống.');
    }

    return this.prisma.subject.delete({ where: { id } });
  }

  async createTopic(subjectId: string, dto: CreateTopicDto) {
    const subject = await this.prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject) {
      throw new NotFoundException('Môn học không tồn tại.');
    }

    let orderIndex = dto.orderIndex;
    if (orderIndex === undefined) {
      const count = await this.prisma.subjectTopic.count({ where: { subjectId } });
      orderIndex = count;
    }

    return (this.prisma.subjectTopic as any).create({
      data: {
        subjectId,
        name: dto.name,
        description: dto.description,
        orderIndex,
        examPassScore: dto.examPassScore !== undefined ? dto.examPassScore : 70,
        examDurationMinutes: dto.examDurationMinutes !== undefined ? dto.examDurationMinutes : 30,
        examProblemIdsJson: dto.examProblemIdsJson || null,
        examQuestionsJson: dto.examQuestionsJson || null,
      },
    });
  }

  async updateTopic(topicId: string, dto: UpdateTopicDto) {
    const topic = await this.prisma.subjectTopic.findUnique({ where: { id: topicId } });
    if (!topic) {
      throw new NotFoundException('Chủ đề không tồn tại.');
    }

    const updateData: any = {};
    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.description !== undefined) updateData.description = dto.description;
    if (dto.orderIndex !== undefined) updateData.orderIndex = dto.orderIndex;
    if (dto.examPassScore !== undefined) updateData.examPassScore = dto.examPassScore;
    if (dto.examDurationMinutes !== undefined) updateData.examDurationMinutes = dto.examDurationMinutes;
    if (dto.examProblemIdsJson !== undefined) updateData.examProblemIdsJson = dto.examProblemIdsJson;
    if (dto.examQuestionsJson !== undefined) updateData.examQuestionsJson = dto.examQuestionsJson;

    return (this.prisma.subjectTopic as any).update({
      where: { id: topicId },
      data: updateData,
    });
  }

  async removeTopic(topicId: string) {
    const topic = await this.prisma.subjectTopic.findUnique({ where: { id: topicId } });
    if (!topic) {
      throw new NotFoundException('Chủ đề không tồn tại.');
    }

    return this.prisma.subjectTopic.delete({ where: { id: topicId } });
  }

  async findTopicLessons(topicId: string) {
    const topic = await this.prisma.subjectTopic.findUnique({ where: { id: topicId } });
    if (!topic) {
      throw new NotFoundException('Chủ đề không tồn tại.');
    }

    return this.prisma.lesson.findMany({
      where: { topicId },
      include: {
        attachmentFile: true,
        problems: {
          select: { id: true, title: true, problemType: true, points: true, timeLimitMs: true, memoryLimitMb: true },
        },
      },
      orderBy: { orderIndex: 'asc' },
    });
  }

  async findLesson(id: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id },
      include: {
        topic: {
          include: {
            subject: true,
          },
        },
        attachmentFile: true,
        problems: true,
      },
    });

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    return lesson;
  }

  async createLesson(topicId: string, dto: CreateLessonDto, problemIds?: string[]) {
    const topic = await this.prisma.subjectTopic.findUnique({ where: { id: topicId } });
    if (!topic) {
      throw new NotFoundException('Chủ đề không tồn tại.');
    }

    let orderIndex = dto.orderIndex;
    if (orderIndex === undefined) {
      const count = await this.prisma.lesson.count({ where: { topicId } });
      orderIndex = count;
    }

    const lesson = await (this.prisma.lesson as any).create({
      data: {
        topicId,
        title: dto.title,
        content: dto.content,
        orderIndex,
        videoUrl: dto.videoUrl || null,
        attachmentFileId: dto.attachmentFileId || null,
        attachmentFilesJson: dto.attachmentFilesJson || null,
        lessonType: dto.lessonType || 'THEORY',
        learningObjectivesJson: dto.learningObjectivesJson || null,
        prerequisitesJson: dto.prerequisitesJson || null,
      },
      include: {
        attachmentFile: true,
        problems: true,
      },
    });

    if (problemIds && problemIds.length > 0) {
      for (const pid of problemIds) {
        const prob = await this.prisma.contestProblem.findUnique({
          where: { id: pid },
          include: { testCases: true },
        });
        if (!prob) continue;
        if (!prob.lessonId || prob.lessonId === lesson.id) {
          await this.prisma.contestProblem.update({
            where: { id: pid },
            data: { lessonId: lesson.id, topicId: topic.id, subjectId: topic.subjectId },
          });
        } else {
          const clonedProblem = await this.prisma.contestProblem.create({
            data: {
              title: prob.title,
              description: prob.description,
              timeLimitMs: prob.timeLimitMs,
              memoryLimitMb: prob.memoryLimitMb,
              orderIndex: prob.orderIndex,
              category: prob.category,
              subtopic: prob.subtopic,
              points: prob.points,
              subjectId: topic.subjectId,
              topicId: topic.id,
              lessonId: lesson.id,
              problemType: prob.problemType,
              sqlInitScript: prob.sqlInitScript,
              expectedOutputJson: prob.expectedOutputJson,
              webTemplateCode: prob.webTemplateCode,
            },
          });
          if (prob.testCases && prob.testCases.length > 0) {
            await this.prisma.contestTestCase.createMany({
              data: prob.testCases.map((tc) => ({
                problemId: clonedProblem.id,
                input: tc.input,
                expectedOutput: tc.expectedOutput,
                isSample: tc.isSample,
                isHidden: tc.isHidden,
              })),
            });
          }
        }
      }
    }

    return this.findLesson(lesson.id);
  }

  async updateLesson(id: string, dto: UpdateLessonDto, problemIds?: string[]) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id } });
    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    await (this.prisma.lesson as any).update({
      where: { id },
      data: {
        title: dto.title,
        content: dto.content,
        orderIndex: dto.orderIndex,
        videoUrl: dto.videoUrl !== undefined ? dto.videoUrl : lesson.videoUrl,
        attachmentFileId: dto.attachmentFileId !== undefined ? (dto.attachmentFileId || null) : lesson.attachmentFileId,
        attachmentFilesJson: dto.attachmentFilesJson !== undefined ? dto.attachmentFilesJson : (lesson as any).attachmentFilesJson,
        lessonType: dto.lessonType !== undefined ? dto.lessonType : (lesson as any).lessonType,
        learningObjectivesJson: dto.learningObjectivesJson !== undefined ? dto.learningObjectivesJson : (lesson as any).learningObjectivesJson,
        prerequisitesJson: dto.prerequisitesJson !== undefined ? dto.prerequisitesJson : (lesson as any).prerequisitesJson,
      },
    });

    if (problemIds !== undefined) {
      const currentLessonProblems = await this.prisma.contestProblem.findMany({
        where: { lessonId: id },
        select: { id: true },
      });
      const currentIds = currentLessonProblems.map((p) => p.id);

      const removedIds = currentIds.filter((pid) => !problemIds.includes(pid));
      if (removedIds.length > 0) {
        await this.prisma.contestProblem.updateMany({
          where: { id: { in: removedIds } },
          data: { lessonId: null },
        });
      }

      for (const pid of problemIds) {
        const prob = await this.prisma.contestProblem.findUnique({
          where: { id: pid },
          include: { testCases: true },
        });
        if (!prob) continue;

        if (!prob.lessonId || prob.lessonId === id) {
          await this.prisma.contestProblem.update({
            where: { id: pid },
            data: { lessonId: id, topicId: lesson.topicId, subjectId: prob.subjectId },
          });
        } else {
          const clonedProblem = await this.prisma.contestProblem.create({
            data: {
              title: prob.title,
              description: prob.description,
              timeLimitMs: prob.timeLimitMs,
              memoryLimitMb: prob.memoryLimitMb,
              orderIndex: prob.orderIndex,
              category: prob.category,
              subtopic: prob.subtopic,
              points: prob.points,
              subjectId: prob.subjectId,
              topicId: lesson.topicId,
              lessonId: id,
              problemType: prob.problemType,
              sqlInitScript: prob.sqlInitScript,
              expectedOutputJson: prob.expectedOutputJson,
              webTemplateCode: prob.webTemplateCode,
            },
          });

          if (prob.testCases && prob.testCases.length > 0) {
            await this.prisma.contestTestCase.createMany({
              data: prob.testCases.map((tc) => ({
                problemId: clonedProblem.id,
                input: tc.input,
                expectedOutput: tc.expectedOutput,
                isSample: tc.isSample,
                isHidden: tc.isHidden,
              })),
            });
          }
        }
      }
    }

    return this.findLesson(id);
  }

  async removeLesson(id: string) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id } });
    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    await this.prisma.contestProblem.updateMany({
      where: { lessonId: id },
      data: { lessonId: null },
    });

    return this.prisma.lesson.delete({ where: { id } });
  }

  async checkLessonCompletionStatus(
    studentId: string,
    lessonId: string,
    watchedSeconds: number,
    durationSeconds: number,
    maxPositionSeconds: number,
  ) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        problems: {
          select: { id: true, title: true },
        },
      },
    });

    if (!lesson) {
      return {
        isVideoCompleted: false,
        isExercisesCompleted: true,
        isLessonCompleted: false,
        totalProblems: 0,
        solvedProblems: 0,
      };
    }

    const existingProg = await this.prisma.studentLessonProgress.findUnique({
      where: { studentId_lessonId: { studentId, lessonId } },
      select: { isCompleted: true, completedVia: true },
    });

    if (existingProg?.isCompleted || existingProg?.completedVia === 'PLACEMENT') {
      return {
        isVideoCompleted: true,
        isExercisesCompleted: true,
        isLessonCompleted: true,
        totalProblems: lesson.problems?.length || 0,
        solvedProblems: lesson.problems?.length || 0,
      };
    }

    const hasVideo = Boolean(lesson.videoUrl && lesson.videoUrl.trim().length > 0);
    const isVideoCompleted = !hasVideo || (durationSeconds > 0 && maxPositionSeconds / durationSeconds >= 0.80);

    const allLessonProblems = lesson.problems || [];
    const coreProblems = allLessonProblems.filter((p) => !p.title || !p.title.includes('[Bài Bổ Trợ'));
    const targetProblems = coreProblems.length > 0 ? coreProblems : allLessonProblems;
    const problemIds = targetProblems.map((p) => p.id);
    const totalProblems = problemIds.length;
    let solvedProblems = 0;

    if (totalProblems > 0 && studentId) {
      const [solvedScoreboards, solvedSubmissions, solvedSessions] = await Promise.all([
        this.prisma.contestScoreboard.findMany({
          where: {
            studentId,
            problemId: { in: problemIds },
            isSolved: true,
          },
          select: { problemId: true },
        }),
        this.prisma.contestSubmission.findMany({
          where: {
            studentId,
            problemId: { in: problemIds },
            OR: [
              { result: { verdict: { in: ['AC', 'ACCEPTED', 'PASSED'] } } },
              { result: { success: true } },
              { result: { score: { gte: 80 } } },
            ],
          },
          select: { problemId: true },
        }),
        this.prisma.studentProblemSession.findMany({
          where: {
            studentId,
            problemId: { in: problemIds },
            OR: [
              { isSolved: true },
              { verdict: { in: ['AC', 'ACCEPTED', 'PASSED'] } },
              { score: { gte: 80 } },
            ],
          },
          select: { problemId: true },
        }),
      ]);

      const solvedSet = new Set([
        ...solvedScoreboards.map((s) => s.problemId),
        ...solvedSubmissions.map((s) => s.problemId),
        ...solvedSessions.map((s) => s.problemId),
      ]);
      solvedProblems = solvedSet.size;
    }

    const isExercisesCompleted = totalProblems === 0 || solvedProblems >= totalProblems;
    const isLessonCompleted =
      (isVideoCompleted && isExercisesCompleted) ||
      (totalProblems > 0 && solvedProblems >= totalProblems);

    return {
      isVideoCompleted,
      isExercisesCompleted,
      isLessonCompleted,
      totalProblems,
      solvedProblems,
    };
  }

  async updateStudentLessonProgress(
    studentId: string,
    lessonId: string,
    dto: UpdateLessonProgressDto,
  ) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    const existing = await this.prisma.studentLessonProgress.findUnique({
      where: {
        studentId_lessonId: { studentId, lessonId },
      },
    });

    const currentWatched = existing?.watchedSeconds || 0;
    const currentMax = existing?.maxPositionSeconds || 0;

    const newWatched = dto.watchedSeconds !== undefined ? Math.max(currentWatched, dto.watchedSeconds) : currentWatched;
    const newDuration = dto.durationSeconds !== undefined && dto.durationSeconds > 0 ? dto.durationSeconds : (existing?.durationSeconds || 0);
    const newLast = dto.lastPositionSeconds !== undefined ? dto.lastPositionSeconds : (existing?.lastPositionSeconds || 0);
    const newMax = dto.maxPositionSeconds !== undefined ? Math.max(currentMax, dto.maxPositionSeconds, newLast) : Math.max(currentMax, newLast);

    const completion = await this.checkLessonCompletionStatus(
      studentId,
      lessonId,
      newWatched,
      newDuration,
      newMax,
    );

    const isCompleted = existing?.isCompleted || existing?.completedVia === 'PLACEMENT' || completion.isLessonCompleted;
    const completedAt = existing?.completedAt || (isCompleted ? new Date() : null);

    const savedProgress = await this.prisma.studentLessonProgress.upsert({
      where: {
        studentId_lessonId: { studentId, lessonId },
      },
      create: {
        studentId,
        lessonId,
        watchedSeconds: newWatched,
        durationSeconds: newDuration,
        maxPositionSeconds: newMax,
        lastPositionSeconds: newLast,
        isCompleted,
        completedAt,
      },
      update: {
        watchedSeconds: newWatched,
        durationSeconds: newDuration > 0 ? newDuration : undefined,
        maxPositionSeconds: newMax,
        lastPositionSeconds: newLast,
        isCompleted,
        completedAt: completedAt || (isCompleted ? new Date() : undefined),
      },
    });

    return {
      ...savedProgress,
      isVideoCompleted: completion.isVideoCompleted,
      isExercisesCompleted: completion.isExercisesCompleted,
      totalProblems: completion.totalProblems,
      solvedProblems: completion.solvedProblems,
    };
  }

  async syncLessonCompletionOnProblemSolved(studentId: string, problemId: string) {
    if (!studentId || !problemId) return null;

    try {
      const problem = await this.prisma.contestProblem.findUnique({
        where: { id: problemId },
        select: { lessonId: true },
      });

      if (!problem || !problem.lessonId) return null;

      const lessonId = problem.lessonId;
      const existing = await this.prisma.studentLessonProgress.findUnique({
        where: { studentId_lessonId: { studentId, lessonId } },
      });

      const watchedSeconds = existing?.watchedSeconds || 0;
      const durationSeconds = existing?.durationSeconds || 0;
      const maxPositionSeconds = existing?.maxPositionSeconds || 0;

      const completion = await this.checkLessonCompletionStatus(
        studentId,
        lessonId,
        watchedSeconds,
        durationSeconds,
        maxPositionSeconds,
      );

      const isCompleted =
        existing?.isCompleted ||
        existing?.completedVia === 'PLACEMENT' ||
        completion.isLessonCompleted ||
        (completion.isExercisesCompleted && completion.totalProblems > 0);

      if (isCompleted) {
        return await this.prisma.studentLessonProgress.upsert({
          where: { studentId_lessonId: { studentId, lessonId } },
          create: {
            studentId,
            lessonId,
            watchedSeconds,
            durationSeconds,
            maxPositionSeconds,
            isCompleted: true,
            completedAt: new Date(),
          },
          update: {
            isCompleted: true,
            completedAt: existing?.completedAt || new Date(),
          },
        });
      }
    } catch (err) {
      this.logger.error(`Failed to sync lesson completion on problem ${problemId} solved:`, err);
    }
    return null;
  }

  async getStudentLessonProgress(studentId: string, lessonId: string) {
    const progress = await this.prisma.studentLessonProgress.findUnique({
      where: {
        studentId_lessonId: { studentId, lessonId },
      },
    });

    const completion = await this.checkLessonCompletionStatus(
      studentId,
      lessonId,
      progress?.watchedSeconds || 0,
      progress?.durationSeconds || 0,
      progress?.maxPositionSeconds || 0,
    );

    const isExempted = progress?.isCompleted || progress?.completedVia === 'PLACEMENT';

    return {
      ...(progress || {
        studentId,
        lessonId,
        watchedSeconds: 0,
        durationSeconds: 0,
        maxPositionSeconds: 0,
        lastPositionSeconds: 0,
        isCompleted: isExempted || completion.isLessonCompleted,
        completedAt: null,
        lastWatchedAt: null,
      }),
      isCompleted: isExempted || completion.isLessonCompleted,
      isVideoCompleted: isExempted || completion.isVideoCompleted,
      isExercisesCompleted: isExempted || completion.isExercisesCompleted,
      totalProblems: completion.totalProblems,
      solvedProblems: completion.solvedProblems,
    };
  }

  async getStudentSubjectProgress(studentId: string, subjectId: string) {
    const lessons = await this.prisma.lesson.findMany({
      where: {
        topic: { subjectId },
      },
      select: { id: true },
    });

    const lessonIds = lessons.map((l) => l.id);

    const [existingProgresses, problemSessions] = await Promise.all([
      this.prisma.studentLessonProgress.findMany({
        where: {
          studentId,
          lessonId: { in: lessonIds },
        },
      }),
      this.prisma.studentProblemSession.findMany({
        where: {
          studentId,
          problem: {
            OR: [
              { subjectId },
              { topic: { subjectId } },
              { lesson: { topic: { subjectId } } },
            ],
          },
        },
        select: {
          durationSeconds: true,
          lastActiveAt: true,
          createdAt: true,
        },
      }),
    ]);

    const progressMap = new Map<string, any>();
    existingProgresses.forEach((p) => progressMap.set(p.lessonId, p));

    const finalLessonProgresses: any[] = [];

    for (const lessonId of lessonIds) {
      const existing = progressMap.get(lessonId);
      const watchedSeconds = existing?.watchedSeconds || 0;
      const durationSeconds = existing?.durationSeconds || 0;
      const maxPositionSeconds = existing?.maxPositionSeconds || 0;

      const completion = await this.checkLessonCompletionStatus(
        studentId,
        lessonId,
        watchedSeconds,
        durationSeconds,
        maxPositionSeconds,
      );

      const isCompleted =
        existing?.isCompleted ||
        existing?.completedVia === 'PLACEMENT' ||
        existing?.completedVia === 'CHALLENGE' ||
        completion.isLessonCompleted ||
        (completion.isExercisesCompleted && completion.totalProblems > 0);

      if (isCompleted && (!existing || !existing.isCompleted)) {
        const upserted = await this.prisma.studentLessonProgress.upsert({
          where: { studentId_lessonId: { studentId, lessonId } },
          create: {
            studentId,
            lessonId,
            watchedSeconds,
            durationSeconds,
            maxPositionSeconds,
            isCompleted: true,
            completedAt: new Date(),
          },
          update: {
            isCompleted: true,
            completedAt: existing?.completedAt || new Date(),
          },
        });
        finalLessonProgresses.push(upserted);
      } else if (existing) {
        finalLessonProgresses.push(existing);
      }
    }

    let totalVideoSeconds = 0;
    let latestWatchedDate: Date | null = null;

    for (const lp of finalLessonProgresses) {
      const watched = Math.max(lp.watchedSeconds || 0, lp.maxPositionSeconds || 0);
      totalVideoSeconds += watched;
      if (lp.lastWatchedAt) {
        if (!latestWatchedDate || lp.lastWatchedAt > latestWatchedDate) {
          latestWatchedDate = lp.lastWatchedAt;
        }
      }
    }

    let totalExerciseSeconds = 0;
    let latestSessionDate: Date | null = null;

    for (const ps of problemSessions) {
      totalExerciseSeconds += ps.durationSeconds || 0;
      const activeDate = ps.lastActiveAt || ps.createdAt;
      if (activeDate) {
        if (!latestSessionDate || activeDate > latestSessionDate) {
          latestSessionDate = activeDate;
        }
      }
    }

    let lastLearnedAt: Date | null = null;
    if (latestWatchedDate && latestSessionDate) {
      lastLearnedAt = latestWatchedDate > latestSessionDate ? latestWatchedDate : latestSessionDate;
    } else {
      lastLearnedAt = latestWatchedDate || latestSessionDate || null;
    }

    const totalLearningSeconds = Math.round(totalVideoSeconds + totalExerciseSeconds);

    return {
      lessonProgresses: finalLessonProgresses,
      totalVideoSeconds: Math.round(totalVideoSeconds),
      totalExerciseSeconds: Math.round(totalExerciseSeconds),
      totalLearningSeconds,
      lastLearnedAt,
    };
  }

  async getTeacherLessonProgress(lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { include: { subject: true } } },
    });
    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    const students = await this.prisma.student.findMany({
      select: {
        id: true,
        name: true,
        sbd: true,
        username: true,
        email: true,
      },
      orderBy: { name: 'asc' },
    });

    const progresses = await this.prisma.studentLessonProgress.findMany({
      where: { lessonId },
    });

    const progressMap = new Map(progresses.map((p) => [p.studentId, p]));

    return students.map((std) => {
      const prog = progressMap.get(std.id);
      return {
        student: std,
        progress: prog || {
          watchedSeconds: 0,
          durationSeconds: 0,
          maxPositionSeconds: 0,
          lastPositionSeconds: 0,
          isCompleted: false,
          completedAt: null,
          lastWatchedAt: null,
        },
      };
    });
  }

  async getTeacherSubjectProgress(subjectId: string) {
    const lessons = await this.prisma.lesson.findMany({
      where: { topic: { subjectId } },
      select: {
        id: true,
        title: true,
        videoUrl: true,
        topic: { select: { name: true } },
        problems: { select: { id: true, title: true } },
      },
      orderBy: { orderIndex: 'asc' },
    });

    const lessonIds = lessons.map((l) => l.id);
    const allProblemIds = lessons.flatMap((l) => l.problems.map((p) => p.id));

    const [progresses, solvedScoreboards, solvedSubmissions, solvedSessions, problemSessions] = await Promise.all([
      this.prisma.studentLessonProgress.findMany({
        where: { lessonId: { in: lessonIds } },
      }),
      allProblemIds.length > 0
        ? this.prisma.contestScoreboard.findMany({
            where: { problemId: { in: allProblemIds }, isSolved: true },
            select: { studentId: true, problemId: true },
          })
        : Promise.resolve([] as { studentId: string; problemId: string }[]),
      allProblemIds.length > 0
        ? this.prisma.contestSubmission.findMany({
            where: {
              problemId: { in: allProblemIds },
              OR: [
                { result: { verdict: { in: ['AC', 'ACCEPTED', 'PASSED'] } } },
                { result: { success: true } },
                { result: { score: { gte: 80 } } },
              ],
            },
            select: { studentId: true, problemId: true },
          })
        : Promise.resolve([] as { studentId: string; problemId: string }[]),
      allProblemIds.length > 0
        ? this.prisma.studentProblemSession.findMany({
            where: {
              problemId: { in: allProblemIds },
              OR: [
                { isSolved: true },
                { verdict: { in: ['AC', 'ACCEPTED', 'PASSED'] } },
                { score: { gte: 80 } },
              ],
            },
            select: { studentId: true, problemId: true },
          })
        : Promise.resolve([] as { studentId: string; problemId: string }[]),
      allProblemIds.length > 0
        ? this.prisma.studentProblemSession.findMany({
            where: { problemId: { in: allProblemIds } },
            select: { studentId: true },
          })
        : Promise.resolve([] as { studentId: string }[]),
    ]);

    const activeStudentIds = new Set<string>([
      ...progresses.filter((p) => p.watchedSeconds > 0 || p.lastPositionSeconds > 0 || p.isCompleted).map((p) => p.studentId),
      ...solvedScoreboards.map((s) => s.studentId),
      ...solvedSubmissions.map((s) => s.studentId),
      ...solvedSessions.map((s) => s.studentId),
      ...problemSessions.map((ps) => ps.studentId),
    ]);

    const students = await this.prisma.student.findMany({
      where: {
        canAccessCourses: true,
        ...(activeStudentIds.size > 0 ? { id: { in: Array.from(activeStudentIds) } } : {}),
      },
      select: {
        id: true,
        name: true,
        sbd: true,
        username: true,
        email: true,
        canAccessCourses: true,
      },
      orderBy: { name: 'asc' },
    });

    const solvedMap = new Set<string>();
    solvedScoreboards.forEach((sb) => solvedMap.add(`${sb.studentId}_${sb.problemId}`));
    solvedSubmissions.forEach((sub) => solvedMap.add(`${sub.studentId}_${sub.problemId}`));
    solvedSessions.forEach((ss) => solvedMap.add(`${ss.studentId}_${ss.problemId}`));

    const enrichedProgresses = progresses.map((p) => {
      const les = lessons.find((l) => l.id === p.lessonId);
      const probIds = (les?.problems || []).map((pr) => pr.id);
      const totalProblems = probIds.length;
      let solvedCount = 0;
      probIds.forEach((pid) => {
        if (solvedMap.has(`${p.studentId}_${pid}`)) solvedCount++;
      });

      const hasVideo = Boolean(les?.videoUrl && les.videoUrl.trim().length > 0);
      const hasInteracted = Boolean(
        (p.watchedSeconds && p.watchedSeconds > 0) ||
        (p.lastPositionSeconds && p.lastPositionSeconds > 0) ||
        p.lastWatchedAt ||
        solvedCount > 0
      );
      const isVideoCompleted = !hasVideo || (p.durationSeconds > 0 && p.maxPositionSeconds / p.durationSeconds >= 0.80);
      const isExercisesCompleted = totalProblems === 0 || solvedCount >= totalProblems;
      const isLessonCompleted = hasInteracted && isVideoCompleted && isExercisesCompleted;

      return {
        ...p,
        isCompleted: isLessonCompleted,
        isVideoCompleted,
        isExercisesCompleted,
        totalProblems,
        solvedProblems: solvedCount,
      };
    });

    return {
      lessons,
      students,
      progresses: enrichedProgresses,
    };
  }

  async getTeacherSubjectDashboardAnalytics(
    subjectId: string,
    filterParams?: { startDate?: string; endDate?: string; preset?: string },
  ) {
    const subject = await this.prisma.subject.findUnique({
      where: { id: subjectId },
      include: {
        topics: {
          include: {
            lessons: {
              include: {
                problems: true,
              },
            },
          },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });

    if (!subject) {
      throw new NotFoundException(`Không tìm thấy môn học với ID: ${subjectId}`);
    }

    let filterStart: Date | undefined = undefined;
    let filterEnd: Date | undefined = undefined;
    const preset = filterParams?.preset;
    const now = new Date();

    if (preset === 'all') {
      filterStart = undefined;
      filterEnd = undefined;
    } else if (filterParams?.startDate && filterParams?.endDate) {
      const s = filterParams.startDate.includes('T') ? filterParams.startDate : `${filterParams.startDate}T00:00:00.000Z`;
      const e = filterParams.endDate.includes('T') ? filterParams.endDate : `${filterParams.endDate}T23:59:59.999Z`;
      filterStart = new Date(s);
      filterEnd = new Date(e);
      if (isNaN(filterStart.getTime())) filterStart = undefined;
      if (isNaN(filterEnd.getTime())) filterEnd = undefined;
    } else if (preset === '7d') {
      filterStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      filterEnd = now;
    } else if (preset === '14d') {
      filterStart = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
      filterEnd = now;
    } else if (preset === '30d') {
      filterStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      filterEnd = now;
    } else if (preset === 'month') {
      filterStart = new Date('2025-05-01T00:00:00Z');
      filterEnd = new Date('2025-05-31T23:59:59Z');
    }

    const lessons = subject.topics.flatMap((t) => t.lessons);
    const lessonIds = lessons.map((l) => l.id);
    const problems = lessons.flatMap((l) => l.problems);
    const problemIds = problems.map((p) => p.id);

    const submissionWhere: any = { problemId: { in: problemIds } };
    const sessionWhere: any = { problemId: { in: problemIds } };
    const progressWhere: any = { lessonId: { in: lessonIds } };
    const aiQuizWhere: any = { lessonId: { in: lessonIds } };
    const aiExerciseWhere: any = { lessonId: { in: lessonIds } };
    const challengeAttemptWhere: any = { lessonId: { in: lessonIds } };

    if (filterStart || filterEnd) {
      const rangeClause: any = {};
      if (filterStart) rangeClause.gte = filterStart;
      if (filterEnd) rangeClause.lte = filterEnd;

      submissionWhere.createdAt = rangeClause;
      sessionWhere.createdAt = rangeClause;
      progressWhere.OR = [{ lastWatchedAt: rangeClause }, { createdAt: rangeClause }];
      aiQuizWhere.createdAt = rangeClause;
      aiExerciseWhere.createdAt = rangeClause;
      challengeAttemptWhere.createdAt = rangeClause;
    }

    const [students, progresses, submissions, sessions, aiQuizzes, aiExercises, challengeAttempts] = await Promise.all([
      this.prisma.student.findMany({
        where: { canAccessCourses: true },
        select: { id: true, name: true, sbd: true, email: true, username: true },
        orderBy: { name: 'asc' },
      }),
      lessonIds.length > 0
        ? this.prisma.studentLessonProgress.findMany({
            where: progressWhere,
          })
        : Promise.resolve([] as any[]),
      problemIds.length > 0
        ? this.prisma.contestSubmission.findMany({
            where: submissionWhere,
            include: { result: true },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([] as any[]),
      problemIds.length > 0
        ? this.prisma.studentProblemSession.findMany({
            where: sessionWhere,
          })
        : Promise.resolve([] as any[]),
      lessonIds.length > 0
        ? this.prisma.aiInsertedQuiz.findMany({
            where: aiQuizWhere,
          })
        : Promise.resolve([] as any[]),
      lessonIds.length > 0
        ? this.prisma.aiInsertedExercise.findMany({
            where: aiExerciseWhere,
          })
        : Promise.resolve([] as any[]),
      lessonIds.length > 0
        ? this.prisma.studentChallengeAttempt.findMany({
            where: challengeAttemptWhere,
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([] as any[]),
    ]);

    const totalStudents = students.length;
    const totalLessons = lessons.length;

    const studentStatsMap = new Map<
      string,
      { completedLessons: number; totalScore: number; submissionsCount: number; watchedSec: number }
    >();

    for (const std of students) {
      studentStatsMap.set(std.id, {
        completedLessons: 0,
        totalScore: 0,
        submissionsCount: 0,
        watchedSec: 0,
      });
    }

    for (const p of progresses) {
      const stat = studentStatsMap.get(p.studentId);
      if (stat) {
        stat.watchedSec += Math.max(p.watchedSeconds || 0, p.maxPositionSeconds || 0);
        if (p.isCompleted || (p.durationSeconds > 0 && p.maxPositionSeconds / p.durationSeconds >= 0.8)) {
          stat.completedLessons += 1;
        }
      }
    }

    for (const sub of submissions) {
      const stat = studentStatsMap.get(sub.studentId);
      if (stat) {
        stat.submissionsCount += 1;
        const score = sub.result?.score ?? (sub.result?.verdict === 'AC' || sub.result?.verdict === 'ACCEPTED' ? 100 : 0);
        stat.totalScore += score;
      }
    }

    let totalCompletedLessonsSum = 0;
    let excelStudentsCount = 0;
    studentStatsMap.forEach((stat) => {
      totalCompletedLessonsSum += stat.completedLessons;
      const pct = totalLessons > 0 ? Math.round((stat.completedLessons / totalLessons) * 100) : 0;
      if (pct >= 80) excelStudentsCount++;
    });

    const completionRatePct = (totalStudents > 0 && totalLessons > 0)
      ? Number(((totalCompletedLessonsSum / (totalStudents * totalLessons)) * 100).toFixed(1))
      : 0;

    const precheckStudentIds = new Set<string>([
      ...challengeAttempts.map((a) => a.studentId),
      ...submissions.map((s) => s.studentId),
      ...sessions.map((s) => s.studentId),
    ]);
    const precheckStudentsCount = precheckStudentIds.size;
    const precheckRatePct = totalStudents > 0
      ? Number(((precheckStudentsCount / totalStudents) * 100).toFixed(1))
      : 0;

    const passedPrecheckStudentIds = new Set<string>([
      ...challengeAttempts.filter((a) => a.isPassed || a.score >= 90).map((a) => a.studentId),
      ...submissions.filter((s) => (s.result?.score ?? 0) >= 80 || s.result?.verdict === 'AC').map((s) => s.studentId),
    ]);
    const precheckPassedCount = passedPrecheckStudentIds.size;
    const precheckPassRatePct = precheckStudentsCount > 0
      ? Number(((precheckPassedCount / precheckStudentsCount) * 100).toFixed(1))
      : 0;

    const aiInsertStudentIds = new Set<string>([
      ...aiQuizzes.map((q) => q.studentId),
      ...aiExercises.map((e) => e.studentId),
    ]);
    const aiInsertStudentsCount = aiInsertStudentIds.size;

    const allScores: number[] = [
      ...challengeAttempts.map((a) => a.score),
      ...submissions.map((s) => s.result?.score ?? (s.result?.verdict === 'AC' || s.result?.verdict === 'ACCEPTED' ? 100 : 0)),
    ];
    let totalScoreSum = 0;
    allScores.forEach((s) => {
      totalScoreSum += s;
    });

    const averageScore = allScores.length > 0
      ? Number(((totalScoreSum / allScores.length) / 10).toFixed(1))
      : 0;

    const topicsProgress = subject.topics.map((t) => {
      const tLessons = t.lessons;
      const tLessonIds = new Set(tLessons.map((l) => l.id));
      const tProblems = tLessons.flatMap((l) => l.problems);
      const tProblemIds = new Set(tProblems.map((p) => p.id));

      const tProgresses = progresses.filter((p) => tLessonIds.has(p.lessonId));
      const tCompletedLessons = tProgresses.filter((p) => p.isCompleted).length;
      const totalTLessons = tLessons.length;
      const completionPct = (totalStudents > 0 && totalTLessons > 0)
        ? Math.min(100, Math.round((tCompletedLessons / (totalStudents * totalTLessons)) * 100))
        : 0;

      const tChallengeAttempts = challengeAttempts.filter((a) => tLessonIds.has(a.lessonId));
      let precheckPct = 0;
      if (tChallengeAttempts.length > 0) {
        const tScoreSum = tChallengeAttempts.reduce((sum, a) => sum + a.score, 0);
        precheckPct = Math.round(tScoreSum / tChallengeAttempts.length);
      } else if (totalStudents > 0) {
        const tSubmissions = submissions.filter((s) => tProblemIds.has(s.problemId));
        const tPrecheckStudents = new Set(tSubmissions.map((s) => s.studentId)).size;
        precheckPct = Math.min(100, Math.round((tPrecheckStudents / totalStudents) * 100));
      }

      const tAllScores: number[] = [
        ...tChallengeAttempts.map((a) => a.score),
        ...submissions.filter((s) => tProblemIds.has(s.problemId)).map((s) => s.result?.score ?? (s.result?.verdict === 'AC' ? 100 : 0)),
      ];
      const topicAvgScore = tAllScores.length > 0
        ? Number(((tAllScores.reduce((acc, v) => acc + v, 0) / tAllScores.length) / 10).toFixed(1))
        : 0;

      const tQuizzes = aiQuizzes.filter((q) => tLessonIds.has(q.lessonId));
      const tExercises = aiExercises.filter((e) => tLessonIds.has(e.lessonId));
      const aiInsertCount = tQuizzes.length + tExercises.length;

      return {
        topicId: t.id,
        topicName: t.name,
        completionPct,
        precheckPct,
        aiInsertCount,
        averageScore: topicAvgScore,
      };
    });

    let distPassed = 0;
    let distAvg = 0;
    let distLow = 0;

    challengeAttempts.forEach((attempt) => {
      if (attempt.score >= 90) distPassed++;
      else if (attempt.score >= 50) distAvg++;
      else distLow++;
    });

    const totalDistAttempts = challengeAttempts.length;

    const precheckDistribution = {
      totalParticipated: totalDistAttempts > 0 ? totalDistAttempts : precheckStudentsCount,
      passed: { count: distPassed, pct: totalDistAttempts > 0 ? Number(((distPassed / totalDistAttempts) * 100).toFixed(1)) : 0 },
      average: { count: distAvg, pct: totalDistAttempts > 0 ? Number(((distAvg / totalDistAttempts) * 100).toFixed(1)) : 0 },
      low: { count: distLow, pct: totalDistAttempts > 0 ? Number(((distLow / totalDistAttempts) * 100).toFixed(1)) : 0 },
    };

    const startDateForTrend = filterStart || (submissions.length > 0 ? new Date(submissions[0].createdAt) : new Date(now.getTime() - 30 * 86400000));
    const endDateForTrend = filterEnd || now;
    const timeSpanMs = Math.max(86400000, endDateForTrend.getTime() - startDateForTrend.getTime());
    const stepMs = timeSpanMs / 6;

    const timeSeriesTrend = Array.from({ length: 7 }).map((_, i) => {
      const pointDate = new Date(startDateForTrend.getTime() + i * stepMs);
      const day = String(pointDate.getDate()).padStart(2, '0');
      const month = String(pointDate.getMonth() + 1).padStart(2, '0');
      const dateLabel = `${day}/${month}`;

      const pointSubmissions = submissions.filter((s) => new Date(s.createdAt) <= pointDate);
      const pointProgresses = progresses.filter((p) => new Date(p.lastWatchedAt || p.createdAt || 0) <= pointDate);

      const pointCompletedLessons = pointProgresses.filter((p) => p.isCompleted).length;
      const pointCompPct = (totalStudents > 0 && totalLessons > 0)
        ? Number(((pointCompletedLessons / (totalStudents * totalLessons)) * 100).toFixed(1))
        : 0;

      const pointPrecheckCount = new Set(pointSubmissions.map((s) => s.studentId)).size;
      const pointPrecheckPct = totalStudents > 0
        ? Number(((pointPrecheckCount / totalStudents) * 100).toFixed(1))
        : 0;

      let pointScoreSum = 0;
      pointSubmissions.forEach((s) => {
        const score = s.result?.score ?? (s.result?.verdict === 'AC' ? 100 : 0);
        pointScoreSum += score;
      });
      const pointAvgScore = pointSubmissions.length > 0
        ? Number(((pointScoreSum / pointSubmissions.length) / 10).toFixed(1))
        : 0;

      return {
        dateLabel,
        lessonCompletionPct: pointCompPct,
        precheckPct: pointPrecheckPct,
        averageScore: pointAvgScore,
      };
    });

    const activeStudentList = students.filter((std) => {
      const stat = studentStatsMap.get(std.id);
      return stat && (stat.completedLessons > 0 || stat.submissionsCount > 0 || stat.watchedSec > 0);
    });

    const studentRankings = activeStudentList.map((std) => {
      const stat = studentStatsMap.get(std.id)!;
      const avgS = stat.submissionsCount > 0 ? stat.totalScore / stat.submissionsCount / 10 : 0;
      return {
        studentId: std.id,
        name: std.name || std.username || 'Sinh viên',
        sbd: std.sbd,
        completedLessons: stat.completedLessons,
        score: Number(avgS.toFixed(1)),
      };
    });

    studentRankings.sort((a, b) => b.score - a.score || b.completedLessons - a.completedLessons);

    const topStudents = studentRankings.slice(0, 5).map((std, idx) => ({
      rank: idx + 1,
      studentId: std.studentId,
      name: std.name,
      avatarLetter: (std.name || 'S').charAt(0).toUpperCase(),
      statusBadge: 'Chủ động cao',
      score: std.score,
    }));

    const attentionIssues: Array<{ type: 'DANGER' | 'WARNING' | 'INFO'; title: string; subtitle: string }> = [];
    const unparticipatedCount = totalStudents - precheckStudentsCount;
    if (unparticipatedCount > 0) {
      attentionIssues.push({
        type: 'DANGER',
        title: `${unparticipatedCount} sinh viên chưa tham gia Pre-check`,
        subtitle: 'Khuyến khích sinh viên thử thách để rút ngắn thời gian học.',
      });
    }

    const lowAvgStudentsCount = Array.from(studentStatsMap.values()).filter((s) => s.submissionsCount > 0 && (s.totalScore / s.submissionsCount) < 50).length;
    if (lowAvgStudentsCount > 0) {
      attentionIssues.push({
        type: 'WARNING',
        title: `${lowAvgStudentsCount} sinh viên có điểm trung bình < 5`,
        subtitle: 'Cần hỗ trợ và theo dõi sát sao.',
      });
    }

    const lowestTopic = topicsProgress.length > 0 ? [...topicsProgress].sort((a, b) => a.completionPct - b.completionPct)[0] : null;
    if (lowestTopic && lowestTopic.completionPct < 100) {
      attentionIssues.push({
        type: 'INFO',
        title: `${lowestTopic.topicName} có tỷ lệ hoàn thành thấp nhất (${lowestTopic.completionPct}%)`,
        subtitle: 'Cân nhắc bổ sung tài liệu hoặc buổi hỗ trợ.',
      });
    }

    const studentSubmissionMap = new Map<string, { total: number; acCount: number }>();
    for (const sub of submissions) {
      if (!studentSubmissionMap.has(sub.studentId)) {
        studentSubmissionMap.set(sub.studentId, { total: 0, acCount: 0 });
      }
      const entry = studentSubmissionMap.get(sub.studentId)!;
      entry.total += 1;
      const isAc = sub.result?.verdict === 'AC' || sub.result?.verdict === 'ACCEPTED' || (sub.result?.score ?? 0) >= 80;
      if (isAc) entry.acCount += 1;
    }

    const lowestAcStudents = students
      .filter((s) => studentSubmissionMap.has(s.id) && (studentSubmissionMap.get(s.id)!.total >= 1))
      .map((s) => {
        const entry = studentSubmissionMap.get(s.id)!;
        return {
          name: s.name || s.username || 'Sinh viên',
          sbd: s.sbd || '',
          acRate: entry.total > 0 ? Number(((entry.acCount / entry.total) * 100).toFixed(1)) : 0,
          totalSubmissions: entry.total,
          acCount: entry.acCount,
        };
      })
      .sort((a, b) => a.acRate - b.acRate)
      .slice(0, 10);

    if (lowestAcStudents.length > 0 && lowestAcStudents[0].acRate < 50) {
      attentionIssues.push({
        type: 'DANGER',
        title: `${lowestAcStudents[0].name} có tỷ lệ AC thấp nhất (${lowestAcStudents[0].acRate}%)`,
        subtitle: `${lowestAcStudents[0].acCount}/${lowestAcStudents[0].totalSubmissions} bài nộp đạt — cần hỗ trợ đặc biệt.`,
      });
    }

    const slowestLearners = students
      .filter((s) => studentStatsMap.has(s.id))
      .map((s) => {
        const stat = studentStatsMap.get(s.id)!;
        return {
          name: s.name || s.username || 'Sinh viên',
          sbd: s.sbd || '',
          watchedMinutes: Math.round(stat.watchedSec / 60),
          completedLessons: stat.completedLessons,
        };
      })
      .sort((a, b) => a.watchedMinutes - b.watchedMinutes)
      .slice(0, 10);

    if (slowestLearners.length > 0 && slowestLearners[0].watchedMinutes < 30) {
      attentionIssues.push({
        type: 'WARNING',
        title: `${slowestLearners[0].name} học ít nhất (${slowestLearners[0].watchedMinutes} phút)`,
        subtitle: `Hoàn thành ${slowestLearners[0].completedLessons} bài học — cần theo dõi.`,
      });
    }

    const studentAttemptCountMap = new Map<string, number>();
    for (const attempt of challengeAttempts) {
      studentAttemptCountMap.set(attempt.studentId, (studentAttemptCountMap.get(attempt.studentId) || 0) + 1);
    }
    for (const session of sessions) {
      studentAttemptCountMap.set(session.studentId, (studentAttemptCountMap.get(session.studentId) || 0) + 1);
    }

    const leastPrecheck = students
      .map((s) => ({
        name: s.name || s.username || 'Sinh viên',
        sbd: s.sbd || '',
        attemptCount: studentAttemptCountMap.get(s.id) || 0,
      }))
      .sort((a, b) => a.attemptCount - b.attemptCount)
      .slice(0, 10);

    const weakestStudents = students
      .filter((s) => {
        const stat = studentStatsMap.get(s.id);
        return stat && stat.submissionsCount > 0;
      })
      .map((s) => {
        const stat = studentStatsMap.get(s.id)!;
        return {
          name: s.name || s.username || 'Sinh viên',
          sbd: s.sbd || '',
          avgScore: Number(((stat.totalScore / stat.submissionsCount) / 10).toFixed(1)),
          totalSubmissions: stat.submissionsCount,
        };
      })
      .sort((a, b) => a.avgScore - b.avgScore)
      .slice(0, 10);

    const studentInsights = {
      lowestAcStudents,
      slowestLearners,
      leastPrecheck,
      weakestStudents,
    };

    const totalQuizQuestions = aiQuizzes.reduce((sum, q) => {
      if (q.totalQuestions && q.totalQuestions > 0) return sum + q.totalQuestions;
      if (q.questionsJson) {
        try {
          return sum + JSON.parse(q.questionsJson).length;
        } catch (e) {}
      }
      return sum;
    }, 0);

    return {
      subject: {
        id: subject.id,
        name: subject.name,
        code: subject.code,
        description: subject.description,
        topicsCount: subject.topics.length,
        lessonsCount: totalLessons,
        problemsCount: problemIds.length,
        studentsCount: totalStudents,
      },
      kpis: {
        completionRatePct,
        completedStudentsCount: excelStudentsCount,
        totalStudentsCount: totalStudents,
        completionTrendPct: 0,

        precheckRatePct,
        precheckStudentsCount,
        precheckTrendPct: 0,

        precheckPassRatePct,
        precheckPassedCount,
        precheckPassTrendPct: 0,

        aiInsertStudentsCount,

        averageScore,
        scoreTrend: 0,
      },
      topicsProgress,
      precheckDistribution,
      aiInsertActivities: {
        quizCount: aiQuizzes.length,
        totalQuizQuestions,
        practiceCount: aiExercises.length,
        studentCount: aiInsertStudentsCount,
      },
      timeSeriesTrend,
      topStudents,
      attentionIssues,
      studentInsights,
    };
  }

  async getTeacherSubjectAiInsertList(subjectId: string) {
    const subject = await this.prisma.subject.findUnique({
      where: { id: subjectId },
      include: {
        topics: {
          include: {
            lessons: true,
          },
        },
      },
    });

    if (!subject) {
      throw new NotFoundException('Học phần không tồn tại.');
    }

    const lessonsMap = new Map<string, string>();
    subject.topics.forEach((t) => {
      t.lessons.forEach((l) => lessonsMap.set(l.id, `${t.name} - ${l.title}`));
    });

    const lessonIds = Array.from(lessonsMap.keys());

    const [quizzes, exercises] = await Promise.all([
      lessonIds.length > 0
        ? this.prisma.aiInsertedQuiz.findMany({
            where: { lessonId: { in: lessonIds } },
            include: {
              student: { select: { id: true, name: true, sbd: true, email: true, username: true } },
            },
            orderBy: { createdAt: 'desc' },
          })
        : [],
      lessonIds.length > 0
        ? this.prisma.aiInsertedExercise.findMany({
            where: { lessonId: { in: lessonIds } },
            include: {
              student: { select: { id: true, name: true, sbd: true, email: true, username: true } },
            },
            orderBy: { createdAt: 'desc' },
          })
        : [],
    ]);

    const formattedQuizzes = quizzes.map((q) => {
      let questions = [];
      try {
        if (q.questionsJson) questions = JSON.parse(q.questionsJson);
      } catch (e) {}
      return {
        id: q.id,
        lessonId: q.lessonId,
        lessonTitle: lessonsMap.get(q.lessonId) || 'Bài học',
        student: q.student,
        totalQuestions: q.totalQuestions || questions.length,
        isCompleted: q.isCompleted,
        score: q.score,
        questions,
        createdAt: q.createdAt,
      };
    });

    const formattedExercises = exercises.map((ex) => {
      let hints = [];
      try {
        if (ex.hintsJson) hints = JSON.parse(ex.hintsJson);
      } catch (e) {}
      return {
        id: ex.id,
        lessonId: ex.lessonId,
        lessonTitle: lessonsMap.get(ex.lessonId) || 'Bài học',
        student: ex.student,
        title: ex.title,
        description: ex.description,
        knowledgeTag: ex.knowledgeTag,
        learningObjectiveId: ex.learningObjectiveId,
        difficulty: ex.difficulty,
        sampleInput: ex.sampleInput,
        sampleOutput: ex.sampleOutput,
        hints,
        isCompleted: ex.isCompleted,
        needsReview: ex.needsReview,
        createdAt: ex.createdAt,
      };
    });

    return {
      subjectId,
      subjectName: subject.name,
      subjectCode: subject.code,
      quizzes: formattedQuizzes,
      exercises: formattedExercises,
    };
  }

  async updateTeacherAiInsertQuiz(
    quizId: string,
    dto: { questions?: any[]; isCompleted?: boolean; score?: number },
  ) {
    const quiz = await this.prisma.aiInsertedQuiz.findUnique({ where: { id: quizId } });
    if (!quiz) throw new NotFoundException('Bài Quiz không tồn tại.');

    const updateData: any = {};
    if (dto.questions) {
      updateData.questionsJson = JSON.stringify(dto.questions);
      updateData.totalQuestions = dto.questions.length;
    }
    if (dto.isCompleted !== undefined) updateData.isCompleted = dto.isCompleted;
    if (dto.score !== undefined) updateData.score = dto.score;

    return this.prisma.aiInsertedQuiz.update({
      where: { id: quizId },
      data: updateData,
    });
  }

  async updateTeacherAiInsertExercise(
    exerciseId: string,
    dto: {
      title?: string;
      description?: string;
      sampleInput?: string;
      sampleOutput?: string;
      hints?: string[];
      difficulty?: string;
      knowledgeTag?: string;
      isCompleted?: boolean;
      needsReview?: boolean;
    },
  ) {
    const exercise = await this.prisma.aiInsertedExercise.findUnique({ where: { id: exerciseId } });
    if (!exercise) throw new NotFoundException('Bài tập thực hành không tồn tại.');

    const updateData: any = {};
    if (dto.title !== undefined) updateData.title = dto.title;
    if (dto.description !== undefined) updateData.description = dto.description;
    if (dto.sampleInput !== undefined) updateData.sampleInput = dto.sampleInput;
    if (dto.sampleOutput !== undefined) updateData.sampleOutput = dto.sampleOutput;
    if (dto.hints !== undefined) updateData.hintsJson = JSON.stringify(dto.hints);
    if (dto.difficulty !== undefined) updateData.difficulty = dto.difficulty;
    if (dto.knowledgeTag !== undefined) updateData.knowledgeTag = dto.knowledgeTag;
    if (dto.isCompleted !== undefined) updateData.isCompleted = dto.isCompleted;
    if (dto.needsReview !== undefined) updateData.needsReview = dto.needsReview;

    return this.prisma.aiInsertedExercise.update({
      where: { id: exerciseId },
      data: updateData,
    });
  }

  async deleteTeacherAiInsertQuiz(quizId: string) {
    return this.prisma.aiInsertedQuiz.delete({ where: { id: quizId } });
  }

  async deleteTeacherAiInsertExercise(exerciseId: string) {
    return this.prisma.aiInsertedExercise.delete({ where: { id: exerciseId } });
  }

  async getStudentSubjectDashboardAnalytics(studentId: string, subjectId: string) {
    const subject = await this.prisma.subject.findUnique({
      where: { id: subjectId },
      include: {
        topics: {
          include: {
            lessons: {
              include: {
                problems: true,
              },
              orderBy: { orderIndex: 'asc' },
            },
          },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });

    if (!subject) {
      throw new NotFoundException('Học phần không tồn tại.');
    }

    let studentInfo: any = await this.prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, name: true, sbd: true, username: true, email: true },
    });
    if (!studentInfo) {
      const user = await this.prisma.user.findUnique({
        where: { id: studentId },
        select: { id: true, name: true, email: true, role: true },
      });
      if (user) {
        studentInfo = { id: user.id, name: user.name, email: user.email, sbd: '', username: user.email };
      } else {
        studentInfo = { id: studentId, name: 'Học viên', sbd: '', username: '', email: '' };
      }
    }

    const topics = subject.topics || [];
    const lessons = topics.flatMap((t) => t.lessons || []);
    const lessonIds = lessons.map((l) => l.id);
    const problems = lessons.flatMap((l) => l.problems || []);
    const problemIds = problems.map((p) => p.id);

    const [
      lessonProgresses,
      problemSessions,
      submissions,
      scoreboards,
      challengeAttempts,
      aiQuizzes,
      aiExercises,
    ] = await Promise.all([
      lessonIds.length > 0
        ? this.prisma.studentLessonProgress.findMany({
            where: { studentId, lessonId: { in: lessonIds } },
          })
        : Promise.resolve([] as any[]),
      problemIds.length > 0
        ? this.prisma.studentProblemSession.findMany({
            where: { studentId, problemId: { in: problemIds } },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([] as any[]),
      problemIds.length > 0
        ? this.prisma.contestSubmission.findMany({
            where: { studentId, problemId: { in: problemIds } },
            include: { result: true },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([] as any[]),
      problemIds.length > 0
        ? this.prisma.contestScoreboard.findMany({
            where: { studentId, problemId: { in: problemIds } },
          })
        : Promise.resolve([] as any[]),
      lessonIds.length > 0
        ? this.prisma.studentChallengeAttempt.findMany({
            where: { studentId, lessonId: { in: lessonIds } },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([] as any[]),
      lessonIds.length > 0
        ? this.prisma.aiInsertedQuiz.findMany({
            where: { studentId, lessonId: { in: lessonIds } },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([] as any[]),
      lessonIds.length > 0
        ? this.prisma.aiInsertedExercise.findMany({
            where: { studentId, lessonId: { in: lessonIds } },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([] as any[]),
    ]);

    const solvedProblemIdsSet = new Set<string>();
    const attemptedProblemIdsSet = new Set<string>();
    const problemBestScoreMap = new Map<string, number>();

    scoreboards.forEach((sb) => {
      if (sb.isSolved) solvedProblemIdsSet.add(sb.problemId);
      const cur = problemBestScoreMap.get(sb.problemId) || 0;
      problemBestScoreMap.set(sb.problemId, Math.max(cur, sb.bestScore || 0));
    });

    submissions.forEach((sub) => {
      const score = sub.result?.score ?? (['AC', 'ACCEPTED', 'PASSED'].includes(sub.result?.verdict || '') ? 100 : 0);
      if (score >= 80 || sub.result?.success || ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result?.verdict || '')) {
        solvedProblemIdsSet.add(sub.problemId);
      } else {
        attemptedProblemIdsSet.add(sub.problemId);
      }
      const cur = problemBestScoreMap.get(sub.problemId) || 0;
      problemBestScoreMap.set(sub.problemId, Math.max(cur, score));
    });

    problemSessions.forEach((ps) => {
      if (ps.isSolved || ['AC', 'ACCEPTED', 'PASSED'].includes(ps.verdict || '')) {
        solvedProblemIdsSet.add(ps.problemId);
      } else if (ps.attemptCount > 0) {
        attemptedProblemIdsSet.add(ps.problemId);
      }
      const cur = problemBestScoreMap.get(ps.problemId) || 0;
      problemBestScoreMap.set(ps.problemId, Math.max(cur, ps.score || 0));
    });

    challengeAttempts.forEach((ca) => {
      const score = ca.score ?? (ca.isPassed ? 100 : 0);
      const itemId = `challenge_${ca.id}`;
      problemBestScoreMap.set(itemId, Math.max(problemBestScoreMap.get(itemId) || 0, score));
      if (ca.isPassed || score >= 80) {
        solvedProblemIdsSet.add(itemId);
      } else {
        attemptedProblemIdsSet.add(itemId);
      }
    });

    aiQuizzes.forEach((aq) => {
      const score = aq.score ?? (aq.isCompleted ? 100 : 0);
      const itemId = `ai_quiz_${aq.id}`;
      problemBestScoreMap.set(itemId, Math.max(problemBestScoreMap.get(itemId) || 0, score));
      if (aq.isCompleted || score >= 80) {
        solvedProblemIdsSet.add(itemId);
      } else if (aq.score != null) {
        attemptedProblemIdsSet.add(itemId);
      }
    });

    aiExercises.forEach((ae) => {
      const score = ae.isCompleted ? 100 : 0;
      const itemId = `ai_exercise_${ae.id}`;
      problemBestScoreMap.set(itemId, Math.max(problemBestScoreMap.get(itemId) || 0, score));
      if (ae.isCompleted) {
        solvedProblemIdsSet.add(itemId);
      } else if (ae.studentCode || ae.needsReview) {
        attemptedProblemIdsSet.add(itemId);
      }
    });

    solvedProblemIdsSet.forEach((pid) => attemptedProblemIdsSet.delete(pid));

    const totalLessonsCount = lessons.length;
    const completedLessonsCount = lessonProgresses.filter((lp) => lp.isCompleted || (lp.durationSeconds > 0 && lp.maxPositionSeconds / lp.durationSeconds >= 0.8)).length;

    const totalProblemsCount = problems.length + challengeAttempts.length + aiQuizzes.length + aiExercises.length;
    const solvedProblemsCount = solvedProblemIdsSet.size;
    const attemptedProblemsCount = attemptedProblemIdsSet.size;
    const notStartedProblemsCount = Math.max(0, totalProblemsCount - solvedProblemsCount - attemptedProblemsCount);

    let sumScore = 0;
    let countedScoreProblems = 0;
    problemBestScoreMap.forEach((score) => {
      sumScore += score;
      countedScoreProblems++;
    });
    const averageScore = countedScoreProblems > 0 ? Number((sumScore / countedScoreProblems).toFixed(1)) : 0;

    let totalVideoSeconds = 0;
    let latestWatchedDate: Date | null = null;
    lessonProgresses.forEach((lp) => {
      totalVideoSeconds += Math.max(lp.watchedSeconds || 0, lp.maxPositionSeconds || 0);
      if (lp.lastWatchedAt) {
        if (!latestWatchedDate || lp.lastWatchedAt > latestWatchedDate) {
          latestWatchedDate = lp.lastWatchedAt;
        }
      }
    });

    let totalExerciseSeconds = 0;
    let latestSessionDate: Date | null = null;
    problemSessions.forEach((ps) => {
      totalExerciseSeconds += ps.durationSeconds || 0;
      const activeDate = ps.lastActiveAt || ps.createdAt;
      if (activeDate) {
        if (!latestSessionDate || activeDate > latestSessionDate) {
          latestSessionDate = activeDate;
        }
      }
    });
    challengeAttempts.forEach((ca) => {
      totalExerciseSeconds += ca.durationSeconds || 0;
      if (ca.createdAt) {
        if (!latestSessionDate || ca.createdAt > latestSessionDate) {
          latestSessionDate = ca.createdAt;
        }
      }
    });
    aiQuizzes.forEach((aq) => {
      const activeDate = aq.completedAt || aq.createdAt;
      if (activeDate) {
        if (!latestSessionDate || activeDate > latestSessionDate) {
          latestSessionDate = activeDate;
        }
      }
    });
    aiExercises.forEach((ae) => {
      const activeDate = ae.completedAt || ae.createdAt;
      if (activeDate) {
        if (!latestSessionDate || activeDate > latestSessionDate) {
          latestSessionDate = activeDate;
        }
      }
    });

    const totalLearningSeconds = Math.round(totalVideoSeconds + totalExerciseSeconds);
    const lastLearnedAt = latestWatchedDate && latestSessionDate
      ? (latestWatchedDate > latestSessionDate ? latestWatchedDate : latestSessionDate)
      : (latestWatchedDate || latestSessionDate || null);

    const activeDatesSet = new Set<string>();
    lessonProgresses.forEach((lp) => {
      if (lp.lastWatchedAt) activeDatesSet.add(new Date(lp.lastWatchedAt).toISOString().split('T')[0]);
    });
    problemSessions.forEach((ps) => {
      const d = ps.lastActiveAt || ps.createdAt;
      if (d) activeDatesSet.add(new Date(d).toISOString().split('T')[0]);
    });
    submissions.forEach((sub) => {
      if (sub.createdAt) activeDatesSet.add(new Date(sub.createdAt).toISOString().split('T')[0]);
    });
    challengeAttempts.forEach((ca) => {
      if (ca.createdAt) activeDatesSet.add(new Date(ca.createdAt).toISOString().split('T')[0]);
    });
    aiQuizzes.forEach((aq) => {
      const d = aq.completedAt || aq.createdAt;
      if (d) activeDatesSet.add(new Date(d).toISOString().split('T')[0]);
    });
    aiExercises.forEach((ae) => {
      const d = ae.completedAt || ae.createdAt;
      if (d) activeDatesSet.add(new Date(d).toISOString().split('T')[0]);
    });

    const todayStr = new Date().toISOString().split('T')[0];
    let learningStreakDays = 0;
    let checkDate = new Date();
    for (let i = 0; i < 30; i++) {
      const dStr = checkDate.toISOString().split('T')[0];
      if (activeDatesSet.has(dStr)) {
        learningStreakDays++;
      } else if (i > 0) {
        break;
      }
      checkDate.setDate(checkDate.getDate() - 1);
    }
    if (learningStreakDays === 0 && activeDatesSet.size > 0) {
      learningStreakDays = 1;
    }

    const now = new Date();
    const dailyTimeline: { date: string; fullDate: string; lessonCount: number; timeMinutes: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dateKey = d.toISOString().split('T')[0];
      const displayDate = `${d.getDate()}/${d.getMonth() + 1}`;

      let dayVideoSec = 0;
      let dayLessonCount = 0;
      lessonProgresses.forEach((lp) => {
        if (lp.lastWatchedAt && new Date(lp.lastWatchedAt).toISOString().split('T')[0] === dateKey) {
          dayVideoSec += Math.max(lp.watchedSeconds || 0, lp.maxPositionSeconds || 0);
          if (lp.isCompleted) dayLessonCount++;
        }
      });

      let dayExerciseSec = 0;
      problemSessions.forEach((ps) => {
        const pDate = ps.lastActiveAt || ps.createdAt;
        if (pDate && new Date(pDate).toISOString().split('T')[0] === dateKey) {
          dayExerciseSec += ps.durationSeconds || 0;
        }
      });
      challengeAttempts.forEach((ca) => {
        if (ca.createdAt && new Date(ca.createdAt).toISOString().split('T')[0] === dateKey) {
          dayExerciseSec += ca.durationSeconds || 180;
        }
      });
      aiQuizzes.forEach((aq) => {
        const d = aq.completedAt || aq.createdAt;
        if (d && new Date(d).toISOString().split('T')[0] === dateKey) {
          dayExerciseSec += 180;
        }
      });
      aiExercises.forEach((ae) => {
        const d = ae.completedAt || ae.createdAt;
        if (d && new Date(d).toISOString().split('T')[0] === dateKey) {
          dayExerciseSec += 300;
        }
      });

      const totalDayMinutes = Math.round((dayVideoSec + dayExerciseSec) / 60);

      dailyTimeline.push({
        date: displayDate,
        fullDate: dateKey,
        lessonCount: dayLessonCount,
        timeMinutes: totalDayMinutes,
      });
    }

    let excellentCount = 0;
    let goodCount = 0;
    let averageCount = 0;
    let weakCount = 0;

    problemBestScoreMap.forEach((score) => {
      if (score >= 90) excellentCount++;
      else if (score >= 70) goodCount++;
      else if (score >= 50) averageCount++;
      else weakCount++;
    });

    const evaluatedTotal = countedScoreProblems || 1;
    const problemDistribution = {
      total: countedScoreProblems,
      excellent: { count: excellentCount, percent: Number(((excellentCount / evaluatedTotal) * 100).toFixed(1)) },
      good: { count: goodCount, percent: Number(((goodCount / evaluatedTotal) * 100).toFixed(1)) },
      average: { count: averageCount, percent: Number(((averageCount / evaluatedTotal) * 100).toFixed(1)) },
      weak: { count: weakCount, percent: Number(((weakCount / evaluatedTotal) * 100).toFixed(1)) },
    };

    const chapterScores = topics.map((t, idx) => {
      const topicProblems = t.lessons.flatMap((l) => l.problems || []);
      const topicProbIds = topicProblems.map((p) => p.id);
      let tSum = 0;
      let tCount = 0;
      topicProbIds.forEach((pid) => {
        if (problemBestScoreMap.has(pid)) {
          tSum += problemBestScoreMap.get(pid)!;
          tCount++;
        }
      });
      const avg = tCount > 0 ? Math.round(tSum / tCount) : 0;
      return {
        chapterIndex: idx + 1,
        topicId: t.id,
        topicName: t.name,
        scorePercent: avg,
      };
    });

    const loSkillsMap = new Map<string, { total: number; solved: number; bestScoreSum: number; lessonTitle: string }>();

    topics.forEach((t) => {
      (t.lessons || []).forEach((l) => {
        let los: any[] = [];
        if (l.learningObjectivesJson) {
          try {
            los = JSON.parse(l.learningObjectivesJson);
          } catch (e) {}
        }

        if (!Array.isArray(los) || los.length === 0) {
          const cleanTitle = l.title.replace(/^(bài|lesson|chương|chapter|module)\s*\d+\s*:\s*/i, '').trim();
          los = [
            { id: `LO1_${l.id}`, title: `Cấu trúc & Cú pháp ${cleanTitle}`, description: `Bản chất lý thuyết & cú pháp ${cleanTitle}` },
            { id: `LO2_${l.id}`, title: `Kỹ thuật ứng dụng ${cleanTitle}`, description: `Vận dụng thuộc tính & phương thức ${cleanTitle}` },
            { id: `LO3_${l.id}`, title: `Thực hành xây dựng ${cleanTitle}`, description: `Hoàn thiện bài tập thực hành ${cleanTitle}` },
          ];
        }

        los.forEach((lo) => {
          let rawLoTitle = lo.title || lo.description || l.title;
          let skillName = rawLoTitle
            .replace(/^hiểu\s*bản\s*chất\s*và\s*vai\s*trò\s*của\s*/i, 'Bản chất & Vai trò: ')
            .replace(/^cú\s*pháp\s*và\s*thẻ\s*chuẩn\s*của\s*/i, 'Cú pháp & Quy chuẩn: ')
            .replace(/^thực\s*hành\s*xây\s*dựng\s*thành\s*phần\s*với\s*/i, 'Thực hành ứng dụng: ')
            .replace(/tổng\s*quan\s*về\s*câu\s*lệnh\s*/i, '')
            .trim();

          const cur = loSkillsMap.get(skillName) || { total: 0, solved: 0, bestScoreSum: 0, lessonTitle: l.title };
          cur.total += 1;

          const isLessonCompleted = lessonProgresses.some((lp) => lp.lessonId === l.id && lp.isCompleted);
          if (isLessonCompleted) {
            cur.solved += 1;
            cur.bestScoreSum += 100;
          } else {
            const lProbIds = (l.problems || []).map((p) => p.id);
            let lScoreSum = 0;
            let lCount = 0;
            lProbIds.forEach((pid) => {
              if (problemBestScoreMap.has(pid)) {
                lScoreSum += problemBestScoreMap.get(pid)!;
                lCount++;
              }
            });
            if (lCount > 0) {
              cur.bestScoreSum += Math.round(lScoreSum / lCount);
            }
          }
          loSkillsMap.set(skillName, cur);
        });
      });
    });

    let skillMastery: { skill: string; percent: number; lessonTitle: string }[] = [];
    if (loSkillsMap.size > 0) {
      loSkillsMap.forEach((val, key) => {
        const pct = val.total > 0 ? Math.round(val.bestScoreSum / val.total) : 0;
        skillMastery.push({
          skill: key,
          percent: Math.min(100, Math.max(0, pct)),
          lessonTitle: val.lessonTitle,
        });
      });
    }

    if (skillMastery.length === 0) {
      problems.forEach((p) => {
        const cat = p.category || p.problemType || 'Thực hành tổng hợp';
        const pct = solvedProblemIdsSet.has(p.id) ? 100 : (problemBestScoreMap.get(p.id) || 0);
        skillMastery.push({ skill: cat, percent: pct, lessonTitle: 'Bài tập học phần' });
      });
    }

    const subjectLessonIds = lessons.map((l) => l.id);

    const [
      subjectSubmissions,
      scoreboardRows,
      subjectProblemSessions,
      lessonProgressRows,
      examAttemptRows,
      globalSubmissions,
      globalLessonProgress,
      rawStudents,
    ]: [any[], any[], any[], any[], any[], any[], any[], any[]] = await Promise.all([
      problemIds.length > 0
        ? this.prisma.contestSubmission.findMany({
            where: { problemId: { in: problemIds } },
            select: {
              studentId: true,
              problemId: true,
              result: { select: { score: true, verdict: true, success: true } },
            },
          })
        : Promise.resolve([] as any[]),

      problemIds.length > 0
        ? this.prisma.contestScoreboard.findMany({
            where: { problemId: { in: problemIds } },
            select: { studentId: true, problemId: true, isSolved: true, bestScore: true },
          })
        : Promise.resolve([] as any[]),

      problemIds.length > 0
        ? this.prisma.studentProblemSession.findMany({
            where: { problemId: { in: problemIds } },
            select: { studentId: true, problemId: true, score: true, isSolved: true },
          })
        : Promise.resolve([] as any[]),

      subjectLessonIds.length > 0
        ? this.prisma.studentLessonProgress.findMany({
            where: { lessonId: { in: subjectLessonIds }, isCompleted: true },
            select: { studentId: true, lessonId: true },
          })
        : Promise.resolve([] as any[]),

      subjectLessonIds.length > 0
        ? this.prisma.studentChallengeAttempt.findMany({
            where: { lessonId: { in: subjectLessonIds } },
            select: { studentId: true, score: true, isPassed: true },
          })
        : Promise.resolve([] as any[]),

      this.prisma.contestSubmission.findMany({
        take: 500,
        select: {
          studentId: true,
          problemId: true,
          result: { select: { score: true, verdict: true, success: true } },
        },
      }),

      this.prisma.studentLessonProgress.findMany({
        where: { isCompleted: true },
        take: 500,
        select: { studentId: true, lessonId: true },
      }),

      this.prisma.student.findMany({
        where: { canAccessCourses: true },
        select: { id: true, name: true, sbd: true, username: true },
      }),
    ]);

    const globalScoreMap = new Map<string, number>();
    globalSubmissions.forEach((sub: any) => {
      const isAc = sub.result?.success || ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result?.verdict || '');
      const pts = sub.result?.score ?? (isAc ? 100 : 0);
      globalScoreMap.set(sub.studentId, (globalScoreMap.get(sub.studentId) || 0) + pts);
    });
    globalLessonProgress.forEach((row: any) => {
      globalScoreMap.set(row.studentId, (globalScoreMap.get(row.studentId) || 0) + 20);
    });

    const studentBestProbMap = new Map<string, Map<string, number>>();
    const setProbScore = (sId: string, pId: string, score: number) => {
      if (!studentBestProbMap.has(sId)) {
        studentBestProbMap.set(sId, new Map());
      }
      const pMap = studentBestProbMap.get(sId)!;
      const cur = pMap.get(pId) || 0;
      pMap.set(pId, Math.max(cur, score));
    };

    subjectSubmissions.forEach((sub: any) => {
      const isAc = sub.result?.success || ['AC', 'ACCEPTED', 'PASSED'].includes(sub.result?.verdict || '');
      const pts = sub.result?.score ?? (isAc ? 100 : 0);
      setProbScore(sub.studentId, sub.problemId, pts);
    });

    scoreboardRows.forEach((row: any) => {
      const pts = row.isSolved ? 100 : (row.bestScore || 0);
      setProbScore(row.studentId, row.problemId, pts);
    });

    subjectProblemSessions.forEach((sess: any) => {
      const pts = sess.isSolved ? 100 : (sess.score || 0);
      setProbScore(sess.studentId, sess.problemId, pts);
    });

    const studentScoreMap = new Map<string, { score: number; solvedCount: number; lessonCount: number }>();
    const getOrCreateStat = (sId: string) => {
      if (!studentScoreMap.has(sId)) {
        studentScoreMap.set(sId, { score: 0, solvedCount: 0, lessonCount: 0 });
      }
      return studentScoreMap.get(sId)!;
    };

    studentBestProbMap.forEach((pMap, sId) => {
      const stat = getOrCreateStat(sId);
      pMap.forEach((pts) => {
        stat.score += pts;
        if (pts >= 90) stat.solvedCount++;
      });
    });

    lessonProgressRows.forEach((row: any) => {
      const stat = getOrCreateStat(row.studentId);
      stat.score += 20;
      stat.lessonCount++;
    });

    examAttemptRows.forEach((row: any) => {
      const stat = getOrCreateStat(row.studentId);
      stat.score += Math.round(row.score || 0);
    });

    const uniqueStudentsMap = new Map<string, typeof rawStudents[0]>();
    rawStudents.forEach((st: any) => {
      const key = (st.name || st.username || st.id).trim().toLowerCase();
      if (st.id === studentId || !uniqueStudentsMap.has(key)) {
        uniqueStudentsMap.set(key, st);
      }
    });

    const leaderboardList = Array.from(uniqueStudentsMap.values()).map((s) => {
      const stat = studentScoreMap.get(s.id);
      const subjectScore = stat ? Math.round(stat.score) : 0;
      const globalScore = Math.round(globalScoreMap.get(s.id) || 0);
      const finalScore = subjectScore > 0 ? subjectScore : (globalScore > 0 ? globalScore : 0);

      const displayName = s.name || s.username || s.sbd || 'Sinh viên';
      return {
        id: s.id,
        name: displayName,
        score: finalScore,
        solvedCount: stat?.solvedCount || 0,
        lessonCount: stat?.lessonCount || 0,
        isCurrent: s.id === studentId,
      };
    });

    leaderboardList.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
      return b.lessonCount - a.lessonCount;
    });

    const weeklyLeaderboard = leaderboardList.map((item, idx) => ({
      rank: idx + 1,
      id: item.id,
      name: item.name,
      score: item.score,
      isCurrent: item.isCurrent,
    }));

    let nextGoalTitle = 'Hoàn thành tất cả các bài học trong môn';
    for (const top of topics) {
      for (const les of top.lessons || []) {
        const prog = lessonProgresses.find((p) => p.lessonId === les.id);
        if (!prog || !prog.isCompleted) {
          nextGoalTitle = `Hoàn thành bài "${les.title}" thuộc ${top.name}`;
          break;
        }
      }
      if (nextGoalTitle !== 'Hoàn thành tất cả các bài học trong môn') break;
    }

    const completedTopicsCount = topics.filter((t) => {
      const tLessons = t.lessons || [];
      if (tLessons.length === 0) return true;
      return tLessons.every((l) => lessonProgresses.some((p) => p.lessonId === l.id && p.isCompleted));
    }).length;
    const overallProgressPercent = totalLessonsCount > 0 ? Math.round((completedLessonsCount / totalLessonsCount) * 100) : 0;

    return {
      studentInfo,
      subjectId,
      totalLessonsCount,
      completedLessonsCount,
      totalProblemsCount,
      solvedProblemsCount,
      attemptedProblemsCount,
      notStartedProblemsCount,
      practiceProblemsCount: problems.length,
      practiceSolvedCount: problems.filter((p) => solvedProblemIdsSet.has(p.id)).length,
      aiInsertedProblemsCount: aiQuizzes.length + aiExercises.length,
      aiInsertedSolvedCount: aiQuizzes.filter((aq) => aq.isCompleted).length + aiExercises.filter((ae) => ae.isCompleted).length,
      challengeTestsCount: challengeAttempts.length,
      challengeTestsSolvedCount: challengeAttempts.filter((ca) => ca.isPassed || (ca.score && ca.score >= 80)).length,
      averageScore,
      totalLearningSeconds,
      lastLearnedAt,
      learningStreakDays,
      dailyTimeline,
      problemDistribution,
      chapterScores,
      skillMastery,
      overview: {
        completedTopicsCount,
        totalTopicsCount: topics.length,
        overallProgressPercent,
        totalLearningSeconds,
        lastLearnedAt,
        weeklyGoal: { solved: solvedProblemsCount, target: Math.max(totalProblemsCount, 5) },
        nextGoal: { title: nextGoalTitle },
      },
      weeklyLeaderboard,
    };
  }

  async getRemedialProblems(subjectId: string) {
    return (this.prisma as any).remedialProblemBank.findMany({
      where: { subjectId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createRemedialProblem(subjectId: string, dto: any) {
    return (this.prisma as any).remedialProblemBank.create({
      data: {
        subjectId,
        skillTag: dto.skillTag || dto.subtopic || 'Input and Output',
        title: dto.title,
        description: dto.description || '',
        problemType: dto.problemType || 'ALGORITHM',
        inputFormat: dto.inputFormat || '',
        outputFormat: dto.outputFormat || '',
        sampleInput: dto.sampleInput || '',
        sampleOutput: dto.sampleOutput || '',
        testCasesJson: dto.testCasesJson || (dto.testCases ? JSON.stringify(dto.testCases) : null),
        timeLimitMs: dto.timeLimitMs ? Number(dto.timeLimitMs) : 1000,
        memoryLimitMb: dto.memoryLimitMb ? Number(dto.memoryLimitMb) : 256,
        difficulty: dto.difficulty || 'EASY',
      },
    });
  }

  async updateRemedialProblem(problemId: string, dto: any) {
    return (this.prisma as any).remedialProblemBank.update({
      where: { id: problemId },
      data: {
        skillTag: dto.skillTag || dto.subtopic,
        title: dto.title,
        description: dto.description || '',
        difficulty: dto.difficulty || 'EASY',
        sampleInput: dto.sampleInput || '',
        sampleOutput: dto.sampleOutput || '',
        testCasesJson: dto.testCasesJson || (dto.testCases ? JSON.stringify(dto.testCases) : null),
      },
    });
  }

  async deleteRemedialProblem(problemId: string) {
    return (this.prisma as any).remedialProblemBank.delete({
      where: { id: problemId },
    });
  }

  async getSubjectToolConfigs(subjectId: string) {
    const config = await (this.prisma as any).subjectToolConfig.findUnique({
      where: { subjectId },
    });

    if (config) {
      return config;
    }

    return {
      subjectId,
      scaffoldingAgent: true,
      pedagogicalFeedback: true,
      remedialProblems: true,
      diagnosticDossier: true,
      aiChatbot: true,
      updatedAt: new Date(),
    };
  }

  async updateSubjectToolConfigs(subjectId: string, dto: any, updatedBy?: string) {
    const subject = await this.prisma.subject.findUnique({
      where: { id: subjectId },
    });
    if (!subject) {
      throw new NotFoundException(`Không tìm thấy môn học ID: ${subjectId}`);
    }

    return (this.prisma as any).subjectToolConfig.upsert({
      where: { subjectId },
      update: {
        scaffoldingAgent: dto.scaffoldingAgent !== undefined ? Boolean(dto.scaffoldingAgent) : true,
        pedagogicalFeedback: dto.pedagogicalFeedback !== undefined ? Boolean(dto.pedagogicalFeedback) : true,
        remedialProblems: dto.remedialProblems !== undefined ? Boolean(dto.remedialProblems) : true,
        diagnosticDossier: dto.diagnosticDossier !== undefined ? Boolean(dto.diagnosticDossier) : true,
        aiChatbot: dto.aiChatbot !== undefined ? Boolean(dto.aiChatbot) : true,
        updatedBy: updatedBy || 'TEACHER',
      },
      create: {
        subjectId,
        scaffoldingAgent: dto.scaffoldingAgent !== undefined ? Boolean(dto.scaffoldingAgent) : true,
        pedagogicalFeedback: dto.pedagogicalFeedback !== undefined ? Boolean(dto.pedagogicalFeedback) : true,
        remedialProblems: dto.remedialProblems !== undefined ? Boolean(dto.remedialProblems) : true,
        diagnosticDossier: dto.diagnosticDossier !== undefined ? Boolean(dto.diagnosticDossier) : true,
        aiChatbot: dto.aiChatbot !== undefined ? Boolean(dto.aiChatbot) : true,
        updatedBy: updatedBy || 'TEACHER',
      },
    });
  }

  async getProblemToolConfigs(problemId: string, studentId?: string) {
    let subjectId: string | null = null;

    const contestProblem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      select: { subjectId: true },
    });
    if (contestProblem?.subjectId) {
      subjectId = contestProblem.subjectId;
    } else {
      const remedialProblem = await (this.prisma as any).remedialProblemBank.findUnique({
        where: { id: problemId },
        select: { subjectId: true },
      });
      if (remedialProblem?.subjectId) {
        subjectId = remedialProblem.subjectId;
      }
    }

    if (!subjectId) {
      return {
        subjectId: null,
        scaffoldingAgent: true,
        pedagogicalFeedback: true,
        remedialProblems: true,
        diagnosticDossier: true,
        aiChatbot: true,
      };
    }

    const globalConfig = await this.getSubjectToolConfigs(subjectId);

    if (studentId) {
      const override = await this.prisma.subjectStudentToolOverride.findUnique({
        where: {
          subjectId_studentId: {
            subjectId,
            studentId,
          },
        },
      });

      if (override) {
        return {
          subjectId,
          scaffoldingAgent: override.scaffoldingAgent !== null && override.scaffoldingAgent !== undefined
            ? Boolean(override.scaffoldingAgent)
            : globalConfig.scaffoldingAgent,
          pedagogicalFeedback: override.pedagogicalFeedback !== null && override.pedagogicalFeedback !== undefined
            ? Boolean(override.pedagogicalFeedback)
            : globalConfig.pedagogicalFeedback,
          remedialProblems: override.remedialProblems !== null && override.remedialProblems !== undefined
            ? Boolean(override.remedialProblems)
            : globalConfig.remedialProblems,
          diagnosticDossier: override.diagnosticDossier !== null && override.diagnosticDossier !== undefined
            ? Boolean(override.diagnosticDossier)
            : globalConfig.diagnosticDossier,
          aiChatbot: override.aiChatbot !== null && override.aiChatbot !== undefined
            ? Boolean(override.aiChatbot)
            : globalConfig.aiChatbot,
          isPersonalizedOverride: true,
        };
      }
    }

    return globalConfig;
  }

  async getSubjectStudentsToolPermissions(subjectId: string) {
    const globalConfig = await this.getSubjectToolConfigs(subjectId);

    const lessons = await this.prisma.lesson.findMany({
      where: { topic: { subjectId } },
      select: {
        id: true,
        problems: { select: { id: true } },
      },
    });

    const lessonIds = lessons.map((l) => l.id);
    const allProblemIds = lessons.flatMap((l) => l.problems.map((p) => p.id));

    const [progresses, solvedScoreboards, solvedSubmissions, solvedSessions] = await Promise.all([
      this.prisma.studentLessonProgress.findMany({
        where: { lessonId: { in: lessonIds } },
        select: { studentId: true },
      }),
      allProblemIds.length > 0
        ? this.prisma.contestScoreboard.findMany({
            where: { problemId: { in: allProblemIds } },
            select: { studentId: true },
          })
        : Promise.resolve([] as { studentId: string }[]),
      allProblemIds.length > 0
        ? this.prisma.contestSubmission.findMany({
            where: { problemId: { in: allProblemIds } },
            select: { studentId: true },
          })
        : Promise.resolve([] as { studentId: string }[]),
      allProblemIds.length > 0
        ? this.prisma.studentProblemSession.findMany({
            where: { problemId: { in: allProblemIds } },
            select: { studentId: true },
          })
        : Promise.resolve([] as { studentId: string }[]),
    ]);

    const activeStudentIds = new Set<string>([
      ...progresses.map((p) => p.studentId),
      ...solvedScoreboards.map((s) => s.studentId),
      ...solvedSubmissions.map((s) => s.studentId),
      ...solvedSessions.map((s) => s.studentId),
    ]);

    let students = await this.prisma.student.findMany({
      where: {
        canAccessCourses: true,
        ...(activeStudentIds.size > 0 ? { id: { in: Array.from(activeStudentIds) } } : {}),
      },
      select: {
        id: true,
        name: true,
        sbd: true,
        username: true,
        email: true,
        school: true,
        class: true,
      },
      orderBy: { name: 'asc' },
    });

    if (students.length === 0) {
      students = await this.prisma.student.findMany({
        where: { canAccessCourses: true },
        select: {
          id: true,
          name: true,
          sbd: true,
          username: true,
          email: true,
          school: true,
          class: true,
        },
        orderBy: { name: 'asc' },
        take: 100,
      });
    }

    const overrides = await this.prisma.subjectStudentToolOverride.findMany({
      where: { subjectId },
    });

    const overrideMap = new Map<string, any>(overrides.map((o: any) => [o.studentId, o]));

    const studentItems = students.map((std) => {
      const ov = overrideMap.get(std.id);
      const studentOverrides = {
        scaffoldingAgent: ov?.scaffoldingAgent ?? null,
        pedagogicalFeedback: ov?.pedagogicalFeedback ?? null,
        remedialProblems: ov?.remedialProblems ?? null,
        diagnosticDossier: ov?.diagnosticDossier ?? null,
        aiChatbot: ov?.aiChatbot ?? null,
      };

      const effectiveConfig = {
        scaffoldingAgent: studentOverrides.scaffoldingAgent !== null ? studentOverrides.scaffoldingAgent : globalConfig.scaffoldingAgent,
        pedagogicalFeedback: studentOverrides.pedagogicalFeedback !== null ? studentOverrides.pedagogicalFeedback : globalConfig.pedagogicalFeedback,
        remedialProblems: studentOverrides.remedialProblems !== null ? studentOverrides.remedialProblems : globalConfig.remedialProblems,
        diagnosticDossier: studentOverrides.diagnosticDossier !== null ? studentOverrides.diagnosticDossier : globalConfig.diagnosticDossier,
        aiChatbot: studentOverrides.aiChatbot !== null ? studentOverrides.aiChatbot : globalConfig.aiChatbot,
      };

      return {
        ...std,
        overrides: studentOverrides,
        effectiveConfig,
        updatedAt: ov?.updatedAt || null,
        updatedBy: ov?.updatedBy || null,
      };
    });

    return {
      subjectId,
      globalConfig,
      students: studentItems,
      totalStudents: studentItems.length,
    };
  }

  async updateStudentToolOverride(subjectId: string, studentId: string, dto: any, updatedBy: string) {
    const subject = await this.prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject) throw new NotFoundException('Không tìm thấy môn học.');

    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) throw new NotFoundException('Không tìm thấy học sinh.');

    const updateData: any = {
      updatedBy: updatedBy || 'TEACHER',
    };

    if (dto.scaffoldingAgent !== undefined) updateData.scaffoldingAgent = dto.scaffoldingAgent === null ? null : Boolean(dto.scaffoldingAgent);
    if (dto.pedagogicalFeedback !== undefined) updateData.pedagogicalFeedback = dto.pedagogicalFeedback === null ? null : Boolean(dto.pedagogicalFeedback);
    if (dto.remedialProblems !== undefined) updateData.remedialProblems = dto.remedialProblems === null ? null : Boolean(dto.remedialProblems);
    if (dto.diagnosticDossier !== undefined) updateData.diagnosticDossier = dto.diagnosticDossier === null ? null : Boolean(dto.diagnosticDossier);
    if (dto.aiChatbot !== undefined) updateData.aiChatbot = dto.aiChatbot === null ? null : Boolean(dto.aiChatbot);

    return this.prisma.subjectStudentToolOverride.upsert({
      where: {
        subjectId_studentId: {
          subjectId,
          studentId,
        },
      },
      update: updateData,
      create: {
        subjectId,
        studentId,
        ...updateData,
      },
    });
  }

  async batchUpdateStudentsToolPermission(
    subjectId: string,
    toolKey: string,
    studentIds: string[],
    value: boolean | null,
    updatedBy: string,
  ) {
    const subject = await this.prisma.subject.findUnique({ where: { id: subjectId } });
    if (!subject) throw new NotFoundException('Không tìm thấy môn học.');

    const allowedKeys = ['scaffoldingAgent', 'pedagogicalFeedback', 'remedialProblems', 'diagnosticDossier', 'aiChatbot'];
    if (!allowedKeys.includes(toolKey)) {
      throw new BadRequestException(`Công cụ '${toolKey}' không hợp lệ.`);
    }

    const results: any[] = [];
    for (const sId of studentIds) {
      const res = await this.prisma.subjectStudentToolOverride.upsert({
        where: {
          subjectId_studentId: {
            subjectId,
            studentId: sId,
          },
        },
        update: {
          [toolKey]: value,
          updatedBy: updatedBy || 'TEACHER',
        },
        create: {
          subjectId,
          studentId: sId,
          [toolKey]: value,
          updatedBy: updatedBy || 'TEACHER',
        },
      });
      results.push(res);
    }
    return { success: true, count: results.length };
  }
}

