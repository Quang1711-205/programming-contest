import { PedagogicalPreFilterService, PreFilterInput, PreFilterPolicyConfig } from './pedagogical-pre-filter.service';

describe('PedagogicalPreFilterService', () => {
  let service: PedagogicalPreFilterService;

  const defaultPolicy: PreFilterPolicyConfig = {
    enabled: true,
    allowA1: true,
    allowA2: true,
    allowA3: true,
    allowA4: true,
    maxActionsPerEvent: 3,
    triggerOn: 'ALL',
  };

  beforeEach(() => {
    service = new PedagogicalPreFilterService();
  });

  it('1. Bỏ qua kích hoạt khi policy.enabled = false', () => {
    const input: PreFilterInput = {
      skillTag: 'loop_nested',
      masteryPercent: 15,
      isCorrect: false,
      consecutiveFailures: 3,
      policy: { ...defaultPolicy, enabled: false },
    };

    const result = service.evaluate(input);
    expect(result.shouldTriggerAgent).toBe(false);
    expect(result.skipReason).toBe('POLICY_DISABLED');
    expect(result.suggestedActions).toHaveLength(0);
  });

  it('2. Bỏ qua kích hoạt khi Giảng viên tắt toàn bộ A1–A4', () => {
    const input: PreFilterInput = {
      skillTag: 'loop_nested',
      masteryPercent: 15,
      isCorrect: false,
      consecutiveFailures: 3,
      policy: {
        ...defaultPolicy,
        allowA1: false,
        allowA2: false,
        allowA3: false,
        allowA4: false,
        allowA5: false,
      },
    };

    const result = service.evaluate(input);
    expect(result.shouldTriggerAgent).toBe(false);
    expect(result.skipReason).toBe('ALL_ACTIONS_DISABLED');
  });

  it('3. Bỏ qua bài đúng (AC) nếu cấu hình triggerOn = FAILED_ONLY và không có can thiệp cũ đang ACTIVE', () => {
    const input: PreFilterInput = {
      skillTag: 'array_indexing',
      masteryPercent: 85,
      isCorrect: true,
      consecutiveFailures: 0,
      lastInterventionStatus: 'NONE',
      policy: { ...defaultPolicy, triggerOn: 'FAILED_ONLY' },
    };

    const result = service.evaluate(input);
    expect(result.shouldTriggerAgent).toBe(false);
    expect(result.skipReason).toBe('TRIGGER_FAILED_ONLY_ON_AC');
  });

  it('4. VẪN kích hoạt bài đúng (AC) với FAILED_ONLY nếu đang nợ can thiệp ACTIVE cần đánh giá lại', () => {
    const input: PreFilterInput = {
      skillTag: 'loop_nested',
      masteryPercent: 45,
      isCorrect: true,
      consecutiveFailures: 2,
      lastInterventionStatus: 'ACTIVE',
      policy: { ...defaultPolicy, triggerOn: 'FAILED_ONLY' },
    };

    const result = service.evaluate(input);
    expect(result.shouldTriggerAgent).toBe(true);
    expect(result.suggestedActions).toContain('A1');
    expect(result.suggestedActions).toContain('A4');
  });

  it('5. Trường hợp rủi ro cao (Mastery 15%, sai 3 lần) -> Đề xuất A1 + A2 + A3', () => {
    const input: PreFilterInput = {
      skillTag: 'recursion_tree',
      masteryPercent: 15,
      isCorrect: false,
      consecutiveFailures: 3,
      policy: defaultPolicy,
    };

    const result = service.evaluate(input);
    expect(result.shouldTriggerAgent).toBe(true);
    expect(result.suggestedActions).toEqual(['A1', 'A2', 'A3']);
  });

  it('6. Khi can thiệp trước đó INEFFECTIVE -> Bắt buộc xoay trục cấp lý thuyết A2', () => {
    const input: PreFilterInput = {
      skillTag: 'pointers_memory',
      masteryPercent: 40,
      isCorrect: false,
      consecutiveFailures: 2,
      lastInterventionStatus: 'INEFFECTIVE',
      policy: defaultPolicy,
    };

    const result = service.evaluate(input);
    expect(result.shouldTriggerAgent).toBe(true);
    expect(result.suggestedActions).toContain('A2');
    expect(result.suggestedActions).toContain('A1');
  });

  it('7. Trường hợp sai logic trung bình (Mastery 55%, sai 1 lần) -> Đề xuất gợi mở A1 + A3', () => {
    const input: PreFilterInput = {
      skillTag: 'string_parsing',
      masteryPercent: 55,
      isCorrect: false,
      consecutiveFailures: 1,
      policy: defaultPolicy,
    };

    const result = service.evaluate(input);
    expect(result.shouldTriggerAgent).toBe(true);
    expect(result.suggestedActions).toEqual(['A1', 'A3']);
  });

  it('8. Tuân thủ nghiêm ngặt cấm quyền Giảng viên (GV tắt A2 thì kết quả không bao giờ có A2)', () => {
    const input: PreFilterInput = {
      skillTag: 'recursion_tree',
      masteryPercent: 10,
      isCorrect: false,
      consecutiveFailures: 4,
      policy: {
        ...defaultPolicy,
        allowA2: false,
      },
    };

    const result = service.evaluate(input);
    expect(result.shouldTriggerAgent).toBe(true);
    expect(result.suggestedActions).not.toContain('A2');
    expect(result.suggestedActions).toContain('A1');
    expect(result.suggestedActions).toContain('A3');
  });

  it('9. Giới hạn số lượng hành động theo maxActionsPerEvent', () => {
    const input: PreFilterInput = {
      skillTag: 'recursion_tree',
      masteryPercent: 10,
      isCorrect: false,
      consecutiveFailures: 4,
      policy: {
        ...defaultPolicy,
        maxActionsPerEvent: 2,
      },
    };

    const result = service.evaluate(input);
    expect(result.shouldTriggerAgent).toBe(true);
    expect(result.suggestedActions.length).toBeLessThanOrEqual(2);
  });
});
