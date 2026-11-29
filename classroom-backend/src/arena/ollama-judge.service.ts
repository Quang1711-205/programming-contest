import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

export interface FrontendJudgeResult {
  success: boolean;
  verdict: 'ACCEPTED' | 'WRONG_ANSWER' | 'COMPILE_ERROR';
  score: number;
  passedCases: number;
  totalCases: number;
  runtimeMs: number;
  detailedLogs: string;
  overview: string;
  strengths: string[];
  improvements: string[];
}

@Injectable()
export class OllamaJudgeService {
  private readonly logger = new Logger(OllamaJudgeService.name);

  constructor(private readonly configService: ConfigService) {}

  private getOllamaUrl(): string {
    return this.configService.get<string>('OLLAMA_URL') || 'http://localhost:11434';
  }

  private getOllamaModel(): string {
    return this.configService.get<string>('OLLAMA_MODEL') || 'qwen2.5-coder:1.5b';
  }

  private detectFrontendCategory(language: string, problemType: string): 'HTML' | 'CSS' | 'JS' | 'WEB_FRONTEND' {
    const lang = (language || '').toLowerCase().trim();
    const type = (problemType || '').toUpperCase().trim();

    if (lang === 'html' || type === 'HTML') return 'HTML';
    if (lang === 'css' || type === 'CSS') return 'CSS';
    if (lang === 'js' || lang === 'javascript' || type === 'JS') return 'JS';
    return 'WEB_FRONTEND';
  }

