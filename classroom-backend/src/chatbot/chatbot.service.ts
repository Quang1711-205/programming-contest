import { Injectable, Logger } from '@nestjs/common';
import { ChatbotGeminiService } from './chatbot-gemini.service';
import { PrismaService } from '../database/prisma.service';

export interface UserTokenUsage {
  windowStartTime: number;
  totalTokens: number;
  blockedUntil: number | null;
}

export class AiTokenRateLimiter {
  private readonly logger = new Logger('AiTokenRateLimiter');

  private readonly TOKEN_QUOTA_LIMIT = 20000;

  private readonly COOLDOWN_MS = 3 * 60 * 60 * 1000;

  private readonly usageMap = new Map<string, UserTokenUsage>();

  estimateTokens(text: string): number {
    if (!text) return 0;
    return Math.ceil(text.length / 3.5);
  }

  checkLimit(
    userKey: string,
    estimatedInputTokens: number = 0,
  ): { allowed: boolean; refusalReason?: string; remainingMinutes?: number } {
    const now = Date.now();
    const record = this.usageMap.get(userKey);

    if (!record) {
      return { allowed: true };
    }

    if (record.blockedUntil && now < record.blockedUntil) {
      const remainingMs = record.blockedUntil - now;
      const remainingMinutes = Math.ceil(remainingMs / (60 * 1000));
      const hours = Math.floor(remainingMinutes / 60);
      const mins = remainingMinutes % 60;
      const timeStr = hours > 0 ? `${hours} giờ ${mins} phút` : `${mins} phút`;

      return {
        allowed: false,
        remainingMinutes,
        refusalReason: `⚠️ BẢO VỆ HỆ THỐNG AI: Bạn đã sử dụng vượt quá ngưỡng 20.000 token AI cho phép trong 3 giờ. Hệ thống đã kích hoạt chế độ khóa tạm thời để bảo vệ API key Free Tier. Vui lòng quay lại sau ${timeStr} nữa nhé! ⏳`,
      };
    }

    if (now - record.windowStartTime >= this.COOLDOWN_MS) {
      record.windowStartTime = now;
      record.totalTokens = 0;
      record.blockedUntil = null;
      return { allowed: true };
    }

    if (record.totalTokens + estimatedInputTokens > this.TOKEN_QUOTA_LIMIT) {
      record.blockedUntil = now + this.COOLDOWN_MS;
      this.logger.warn(
        `User [${userKey}] breached token limit (${record.totalTokens + estimatedInputTokens} > ${this.TOKEN_QUOTA_LIMIT}). Blocked for 3 hours.`,
      );
      return {
        allowed: false,
        remainingMinutes: 180,
        refusalReason: `⚠️ BẢO VỆ HỆ THỐNG AI: Câu hỏi này làm tổng dung lượng sử dụng vượt quá ngưỡng 20.000 token AI/3 giờ. Vui lòng chờ Cooldown 3 giờ (quay lại sau 180 phút) để tiếp tục sử dụng nhé! ⏳`,
      };
    }

    return { allowed: true };
  }

  recordUsage(userKey: string, inputTokens: number, outputTokens: number): void {
    const now = Date.now();
    const total = inputTokens + outputTokens;
    let record = this.usageMap.get(userKey);

    if (!record || now - record.windowStartTime >= this.COOLDOWN_MS) {
      record = {
        windowStartTime: now,
        totalTokens: total,
        blockedUntil: null,
      };
      this.usageMap.set(userKey, record);
    } else {
      record.totalTokens += total;
    }

    if (record.totalTokens >= this.TOKEN_QUOTA_LIMIT && !record.blockedUntil) {
      record.blockedUntil = now + this.COOLDOWN_MS;
      this.logger.warn(
        `User [${userKey}] reached ${record.totalTokens} tokens. Cooldown 3 hours activated until ${new Date(record.blockedUntil).toISOString()}`,
      );
    } else {
      this.logger.log(
        `Recorded AI usage for [${userKey}]: +${total} tokens (In: ${inputTokens}, Out: ${outputTokens} | Total 3h window: ${record.totalTokens}/${this.TOKEN_QUOTA_LIMIT})`,
      );
    }
  }

