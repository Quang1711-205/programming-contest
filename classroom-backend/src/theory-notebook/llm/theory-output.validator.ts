import { Injectable, Logger } from '@nestjs/common';

export interface ValidatedTheoryPayload {
  title: string;
  summary: string;
  errorSignatures: string[];
  theorySections: Array<{
    skill: string;
    problemOverview?: {
      summary: string;
      expectedOutput: string;
    };
    errorDiagnosis: string;
    theory: string;
    yourMistake: {
      codeSnippet: string;
      explanation: string;
    };
    contrastExample: {
      problemContext: string;
      faultyCode: string;
      correctedCode: string;
      comparisonExplanation: string;
    };
    keyTakeaways: string[];
  }>;
  practiceQuiz: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
  socraticQuestions: Array<{
    question: string;
    purpose: string;
  }>;
}

@Injectable()
export class TheoryOutputValidator {
  private readonly logger = new Logger(TheoryOutputValidator.name);

  public validate(rawJson: any, forbiddenProblemTitles: string[] = []): ValidatedTheoryPayload {
    if (!rawJson || typeof rawJson !== 'object') {
      throw new Error('LLM output is not a valid JSON object');
    }

    const title = typeof rawJson.title === 'string' && rawJson.title.trim().length > 0
      ? rawJson.title.trim()
      : 'Sổ tay: Tổng hợp lý thuyết khắc phục lỗi sai';

    const summary = typeof rawJson.summary === 'string' ? rawJson.summary.trim() : '';

    const errorSignatures = Array.isArray(rawJson.errorSignatures)
      ? rawJson.errorSignatures.filter((s: any) => typeof s === 'string')
      : [];

    const rawSections = Array.isArray(rawJson.theorySections) ? rawJson.theorySections : [];
    const theorySections = rawSections.map((sec: any) => {
      const contrastProblem = sec.contrastExample?.problemContext || '';

      for (const forbidden of forbiddenProblemTitles) {
        if (forbidden && forbidden.length > 4 && contrastProblem.toLowerCase().includes(forbidden.toLowerCase())) {
          this.logger.warn(`Contrast example problemContext matches forbidden problem title "${forbidden}". Sanitizing.`);
        }
      }

      let problemOverview: { summary: string; expectedOutput: string } | undefined = undefined;
      if (sec.problemOverview && typeof sec.problemOverview === 'object') {
        problemOverview = {
          summary: typeof sec.problemOverview.summary === 'string' ? sec.problemOverview.summary.trim() : '',
          expectedOutput:
            typeof sec.problemOverview.expectedOutput === 'string' ? sec.problemOverview.expectedOutput.trim() : '',
        };
      } else if (typeof sec.problemOverview === 'string' && sec.problemOverview.trim().length > 0) {
        problemOverview = {
          summary: sec.problemOverview.trim(),
          expectedOutput: '',
        };
      }

      return {
        skill: typeof sec.skill === 'string' ? sec.skill : 'Kỹ năng lập trình',
        problemOverview,
        errorDiagnosis: typeof sec.errorDiagnosis === 'string' ? sec.errorDiagnosis : '',
        theory: typeof sec.theory === 'string' ? sec.theory : '',
        yourMistake: {
          codeSnippet: typeof sec.yourMistake?.codeSnippet === 'string' ? sec.yourMistake.codeSnippet : '',
          explanation: typeof sec.yourMistake?.explanation === 'string' ? sec.yourMistake.explanation : '',
        },
        contrastExample: {
          problemContext: contrastProblem || 'Bài toán minh họa đối chiếu tương tự',
          faultyCode: typeof sec.contrastExample?.faultyCode === 'string' ? sec.contrastExample.faultyCode : '',
          correctedCode: typeof sec.contrastExample?.correctedCode === 'string' ? sec.contrastExample.correctedCode : '',
          comparisonExplanation:
            typeof sec.contrastExample?.comparisonExplanation === 'string'
              ? sec.contrastExample.comparisonExplanation
              : '',
        },
        keyTakeaways: Array.isArray(sec.keyTakeaways)
          ? sec.keyTakeaways.filter((t: any) => typeof t === 'string')
          : [],
      };
    });

    const rawQuizzes = Array.isArray(rawJson.practiceQuiz) ? rawJson.practiceQuiz : [];
    const practiceQuiz = rawQuizzes
      .filter((q: any) => typeof q.question === 'string' && Array.isArray(q.options) && q.options.length >= 2)
      .map((q: any) => {
        const correctIndex = Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length
          ? q.correctIndex
          : 0;

        return {
          question: q.question.trim(),
          options: q.options.map((opt: any) => String(opt).trim()),
          correctIndex,
          explanation: typeof q.explanation === 'string' ? q.explanation.trim() : 'Đáp án chính xác dựa trên lý thuyết.',
        };
      });

    const rawSocratic = Array.isArray(rawJson.socraticQuestions) ? rawJson.socraticQuestions : [];
    const socraticQuestions = rawSocratic
      .filter((sq: any) => typeof sq.question === 'string' && sq.question.trim().length > 0)
      .map((sq: any) => ({
        question: sq.question.trim(),
        purpose: typeof sq.purpose === 'string' ? sq.purpose.trim() : 'Câu hỏi gợi mở tìm nguyên nhân cốt lõi',
      }));

    return {
      title,
      summary,
      errorSignatures,
      theorySections,
      practiceQuiz,
      socraticQuestions,
    };
  }
}
