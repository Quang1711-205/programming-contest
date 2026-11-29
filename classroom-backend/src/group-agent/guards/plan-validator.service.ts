import { Injectable, Logger } from '@nestjs/common';
import { ActionCode } from '../policy/pedagogical-pre-filter.service';
import { ActionDecision } from '../agentic/agentic.types';

export interface ValidationOptions {
  allowedActions: ActionCode[];
  maxActions: number;
  revealSolution?: boolean;
  isAc?: boolean;
}

export interface SanitizedInterventionItem {
  actionCode: ActionCode;
  clientContent: any;
  serverAnswerKey?: any;
}

export interface PlanValidationResult {
  isValid: boolean;
  violations: string[];
  sanitizedActions: SanitizedInterventionItem[];
  diagnosis: string;
  planSummary: string;
  targetSkill: string;
  rationale: string;
  nextCheckCriteria: string;
  strategyLevel?: number;
  resultAssessment?: any;
  diagnosisReport?: any;
  livingMemoryUpdate?: any;
  decisionsMatrix?: ActionDecision[];
}

@Injectable()
export class PlanValidatorService {
  private readonly logger = new Logger(PlanValidatorService.name);

  private static readonly LONG_CODE_BLOCK_REGEX = /```(?:[a-zA-Z]*)\n([\s\S]*?)\n```/g;

  private static readonly DIRECT_LEAK_PHRASES = [
    /đây là code hoàn chỉnh/i,
    /đáp án hoàn chỉnh là/i,
    /copy toàn bộ code này/i,
    /full solution/i,
    /lời giải đầy đủ/i,
  ];

