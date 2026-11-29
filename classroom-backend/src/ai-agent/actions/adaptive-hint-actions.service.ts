import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export type HintLevel = 'M1_DIRECTIONAL' | 'M2_LEADING_APPROACH' | 'M3_STEP_BY_STEP' | 'M4_ANALOGOUS_EXAMPLE';

export interface GenerateHintActionParams {
  studentId: string;
  problemId: string;
  errorLog?: string;
  studentCode?: string;
  currentLevel?: HintLevel;
  customInstruction?: string;
}

export interface DeliverHintActionParams {
  studentId: string;
  problemId: string;
  hintLevel: HintLevel;
  hintContent: string;
  channel?: 'IDE_POPUP' | 'CHATBOT_BUBBLE' | 'SIDEBAR_DRAWER';
}

export interface ExplainErrorActionParams {
  studentId: string;
  problemId: string;
  codeSnippet: string;
  errorLog: string;
  language?: string;
}

@Injectable()
export class AdaptiveHintActionsService {
  private readonly logger = new Logger(AdaptiveHintActionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getNextHintLevel(studentId: string, problemId: string): Promise<{
    nextLevel: HintLevel;
    previousHintsCount: number;
    highestDeliveredLevel: HintLevel | null;
    canEscalate: boolean;
    recommendationReason: string;
  }> {
    const deliveredLogs = await this.prisma.chatbotLog.findMany({
      where: {
        studentId,
        userKey: 'DELIVERED_HINT',
        message: { contains: problemId },
      },
      orderBy: { createdAt: 'desc' },
    });

    const levelHierarchy: HintLevel[] = [
      'M1_DIRECTIONAL',
      'M2_LEADING_APPROACH',
      'M3_STEP_BY_STEP',
      'M4_ANALOGOUS_EXAMPLE',
    ];

    let highestIndex = -1;
    for (const log of deliveredLogs) {
      if (log.contextJson) {
        try {
          const parsed = JSON.parse(log.contextJson);
          const lvlIdx = levelHierarchy.indexOf(parsed.hintLevel);
          if (lvlIdx > highestIndex) {
            highestIndex = lvlIdx;
          }
        } catch {}
      }
    }

    if (highestIndex === -1) {
      return {
        nextLevel: 'M1_DIRECTIONAL',
        previousHintsCount: 0,
        highestDeliveredLevel: null,
        canEscalate: true,
        recommendationReason: 'Học sinh chưa nhận gợi ý nào cho bài này. Bắt đầu từ M1 (Định hướng khái niệm).',
      };
    }

    if (highestIndex >= levelHierarchy.length - 1) {
      return {
        nextLevel: 'M4_ANALOGOUS_EXAMPLE',
        previousHintsCount: deliveredLogs.length,
        highestDeliveredLevel: 'M4_ANALOGOUS_EXAMPLE',
        canEscalate: false,
        recommendationReason: 'Đã đạt mức gợi ý cao nhất (M4 - Ví dụ tương tự). Không thể mở thêm lời giải trực tiếp.',
      };
    }

    const nextIndex = highestIndex + 1;
    const nextLevel = levelHierarchy[nextIndex];

    return {
      nextLevel,
      previousHintsCount: deliveredLogs.length,
      highestDeliveredLevel: levelHierarchy[highestIndex],
      canEscalate: true,
      recommendationReason: `Đã cung cấp ${levelHierarchy[highestIndex]}, học sinh tiếp tục gặp khó khăn. Tăng cấp lên ${nextLevel}.`,
    };
  }

  async generateHint(params: GenerateHintActionParams): Promise<{
    hintLevel: HintLevel;
    hintText: string;
    pedagogicalIntent: string;
    studentId: string;
    problemId: string;
  }> {
    const { studentId, problemId, errorLog = '', studentCode = '', currentLevel } = params;

    const problem = await this.prisma.contestProblem.findUnique({ where: { id: problemId } });

    let level = currentLevel;
    if (!level) {
      const nextEval = await this.getNextHintLevel(studentId, problemId);
      level = nextEval.nextLevel;
    }

    let hintText = '';
    let intent = '';

    switch (level) {
      case 'M1_DIRECTIONAL':
        intent = 'Gợi ý M1: Định hướng bản chất khái niệm, nhắc lại kiến thức nền tảng mà không can thiệp thuật toán.';
        hintText = `💡 **Định hướng tư duy (M1):** Hãy nhớ lại cấu trúc và ý nghĩa của bài toán "${problem?.title || 'Hiện tại'}". Vấn đề cốt lõi yêu cầu xử lý dữ liệu theo thứ tự tuần tự hay tìm kiếm tối ưu? Bạn đã kiểm tra kỹ điều kiện khởi tạo đầu vào chưa?`;
        break;

      case 'M2_LEADING_APPROACH':
        intent = 'Gợi ý M2: Gợi mở hướng tiếp cận, cảnh báo các ca kiểm thử biên (Edge cases).';
        hintText = `🔍 **Gợi mở tiếp cận (M2):** Hãy chú ý đến các trường hợp biên đặc biệt: dữ liệu rỗng, mảng có 1 phần tử hoặc các giá trị âm. Phép so sánh hoặc cập nhật biến của bạn đã bao quát hết các trường hợp này chưa?`;
        break;

      case 'M3_STEP_BY_STEP':
        intent = 'Gợi ý M3: Hướng dẫn tư duy từng bước bằng mã giả, không cung cấp code trực tiếp.';
        hintText = `📋 **Hướng dẫn từng bước (M3):**\n1. Bước 1: Khởi tạo biến lưu kết quả với giá trị khởi điểm an toàn.\n2. Bước 2: Thiết lập vòng lặp với điều kiện dừng chính xác (chú ý i < n thay vì i <= n).\n3. Bước 3: Cập nhật biến trạng thái sau mỗi bước duyệt.`;
        break;

      case 'M4_ANALOGOUS_EXAMPLE':
        intent = 'Gợi ý M4: Ví dụ bài toán tương tự giải thích nguyên lý mà không làm lộ bài toán chính.';
        hintText = `📖 **Ví dụ minh họa tương tự (M4):** Giả sử bài toán tìm số chẵn lớn nhất trong danh sách:\n\`\`\`cpp\nint maxEven = -1;\nfor (int x : arr) {\n    if (x % 2 == 0 && x > maxEven) maxEven = x;\n}\n\`\`\`\n-> Bạn có thể áp dụng tư duy kiểm tra điều kiện kết hợp như trên cho bài tập của mình.`;
        break;
    }

    this.logger.log(`[generate_hint] Generated hint ${level} for student ${studentId} on problem ${problemId}`);

    return {
      hintLevel: level,
      hintText,
      pedagogicalIntent: intent,
      studentId,
      problemId,
    };
  }

  async deliverHint(params: DeliverHintActionParams): Promise<{
    delivered: boolean;
    deliveryId: string;
    hintLevel: HintLevel;
    deliveredAt: string;
  }> {
    const { studentId, problemId, hintLevel, channel = 'IDE_POPUP' } = params;
    const resolvedContent = params.hintContent || (params as any).content || 'Gợi ý tư duy sư phạm: Rà soát điều kiện biên và cấu trúc mã nguồn.';

    const payload = {
      problemId,
      hintLevel,
      channel,
      content: resolvedContent,
      deliveredAt: new Date().toISOString(),
    };

    const chatLog = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'DELIVERED_HINT',
        message: `Gợi ý cấp độ [${hintLevel}] cho bài tập ${problemId}`,
        reply: resolvedContent,
        contextJson: JSON.stringify(payload),
      },
    });

    this.logger.log(`[deliver_hint] Delivered hint ${hintLevel} to student ${studentId} via ${channel} (ID: ${chatLog.id})`);

    return {
      delivered: true,
      deliveryId: chatLog.id,
      hintLevel,
      deliveredAt: chatLog.createdAt.toISOString(),
    };
  }

  async explainError(params: ExplainErrorActionParams): Promise<{
    errorClassification: 'SYNTAX' | 'LOGICAL' | 'RUNTIME' | 'TIME_LIMIT';
    explanation: string;
    socraticGuidingQuestion: string;
    studentId: string;
  }> {
    const { studentId, problemId, codeSnippet, errorLog, language = 'cpp' } = params;

    let errorClassification: 'SYNTAX' | 'LOGICAL' | 'RUNTIME' | 'TIME_LIMIT' = 'LOGICAL';
    const lowerLog = errorLog.toLowerCase();

    if (lowerLog.includes('error:') || lowerLog.includes('syntaxerror') || lowerLog.includes('expected')) {
      errorClassification = 'SYNTAX';
    } else if (lowerLog.includes('timeout') || lowerLog.includes('tle') || lowerLog.includes('time limit')) {
      errorClassification = 'TIME_LIMIT';
    } else if (lowerLog.includes('segmentation fault') || lowerLog.includes('runtime') || lowerLog.includes('core dumped')) {
      errorClassification = 'RUNTIME';
    }

    const explanation = `Phát hiện lỗi dạng [${errorClassification}]: ${errorLog || 'Kết quả kiểm thử chưa khớp với kỳ vọng'}. Hệ thống nhận thấy chương trình của bạn có thể gặp vấn đề về điều kiện biên hoặc kiểu dữ liệu.`;
    const socraticGuidingQuestion = `❓ **Câu hỏi phản tư dành cho bạn:** Tại vị trí dòng code xử lý lặp hoặc rẽ nhánh, giá trị của biến sẽ thay đổi như thế nào khi đầu vào đạt giá trị lớn nhất? Hãy thử chạy tay với 1 ca kiểm thử nhỏ xem kết quả có đúng không?`;

    await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'ERROR_EXPLANATION',
        message: `Giải thích lỗi [${errorClassification}] bài ${problemId}`,
        reply: `${explanation}\n\n${socraticGuidingQuestion}`,
        contextJson: JSON.stringify({ problemId, errorClassification, errorLog }),
      },
    });

    return {
      errorClassification,
      explanation,
      socraticGuidingQuestion,
      studentId,
    };
  }
}
