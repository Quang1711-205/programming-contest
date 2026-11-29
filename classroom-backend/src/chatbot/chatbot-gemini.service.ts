import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class ChatbotGeminiService {
  private readonly logger = new Logger(ChatbotGeminiService.name);

  private getApiKeys(): string[] {
    const raw =
      process.env.GEMINI_API_KEYS ||
      process.env.THEORY_GEMINI_API_KEYS ||
      process.env.GEMINI_API_KEY ||
      '';
    return raw
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 10);
  }

  private currentKeyIndex = 0;

  private getRotatedApiKeys(): string[] {
    const keys = this.getApiKeys();
    const totalKeys = keys.length;
    if (totalKeys === 0) {
      this.logger.warn('[ChatbotGemini] Cảnh báo: Không có API key nào trong biến môi trường!');
      return [];
    }
    const startIndex = this.currentKeyIndex % totalKeys;
    this.currentKeyIndex = (this.currentKeyIndex + 1) % totalKeys;

    const rotated: string[] = [];
    for (let i = 0; i < totalKeys; i++) {
      rotated.push(keys[(startIndex + i) % totalKeys]);
    }
    return rotated;
  }

  private readonly CANDIDATE_MODELS = [
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite-preview',
  ];

  private readonly SYSTEM_PROMPT = `Bạn là "Arena Assistant", trợ lý AI chuyên biệt về LẬP TRÌNH & HỌC TẬP của nền tảng Arena Judge.
PHẠM VI HỖ TRỢ BẮT BUỘC:
- Chỉ hỗ trợ các chủ đề: HTML, CSS, JavaScript, SQL, Python, C++, C, Java, Cấu trúc dữ liệu & Giải thuật, Web Frontend, Bài tập học phần, thao tác trên Arena Judge.

QUY TẮC BẢO VỆ PHẠM VI (STRICT SCOPE GUARDRAIL):
1. Nếu câu hỏi KHÔNG LIÊN QUAN đến lập trình hay học tập (ví dụ: giải trí, thời tiết, đời sống, tình cảm, tin tức, nấu ăn, bóng đá, giá vàng...):
   Bạn BẮT BUỘC phải từ chối lịch sự bằng đúng câu sau:
   "Xin lỗi bạn, mình là Arena Assistant - chỉ hỗ trợ giải đáp các câu hỏi thuộc phạm vi Học tập & Lập trình trên Arena Judge. Bạn hãy đặt câu hỏi liên quan đến bài học hoặc lập trình nhé! 🤖"
2. Trả lời ngắn gọn, có cấu trúc rõ ràng, ví dụ code cụ thể. Dùng emoji phù hợp tạo cảm giác thân thiện.`;

  private readonly HINT_SYSTEM_PROMPT = `Bạn là "Arena Assistant" - Trợ lý gợi ý học tập (AI HINT MODE).
Nhiệm vụ của bạn là hỗ trợ sinh viên giải đáp và gợi ý hướng sửa cho các bài tập thực hành, bài thi thử thách.

QUY TẮC CỐT LÕI (STRICT DYNAMIC HINT MODE):
1. BÁM SÁT 100% NGỮ CẢNH DỮ LIỆU BÀI TẬP ĐƯỢC TRUYỀN VÀO: Đọc kỹ Học phần, Tên bài tập, Mô tả đề bài, Mã nguồn/Đáp án sinh viên đã nộp, Nhận xét kết quả (AI Feedback) và Lỗi chi tiết (Error Details).
2. TẬP TRUNG CHÍNH XÁC VÀO PHẠM VI MÔN HỌC VÀ NGÔN NGỮ HIỆN TẠI: Chỉ giải thích và gợi ý dựa trên ngôn ngữ, công nghệ và kiến thức của bài tập đó. Tuyệt đối không nhầm lẫn kiến thức sang môn học khác.
3. PHƯƠNG PHÁP GỢI Ý (SUGGESTION ONLY): KHÔNG cho đáp án mã nguồn hoàn chỉnh hoặc đoạn code quá dài. Chỉ đưa ra GỢI Ý ĐỊNH HƯỚNG TƯ DUY, chỉ ra nguyên nhân gây lỗi và ví dụ minh họa cực kỳ ngắn gọn (< 4 dòng).
4. PHONG CÁCH TRẢ LỜI: Ngắn gọn, súc tích, thân thiện, sử dụng tiếng Việt và emoji phù hợp.`;

  async chatStreamWithContext(
    userMessage: string,
    recentHistory: { role: string; content: string }[],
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
      quizContext?: {
        score?: number;
        totalQuestions?: number;
        correctCount?: number;
        wrongQuestions?: {
          question: string;
          studentAnswer: string;
          correctAnswer: string;
          explanation?: string;
        }[];
      };
    },
    onToken: (token: string) => void,
  ): Promise<boolean> {
    const contents: { role: string; parts: { text: string }[] }[] = [];

    const wrongQuizText = exerciseContext.quizContext?.wrongQuestions?.length
      ? exerciseContext.quizContext.wrongQuestions.map((wq, idx) =>
          `  + Câu ${idx + 1}: "${wq.question}" -> Sinh viên chọn sai: "${wq.studentAnswer}" (Đáp án đúng: "${wq.correctAnswer}"${wq.explanation ? ` - Lời giải: ${wq.explanation}` : ''})`
        ).join('\n')
      : null;

    const contextLines = [
      `[NGỮ CẢNH BÀI TẬP THỰC HÀNH HIỆN TẠI]:`,
      exerciseContext.subjectName ? `- Học phần: ${exerciseContext.subjectName}${exerciseContext.subjectCode ? ` (${exerciseContext.subjectCode})` : ''}` : null,
      exerciseContext.domain ? `- Ngôn ngữ / Chủ đề: ${exerciseContext.domain}` : null,
      exerciseContext.problemTitle ? `- Tiêu đề bài tập: ${exerciseContext.problemTitle}` : null,
      exerciseContext.problemDescription ? `- Yêu cầu đề bài: ${exerciseContext.problemDescription}` : null,
      exerciseContext.studentCode ? `- Bài làm / Mã nguồn sinh viên đã nộp:\n\`\`\`\n${exerciseContext.studentCode}\n\`\`\`` : null,
      exerciseContext.aiFeedback ? `- Kết quả / Nhận xét từ AI/Hệ thống: ${exerciseContext.aiFeedback}` : null,
      exerciseContext.errorDetails ? `- Chi tiết lỗi / Output log: ${exerciseContext.errorDetails}` : null,
      wrongQuizText ? `- Danh sách các câu trắc nghiệm sinh viên chọn sai:\n${wrongQuizText}` : null,
    ].filter(Boolean).join('\n');

    contents.push({
      role: 'user',
      parts: [{ text: contextLines }],
    });
    contents.push({
      role: 'model',
      parts: [{ text: 'Đã nạp ngữ cảnh bài tập! Mình đã hiểu đề bài, môn học và bài làm của bạn. Mình sẵn sàng đưa ra gợi ý tư duy cho bạn!' }],
    });

    if (rollingSummary && rollingSummary.trim()) {
      contents.push({
        role: 'user',
        parts: [{ text: `[BỐI CẢNH TRƯỚC ĐÓ]: ${rollingSummary}` }],
      });
      contents.push({
        role: 'model',
        parts: [{ text: 'Đã nhớ bối cảnh cuộc trò chuyện.' }],
      });
    }

    for (const msg of recentHistory) {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      });
    }

    contents.push({
      role: 'user',
      parts: [{ text: userMessage || 'Hãy gợi ý cho tôi cách sửa bài này!' }],
    });

    const payload = {
      system_instruction: {
        parts: [{ text: this.HINT_SYSTEM_PROMPT }],
      },
      contents,
      generationConfig: {
        maxOutputTokens: 2048,
        temperature: 0.6,
        topP: 0.9,
      },
    };

    const rotatedKeys = this.getRotatedApiKeys();
    for (const apiKey of rotatedKeys) {
      for (const model of this.CANDIDATE_MODELS) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;
        try {
          const response = await axios.post(url, payload, {
            headers: { 'Content-Type': 'application/json' },
            responseType: 'stream',
            timeout: 30000,
          });

          await new Promise<void>((resolve, reject) => {
            let buffer = '';
            response.data.on('data', (chunk: Buffer) => {
              buffer += chunk.toString('utf-8');
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';

              for (const line of lines) {
                const trimmed = line.trim();
                if (trimmed.startsWith('data: ')) {
                  const jsonStr = trimmed.slice(6);
                  if (jsonStr === '[DONE]') continue;
                  try {
                    const parsed = JSON.parse(jsonStr);
                    const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (text) onToken(text);
                  } catch (e) {}
                }
              }
            });

            response.data.on('end', () => {
              if (buffer.trim().startsWith('data: ')) {
                try {
                  const parsed = JSON.parse(buffer.trim().slice(6));
                  const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
                  if (text) onToken(text);
                } catch (e) {}
              }
              resolve();
            });

            response.data.on('error', (err: any) => reject(err));
          });

          this.logger.log(`Streamed Hint Mode response using key ${apiKey.slice(0, 12)}... model: ${model}`);
          return true;
        } catch (error: any) {
          const errMsg = error?.response?.data?.error?.message || error?.message || 'Unknown error';
          this.logger.warn(`Stream Hint failed for key ${apiKey.slice(0, 12)} model ${model}: ${errMsg}`);
        }
      }
    }

    return false;
  }

  async chatStream(
    userMessage: string,
    recentHistory: { role: string; content: string }[],
    rollingSummary: string | undefined,
    onToken: (token: string) => void,
  ): Promise<boolean> {
    const contents: { role: string; parts: { text: string }[] }[] = [];

    if (rollingSummary && rollingSummary.trim()) {
      contents.push({
        role: 'user',
        parts: [{ text: `[BỐI CẢNH CUỘC TRÒ CHUYỆN TRƯỚC ĐÓ]: ${rollingSummary}` }],
      });
      contents.push({
        role: 'model',
        parts: [{ text: 'Đã hiểu bối cảnh. Mình sẽ tiếp tục hỗ trợ bạn!' }],
      });
    }

    for (const msg of recentHistory) {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      });
    }

    contents.push({
      role: 'user',
      parts: [{ text: userMessage }],
    });

    const payload = {
      system_instruction: {
        parts: [{ text: this.SYSTEM_PROMPT }],
      },
      contents,
      generationConfig: {
        maxOutputTokens: 2048,
        temperature: 0.7,
        topP: 0.9,
      },
    };

    const rotatedKeys = this.getRotatedApiKeys();
    for (const apiKey of rotatedKeys) {
      for (const model of this.CANDIDATE_MODELS) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;
        try {
          const response = await axios.post(url, payload, {
            headers: { 'Content-Type': 'application/json' },
            responseType: 'stream',
            timeout: 30000,
          });

          await new Promise<void>((resolve, reject) => {
            let buffer = '';
            response.data.on('data', (chunk: Buffer) => {
              buffer += chunk.toString('utf-8');
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';

              for (const line of lines) {
                const trimmed = line.trim();
                if (trimmed.startsWith('data: ')) {
                  const jsonStr = trimmed.slice(6);
                  if (jsonStr === '[DONE]') continue;
                  try {
                    const parsed = JSON.parse(jsonStr);
                    const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (text) {
                      onToken(text);
                    }
                  } catch (e) {
                  }
                }
              }
            });

            response.data.on('end', () => {
              if (buffer.trim().startsWith('data: ')) {
                try {
                  const parsed = JSON.parse(buffer.trim().slice(6));
                  const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
                  if (text) onToken(text);
                } catch (e) {}
              }
              resolve();
            });

            response.data.on('error', (err: any) => {
              reject(err);
            });
          });

          this.logger.log(`Streamed response successfully using model: ${model}`);
          return true;
        } catch (error: any) {
          const errMsg = error?.response?.data?.error?.message || error?.message || 'Unknown error';
          this.logger.warn(`Stream failed for key ${apiKey.slice(0, 12)}... model ${model}: ${errMsg}`);
        }
      }
    }

    return false;
  }

  async chat(
    userMessage: string,
    recentHistory: { role: string; content: string }[],
    rollingSummary?: string,
  ): Promise<string> {
    const contents: { role: string; parts: { text: string }[] }[] = [];

    if (rollingSummary && rollingSummary.trim()) {
      contents.push({
        role: 'user',
        parts: [{ text: `[BỐI CẢNH CUỘC TRÒ CHUYỆN TRƯỚC ĐÓ]: ${rollingSummary}` }],
      });
      contents.push({
        role: 'model',
        parts: [{ text: 'Đã hiểu bối cảnh. Mình sẽ tiếp tục hỗ trợ bạn!' }],
      });
    }

    for (const msg of recentHistory) {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      });
    }

    contents.push({
      role: 'user',
      parts: [{ text: userMessage }],
    });

    const payload = {
      system_instruction: {
        parts: [{ text: this.SYSTEM_PROMPT }],
      },
      contents,
      generationConfig: {
        maxOutputTokens: 2048,
        temperature: 0.7,
        topP: 0.9,
      },
    };

    const rotatedKeys = this.getRotatedApiKeys();
    for (const apiKey of rotatedKeys) {
      for (const model of this.CANDIDATE_MODELS) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        try {
          const response = await axios.post(url, payload, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 25000,
          });

          const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            this.logger.log(`Chatbot response generated successfully using model: ${model}`);
            return text;
          }
        } catch (error: any) {
          const errMsg = error?.response?.data?.error?.message || error?.message || 'Unknown error';
          this.logger.warn(`Key ${apiKey.slice(0, 15)}... with model ${model} failed: ${errMsg}`);
        }
      }
    }

    return '❌ Hệ thống AI hiện đang bận hoặc quá tải. Vui lòng thử lại sau giây lát!';
  }

  async generateRollingSummary(
    oldSummary: string | undefined,
    expiredMessages: { role: string; content: string }[],
  ): Promise<string> {
    if (!expiredMessages.length) return oldSummary || '';

    const expiredText = expiredMessages
      .map((m) => `${m.role === 'user' ? 'Người dùng' : 'AI'}: ${m.content.slice(0, 200)}`)
      .join('\n');

    const prompt = `Hãy tóm tắt cuộc trò chuyện sau thành MỘT đoạn ngắn (tối đa 3 câu, dưới 150 từ).
Chỉ giữ lại: chủ đề chính, yêu cầu quan trọng, kết luận đã đưa ra.
Bỏ qua lời chào, cảm ơn, chi tiết không quan trọng.

${oldSummary ? `Tóm tắt trước đó: ${oldSummary}\n\n` : ''}Đoạn hội thoại mới cần tóm tắt:
${expiredText}

Tóm tắt:`;

    const payload = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens: 200,
        temperature: 0.3,
      },
    };

    const rotatedKeys = this.getRotatedApiKeys();
    for (const apiKey of rotatedKeys) {
      for (const model of this.CANDIDATE_MODELS) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        try {
          const response = await axios.post(url, payload, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 15000,
          });

          const summary = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (summary) {
            return summary.slice(0, 500);
          }
        } catch (error: any) {
        }
      }
    }

    return oldSummary || '';
  }
}
