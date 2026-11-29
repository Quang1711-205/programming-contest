import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class AiGeneratorService {
  private readonly logger = new Logger(AiGeneratorService.name);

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

  private readonly MODELS = [
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite-preview',
  ];

  private readonly rateLimitedKeys = new Map<string, number>();
  private readonly RATE_LIMIT_COOLDOWN_MS = 15_000;

  private isKeyRateLimited(apiKey: string): boolean {
    const blockedUntil = this.rateLimitedKeys.get(apiKey);
    if (!blockedUntil) return false;
    if (Date.now() >= blockedUntil) {
      this.rateLimitedKeys.delete(apiKey);
      return false;
    }
    return true;
  }

  private getKeyTag(key: string): string {
    return `...${key.slice(-6)}`;
  }

  private async callGeminiJson<T>(
    systemPrompt: string,
    userPrompt: string,
    maxTokens: number = 2500,
  ): Promise<T | null> {
    const payload = {
      system_instruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        maxOutputTokens: maxTokens,
      },
    };

    const keys = this.getApiKeys();
    for (const apiKey of keys) {
      const keyTag = this.getKeyTag(apiKey);

      if (this.isKeyRateLimited(apiKey)) {
        continue;
      }

      for (const model of this.MODELS) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        try {
          const res = await axios.post(url, payload, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 30000,
          });

          const rawText = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawText) {
            let clean = rawText.trim();
            if (clean.startsWith('```json')) clean = clean.slice(7);
            if (clean.startsWith('```')) clean = clean.slice(3);
            if (clean.endsWith('```')) clean = clean.slice(0, -3);
            clean = clean.trim();

            const parsed = JSON.parse(clean) as T;
            this.logger.log(`Gemini OK: model=${model} key=${keyTag}`);
            return parsed;
          }
        } catch (e: any) {
          const msg = e?.response?.data?.error?.message || e?.message;

          if (msg?.includes('quota') || msg?.includes('429') || msg?.includes('rate')) {
            this.rateLimitedKeys.set(apiKey, Date.now() + this.RATE_LIMIT_COOLDOWN_MS);
            this.logger.warn(`Key ${keyTag} rate-limited, cooling down 15s`);
            break;
          }

          this.logger.warn(`Gemini fail: key=${keyTag} model=${model}: ${msg}`);
        }
      }
    }
    return null;
  }

  async generateLearningObjectives(
    lessonTitle: string,
    lessonContent?: string,
    customPrompt?: string,
    subjectName?: string,
    subjectCode?: string,
  ): Promise<{ objectives: { id: string; title: string; description: string }[] }> {
    const domainContext = subjectName ? `Môn học: "${subjectName}" (${subjectCode || ''}). ` : '';

    const sys = `Bạn là chuyên gia hàng đầu về thiết kế chương trình đào tạo CNTT & Kỹ thuật phần mềm. ${domainContext}
Nhiệm vụ: Đề xuất 3-4 Chuẩn đầu ra (LOs - Learning Objectives) độc bản, bám sát TRỰC TIẾP và CHÍNH XÁC 100% vào tiêu đề bài học "${lessonTitle}".

QUY TẮC BẮT BUỘC KHÔNG ĐƯỢC VI PHẠM:
1. BẮT BUỘC TRÍCH XUẤT 100% CÁC THẺ HTML, CÂU LỆNH SQL, HOẶC TỪ KHÓA KỸ THUẬT XUẤT HIỆN TRONG TÊN BÀI HỌC "${lessonTitle}".
   - Ví dụ minh họa 1: Bài học là "Bài 3: Tạo bảng dữ liệu với <table>, <tr>, <th>, <td>, colspan & rowspan" -> TẤT CẢ LOs BẮT BUỘC phải tập trung về các thẻ <table>, <tr>, <th>, <td> và kỹ thuật colspan/rowspan.
   - Ví dụ minh họa 2: Bài học là "Quản lý bộ nhớ động với malloc(), calloc(), free()" -> TẤT CẢ LOs BẮT BUỘC phải tập trung về malloc(), calloc(), free().
   - TUYỆT ĐỐI KHÔNG sinh ra các thẻ/từ khóa của các bài học khác trừ khi tên bài học này có đề cập đến chúng.
   - Output: Chuẩn đầu ra của bài học phải bám sát 100% theo yêu cầu của tên bài học.
2. Mỗi LO phải rõ ràng, đo lường được theo thang đo Bloom: (Tham khảo - không nhất thiết 100% theo format này, vì chủ yếu dựa vào tên bài học để xác định "Chuẩn đầu ra của bài học này là gì?")
   - LO1: Cấu trúc & Cú pháp các thẻ/từ khóa kỹ thuật cốt lõi trong bài học.
   - LO2: Kỹ thuật phân bổ / Thuộc tính / Phương thức mở rộng trong bài học.
   - LO3: Vận dụng xây dựng sản phẩm / bài tập thực tế chuẩn kỹ thuật.
3. Trả về đúng JSON schema: {"objectives": [{"id":"LO1", "title":"...", "description":"..."}]}`;

    const prompt = `${domainContext}Tên bài học BẮT BUỘC: "${lessonTitle}"
${lessonContent ? `Nội dung tóm tắt bài học: ${lessonContent.slice(0, 400)}` : ''}
${customPrompt ? `Yêu cầu bổ sung từ Giảng viên: ${customPrompt}` : ''}

Hãy trích xuất các từ khóa kỹ thuật, thẻ và khái niệm trong tên bài "${lessonTitle}" và đề xuất 3-4 Chuẩn đầu ra (LOs) bám sát 100% tên bài học này.

Trả về đúng JSON schema:
{
  "objectives": [
    { "id": "LO1", "title": "Tên chuẩn ngắn gọn bám sát các thẻ/từ khóa của bài học", "description": "Mô tả cụ thể kỹ năng hoặc kiến thức đạt được" }
  ]
}`;

    const res = await this.callGeminiJson<{ objectives: { id: string; title: string; description: string }[] }>(sys, prompt, 1024);
    if (res && res.objectives && res.objectives.length > 0) return res;

    return this.createUniversalDynamicLOs(customPrompt || '', lessonTitle, subjectName);
  }

  private createUniversalDynamicLOs(
    promptText: string,
    lessonTitle: string,
    subjectName?: string,
  ): { objectives: { id: string; title: string; description: string }[] } {
    const cleanTitle = lessonTitle
      .replace(/^(bài|lesson|chương|chapter|module)\s*\d+\s*:\s*/i, '')
      .replace(/tổng\s*quan\s*về\s*câu\s*lệnh\s*/i, '')
      .trim();

    const htmlTags = Array.from(cleanTitle.matchAll(/<([^>]+)>/gi)).map((m) => `<${m[1]}>`);
    const parenContent = Array.from(cleanTitle.matchAll(/\(([^)]+)\)/g)).map((m) => m[1]);
    const codeTokens = Array.from(cleanTitle.matchAll(/`([^`]+)`/g)).map((m) => m[1]);

    const extractedKeywords = Array.from(new Set([...htmlTags, ...codeTokens]));
    const keywordsStr = extractedKeywords.length > 0 ? extractedKeywords.join(', ') : '';
    const parenStr = parenContent.length > 0 ? parenContent.join(', ') : '';

    const isSql = (subjectName || '').toLowerCase().includes('cơ sở dữ liệu') || cleanTitle.toLowerCase().includes('select') || cleanTitle.toLowerCase().includes('sql');

    const lo1Title = isSql
      ? `Bản chất & Cú pháp câu lệnh ${cleanTitle}`
      : extractedKeywords.length > 0
      ? `Cấu trúc & Cú pháp ${keywordsStr}`
      : `Bản chất & Cú pháp cốt lõi: ${cleanTitle}`;

    const lo1Desc = isSql
      ? `Nắm vững lý thuyết cơ bản và cấu trúc câu lệnh truy vấn ${cleanTitle}.`
      : `Nắm vững lý thuyết nền tảng và nguyên lý hoạt động của ${cleanTitle}.`;

    const lo2Title = isSql
      ? `Điều kiện & Mệnh đề xử lý: ${cleanTitle}`
      : parenStr
      ? `Kỹ thuật & Thuộc tính (${parenStr})`
      : `Kỹ thuật & Phương thức ứng dụng: ${cleanTitle}`;

    const lo2Desc = isSql
      ? `Vận dụng các mệnh đề điều kiện và thuộc tính nâng cao của ${cleanTitle}.`
      : `Vận dụng các công cụ, phương thức và cú pháp nâng cao của ${cleanTitle} vào bài làm.`;

    const lo3Title = `Thực hành truy vấn & xây dựng sản phẩm: ${cleanTitle.length > 25 ? cleanTitle.slice(0, 22) + '...' : cleanTitle}`;
    const lo3Desc = `Viết mã nguồn trực tiếp giải quyết bài toán thực tế bám sát ${cleanTitle}.`;

    return {
      objectives: [
        { id: 'LO1', title: lo1Title, description: lo1Desc },
        { id: 'LO2', title: lo2Title, description: lo2Desc },
        { id: 'LO3', title: lo3Title, description: lo3Desc },
      ],
    };
  }

  async generateChallengeTest(
    lessonTitle: string,
    learningObjectives: { id: string; title: string; description: string }[],
    customPrompt?: string,
    subjectName?: string,
    subjectCode?: string,
  ): Promise<any[]> {
    const isSql = (subjectCode || '').toUpperCase().includes('SQL') || (subjectName || '').toLowerCase().includes('cơ sở dữ liệu');
    const isWeb = (subjectCode || '').toUpperCase().includes('WEB') || (subjectCode || '').toUpperCase().includes('FE') || (subjectName || '').toLowerCase().includes('html');

    const domainName = isSql ? 'CƠ SỞ DỮ LIỆU & SQL' : isWeb ? 'THIẾT KẾ WEB & HTML/CSS/JS' : 'LẬP TRÌNH & THUẬT TOÁN';

    const loList = learningObjectives.length > 0 ? learningObjectives : [
      { id: 'LO1', title: `Khái niệm cốt lõi bài ${lessonTitle}`, description: `Hiểu bản chất và mục đích của ${lessonTitle}` },
      { id: 'LO2', title: `Cú pháp & Kỹ thuật bài ${lessonTitle}`, description: `Sử dụng chuẩn xác các cú pháp và thuộc tính của ${lessonTitle}` },
      { id: 'LO3', title: `Thực hành ứng dụng bài ${lessonTitle}`, description: `Ứng dụng ${lessonTitle} vào bài làm thực tế` },
    ];

    const loCount = Math.max(1, loList.length);
    let questionsPerLO = 3;
    if (loCount <= 2) questionsPerLO = 5;
    else if (loCount === 3) questionsPerLO = 4;
    else questionsPerLO = 3;

    const targetQuizCount = Math.min(15, Math.max(10, loCount * questionsPerLO));

    const loText = loList.map((lo) => `- ${lo.id}: ${lo.title} (Mô tả chi tiết: ${lo.description || lo.title})`).join('\n');

    const sys = `Bạn là chuyên gia thiết kế bài thi CNTT (${domainName}). Hãy biên soạn bài test thử thách cho bài học "${lessonTitle}" gồm ĐÚNG ${targetQuizCount} câu Quiz trắc nghiệm và 2 bài tập Thực hành coding.