  async judgeFrontendCode(
    problemTitle: string,
    problemDescription: string,
    code: string,
    language: string,
    problemType: string,
    sampleTestCases: Array<{ input?: string; expectedOutput?: string }> = [],
  ): Promise<FrontendJudgeResult> {
    const category = this.detectFrontendCategory(language, problemType);
    const ollamaUrl = `${this.getOllamaUrl()}/api/generate`;
    const model = this.getOllamaModel();

    const cleanDescription = (problemDescription || '').replace(/<[^>]*>/g, '').trim().substring(0, 1500);

    let testCaseExpectations = '';
    if (sampleTestCases && sampleTestCases.length > 0) {
      testCaseExpectations = sampleTestCases
        .map((tc, idx) => `Testcase #${idx + 1}: ${tc.expectedOutput || tc.input || 'Yêu cầu đúng cấu trúc'}`)
        .join('\n');
    }

    let categoryFocus = '';
    switch (category) {
      case 'HTML':
        categoryFocus = `HỌC PHẦN HTML:
- Kiểm tra tính đúng đắn của cấu trúc thẻ DOM (thẻ đóng/mở chuẩn).
- Sử dụng các thẻ Semantic HTML (<header>, <nav>, <main>, <section>, <article>, <footer>...).
- Thuộc tính bắt buộc (alt cho img, href cho a, id/class, type cho input).
- Tính chuẩn hóa W3C và Accessibility cơ bản.`;
        break;

      case 'CSS':
        categoryFocus = `HỌC PHẦN CSS:
- Kiểm tra các quy tắc chọn Selector (class, id, element).
- Kỹ thuật dàn trang (Flexbox: display flex, justify-content, align-items / Grid: display grid).
- Responsive Design (sử dụng @media queries hợp lý).
- Thuộc tính màu sắc, font chữ, spacing (margin/padding), border-radius.`;
        break;

      case 'JS':
        categoryFocus = `HỌC PHẦN JAVASCRIPT (DOM & LOGIC):
- Kiểm tra thao tác DOM (document.querySelector, addEventListener, innerHTML, classList).
- Logic thuật toán, câu lệnh điều kiện, vòng lặp, xử lý mảng/chuỗi.
- Chuẩn cú pháp ES6+ (const/let, arrow functions, template literals).
- Tránh lỗi runtime (null pointer, undefined reference).`;
        break;

      case 'WEB_FRONTEND':
      default:
        categoryFocus = `HỌC PHẦN TỔNG HỢP WEB FRONTEND (HTML + CSS + JS):
- Tính kết hợp nhuần nhuyễn giữa cấu trúc HTML, tạo kiểu CSS và tương tác JS.
- Giao diện người dùng cân đối, không vỡ layout.
- Sự kiện bấm nút / nhập liệu kích hoạt đúng logic JavaScript.`;
        break;
    }

    const prompt = `Bạn là Chấm thi AI & Mentor Chuyên nghiệp về Lập trình Web Frontend.
Nhiệm vụ của bạn là CHẤM BÀI TẬP VÀ ĐÁNH GIÁ TRẠNG THÁI (ĐÃ HOÀN THÀNH / CHƯA ĐẠT) cho bài nộp của học sinh.

YÊU CẦU BÀI TẬP:
Tiêu đề: ${problemTitle}
Phân loại: ${category}
Mô tả bài tập:
${cleanDescription}

${testCaseExpectations ? `KỲ VỌNG TESTCASE / TIÊU CHÍ CHẤM:\n${testCaseExpectations}\n` : ''}

TIÊU CHÍ ĐÁNH GIÁ CHUYÊN SÂU THEO HỌC PHẦN:
${categoryFocus}

MÃ NGUỒN HỌC SINH NỘP (Ngôn ngữ: ${language}):
\`\`\`
${code}
\`\`\`

HÃY ĐÁNH GIÁ VÀ TRẢ VỀ DUY NHẤT 1 CHUỖI JSON HỢP LỆ (KHÔNG CHỨA BẤT KỲ VĂN BẢN NÀO KHÁC HOẶC MARKDOWN \`\`\`json):
{
  "status": "PASSED" hoặc "FAILED",
  "score": Điểm từ 0 đến 100 (Ví dụ: 100 nếu hoàn thành xuất sắc, 0-60 nếu còn lỗi hoặc chưa đạt yêu cầu),
  "overview": "Đoạn văn tổng quan nhận xét về bài làm (1-2 câu tiếng Việt ngắn gọn).",
  "strengths": ["Điểm mạnh 1", "Điểm mạnh 2"],
  "improvements": ["Điểm cần cải thiện 1", "Điểm cần cải thiện 2"]
}`;

    const startTime = Date.now();

    try {
      this.logger.log(`Calling Ollama Local GPU (${model}) at ${ollamaUrl} for Frontend category ${category}...`);
      const response = await axios.post(
        ollamaUrl,
        {
          model: model,
          prompt: prompt,
          stream: false,
          format: 'json',
          keep_alive: '60m',
          options: {
            num_gpu: 99,
            temperature: 0.1,
            num_predict: 200,
            num_ctx: 1024,
          },
        },
        { timeout: 8000 },
      );

      const runtimeMs = Date.now() - startTime;
      const rawText = response.data?.response;

      if (!rawText) {
        throw new Error('Ollama returned empty response string');
      }

      let parsed: any;
      try {
        let clean = rawText.trim();
        if (clean.startsWith('```')) {
          clean = clean.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
        }
        parsed = JSON.parse(clean);
      } catch (e) {
        this.logger.warn(`Failed to parse JSON from Ollama output: ${rawText}. Using fallback structure.`);
        parsed = {
          status: rawText.toLowerCase().includes('passed') ? 'PASSED' : 'FAILED',
          score: rawText.toLowerCase().includes('passed') ? 100 : 50,
          overview: 'Đã hoàn thành đánh giá bài làm Frontend.',
          strengths: ['Bài làm có cấu trúc cơ bản.'],
          improvements: ['Cần kiểm tra lại chi tiết yêu cầu.'],
        };
      }

      const isPassed = parsed.status === 'PASSED' || (typeof parsed.score === 'number' && parsed.score >= 80);
      const verdict = isPassed ? 'ACCEPTED' : 'WRONG_ANSWER';
      const score = typeof parsed.score === 'number' ? Math.min(100, Math.max(0, parsed.score)) : (isPassed ? 100 : 0);

      const overviewText = parsed.overview || (isPassed ? 'Bài làm đạt yêu cầu đề bài.' : 'Bài làm chưa đáp ứng đủ tiêu chuẩn bài tập.');
      const strengthsArr = Array.isArray(parsed.strengths) ? parsed.strengths : ['Cấu trúc code rõ ràng.'];
      const improvementsArr = Array.isArray(parsed.improvements) ? parsed.improvements : ['Tối ưu thêm giao diện và trải nghiệm.'];

      const detailedLogs = `========== ĐÁNH GIÁ BÀI TẬP FRONTEND (${category}) ==========\n\n` +
        `Trạng thái: ${isPassed ? 'ĐÃ HOÀN THÀNH (ACCEPTED)' : 'CHƯA ĐẠT (WRONG_ANSWER)'}\n` +
        `Điểm số: ${score} / 100 điểm\n` +
        `Thời gian phản hồi AI Local: ${runtimeMs}ms (${model})\n\n` +
        `Mô tả tổng quan: ${overviewText}\n`;

      return {
        success: isPassed,
        verdict,
        score,
        passedCases: isPassed ? 1 : 0,
        totalCases: 1,
        runtimeMs,
        detailedLogs,
        overview: overviewText,
        strengths: strengthsArr,
        improvements: improvementsArr,
      };
    } catch (error: any) {
      this.logger.warn(`Ollama Local call failed (${error.message}). Will fallback to Gemini API or default judge.`);
      throw error;
    }
  }

