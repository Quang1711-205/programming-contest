import {
  evaluateInterventionOutcome,
  summarizeMicroUnderstanding,
  inferLegacyStrategyLevel,
} from './outcome-rules';
import {
  buildErrorSignature,
  normalizeVerdict,
  verdictSeverity,
  simpleLineDiff,
  numberCodeLines,
} from './error-signature.util';
import { ObservedAttempt } from './agentic.types';

describe('AGENTIC v3 — Error Signature & Normalization', () => {
  it('should normalize verdicts consistently', () => {
    expect(normalizeVerdict('AC')).toBe('ACCEPTED');
    expect(normalizeVerdict('wa')).toBe('WRONG_ANSWER');
    expect(normalizeVerdict('COMPILATION_ERROR')).toBe('COMPILATION_ERROR');
    expect(normalizeVerdict('compile_error')).toBe('COMPILATION_ERROR');
    expect(normalizeVerdict('TLE')).toBe('TIME_LIMIT_EXCEEDED');
  });

  it('should correctly rank verdict severity', () => {
    expect(verdictSeverity('ACCEPTED')).toBe(0);
    expect(verdictSeverity('WRONG_ANSWER')).toBe(1);
    expect(verdictSeverity('TIME_LIMIT_EXCEEDED')).toBe(2);
    expect(verdictSeverity('RUNTIME_ERROR')).toBe(3);
    expect(verdictSeverity('COMPILATION_ERROR')).toBe(4);
    expect(verdictSeverity('COMPILATION_ERROR')).toBeGreaterThan(verdictSeverity('WRONG_ANSWER'));
  });

  it('should build signature for compilation error (CE missing main)', () => {
    const logs = `main.cpp: In function 'int main()':\nundefined reference to \`main'\ncollect2: error: ld returned 1 exit status`;
    const sig = buildErrorSignature('COMPILATION_ERROR', logs, 'int helper() { return 1; }');
    expect(sig).toBe('cpp.compile.undefined_reference_to_main');
  });

  it('should build signature for WA with failed test indices', () => {
    const logs = `Test case #1: Kết quả đúng (AC)\nTest case #2: Kết quả sai (WA)\nTest case #3: Kết quả sai (WA)`;
    const sig = buildErrorSignature('WRONG_ANSWER', logs, 'int main() { return 0; }');
    expect(sig).toBe('cpp.logic.wrong_answer_edge_or_formula');
  });

  it('should return null signature for AC', () => {
    expect(buildErrorSignature('ACCEPTED', 'All passed')).toBeNull();
  });

  it('should number code lines correctly', () => {
    const code = 'int a = 1;\nint b = 2;';
    const numbered = numberCodeLines(code);
    expect(numbered).toContain('  1 | int a = 1;');
    expect(numbered).toContain('  2 | int b = 2;');
  });

  it('should compute simple line diff', () => {
    const before = 'int a = 1;\nint b = 2;';
    const after = 'int a = 1;\nint b = 3;\nint c = 4;';
    const diff = simpleLineDiff(before, after);
    expect(diff).toContain('+ (dòng 2) int b = 3;');
    expect(diff).toContain('+ (dòng 3) int c = 4;');
  });
});