QUY TẮC RÀNG BUỘC CHUYÊN MÔN CỐT LÕI (BẮT BUỘC TUÂN THỦ 100%):
1. TẤT CẢ ${targetQuizCount} câu Quiz và 2 bài Coding BẮT BUỘC PHẢI CHỈ HỎI VỀ ĐÚNG CÁC THẺ, CÂU LỆNH VÀ KIẾN THỨC NÊU TRONG BÀI HỌC "${lessonTitle}" VÀ DANH SÁCH CHUẨN ĐẦU RA (LOS) SAU.
2. TUYỆT ĐỐI KHÔNG ĐƯỢC HỎI CÁC THẺ/KHÁI NIỆM CỦA BÀI HỌC KHÁC.
3. BẮT BUỘC BAO PHỦ 100% TẤT CẢ CÁC CHUẨN ĐẦU RA (LOS). MỖI LO (LO1, LO2, LO3...) BẮT BUỘC PHẢI CÓ TỪ ${questionsPerLO} ĐẾN 4 CÂU HỎI TRẮC NGHIỆM RIÊNG BIỆT.
4. Gán đúng "learningObjectiveId" tương ứng (LO1, LO2, LO3...) cho từng câu hỏi.`;

    const prompt = `Môn học: "${subjectName || domainName}" (Mã: ${subjectCode || ''})
Bài học cần sinh đề: "${lessonTitle}"

DANH SÁCH CHUẨN ĐẦU RA (LOS) CẦN BAO PHỦ 100%:
${loText}

${customPrompt ? `Yêu cầu bổ sung từ Giảng viên: ${customPrompt}` : ''}