  getQuotaStatus(userKey: string) {
    const record = this.usageMap.get(userKey);
    const now = Date.now();
    if (!record || now - record.windowStartTime >= this.COOLDOWN_MS) {
      return {
        userKey,
        totalTokens: 0,
        limit: this.TOKEN_QUOTA_LIMIT,
        isBlocked: false,
        remainingMinutes: 0,
      };
    }

    const isBlocked = Boolean(record.blockedUntil && now < record.blockedUntil);
    const remainingMinutes = isBlocked ? Math.ceil((record.blockedUntil! - now) / 60000) : 0;

    return {
      userKey,
      totalTokens: record.totalTokens,
      limit: this.TOKEN_QUOTA_LIMIT,
      isBlocked,
      remainingMinutes,
    };
  }
}

@Injectable()
export class ChatbotService {
  private readonly logger = new Logger(ChatbotService.name);

  private readonly rateLimiter = new AiTokenRateLimiter();

  private readonly SLIDING_WINDOW_SIZE = 6;

  private readonly OFF_TOPIC_REJECTION =
    'Xin lỗi bạn, mình là Arena Assistant - chỉ hỗ trợ giải đáp các câu hỏi thuộc phạm vi Học tập & Lập trình trên Arena Judge (HTML, CSS, JS, SQL, Python, C++, Thuật toán). Bạn hãy đặt câu hỏi liên quan đến bài học hoặc lập trình nhé! 🤖';

  constructor(
    private readonly geminiService: ChatbotGeminiService,
    private readonly prisma: PrismaService,
  ) {}

  private async saveChatbotLog(data: {
    studentId?: string;
    userKey: string;
    message: string;
    reply?: string;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    isBlocked?: boolean;
    contextJson?: string;
  }) {
    try {
      let validStudentId: string | null = null;
      if (data.studentId) {
        const existing = await this.prisma.student.findUnique({
          where: { id: data.studentId },
          select: { id: true },
        });
        if (existing) validStudentId = existing.id;
      }

      await this.prisma.chatbotLog.create({
        data: {
          studentId: validStudentId,
          userKey: data.userKey,
          message: data.message,
          reply: data.reply || null,
          inputTokens: data.inputTokens,
          outputTokens: data.outputTokens,
          totalTokens: data.totalTokens,
          isBlocked: Boolean(data.isBlocked),
          contextJson: data.contextJson || null,
        },
      });
      this.logger.log(`Saved ChatbotLog to DB for user [${data.userKey}]: ${data.totalTokens} tokens`);
    } catch (err: any) {
      this.logger.error(`Failed to save ChatbotLog: ${err?.message || err}`);
    }
  }

