import { PlanValidatorService } from './plan-validator.service';

describe('PlanValidatorService', () => {
  let validator: PlanValidatorService;

  beforeEach(() => {
    validator = new PlanValidatorService();
  });

  const validPlan = {
    targetSkill: 'loop_program',
    diagnosis: 'Học viên bị lỗi lặp vô hạn do điều kiện dừng i < n không bao giờ đạt được.',
    severity: 'HIGH',
    selectedActions: ['A1', 'A2', 'A3', 'A4'],
    rationale: 'Học viên đã sai 3 lần liên tiếp, cần phản hồi và lý thuyết củng cố.',
    content: {
      A1: {
        message: 'Bạn đang gặp lỗi thời gian chạy (TLE). Hãy kiểm tra lại bước tăng biến đếm của vòng lặp nhé.',
      },
      A2: {
        concept: 'Điều kiện dừng vòng lặp while',
        explanation: 'Vòng lặp while tiếp tục thực thi chừng nào điều kiện còn đúng.',
        example: 'while (i < 10) { i++; }',
      },
      A3: {
        questions: ['Giá trị của i sau mỗi vòng lặp thay đổi như thế nào?'],
      },
      A4: {
        items: [
          {
            question: 'Biến i = 0, vòng lặp while (i < 5) { i += 2; } sẽ lặp bao nhiêu lần?',
            options: ['2 lần', '3 lần', '5 lần', 'Vô hạn'],
            answerIndex: 1,
            explanation: 'Tại i=0 (lần 1), i=2 (lần 2), i=4 (lần 3), sau đó i=6 thoát vòng lặp.',
          },
        ],
      },
    },
    nextCheckCriteria: 'Học viên vượt qua testcase TLE ở lần nộp tới.',
  };

  it('1. Kế hoạch hợp lệ A1–A4 phải PASS toàn bộ', () => {
    const result = validator.validate(validPlan, {
      allowedActions: ['A1', 'A2', 'A3', 'A4'],
      maxActions: 4,
      revealSolution: false,
    });

    expect(result.isValid).toBe(true);
    expect(result.violations).toHaveLength(0);
    expect(result.sanitizedActions).toHaveLength(4);
  });

  it('2. Từ chối hành động nằm ngoài danh mục Giảng viên cho phép', () => {
    const result = validator.validate(validPlan, {
      allowedActions: ['A1', 'A3'],
      maxActions: 4,
    });

    expect(result.violations.some((v) => v.includes("Hành động 'A2'"))).toBe(true);
    expect(result.violations.some((v) => v.includes("Hành động 'A4'"))).toBe(true);
  });

  it('3. BẢO MẬT QUIZ A4: Tách riêng đáp án và giải thích lưu ở backend, không trả về client', () => {
    const result = validator.validate(validPlan, {
      allowedActions: ['A1', 'A2', 'A3', 'A4'],
      maxActions: 4,
      revealSolution: false,
    });

    const a4Action = result.sanitizedActions.find((a) => a.actionCode === 'A4');
    expect(a4Action).toBeDefined();

    const clientItem = a4Action?.clientContent.items[0];
    expect(clientItem.question).toBeDefined();
    expect(clientItem.options).toHaveLength(4);
    expect(clientItem.answerIndex).toBeUndefined();
    expect(clientItem.explanation).toBeUndefined();

    const serverKey = a4Action?.serverAnswerKey?.items[0];
    expect(serverKey.answerIndex).toBe(1);
    expect(serverKey.explanation).toContain('Tại i=0');
  });

  it('4. Bắt lỗi khi answerIndex của Quiz nằm ngoài số lượng lựa chọn', () => {
    const badPlan = {
      ...validPlan,
      selectedActions: ['A4'],
      content: {
        A4: {
          items: [
            {
              question: 'Câu hỏi test?',
              options: ['A', 'B'],
              answerIndex: 5,
              explanation: 'Giải thích',
            },
          ],
        },
      },
    };

    const result = validator.validate(badPlan, {
      allowedActions: ['A4'],
      maxActions: 2,
    });

    expect(result.isValid).toBe(false);
    expect(result.violations.some((v) => v.includes('nằm ngoài số lượng lựa chọn'))).toBe(true);
  });

  it('5. CHỐNG LỘ LỜI GIẢI: Tự động thu gọn khối code dài > 5 dòng khi revealSolution = false', () => {
    const leakingPlan = {
      ...validPlan,
      selectedActions: ['A1'],
      content: {
        A1: {
          message:
            'Đây là cách làm:\n```cpp\n#include <iostream>\nusing namespace std;\nint main() {\n  int n;\n  cin >> n;\n  cout << n * 2;\n  return 0;\n}\n```',
        },
      },
    };

    const result = validator.validate(leakingPlan, {
      allowedActions: ['A1'],
      maxActions: 2,
      revealSolution: false,
    });

    expect(result.isValid).toBe(true);
    const sanitizedMsg = result.sanitizedActions[0].clientContent.message;
    expect(sanitizedMsg).toContain('Đoạn mã giải đầy đủ đã được thu gọn');
  });

  it('6. Chặn các cụm từ chỉ dẫn copy code trực tiếp', () => {
    const leakPhrasePlan = {
      ...validPlan,
      selectedActions: ['A1'],
      content: {
        A1: {
          message: 'Lỗi này sửa rất dễ, đây là code hoàn chỉnh cho bạn nộp lại.',
        },
      },
    };

    const result = validator.validate(leakPhrasePlan, {
      allowedActions: ['A1'],
      maxActions: 1,
      revealSolution: false,
    });

    const msg = result.sanitizedActions[0].clientContent.message;
    expect(msg).not.toContain('đây là code hoàn chỉnh');
    expect(msg).toContain('[Đã ẩn chỉ dẫn trực tiếp theo chính sách sư phạm]');
  });
});