Hãy sinh đúng ${targetQuizCount} Quiz trắc nghiệm + 2 Coding TẬP TRUNG CHUẨN XÁC VÀO TIÊU ĐỀ "${lessonTitle}" VÀ BAO PHỦ 100% CÁC LOS TRÊN. Trả về mảng JSON thuần gồm đúng ${targetQuizCount + 2} phần tử:
[
  {
    "id": "q_1",
    "type": "QUIZ",
    "question": "Câu hỏi trắc nghiệm chuyên môn cụ thể trong ${lessonTitle}?",
    "options": ["Đáp án A chuẩn", "Đáp án B nhiễu", "Đáp án C nhiễu", "Đáp án D nhiễu"],
    "correctIndex": 0,
    "knowledgeTag": "Tag ngắn bám sát LO",
    "learningObjectiveId": "LO1",
    "points": 1
  },
  {
    "id": "c_1",
    "type": "CODING",
    "title": "Tên bài thực hành cụ thể",
    "problemDescription": "Mô tả bài tập thực hành bám sát ${lessonTitle}...",
    "sampleInput": "",
    "sampleOutput": "",
    "knowledgeTag": "Thực hành",
    "learningObjectiveId": "LO3",
    "points": 2
  }
]`;

    const res = await this.callGeminiJson<any[]>(sys, prompt, 4000);
    if (res && Array.isArray(res) && res.length >= 8) {
      const quizItems = res.filter((item) => item.type !== 'CODING');
      const codingItems = res.filter((item) => item.type === 'CODING');

      const mappedQuiz = quizItems.map((item, idx) => ({
        ...item,
        id: `q_${idx + 1}`,
        type: 'QUIZ',
        learningObjectiveId: loList[idx % loList.length].id,
      }));

      const mappedCoding = codingItems.map((item, idx) => ({
        ...item,
        id: `c_${idx + 1}`,
        type: 'CODING',
        learningObjectiveId: loList[(idx + 2) % loList.length].id,
      }));

      return [...mappedQuiz, ...mappedCoding];
    }

    return this.buildUniversalDynamicChallengeTest(lessonTitle, loList, subjectCode, subjectName);
  }

  private buildUniversalDynamicChallengeTest(
    lessonTitle: string,
    learningObjectives: { id: string; title: string; description?: string }[],
    subjectCode?: string,
    subjectName?: string,
  ): any[] {
    const cleanTitle = lessonTitle.replace(/^(bài|lesson|chương|chapter|module)\s*\d+\s*:\s*/i, '').trim();
    const htmlTags = Array.from(cleanTitle.matchAll(/<([^>]+)>/gi)).map((m) => `<${m[1]}>`);
    const parenContent = Array.from(cleanTitle.matchAll(/\(([^)]+)\)/g)).map((m) => m[1]);

    const loList = learningObjectives.length > 0 ? learningObjectives : [
      { id: 'LO1', title: `Cấu trúc cốt lõi ${cleanTitle}`, description: `Hiểu bản chất của ${cleanTitle}` },
      { id: 'LO2', title: `Kỹ thuật ứng dụng ${cleanTitle}`, description: `Sử dụng chuẩn xác cú pháp của ${cleanTitle}` },
      { id: 'LO3', title: `Thực hành xây dựng ${cleanTitle}`, description: `Xây dựng sản phẩm hoàn chỉnh với ${cleanTitle}` },
    ];

    const loCount = Math.max(1, loList.length);
    let questionsPerLO = 3;
    if (loCount <= 2) questionsPerLO = 5;
    else if (loCount === 3) questionsPerLO = 4;
    else questionsPerLO = 3;

    const targetQuizCount = Math.min(15, Math.max(10, loCount * questionsPerLO));
    const getLO = (idx: number) => loList[idx % loList.length].id;

    const mainTagStr = htmlTags.length > 0 ? htmlTags.join(', ') : cleanTitle;

    const dynamicQuizPool = [
      {
        question: `Khái niệm hoặc phần tử nào đóng vai trò cốt lõi trong bài học "${cleanTitle}"?`,
        options: [
          `${mainTagStr}`,
          `Hàm kiểm tra bộ nhớ không liên quan`,
          `Thẻ ngắt cấu trúc không phù hợp`,
          `Cấu hình đường dẫn bị lỗi`
        ],
        correctIndex: 0,
        tag: 'Cấu trúc cốt lõi',
      },
      {
        question: `Khi làm việc với ${mainTagStr}, quy tắc cú pháp quan trọng nhất là gì?`,
        options: [
          `Tuân thủ đúng cú pháp, thẻ đóng và thuộc tính theo quy chuẩn của ${cleanTitle}`,
          `Bỏ qua việc khai báo và sử dụng thẻ tự do`,
          `Viết tất cả câu lệnh trên 1 dòng duy nhất`,
          `Không được phép truyền thuộc tính hay tham số`
        ],
        correctIndex: 0,
        tag: 'Cú pháp chuẩn',
      },
      {
        question: `Thuộc tính hoặc tham số nào ${parenContent.length > 0 ? `(${parenContent.join(', ')})` : 'chuyên dụng'} thường được kết hợp trong "${cleanTitle}"?`,
        options: [
          `Các thuộc tính/tham số quy định cấu trúc và hành vi cho ${mainTagStr}`,
          `Thuộc tính đổi màu màn hình hệ thống`,
          `Tham số tự động định dạng lại ổ đĩa`,
          `Không có thuộc tính nào được hỗ trợ`
        ],
        correctIndex: 0,
        tag: 'Kỹ thuật & Thuộc tính',
      },
      {
        question: `Mục đích chính của việc thực hành bài học "${cleanTitle}" là gì?`,
        options: [
          `Xây dựng mã nguồn/giao diện chuẩn ngữ nghĩa, đáp ứng yêu cầu kỹ thuật và tối ưu trải nghiệm`,
          `Tăng dung lượng file mã nguồn lên tối đa`,
          `Thay thế hoàn toàn hệ điều hành`,
          `Tự động gửi email thông báo`
        ],
        correctIndex: 0,
        tag: 'Mục tiêu ứng dụng',
      },
      {
        question: `Khi xảy ra lỗi cú pháp trong "${cleanTitle}", bước kiểm tra nào là đúng đắn nhất?`,
        options: [
          `Rà soát lại cú pháp các phần tử ${mainTagStr} và các thuộc tính đi kèm`,
          `Xóa toàn bộ dự án và tạo lại`,
          `Đổi tên tập tin thành file hình ảnh`,
          `Bỏ qua lỗi và tiếp tục chạy`
        ],
        correctIndex: 0,
        tag: 'Kiểm tra & Sửa lỗi',
      },
    ];

    const quizList = Array.from({ length: targetQuizCount }).map((_, i) => {
      const item = dynamicQuizPool[i % dynamicQuizPool.length];
      return {
        id: `q_${i + 1}`,
        type: 'QUIZ',
        question: item.question,
        options: item.options,
        correctIndex: item.correctIndex,
        knowledgeTag: item.tag,
        learningObjectiveId: getLO(i),
        points: 1,
      };
    });

    const codingList = [
      {
        id: 'c_1',
        type: 'CODING',
        title: `Thực hành xây dựng mã nguồn cho ${cleanTitle}`,
        problemDescription: `Hãy viết mã nguồn hoàn chỉnh thực hiện các yêu cầu kỹ thuật của bài học "${cleanTitle}" (${mainTagStr}).`,
        sampleInput: '',
        sampleOutput: '',
        knowledgeTag: 'Thực hành cốt lõi',
        learningObjectiveId: getLO(0),
        points: 2,
      },
      {
        id: 'c_2',
        type: 'CODING',
        title: `Ứng dụng nâng cao & Chuẩn hóa mã nguồn cho ${cleanTitle}`,
        problemDescription: `Viết mã nguồn ứng dụng kiến thức ${cleanTitle} ${parenContent.length > 0 ? `với (${parenContent.join(', ')})` : ''} bám sát Chuẩn đầu ra bài học.`,
        sampleInput: '',
        sampleOutput: '',
        knowledgeTag: 'Ứng dụng nâng cao',
        learningObjectiveId: getLO(1),
        points: 2,
      },
    ];

    return [...quizList, ...codingList];
  }

  async generatePersonalizedContent(
    lessonTitle: string,
    weakLOs: { id: string; title: string; description: string }[],
    quizCount: number,
    exerciseCount: number,
    subjectName?: string,
    subjectCode?: string,
    lessonContext?: string,
  ): Promise<{ quiz: any[]; practice: any[] }> {
    const safeQuizCount = Math.min(quizCount, 7);
    const safeExerciseCount = Math.min(exerciseCount, 3);

    const isSql = (subjectCode || '').toUpperCase().includes('SQL') || (subjectName || '').toLowerCase().includes('cơ sở dữ liệu');
    const isWeb = (subjectCode || '').toUpperCase().includes('WEB') || (subjectCode || '').toUpperCase().includes('FE') || (subjectName || '').toLowerCase().includes('html');
    const domainName = isSql ? 'CƠ SỞ DỮ LIỆU & SQL' : isWeb ? 'THIẾT KẾ WEB & HTML/CSS/JS' : 'LẬP TRÌNH & THUẬT TOÁN';

    const sys = `Bạn là chuyên gia đề thi môn ${domainName}.
QUY TẮC BẮT BUỘC KHÔNG ĐƯỢC VI PHẠM:
1. "question": Viết TRỰC TIẾP câu hỏi thi trắc nghiệm bám sát nội dung bài học. CẤM TUYỆT ĐỐI không thêm tiền tố lan man.
2. "options": Đưa đúng 4 phương án A, B, C, D khớp 100% về mặt ngữ cảnh với câu hỏi. CẤM TUYỆT ĐỐI mâu thuẫn (VD: Hỏi về Thẻ nhưng lựa chọn lại đưa Thuộc tính).
3. "correctIndex": Chỉ số từ 0 đến 3 ứng với đáp án đúng nhất.
4. "explanation": Giải thích chi tiết vì sao đáp án đó đúng. Trả về JSON thuần.`;

    const weakText = weakLOs.slice(0, 3).map((w) => `${w.id}: ${w.title}`).join('; ');

    const sqlRule = isSql
      ? `- BÀI TẬP THỰC HÀNH MÔN CƠ SỞ DỮ LIỆU (SQL):
  + "title": Tên bài thực hành SQL (VD: 'Truy vấn lọc danh sách sinh viên').
  + "description": Yêu cầu cụ thể viết câu lệnh SQL (SELECT, WHERE, JOIN, GROUP BY...) bám sát bài học "${lessonTitle}".
  + "sampleInput": BẮT BUỘC chứa Mã khởi tạo CSDL mẫu (SQL Init Script) gồm các lệnh SQL CREATE TABLE và INSERT INTO chèn dữ liệu mẫu cho bài làm (VD: 'CREATE TABLE sinh_vien (id INT, ho_ten VARCHAR(50), diem_tb FLOAT);\\nINSERT INTO sinh_vien VALUES (1, "Nguyen Van A", 8.5), (2, "Tran Thi B", 7.0);'). TUYỆT ĐỐI KHÔNG ĐỂ N/A HOẶC TRỐNG.
  + "sampleOutput": Mô tả chi tiết kết quả truy vấn kỳ vọng (VD: 'Danh sách các sinh viên có điểm số >= 8.0').`
      : isWeb
      ? `- BÀI TẬP THỰC HÀNH MÔN LẬP TRÌNH WEB (HTML/CSS/JS):
  + "title": Tên bài thực hành Web bám sát tiêu đề bài học.
  + "description": Yêu cầu chi tiết xây dựng các phần tử HTML/CSS/JS.
  + "sampleInput": Khung mã HTML/CSS ban đầu (nếu có).
  + "sampleOutput": Mô tả kết quả giao diện hiển thị kỳ vọng.`
      : `- BÀI TẬP THỰC HÀNH THUẬT TOÁN & LẬP TRÌNH:
  + "sampleInput": Đầu vào mẫu cho thuật toán.
  + "sampleOutput": Đầu ra mẫu cho thuật toán.`;

    const prompt = `Môn học: "${subjectName || domainName}" (${subjectCode || ''})
Bài học: "${lessonTitle}"
Ngữ cảnh nội dung bài học: "${lessonContext || 'Kiến thức cốt lõi môn học'}"
Các Chuẩn đầu ra học viên còn yếu: ${weakText}

Nhiệm vụ: Sinh đúng ${safeQuizCount} câu Quiz trắc nghiệm + ${safeExerciseCount} bài tập thực hành.
ĐẶC BIỆT LƯU Ý CHẤT LƯỢNG BÀI TẬP:
- Nếu câu hỏi Quiz hỏi về "Thẻ...", 4 phương án A, B, C, D BẮT BUỘC phải là các Thẻ (VD: <h1>, <p>, <a>).
- Nếu câu hỏi Quiz hỏi về "Thuộc tính...", 4 phương án A, B, C, D BẮT BUỘC phải là các Thuộc tính (VD: src, alt, href).
${sqlRule}

