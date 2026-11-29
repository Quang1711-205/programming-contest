import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { LightGbmPredictorService, LightGbmPredictionResult } from './lightgbm-predictor.service';

export interface AiAgentSubmissionEvaluationPayload {
  studentId: string;
  lessonId: string;
  problemId: string;
  code: string;
  language?: string;
  errorLogs?: string;
  consecutiveFailures: number;
  watchedVideoPercent: number;
}

export interface AiAgentToolCallExecutionResult {
  toolCalled: string;
  arguments: any;
  lightgbmPrediction: LightGbmPredictionResult;
  scaffoldingExplanation: string;
  suggestedCodeSnippet?: string;
  remedialQuizQuestions?: any[];
  dktSkillAdjustment: {
    skillTag: string;
    previousMastery: number;
    updatedMastery: number;
  };
  insertedRemedialNodeId?: string;
  executedAt: string;
}

@Injectable()
export class AiAgentToolCallingService {
  private readonly logger = new Logger(AiAgentToolCallingService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly lightgbmPredictor: LightGbmPredictorService,
  ) {}

  async evaluateSubmissionAndExecuteTools(
    payload: AiAgentSubmissionEvaluationPayload,
  ): Promise<AiAgentToolCallExecutionResult> {
    const {
      studentId,
      lessonId,
      problemId,
      code,
      language = 'cpp',
      errorLogs = '',
      consecutiveFailures = 1,
      watchedVideoPercent = 0.85,
    } = payload;

    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { include: { subject: true } } },
    });

    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
    });

    const subjectId = lesson?.topic?.subjectId || 'default-subject';
    const skillTag = problem?.category || lesson?.title || 'Basic Syntax';

    const studentMastery = await this.prisma.studentMasteryScore.findFirst({
      where: { studentId, subjectId },
    });

    const currentMastery = (studentMastery?.masteryPercent || 50) / 100.0;

    const lightgbmPrediction = this.lightgbmPredictor.predict({
      watchedVideoPercent,
      consecutiveFailures,
      dktMasteryScore: currentMastery,
      avgTimePerAttemptSec: 140,
      errorSeverity: errorLogs.length > 0 ? 0.85 : 0.6,
    });

    const toolDeclarations = [
      {
        name: 'trigger_remedial_intervention',
        description:
          'Chèn bài tập bổ sung và cung cấp gợi ý AI Scaffolding khi sinh viên gặp khó khăn làm sai 3-4 lần.',
        parameters: {
          type: 'OBJECT',
          properties: {
            skillTag: { type: 'STRING', description: 'Thẻ kỹ năng bị hổng kiến thức' },
            remediationType: {
              type: 'STRING',
              enum: ['AI_SCAFFOLDING_HINT', 'REMEDIAL_QUIZ', 'SIMPLIFIED_EXERCISE'],
            },
            scaffoldingExplanation: {
              type: 'STRING',
              description: 'Phân tích chi tiết nguyên nhân làm sai và hướng dẫn phương pháp giải đúng',
            },
            suggestedCodeSnippet: {
              type: 'STRING',
              description: 'Khung mã nguồn sửa lỗi chuẩn để sinh viên tham khảo',
            },
            dktSkillDelta: {
              type: 'NUMBER',
              description: 'Mức điều chỉnh điểm DKT (ví dụ: -10)',
            },
          },
          required: ['skillTag', 'remediationType', 'scaffoldingExplanation'],
        },
      },
    ];

    let toolCallName = 'trigger_remedial_intervention';
    let toolCallArgs: any = null;

    try {
      const apiKeysStr = this.configService.get<string>('GEMINI_API_KEYS') || '';
      const apiKeys = apiKeysStr.split(',').map((k) => k.trim()).filter(Boolean);
      const apiKey = apiKeys[0] || process.env.GEMINI_API_KEY || '';

      const promptText = `
BẠN LÀ AI AGENT HỌC TẬP THÔNG MINH (ARENA ADAPTIVE AGENT).
Sinh viên vừa làm bài tập: "${problem?.title || 'Bài tập thực hành'}" (Môn: ${lesson?.topic?.subject?.name || 'C/C++'}).
Trạng thái sinh viên:
- Số lần làm sai liên tiếp: ${consecutiveFailures} lần.
- Tiến độ xem video bài giảng: ${(watchedVideoPercent * 100).toFixed(0)}%.
- Dự đoán LightGBM: Xác suất làm đúng P(AC) = ${lightgbmPrediction.pSuccess}%, Rủi ro nản chí = ${lightgbmPrediction.dropoutRisk}%.
- Mã nguồn sinh viên nộp:
\`\`\`${language}
${code}
\`\`\`
- Nhật ký lỗi:
${errorLogs || 'Wrong Answer (Kết quả xuất ra chưa chính xác)'}

YÊU CẦU: Hãy GỌI TOOL 'trigger_remedial_intervention' để đưa ra gợi ý AI Scaffolding phân tích chính xác lỗi sai và khung code sửa mẫu cho sinh viên!
`;

      if (apiKey && apiKey.length > 10) {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              tools: [{ functionDeclarations: toolDeclarations }],
            }),
          },
        );

        if (response.ok) {
          const data = await response.json();
          const functionCall = data?.candidates?.[0]?.content?.parts?.find(
            (p: any) => p.functionCall,
          )?.functionCall;

          if (functionCall) {
            toolCallName = functionCall.name;
            toolCallArgs = functionCall.args;
          }
        }
      }
    } catch (err: any) {
      this.logger.warn(`Gemini Function Call API fallback: ${err.message}`);
    }

    if (!toolCallArgs) {
      toolCallArgs = {
        skillTag,
        remediationType: 'AI_SCAFFOLDING_HINT',
        scaffoldingExplanation: `AI Agent phát hiện bạn đã làm sai ${consecutiveFailures} lần liên tiếp ở kỹ năng "${skillTag}". Mô hình LightGBM dự đoán rủi ro nản chí tăng cao (${lightgbmPrediction.dropoutRisk}%). Hãy chú ý kiểm tra lại cú pháp nhập/xuất và thứ tự thực thi phép toán!`,
        suggestedCodeSnippet:
          language === 'cpp'
            ? `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Gợi ý AI Agent: Kiểm tra dữ liệu đầu vào và in đúng format\n    int a, b;\n    if (cin >> a >> b) {\n        cout << (a + b) << endl;\n    }\n    return 0;\n}`
            : `# Gợi ý Python\na, b = map(int, input().split())\nprint(a + b)`,
        dktSkillDelta: -10,
      };
    }

    const newMasteryPercent = Math.max(
      10,
      Math.round(currentMastery * 100 + (toolCallArgs.dktSkillDelta || -10)),
    );

    if (subjectId) {
      const existingMastery = await this.prisma.studentMasteryScore.findFirst({
        where: { studentId, subjectId, learningObjectiveId: skillTag },
      });

      if (existingMastery) {
        await this.prisma.studentMasteryScore.update({
          where: { id: existingMastery.id },
          data: { masteryPercent: newMasteryPercent },
        });
      } else {
        await this.prisma.studentMasteryScore.create({
          data: {
            studentId,
            subjectId,
            learningObjectiveId: skillTag,
            loTitle: skillTag,
            masteryPercent: newMasteryPercent,
          },
        });
      }
    }

    const insertedRemedialNode = await this.prisma.studentRemedialNode.create({
      data: {
        studentId,
        lessonId,
        subjectId,
        attemptNumber: consecutiveFailures,
        weakLOsJson: JSON.stringify([skillTag]),
        mistakeAnalysis: toolCallArgs.scaffoldingExplanation,
        isCompleted: false,
        isPassed: false,
      },
    });

    this.logger.log(
      `[AI Agent Tool Calling] Function '${toolCallName}' executed successfully for student ${studentId}. DKT score updated to ${newMasteryPercent}%.`,
    );

    return {
      toolCalled: toolCallName,
      arguments: toolCallArgs,
      lightgbmPrediction,
      scaffoldingExplanation: toolCallArgs.scaffoldingExplanation,
      suggestedCodeSnippet: toolCallArgs.suggestedCodeSnippet,
      dktSkillAdjustment: {
        skillTag,
        previousMastery: Math.round(currentMastery * 100),
        updatedMastery: newMasteryPercent,
      },
      insertedRemedialNodeId: insertedRemedialNode.id,
      executedAt: new Date().toISOString(),
    };
  }
}
