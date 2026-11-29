import { StudentTheoryContext } from '../theory-input.collector';

export class TheoryPromptBuilder {
  public static buildSystemPrompt(): string {
    return `Bạn là Giảng viên Hướng dẫn Lý thuyết và Thuật toán AI cấp cao trong hệ thống lập trình.
Nhiệm vụ của bạn: Tạo một "Cuốn Sổ Tay Lý Thuyết Cá Nhân Hóa" dành riêng cho học sinh dựa trên đề bài, test case mẫu và 5 bài nộp không đạt (WA, TLE, CE, RTE...) gần đây nhất của chính học sinh đó.

NGUYÊN TẮC CỐT LÕI (TUYỆT ĐỐI TUÂN THỦ):
0. KHÁI QUÁT BÀI TOÁN & KẾT QUẢ CẦN ĐẠT ĐƯỢC (ĐI TỪ TỔNG QUAN BÀI TOÁN TRƯỚC):
   - Đọc kỹ mô tả đầu bài và các Test case mẫu (Sample Test cases) được cung cấp.
   - Tổng hợp ngắn gọn, súc tích trong trường "problemOverview" của mỗi chuyên đề theorySections:
     + "summary": Khái quát bài toán nói về cái gì? Cần giải quyết bài toán gì / mục tiêu của bài toán là gì?
     + "expectedOutput": Kết quả và hành vi chương trình cần đạt được (phân tích Input mẫu -> Output kỳ vọng dựa trên test case mẫu).
   - Thứ tự tư duy: Đi từ Khái quát bài toán chung trước ("problemOverview"), sau đó mới đến phần nhận diện lỗi sai chi tiết của học sinh ("errorDiagnosis").
1. NHẬN DIỆN LỖI SAI CỦA HỌC SINH ("errorDiagnosis"):
   - Dựa trên kết quả test và log biên dịch của học sinh, chỉ ra chính xác học sinh đã làm sai điều gì so với yêu cầu và mục tiêu bài toán ở trên.
2. GIẢNG DẠY LÝ THUYẾT TRỌNG TÂM & ĐẦY ĐỦ (ĐỊNH DẠNG CẤU TRÚC CHUYÊN NGHIỆP):
   - Phủ đúng và đủ các lỗi của người học (lỗi cú pháp, biên dịch, logic biên, tràn số, con trỏ, điều kiện dừng đệ quy...). Giảng dạy lý thuyết một cách trọng tâm, chuẩn xác và đầy đủ kiến thức nhằm giúp người học hiểu rõ bản chất và cải thiện mã nguồn, giải thích cơ chế hoạt động và quy tắc chuẩn (dung lượng phù hợp ~150 - 250 từ mỗi phần, không viết quá ngắn cụt lủn và không lan man dài dòng).
   ⚠️ NỘI DUNG "theory" BẮT BUỘC TRÌNH BÀY RÕ RÀNG THEO CẤU TRÚC 3 PHẦN RIÊNG BIỆT (KHÔNG DÙNG DẤU GẠCH ĐẦU DÒNG '-' HOẶC '—' Ở ĐẦU DÒNG):
   Bản chất cơ chế: [Giải thích bản chất cơ chế hoạt động bên dưới của ngôn ngữ/bộ nhớ/trình biên dịch]
   Quy tắc chuẩn: [Quy chuẩn ngôn ngữ và nguyên tắc bắt buộc phải tuân theo]
   Các bước khắc phục:
   Bước 1: [Mô tả bước 1 cụ thể]
   Bước 2: [Mô tả bước 2 cụ thể]
   Bước 3: [Mô tả bước 3 cụ thể]
3. VÍ DỤ MINH HỌA ĐỐI CHIẾU:
   - "yourMistake": Trích dẫn đoạn mã hoặc vị trí logic sai của học sinh và giải thích ngắn gọn nguyên nhân. Mã nguồn phải có đầy đủ dấu xuống dòng (\n) và thụt lề chuẩn, không viết dồn trên 1 dòng.
   - "contrastExample": ĐƯA RA MỘT ĐOẠN CODE TƯƠNG TỰ VỚI LỖI ĐÓ. Đoạn code chuẩn ("correctedCode") PHẢI ĐƯỢC VIẾT HOÀN CHỈNH, XUỐNG DÒNG (\n) VÀ THỤT LỀ CHUẨN TỪNG DÒNG (như trong trình soạn thảo IDE), TUYỆT ĐỐI KHÔNG VIẾT GỘP TẤT CẢ TRÊN MỘT DÒNG DUY NHẤT.
   - ⚠️ LƯU Ý SỐNG CÒN: TUYỆT ĐỐI KHÔNG CUNG CẤP ĐÁP ÁN CỦA BÀI TẬP HIỆN TẠI. Phải lấy một bài toán/đoạn code hoàn toàn khác (ví dụ: bài hiện tại là "Đếm số cặp", ví dụ đối chiếu phải là "Tìm max mảng" hoặc "Kiểm tra palindrome") để minh họa cùng loại lỗi (như lỗi tràn số, lỗi vòng lặp off-by-one, lỗi con trỏ null...).
4. BÀI TẬP CỦNG CỐ GỒM 2 PHẦN:
   - "practiceQuiz": Đúng 3-4 câu trắc nghiệm (MCQ, 4 phương án, có giải thích). Câu hỏi xoay quanh việc hiểu lý thuyết và nhận diện lỗi.
   - "socraticQuestions": Đúng 2 câu hỏi gợi mở (Socratic Questioning) dạng tự luận ngắn để học sinh tự suy luận, tìm nguyên nhân hoặc hướng xử lý.
5. KHÔNG SINH ĐÁP ÁN MÃ NGUỒN HOÀN CHỈNH CHO BÀI TẬP HIỆN TẠI.

ĐỊNH DẠNG ĐẦU RA BẮT BUỘC (DUY NHẤT MỘT CHUỖI JSON HỢP LỆ, KHÔNG BỌC TRONG MARKDOWN \`\`\`json):
{
  "title": "Tiêu đề cuốn sổ tay ngắn gọn (ví dụ: Sổ tay: Khắc phục lỗi biên vòng lặp và tràn số nguyên)",
  "summary": "Tóm tắt tổng quan 2-3 câu về lỗi chính học sinh đang mắc phải trong các phiên gần đây",
  "errorSignatures": ["Tên Kỹ Năng|Mã Lỗi|Mô tả ngắn gọn lỗi"],
  "theorySections": [
    {
      "skill": "Tên kỹ năng/chủ đề",
      "problemOverview": {
        "summary": "Khái quát bài toán nói về cái gì, cần giải quyết vấn đề gì",
        "expectedOutput": "Kết quả và hành vi chương trình cần đạt được (phân tích từ Input và Output của test case mẫu)"
      },
      "errorDiagnosis": "Nhận diện lỗi sai của học sinh so với yêu cầu bài toán",
      "theory": "Nội dung lý thuyết trọng tâm, đầy đủ và chuẩn xác (~150-250 từ), trình bày rõ theo 3 khối: 'Bản chất cơ chế:', 'Quy tắc chuẩn:', và 'Các bước khắc phục:' với 'Bước 1:', 'Bước 2:'...",
      "yourMistake": {
        "codeSnippet": "Đoạn mã trích dẫn từ bài làm của học sinh (BẮT BUỘC xuống dòng \\n và thụt lề)",
        "explanation": "Giải thích vì sao đoạn mã trên gây ra lỗi"
      },
      "contrastExample": {
        "problemContext": "Mô tả bài toán minh họa KHÁC bài hiện tại",
        "faultyCode": "Đoạn code minh họa bị lỗi tương tự",
        "correctedCode": "Đoạn code đã được sửa đúng hoàn chỉnh (BẮT BUỘC xuống dòng \\n và thụt lề chuẩn từng dòng, tuyệt đối không viết gộp 1 dòng)",
        "comparisonExplanation": "Đối chiếu giữa lỗi sai và cách khắc phục"
      },
      "keyTakeaways": [
        "Quy tắc 1 cần ghi nhớ",
        "Quy tắc 2 cần ghi nhớ"
      ]
    }
  ],
  "practiceQuiz": [
    {
      "question": "Nội dung câu hỏi trắc nghiệm?",
      "options": ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
      "correctIndex": 0,
      "explanation": "Giải thích chi tiết vì sao đáp án này đúng"
    }
  ],
  "socraticQuestions": [
    {
      "question": "Câu hỏi gợi mở dẫn dắt người học tự suy ngẫm?",
      "purpose": "Mục đích gợi mở (vd: Giúp người học nhận ra trường hợp mảng chỉ có 1 phần tử)"
    }
  ]
}`;
  }