JSON schema:
{
  "quiz":[{"id":"ai_q_1","question":"Nội dung câu hỏi?","options":["Phương án A","Phương án B","Phương án C","Phương án D"],"correctIndex":0,"explanation":"...","knowledgeTag":"...","learningObjectiveId":"LO1"}],
  "practice":[{"id":"ai_ex_1","title":"...","description":"...","difficulty":"EASY","sampleInput":"...","sampleOutput":"...","hints":["..."],"knowledgeTag":"...","learningObjectiveId":"LO1"}]
}`;

    const res = await this.callGeminiJson<{ quiz: any[]; practice: any[] }>(sys, prompt, 2500);

    if (res && Array.isArray(res.quiz) && res.quiz.length > 0 && Array.isArray(res.practice)) {
      const verifiedQuiz = this.verifyAndSanitizeQuizQuestions(res.quiz, isWeb);
      return { quiz: verifiedQuiz, practice: res.practice };
    }

    const webQuizPool = [
      {
        question: 'Trong HTML, thẻ nào được sử dụng để tạo tiêu đề trang web có kích thước lớn nhất?',
        options: ['<h1>', '<h6>', '<header>', '<title>'],
        correctIndex: 0,
        explanation: 'Thẻ <h1> định nghĩa tiêu đề cấp 1 lớn nhất trong HTML.',
      },
      {
        question: 'Thuộc tính nào của thẻ <img> dùng để chỉ định đường dẫn hình ảnh cần hiển thị?',
        options: ['src', 'href', 'url', 'link'],
        correctIndex: 0,
        explanation: 'Thuộc tính src (source) chỉ định đường dẫn tập tin ảnh trong thẻ <img>.',
      },
      {
        question: 'Cặp thẻ nào được dùng để tạo danh sách không có thứ tự (dạng dấu chấm bullet) trong HTML?',
        options: ['<ul> và <li>', '<ol> và <li>', '<list> và <item>', '<dl> và <dt>'],
        correctIndex: 0,
        explanation: 'Thẻ <ul> (Unordered List) kết hợp <li> (List Item) tạo danh sách không có thứ tự.',
      },
      {
        question: 'Thuộc tính href được sử dụng trong thẻ HTML nào để tạo đường dẫn liên kết chuyển trang?',
        options: ['<a>', '<link>', '<script>', '<meta>'],
        correctIndex: 0,
        explanation: 'Thẻ <a> (Anchor) sử dụng thuộc tính href chỉ định URL trang liên kết.',
      },
      {
        question: 'Thẻ HTML nào được sử dụng để chèn mã định dạng kiểu dáng CSS trực tiếp vào nội dung trang web?',
        options: ['<style>', '<script>', '<css>', '<design>'],
        correctIndex: 0,
        explanation: 'Thẻ <style> dùng để viết mã CSS trực tiếp trong tài liệu HTML.',
      },
      {
        question: 'Thẻ <head> trong tài liệu HTML5 thường được dùng để chứa loại thông tin nào?',
        options: ['Các thẻ meta, tiêu đề trang title và liên kết CSS', 'Toàn bộ nội dung văn bản hiển thị cho người dùng', 'Các hình ảnh và video chính', 'Bảng dữ liệu báo cáo'],
        correctIndex: 0,
        explanation: 'Thẻ <head> chứa các thông tin cấu hình và khai báo tài nguyên trang.',
      },
      {
        question: 'Quy chuẩn W3C yêu cầu thẻ <img> phải có thuộc tính nào để mô tả văn bản thay thế khi ảnh lỗi?',
        options: ['alt', 'title', 'name', 'description'],
        correctIndex: 0,
        explanation: 'Thuộc tính alt (Alternative Text) cung cấp mô tả văn bản thay thế cho hình ảnh.',
      },
    ];

    const sqlQuizPool = [
      {
        question: 'Trong câu lệnh SQL, từ khóa nào được dùng để trích xuất dữ liệu từ một hoặc nhiều bảng?',
        options: ['SELECT', 'GET', 'FETCH', 'QUERY'],
        correctIndex: 0,
        explanation: 'Từ khóa SELECT dùng để lấy dữ liệu từ bảng trong SQL.',
      },
      {
        question: 'Mệnh đề nào trong SQL được dùng để lọc các bản ghi thỏa mãn điều kiện chỉ định?',
        options: ['WHERE', 'HAVING', 'GROUP BY', 'ORDER BY'],
        correctIndex: 0,
        explanation: 'Mệnh đề WHERE lọc dữ liệu trước khi thực hiện nhóm hoặc trả về kết quả.',
      },
      {
        question: 'Từ khóa nào trong SQL được sử dụng để sắp xếp kết quả trả về theo thứ tự tăng/giảm dần?',
        options: ['ORDER BY', 'GROUP BY', 'SORT BY', 'ARRANGE BY'],
        correctIndex: 0,
        explanation: 'ORDER BY sắp xếp kết quả truy vấn SQL theo cột quy định.',
      },
    ];

    const algoQuizPool = [
      {
        question: 'Cấu trúc nào trong lập trình được sử dụng để rẽ nhánh thực thi câu lệnh dựa trên điều kiện đúng/sai?',
        options: ['if ... else', 'for loop', 'switch ... case', 'while loop'],
        correctIndex: 0,
        explanation: 'Cấu trúc if ... else kiểm tra biểu thức logic để quyết định nhánh code thực thi.',
      },
      {
        question: 'Vòng lặp nào luôn thực hiện khối lệnh bên trong ít nhất 1 lần trước khi kiểm tra điều kiện lặp?',
        options: ['do ... while', 'while', 'for', 'foreach'],
        correctIndex: 0,
        explanation: 'Vòng lặp do ... while kiểm tra điều kiện lặp ở cuối mỗi vòng lặp.',
      },
    ];

    const pool = isWeb ? webQuizPool : isSql ? sqlQuizPool : algoQuizPool;

    const quizFallback = Array.from({ length: safeQuizCount }).map((_, i) => {
      const template = pool[i % pool.length];
      const lo = weakLOs[i % weakLOs.length];
      return {
        id: `ai_q_${i + 1}`,
        question: template.question,
        options: template.options,
        correctIndex: template.correctIndex,
        explanation: template.explanation,
        knowledgeTag: lo?.title || 'Ôn tập',
        learningObjectiveId: lo?.id || 'LO1',
      };
    });

    const webPracticePool = [
      {
        title: 'Tạo khung giao diện HTML5 chuẩn có thẻ title và heading h1',
        description: 'Viết mã HTML5 hoàn chỉnh chứa thẻ title và một tiêu đề h1 hiển thị nội dung trang.',
        sampleInput: '',
        sampleOutput: 'Trang web hiển thị thẻ h1 tiêu đề bài học.',
      },
      {
        title: 'Xây dựng danh sách liên kết điều hướng trong HTML',
        description: 'Viết mã HTML tạo một danh sách <ul> gồm 3 mục có chèn các thẻ <a> liên kết.',
        sampleInput: '',
        sampleOutput: 'Danh sách 3 liên kết chuyển trang chuẩn HTML.',
      },
    ];

    const sqlPracticePool = [
      {
        title: 'Truy vấn lọc danh sách sinh viên có điểm số trên trung bình',
        description: 'Viết câu lệnh SQL SELECT danh sách sinh viên thỏa mãn điều kiện điểm số >= 8.0.',
        sampleInput: `CREATE TABLE sinh_vien (\n  id INT PRIMARY KEY,\n  ho_ten VARCHAR(50),\n  diem_tb FLOAT\n);\n\nINSERT INTO sinh_vien VALUES\n(1, 'Nguyen Van A', 8.5),\n(2, 'Tran Thi B', 7.0),\n(3, 'Le Van C', 9.2);`,
        sampleOutput: 'Danh sách sinh viên gồm Nguyen Van A (8.5) và Le Van C (9.2)',
      },
      {
        title: 'Truy vấn kết nối bảng sinh viên và khoa bằng INNER JOIN',
        description: 'Viết câu lệnh SQL INNER JOIN để lấy thông tin ho_ten sinh viên và ten_khoa tương ứng.',
        sampleInput: `CREATE TABLE khoa (\n  id INT PRIMARY KEY,\n  ten_khoa VARCHAR(50)\n);\n\nCREATE TABLE sinh_vien (\n  id INT PRIMARY KEY,\n  ho_ten VARCHAR(50),\n  khoa_id INT\n);\n\nINSERT INTO khoa VALUES (1, 'CNTT'), (2, 'KTPM');\nINSERT INTO sinh_vien VALUES (1, 'Nguyen Van A', 1), (2, 'Tran Thi B', 2);`,
        sampleOutput: 'Danh sách kết nối 2 bảng sinh_vien và khoa theo khoa_id',
      },
    ];

    const algoPracticePool = [
      {
        title: 'Viết thuật toán kiểm tra tính chẵn lẻ của số nguyên',
        description: 'Nhập số nguyên n và thực hiện kiểm tra, in ra màn hình thông báo số chẵn hay số lẻ.',
        sampleInput: '4',
        sampleOutput: 'So chan',
      },
    ];

    const practicePool = isWeb ? webPracticePool : isSql ? sqlPracticePool : algoPracticePool;

    const practiceFallback = Array.from({ length: safeExerciseCount }).map((_, i) => {
      const template = practicePool[i % practicePool.length];
      const lo = weakLOs[i % weakLOs.length];
      return {
        id: `ai_ex_${i + 1}`,
        title: template.title,
        description: template.description,
        difficulty: 'EASY',
        sampleInput: template.sampleInput || '',
        sampleOutput: template.sampleOutput || '',
        hints: ['Đọc kỹ yêu cầu đề bài', 'Kiểm tra cú pháp bám sát bài học'],
        knowledgeTag: lo?.title || 'Luyện tập',
        learningObjectiveId: lo?.id || 'LO1',
      };
    });

    return { quiz: quizFallback, practice: practiceFallback };
  }

  private verifyAndSanitizeQuizQuestions(quizList: any[], isWeb: boolean): any[] {
    const webStrictVerifiedPairs = [
      {
        question: 'Trong HTML5, thẻ nào được sử dụng để tạo tiêu đề trang web có kích thước lớn nhất?',
        options: ['Thẻ <h1>', 'Thẻ <h6>', 'Thẻ <header>', 'Thẻ <title>'],
        correctIndex: 0,
        explanation: 'Thẻ <h1> định nghĩa tiêu đề cấp 1 lớn nhất trong HTML.',
      },
      {
        question: 'Thuộc tính alt của thẻ <img> đóng vai trò gì trong trang HTML?',
        options: ['Thuộc tính alt cung cấp văn bản thay thế khi ảnh lỗi', 'Thuộc tính src chỉ định đường dẫn hình ảnh', 'Thuộc tính title hiển thị tooltip khi rê chuột', 'Thuộc tính id định danh cho thẻ hình ảnh'],
        correctIndex: 0,
        explanation: 'Thuộc tính alt (alternative text) hiển thị văn bản thay thế khi hình ảnh gặp sự cố không thể tải được.',
      },
      {
        question: 'Thuộc tính nào của thẻ <img> dùng để chỉ định đường dẫn tập tin hình ảnh cần hiển thị?',
        options: ['Thuộc tính src', 'Thuộc tính alt', 'Thuộc tính title', 'Thuộc tính href'],
        correctIndex: 0,
        explanation: 'Thuộc tính src (source) chỉ định đường dẫn tập tin ảnh trong thẻ <img>.',
      },
      {
        question: 'Cặp thẻ nào được dùng để tạo danh sách không có thứ tự (dạng dấu chấm bullet) trong HTML?',
        options: ['Thẻ <ul> và <li>', 'Thẻ <ol> và <li>', 'Thẻ <list> và <item>', 'Thẻ <dl> và <dt>'],
        correctIndex: 0,
        explanation: 'Thẻ <ul> (Unordered List) kết hợp <li> (List Item) tạo danh sách không có thứ tự.',
      },
      {
        question: 'Thuộc tính href được sử dụng trong thẻ HTML nào để tạo đường dẫn liên kết chuyển trang?',
        options: ['Thẻ <a>', 'Thẻ <link>', 'Thẻ <script>', 'Thẻ <meta>'],
        correctIndex: 0,
        explanation: 'Thẻ <a> (Anchor) sử dụng thuộc tính href chỉ định URL trang liên kết.',
      },
      {
        question: 'Thẻ HTML nào được sử dụng để chèn mã định dạng kiểu dáng CSS trực tiếp vào nội dung trang web?',
        options: ['Thẻ <style>', 'Thẻ <script>', 'Thẻ <css>', 'Thẻ <design>'],
        correctIndex: 0,
        explanation: 'Thẻ <style> chèn khối mã CSS trực tiếp vào phần head hoặc body của HTML.',
      },
      {
        question: 'Trong CSS, thuộc tính nào được sử dụng để thay đổi màu chữ của một phần tử trang web?',
        options: ['color', 'font-color', 'text-color', 'background-color'],
        correctIndex: 0,
        explanation: 'Thuộc tính color điều chỉnh màu sắc chữ của văn bản trong CSS.',
      },
    ];

    return quizList.map((q, idx) => {
      let questionText = (q.question || '')
        .replace(/^câu\s*hỏi\s*(củng\s*cố\s*kiến\s*thức\s*môn\s*.*?\s*cho\s*|về\s*|trắc\s*nghiệm\s*)?/i, '')
        .replace(/^nêu\s*câu\s*hỏi\s*:/i, '')
        .trim();

      let options = Array.isArray(q.options) && q.options.length === 4 ? q.options : null;
      let correctIndex = typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0;

      const isAskingTag = /thẻ\s*(nào|gì)/i.test(questionText) || /thẻ\s*html/i.test(questionText);
      const isAskingAttr = /thuộc\s*tính\s*(nào|gì)/i.test(questionText);

      const hasTagOptions = options?.some((opt: string) => /thẻ|<\w+>/i.test(opt));
      const hasAttrOptions = options?.some((opt: string) => /thuộc\s*tính|src|alt|href|id|title|class/i.test(opt));

      let isContradictory = false;
      if (isAskingTag && hasAttrOptions && !hasTagOptions) isContradictory = true;
      if (isAskingAttr && hasTagOptions && !hasAttrOptions) isContradictory = true;
      if (!options || options.some((opt: string) => opt.includes('Phương án chưa chính xác') || opt.includes('Đáp án đúng'))) isContradictory = true;

      if (isContradictory && isWeb) {
        const verifiedPair = webStrictVerifiedPairs[idx % webStrictVerifiedPairs.length];
        return {
          id: q.id || `ai_q_${idx + 1}`,
          question: verifiedPair.question,
          options: verifiedPair.options,
          correctIndex: verifiedPair.correctIndex,
          explanation: verifiedPair.explanation,
          knowledgeTag: q.knowledgeTag || 'Kiến thức HTML/CSS',
        };
      }

      return {
        id: q.id || `ai_q_${idx + 1}`,
        question: questionText,
        options: options || webStrictVerifiedPairs[idx % webStrictVerifiedPairs.length].options,
        correctIndex,
        explanation: q.explanation || 'Đáp án đúng bám sát lý thuyết bài học.',
        knowledgeTag: q.knowledgeTag || 'Kiến thức bài học',
      };
    });
  }

  async generateChallengeFeedback(
    lessonTitle: string,
    score: number,
    totalQuestions: number,
    correctCount: number,
    weakLOs: { id: string; title: string }[],
    subjectName?: string,
  ): Promise<{ overview: string; strengths: string[]; areasToImprove: string[]; recommendation: string }> {
    const sys = `Bạn là cố vấn học tập AI chuyên nghiệp. Phân tích kết quả bài test thử thách bài học "${lessonTitle}" môn ${subjectName || 'CNTT'}.