  async getAdminLogs(page: number = 1, limit: number = 20, search?: string) {
    const skip = (page - 1) * limit;
    const where: any = {};
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { message: { contains: q } },
        { reply: { contains: q } },
        { userKey: { contains: q } },
        { student: { name: { contains: q } } },
      ];
    }

    const [logs, total] = await Promise.all([
      this.prisma.chatbotLog.findMany({
        where,
        take: limit,
        skip,
        orderBy: { createdAt: 'desc' },
        include: {
          student: {
            select: { id: true, name: true, sbd: true, username: true, email: true },
          },
        },
      }),
      this.prisma.chatbotLog.count({ where }),
    ]);

    const aggregate = await this.prisma.chatbotLog.aggregate({
      where,
      _sum: { inputTokens: true, outputTokens: true, totalTokens: true },
      _count: { id: true },
    });

    return {
      logs,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      summary: {
        totalTokens: aggregate._sum.totalTokens || 0,
        totalInputTokens: aggregate._sum.inputTokens || 0,
        totalOutputTokens: aggregate._sum.outputTokens || 0,
        totalLogs: aggregate._count.id || 0,
      },
    };
  }

  private validateQuestionScope(message: string): { allowed: boolean; refusalReason?: string } {
    if (!message || message.trim().length === 0) {
      return { allowed: false, refusalReason: 'Vui lòng nhập nội dung câu hỏi!' };
    }

    const clean = message.toLowerCase().trim();

    if (/^(.)\1{4,}$/.test(clean) || /^[^a-zA-Z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ\s]{4,}$/.test(clean)) {
      return {
        allowed: false,
        refusalReason: 'Vui lòng không gửi các ký tự spam hoặc vô nghĩa!',
      };
    }

    const offTopicKeywords = [
      'thời tiết', 'dự báo thời tiết', 'nấu ăn', 'cách nấu', 'món ăn', 'cơm', 'quán ăn',
      'phim', 'xem phim', 'diễn viên', 'ca sĩ', 'nhạc', 'bài hát', 'showbiz', 'bài hát',
      'tình yêu', 'bạn gái', 'bạn trai', 'tỏ tình', 'hẹn hò', 'người yêu',
      'thời trang', 'quần áo', 'mỹ phẩm', 'son môi', 'trang điểm',
      'giá vàng', 'chứng khoán', 'bất động sản', 'tiền tệ', 'đầu tư',
      'bóng đá', 'kết quả bóng đá', 'tỉ số', 'thể thao', 'world cup',
      'chính trị', 'chiến tranh', 'tin tức', 'mua sắm', 'shopee', 'tiki', 'xổ số', 'lô đề',
    ];

    const isOffTopic = offTopicKeywords.some((kw) => clean.includes(kw));
    if (isOffTopic) {
      this.logger.log(`Guardrail blocked off-topic question locally: "${clean.slice(0, 40)}"`);
      return {
        allowed: false,
        refusalReason: this.OFF_TOPIC_REJECTION,
      };
    }

    return { allowed: true };
  }

  getQuotaStatus(userKey: string) {
    return this.rateLimiter.getQuotaStatus(userKey);
  }

  async processMessageStream(
    userKey: string,
    message: string,
    history: { role: string; content: string }[],
    rollingSummary: string | undefined,
    onMeta: (meta: { rollingSummary: string }) => void,
    onToken: (token: string) => void,
  ): Promise<void> {
    const sanitizedMessage = this.sanitize(message);

    const estimatedInputTokens = this.rateLimiter.estimateTokens(
      sanitizedMessage + JSON.stringify(history || []) + (rollingSummary || ''),
    );
    const quotaCheck = this.rateLimiter.checkLimit(userKey, estimatedInputTokens);
    if (!quotaCheck.allowed) {
      onMeta({ rollingSummary: rollingSummary || '' });
      onToken(quotaCheck.refusalReason!);
      this.saveChatbotLog({
        studentId: userKey,
        userKey,
        message: sanitizedMessage,
        reply: quotaCheck.refusalReason!,
        inputTokens: estimatedInputTokens,
        outputTokens: 0,
        totalTokens: estimatedInputTokens,
        isBlocked: true,
      });
      return;
    }

    const scopeCheck = this.validateQuestionScope(sanitizedMessage);
    if (!scopeCheck.allowed) {
      const refusal = scopeCheck.refusalReason || this.OFF_TOPIC_REJECTION;
      onMeta({ rollingSummary: rollingSummary || '' });
      onToken(refusal);
      this.saveChatbotLog({
        studentId: userKey,
        userKey,
        message: sanitizedMessage,
        reply: refusal,
        inputTokens: estimatedInputTokens,
        outputTokens: 0,
        totalTokens: estimatedInputTokens,
        isBlocked: false,
      });
      return;
    }

    const sanitizedHistory = (history || []).map((m) => ({
      role: m.role,
      content: this.sanitize(m.content),
    }));

    let newSummary = rollingSummary || '';
    let recentMessages = sanitizedHistory;

    if (sanitizedHistory.length > this.SLIDING_WINDOW_SIZE) {
      const expiredMessages = sanitizedHistory.slice(
        0,
        sanitizedHistory.length - this.SLIDING_WINDOW_SIZE,
      );
      recentMessages = sanitizedHistory.slice(
        sanitizedHistory.length - this.SLIDING_WINDOW_SIZE,
      );

      this.logger.log(
        `Hybrid Memory Stream: ${expiredMessages.length} tin cũ → Rolling Summary, ${recentMessages.length} tin giữ nguyên`,
      );
      newSummary = await this.geminiService.generateRollingSummary(
        rollingSummary,
        expiredMessages,
      );
    }

    onMeta({ rollingSummary: newSummary });

    let outputText = '';
    const trackingOnToken = (token: string) => {
      outputText += token;
      onToken(token);
    };

    try {
      const success = await this.geminiService.chatStream(
        sanitizedMessage,
        recentMessages,
        newSummary,
        trackingOnToken,
      );

      if (!success) {
        const fallbackText = await this.geminiService.chat(
          sanitizedMessage,
          recentMessages,
          newSummary,
        );
        trackingOnToken(fallbackText);
      }
    } finally {
      const outputTokens = this.rateLimiter.estimateTokens(outputText);
      this.rateLimiter.recordUsage(userKey, estimatedInputTokens, outputTokens);
      this.saveChatbotLog({
        studentId: userKey,
        userKey,
        message: sanitizedMessage,
        reply: outputText,
        inputTokens: estimatedInputTokens,
        outputTokens,
        totalTokens: estimatedInputTokens + outputTokens,
        isBlocked: false,
      });
    }
  }

  async processMessageStreamWithContext(
    userKey: string,
    message: string,
    history: { role: string; content: string }[],
    rollingSummary: string | undefined,
    exerciseContext: {
      problemTitle?: string;
      problemDescription?: string;
      subjectName?: string;
      subjectCode?: string;
      domain?: string;
      studentCode?: string;
      aiFeedback?: string;
      errorDetails?: string;
      quizContext?: any;
    },
    onMeta: (meta: { rollingSummary: string }) => void,
    onToken: (token: string) => void,
  ): Promise<void> {
    const sanitizedMessage = this.sanitize(message || 'Hãy gợi ý cách làm bài này cho tôi');

    const estimatedInputTokens = this.rateLimiter.estimateTokens(
      sanitizedMessage + JSON.stringify(history || []) + JSON.stringify(exerciseContext || '') + (rollingSummary || ''),
    );
    const quotaCheck = this.rateLimiter.checkLimit(userKey, estimatedInputTokens);
    if (!quotaCheck.allowed) {
      onMeta({ rollingSummary: rollingSummary || '' });
      onToken(quotaCheck.refusalReason!);
      this.saveChatbotLog({
        studentId: userKey,
        userKey,
        message: sanitizedMessage,
        reply: quotaCheck.refusalReason!,
        inputTokens: estimatedInputTokens,
        outputTokens: 0,
        totalTokens: estimatedInputTokens,
        isBlocked: true,
        contextJson: JSON.stringify(exerciseContext || {}),
      });
      return;
    }

    const sanitizedHistory = (history || []).map((m) => ({
      role: m.role,
      content: this.sanitize(m.content),
    }));

    let newSummary = rollingSummary || '';
    let recentMessages = sanitizedHistory;

    if (sanitizedHistory.length > this.SLIDING_WINDOW_SIZE) {
      const expiredMessages = sanitizedHistory.slice(
        0,
        sanitizedHistory.length - this.SLIDING_WINDOW_SIZE,
      );
      recentMessages = sanitizedHistory.slice(
        sanitizedHistory.length - this.SLIDING_WINDOW_SIZE,
      );

      newSummary = await this.geminiService.generateRollingSummary(
        rollingSummary,
        expiredMessages,
      );
    }

    onMeta({ rollingSummary: newSummary });

    let outputText = '';
    const trackingOnToken = (token: string) => {
      outputText += token;
      onToken(token);
    };

    try {
      const success = await this.geminiService.chatStreamWithContext(
        sanitizedMessage,
        recentMessages,
        newSummary,
        exerciseContext,
        trackingOnToken,
      );

      if (!success) {
        const hintText = '💡 AI Hint: Hãy kiểm tra kỹ điều kiện của bài toán và các bước logic cơ bản nhé!';
        trackingOnToken(hintText);
      }
    } finally {
      const outputTokens = this.rateLimiter.estimateTokens(outputText);
      this.rateLimiter.recordUsage(userKey, estimatedInputTokens, outputTokens);
      this.saveChatbotLog({
        studentId: userKey,
        userKey,
        message: sanitizedMessage,
        reply: outputText,
        inputTokens: estimatedInputTokens,
        outputTokens,
        totalTokens: estimatedInputTokens + outputTokens,
        isBlocked: false,
        contextJson: JSON.stringify(exerciseContext || {}),
      });
    }
  }

  async processMessage(
    userKey: string,
    message: string,
    history: { role: string; content: string }[],
    rollingSummary?: string,
  ): Promise<{ reply: string; rollingSummary: string }> {
    const sanitizedMessage = this.sanitize(message);

    const estimatedInputTokens = this.rateLimiter.estimateTokens(
      sanitizedMessage + JSON.stringify(history || []) + (rollingSummary || ''),
    );
    const quotaCheck = this.rateLimiter.checkLimit(userKey, estimatedInputTokens);
    if (!quotaCheck.allowed) {
      const refusal = quotaCheck.refusalReason!;
      this.saveChatbotLog({
        studentId: userKey,
        userKey,
        message: sanitizedMessage,
        reply: refusal,
        inputTokens: estimatedInputTokens,
        outputTokens: 0,
        totalTokens: estimatedInputTokens,
        isBlocked: true,
      });
      return {
        reply: refusal,
        rollingSummary: rollingSummary || '',
      };
    }

    const scopeCheck = this.validateQuestionScope(sanitizedMessage);
    if (!scopeCheck.allowed) {
      const refusal = scopeCheck.refusalReason || this.OFF_TOPIC_REJECTION;
      this.saveChatbotLog({
        studentId: userKey,
        userKey,
        message: sanitizedMessage,
        reply: refusal,
        inputTokens: estimatedInputTokens,
        outputTokens: 0,
        totalTokens: estimatedInputTokens,
        isBlocked: false,
      });
      return {
        reply: refusal,
        rollingSummary: rollingSummary || '',
      };
    }

    const sanitizedHistory = (history || []).map((m) => ({
      role: m.role,
      content: this.sanitize(m.content),
    }));

    let newSummary = rollingSummary || '';
    let recentMessages = sanitizedHistory;

    if (sanitizedHistory.length > this.SLIDING_WINDOW_SIZE) {
      const expiredMessages = sanitizedHistory.slice(
        0,
        sanitizedHistory.length - this.SLIDING_WINDOW_SIZE,
      );
      recentMessages = sanitizedHistory.slice(
        sanitizedHistory.length - this.SLIDING_WINDOW_SIZE,
      );

      newSummary = await this.geminiService.generateRollingSummary(
        rollingSummary,
        expiredMessages,
      );
    }

    const reply = await this.geminiService.chat(
      sanitizedMessage,
      recentMessages,
      newSummary,
    );

    const outputTokens = this.rateLimiter.estimateTokens(reply);
    this.rateLimiter.recordUsage(userKey, estimatedInputTokens, outputTokens);
    this.saveChatbotLog({
      studentId: userKey,
      userKey,
      message: sanitizedMessage,
      reply,
      inputTokens: estimatedInputTokens,
      outputTokens,
      totalTokens: estimatedInputTokens + outputTokens,
      isBlocked: false,
    });

    return { reply, rollingSummary: newSummary };
  }

  private sanitize(text: string): string {
    if (!text) return '';
    let clean = text.replace(/<[^>]*>/g, '');
    if (clean.length > 800) {
      clean = clean.slice(0, 800) + '...';
    }
    return clean.trim();
  }
}

