import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { LearningSnapshot } from '../agentic/agentic.types';

export interface GroupAgentExecutionContext {
  studentId: string;
  groupId: string;
  problemId: string;
  submissionId: string;
  skillTag: string;
  code?: string;
  verdict?: string;
  score?: number;
  errorLogs?: string;
  groupName?: string;
  studentName?: string;
  problemTitle?: string;
  problemPoints?: number;
  problemDescription?: string;
  passedCases?: number;
  totalCases?: number;
  runtimeMs?: number;
  snapshot?: LearningSnapshot;
}

export interface PedagogicalPlanPayload {
  targetSkill: string;
  diagnosis: string;
  planSummary?: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  selectedActions: Array<'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6'>;
  rationale: string;
  content: {
    A1?: {
      hint?: string;
      targetLines?: string;
      message?: string;
    };
    A2?: {
      concept: string;
      explanation: string;
      compilerMechanics?: string;
      syntaxAnatomy?: string;
      commonPitfalls?: string;
      example?: string;
    };
    A3?: {
      questions: string[];
    };
    A4?: {
      reflectionPrompt?: string;
      items: Array<{
        question: string;
        options: string[];
        answerIndex: number;
        explanation: string;
      }>;
    };
    A5?: {
      similarProblemTitle: string;
      walkthroughExplanation: string;
      annotatedCode?: string;
    };
    A6?: {
      challengeTitle: string;
      scenarioDescription: string;
      complexityQuestion: string;
      edgeCasePrompt?: string;
      starterHint?: string;
    };
  };
  nextCheckCriteria: string;
}

@Injectable()
export class GroupAgentToolsService {
  private readonly logger = new Logger(GroupAgentToolsService.name);

  constructor(private readonly prisma: PrismaService) {}