YÊU CẦU QUAN TRỌNG:
1. "overview": Phân tích sâu 3-4 câu về mức độ làm chủ kiến thức bài "${lessonTitle}" của học viên (điểm đạt ${score}%, ${correctCount}/${totalQuestions} câu đúng). Không khen sáo rỗng.
2. "strengths": 2-3 điểm mạnh cụ thể.
3. "areasToImprove": 2-3 kiến thức/kỹ năng cần tiếp tục hoàn thiện.
4. "recommendation": Lời khuyên định hướng rõ ràng.`;

    const prompt = `Bài học: "${lessonTitle}"
Điểm số: ${score}% (Đúng ${correctCount}/${totalQuestions} câu)
Trạng thái: ${score >= 90 ? 'VƯỢT QUA THỬ THÁCH' : 'CHƯA ĐẠT NGƯỠNG RÚT NGẮN'}
Các mảng chưa vững: ${weakLOs.map((w) => w.title).join(', ') || 'Không có'}

Hãy trả về JSON phản hồi cá nhân hóa cao:
{
  "overview": "Phân tích cụ thể chi tiết về kết quả bài nộp...",
  "strengths": ["...", "..."],
  "areasToImprove": ["...", "..."],
  "recommendation": "..."
}`;

    const res = await this.callGeminiJson<{ overview: string; strengths: string[]; areasToImprove: string[]; recommendation: string }>(sys, prompt, 1200);
    if (res && res.overview) return res;

    const isPassed = score >= 90;
    return {
      overview: isPassed
        ? `Xuất sắc! Bạn đã đạt ${score}% bài test thử thách bài học "${lessonTitle}". Cấu trúc cú pháp và tư duy làm bài thực hành của bạn rất chuẩn xác.`
        : `Bạn đã đạt ${score}% bài test thử thách bài học "${lessonTitle}". Tuy chưa đạt ngưỡng 90% để rút ngắn bài học nhưng bài làm đã thể hiện nỗ lực làm bài tốt.`,
      strengths: [
        isPassed ? 'Hiểu rõ khái niệm và quy chuẩn bài học' : 'Hoàn thành tốt các câu hỏi lý thuyết cơ bản',
        'Viết mã thực hành đúng cú pháp yêu cầu',
      ],
      areasToImprove: [
        weakLOs.length > 0 ? `Củng cố lại kiến thức: ${weakLOs.map((w) => w.title).join(', ')}` : 'Rèn luyện thêm kỹ năng viết mã HTML/CSS tối ưu chuẩn W3C',
      ],
      recommendation: isPassed
        ? 'Bạn đã mở khóa hoàn thành bài học này! Hãy chuyển sang bài học tiếp theo trong lộ trình.'
        : 'Hãy ôn lại các đoạn bài giảng và thực hành lại các câu còn vướng trước khi thử lại.',
    };
  }

  async evaluateAiInsertedWebCodeWithGemini(
    problemTitle: string,
    problemDescription: string,
    studentCode: string,
    sampleInput?: string,
    sampleOutput?: string,
  ): Promise<{
    isPassed: boolean;
    score: number;
    feedback: string;
    overview: string;
    strengths: string[];
    improvements: string[];
    criteriaResults: { criterion: string; isMet: boolean }[];
  }> {
    const codeBodyContent = (studentCode || '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<head[\s\S]*?<\/head>/gi, '')
      .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
      .replace(/<html[\s\S]*?>/gi, '')
      .replace(/<\/html>/gi, '')
      .replace(/<body[\s\S]*?>/gi, '')
      .replace(/<\/body>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*/g, '')
      .replace(/console\.log\(.*?\);?/gi, '')
      .trim();

    const userTags = Array.from(codeBodyContent.matchAll(/<([a-z1-6]+)\b[^>]*>/gi))
      .map((m) => m[1].toLowerCase())
      .filter((t) => !['html', 'head', 'meta', 'title', 'body', 'style', 'script'].includes(t));

    if (!codeBodyContent || userTags.length === 0) {
      return {
        isPassed: false,
        score: 0,
        feedback: 'Bài nộp chưa đạt yêu cầu (0/100 điểm): Bạn chưa viết mã HTML/CSS bài làm bên trong <body> hoặc chỉ mới nộp mẫu khung mặc định.',
        overview: '❌ Mã nguồn bài nộp chưa chứa thẻ HTML bài làm bên trong <body>.',
        strengths: ['Đã mở không gian bài tập thực hành AI.'],
        improvements: ['Bổ sung các thẻ phần tử HTML/CSS theo yêu cầu đề bài.'],
        criteriaResults: [{ criterion: 'Có mã nguồn bài làm trong <body>', isMet: false }],
      };
    }

    const sys = `Bạn là Chuyên gia Đánh giá Mã nguồn Web HTML/CSS/JS của Hệ thống Bài tập Bổ trợ AI.
