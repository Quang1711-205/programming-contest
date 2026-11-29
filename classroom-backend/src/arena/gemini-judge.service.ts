import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { GeminiHealthRegistry } from '../ai-agent/gemini-health.registry';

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
export class GeminiJudgeService {
  private readonly logger = new Logger(GeminiJudgeService.name);
  private currentKeyIndex = 0;

  private readonly judgeCache = new Map<string, { result: FrontendJudgeResult; timestamp: number }>();
  private readonly feedbackCache = new Map<string, { feedback: string; timestamp: number }>();

  constructor(private readonly configService: ConfigService) {}

  private getApiKeys(): string[] {
    const rawList = [
      this.configService.get<string>('GEMINI_API_KEYS'),
      process.env.GEMINI_API_KEYS,
      this.configService.get<string>('THEORY_GEMINI_API_KEYS'),
      process.env.THEORY_GEMINI_API_KEYS,
      this.configService.get<string>('GEMINI_API_KEY'),
      process.env.GEMINI_API_KEY,
    ];

    const combined = rawList
      .filter((s): s is string => Boolean(s && typeof s === 'string'))
      .flatMap((s) => s.split(','))
      .map((k) => k.trim())
      .filter((k) => k.length > 10);

    const uniqueKeys = Array.from(new Set(combined));
    if (uniqueKeys.length === 0) {
      this.logger.warn(
        '[GeminiJudge] Cảnh báo: Không tìm thấy GEMINI_API_KEYS hợp lệ trong biến môi trường!',
      );
    }
    return uniqueKeys;
  }

  private getNextApiKey(): string {
    return this.getNextApiKeyWithMeta().key;
  }

  private getNextApiKeyWithMeta(): { key: string; index: number; suffix: string } {
    const apiKeys = this.getApiKeys();
    const selected = GeminiHealthRegistry.selectNextHealthyKey(apiKeys, this.currentKeyIndex);
    this.currentKeyIndex = selected.nextCursor;
    return {
      key: selected.key,
      index: selected.index,
      suffix: selected.suffix,
    };
  }

  private getGeminiModel(): string {
    return this.configService.get<string>('GEMINI_MODEL') || 'gemini-3.1-flash-lite-preview';
  }