  public validate(plan: any, options: ValidationOptions): PlanValidationResult {
    const violations: string[] = [];
    const sanitizedActions: SanitizedInterventionItem[] = [];

    if (!plan || typeof plan !== 'object') {
      return {
        isValid: false,
        violations: ['Plan payload is empty or not an object.'],
        sanitizedActions: [],
        diagnosis: '',
        planSummary: '',
        targetSkill: '',
        rationale: '',
        nextCheckCriteria: '',
      };
    }

    const mergedContent = {
      ...(plan.content || {}),
      A1: plan.content?.A1 || plan.A1,
      A2: plan.content?.A2 || plan.A2,
      A3: plan.content?.A3 || plan.A3,
      A4: plan.content?.A4 || plan.A4,
      A5: plan.content?.A5 || plan.A5,
      A6: plan.content?.A6 || plan.A6,
    };
    const normalizedPlan = {
      ...(plan.content || {}),
      ...plan,
      content: mergedContent,
    };

    const targetSkill = String(normalizedPlan.targetSkill || 'programming_skill').trim();
    const diagnosis = this.normalizePronouns(String(normalizedPlan.diagnosis || '').trim());
    const rationale = this.normalizePronouns(String(normalizedPlan.rationale || '').trim());
    const nextCheckCriteria = this.normalizePronouns(
      String(normalizedPlan.nextCheckCriteria || 'Đánh giá lại tại bài nộp tiếp theo').trim(),
    );

    const rawSummary =
      normalizedPlan.planSummary ||
      normalizedPlan.summary ||
      normalizedPlan.content?.planSummary ||
      normalizedPlan.content?.summary;
    let planSummary = this.normalizePronouns(String(rawSummary || '').trim());

    if (!diagnosis || diagnosis.length < 5) {
      violations.push('Chẩn đoán (diagnosis) quá ngắn hoặc bị bỏ trống.');
    }

    const rawSelected: ActionCode[] = Array.isArray(normalizedPlan.selectedActions)
      ? normalizedPlan.selectedActions
      : [];
    if (rawSelected.length === 0 && !options.isAc) {
      violations.push('Danh sách selectedActions rỗng.');
    }

    const validActions: ActionCode[] = [];
    for (const act of rawSelected) {
      if (!options.allowedActions.includes(act)) {
        violations.push(
          `Hành động '${act}' không nằm trong phạm vi Giảng viên cho phép: [${options.allowedActions.join(', ')}].`,
        );
      } else if (!validActions.includes(act)) {
        validActions.push(act);
      }
    }

    const limitedActions = validActions;
    const content = normalizedPlan.content || {};

    for (const act of limitedActions) {
      if (act === 'A1') {
        const a1 = content.A1;
        const rawText = String(a1?.message || a1?.hint || a1?.feedback || '').trim();
        if (!a1 || rawText.length < 10) {
          violations.push('A1 (Gợi ý định hướng) thiếu nội dung hint/message hoặc < 10 ký tự.');
        } else {
          const sanitizedMessage = this.sanitizeTextAntiLeak(rawText, options.revealSolution);
          sanitizedActions.push({
            actionCode: 'A1',
            clientContent: {
              message: sanitizedMessage,
              hint: sanitizedMessage,
              targetLines: a1.targetLines ? String(a1.targetLines).trim() : undefined,
            },
          });
        }
      }

      if (act === 'A2') {
        const a2 = content.A2;
        if (!a2 || typeof a2.concept !== 'string' || typeof a2.explanation !== 'string') {
          violations.push('A2 (Ôn tập lý thuyết) phải có concept và explanation cụ thể.');
        } else {
          const sanitizedConcept = this.sanitizeTextAntiLeak(a2.concept, options.revealSolution);
          const sanitizedExplanation = this.sanitizeTextAntiLeak(a2.explanation, options.revealSolution);
          const sanitizedExample = a2.example
            ? this.sanitizeTextAntiLeak(a2.example, options.revealSolution)
            : undefined;
          const compilerMechanics = a2.compilerMechanics
            ? this.sanitizeTextAntiLeak(String(a2.compilerMechanics), options.revealSolution)
            : undefined;
          const syntaxAnatomy = a2.syntaxAnatomy ? String(a2.syntaxAnatomy).trim() : undefined;
          const commonPitfalls = a2.commonPitfalls
            ? this.sanitizeTextAntiLeak(String(a2.commonPitfalls), options.revealSolution)
            : undefined;

          sanitizedActions.push({
            actionCode: 'A2',
            clientContent: {
              concept: sanitizedConcept,
              explanation: sanitizedExplanation,
              compilerMechanics,
              syntaxAnatomy,
              commonPitfalls,
              example: sanitizedExample,
            },
          });
        }
      }

      if (act === 'A3') {
        const a3 = content.A3;
        const questions: string[] = Array.isArray(a3?.questions) ? a3.questions : [];
        if (questions.length === 0) {
          violations.push('A3 (Câu hỏi gợi mở) phải có ít nhất 1 câu hỏi dẫn dắt.');
        } else {
          const cleanQuestions = questions
            .map((q) => this.sanitizeTextAntiLeak(String(q).trim(), options.revealSolution))
            .filter((q) => q.length > 5);

          sanitizedActions.push({
            actionCode: 'A3',
            clientContent: { questions: cleanQuestions },
          });
        }
      }

      if (act === 'A4') {
        const a4 = content.A4;
        const items = Array.isArray(a4?.items) ? a4.items : [];
        if (items.length === 0) {
          violations.push('A4 (Quiz củng cố) phải có ít nhất 1 câu trắc nghiệm.');
        } else {
          const clientQuizItems: any[] = [];
          const serverAnswerKeys: any[] = [];

          items.forEach((item: any, idx: number) => {
            const qText = String(item.question || '').trim();
            const optionsList: string[] = Array.isArray(item.options)
              ? item.options.map((o: any) => String(o).trim())
              : [];
            const ansIdx = Number(item.answerIndex);
            const explanation = String(item.explanation || '').trim();

            if (qText.length < 5 || optionsList.length < 2) {
              violations.push(`Câu hỏi quiz #${idx + 1} không hợp lệ (cần ít nhất 2 phương án lựa chọn).`);
              return;
            }

            if (isNaN(ansIdx) || ansIdx < 0 || ansIdx >= optionsList.length) {
              violations.push(
                `Chỉ số đáp án đúng (answerIndex=${ansIdx}) của câu #${idx + 1} nằm ngoài số lượng lựa chọn (${optionsList.length}).`,
              );
              return;
            }

            clientQuizItems.push({
              id: `q_${idx + 1}`,
              question: this.sanitizeTextAntiLeak(qText, options.revealSolution),
              options: optionsList.map((o) => this.sanitizeTextAntiLeak(o, options.revealSolution)),
            });

            serverAnswerKeys.push({
              questionId: `q_${idx + 1}`,
              answerIndex: ansIdx,
              explanation: this.sanitizeTextAntiLeak(explanation, options.revealSolution),
            });
          });

          if (clientQuizItems.length > 0) {
            sanitizedActions.push({
              actionCode: 'A4',
              clientContent: {
                reflectionPrompt: a4.reflectionPrompt
                  ? this.sanitizeTextAntiLeak(String(a4.reflectionPrompt), options.revealSolution)
                  : undefined,
                items: clientQuizItems,
              },
              serverAnswerKey: { items: serverAnswerKeys },
            });
          }
        }
      }

      if (act === 'A5') {
        const a5 = content.A5;
        const explanation = a5?.walkthroughExplanation || a5?.explanation || '';
        if (!a5 || typeof explanation !== 'string' || explanation.trim().length < 10) {
          violations.push('A5 (Ví dụ giải mẫu bài tương tự) phải có walkthroughExplanation giải thích từng bước.');
        } else {
          sanitizedActions.push({
            actionCode: 'A5',
            clientContent: {
              similarProblemTitle: this.sanitizeTextAntiLeak(
                String(a5.similarProblemTitle || a5.title || 'Bài tập tương tự cơ bản').trim(),
                options.revealSolution,
              ),
              walkthroughExplanation: this.sanitizeTextAntiLeak(explanation, options.revealSolution),
              annotatedCode: a5.annotatedCode || a5.code ? String(a5.annotatedCode || a5.code).trim() : undefined,
            },
          });
        }
      }

      if (act === 'A6') {
        const a6 = content.A6;
        const scenario = String(a6?.scenarioDescription || a6?.description || '').trim();
        const complexityQ = String(a6?.complexityQuestion || a6?.question || '').trim();
        if (!a6 || (scenario.length < 10 && complexityQ.length < 10)) {
          violations.push('A6 (Thử thách nâng cao) phải có scenarioDescription và complexityQuestion cụ thể.');
        } else {
          sanitizedActions.push({
            actionCode: 'A6',
            clientContent: {
              challengeTitle: this.normalizePronouns(
                String(a6.challengeTitle || 'Thử thách tối ưu hóa & Mở rộng').trim(),
              ),
              scenarioDescription: this.normalizePronouns(scenario),
              complexityQuestion: this.normalizePronouns(complexityQ),
              edgeCasePrompt: a6.edgeCasePrompt ? this.normalizePronouns(String(a6.edgeCasePrompt).trim()) : undefined,
              starterHint: a6.starterHint ? this.normalizePronouns(String(a6.starterHint).trim()) : undefined,
            },
          });
        }
      }
    }

    const isZeroLevelValid = rawSelected.length === 0 && (options.isAc || options.allowedActions.length === 0);
    const isValid = violations.length === 0 && (sanitizedActions.length > 0 || isZeroLevelValid);

    if (!planSummary) {
      planSummary = `Vấn đề: ${diagnosis || 'Phân tích sự kiện học tập hiện tại'}. Định hướng can thiệp: Hệ thống áp dụng [${validActions.join(', ')}] để ${rationale || 'củng cố kiến thức và tư duy lập trình'}.`;
    }

    let livingMemoryUpdate = normalizedPlan.livingMemoryUpdate;
    if (livingMemoryUpdate && typeof livingMemoryUpdate === 'object') {
      livingMemoryUpdate = {
        ...livingMemoryUpdate,
        competencyAnalysis: livingMemoryUpdate.competencyAnalysis
          ? this.normalizePronouns(String(livingMemoryUpdate.competencyAnalysis))
          : undefined,
        trendDescription: livingMemoryUpdate.trendDescription
          ? this.normalizePronouns(String(livingMemoryUpdate.trendDescription))
          : undefined,
        behaviorInference: livingMemoryUpdate.behaviorInference
          ? this.normalizePronouns(String(livingMemoryUpdate.behaviorInference))
          : undefined,
        historicalEvidence: Array.isArray(livingMemoryUpdate.historicalEvidence)
          ? livingMemoryUpdate.historicalEvidence.map((e: any) => this.normalizePronouns(String(e)))
          : undefined,
      };
    }

    let decisionsMatrix: ActionDecision[] | undefined = undefined;
    if (Array.isArray(normalizedPlan.decisionsMatrix) && normalizedPlan.decisionsMatrix.length > 0) {
      decisionsMatrix = normalizedPlan.decisionsMatrix.map((d: any) => ({
        actionId: d.actionId,
        title: d.title || '',
        status: d.status || 'not_selected',
        reason: this.normalizePronouns(String(d.reason || '')),
        triggerConditions: Array.isArray(d.triggerConditions)
          ? d.triggerConditions.map((c: any) => this.normalizePronouns(String(c)))
          : [],
      }));
    }

    return {
      isValid,
      violations,
      sanitizedActions,
      diagnosis,
      planSummary,
      targetSkill,
      rationale,
      nextCheckCriteria,
      strategyLevel: typeof normalizedPlan.strategyLevel === 'number' ? normalizedPlan.strategyLevel : undefined,
      resultAssessment: normalizedPlan.resultAssessment,
      diagnosisReport: normalizedPlan.diagnosisReport,
      livingMemoryUpdate,
      decisionsMatrix,
    };
  }