Nhiệm vụ: Chấm điểm và phân tích chi tiết bài làm thực hành của sinh viên dựa trên YÊU CẦU ĐỀ BÀI BỔ TRỢ AI.
QUY TẮC ĐÁNH GIÁ CHÍNH XÁC VÀ NGHIÊM NGẶT 100%:
1. "isPassed": BẮT BUỘC trả về true (score = 100) khi và chỉ khi sinh viên viết ĐẦY ĐỦ các thẻ HTML cốt lõi và thuộc tính theo đúng yêu cầu đề bài. Trả về false (score = 0) nếu thiếu thẻ chính hoặc chưa thực hiện theo đề bài.
2. "overview": Phân tích tổng quan 2-3 câu về kết quả làm bài.
3. "strengths": Mảng 2-3 điểm mạnh cụ thể sinh viên đã viết đúng (Ví dụ: ["Khởi tạo danh sách <ul> và các thẻ <li> chuẩn ngữ nghĩa", "Thuộc tính href trỏ đúng URL"]).
4. "improvements": Mảng 1-3 điểm cần cải thiện hoặc bổ sung (Ví dụ: ["Có thể thêm thuộc tính target='_blank' để mở liên kết ở tab mới"]).
5. "criteriaResults": Mảng các tiêu chí kiểm tra chi tiết [{"criterion": "Tên tiêu chí", "isMet": true/false}].
6. "feedback": Chuỗi tổng hợp nhận xét 2-3 câu.
TRẢ VỀ JSON THUẦN SCHEMA:
{
  "isPassed": true,
  "score": 100,
  "overview": "...",
  "strengths": ["...", "..."],
  "improvements": ["..."],
  "criteriaResults": [{"criterion": "...", "isMet": true}],
  "feedback": "..."
}`;

    const prompt = `[BÀI TẬP BỔ TRỢ AI]: "${problemTitle}"
[YÊU CẦU CHI TIẾT]: "${problemDescription || problemTitle}"
[KẾT QUẢ KỲ VỌNG]: "${sampleOutput || 'Chuẩn ngữ nghĩa W3C HTML5'}"