describe('AGENTIC v3 — Outcome Evaluation Rules (Step 06)', () => {
  const basePrevious: ObservedAttempt = {
    submissionId: 'sub-prev',
    problemId: 'prob-1',
    verdict: 'COMPILATION_ERROR',
    isAc: false,
    passedCases: 0,
    totalCases: 10,
    errorSignature: "COMPILATION_ERROR|undefined reference to 'main'",
    mastery: 30,
    risk: 70,
  };

  it('1. RESOLVED: current submission is AC -> level becomes 0', () => {
    const current: ObservedAttempt = {
      submissionId: 'sub-curr',
      problemId: 'prob-1',
      verdict: 'ACCEPTED',
      isAc: true,
      passedCases: 10,
      totalCases: 10,
      errorSignature: null,
      mastery: 75,
      risk: 25,
    };

    const res = evaluateInterventionOutcome({
      previous: basePrevious,
      current,
      previousStrategyLevel: 3,
      micro: 'UNDERSTOOD',
    });

    expect(res.outcome).toBe('RESOLVED');
    expect(res.recommendedLevel).toBe(0);
    expect(res.escalateToTeacher).toBe(false);
    expect(res.reasons.some((r) => r.includes('đạt AC'))).toBe(true);
  });

  it('2. NO_CHANGE: same error signature and same passed count -> ladder escalates +1', () => {
    const current: ObservedAttempt = {
      ...basePrevious,
      submissionId: 'sub-curr',
    };

    const res = evaluateInterventionOutcome({
      previous: basePrevious,
      current,
      previousStrategyLevel: 2,
      micro: 'NOT_UNDERSTOOD',
    });

    expect(res.outcome).toBe('NO_CHANGE');
    expect(res.sameError).toBe(true);
    expect(res.recommendedLevel).toBe(3);
    expect(res.escalateToTeacher).toBe(false);
  });

  it('3. ESCALATION TO TEACHER: NO_CHANGE at max strategy level (L4)', () => {
    const current: ObservedAttempt = {
      ...basePrevious,
      submissionId: 'sub-curr',
    };

    const res = evaluateInterventionOutcome({
      previous: basePrevious,
      current,
      previousStrategyLevel: 4,
      micro: 'NOT_UNDERSTOOD',
    });

    expect(res.outcome).toBe('NO_CHANGE');
    expect(res.recommendedLevel).toBe(4);
    expect(res.escalateToTeacher).toBe(true);
    expect(res.reasons.some((r) => r.includes('giáo viên hỗ trợ trực tiếp'))).toBe(true);
  });

  it('4. IMPROVING: fixed CE to WA with 4/10 tests passed -> keep strategy level', () => {
    const current: ObservedAttempt = {
      submissionId: 'sub-curr',
      problemId: 'prob-1',
      verdict: 'WRONG_ANSWER',
      isAc: false,
      passedCases: 4,
      totalCases: 10,
      errorSignature: 'WRONG_ANSWER|tests:5,6,7,8,9,10',
      mastery: 45,
      risk: 55,
    };

    const res = evaluateInterventionOutcome({
      previous: basePrevious,
      current,
      previousStrategyLevel: 3,
      micro: 'UNDERSTOOD',
    });

    expect(res.outcome).toBe('IMPROVING');
    expect(res.recommendedLevel).toBe(3);
  });

  it('5. REGRESSED: tests passed decreased on the same problem -> ladder escalates +1', () => {
    const prevWA: ObservedAttempt = {
      submissionId: 'sub-wa-prev',
      problemId: 'prob-1',
      verdict: 'WRONG_ANSWER',
      isAc: false,
      passedCases: 6,
      totalCases: 10,
      errorSignature: 'WRONG_ANSWER|tests:7,8,9,10',
      mastery: 60,
      risk: 40,
    };

    const currWA: ObservedAttempt = {
      submissionId: 'sub-wa-curr',
      problemId: 'prob-1',
      verdict: 'WRONG_ANSWER',
      isAc: false,
      passedCases: 3,
      totalCases: 10,
      errorSignature: 'WRONG_ANSWER|tests:4,5,6,7,8,9,10',
      mastery: 50,
      risk: 50,
    };

    const res = evaluateInterventionOutcome({
      previous: prevWA,
      current: currWA,
      previousStrategyLevel: 2,
      micro: 'UNKNOWN',
    });

    expect(res.outcome).toBe('REGRESSED');
    expect(res.recommendedLevel).toBe(3);
  });

  it('6. Summarizes micro understanding correctly', () => {
    expect(
      summarizeMicroUnderstanding({
        quizScores: [100],
        socraticVerdicts: ['CORRECT'],
      }),
    ).toBe('UNDERSTOOD');

    expect(
      summarizeMicroUnderstanding({
        quizScores: [25],
        socraticVerdicts: ['INCORRECT'],
      }),
    ).toBe('NOT_UNDERSTOOD');

    expect(
      summarizeMicroUnderstanding({
        quizScores: [50],
        socraticVerdicts: ['PARTIALLY_CORRECT'],
      }),
    ).toBe('PARTIAL');

    expect(
      summarizeMicroUnderstanding({
        quizScores: [],
        socraticVerdicts: [],
      }),
    ).toBe('UNKNOWN');
  });

  it('7. Infers legacy strategy level from action codes', () => {
    expect(inferLegacyStrategyLevel(['A1'])).toBe(1);
    expect(inferLegacyStrategyLevel(['A1', 'A3'])).toBe(2);
    expect(inferLegacyStrategyLevel(['A1', 'A2', 'A3'])).toBe(3);
    expect(inferLegacyStrategyLevel(['A1', 'A5'])).toBe(4);
    expect(inferLegacyStrategyLevel([])).toBe(0);
  });
});