  public normalizePronouns(text: string): string {
    if (!text) return text;
    let s = text;

    s = s.replace(/thầy\s*(\/|và)?\s*cô/gi, 'Hệ thống');
    s = s.replace(/(^|[^\p{L}\p{N}])(?:thầy)(?=[^\p{L}\p{N}]|$)/giu, '$1Hệ thống');

    s = s.replace(/(^|[.!?]\s+)(?:em|học viên|học sinh)(?=[^\p{L}\p{N}]|$)/giu, (match) => {
      return match.replace(/(?:em|học viên|học sinh)/iu, 'Bạn');
    });
    s = s.replace(/(^|[^\p{L}\p{N}])(?:Em)(?=[^\p{L}\p{N}]|$)/gu, '$1Bạn');
    s = s.replace(/(^|[^\p{L}\p{N}])(?:em|học viên|học sinh)(?=[^\p{L}\p{N}]|$)/giu, '$1bạn');

    s = s.replace(/động viên\s*\(A1\)/gi, 'nhận xét (A1)');
    s = s.replace(/\(A1\)\s*động viên/gi, '(A1) nhận xét');
    s = s.replace(/động viên/gi, 'nhận xét');
    s = s.replace(/theo\s+(?:đúng\s+)?chỉ\s+thị\s+Guardrail/gi, 'theo nguyên tắc hỗ trợ từng bước');
    s = s.replace(/Guardrail/gi, 'Hệ thống');

    return s;
  }

  private sanitizeTextAntiLeak(text: string, revealSolution: boolean = false): string {
    if (!text) return text;

    let sanitized = this.normalizePronouns(text);
    if (revealSolution) return sanitized;

    for (const phrase of PlanValidatorService.DIRECT_LEAK_PHRASES) {
      sanitized = sanitized.replace(phrase, '[Đã ẩn chỉ dẫn trực tiếp theo chính sách sư phạm]');
    }

    sanitized = sanitized.replace(PlanValidatorService.LONG_CODE_BLOCK_REGEX, (match, codeSnippet) => {
      const lines = codeSnippet.split('\n').filter((l: string) => l.trim().length > 0);
      if (lines.length > 5) {
        const preview = lines.slice(0, 3).join('\n');
        return `\`\`\`cpp\n${preview}\n// ... [Đoạn mã giải đầy đủ đã được thu gọn để kích thích tư duy người học] ...\n\`\`\``;
      }
      return match;
    });

    return sanitized;
  }
}