  public cleanAndParseJson(raw: string): any {
    if (!raw) return null;
    let str = raw.trim();
    if (str.startsWith('```')) {
      str = str.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?\s*```$/, '');
    }
    const firstBrace = str.indexOf('{');
    const lastBrace = str.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      str = str.substring(firstBrace, lastBrace + 1);
    }
    try {
      return JSON.parse(str);
    } catch (e1) {
      try {
        const sanitized = str.replace(/\\([^"\\\/bfnrtu])/g, '$1');
        return JSON.parse(sanitized);
      } catch (e2) {
        try {
          const sanitized2 = str.replace(/\\(?!["\\\/bfnrtu]|u[0-9a-fA-F]{4})/g, '\\\\');
          return JSON.parse(sanitized2);
        } catch (e3) {
          return null;
        }
      }
    }
  }

  private detectFrontendCategory(language: string, problemType: string): 'HTML' | 'CSS' | 'JS' | 'WEB_FRONTEND' {
    const lang = (language || '').toLowerCase().trim();
    const type = (problemType || '').toUpperCase().trim();

    if (lang === 'html' || type === 'HTML') return 'HTML';
    if (lang === 'css' || type === 'CSS') return 'CSS';
    if (lang === 'js' || lang === 'javascript' || type === 'JS') return 'JS';
    return 'WEB_FRONTEND';
  }

  private sanitizeAndOptimizeCode(rawCode: string): string {
    if (!rawCode) return '';

    let clean = rawCode
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((line) => line.trimEnd())
      .filter((line, idx, arr) => {
        if (line.trim() === '' && idx > 0 && arr[idx - 1].trim() === '') return false;
        return true;
      })
      .join('\n');

    const MAX_SAFE_CHARS = 1200;
    if (clean.length > MAX_SAFE_CHARS) {
      const headPart = clean.substring(0, 800);
      const tailPart = clean.substring(clean.length - 350);
      clean = `${headPart}\n\n/* ...[ĐÃ RÚT GỌN TỐI ƯU TOKENS HỆ THỐNG]... */\n\n${tailPart}`;
    }

    return clean.trim();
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
    const cleanDescription = (problemDescription || '').replace(/<[^>]*>/g, '').trim().substring(0, 400);
    const optimizedCode = this.sanitizeAndOptimizeCode(code);

    if (!optimizedCode || optimizedCode.length < 15 || optimizedCode.includes('Xin chào World!')) {
      return {
        success: false,
        verdict: 'WRONG_ANSWER',
        score: 30,
        passedCases: 0,
        totalCases: 1,
        runtimeMs: 5,
        detailedLogs: 'Mã nguồn rỗng hoặc giữ nguyên code mẫu mặc định.',
        overview: '⚠️ Bài làm giữ nguyên nội dung mẫu mặc định "Xin chào World!". Hãy viết mã nguồn theo yêu cầu đề bài.',
        strengths: ['Đã mở giao diện trình soạn thảo.'],
        improvements: ['Hãy thay đổi tiêu đề <h1> và thêm các thẻ HTML theo mô tả bài tập.'],
      };
    }

    const cacheKey = `${problemTitle}_${category}_${optimizedCode}`;
    const now = Date.now();
    if (this.judgeCache.has(cacheKey)) {
      const cached = this.judgeCache.get(cacheKey)!;
      if (now - cached.timestamp < 15 * 60 * 1000) {
        this.logger.log(`⚡ Return cached Gemini AI result for problem: "${problemTitle}" (0 API calls token used)`);
        return cached.result;
      }
    }

    const prompt = `Role: Gemini Web Tutor. Evaluate Web Frontend code against task requirements.
Task Title: ${problemTitle}
Category: ${category}
Task Description: ${cleanDescription}

Student Code:
\`\`\`
${optimizedCode}
\`\`\`

Return ONLY valid JSON (no markdown):
{
  "status": "PASSED" or "FAILED",
  "score": 0 to 100,
  "overview": "Short 1-2 sentence Vietnamese evaluation",
  "strengths": ["Strength 1", "Strength 2"],
  "improvements": ["Advice 1", "Advice 2"]
}`;

    const startTime = Date.now();
    const apiKeys = this.getApiKeys();
    const baseCandidateModels = Array.from(
      new Set([
        'gemini-3.1-flash-lite-preview',
        'gemini-3.5-flash-lite',
        'gemini-3-flash-preview',
        this.getGeminiModel(),
      ]),
    ).filter((m) => Boolean(m) && !m.startsWith('gemini-2.5'));

    let attempt = 0;
    const maxAttempts = Math.min(3, apiKeys.length);
    const triedKeys = new Set<string>();

    while (attempt < maxAttempts) {
      const { key: apiKey, index: keyIndex } = this.getNextApiKeyWithMeta();
      if (triedKeys.has(apiKey) && triedKeys.size < apiKeys.length) {
        attempt++;
        continue;
      }
      triedKeys.add(apiKey);

      const modelsToTry = GeminiHealthRegistry.resolveOrderedModelsForKey(baseCandidateModels, apiKey);
      let keyHad503 = false;
      let last503Body = '';

      for (const m of modelsToTry) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;

        try {
          this.logger.log(`Calling Gemini API (${m}) with OPTIMIZED Compact Prompt (${optimizedCode.length} chars code)...`);
          const response = await axios.post(
            url,
            {
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.2,
                maxOutputTokens: 350,
              },
            },
            { timeout: 10000 },
          );

          const runtimeMs = Date.now() - startTime;
          const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;

          if (!text) {
            throw new Error('Gemini API returned empty response');
          }

          GeminiHealthRegistry.recordSuccess(apiKey, m);

          let parsed: any;
          try {
            let clean = text.trim();
            if (clean.startsWith('```')) {
              clean = clean.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
            }
            parsed = JSON.parse(clean);
          } catch (e) {
            this.logger.warn(`Failed to parse JSON from Gemini API output: ${text}. Using fallback structure.`);
            parsed = {
              status: text.toLowerCase().includes('passed') ? 'PASSED' : 'FAILED',
              score: text.toLowerCase().includes('passed') ? 100 : 50,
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

          const detailedLogs = `========== ĐÁNH GIÁ BÀI TẬP FRONTEND (GEMINI AI API - ${category}) ==========\n\n` +
            `Trạng thái: ${isPassed ? 'ĐÃ HOÀN THÀNH (ACCEPTED)' : 'CHƯA ĐẠT (WRONG_ANSWER)'}\n` +
            `Điểm số: ${score} / 100 điểm\n` +
            `Thời gian phản hồi Gemini API: ${runtimeMs}ms (${m})\n\n` +
            `Mô tả tổng quan: ${overviewText}\n`;

          const result: FrontendJudgeResult = {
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

          this.judgeCache.set(cacheKey, { result, timestamp: Date.now() });

          return result;
        } catch (error: any) {
          const statusNum = Number(error.response?.status) || 0;
          const errBody =
            typeof error.response?.data === 'string'
              ? error.response.data
              : JSON.stringify(error.response?.data || '');
          const retryAfterHeader = error.response?.headers?.['retry-after'] ?? null;

          this.logger.warn(`Gemini API call failed (Key #${keyIndex}, Model ${m}): ${statusNum || error.message}`);

          if (statusNum === 404) {
            GeminiHealthRegistry.recordModel404(apiKey, m, keyIndex);
            continue;
          }
          if (statusNum === 400) {
            continue;
          }
          if (statusNum === 503) {
            GeminiHealthRegistry.recordModel503(m, errBody);
            keyHad503 = true;
            last503Body = errBody;
            continue;
          }
          if (statusNum === 429 || statusNum === 409) {
            GeminiHealthRegistry.recordQuotaFailure(apiKey, m, statusNum, errBody, retryAfterHeader, keyIndex);
            continue;
          }
          if (statusNum === 403) {
            GeminiHealthRegistry.recordKeyFailure(apiKey, statusNum, errBody, retryAfterHeader, keyIndex);
            break;
          }
        }
      }

      if (keyHad503) {
        GeminiHealthRegistry.recordKeyFailure(apiKey, 503, last503Body, null, keyIndex);
      }

      attempt++;
    }

    throw new Error('All Gemini API keys failed or were exhausted.');
  }

  async generateAiFeedback(
    problemTitle: string,
    problemDescription: string,
    code: string,
    language: string,
    verdict: string,
    score: number,
    judgeLogs: string = '',
    testCases: Array<{ input?: string; expectedOutput?: string; isSample?: boolean }> = [],
  ): Promise<string | null> {
    const apiKeys = this.getApiKeys();
    const feedbackCacheKey = `${problemTitle}_${language}_${verdict}_${score}_${(code || '').trim()}`;
    const nowMs = Date.now();
    if (this.feedbackCache.has(feedbackCacheKey)) {
      const cached = this.feedbackCache.get(feedbackCacheKey)!;
      if (nowMs - cached.timestamp < 15 * 60 * 1000) {
        this.logger.log(`⚡ Return cached Gemini AI feedback for problem: "${problemTitle}" (0ms latency)`);
        return cached.feedback;
      }
    }

    const rawLines = (code || '').split('\n');
    const numberedCode = rawLines
      .slice(0, 180)
      .map((line, idx) => `${idx + 1} | ${line}`)
      .join('\n');

    let cleanDescription = (problemDescription || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<\/h[1-6]>/gi, '\n')
      .replace(/<\/li>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/\n\s*\n/g, '\n')
      .trim()
      .substring(0, 1200);

    let sampleExpected = '';
    if (testCases && testCases.length > 0) {
      const tcWithOutput = testCases.find((tc) => tc.expectedOutput && tc.expectedOutput.trim().length > 0);
      if (tcWithOutput && tcWithOutput.expectedOutput) {
        sampleExpected = tcWithOutput.expectedOutput.trim();
      }
    }
    if (!sampleExpected) {
      sampleExpected = `Đáp án chuẩn kỳ vọng của bài toán "${problemTitle}"`;
    }

    let formattedCases = '';
    if (testCases && testCases.length > 0) {
      formattedCases = testCases
        .slice(0, 3)
        .map(
          (tc, idx) =>
            `  Testcase #${idx + 1} (${tc.isSample ? 'Mẫu' : 'Ẩn'}):\n    - Input: "${(tc.input || '').trim().substring(0, 300) || '(Không có input)'}"\n    - Output Kỳ Vọng (Đáp án chuẩn): "${(tc.expectedOutput || '').trim().substring(0, 300) || sampleExpected}"`,
        )
        .join('\n');
    } else {
      formattedCases = `  Testcase Mẫu #1:\n    - Input: "(Không có input)"\n    - Output Kỳ Vọng (Đáp án chuẩn): "${sampleExpected}"`;
    }

    const cleanJudgeLogs = (judgeLogs || '')
      .split('=== AI_FEEDBACK ===')[0]
      .replace(/==========.*?==========/g, '')
      .trim()
      .substring(0, 800);

    const isCompilationError =
      verdict === 'COMPILATION_ERROR' ||
      verdict === 'COMPILE_ERROR' ||
      verdict === 'CE' ||
      (cleanJudgeLogs && /error:|undefined reference|syntax error|compilation failed|fatal error/i.test(cleanJudgeLogs));

    let inferredErrorLine = 1;
    if (isCompilationError && cleanJudgeLogs) {
      const match = cleanJudgeLogs.match(/(?:solution\.(?:cpp|c|java|py|js):|line\s*|\.java:)(\d+)/i);
      if (match && match[1]) {
        const parsed = parseInt(match[1], 10);
        if (!isNaN(parsed) && parsed >= 1 && parsed <= rawLines.length) {
          inferredErrorLine = parsed;
        }
      }
    } else {
      const outputLineIdx = rawLines.findIndex((l) => /cout\s*<<|printf\s*\(|print\s*\(|console\.log|System\.out|return\s+/i.test(l));
      if (outputLineIdx !== -1) {
        inferredErrorLine = outputLineIdx + 1;
      }
    }

    let prompt = '';
    if (isCompilationError) {
      prompt = `Bạn là Chuyên gia Đánh giá Lập trình và AI Mentor Sư phạm. Học sinh vừa nộp bài cho bài toán "${problemTitle}" nhưng bị LỖI BIÊN DỊCH (COMPILATION ERROR).
Hãy phân tích cú pháp và log của Trình biên dịch để hướng dẫn học sinh sửa lỗi theo phương pháp sư phạm:

==================== 1. ĐỀ BÀI ====================
Tên bài tập: ${problemTitle}
Mô tả: ${cleanDescription}

==================== 2. MÃ NGUỒN HỌC SINH (KÈM SỐ DÒNG 1-indexed) ====================
Ngôn ngữ: ${language}
\`\`\`${language}
${numberedCode}
\`\`\`

==================== 3. LOG BÁO LỖI BIÊN DỊCH (COMPILER ERROR) ====================
${cleanJudgeLogs || 'Trình biên dịch báo lỗi cú pháp / liên kết không thành công.'}

==================== YÊU CẦU PHÂN TÍCH VÀ CẤU TRÚC JSON PHẢN HỒI ====================
1. "errorLine" (number): Số dòng cụ thể phát sinh lỗi cú pháp (1-indexed). Nếu log chỉ rõ số dòng, hãy điền đúng dòng đó (ví dụ dòng ${inferredErrorLine}).
2. "overview" (string): 3-4 gạch đầu dòng (bắt đầu bằng "- ") phân tích tổng quan:
   - Ý 1: Thông báo mã nguồn chưa thể biên dịch (0/100 điểm, COMPILATION_ERROR) cho bài toán **"${problemTitle}"**.
   - Ý 2: Phân tích nguyên nhân cú pháp tại dòng ${inferredErrorLine} (trích dẫn lệnh bị lỗi bằng \`code\`).
   - Ý 3: Trích dẫn thông điệp chính từ trình biên dịch.
   - Ý 4: Hướng dẫn sửa tổng quan.
3. "whyFailed" (string): Đúng 3 phần rõ ràng:
   🎯 KỲ VỌNG: Mã nguồn biên dịch thành công mà không phát sinh lỗi cú pháp.
   ⚠️ THỰC TẾ: Trình biên dịch báo lỗi tại dòng ${inferredErrorLine}: [Trích dẫn ngắn gọn thông điệp lỗi chính]
   ❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI: [Giải thích chi tiết vì sao câu lệnh tại dòng ${inferredErrorLine} bị lỗi cú pháp, thiếu hàm main, thiếu thư viện, hoặc lỗi kiểu dữ liệu/dấu chấm phẩy]
4. "howToFix" (string): 3 bước chỉ dẫn sư phạm:
   - Bước 1 (Lý thuyết cú pháp): Nhắc lại quy tắc cấu trúc chuẩn trong ${language}.
   - Bước 2 (Chỉ dẫn sửa từng bước): Hướng dẫn học sinh tự rà soát dòng ${inferredErrorLine} để khắc phục mà TUYỆT ĐỐI KHÔNG CUNG CẤP NGUYÊN VẸN MÃ ĐÁP ÁN.
   - Bước 3 (Tự biên dịch kiểm tra): Hướng dẫn bấm "Chạy thử" để kiểm tra xem đã hết lỗi biên dịch chưa.
5. "fixSnippet" (string): ""
6. "strengths" (string[]): 2 nhận xét động viên học sinh.
7. "improvements" (string[]): 2 lời khuyên về thói quen lập trình sạch và tối ưu biên dịch.

Trả về DUY NHẤT một chuỗi JSON hợp lệ (KHÔNG bọc trong markdown):
{
  "errorLine": ${inferredErrorLine},
  "overview": "- ...\\n- ...\\n- ...",
  "whyFailed": "🎯 KỲ VỌNG: ...\\n⚠️ THỰC TẾ: ...\\n❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI: ...",
  "howToFix": "- Bước 1 (Lý thuyết cú pháp): ...\\n- Bước 2 (Chỉ dẫn sửa từng bước): ...\\n- Bước 3 (Tự kiểm định): ...",
  "fixSnippet": "",
  "strengths": ["..."],
  "improvements": ["...", "..."]
}`;
    } else {
      prompt = `Bạn là Chuyên gia Đánh giá Lập trình và AI Mentor Chuyên nghiệp. Hãy phân tích bài làm của học sinh DỰA TRÊN 100% NGỮ CẢNH CỤ THỂ BÊN DƯỚI.

==================== 1. ĐỀ BÀI & YÊU CẦU CHI TIẾT ====================
Tên bài tập: ${problemTitle}

Mô tả bài toán:
${cleanDescription}

Dữ Liệu Testcase (Input & Output Kỳ Vọng Đáp Án Mẫu):
${formattedCases}

==================== 2. MÃ NGUỒN HỌC SINH NỘP ====================
Ngôn ngữ lập trình: ${language}
Đoạn code do học sinh viết và nộp (ĐÃ KÈM SỐ DÒNG 1-indexed):
\`\`\`${language}
${numberedCode}
\`\`\`

==================== 3. KẾT QUẢ TỪ JUDGE ENGINE ====================
Kết quả chấm bài: ${verdict} (${score}/100 điểm)
${cleanJudgeLogs ? `Log chi tiết từ hệ thống chấm (Khác biệt output thực tế vs đáp án mẫu / Lỗi biên dịch):\n${cleanJudgeLogs}\n` : ''}

==================== YÊU CẦU PHÂN TÍCH VÀ CẤU TRÚC JSON PHẢN HỒI (RẤT CHI TIẾT, KHÔNG NÓI CHUNG CHUNG) ====================
1. "errorLine" (number): Số dòng cụ thể bị lỗi trong mã nguồn học sinh (1-indexed ở trên). Hãy chỉ vào đúng câu lệnh gây sai output (Ví dụ: Dòng ${inferredErrorLine}). KHÔNG trỏ vào dòng #include hay using namespace std;.
2. "overview" (string): Bài phân tích tổng quan BẮT BUỘC TRẢ VỀ DƯỚI DẠNG CÁC GẠCH ĐẦU DÒNG (Mỗi ý nằm trên 1 dòng riêng biệt bắt đầu bằng dấu "- "). Cụ thể gồm 3-4 gạch đầu dòng:
   - Ý 1: Đánh giá trạng thái chấm bài (${score}/100 điểm, kết quả ${verdict}) cho bài toán **"${problemTitle}"**.
   - Ý 2: Phân tích cụ thể câu lệnh học sinh đã viết tại dòng ${inferredErrorLine} (Dùng \`code\` bọc câu lệnh).
   - Ý 3: Đối chiếu giữa kết quả thực tế xuất ra vs đáp án mẫu chuẩn kỳ vọng của đề bài.
   - Ý 4: Đánh giá lý do vì sao chưa đạt điểm tối đa và gợi ý hướng điều chỉnh tổng thể.
   BẮT BUỘC DÙNG ĐỊNH DẠNG MARKDOWN GPT: Bọc câu lệnh code hoặc chuỗi in ra trong cặp dấu backticks \`code\`, dùng **bold** cho tên bài tập hoặc từ khóa quan trọng.
3. "whyFailed" (string): BẮT BUỘC chứa đúng 3 phần rõ ràng được phân tách bằng dòng mới (Dùng \`code\` cho các đoạn mã):
   🎯 ĐẦU RA KỲ VỌNG (EXPECTED): "${sampleExpected}"
   ⚠️ ĐẦU RA THỰC TẾ (ACTUAL): [Trích dẫn chính xác chuỗi mà câu lệnh học sinh in ra]
   ❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI: [Giải thích sâu sắc sự khác biệt từng ký tự, chữ cái, khoảng trắng hay dấu xuống dòng, dùng \`code\` bọc câu lệnh]
4. "howToFix" (string): Hướng dẫn từng bước (step-by-step) CỰC KỲ CHI TIẾT THEO PHƯƠNG PHÁP SƯ PHẠM / GIẢNG DẠY cho học sinh tự tư duy sửa lỗi tại dòng ${inferredErrorLine}.
   TUYỆT ĐỐI KHÔNG CUNG CẤP CÂU LỆNH ĐÁP ÁN CÓ SẴN (Ví dụ: KHÔNG viết \`cout << "Hello, World!";\`).
   BẮT BUỘC chứa đúng 3 phần gạch đầu dòng rõ ràng:
   - Bước 1 (Lý thuyết cốt lõi): Giải thích lý thuyết / nguyên lý lập trình liên quan đến câu lệnh ở dòng ${inferredErrorLine} (Ví dụ: cú pháp xuất dữ liệu trong ${language}, cách xử lý chuỗi ký tự, dấu ngoặc, khoảng trắng hoặc xuống dòng \`\\n\`).
   - Bước 2 (Phương pháp chỉ dẫn từng bước): Hướng dẫn học sinh từng bước tự soi chiếu mã nguồn của mình để phát hiện từ ngữ thiếu/thừa mà TUYỆT ĐỐI KHÔNG CUNG CẤP ĐÁP ÁN CÓ SẴN.
   - Bước 3 (Tự kiểm tra lại): Hướng dẫn học sinh cách bấm chạy thử và tự đánh giá lại kết quả output của mình.
5. "fixSnippet" (string): Trả về chuỗi rỗng "" (Vì không cung cấp đáp án có sẵn).
6. "strengths" (string[]): 2 điểm học sinh đã làm tốt (ví dụ: khai báo thư viện chuẩn, cấu trúc main hợp lệ).
7. "improvements" (string[]): ĐƯA RA ĐÚNG 2 PHƯƠNG PHÁP TỐI ƯU CỤ THỂ CHO BÀI TOÁN "${problemTitle}":
   - Ý 1 (Phương pháp tối ưu mã nguồn/thuật toán): Nêu rõ giải pháp tối ưu độ phức tạp thời gian/bộ nhớ hoặc sử dụng Fast I/O \`ios_base::sync_with_stdio(false); cin.tie(NULL);\` trong C++.
   - Ý 2 (Gợi ý kiểm thử case biên/đặc biệt): Nêu các trường hợp test-case biên đặc biệt cần thử nghiệm (Ví dụ: chuỗi rỗng, số nguyên cực lớn, testcase chứa khoảng trắng hoặc số 0).

Trả về DUY NHẤT một chuỗi JSON hợp lệ (KHÔNG bọc trong markdown \`\`\`json):
{
  "errorLine": ${inferredErrorLine},
  "overview": "- Kết quả chấm bài cho đề bài **\\"${problemTitle}\\"**: ...\\n- Chi tiết câu lệnh dòng ${inferredErrorLine}: ...\\n- Đối chiếu đáp án mẫu: ...\\n- Hướng khắc phục: ...",
  "whyFailed": "🎯 ĐẦU RA KỲ VỌNG (EXPECTED): \\"${sampleExpected}\\"\\n⚠️ ĐẦU RA THỰC TẾ (ACTUAL): ...\\n❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI: ...",
  "howToFix": "- Bước 1 (Lý thuyết cốt lõi): ...\\n- Bước 2 (Phương pháp chỉ dẫn sửa): ...\\n- Bước 3 (Tự kiểm định): ...",
  "fixSnippet": "",
  "strengths": ["..."],
  "improvements": ["Phương pháp tối ưu thuật toán: ...", "Phương pháp kiểm thử case biên: ..."]
}`;
    }

    const baseCandidateModels = Array.from(
      new Set([
        'gemini-3.1-flash-lite-preview',
        'gemini-3.5-flash-lite',
        'gemini-3-flash-preview',
        this.getGeminiModel(),
      ]),
    ).filter((m) => Boolean(m) && !m.startsWith('gemini-2.5'));

    const maxAttempts = Math.min(2, apiKeys.length);
    const TOTAL_BUDGET_MS = 10000;
    const callStartedAt = Date.now();
    let attempt = 0;
    let totalHttpCalls = 0;
    const MAX_HTTP_CALLS = 3;
    const triedKeys = new Set<string>();

    while (attempt < maxAttempts && totalHttpCalls < MAX_HTTP_CALLS && Date.now() - callStartedAt < TOTAL_BUDGET_MS) {
      const { key: apiKey, index: keyIndex } = this.getNextApiKeyWithMeta();
      if (triedKeys.has(apiKey) && triedKeys.size < apiKeys.length) {
        attempt++;
        continue;
      }
      triedKeys.add(apiKey);

      const modelsToTry = GeminiHealthRegistry.resolveOrderedModelsForKey(baseCandidateModels, apiKey);
      let keyHad503 = false;
      let last503Body = '';

      for (const m of modelsToTry) {
        if (totalHttpCalls >= MAX_HTTP_CALLS || Date.now() - callStartedAt >= TOTAL_BUDGET_MS) break;
        totalHttpCalls++;
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
        try {
          const response = await axios.post(
            url,
            {
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.1,
                maxOutputTokens: 900,
              },
            },
            { timeout: 8000 },
          );

          const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            const parsed = this.cleanAndParseJson(text);
            if (parsed && typeof parsed === 'object') {
              GeminiHealthRegistry.recordSuccess(apiKey, m);
              const serialized = JSON.stringify(parsed);
              this.feedbackCache.set(feedbackCacheKey, { feedback: serialized, timestamp: Date.now() });
              this.logger.log(`Gemini AI Mentor feedback generated successfully via model ${m} (Key #${keyIndex}) in ${Date.now() - callStartedAt}ms`);
              return serialized;
            }
          }
        } catch (err: any) {
          const statusNum = Number(err.response?.status) || 0;
          const errBody =
            typeof err.response?.data === 'string'
              ? err.response.data
              : JSON.stringify(err.response?.data || '');
          const retryAfterHeader = err.response?.headers?.['retry-after'] ?? null;

          this.logger.warn(`Gemini AI Mentor feedback call failed (Key #${keyIndex}, Model ${m}): ${statusNum || err.message}`);

          if (statusNum === 404) {
            GeminiHealthRegistry.recordModel404(apiKey, m, keyIndex);
            continue;
          }
          if (statusNum === 400) {
            continue;
          }
          if (statusNum === 503) {
            GeminiHealthRegistry.recordModel503(m, errBody);
            keyHad503 = true;
            last503Body = errBody;
            continue;
          }
          if (statusNum === 429 || statusNum === 409) {
            GeminiHealthRegistry.recordQuotaFailure(apiKey, m, statusNum, errBody, retryAfterHeader, keyIndex);
            continue;
          }
          if (statusNum === 403) {
            GeminiHealthRegistry.recordKeyFailure(apiKey, statusNum, errBody, retryAfterHeader, keyIndex);
            break;
          }
        }
      }

      if (keyHad503) {
        GeminiHealthRegistry.recordKeyFailure(apiKey, 503, last503Body, null, keyIndex);
      }

      attempt++;
    }

    this.logger.warn('All Gemini attempts failed. Engaging smart contextual fallback.');
    const faultyLine = rawLines[inferredErrorLine - 1] ? rawLines[inferredErrorLine - 1].trim() : code.trim();

    if (isCompilationError) {
      return JSON.stringify({
        errorLine: inferredErrorLine,
        overview: [
          `- Kết quả chấm bài cho đề bài **"${problemTitle}"**: Mã nguồn gặp lỗi biên dịch (\`COMPILATION_ERROR\` - 0/100 điểm).`,
          `- Chi tiết dòng phát hiện: Trình biên dịch báo lỗi tại dòng ${inferredErrorLine} (\`${faultyLine || 'cấu trúc mã nguồn'}\`).`,
          `- Đối chiếu thông báo: Hệ thống không thể tạo tệp thực thi do cú pháp chưa hợp lệ hoặc thiếu khai báo bắt buộc.`,
          `- Hướng khắc phục: Kiểm tra lại các cú pháp khai báo, thư viện, hàm \`main\` và các dấu ngoặc.`,
        ].join('\n'),
        whyFailed: `🎯 KỲ VỌNG: Mã nguồn biên dịch thành công mà không phát sinh lỗi cú pháp.\n⚠️ THỰC TẾ: Chương trình gặp lỗi biên dịch (Compilation Error) tại dòng ${inferredErrorLine}.\n❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI: Trình biên dịch báo lỗi tại câu lệnh \`${faultyLine || code.slice(0, 50)}\`. Vui lòng rà soát lại cú pháp và cấu trúc chương trình.`,
        howToFix: [
          `- Bước 1 (Lý thuyết cú pháp): Trong ${language}, mọi chương trình cần tuân thủ cấu trúc chuẩn, có hàm khởi tạo (như \`main\`), khai báo thư viện đầy đủ và đóng mở ngoặc hợp lệ.`,
          `- Bước 2 (Chỉ dẫn sửa từng bước): Rà soát lại dòng ${inferredErrorLine} (\`${faultyLine}\`), kiểm tra dấu chấm phẩy, khai báo kiểu dữ liệu hoặc thư viện bị thiếu.`,
          `- Bước 3 (Tự kiểm định): Bấm nút "Chạy thử (Console)" để biên dịch lại mã nguồn trước khi nộp bài.`,
        ].join('\n'),
        fixSnippet: '',
        strengths: ['Học sinh đã chủ động viết mã nguồn và nộp bài lên hệ thống.'],
        improvements: [
          'Thói quen lập trình: Luôn kiểm tra kỹ các thông báo lỗi của trình biên dịch và biên dịch thử trước khi nộp.',
          'Cú pháp chuẩn: Đảm bảo khai báo đúng thư viện chuẩn và cấu trúc hàm chính theo quy chuẩn ngôn ngữ.',
        ],
      });
    }

    let actualStringMatch = faultyLine.match(/cout\s*<<\s*["']([^"']*)["']|printf\s*\(\s*["']([^"']*)["']|print\s*\(\s*["']([^"']*)["']|console\.log\s*\(\s*["']([^"']*)["']/i);
    let actualDisplay = actualStringMatch
      ? `"${actualStringMatch[1] || actualStringMatch[2] || actualStringMatch[3] || actualStringMatch[4]}"`
      : `Kết quả tính toán từ câu lệnh \`${faultyLine}\``;

    const overviewText = [
      `- Kết quả chấm bài cho bài toán **"${problemTitle}"**: Chưa đạt điểm tối đa (${verdict} - ${score}/100 điểm).`,
      `- Chi tiết mã nguồn: Phát hiện câu lệnh ở dòng ${inferredErrorLine} (\`${faultyLine}\`) có sai sót logic hoặc biểu thức.`,
      `- Phân tích đối chiếu: ${actualDisplay} chưa trùng khớp với đáp án mẫu chuẩn kỳ vọng \`${sampleExpected}\`.`,
      `- Hướng điều chỉnh: Vui lòng kiểm tra lại phép tính, tên biến hoặc khoảng trắng/xuống dòng trong câu lệnh in.`,
    ].join('\n');

    const whyFailedText = `🎯 ĐẦU RA KỲ VỌNG (EXPECTED):\n"${sampleExpected}"\n⚠️ ĐẦU RA THỰC TẾ (ACTUAL):\n${actualDisplay}\n❌ NGUYÊN NHÂN CHI TIẾT BỊ SAI:\nCâu lệnh tại dòng ${inferredErrorLine} (\`${faultyLine}\`) đang xử lý kết quả cho ra giá trị chưa trùng khớp với đáp án mẫu "${sampleExpected}". Vui lòng kiểm tra lại các toán tử, phép tính và biến số.`;

    const howToFixText = [
      `- Bước 1 (Cơ sở lý thuyết): Trong ${language}, câu lệnh xuất dữ liệu cần tuân thủ chính xác từng ký tự, chữ hoa/thường, khoảng trắng và ký tự xuống dòng (\`\\n\`) theo đúng yêu cầu đề bài.`,
      `- Bước 2 (Phương pháp sửa từng bước): Kiểm tra lại câu lệnh ở dòng ${inferredErrorLine} (\`${faultyLine}\`). So sánh cẩn thận từng từ ngữ trong dấu ngoặc kép với đề bài **"${problemTitle}"** để tự phát hiện ký tự thừa hoặc thiếu mà không phụ thuộc vào code mẫu.`,
      `- Bước 3 (Tự kiểm định): Bấm nút "Chạy thử (Console)" ở bảng bên dưới để xác nhận kết quả in ra đúng yêu cầu trước khi nhấn nộp bài.`,
    ].join('\n');

    return JSON.stringify({
      errorLine: inferredErrorLine,
      overview: overviewText,
      whyFailed: whyFailedText,
      howToFix: howToFixText,
      fixSnippet: '',
      strengths: ['Cấu trúc chương trình và khai báo hàm chính hợp lệ.'],
      improvements: [
        `Phương pháp tối ưu thuật toán: Sử dụng kỹ thuật Fast I/O trong C++ (\`ios_base::sync_with_stdio(false); cin.tie(NULL);\`) để nâng cao tốc độ nhập xuất dữ liệu khi xử lý bài toán lớn.`,
        `Phương pháp kiểm thử case biên: Thử nghiệm kiểm tra với các trường hợp biên đặc biệt như chuỗi rỗng, chuỗi chứa nhiều dấu cách hoặc giá trị số cực lớn.`,
      ],
    });
  }
}