[THẺ NGƯỜI DÙNG VIẾT TRONG BODY]:
\`\`\`html
${codeBodyContent}
\`\`\`

[TOÀN BỘ MÃ NGUỒN NỘP]:
\`\`\`html
${studentCode}
\`\`\`

Hãy chấm bài chi tiết và trả về JSON thuần:`;

    try {
      const res = await this.callGeminiJson<any>(sys, prompt, 1500);
      if (res && typeof res.isPassed === 'boolean' && (res.overview || res.feedback)) {
        const isPassed = res.isPassed;
        const score = typeof res.score === 'number' ? res.score : isPassed ? 100 : 0;
        const overview = res.overview || (isPassed ? '✓ Mã nguồn thực thi chuẩn xác và đáp ứng hoàn toàn yêu cầu đề bài.' : '❌ Mã nguồn chưa đáp ứng đầy đủ yêu cầu đề bài.');
        const strengths = Array.isArray(res.strengths) && res.strengths.length > 0 ? res.strengths : [isPassed ? 'Cấu trúc thẻ HTML đúng ngữ nghĩa' : 'Đã có cấu trúc bài làm'];
        const improvements = Array.isArray(res.improvements) && res.improvements.length > 0 ? res.improvements : [isPassed ? 'Tiếp tục rèn luyện kỹ năng' : 'Bổ sung các thẻ còn thiếu'];
        const criteriaResults = Array.isArray(res.criteriaResults) ? res.criteriaResults : [{ criterion: 'Đáp ứng yêu cầu đề bài', isMet: isPassed }];
        const feedback = res.feedback || `${overview}\n- Điểm mạnh: ${strengths.join('; ')}\n- Cần cải thiện: ${improvements.join('; ')}`;

        return {
          isPassed,
          score,
          feedback,
          overview,
          strengths,
          improvements,
          criteriaResults,
        };
      }
    } catch (e: any) {
      this.logger.warn(`Gemini AI Insert evaluation error: ${e.message}`);
    }

    const baseEval = await this.evaluateWebCodeWithGemini(problemTitle, problemDescription, studentCode);
    const isPassed = baseEval.isPassed;
    const overview = isPassed
      ? '✓ Mã nguồn đã khởi tạo đúng các thẻ phần tử và đáp ứng yêu cầu bài tập bổ trợ AI.'
      : baseEval.feedback;
    const strengths = isPassed
      ? ['Khai báo các thẻ phần tử HTML chuẩn ngữ nghĩa', 'Thuộc tính liên kết trỏ đúng chỉ dẫn']
      : ['Đã có nỗ lực viết mã nguồn bài làm'];
    const improvements = isPassed
      ? ['Tiếp tục luyện tập với các bài học tiếp theo']
      : ['Rà soát lại danh sách các thẻ phần tử còn thiếu theo yêu cầu đề bài'];
    const criteriaResults = [
      { criterion: 'Tạo thẻ phần tử cốt lõi', isMet: isPassed },
      { criterion: 'Khai báo các thuộc tính liên quan', isMet: isPassed },
    ];

    return {
      isPassed,
      score: baseEval.score,
      feedback: baseEval.feedback,
      overview,
      strengths,
      improvements,
      criteriaResults,
    };
  }

  async evaluateWebCodeWithGemini(
    problemTitle: string,
    problemDescription: string,
    studentCode: string,
  ): Promise<{ isPassed: boolean; score: number; feedback: string }> {
    const codeBodyContent = (studentCode || '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<head[\s\S]*?<\/head>/gi, '')
      .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
      .replace(/<html[\s\S]*?>/gi, '')
      .replace(/<\/html>/gi, '')
      .replace(/<body[\s\S]*?>/gi, '')
      .replace(/<\/body>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*/g, '')
      .replace(/console\.log\(.*?\);?/gi, '')
      .trim();

    const userTags = Array.from(codeBodyContent.matchAll(/<([a-z1-6]+)\b[^>]*>/gi))
      .map((m) => m[1].toLowerCase())
      .filter((t) => !['html', 'head', 'meta', 'title', 'body', 'style', 'script'].includes(t));

    if (!codeBodyContent || userTags.length === 0) {
      return {
        isPassed: false,
        score: 0,
        feedback: 'Bài nộp chưa đạt yêu cầu (0/100 điểm): Bạn chưa viết thẻ HTML bài làm bên trong <body> hoặc chỉ mới nộp mẫu khung mặc định. Vui lòng bổ sung các thẻ theo đề bài.',
      };
    }

    const sys = `Bạn là chuyên gia chấm thi lập trình Web HTML/CSS/JS.
Nhiệm vụ: Phân tích chi tiết mã nguồn HTML/CSS/JS của sinh viên đối chiếu trực tiếp với đề bài.
ĐÁNH GIÁ CHÍNH XÁC VÀ NGHIÊM NGẶT 100%:
QUY TẮC BẮT BUỘC (CẤM CHO ĐIỂM ẢO / ĐẠT SAI):
1. "isPassed": BẮT BUỘC trả về false và score = 0 nếu sinh viên CHƯA VIẾT THẺ HOẶC THIẾU THẺ THEO ĐỀ BÀI (ví dụ: đề bài yêu cầu danh sách <ul> hay <ol> kèm liên kết <a> nhưng trong <body> không có thẻ <ul>/<ol>/<li>/<a>, hoặc đề bài yêu cầu thẻ <h1> nhưng <body> không có <h1>, hoặc <body> chỉ có comment/khung html mặc định).
2. Chỉ trả về isPassed: true và score = 100 khi và chỉ khi sinh viên đã viết ĐẦY ĐỦ các thẻ HTML cốt lõi thỏa mãn đề bài.
3. "feedback": Nhận xét chi tiết 2-3 câu nêu RÕ thẻ nào đã viết đúng và thẻ nào còn thiếu theo đề bài.
Trả về JSON thuần schema: {"isPassed": false, "score": 0, "feedback": "..."}`;

    const prompt = `Đề bài thực hành: "${problemTitle}"
Yêu cầu chi tiết: "${problemDescription || problemTitle}"

Nội dung thẻ người học thực sự viết trong <body>:
\`\`\`html
${codeBodyContent}
\`\`\`

Toàn bộ mã nguồn nộp:
\`\`\`html
${studentCode}
\`\`\`

Đánh giá chi tiết và trả về JSON thuần:`;

    const res = await this.callGeminiJson<{ isPassed: boolean; score: number; feedback: string }>(sys, prompt, 1200);
    if (res && typeof res.isPassed === 'boolean' && res.feedback) {
      return {
        isPassed: res.isPassed,
        score: typeof res.score === 'number' ? res.score : res.isPassed ? 100 : 0,
        feedback: res.feedback,
      };
    }

    const cleanTitle = `${problemTitle} ${problemDescription}`.toLowerCase();

    const hasOl = userTags.includes('ol');
    const hasUl = userTags.includes('ul');
    const hasLi = userTags.includes('li');
    const hasAnchor = userTags.includes('a') || /href\s*=/i.test(codeBodyContent);
    const hasHeadings = userTags.some((t) => ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header'].includes(t));
    const hasTable = userTags.includes('table') && (userTags.includes('tr') || userTags.includes('td') || userTags.includes('th'));
    const hasForm = userTags.some((t) => ['form', 'input', 'textarea', 'button', 'select'].includes(t));

    let isPassed = false;
    let smartFeedback = '';

    if (cleanTitle.includes('danh sách') || cleanTitle.includes('ul') || cleanTitle.includes('ol')) {
      const isOrdered = (cleanTitle.includes('có thứ tự') && !cleanTitle.includes('không có thứ tự')) || cleanTitle.includes('(ol)');

      if (isOrdered) {
        if (hasOl && hasLi) {
          isPassed = true;
          smartFeedback = 'Mã nguồn đã khởi tạo chuẩn xác danh sách có thứ tự với cặp thẻ <ol> và các thẻ <li> theo yêu cầu đề bài.';
        } else {
          isPassed = false;
          smartFeedback = 'Bài nộp chưa đạt (0/100 điểm): Đề bài yêu cầu xây dựng danh sách có thứ tự (thẻ <ol> và <li>) nhưng mã nguồn của bạn chưa bổ sung các thẻ này.';
        }
      } else if (cleanTitle.includes('liên kết') || cleanTitle.includes('<a>') || cleanTitle.includes('href')) {
        if ((hasUl || hasOl) && hasLi && hasAnchor) {
          isPassed = true;
          smartFeedback = 'Mã nguồn đã khởi tạo chuẩn xác danh sách liên kết với thẻ <ul>/<ol>, <li> và các thẻ liên kết <a>.';
        } else {
          isPassed = false;
          smartFeedback = `Bài nộp chưa đạt (0/100 điểm): Đề bài yêu cầu tạo danh sách liên kết điều hướng (thẻ <ul>, <li> và <a>), nhưng mã nguồn của bạn còn thiếu: ${!hasUl && !hasOl ? 'thẻ <ul>/<ol>, ' : ''}${!hasLi ? 'thẻ <li>, ' : ''}${!hasAnchor ? 'thẻ <a> liên kết' : ''}.`;
        }
      } else if (hasUl || hasOl) {
        if (hasLi) {
          isPassed = true;
          smartFeedback = 'Mã nguồn đã khởi tạo chuẩn xác danh sách với các thẻ <li> theo đúng đề bài.';
        } else {
          isPassed = false;
          smartFeedback = 'Bài nộp chưa đạt (0/100 điểm): Đề bài yêu cầu tạo danh sách nhưng bạn chưa có các thẻ <li> thành phần bên trong.';
        }
      } else {
        isPassed = false;
        smartFeedback = 'Bài nộp chưa đạt (0/100 điểm): Đề bài yêu cầu xây dựng danh sách nhưng mã nguồn của bạn thiếu thẻ <ul> hoặc <ol>.';
      }
    } else if (cleanTitle.includes('tiêu đề') || cleanTitle.includes('heading') || cleanTitle.includes('h1')) {
      if (hasHeadings) {
        isPassed = true;
        smartFeedback = 'Mã nguồn đã tạo thẻ tiêu đề h1-h6 thành công theo chuẩn ngữ nghĩa HTML5.';
      } else {
        isPassed = false;
        smartFeedback = 'Bài nộp chưa đạt (0/100 điểm): Đề bài yêu cầu thẻ tiêu đề (<h1>-<h6>) nhưng mã nguồn của bạn chưa bổ sung thẻ tiêu đề trong <body>.';
      }
    } else if (cleanTitle.includes('bảng') || cleanTitle.includes('table')) {
      if (hasTable) {
        isPassed = true;
        smartFeedback = 'Mã nguồn đã tạo bảng dữ liệu với các thẻ table, tr, td/th thành công.';
      } else {
        isPassed = false;
        smartFeedback = 'Bài nộp chưa đạt (0/100 điểm): Đề bài yêu cầu tạo bảng dữ liệu (thẻ <table>, <tr>, <td>) nhưng mã nguồn chưa có các thẻ này.';
      }
    } else if (cleanTitle.includes('form') || cleanTitle.includes('biểu mẫu') || cleanTitle.includes('input')) {
      if (hasForm) {
        isPassed = true;
        smartFeedback = 'Mã nguồn đã tạo biểu mẫu HTML với các thẻ form/input thành công.';
      } else {
        isPassed = false;
        smartFeedback = 'Bài nộp chưa đạt (0/100 điểm): Đề bài yêu cầu tạo biểu mẫu (thẻ <form>, <input>) nhưng mã nguồn chưa có các thẻ này.';
      }
    } else {
      isPassed = userTags.length >= 1;
      smartFeedback = isPassed
        ? 'Mã nguồn đã viết các thẻ phần tử HTML cốt lõi và đáp ứng yêu cầu thực hành.'
        : 'Bài nộp chưa đạt (0/100 điểm): Mã nguồn chưa chứa bất kỳ thẻ phần tử HTML nào trong <body> theo đề bài.';
    }

    return {
      isPassed,
      score: isPassed ? 100 : 0,
      feedback: smartFeedback,
    };
  }

  async generateSqlAiFeedback(
    problemTitle: string,
    problemDescription: string,
    studentCode: string,
    judgeVerdict: string,
    isPassed: boolean,
    detailedLogs: string,
  ): Promise<{ overview: string; strengths: string[]; improvements: string[]; feedback: string }> {
    const cleanSql = (studentCode || '').trim();

    if (!cleanSql || cleanSql.includes('...') || cleanSql.includes('SELECT * FROM ...')) {
      return {
        overview: 'Bài làm thực hành SQL chưa được thực hiện.',
        strengths: ['Đã khởi tạo câu hỏi thực hành.'],
        improvements: ['Cần thay thế các ký tự giữ chỗ (...) và viết đầy đủ câu lệnh SQL (SELECT, WHERE, JOIN...) theo đề bài.'],
        feedback: 'Bài làm chưa được thực hiện (0/100 điểm): Mã nguồn SQL còn chứa ký tự giữ chỗ (...) và chưa có câu truy vấn hoàn thiện.',
      };
    }

    const sys = `Bạn là giảng viên chuyên ngành CƠ SỞ DỮ LIỆU & SQL.
Nhiệm vụ: Phân tích bài làm SQL của sinh viên dựa trên ĐỀ BÀI và KẾT QUẢ CHẤM TỪ ENGINE SQLITE WASM.
ĐỊNH DẠNG TRẢ VỀ JSON BẮT BUỘC (TUYỆT ĐỐI CHỈ TRẢ VỀ JSON THUẦN):
{
  "overview": "Tóm tắt ngắn gọn 1-2 câu về kết quả chấm bài (Đạt/Chưa đạt)",
  "strengths": ["Điểm mạnh 1", "Điểm mạnh 2"],
  "improvements": ["Điểm cần cải thiện 1", "Điểm cần cải thiện 2"]
}`;

    const prompt = `[ĐỀ BÀI SQL]: "${problemTitle}"
[YÊU CẦU CHI TIẾT]: "${problemDescription || problemTitle}"
[MÃ NGUỒN SINH VIÊN NỘP]:
\`\`\`sql
${cleanSql}
\`\`\`
[KẾT QUẢ CHẤM TỪ ENGINE SQLITE WASM]:
- Trạng thái chấm: ${judgeVerdict} (${isPassed ? 'ĐẠT 100/100' : 'KHÔNG ĐẠT 0/100'})
- Chi tiết log bộ chấm: ${detailedLogs || 'N/A'}

Hãy đưa ra 3 mục nhận xét (Overview, Strengths, Improvements) bằng tiếng Việt theo định dạng JSON chuẩn:`;

    try {
      const res = await this.callGeminiJson<{ overview: string; strengths: string[]; improvements: string[] }>(sys, prompt, 1200);
      if (res && res.overview) {
        const overview = res.overview;
        const strengths = Array.isArray(res.strengths) && res.strengths.length > 0 ? res.strengths : [isPassed ? 'Cú pháp câu lệnh SQL chính xác.' : 'Đã nắm được cấu trúc câu lệnh cơ bản.'];
        const improvements = Array.isArray(res.improvements) && res.improvements.length > 0 ? res.improvements : [isPassed ? 'Tiếp tục duy trì phong độ và tối ưu câu lệnh SQL.' : 'Kiểm tra kỹ các từ khóa SELECT, FROM, WHERE và tên bảng/cột.'];

        const combinedFeedback = `${overview}\n- Điểm mạnh: ${strengths.join('; ')}\n- Cần cải thiện: ${improvements.join('; ')}`;
        return {
          overview,
          strengths,
          improvements,
          feedback: combinedFeedback,
        };
      }
    } catch (err: any) {
      this.logger.warn(`Failed to generate Gemini SQL AI Feedback: ${err.message}`);
    }

    const fallbackOverview = isPassed
      ? '✓ Câu lệnh SQL thực thi thành công và đáp ứng đúng yêu cầu đề bài.'
      : '❌ Câu lệnh SQL chưa đáp ứng kết quả truy vấn hoặc bị lỗi cú pháp.';
    const fallbackStrengths = isPassed
      ? ['Cú pháp SQL chuẩn xác', 'Truy vấn trả về kết quả khớp đáp án mẫu']
      : ['Đã có nỗ lực làm bài'];
    const fallbackImprovements = isPassed
      ? ['Tiếp tục luyện tập các bài tập nâng cao']
      : ['Cần kiểm tra kỹ các mệnh đề WHERE/JOIN và bảng dữ liệu'];

    return {
      overview: fallbackOverview,
      strengths: fallbackStrengths,
      improvements: fallbackImprovements,
      feedback: `${fallbackOverview}\n- Điểm mạnh: ${fallbackStrengths.join('; ')}\n- Cần cải thiện: ${fallbackImprovements.join('; ')}`,
    };
  }

  async evaluateSqlCodeWithGemini(
    problemTitle: string,
    problemDescription: string,
    studentCode: string,
  ): Promise<{ isPassed: boolean; score: number; feedback: string }> {
    const rawSql = (studentCode || '').trim();
    if (!rawSql || rawSql.includes('...') || rawSql.includes('SELECT * FROM ...')) {
      return {
        isPassed: false,
        score: 0,
        feedback: 'Bài nộp chưa có câu lệnh truy vấn SQL hoàn thiện. Mã nguồn còn chứa ký tự giữ chỗ (...) hoặc bạn chưa viết câu lệnh SQL.',
      };
    }

    const cleanSql = rawSql
      .replace(/--.*/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .trim();

    const hasSqlKeywords = /\b(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|JOIN|WHERE|GROUP BY|ORDER BY|HAVING)\b/i.test(cleanSql);

    if (!cleanSql || !hasSqlKeywords) {
      return {
        isPassed: false,
        score: 0,
        feedback: 'Bài nộp chưa có câu lệnh truy vấn SQL hợp lệ. Bạn chưa viết câu lệnh SQL (SELECT/WHERE/JOIN...) hoặc chỉ mới để lại ghi chú comment.',
      };
    }

    const sys = `Bạn là chuyên gia chấm thi lập trình CƠ SỞ DỮ LIỆU & SQL.
Nhiệm vụ: Phân tích chi tiết câu lệnh SQL của sinh viên đối chiếu trực tiếp với yêu cầu đề bài "${problemTitle}".
ĐÁNH GIÁ CHÍNH XÁC VÀ NGHIÊM NGẶT 100%:
1. "isPassed": Trả về true (score = 100) khi và chỉ khi câu lệnh SQL chuẩn cú pháp, chọn đúng các cột/bảng và đúng mệnh đề điều kiện (WHERE/JOIN/GROUP BY/ORDER BY) theo yêu cầu đề bài. Trả về false (score = 0) nếu sai cú pháp SQL, chọn sai cột, thiếu mệnh đề điều kiện hoặc không đúng yêu cầu.
2. "feedback": Nhận xét chi tiết 2-3 câu nêu RÕ từ khóa SQL nào đã viết đúng và phần nào còn sai/thiếu theo đề bài.
Schema JSON: {"isPassed": false, "score": 0, "feedback": "..."}`;

    const prompt = `Đề bài thực hành SQL: "${problemTitle}"
Yêu cầu chi tiết: "${problemDescription || problemTitle}"

Mã nguồn SQL sinh viên nộp:
\`\`\`sql
${cleanSql}
\`\`\`

Hãy chấm bài chi tiết và trả về JSON thuần:`;

    const res = await this.callGeminiJson<{ isPassed: boolean; score: number; feedback: string }>(sys, prompt, 1200);
    if (res && typeof res.isPassed === 'boolean' && res.feedback) {
      return {
        isPassed: res.isPassed,
        score: typeof res.score === 'number' ? res.score : res.isPassed ? 100 : 0,
        feedback: res.feedback,
      };
    }

    return {
      isPassed: false,
      score: 0,
      feedback: 'Câu lệnh SQL chưa đúng cú pháp hoặc không đáp ứng điều kiện truy vấn đề bài.',
    };
  }
}
