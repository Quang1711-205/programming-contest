import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export interface CreateExerciseActionParams {
  title: string;
  description: string;
  skillTag: string;
  subjectId: string;
  lessonId?: string;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
  timeLimitMs?: number;
  memoryLimitMb?: number;
  sampleInput?: string;
  sampleOutput?: string;
  testCasesJson?: string;
  isDraft?: boolean;
}

export interface CreateContentActionParams {
  studentId: string;
  lessonId?: string;
  skillTag: string;
  mistakeSummary: string;
  remedialTheoryMarkdown: string;
  illustrativeExample?: {
    codeExample: string;
    explanation: string;
  };
}

export interface CloneExerciseActionParams {
  sourceProblemId: string;
  newTitle: string;
  targetSkillTag?: string;
  parameterAdjustments?: string;
}

export interface ValidateExerciseActionParams {
  title: string;
  description: string;
  sampleInput?: string;
  sampleOutput?: string;
  testCases?: Array<{ input: string; output: string }>;
  timeLimitMs?: number;
  memoryLimitMb?: number;
}

@Injectable()
export class ContentManagementActionsService {
  private readonly logger = new Logger(ContentManagementActionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createExercise(params: CreateExerciseActionParams): Promise<{
    success: boolean;
    exerciseId: string;
    status: 'DRAFT_AI_GENERATED' | 'PUBLISHED';
    message: string;
  }> {
    const {
      title,
      description,
      skillTag,
      subjectId,
      lessonId,
      difficulty = 'EASY',
      timeLimitMs = 1000,
      memoryLimitMb = 256,
      sampleInput = '',
      sampleOutput = '',
      testCasesJson,
      isDraft = true,
    } = params;

    if (!title || !description || !skillTag) {
      throw new BadRequestException('Tiêu đề, mô tả và thẻ kỹ năng không được để trống.');
    }

    const remedialProblem = await this.prisma.remedialProblemBank.create({
      data: {
        subjectId,
        skillTag,
        title: `[AI Đề Xuất] ${title}`,
        description,
        difficulty,
        timeLimitMs,
        memoryLimitMb,
        sampleInput,
        sampleOutput,
        testCasesJson: testCasesJson || JSON.stringify([{ input: sampleInput, output: sampleOutput }]),
      },
    });

    this.logger.log(`[create_exercise] Created exercise '${title}' (ID: ${remedialProblem.id}, status: DRAFT)`);

    return {
      success: true,
      exerciseId: remedialProblem.id,
      status: isDraft ? 'DRAFT_AI_GENERATED' : 'PUBLISHED',
      message: 'Bài tập đã được soạn thảo thành công và lưu vào kho bổ trợ ở trạng thái chờ duyệt.',
    };
  }

  async createContent(params: CreateContentActionParams): Promise<{
    success: boolean;
    contentId: string;
    lessonId?: string;
    summaryPreview: string;
    createdAt: string;
  }> {
    const {
      studentId,
      lessonId,
      skillTag,
      mistakeSummary,
      remedialTheoryMarkdown,
      illustrativeExample,
    } = params;

    const payload = {
      skillTag,
      mistakeSummary,
      remedialTheoryMarkdown,
      illustrativeExample,
      generatedAt: new Date().toISOString(),
    };

    const log = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'THEORY_RECAP_CONTENT',
        message: `Bản tóm tắt lý thuyết cá nhân hóa cho kỹ năng: ${skillTag}`,
        reply: remedialTheoryMarkdown,
        contextJson: JSON.stringify(payload),
      },
    });

    this.logger.log(`[create_content] Created Theory Recap for student ${studentId} on skill '${skillTag}' (ID: ${log.id})`);

    return {
      success: true,
      contentId: log.id,
      lessonId,
      summaryPreview: (remedialTheoryMarkdown || '').substring(0, 150) + '...',
      createdAt: log.createdAt.toISOString(),
    };
  }

  async cloneExercise(params: CloneExerciseActionParams): Promise<{
    success: boolean;
    clonedId: string;
    originalId: string;
    message: string;
  }> {
    const { sourceProblemId, newTitle, targetSkillTag, parameterAdjustments } = params;

    const origBank = await this.prisma.remedialProblemBank.findUnique({ where: { id: sourceProblemId } });
    const origContest = !origBank ? await this.prisma.contestProblem.findUnique({ where: { id: sourceProblemId } }) : null;

    if (!origBank && !origContest) {
      throw new BadRequestException(`Không tìm thấy bài tập gốc với ID: ${sourceProblemId}`);
    }

    const title = newTitle || `[Biến Thể] ${origBank?.title || origContest?.title}`;
    const desc = `${origBank?.description || origContest?.description}\n\n*Ghi chú biến thể: ${parameterAdjustments || 'Thay đổi dữ liệu kiểm thử'}*`;
    const skill = targetSkillTag || origBank?.skillTag || origContest?.category || 'Algorithm';
    const subjectId = origBank?.subjectId || origContest?.subjectId || 'default-subject';

    const cloned = await this.prisma.remedialProblemBank.create({
      data: {
        subjectId,
        skillTag: skill,
        title,
        description: desc,
        difficulty: origBank?.difficulty || 'EASY',
        timeLimitMs: origBank?.timeLimitMs || origContest?.timeLimitMs || 1000,
        memoryLimitMb: origBank?.memoryLimitMb || origContest?.memoryLimitMb || 256,
        sampleInput: origBank?.sampleInput || '',
        sampleOutput: origBank?.sampleOutput || '',
        testCasesJson: origBank?.testCasesJson || '[]',
      },
    });

    this.logger.log(`[clone_exercise] Cloned problem ${sourceProblemId} -> ${cloned.id} ('${title}')`);

    return {
      success: true,
      clonedId: cloned.id,
      originalId: sourceProblemId,
      message: `Đã tạo biến thể bài tập mới '${title}' từ bài gốc.`,
    };
  }

  async validateExercise(params: ValidateExerciseActionParams): Promise<{
    isValid: boolean;
    validationErrors: string[];
    warnings: string[];
    metrics: {
      descriptionLength: number;
      testCasesCount: number;
    };
  }> {
    const { title, description, sampleInput, sampleOutput, testCases = [], timeLimitMs = 1000, memoryLimitMb = 256 } = params;

    const validationErrors: string[] = [];
    const warnings: string[] = [];

    if (!title || title.trim().length < 5) {
      validationErrors.push('Tiêu đề bài tập quá ngắn (tối thiểu 5 ký tự).');
    }

    if (!description || description.trim().length < 20) {
      validationErrors.push('Mô tả đề bài quá ngắn (tối thiểu 20 ký tự).');
    }

    if (!sampleInput && !sampleOutput && testCases.length === 0) {
      validationErrors.push('Bài tập thiếu ví dụ mẫu (Sample Input/Output) hoặc Test cases.');
    }

    if (timeLimitMs < 100 || timeLimitMs > 10000) {
      warnings.push(`Thời gian chạy ${timeLimitMs}ms có thể bất thường (chuẩn 1000-2000ms).`);
    }

    if (memoryLimitMb < 16 || memoryLimitMb > 1024) {
      warnings.push(`Giới hạn bộ nhớ ${memoryLimitMb}MB có thể bất thường (chuẩn 256MB).`);
    }

    return {
      isValid: validationErrors.length === 0,
      validationErrors,
      warnings,
      metrics: {
        descriptionLength: description?.length || 0,
        testCasesCount: testCases.length,
      },
    };
  }
}