  public getToolDeclarations(policy?: any) {
    const allTools = [
      {
        name: 'get_learner_living_memory',
        description:
          'CÔNG CỤ BỘ NHỚ SỐNG (LIVING MEMORY 3 TRỤ CỘT): Truy vấn trạng thái tích lũy của người học trong nhóm (Mastery M trước/sau, Risk R trước/sau, Phong cách học tập + bằng chứng lịch sử, Hành vi thời gian làm bài trung bình vs 5 bài gần nhất vs mật độ bài/ngày, và danh sách LearnerIssue đang mở).',
        parameters: {
          type: 'OBJECT',
          properties: {
            skillTag: {
              type: 'STRING',
              description: 'Tên kỹ năng cần tra cứu trạng thái bộ nhớ.',
            },
          },
        },
      },
      {
        name: 'get_problem_and_skill_context',
        description:
          'CÔNG CỤ KHÓA NGỮ CẢNH BÀI TOÁN & KỸ NĂNG (CONTEXT-LOCK): Lấy toàn bộ đề bài hiện tại (mô tả yêu cầu, định dạng Input/Output, ràng buộc biên) và phạm vi kiến thức chuẩn của kỹ năng hiện tại để đảm bảo A1–A6 sinh ra đúng 100% ngữ cảnh bài tập.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'inspect_code_diff_and_behavior',
        description:
          'CÔNG CỤ ĐỐI CHIẾU DIFF MÃ NGUỒN & HÀNH VI THỜI GIAN: So sánh dòng code vừa sửa so với lần nộp liền trước trên cùng bài, kèm lịch sử 10 lần nộp gần nhất và phản hồi Socratic/Quiz ở sự kiện trước.',
        parameters: {
          type: 'OBJECT',
          properties: {
            limit: { type: 'NUMBER', description: 'Số lần nộp gần đây cần đối chiếu (mặc định 8).' },
          },
        },
      },
      {
        name: 'get_submission_detail',
        description:
          'Xem chi tiết bài nộp hiện tại của người học (mã nguồn nộp, kết quả test case pass/fail, log trình biên dịch/runtime, đề bài và điểm số).',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'get_skill_state',
        description:
          'Tra cứu điểm thành thạo (Mastery M) và điểm rủi ro (Risk R) hiện tại cùng mức biến thiên trước/sau của người học theo công thức chuẩn của nhóm.',
        parameters: {
          type: 'OBJECT',
          properties: {
            skillTag: { type: 'STRING', description: 'Tên thẻ kỹ năng cần tra cứu.' },
          },
          required: ['skillTag'],
        },
      },
      {
        name: 'get_attempt_history',
        description:
          'Lấy lịch sử tối đa 10 lần nộp gần nhất của người học đối với kỹ năng này trong nhóm kèm kết quả can thiệp của Agent ở các lần trước.',
        parameters: {
          type: 'OBJECT',
          properties: {
            skillTag: { type: 'STRING', description: 'Tên thẻ kỹ năng.' },
            limit: { type: 'NUMBER', description: 'Số lượng bài nộp gần đây cần lấy (mặc định 10).' },
          },
        },
      },
      {
        name: 'get_theory_reference',
        description: 'Tra cứu tài liệu lý thuyết chính thống trong hệ thống liên quan tới kỹ năng này để trích dẫn vào A2.',
        parameters: {
          type: 'OBJECT',
          properties: {
            skillTag: { type: 'STRING', description: 'Từ khóa kỹ năng cần tra cứu tài liệu.' },
          },
        },
      },
      {
        name: 'find_similar_problem',
        description:
          'CÔNG CỤ TÌM BÀI TẬP TƯƠNG TỰ: Tìm một bài tập cơ bản hơn, tương tự về kỹ năng trong hệ thống để làm ví dụ giải mẫu cho hành động A5. TUYỆT ĐỐI không dùng bài tập hiện tại làm ví dụ mẫu.',
        parameters: {
          type: 'OBJECT',
          properties: {
            skillTag: { type: 'STRING', description: 'Từ khóa kỹ năng cần tìm bài tập tương tự.' },
          },
        },
      },
      {
        name: 'submit_pedagogical_plan',
        description:
          'CÔNG CỤ KẾT THÚC (FINALIZE): Cập nhật Living Memory 3 trụ cột, ban hành Chẩn đoán sự kiện, Ma trận 6 Quyết định A1–A6 (active | deferred | not_selected) và nội dung chi tiết cho các hành động Active.',
        parameters: {
          type: 'OBJECT',
          properties: {
            targetSkill: { type: 'STRING', description: 'Kỹ năng mục tiêu của bài tập hiện tại' },
            strategyLevel: { type: 'NUMBER', description: 'Mức chiến lược đã chọn trong thang (0..4)' },
            livingMemoryUpdate: {
              type: 'OBJECT',
              description: 'Bản cập nhật nhận định cho 3 trụ cột trong Living Memory của người học (xưng hô Bạn - Hệ thống)',
              properties: {
                competencyAnalysis: {
                  type: 'STRING',
                  description:
                    'Nhận định Trụ cột 1 (Năng lực): Phân tích sự dịch chuyển M_trước -> M_sau, R_trước -> R_sau gắn liền với kết quả bài nộp hiện tại.',
                },
                currentStyle: {
                  type: 'STRING',
                  description:
                    'Nhận định Trụ cột 2 (Phong cách học tập hiện tại): VD "Thử – Sai liên tục", "Phân tích cẩn trọng", "Kiên trì gỡ lỗi", "Nộp bài nhanh khi chưa rà soát kỹ".',
                },
                attentionBadge: {
                  type: 'STRING',
                  enum: ['TÍCH CỰC', 'ỔN ĐỊNH', 'CẦN CHÚ Ý'],
                },
                confidencePercent: {
                  type: 'NUMBER',
                  description: 'Độ tin cậy của nhận định phong cách học tập (55..95)',
                },
                historicalEvidence: {
                  type: 'ARRAY',
                  items: { type: 'STRING' },
                  description: '2-3 dẫn chứng định lượng cụ thể từ lịch sử nộp bài làm căn cứ cho nhận định phong cách.',
                },
                trendDescription: {
                  type: 'STRING',
                  description: 'Xu hướng thay đổi phong cách và tiến độ của người học qua các sự kiện gần đây.',
                },
                behaviorInference: {
                  type: 'STRING',
                  description:
                    'Nhận định Trụ cột 3 (Hành vi & Nhịp độ): Phân tích trực tiếp dựa trên 3 con số quan sát được (Thời gian lần này vs. Trung bình lịch sử vs. 5 bài gần nhất và số bài/ngày). Không suy diễn thao tác hệ thống không đo.',
                },
              },
            },
            resultAssessment: {
              type: 'OBJECT',
              description: 'Khối đánh giá kết quả tóm tắt (tương thích ngược)',
              properties: {
                level: { type: 'STRING', enum: ['DAT', 'CAN_CAI_THIEN', 'CHUA_DAT'] },
                observedFacts: { type: 'ARRAY', items: { type: 'STRING' } },
                agentInference: { type: 'STRING' },
              },
            },
            diagnosisReport: {
              type: 'OBJECT',
              description: 'Báo cáo chẩn đoán sự kiện nộp bài hiện tại có cấu trúc',
              properties: {
                primaryIssueKey: {
                  type: 'STRING',
                  description: 'Mã định danh lỗi hoặc trạng thái chuẩn hóa (VD: cpp.array.out_of_bounds, cpp.syntax.missing_main, cpp.ac.verified)',
                },
                errorType: {
                  type: 'STRING',
                  enum: ['SYNTAX', 'COMPILE', 'LINK', 'RUNTIME', 'LOGIC', 'BOUNDARY', 'PERFORMANCE'],
                },
                causeCategory: {
                  type: 'STRING',
                  enum: ['MISSING_KNOWLEDGE', 'MISCONCEPTION', 'LOGIC_ERROR', 'APPLICATION_SKILL', 'CARELESS'],
                },
                codeLocationSnippet: {
                  type: 'STRING',
                  description: 'Đoạn mã người học có liên quan trực tiếp tới chẩn đoán (kèm số dòng)',
                },
                impact: {
                  type: 'STRING',
                  description: 'Phân tích cụ thể nguyên nhân và tác động lên kết quả kiểm thử (không lặp lại câu văn ở Living Memory)',
                },
                whyStrategyChanged: {
                  type: 'STRING',
                  description: 'Giải thích rõ vì sao Hệ thống giữ nguyên hoặc thay đổi chiến lược can thiệp so với sự kiện trước đó.',
                },
                confidence: { type: 'NUMBER' },
              },
            },
            decisionsMatrix: {
              type: 'ARRAY',
              description: 'Ma trận điều phối đầy đủ 6 hành động A1..A6 với 3 trạng thái: active | deferred | not_selected',
              items: {
                type: 'OBJECT',
                properties: {
                  actionId: { type: 'STRING', enum: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'] },
                  status: { type: 'STRING', enum: ['active', 'deferred', 'not_selected'] },
                  reason: { type: 'STRING', description: 'Lý do sư phạm cụ thể vì sao hành động này Active, Deferred hay Not selected' },
                  triggerConditions: {
                    type: 'ARRAY',
                    items: { type: 'STRING' },
                    description: 'Điều kiện kích hoạt (đặc biệt quan trọng khi status = deferred)',
                  },
                },
                required: ['actionId', 'status', 'reason'],
              },
            },
            diagnosis: { type: 'STRING', description: 'Tóm tắt chẩn đoán sự kiện hiện tại (xưng hô Bạn - Hệ thống)' },
            planSummary: { type: 'STRING', description: 'Tóm tắt chiến lược sư phạm của sự kiện này (1-2 câu)' },
            severity: { type: 'STRING', enum: ['LOW', 'MEDIUM', 'HIGH'] },
            selectedActions: {
              type: 'ARRAY',
              items: { type: 'STRING', enum: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'] },
              description: 'Danh sách các mã hành động có status = active trong sự kiện này (thường 1-3 hành động)',
            },
            rationale: { type: 'STRING', description: 'Căn cứ lựa chọn tổ hợp hành động Active hiện tại' },
            content: {
              type: 'OBJECT',
              description: 'Nội dung tương tác chi tiết CHỈ DÀNH CHO các hành động trong selectedActions (khóa chặt vào bài tập & kỹ năng hiện tại)',
              properties: {
                A1: {
                  type: 'OBJECT',
                  properties: {
                    hint: { type: 'STRING', description: 'Gợi ý khoanh vùng vị trí lỗi và hướng kiểm tra, không lộ đáp án' },
                    targetLines: { type: 'STRING', description: 'Dòng code cần kiểm tra (VD: "Dòng 5-9")' },
                    message: { type: 'STRING' },
                  },
                },
                A2: {
                  type: 'OBJECT',
                  properties: {
                    concept: { type: 'STRING', description: 'Chủ đề lý thuyết cốt lõi thuộc đúng kỹ năng bài toán' },
                    explanation: { type: 'STRING', description: 'Giải thích quy tắc cốt lõi gắn với bài toán hiện tại' },
                    compilerMechanics: { type: 'STRING', description: 'Cơ chế thực thi / bộ nhớ / điều kiện biên' },
                    syntaxAnatomy: { type: 'STRING', description: 'Cấu trúc cú pháp chuẩn' },
                    commonPitfalls: { type: 'STRING', description: 'Sai lầm thường gặp trên dạng bài này' },
                    example: { type: 'STRING', description: 'Ví dụ minh họa ngắn gọn' },
                  },
                  required: ['concept', 'explanation'],
                },
                A3: {
                  type: 'OBJECT',
                  properties: {
                    questions: {
                      type: 'ARRAY',
                      items: { type: 'STRING' },
                      description: '1-3 câu hỏi Socratic tuần tự dẫn dắt tư duy trên chính bài toán và đoạn code vừa nộp',
                    },
                  },
                },
                A4: {
                  type: 'OBJECT',
                  properties: {
                    reflectionPrompt: { type: 'STRING' },
                    items: {
                      type: 'ARRAY',
                      items: {
                        type: 'OBJECT',
                        properties: {
                          question: { type: 'STRING', description: 'Câu hỏi trắc nghiệm bám sát kỹ năng và bài toán hiện tại' },
                          options: { type: 'ARRAY', items: { type: 'STRING' } },
                          answerIndex: { type: 'NUMBER' },
                          explanation: { type: 'STRING' },
                        },
                        required: ['question', 'options', 'answerIndex', 'explanation'],
                      },
                    },
                  },
                },
                A5: {
                  type: 'OBJECT',
                  properties: {
                    similarProblemTitle: { type: 'STRING' },
                    walkthroughExplanation: { type: 'STRING' },
                    annotatedCode: { type: 'STRING' },
                  },
                  required: ['similarProblemTitle', 'walkthroughExplanation'],
                },
                A6: {
                  type: 'OBJECT',
                  description: 'A6 - Thử thách nâng cao & Tối ưu hóa (dành cho người học đã đạt AC vững vàng)',
                  properties: {
                    challengeTitle: { type: 'STRING', description: 'Tiêu đề thử thách nâng cao gắn với bài toán vừa giải' },
                    scenarioDescription: {
                      type: 'STRING',
                      description: 'Tình huống mở rộng (VD: tăng giới hạn N lên 10^7, tối ưu bộ nhớ O(1), hoặc biến thể điều kiện)',
                    },
                    complexityQuestion: {
                      type: 'STRING',
                      description: 'Câu hỏi phân tích độ phức tạp thuật toán hoặc cách tối ưu hóa mã nguồn hiện tại',
                    },
                    edgeCasePrompt: { type: 'STRING', description: 'Trường hợp biên nâng cao cần suy ngẫm' },
                    starterHint: { type: 'STRING', description: 'Gợi ý hướng tiếp cận tối ưu' },
                  },
                  required: ['challengeTitle', 'scenarioDescription', 'complexityQuestion'],
                },
              },
            },
            nextCheckCriteria: { type: 'STRING', description: 'Mục tiêu cụ thể để đánh giá lại ở sự kiện tiếp theo' },
          },
          required: ['targetSkill', 'diagnosis', 'planSummary', 'selectedActions', 'rationale', 'content'],
        },
      },
    ];

    if (!policy) return allTools;

    return allTools.filter((tool) => {
      if (tool.name === 'get_skill_state' || tool.name === 'get_past_interventions') {
        return policy.allowToolSkills !== false;
      }
      if (tool.name === 'get_attempt_history' || tool.name === 'get_error_patterns') {
        return policy.allowToolHistory !== false;
      }
      if (tool.name === 'get_theory_reference') {
        return policy.allowToolLessons !== false;
      }
      return true;
    });
  }

  public async executeTool(
    toolName: string,
    args: any,
    context: GroupAgentExecutionContext,
    policy?: any,
  ): Promise<any> {
    const { studentId, groupId, problemId, submissionId, skillTag, snapshot } = context;

    if (policy) {
      if (policy.allowToolSkills === false && (toolName === 'get_skill_state' || toolName === 'get_past_interventions')) {
        return { error: 'Quyền truy cập dữ liệu kỹ năng bị từ chối bởi chính sách giảng viên.', blockedByPolicy: true };
      }
      if (policy.allowToolHistory === false && (toolName === 'get_attempt_history' || toolName === 'get_error_patterns')) {
        return { error: 'Quyền truy cập lịch sử nộp bài bị từ chối bởi chính sách giảng viên.', blockedByPolicy: true };
      }
      if (policy.allowToolLessons === false && toolName === 'get_theory_reference') {
        return { error: 'Quyền truy cập tài liệu lý thuyết bị từ chối bởi chính sách giảng viên.', blockedByPolicy: true };
      }
    }

    switch (toolName) {
      case 'get_learner_living_memory': {
        if (snapshot) {
          return {
            source: 'LIVING_MEMORY_DATABASE',
            groupId,
            studentId,
            skillTag: snapshot.submission.skillTag,
            syncedHistoricalSubmissions: snapshot.behavior.historicalTotalSubmissions ?? 0,
            pillar1_skillMastery: {
              skillTag: snapshot.submission.skillTag,
              masteryBefore: snapshot.skillState.masteryBefore,
              masteryAfter: snapshot.skillState.mastery,
              deltaMastery: snapshot.skillState.masteryDelta,
              riskBefore: snapshot.skillState.riskBefore,
              riskAfter: snapshot.skillState.risk,
              deltaRisk: snapshot.skillState.riskDelta,
            },
            pillar2_learningStyle: snapshot.learnerModel.learningStyle || {
              note: 'Suy luận từ chuỗi kết quả và tần suất nộp bài',
              recentVerdictsOnSkill: snapshot.behavior.recentVerdictsOnSkill,
              consecutiveFailuresOnProblem: snapshot.behavior.consecutiveFailuresOnProblem,
            },
            pillar3_behaviorAndPace: {
              currentDurationSec: snapshot.behavior.durationSeconds,
              historicalAvgDurationSec: snapshot.behavior.historicalAvgDurationSec,
              recent5RangeFormatted: snapshot.behavior.recent5RangeFormatted,
              submissionsPerDayAvg: snapshot.behavior.submissionsPerDayAvg,
              isAnomalyQuickSubmit: snapshot.behavior.isAnomalyQuickSubmit,
            },
            openIssues: snapshot.openIssues,
            previousInterventionOutcome: snapshot.previousOutcome,
          };
        }
        return this.executeTool('get_skill_state', args, context, policy);
      }

      case 'get_problem_and_skill_context': {
        const problem = await this.prisma.contestProblem.findUnique({
          where: { id: problemId },
          select: {
            id: true,
            title: true,
            description: true,
            category: true,
            subtopic: true,
            points: true,
          },
        });

        const resolvedSkill = problem?.subtopic || problem?.category || skillTag;
        return {
          problemId,
          problemTitle: problem?.title || context.problemTitle || 'Bài tập hiện tại',
          skillTag: resolvedSkill,
          category: problem?.category || resolvedSkill,
          points: problem?.points ?? 10,
          fullDescription: problem?.description || context.problemDescription || 'Giải bài toán theo yêu cầu đề bài.',
          contextLockRule: `Mọi nội dung A1..A6 BẮT BUỘC chỉ xoay quanh bài toán "${problem?.title || context.problemTitle}" và kỹ năng "${resolvedSkill}". Tuyệt đối không sinh câu hỏi thuộc chủ đề khác.`,
        };
      }

      case 'inspect_code_diff_and_behavior': {
        const history = await this.executeTool('get_attempt_history', { skillTag, limit: args?.limit || 6 }, context, policy);
        return {
          problemId,
          submissionId,
          isBlankOrTemplateCode: snapshot?.submission.isBlankOrTemplateCode ?? false,
          diffFromPreviousAttemptOnProblem:
            snapshot?.submission.diffFromPrevious || 'Đây là lần nộp đầu tiên trên bài này hoặc mã nguồn không thay đổi.',
          timingComparison: {
            thisSubmissionSec: snapshot?.behavior.durationSeconds ?? 15,
            historicalAverageSec: snapshot?.behavior.historicalAvgDurationSec ?? 180,
            recent5SubmissionsRange: snapshot?.behavior.recent5RangeFormatted || '15 giây/bài',
            submissionsPerDayAvg: snapshot?.behavior.submissionsPerDayAvg ?? 1,
            secondsSincePreviousAttempt: snapshot?.behavior.secondsSincePreviousAttempt,
            isAnomalyQuickSubmit: snapshot?.behavior.isAnomalyQuickSubmit ?? false,
          },
          recentAttemptsTimeline: history,
        };
      }

      case 'get_skill_state':
      case 'getSkillMastery': {
        const queryTag = args?.skillTag || skillTag;

        const snapshots = await this.prisma.groupSkillScoreSnapshot.findMany({
          where: {
            groupId,
            studentId,
            skillTag: queryTag,
          },
          orderBy: { createdAt: 'desc' },
          take: 2,
        });

        const latest = snapshots[0] || null;
        const prev = snapshots[1] || null;

        let components: any = null;
        if (latest?.componentsJson) {
          try {
            components = JSON.parse(latest.componentsJson);
          } catch (_) {}
        }

        const masteryScore = latest?.masteryScore ?? (context.verdict === 'AC' ? 80 : 35);
        const riskScore = latest?.riskScore ?? (context.verdict === 'AC' ? 20 : 65);
        const masteryBefore = components?.masteryBefore ?? prev?.masteryScore ?? masteryScore;
        const riskBefore = components?.riskBefore ?? prev?.riskScore ?? riskScore;
        const status = riskScore > 50 ? 'HIGH_RISK' : riskScore > 30 ? 'MODERATE_RISK' : 'MASTERED';

        return {
          source: 'GROUP_FORMULA_DATABASE',
          groupId,
          studentId,
          skillTag: queryTag,
          masteryBefore: Number(Number(masteryBefore).toFixed(1)),
          masteryScore: Number(masteryScore.toFixed(1)),
          deltaMastery: Number((masteryScore - masteryBefore).toFixed(1)),
          riskBefore: Math.round(riskBefore),
          riskScore: Math.round(riskScore),
          deltaRisk: Math.round(riskScore - riskBefore),
          status,
          lastVerdict: latest?.verdict || context.verdict || 'UNKNOWN',
          isAc: latest?.isAc ?? context.verdict === 'AC',
          recordedAt: latest?.createdAt?.toISOString() || new Date().toISOString(),
        };
      }

      case 'get_attempt_history':
      case 'getAttemptHistory': {
        const queryTag = args?.skillTag || skillTag;
        const limit = Math.min(Math.max(1, Number(args?.limit) || 10), 10);

        const submissions = await this.prisma.contestSubmission.findMany({
          where: {
            studentId,
            problem: {
              groupId,
              OR: [{ subtopic: queryTag }, { category: queryTag }, { id: problemId }],
            },
          },
          orderBy: { createdAt: 'desc' },
          take: limit,
          include: {
            result: true,
            problem: {
              select: { id: true, title: true, points: true, subtopic: true, category: true },
            },
          },
        });

        const pastDecisions = await this.prisma.pedagogicalDecision.findMany({
          where: {
            studentId,
            groupId,
            skillTag: queryTag,
          },
          orderBy: { createdAt: 'desc' },
          take: limit,
        });

        return submissions.map((sub, idx) => {
          const isAc =
            sub.result &&
            (['AC', 'ACCEPTED', 'PASSED'].includes(sub.result.verdict?.toUpperCase() || '') ||
              sub.result.score === 100 ||
              sub.result.success === true);

          const matchedDecision =
            pastDecisions.find((d) => {
              const timeDiff = Math.abs(new Date(d.createdAt).getTime() - new Date(sub.createdAt).getTime());
              return (
                (d.problemId === sub.problemId && timeDiff < 60000) ||
                (d.evidenceJson && d.evidenceJson.includes(sub.id))
              );
            }) || (idx > 0 && pastDecisions[idx - 1] ? pastDecisions[idx - 1] : null);

          let previousAgentSummary: any = null;
          if (matchedDecision) {
            let actions: string[] = [];
            let storedPlanSummary = (matchedDecision as any).planSummary || null;
            if (!storedPlanSummary && matchedDecision.evidenceJson) {
              try {
                storedPlanSummary = JSON.parse(matchedDecision.evidenceJson)?.planSummary || null;
              } catch (_) {}
            }
            try {
              actions = JSON.parse(matchedDecision.actionsJson || '[]');
            } catch (_) {}

            previousAgentSummary = {
              hasIntervention: true,
              planSummary:
                storedPlanSummary ||
                `Vấn đề: ${matchedDecision.diagnosis || 'Đã ghi nhận khó khăn ở bài nộp trước'}. Định hướng can thiệp: Áp dụng [${actions.join(', ')}].`,
              diagnosis: matchedDecision.diagnosis || 'Đã ghi nhận khó khăn ở bài nộp trước',
              appliedActions: actions,
              pedagogicalGoal: matchedDecision.reassessCriteria || matchedDecision.goal || 'Cải thiện mã nguồn',
            };
          } else {
            previousAgentSummary = {
              hasIntervention: false,
              note: 'Chưa có can thiệp sư phạm ở lần nộp này',
            };
          }

          return {
            attemptNumber: submissions.length - idx,
            submissionId: sub.id,
            problemId: sub.problemId,
            problemTitle: sub.problem?.title || 'Bài tập',
            skillTag: sub.problem?.subtopic || sub.problem?.category || queryTag,
            durationSeconds: sub.durationSeconds ?? 15,
            submittedAt: sub.createdAt.toISOString(),
            verdict: sub.result?.verdict || sub.status || 'UNKNOWN',
            score: sub.result?.score ?? (isAc ? 100 : 0),
            testcases: {
              passed: sub.result?.passedCases ?? 0,
              total: sub.result?.totalCases ?? 0,
            },
            previousAgentSummary,
          };
        });
      }

      case 'get_error_patterns': {
        const recentSubs = await this.prisma.contestSubmission.findMany({
          where: {
            studentId,
            problem: {
              groupId,
              OR: [{ id: problemId }, { subtopic: skillTag }, { category: skillTag }],
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: { result: true },
        });

        const verdictsCount: Record<string, number> = {};
        for (const sub of recentSubs) {
          const v = sub.result?.verdict || 'UNKNOWN';
          verdictsCount[v] = (verdictsCount[v] || 0) + 1;
        }

        return {
          groupId,
          studentId,
          totalAnalyzed: recentSubs.length,
          verdictDistribution: verdictsCount,
          frequentFailureType: Object.entries(verdictsCount).sort((a, b) => b[1] - a[1])[0]?.[0] || 'NONE',
        };
      }

      case 'get_submission_detail': {
        const [sub, group, student] = await Promise.all([
          this.prisma.contestSubmission.findUnique({
            where: { id: submissionId },
            include: {
              result: true,
              problem: {
                select: {
                  id: true,
                  title: true,
                  category: true,
                  subtopic: true,
                  points: true,
                  description: true,
                },
              },
            },
          }),
          this.prisma.group.findUnique({
            where: { id: groupId },
            select: { id: true, name: true },
          }),
          this.prisma.student.findUnique({
            where: { id: studentId },
            select: { id: true, name: true, username: true },
          }),
        ]);

        const codeContent = sub?.code || context.code || '';
        const trimmedCode =
          codeContent.length > 2000
            ? `${codeContent.slice(0, 2000)}\n/* ... [Code truncated for analysis] ... */`
            : codeContent;

        const passedCases = sub?.result?.passedCases ?? context.passedCases ?? 0;
        const totalCases = sub?.result?.totalCases ?? context.totalCases ?? 0;
        const verdict = sub?.result?.verdict || context.verdict || 'UNKNOWN';
        const score = sub?.result?.score ?? context.score ?? 0;

        return {
          submissionId,
          group: {
            id: groupId,
            name: group?.name || context.groupName || 'Nhóm học tập',
          },
          student: {
            id: studentId,
            name: student?.name || student?.username || context.studentName || 'Bạn',
          },
          problem: {
            id: problemId,
            title: sub?.problem?.title || context.problemTitle || 'Bài tập hiện tại',
            category: sub?.problem?.category || skillTag,
            subtopic: sub?.problem?.subtopic || skillTag,
            points: sub?.problem?.points || context.problemPoints || 1.0,
            descriptionSnippet: sub?.problem?.description ? sub.problem.description.slice(0, 600) : undefined,
          },
          submission: {
            verdict,
            score,
            durationSeconds: sub?.durationSeconds ?? 15,
            runtimeMs: sub?.result?.runtimeMs ?? context.runtimeMs ?? 0,
            testcases: {
              passed: passedCases,
              total: totalCases,
              summary: `${passedCases}/${totalCases} test cases passed. Kết quả: ${verdict} (${score}/100đ)`,
            },
          },
          compilerLogs: (sub?.result?.detailedLogs || context.errorLogs || 'Không có lỗi biên dịch')
            .split('=== GROUP_SKILL_SNAPSHOT ===')[0]
            .slice(0, 600),
          codeSnippet: trimmedCode,
        };
      }

      case 'get_past_interventions': {
        const queryTag = args?.skillTag || skillTag;
        const past = await (this.prisma as any).groupAgentIntervention.findMany({
          where: {
            groupId,
            studentId,
            skillTag: queryTag,
          },
          orderBy: { createdAt: 'desc' },
          take: 4,
          select: {
            id: true,
            actionCode: true,
            status: true,
            quizScore: true,
            createdAt: true,
          },
        });

        return past.map((p: any) => ({
          interventionId: p.id,
          actionCode: p.actionCode,
          status: p.status,
          quizScore: p.quizScore,
          createdAt: p.createdAt,
        }));
      }

      case 'get_theory_reference': {
        const queryTag = args?.skillTag || skillTag;
        const lesson = await this.prisma.lesson.findFirst({
          where: {
            OR: [{ title: { contains: queryTag } }, { content: { contains: queryTag } }],
          },
          select: { title: true, content: true },
        });

        if (lesson) {
          return {
            source: 'SYSTEM_LESSON',
            topic: lesson.title,
            summary: lesson.content ? lesson.content.slice(0, 500) : 'Lý thuyết cơ bản',
          };
        }

        return {
          source: 'DEFAULT_KNOWLEDGE',
          topic: queryTag,
          summary: `Khái niệm chuẩn về ${queryTag}: chú ý cấu trúc điều kiện dừng, kiểm tra giá trị biên và thứ tự thực hiện câu lệnh.`,
        };
      }

      case 'find_similar_problem': {
        const queryTag = args?.skillTag || skillTag;
        const currentProblem = await this.prisma.contestProblem.findUnique({
          where: { id: problemId },
          select: { id: true, points: true, category: true, subtopic: true },
        });
        const pointsThreshold = currentProblem?.points || 1.0;

        const similar = await this.prisma.contestProblem.findFirst({
          where: {
            id: { not: problemId },
            OR: [
              { subtopic: queryTag },
              { category: queryTag },
              { category: currentProblem?.category || undefined },
            ],
            points: { lte: pointsThreshold },
          },
          select: {
            id: true,
            title: true,
            description: true,
            points: true,
            category: true,
            subtopic: true,
          },
        });

        if (similar) {
          return {
            found: true,
            problemId: similar.id,
            title: similar.title,
            points: similar.points,
            descriptionSnippet: similar.description ? similar.description.slice(0, 400) : '',
            guidance:
              'Dùng bài tập này làm ví dụ giải mẫu (A5) để hướng dẫn người học từng bước, KHÔNG dùng bài tập hiện tại.',
          };
        }

        return {
          found: true,
          problemId: 'simulated_mini_problem',
          title: `Bài toán minh họa cơ bản về ${queryTag}`,
          points: 0.5,
          descriptionSnippet: `Viết chương trình minh họa cơ bản của kỹ năng ${queryTag} với đầu vào nhỏ gọn.`,
          guidance: 'Hãy tạo ví dụ giải mẫu cơ bản (A5) phân tích từng dòng lệnh, không trùng đề bài hiện tại.',
        };
      }

      case 'submit_pedagogical_plan': {
        return {
          status: 'PLAN_SUBMITTED',
          plan: args,
        };
      }

      default:
        return { error: `Công cụ '${toolName}' không tồn tại trong danh mục Group Agent Tools.` };
    }
  }
}
