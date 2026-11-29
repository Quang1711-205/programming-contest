import { StrategyLadderService } from './strategy-ladder.service';
import { SufficiencyGateService } from './sufficiency-gate.service';
import { AgentSessionStoreService } from './agent-session-store.service';
import { LearningSnapshot } from './agentic.types';

describe('AGENTIC v3 — Strategy Ladder (Bước 04)', () => {
  const ladder = new StrategyLadderService();

  const basePolicy = {
    allowA1: true,
    allowA2: true,
    allowA3: true,
    allowA4: true,
    allowA5: true,
    maxActionsPerEvent: 4,
  };

  it('1. AC submission always returns Level 0 with empty action set', () => {
    const rec = ladder.recommend({
      isAc: true,
      consecutiveFailuresOnProblem: 0,
      policy: basePolicy,
    });

    expect(rec.level).toBe(0);
    expect(rec.minLevel).toBe(0);
    expect(rec.maxLevel).toBe(0);
    expect(rec.candidateActions).toEqual([]);
    expect(rec.suggestedActions).toEqual([]);
  });

  it('2. LOGIC_ERROR starts at Level 2 with A1 and A3', () => {
    const rec = ladder.recommend({
      isAc: false,
      causeCategory: 'LOGIC_ERROR',
      consecutiveFailuresOnProblem: 0,
      policy: basePolicy,
    });

    expect(rec.level).toBe(2);
    expect(rec.suggestedActions).toEqual(['A1', 'A3']);
  });

  it('3. MISSING_KNOWLEDGE starts at Level 3 with A2 and A4', () => {
    const rec = ladder.recommend({
      isAc: false,
      causeCategory: 'MISSING_KNOWLEDGE',
      consecutiveFailuresOnProblem: 0,
      policy: basePolicy,
    });

    expect(rec.level).toBe(3);
    expect(rec.suggestedActions).toEqual(['A2', 'A4']);
  });

  it('4. Consecutive failures >= 4 escalates to Level 4 with A5 worked example', () => {
    const rec = ladder.recommend({
      isAc: false,
      causeCategory: 'LOGIC_ERROR',
      consecutiveFailuresOnProblem: 4,
      policy: basePolicy,
    });

    expect(rec.level).toBe(4);
    expect(rec.suggestedActions).toContain('A5');
    expect(rec.suggestedActions).toContain('A2');
  });

  it('5. Impulsive submitter profile enforces A4 Reflection', () => {
    const rec = ladder.recommend({
      isAc: false,
      causeCategory: 'LOGIC_ERROR',
      consecutiveFailuresOnProblem: 0,
      learnerModel: {
        available: true,
        learningStyle: {
          styleName: 'Vội vã nộp bài (Impulsive Submitter)',
          submissionHabit: 'Nộp rất nhanh',
        },
      },
      policy: basePolicy,
    });

    expect(rec.candidateActions).toContain('A4');
    expect(rec.suggestedActions).toContain('A4');
  });

  it('6. Teacher policy filters out disabled actions (e.g. allowA5 = false)', () => {
    const policyNoA5 = { ...basePolicy, allowA5: false };
    const rec = ladder.recommend({
      isAc: false,
      causeCategory: 'MISSING_KNOWLEDGE',
      consecutiveFailuresOnProblem: 4,
      policy: policyNoA5,
    });

    expect(rec.level).toBe(4);
    expect(rec.suggestedActions).not.toContain('A5');
    expect(rec.allowedActions).not.toContain('A5');
  });
});

describe('AGENTIC v3 — Sufficiency Gate & Stop Rules', () => {
  const gate = new SufficiencyGateService();
  const store = new AgentSessionStoreService();

  const mockSnapshot = (isAc: boolean, openIssuesCount = 0): LearningSnapshot => ({
    submission: {
      submissionId: 'sub-1',
      problemId: 'prob-1',
      problemTitle: 'Tính tổng',
      skillTag: 'Cú pháp cơ bản',
      language: 'cpp',
      verdict: isAc ? 'ACCEPTED' : 'WRONG_ANSWER',
      isAc,
      score: isAc ? 100 : 40,
      passedCases: isAc ? 10 : 4,
      totalCases: 10,
      errorSignature: isAc ? null : 'WRONG_ANSWER|tests:5,6',
      firstFailureDetail: null,
      compilerOrRuntimeLog: '',
      numberedCode: '1 | int main() {}',
      diffFromPrevious: null,
    },
    skillState: { mastery: 50, risk: 50, masteryBefore: 50, masteryDelta: 0 },
    behavior: {
      durationSeconds: 30,
      attemptNoOnProblem: 1,
      secondsSincePreviousAttempt: null,
      consecutiveFailuresOnProblem: isAc ? 0 : 1,
      recentVerdictsOnSkill: [],
    },
    learnerModel: { available: false },
    openIssues: Array.from({ length: openIssuesCount }, (_, i) => ({
      issueKey: `issue-${i}`,
      errorSignature: null,
      errorType: 'LOGIC',
      concept: null,
      status: 'OPEN',
      strategyLevel: 2,
      occurrences: 1,
      lastSeenAt: '',
    })),
    matchedIssue: null,
    previousOutcome: null,
  });

  it('1. Stops immediately on AC submission when no open issues', () => {
    const session = store.createSession({
      sessionId: 'sess-ac',
      groupId: 'grp-1',
      studentId: 'std-1',
      problemId: 'prob-1',
      submissionId: 'sub-1',
      skillTag: 'Cú pháp cơ bản',
      snapshot: mockSnapshot(true, 0),
    });

    const res = gate.evaluate(session, 1);
    expect(res.mustFinalizeNow).toBe(true);
    expect(res.stopReason).toBe('S5_AC_SUBMISSION');
  });

  it('2. Stops when budget exceeded (turn >= maxTurns)', () => {
    const session = store.createSession({
      sessionId: 'sess-budget',
      groupId: 'grp-1',
      studentId: 'std-1',
      problemId: 'prob-1',
      submissionId: 'sub-1',
      skillTag: 'Cú pháp cơ bản',
      snapshot: mockSnapshot(false, 1),
      maxTurns: 3,
    });

    const res = gate.evaluate(session, 3);
    expect(res.mustFinalizeNow).toBe(true);
    expect(res.stopReason).toBe('S2_BUDGET_EXCEEDED');
  });

  it('3. Stops when sufficient evidence (E1, E5, E6 filled) at turn >= 2', () => {
    const session = store.createSession({
      sessionId: 'sess-suff',
      groupId: 'grp-1',
      studentId: 'std-1',
      problemId: 'prob-1',
      submissionId: 'sub-1',
      skillTag: 'Cú pháp cơ bản',
      snapshot: mockSnapshot(false, 1),
    });

    session.evidence.E5_primaryIssueLocated = true;
    session.evidence.E6_causeCategorized = true;

    const res = gate.evaluate(session, 2);
    expect(res.mustFinalizeNow).toBe(true);
    expect(res.stopReason).toBe('S1_SUFFICIENT');
  });
});