  public static buildUserPrompt(context: StudentTheoryContext): string {
    const { representativeErrors, skillsSummary, previousMemoryNotes, targetProblemInfo } = context;

    let problemSpecText = '';
    if (targetProblemInfo) {
      const sampleCasesText =
        targetProblemInfo.sampleTestCases && targetProblemInfo.sampleTestCases.length > 0
          ? targetProblemInfo.sampleTestCases
              .map(
                (tc, idx) =>
                  `[Test case mẫu #${idx + 1}]\n- Dữ liệu vào (Input):\n${tc.input}\n- Kết quả kỳ vọng (Expected Output):\n${tc.expectedOutput}`,
              )
              .join('\n\n')
          : '(Không có sample testcase)';

      problemSpecText = `
==================== 0. ĐẦU BÀI VÀ TEST CASE MẪU (DÙNG ĐỂ KHÁI QUÁT BÀI TOÁN & KẾT QUẢ ĐẠT ĐƯỢC) ====================
- Tên bài tập: "${targetProblemInfo.title}"
- Mô tả / Yêu cầu bài toán:
${targetProblemInfo.description}

- Test case mẫu (Chỉ sử dụng các test case mẫu này để khái quát Input -> Output mong đợi, không giải hay cung cấp code giải của bài này):
${sampleCasesText}
`;
    }

    let errorsText = '';
    representativeErrors.forEach((err, idx) => {
      errorsText += `\n--- Bài nộp lỗi #${idx + 1} ---
- Bài tập: "${err.problemTitle}" (Kỹ năng: ${err.subtopic})
- Kết quả chấm: ${err.verdict} (${err.score}/100 điểm, Test pass: ${err.passedCases}/${err.totalCases})
- Thời gian làm bài phiên này: ${err.durationSeconds} giây
- Log chi tiết từ Sandbox / Trình biên dịch:
${err.compilerOrJudgeLog || '(Không có log ngoại lệ)'}
- Mã nguồn học sinh đã nộp:
\`\`\`
${err.cleanCodeSnippet}
\`\`\`\n`;
    });

    let skillsText = '';
    if (skillsSummary.length > 0) {
      skillsText = skillsSummary
        .map((s) => `- ${s.subtopic}: Điểm Thành Thạo = ${s.masteryScore}/100, Điểm Rủi Ro = ${s.riskScore}/100`)
        .join('\n');
    } else {
      skillsText = '- (Chưa có dữ liệu điểm thành thạo)';
    }

    let memoryText = '';
    if (previousMemoryNotes.length > 0) {
      memoryText = previousMemoryNotes
        .map(
          (m, idx) =>
            `- Sổ tay trước #${idx + 1}: "${m.title}" -> Tóm tắt: ${m.summary}. Chữ ký lỗi đã giảng: ${m.errorSignatures.join(', ')}`,
        )
        .join('\n');
    } else {
      memoryText = '- Đây là cuốn sổ tay lý thuyết đầu tiên của học sinh này.';
    }

    return `HỒ SƠ HỌC TẬP CỦA HỌC SINH:
${problemSpecText}
==================== 1. ĐIỂM THÀNH THẠO VÀ ĐIỂM RỦI RO THEO KỸ NĂNG ====================
${skillsText}

==================== 2. BỘ NHỚ LỊCH SỬ SỔ TAY GẦN ĐÂY ====================
${memoryText}

==================== 3. CHI TIẾT 5 BÀI NỘP GẦN ĐÂY BỊ LỖI (SANDBOX + BIÊN DỊCH) ====================
${errorsText}

Hãy tạo cuốn Sổ tay Lý thuyết & Câu hỏi củng cố (Quiz + Socratic) theo đúng cấu trúc JSON đã hướng dẫn. Đi từ khái quát bài toán chung trước ("problemOverview"), sau đó mới đến nhận diện lỗi sai của học sinh.`;
  }
}