  async generateAiFeedback(
    problemTitle: string,
    problemDescription: string,
    code: string,
    language: string,
    verdict: string,
    score: number,
  ): Promise<string | null> {
    const ollamaUrl = `${this.getOllamaUrl()}/api/generate`;
    const model = this.getOllamaModel();
    const cleanDescription = (problemDescription || '').replace(/<[^>]*>/g, '').trim().substring(0, 1000);

    const prompt = `Bạn là một AI Mentor giảng dạy lập trình. Hãy nhận xét bài làm của học sinh.
Tiêu đề: ${problemTitle}
Mô tả bài: ${cleanDescription}
Ngôn ngữ: ${language}
Code:
${code}
Kết quả: ${verdict} (${score}/100 điểm)

YÊU CẦU QUAN TRỌNG:
1. "overview": Đoạn văn tổng quan 1-2 câu tiếng Việt.
2. "strengths": 2-3 điểm mạnh của bài làm.
3. "improvements": BẮT BUỘC phải có 2-3 gợi ý cải thiện hoặc tối ưu. Ngay cả khi bài làm đạt 100/100 điểm (ACCEPTED), hãy luôn đề xuất các hướng tối ưu về độ phức tạp thời gian/bộ nhớ, kiểu dữ liệu, cấu trúc code hoặc xử lý biên. KHÔNG ĐƯỢC ĐỂ TRỐNG "improvements".

Hãy trả về DUY NHẤT một JSON hợp lệ (không chứa markdown \`\`\`json):
{
  "overview": "Đoạn văn nhận xét ngắn 1-2 câu.",
  "strengths": ["Điểm mạnh 1", "Điểm mạnh 2"],
  "improvements": ["Điểm cải thiện 1", "Điểm cải thiện 2"]
}`;

    try {
      const response = await axios.post(
        ollamaUrl,
        {
          model,
          prompt,
          stream: false,
          format: 'json',
          keep_alive: '60m',
          options: {
            num_gpu: 99,
            temperature: 0.2,
            num_predict: 320,
            num_ctx: 1536,
          },
        },
        { timeout: 8000 },
      );

      const rawText = response.data?.response;
      if (rawText) {
        let clean = rawText.trim();
        if (clean.startsWith('```')) {
          clean = clean.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
        }
        return clean.trim();
      }
      return null;
    } catch (err: any) {
      this.logger.warn(`Ollama AI Mentor feedback call failed: ${err.message}`);
      return null;
    }
  }
}
