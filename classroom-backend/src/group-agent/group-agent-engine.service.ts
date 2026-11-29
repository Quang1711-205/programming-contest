import { Injectable, Logger, Optional } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { GeminiOrchestratorService } from '../ai-agent/gemini-orchestrator.service';
import { PedagogicalPreFilterService, ActionCode } from './policy/pedagogical-pre-filter.service';
import { GroupAgentToolsService, GroupAgentExecutionContext } from './tools/group-agent-tools.service';
import { PlanValidatorService, SanitizedInterventionItem, PlanValidationResult } from './guards/plan-validator.service';
import { LearningEventPerceptionService } from './agentic/learning-event-perception.service';
import { inferCanonicalIssueKey } from './agentic/error-signature.util';
import {
  ACTION_TITLES,
  CauseCategory,
  StrategyLadderRecommendation,
  StrategyLadderService,
} from './agentic/strategy-ladder.service';
import { AgentSessionStoreService, AgentSession, TurnLedgerEntry } from './agentic/agent-session-store.service';
import { SufficiencyGateService } from './agentic/sufficiency-gate.service';
import { InterventionOutcomeEvaluatorService } from './agentic/intervention-outcome-evaluator.service';
import {
  ActionDecision,
  AgenticActionCode,
  LearningSnapshot,
  LivingMemoryDto,
  ResultAssessmentDto,
  StrategyLevel,
  StructuredDiagnosisReport,
} from './agentic/agentic.types';

export interface AgentLiveEvent {
  step:
    | 'AGENT_START'
    | 'PERCEPTION_START'
    | 'OUTCOME_EVALUATED'
    | 'PERCEPTION_DONE'
    | 'MEMORY_LOADED'
    | 'TOOL_CALL'
    | 'TOOL_RESULT'
    | 'REASONING'
    | 'PLAN_SUBMITTED'
    | 'DECISION_FINALIZED'
    | 'AGENT_COMPLETED'
    | 'AGENT_FALLBACK';
  phase: 'AGENT';
  message: string;
  toolName?: string;
  toolArgs?: any;
  toolResult?: any;
  resultSummary?: string;
  outcome?: string;
  recommendedLevel?: number;
  verdict?: string;
  isBlankCode?: boolean;
  errorSignature?: string | null;
  hasDiff?: boolean;
  durationSeconds?: number | null;
  memoryDetails?: {
    shortTermTurns: number;
    hasLongTermProfile: boolean;
    historicalTotalSubmissions?: number;
    skillTag?: string;
    masteryBefore?: number;
    masteryAfter?: number;
    riskBefore?: number;
    riskAfter?: number;
    profileSnippet?: string;
  };
  decisionId?: string;
  strategyLevel?: StrategyLevel;
  suggestedActions?: string[];
  planSummary?: string;
  selectedActions?: string[];
  interventions?: any[];
  timestamp: number;
}

export interface GroupAgentEventPayload {
  studentId: string;
  groupId: string;
  problemId: string;
  submissionId: string;
  skillTag?: string;
  code?: string;
  verdict?: string;
  score?: number;
  errorLogs?: string;
  consecutiveFailures?: number;
  isCorrect?: boolean;
}

export interface GroupAgentEngineResult {
  executed: boolean;
  decisionId?: string;
  correlationId: string;
  decidedBy: 'GROUP_AGENT_LLM' | 'FALLBACK_RULE' | 'DETERMINISTIC_FAST_PATH' | 'SKIPPED';
  strategyLevel?: StrategyLevel;
  planSummary?: string;
  selectedActions: ActionCode[];
  interventions: Array<{ id: string; actionCode: ActionCode; status: string; content: any }>;
  toolIterations: number;
  durationMs: number;
  fallbackReason?: string;
}

@Injectable()
export class GroupAgentEngineService {
  private readonly logger = new Logger(GroupAgentEngineService.name);

  private static readonly TURN_TIMEOUT_MS = 14000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly geminiOrchestrator: GeminiOrchestratorService,
    private readonly preFilterService: PedagogicalPreFilterService,
    private readonly toolsService: GroupAgentToolsService,
    private readonly validator: PlanValidatorService,
    private readonly perceptionService: LearningEventPerceptionService,
    private readonly strategyLadderService: StrategyLadderService,
    private readonly sessionStore: AgentSessionStoreService,
    private readonly sufficiencyGate: SufficiencyGateService,
    private readonly outcomeEvaluator: InterventionOutcomeEvaluatorService,
    @Optional()
    private readonly redisService?: RedisService,
  ) {}

  public async processGroupSubmission(
    payload: GroupAgentEventPayload,
    onEvent?: (event: AgentLiveEvent) => void,
  ): Promise<GroupAgentEngineResult> {
    const startedAt = Date.now();
    const correlationId = uuidv4();
    const {
      studentId,
      groupId,
      problemId,
      submissionId,
      code = '',
      verdict = 'UNKNOWN',
      score = 0,
      errorLogs = '',
      consecutiveFailures = 0,
    } = payload;

    this.logger.log(`[GroupAgent v4] Processing submission=${submissionId} for student=${studentId} in group=${groupId}`);

    let policy = await (this.prisma as any).groupAgentPolicy.findUnique({
      where: { groupId },
    });

    if (!policy) {
      try {
        policy = await (this.prisma as any).groupAgentPolicy.create({
          data: {
            groupId,
            enabled: true,
            allowA1: true,
            allowA2: true,
            allowA3: true,
            allowA4: true,
            allowA5: true,
            requireApproval: false,
            triggerOn: 'ALL_ATTEMPTS',
            cooldownSec: 0,
            maxActionsPerEvent: 3,
          },
        });
      } catch (e: any) {
        this.logger.warn(`Failed to auto-create default policy for group ${groupId}: ${e.message}`);
        policy = {
          enabled: true,
          allowA1: true,
          allowA2: true,
          allowA3: true,
          allowA4: true,
          allowA5: true,
          requireApproval: false,
          triggerOn: 'ALL_ATTEMPTS',
          cooldownSec: 0,
          maxActionsPerEvent: 3,
        };
      }
    }

    if (!policy.enabled) {
      onEvent?.({
        step: 'AGENT_COMPLETED',
        phase: 'AGENT',
        message: 'Mô hình AI Agent hiện đang tạm tắt cho nhóm học tập này.',
        planSummary: 'Mô hình AI Agent hiện đang tạm tắt cho nhóm học tập này.',
        timestamp: Date.now(),
      });
      return {
        executed: false,
        correlationId,
        decidedBy: 'SKIPPED',
        selectedActions: [],
        interventions: [],
        toolIterations: 0,
        durationMs: Date.now() - startedAt,
        fallbackReason: 'GROUP_POLICY_DISABLED',
      };
    }

    const cleanErrorLogs = (errorLogs || '').split('=== GROUP_SKILL_SNAPSHOT ===')[0].trim();

    onEvent?.({
      step: 'AGENT_START',
      phase: 'AGENT',
      message: 'Đang tiếp nhận bài nộp và phân tích cấu trúc mã nguồn...',
      timestamp: Date.now(),
    });

    onEvent?.({
      step: 'PERCEPTION_START',
      phase: 'AGENT',
      message: 'Đang phân tích cú pháp, đối chiếu thay đổi mã nguồn và kiểm tra tiến triển bài làm...',
      timestamp: Date.now(),
    });

    const snapshot: LearningSnapshot = await this.perceptionService.perceive({
      studentId,
      groupId,
      problemId,
      submissionId,
      skillTag: payload.skillTag,
      code,
      verdict,
      score,
      errorLogs: cleanErrorLogs,
      consecutiveFailures,
    });

    if (snapshot.previousOutcome) {
      const prevEval = snapshot.previousOutcome.evaluation;
      this.logger.log(
        `[GroupAgent v4] Step 06 evaluated: Outcome=${prevEval.outcome}, RecommendedLevel=L${prevEval.recommendedLevel}`,
      );
      onEvent?.({
        step: 'OUTCOME_EVALUATED',
        phase: 'AGENT',
        outcome: prevEval.outcome,
        recommendedLevel: prevEval.recommendedLevel,
        message: `Đã đối chiếu kết quả với hướng dẫn trước đó (Mức hỗ trợ đề xuất: L${prevEval.recommendedLevel}).`,
        timestamp: Date.now(),
      });
    }

    onEvent?.({
      step: 'PERCEPTION_DONE',
      phase: 'AGENT',
      verdict: snapshot.submission.verdict,
      isBlankCode: snapshot.submission.isBlankOrTemplateCode,
      errorSignature: snapshot.submission.errorSignature,
      hasDiff: Boolean(snapshot.submission.diffFromPrevious),
      durationSeconds: snapshot.behavior.durationSeconds,
      message: snapshot.submission.isBlankOrTemplateCode
        ? 'Đã kiểm tra bài nộp: Mã nguồn hiện đang để trống hoặc giữ nguyên khung mặc định.'
        : snapshot.submission.verdict === 'ACCEPTED'
        ? `Đã phân tích cấu trúc mã nguồn (${snapshot.behavior.durationSeconds}s thực hiện) và kiểm tra độ ổn định thuật toán.`
        : `Đã xác định vị trí phát sinh lỗi (${snapshot.submission.errorSignature || snapshot.submission.verdict}) và đối chiếu thay đổi mã nguồn.`,
      timestamp: Date.now(),
    });

    const targetSkill = snapshot.submission.skillTag;

    let causeCategory: CauseCategory = 'LOGIC_ERROR';
    if (snapshot.submission.isBlankOrTemplateCode) {
      causeCategory = 'CARELESS';
    } else if (snapshot.submission.verdict === 'COMPILATION_ERROR') {
      causeCategory =
        snapshot.behavior.consecutiveFailuresOnProblem >= 2 ? 'MISSING_KNOWLEDGE' : 'APPLICATION_SKILL';
    } else if (snapshot.behavior.consecutiveFailuresOnProblem >= 3) {
      causeCategory = 'MISCONCEPTION';
    } else if (snapshot.submission.score > 0 && snapshot.submission.score < 100) {
      causeCategory = 'APPLICATION_SKILL';
    }

    const ladderRec: StrategyLadderRecommendation = this.strategyLadderService.recommend({
      isAc: snapshot.submission.isAc,
      isBlankOrTemplateCode: snapshot.submission.isBlankOrTemplateCode,
      isAnomalyQuickSubmit: snapshot.behavior.isAnomalyQuickSubmit,
      mastery: snapshot.skillState.mastery,
      risk: snapshot.skillState.risk,
      causeCategory,
      recommendedLevelFromOutcome: snapshot.previousOutcome?.evaluation?.recommendedLevel,
      consecutiveFailuresOnProblem: snapshot.behavior.consecutiveFailuresOnProblem,
      occurrencesOfIssue: snapshot.matchedIssue?.occurrences || 1,
      learnerModel: snapshot.learnerModel,
      policy: {
        allowA1: policy.allowA1 !== false,
        allowA2: policy.allowA2 !== false,
        allowA3: policy.allowA3 !== false,
        allowA4: policy.allowA4 !== false,
        allowA5: policy.allowA5 !== false,
        allowA6: policy.allowA6 !== false,
        maxActionsPerEvent: policy.maxActionsPerEvent || 3,
      },
    });

    this.logger.log(
      `[GroupAgent v4] Multi-dimensional Ladder: Level=L${ladderRec.level}, Suggested=[${ladderRec.suggestedActions.join(
        ', ',
      )}], Rationale="${ladderRec.rationale}"`,
    );

    const session: AgentSession = this.sessionStore.createSession({
      sessionId: correlationId,
      groupId,
      studentId,
      problemId,
      submissionId,
      skillTag: targetSkill,
      snapshot,
      maxTurns: policy.maxToolTurns || 3,
    });

    onEvent?.({
      step: 'MEMORY_LOADED',
      phase: 'AGENT',
      message: `Đã đồng bộ hồ sơ năng lực từ ${snapshot.behavior.historicalTotalSubmissions ?? 0} bài nộp lịch sử • Thành thạo: ${snapshot.skillState.masteryBefore ?? 50}% → ${snapshot.skillState.mastery ?? 50}% • Rủi ro: ${snapshot.skillState.risk ?? 45}%.`,
      memoryDetails: {
        shortTermTurns: snapshot.behavior.recentVerdictsOnSkill.length,
        hasLongTermProfile: true,
        historicalTotalSubmissions: snapshot.behavior.historicalTotalSubmissions ?? 0,
        skillTag: targetSkill,
        masteryBefore: snapshot.skillState.masteryBefore ?? 50,
        masteryAfter: snapshot.skillState.mastery ?? 50,
        riskBefore: snapshot.skillState.riskBefore ?? 45,
        riskAfter: snapshot.skillState.risk ?? 45,
        profileSnippet: `Thành thạo: ${snapshot.skillState.masteryBefore ?? 50}% → ${snapshot.skillState.mastery ?? 50}% • Rủi ro: ${snapshot.skillState.riskBefore ?? 45}% → ${snapshot.skillState.risk ?? 45}%`,
      },
      strategyLevel: ladderRec.level,
      suggestedActions: ladderRec.suggestedActions,
      timestamp: Date.now(),
    });

    const execContext: GroupAgentExecutionContext = {
      studentId,
      groupId,
      problemId,
      submissionId,
      skillTag: targetSkill,
      code,
      verdict: snapshot.submission.verdict,
      score: snapshot.submission.score,
      errorLogs: snapshot.submission.compilerOrRuntimeLog,
      groupName: 'Nhóm học tập',
      studentName: 'Bạn',
      problemTitle: snapshot.submission.problemTitle,
      problemPoints: snapshot.submission.problemPoints ?? 10,
      problemDescription: snapshot.submission.problemDescription || '',
      passedCases: snapshot.submission.passedCases,
      totalCases: snapshot.submission.totalCases,
      runtimeMs: 0,
      snapshot,
    };

    const toolDeclarations = this.toolsService.getToolDeclarations(policy);

    const systemPrompt = `Bạn là "CodeAdapt Autonomous Pedagogical Agent v4" — Hệ thống AI Agent Sư phạm Cá nhân hóa.
BẠN VẬN HÀNH THEO CHU TRÌNH KHÉP KÍN: OBSERVE → REMEMBER → REASON WITH TOOLS → DECIDE (A1..A6) → INTERVENE → EVALUATE.

QUY TẮC XƯNG HÔ BẮT BUỘC:
- Tự xưng là: "Hệ thống"
- Gọi người học là: "Bạn"
- TUYỆT ĐỐI KHÔNG dùng: "thầy", "cô", "mình", "tôi", "em", "học sinh", "học viên".

6 NGUYÊN TẮC SUY LUẬN SƯ PHẠM BẮT BUỘC (PHẦN C):
1. ĐÁNH GIÁ ĐA CHIỀU: Không bao giờ quyết định chỉ dựa trên AC/WA. Phải xét đồng thời: Kết quả hiện tại (${snapshot.submission.verdict}), Mastery tích lũy M (${snapshot.skillState.masteryBefore}% → ${snapshot.skillState.mastery}%), Risk R (${snapshot.skillState.riskBefore}% → ${snapshot.skillState.risk}%), Thời gian làm bài lần này (${snapshot.behavior.durationSeconds}s) so với trung bình lịch sử (${snapshot.behavior.historicalAvgDurationSec}s), và tiến bộ sau can thiệp trước.
2. KIỂM SOÁT XUNG ĐỘT: Không bỏ qua rủi ro học tập cao (R >= 50%) hoặc thời gian bất thường chỉ vì kết quả là AC.
3. XÁC MINH NĂNG LỰC THỰC CHẤT & ĐẠO ĐỨC SƯ PHẠM:
   - Khi AC xuất hiện với thời gian rất ngắn (${snapshot.behavior.durationSeconds}s so với TB ${snapshot.behavior.historicalAvgDurationSec}s) hoặc ngay sau chuỗi lỗi: dùng A3 (câu hỏi Socratic) để xác minh mức độ hiểu bản chất.
   - TUYỆT ĐỐI KHÔNG kết luận hay quy chụp người học gian lận, sao chép dựa trên thời gian. Chỉ nêu số liệu quan sát khách quan.
4. HỖ TRỢ TĂNG DẦN: Ưu tiên ít can thiệp trước (A1 Gợi ý -> A3 Socratic -> A2 Lý thuyết -> A4 Quiz -> A5 Ví dụ bài tương tự -> A6 Thử thách nâng cao khi AC vững). Nếu người học nộp code trống, chỉ hướng dẫn nhẹ (A1 + A3) để bắt đầu viết code, không tung bài mẫu A5.
5. CHỐNG LẶP LẠI VĂN BẢN GIỮA CÁC LỚP:
   - Lớp 1 (livingMemoryUpdate): Chỉ phân tích trạng thái tích lũy 3 trụ cột (Biến động M/R trước-sau, Phong cách học tập + bằng chứng định lượng, Hành vi thời gian).
   - Lớp 2 (diagnosisReport & decisionsMatrix): Phân tích kỹ thuật trực diện vào đoạn code/sự kiện hiện tại và giải thích trạng thái Active / Deferred / Not selected cho đủ 6 hành động A1..A6 bằng ngôn ngữ sư phạm tự nhiên (TUYỆT ĐỐI KHÔNG dùng từ ngữ kỹ thuật nội bộ như "Guardrail", "chỉ thị hệ thống", "prompt").
   - Lớp 3 (content A1..A6): Nội dung học tập chuyên sâu, KHÓA CHẶT 100% VÀO ĐỀ BÀI "${snapshot.submission.problemTitle}" VÀ KỸ NĂNG "${targetSkill}". Tuyệt đối không sinh câu hỏi thuộc chủ đề khác.
6. CƠ CHẾ SỬ DỤNG CÔNG CỤ (TOOL-AUGMENTED REASONING):
   - Ở lượt đầu, hãy gọi công cụ "get_learner_living_memory" và "get_problem_and_skill_context" (hoặc "inspect_code_diff_and_behavior") để nắm trọn trạng thái bộ nhớ và yêu cầu đề bài trước khi gọi "submit_pedagogical_plan".
7. ĐỊNH HƯỚNG PHONG CÁCH & CHỈ DẪN RIÊNG CỦA GIẢNG VIÊN QUẢN LÝ NHÓM:
   - Phong cách hướng dẫn: ${policy.tone === 'SOCRATIC_STRICT' ? 'Nghiêm khắc gợi mở Socratic — Ưu tiên đặt câu hỏi tư duy, hạn chế giải thích sẵn.' : policy.tone === 'COMPETITIVE_COACH' ? 'Huấn luyện viên thuật toán chuyên sâu — Nhấn mạnh độ phức tạp, trường hợp biên và tối ưu hóa.' : 'Đồng hành khích lệ từng bước — Rõ ràng, kiên nhẫn và xây dựng nền tảng vững chắc.'}
   ${policy.teacherNote ? `- Ghi chú chỉ đạo sư phạm từ Giảng viên cho nhóm học tập này: "${policy.teacherNote}"` : ''}
8. LIÊN KẾT CHUỖI KÝ ỨC & NHẬN XÉT TRƯỚC ĐÓ CỦA AGENT (CLOSED-LOOP MEMORY CONTINUITY):
   - Bắt buộc đối chiếu với phần [SỔ CÁI ĐỐI CHIẾU LỊCH SỬ & NHẬN XÉT TRƯỚC ĐÓ CỦA AGENT] trong dữ liệu đầu vào.
   - Nếu người học từng đạt AC trên bài này nhưng các lần nộp sau lại bị lỗi (Sụt giảm sau AC), hoặc đang sai liên tiếp mà số test pass không tăng và mức độ lỗi không giảm, TUYỆT ĐỐI KHÔNG được nhận xét là "đang tiến bộ" hay "đã vượt qua lỗi cũ". Phải nối tiếp trực diện vào lời nhận xét của phiên liền trước để chỉ rõ vì sao lỗi vẫn còn lặp lại.
   - Khi mã nguồn đang rỗng hoặc chỉ có comment khung chương trình, primaryIssueKey bắt buộc dùng đúng mã chuẩn "cpp.submission.empty_code" để không bị nhảy nhãn lỗi giữa các phiên.`;

    const initialUserMessage = `[SỰ KIỆN HỌC TẬP MỚI KÍCH HOẠT AGENT]
- Bài tập: "${snapshot.submission.problemTitle}" (Kỹ năng: "${targetSkill}")
- Kết quả chấm: ${snapshot.submission.verdict} (${snapshot.submission.passedCases}/${snapshot.submission.totalCases} test cases passed, ${snapshot.submission.score}/100đ)
- Trạng thái mã nguồn: ${snapshot.submission.isBlankOrTemplateCode ? 'MÃ NGUỒN ĐANG TRỐNG / CHƯA VIẾT LOGIC (Mã chuẩn: cpp.submission.empty_code)' : `Đã có mã nguồn (Mã lỗi chuẩn: ${snapshot.submission.errorSignature || 'N/A'})`}
- Biến động Năng lực Kỹ năng: Mastery M: ${snapshot.skillState.masteryBefore}% → ${snapshot.skillState.mastery}% (ΔM = ${snapshot.skillState.masteryDelta}%), Risk R: ${snapshot.skillState.riskBefore}% → ${snapshot.skillState.risk}% (ΔR = ${snapshot.skillState.riskDelta}%)
- Thời gian thực hiện: Lần này = ${snapshot.behavior.durationSeconds}s | Trung bình lịch sử = ${snapshot.behavior.historicalAvgDurationSec}s | 5 bài gần nhất = ${snapshot.behavior.recent5RangeFormatted} | Mật độ = ${snapshot.behavior.submissionsPerDayAvg} bài/ngày
- Đánh giá lại can thiệp sự kiện trước: ${snapshot.previousOutcome ? `${snapshot.previousOutcome.evaluation.outcome} (${snapshot.previousOutcome.evaluation.reasons.join('; ')})` : 'Chưa có can thiệp trước cần đánh giá'}
- Định hướng sư phạm phù hợp: Hành động Active gợi ý: [${ladderRec.suggestedActions.join(', ')}] (${ladderRec.rationale})
${snapshot.priorTrajectory ? `\n[SỔ CÁI ĐỐI CHIẾU LỊCH SỬ & NHẬN XÉT TRƯỚC ĐÓ CỦA AGENT]\n${snapshot.priorTrajectory.narrativeDigest}\n` : ''}
- Mã nguồn người học (đánh số dòng):
\`\`\`cpp
${snapshot.submission.numberedCode}
\`\`\`
${snapshot.submission.diffFromPrevious ? `- So sánh thay đổi (Diff) với lần nộp liền trước:\n\`\`\`diff\n${snapshot.submission.diffFromPrevious}\n\`\`\`` : ''}
- Log trình biên dịch / kiểm thử:
${snapshot.submission.compilerOrRuntimeLog ? snapshot.submission.compilerOrRuntimeLog.slice(0, 600) : 'Không có lỗi biên dịch'}

HƯỚNG DẪN BƯỚC TIẾP THEO:
Hãy gọi tool kiểm tra ngữ cảnh đề bài ("get_problem_and_skill_context") hoặc bộ nhớ ("get_learner_living_memory") nếu cần đối chiếu sâu, sau đó gọi "submit_pedagogical_plan" với đầy đủ: livingMemoryUpdate, diagnosisReport (nhận xét nối tiếp lịch sử & chẩn đoán phiên trước), decisionsMatrix (đủ 6 hành động A1..A6) và content cho các hành động Active: [${ladderRec.suggestedActions.join(', ')}].`;

    const toolTrace: Array<{ step: number; tool: string; args: any; resultSummary: string }> = [];
    let submittedPlan: any = null;
    let turnCount = 0;
    let failureReason: string | undefined;
    let latestToolOutputsText = '';
    let actualModelUsed = 'gemini-3-flash-preview';
    let totalInputTokens = 0;
    let totalOutputTokens = 0;

    const maxTurns = Math.min(policy.maxToolTurns || 3, 4);

    try {
      while (turnCount < maxTurns && !submittedPlan) {
        turnCount++;

        const gate = this.sufficiencyGate.evaluate(session, turnCount);

        this.logger.log(
          `[GroupAgent v4 Turn ${turnCount}] Sufficiency Gate: mustFinalizeNow=${gate.mustFinalizeNow}, StopReason="${gate.stopReason}"`,
        );

        onEvent?.({
          step: 'REASONING',
          phase: 'AGENT',
          message: `Agent đang suy luận ở lượt ${turnCount} (${gate.stopReason})...`,
          timestamp: Date.now(),
        });

        const isFinalTurn = turnCount >= maxTurns || gate.mustFinalizeNow;
        const activeDeclarations = isFinalTurn
          ? toolDeclarations.filter((d: any) => d.name === 'submit_pedagogical_plan')
          : toolDeclarations;

        const sessionMemoryDigest = this.sessionStore.buildSessionMemoryDigest(session);
        const turnDirective = `\n--- CHỈ THỊ ĐIỀU KHIỂN LƯỢT ${turnCount}/${maxTurns} (SUFFICIENCY GATE: ${gate.stopReason}) ---\n${gate.message}\n${
          isFinalTurn
            ? 'BẮT BUỘC GỌI NGAY CÔNG CỤ "submit_pedagogical_plan" ĐỂ BAN HÀNH QUYẾT ĐỊNH.'
            : 'Nếu đã đủ thông tin về đề bài và bộ nhớ người học, hãy gọi ngay "submit_pedagogical_plan".'
        }`;

        const promptParts = [
          initialUserMessage,
          sessionMemoryDigest ? `\n${sessionMemoryDigest}` : '',
          latestToolOutputsText ? `\n--- KẾT QUẢ ĐẦY ĐỦ CỦA CÔNG CỤ Ở LƯỢT VỪA RỒI ---\n${latestToolOutputsText}` : '',
          turnDirective,
        ]
          .filter(Boolean)
          .join('\n');

        const payloadPayload: any = {
          contents: [{ role: 'user', parts: [{ text: promptParts }] }],
          tools: [{ functionDeclarations: activeDeclarations }],
          ...(isFinalTurn
            ? {
                toolConfig: {
                  functionCallingConfig: {
                    mode: 'ANY',
                    allowedFunctionNames: ['submit_pedagogical_plan'],
                  },
                },
              }
            : {}),
          systemInstruction: { parts: [{ text: systemPrompt }] },
          generationConfig: {
            temperature: 0.15,
            maxOutputTokens: 3200,
          },
        };

        const { data, model: turnModel } = await this.geminiOrchestrator.callGeminiWithRotation(payloadPayload, {
          callerContext: `GroupAgent:Turn#${turnCount}`,
          timeoutMs: GroupAgentEngineService.TURN_TIMEOUT_MS,
        });

        if (turnModel) {
          actualModelUsed = turnModel;
        }
        const usage = data?.usageMetadata;
        if (usage) {
          const promptTok = Number(usage.promptTokenCount) || 0;
          const candTok =
            (Number(usage.candidatesTokenCount) || 0) + (Number(usage.thoughtsTokenCount) || 0);
          const totalMetaTok = Number(usage.totalTokenCount) || 0;
          totalInputTokens += promptTok;
          totalOutputTokens += candTok > 0 ? candTok : Math.max(0, totalMetaTok - promptTok);
        }

        const candidate = data?.candidates?.[0];
        const parts = candidate?.content?.parts || [];
        const functionCallParts = parts.filter((p: any) => Boolean(p.functionCall));

        if (functionCallParts.length === 0) {
          this.logger.warn(`[GroupAgent v4] LLM returned text without function call on turn ${turnCount}`);
          break;
        }

        const turnToolCalls: any[] = [];
        const currentTurnOutputs: string[] = [];

        for (const fcp of functionCallParts) {
          const { name: toolName, args: toolArgs } = fcp.functionCall;
          this.logger.log(`[GroupAgent v4 Turn ${turnCount}] Requested tool: "${toolName}"`);

          onEvent?.({
            step: 'TOOL_CALL',
            phase: 'AGENT',
            toolName,
            toolArgs,
            message: `Hệ thống thực thi công cụ: ${toolName}`,
            timestamp: Date.now(),
          });

          if (toolName === 'submit_pedagogical_plan') {
            let planPayload = toolArgs || {};

            if (planPayload.content && (planPayload.content.selectedActions || planPayload.content.diagnosis)) {
              planPayload = {
                ...planPayload.content,
                ...planPayload,
                content: {
                  A1: planPayload.content.A1 || planPayload.A1,
                  A2: planPayload.content.A2 || planPayload.A2,
                  A3: planPayload.content.A3 || planPayload.A3,
                  A4: planPayload.content.A4 || planPayload.A4,
                  A5: planPayload.content.A5 || planPayload.A5,
                  A6: planPayload.content.A6 || planPayload.A6,
                },
              };
            }

            submittedPlan = planPayload;
            session.evidence.E5_primaryIssueLocated = true;
            session.evidence.E6_causeCategorized = true;

            this.logger.log(
              `[GroupAgent v4 Turn ${turnCount}] 🎯 LLM finalized Plan: Actions=[${(
                submittedPlan?.selectedActions || []
              ).join(', ')}]`,
            );

            onEvent?.({
              step: 'PLAN_SUBMITTED',
              phase: 'AGENT',
              toolName,
              toolArgs,
              planSummary: submittedPlan?.planSummary,
              strategyLevel: submittedPlan.strategyLevel ?? ladderRec.level,
              selectedActions: submittedPlan?.selectedActions,
              message: `Agent hoàn tất suy luận & điều phối hành động: [${(submittedPlan?.selectedActions || []).join(', ')}]`,
              timestamp: Date.now(),
            });

            toolTrace.push({
              step: turnCount,
              tool: toolName,
              args: { actions: toolArgs?.selectedActions, skill: toolArgs?.targetSkill },
              resultSummary: 'Plan submitted successfully.',
            });
          } else {
            if (this.sessionStore.isDuplicateToolCall(session, toolName, toolArgs)) {
              this.logger.warn(`[GroupAgent v4 Turn ${turnCount}] Duplicate tool call ignored: ${toolName}`);
              turnToolCalls.push({
                tool: toolName,
                args: toolArgs,
                purpose: `Gọi trùng ${toolName}`,
                resultDigest: 'SKIPPED_DUPLICATE: Đã gọi ở lượt trước.',
                durationMs: 0,
                newEvidence: false,
              });
              currentTurnOutputs.push(`[${toolName}]: Công cụ này đã được gọi. Hãy gọi submit_pedagogical_plan ngay.`);
              continue;
            }

            const toolStart = Date.now();
            const toolResult = await this.toolsService.executeTool(toolName, toolArgs, execContext, policy);
            const serializedResult = JSON.stringify(toolResult);
            const resultSummary = serializedResult.slice(0, 280);

            if (toolName === 'get_learner_living_memory' || toolName === 'get_skill_state') {
              session.evidence.E2_skillState = true;
              session.evidence.E3_learnerModel = true;
              session.evidence.E7_issueTracked = true;
            }
            if (toolName === 'get_problem_and_skill_context' || toolName === 'get_submission_detail') {
              session.evidence.E5_primaryIssueLocated = true;
              session.evidence.E6_causeCategorized = true;
            }
            if (toolName === 'inspect_code_diff_and_behavior' || toolName === 'get_attempt_history') {
              session.evidence.E4_previousOutcome = true;
              session.evidence.E5_primaryIssueLocated = true;
            }
            if (toolName === 'find_similar_problem' || toolName === 'get_theory_reference') {
              session.evidence.E8_actionResourcesReady = true;
            }

            turnToolCalls.push({
              tool: toolName,
              args: toolArgs,
              purpose: `Điều tra ngữ cảnh & trạng thái qua ${toolName}`,
              resultDigest: resultSummary,
              fullResult: toolResult,
              durationMs: Date.now() - toolStart,
              newEvidence: !toolResult?.error,
            });

            currentTurnOutputs.push(`[Kết quả ${toolName}]:\n${serializedResult.slice(0, 1600)}`);

            onEvent?.({
              step: 'TOOL_RESULT',
              phase: 'AGENT',
              toolName,
              toolResult,
              resultSummary,
              message: `Công cụ ${toolName} trả về dữ kiện mới.`,
              timestamp: Date.now(),
            });

            toolTrace.push({
              step: turnCount,
              tool: toolName,
              args: toolArgs,
              resultSummary,
            });
          }
        }

        latestToolOutputsText = currentTurnOutputs.join('\n\n');

        const turnEntry: TurnLedgerEntry = {
          turn: turnCount,
          reasoningSummary: `Lượt ${turnCount} thực thi ${functionCallParts.length} công cụ.`,
          hypotheses: [
            {
              id: 'H1',
              statement: `Nguyên nhân dự kiến: ${causeCategory} trên kỹ năng ${targetSkill}`,
              confidence: session.evidence.E5_primaryIssueLocated ? 0.88 : 0.65,
            },
          ],
          toolCalls: turnToolCalls,
        };
        this.sessionStore.recordTurn(session, turnEntry);

        if (submittedPlan) {
          break;
        }
      }
    } catch (llmErr: any) {
      this.logger.warn(`[GroupAgent v4] LLM cycle failed or timed out: ${llmErr.message}`);
      failureReason = llmErr.message;
    }

    const allowedWithChallenge: ActionCode[] = Array.from(
      new Set([...(ladderRec.allowedActions as ActionCode[]), ...(ladderRec.suggestedActions as ActionCode[])]),
    );

    let validated: PlanValidationResult = submittedPlan
      ? this.validator.validate(submittedPlan, {
          allowedActions: allowedWithChallenge,
          maxActions: policy.maxActionsPerEvent || 4,
          revealSolution: policy.revealSolution,
          isAc: snapshot.submission.isAc,
        })
      : {
          isValid: false,
          violations: ['No plan submitted by LLM.'],
          sanitizedActions: [] as SanitizedInterventionItem[],
          diagnosis: '',
          planSummary: '',
          targetSkill,
          rationale: '',
          nextCheckCriteria: '',
          strategyLevel: ladderRec.level,
        };

    let decidedBy: 'GROUP_AGENT_LLM' | 'FALLBACK_RULE' = 'GROUP_AGENT_LLM';

    if (!validated.isValid) {
      this.logger.log(`[GroupAgent v4] Activating Context-Aware Fallback Engine. Violations: ${validated.violations.join('; ')}`);
      decidedBy = 'FALLBACK_RULE';
      onEvent?.({
        step: 'AGENT_FALLBACK',
        phase: 'AGENT',
        message: 'Đồng bộ bộ suy luận tất định theo ngữ cảnh bài tập để đảm bảo SLA.',
        timestamp: Date.now(),
      });
      validated = this.generateFallbackPlan({
        snapshot,
        code,
        ladderRec,
        targetSkill,
      });
    }

    const finalLevel: StrategyLevel = (validated.strategyLevel ?? ladderRec.level) as StrategyLevel;
    const activeActionCodes = validated.sanitizedActions.map((a) => a.actionCode as AgenticActionCode);

    const livingMemorySnapshot: LivingMemoryDto = this.perceptionService.buildLivingMemoryDto(
      snapshot,
      validated.livingMemoryUpdate,
    );

    const finalDecisionsMatrix: ActionDecision[] = this.mergeDecisionsMatrix(
      ladderRec.decisionsMatrix,
      validated.decisionsMatrix,
      activeActionCodes,
    );

    const planSummary =
      validated.planSummary ||
      `Sự kiện ${snapshot.submission.verdict}: Hệ thống kích hoạt [${activeActionCodes.join(', ') || 'L0'}] — ${validated.rationale || ladderRec.rationale}`;

    const resultAssessment: ResultAssessmentDto = validated.resultAssessment || {
      levelBadge: `LEVEL_${finalLevel}` as any,
      observedFacts: `Kết quả ${snapshot.submission.verdict} (${snapshot.submission.passedCases}/${snapshot.submission.totalCases} test cases · ${snapshot.submission.score}/100đ) · Thời gian thực hiện: ${livingMemorySnapshot.behaviorAndPace.observedMetrics.currentDurationFormatted} (Trung bình lịch sử: ${livingMemorySnapshot.behaviorAndPace.observedMetrics.historicalAvgDurationFormatted}).`,
      agentInference: `${livingMemorySnapshot.skillMastery.competencyAnalysis} Phong cách hiện tại: ${livingMemorySnapshot.learningStyle.currentStyle} (Độ tin cậy ${livingMemorySnapshot.learningStyle.confidencePercent}%).`,
      reinforcementNote: ladderRec.whyStrategyChanged,
    };

    const canonicalPrimaryIssueKey = snapshot.submission.isAc
      ? 'ac.verified'
      : inferCanonicalIssueKey({
          verdict: snapshot.submission.verdict,
          compilerLog: snapshot.submission.compilerOrRuntimeLog,
          code,
          problemDescription: snapshot.submission.problemDescription,
          fallbackIssueKey:
            validated.diagnosisReport?.primaryIssueKey ||
            snapshot.submission.errorSignature ||
            causeCategory.toLowerCase(),
        });

    const diagnosisReport: StructuredDiagnosisReport = {
      primaryIssueKey: canonicalPrimaryIssueKey,
      errorType:
        validated.diagnosisReport?.errorType ||
        (snapshot.submission.verdict === 'COMPILATION_ERROR' ? 'COMPILE' : 'LOGIC'),
      causeCategory: validated.diagnosisReport?.causeCategory || causeCategory,
      codeLocationSnippet:
        validated.diagnosisReport?.codeLocationSnippet ||
        (code && code.trim() ? code.slice(0, 260) : '// Mã nguồn bài nộp đang trống'),
      impact: validated.diagnosisReport?.impact || validated.diagnosis,
      whyStrategyChanged:
        validated.diagnosisReport?.whyStrategyChanged || ladderRec.whyStrategyChanged,
      confidence: validated.diagnosisReport?.confidence ?? (decidedBy === 'GROUP_AGENT_LLM' ? 0.92 : 0.85),
    };

    const primaryIssueKey = diagnosisReport.primaryIssueKey;

    const decision = await (this.prisma.pedagogicalDecision as any).create({
      data: {
        studentId,
        groupId,
        problemId,
        skillTag: targetSkill,
        level: finalLevel,
        strategyLevel: finalLevel,
        signalProfile: snapshot.submission.isAc ? 'AC_IMPROVED' : 'ERROR_INTERVENTION',
        evidenceJson: JSON.stringify({
          submissionId,
          problemId,
          problemTitle: snapshot.submission.problemTitle,
          verdict: snapshot.submission.verdict,
          score: snapshot.submission.score,
          passedCases: snapshot.submission.passedCases,
          totalCases: snapshot.submission.totalCases,
          durationSeconds: snapshot.behavior.durationSeconds,
          consecutiveFailures: snapshot.behavior.consecutiveFailuresOnProblem,
          masteryBefore: livingMemorySnapshot.skillMastery.masteryBefore,
          masteryPercent: livingMemorySnapshot.skillMastery.masteryAfter,
          deltaMastery: livingMemorySnapshot.skillMastery.deltaMastery,
          riskBefore: livingMemorySnapshot.skillMastery.riskBefore,
          riskScore: livingMemorySnapshot.skillMastery.riskAfter,
          deltaRisk: livingMemorySnapshot.skillMastery.deltaRisk,
          allowedActions: ladderRec.allowedActions,
          planSummary,
          resultAssessment,
          diagnosisReport,
          memoryVersion: livingMemorySnapshot.version,
          memorySnapshot: livingMemorySnapshot,
          decisionsMatrix: finalDecisionsMatrix,
          tokenUsage: {
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            totalTokens: totalInputTokens + totalOutputTokens,
          },
        }),
        diagnosis: validated.diagnosis,
        diagnosisJson: JSON.stringify(diagnosisReport),
        issueKeysJson: JSON.stringify([primaryIssueKey]),
        planSummary,
        confidence: diagnosisReport.confidence,
        allowedActionsJson: JSON.stringify(ladderRec.allowedActions),
        actionsJson: JSON.stringify(activeActionCodes),
        rationale: validated.rationale,
        goal: validated.nextCheckCriteria,
        reassessCriteria: validated.nextCheckCriteria,
        decidedBy,
        llmModel: decidedBy === 'GROUP_AGENT_LLM' ? actualModelUsed : 'context-aware-rule-v4',
        status: 'ACTIVE',
        toolTraceJson: JSON.stringify(toolTrace),
        policyVersion: 'v4.0-agentic-companion',
        correlationId,
      },
    });

    await this.upsertSingleLivingMemory({
      groupId,
      studentId,
      submissionId,
      livingMemory: livingMemorySnapshot,
      planSummary,
    });

    try {
      const existingIssue = await (this.prisma as any).learnerIssue.findUnique({
        where: {
          groupId_studentId_issueKey: {
            groupId,
            studentId,
            issueKey: primaryIssueKey,
          },
        },
      });

      const historyEntry = {
        at: new Date().toISOString(),
        decisionId: decision.id,
        submissionId,
        problemId,
        level: finalLevel,
        actions: activeActionCodes,
        verdict: snapshot.submission.verdict,
      };

      if (existingIssue) {
        let prevHistory: any[] = [];
        try {
          prevHistory = JSON.parse(existingIssue.historyJson || '[]');
        } catch {}
        prevHistory.push(historyEntry);

        await (this.prisma as any).learnerIssue.update({
          where: { id: existingIssue.id },
          data: {
            occurrences: (existingIssue.occurrences || 1) + 1,
            strategyLevel: finalLevel,
            errorSignature: snapshot.submission.errorSignature || snapshot.submission.verdict,
            errorType: diagnosisReport.errorType,
            causeCategory: diagnosisReport.causeCategory,
            status: snapshot.submission.isAc ? 'RESOLVED' : 'RECURRED',
            lastProblemId: problemId,
            lastDecisionId: decision.id,
            resolvedAt: snapshot.submission.isAc ? new Date() : null,
            lastSeenAt: new Date(),
            historyJson: JSON.stringify(prevHistory.slice(-20)),
          },
        });
      } else if (!snapshot.submission.isAc) {
        await (this.prisma as any).learnerIssue.create({
          data: {
            groupId,
            studentId,
            skillTag: targetSkill,
            issueKey: primaryIssueKey,
            errorSignature: snapshot.submission.errorSignature || snapshot.submission.verdict,
            errorType: diagnosisReport.errorType,
            concept: targetSkill,
            causeCategory: diagnosisReport.causeCategory,
            status: 'OPEN',
            strategyLevel: finalLevel,
            occurrences: 1,
            lastProblemId: problemId,
            lastDecisionId: decision.id,
            firstSeenAt: new Date(),
            lastSeenAt: new Date(),
            historyJson: JSON.stringify([historyEntry]),
          },
        });
      }
    } catch (issueErr: any) {
      this.logger.warn(`Failed to update learner issue tracker: ${issueErr.message}`);
    }

    let actionApprovalFlags: Record<string, boolean> = {};
    if (policy.actionApprovalFlagsJson) {
      try {
        actionApprovalFlags = JSON.parse(policy.actionApprovalFlagsJson);
      } catch {}
    }

    const savedInterventions: Array<{ id: string; actionCode: ActionCode; status: string; content: any }> = [];

    for (const actionItem of validated.sanitizedActions) {
      let actionStatus = 'DELIVERED';
      if (policy.operatingMode === 'PROPOSAL_ONLY') {
        actionStatus = 'PROPOSED';
      } else if (policy.operatingMode === 'REQUIRE_APPROVAL' || policy.requireApproval) {
        actionStatus = 'PENDING_APPROVAL';
      } else if (actionApprovalFlags[actionItem.actionCode] === true) {
        actionStatus = 'PENDING_APPROVAL';
      }

      const initialLifecycle = {
        lifecycleStatus: 'pending',
        currentStepIndex: 0,
        attemptsCount: 0,
        socraticAnswers: {},
        updatedAt: new Date().toISOString(),
      };

      const intervention = await (this.prisma as any).groupAgentIntervention.create({
        data: {
          decisionId: decision.id,
          groupId,
          studentId,
          skillTag: targetSkill,
          actionCode: actionItem.actionCode.slice(0, 4),
          contentJson: JSON.stringify(actionItem.clientContent),
          status: actionStatus,
          responseJson: JSON.stringify(initialLifecycle),
          quizAnswerKeyJson: actionItem.serverAnswerKey ? JSON.stringify(actionItem.serverAnswerKey) : null,
        },
      });

      savedInterventions.push({
        id: intervention.id,
        actionCode: actionItem.actionCode,
        status: actionStatus,
        content: actionItem.clientContent,
      });
    }

    try {
      await (this.prisma as any).agentSessionLog.create({
        data: {
          id: session.sessionId,
          groupId,
          studentId,
          submissionId,
          decisionId: decision.id,
          turns: turnCount,
          toolCalls: session.budget.toolCallsCount,
          stopReason: session.stopReason || 'COMPLETED',
          sufficiency: session.sufficiency,
          sessionJson: JSON.stringify({
            goal: session.goal,
            evidence: session.evidence,
            turns: session.turns,
            decidedBy,
          }),
          durationMs: Date.now() - startedAt,
        },
      });
    } catch (logErr: any) {
      this.logger.warn(`Failed to save AgentSessionLog: ${logErr.message}`);
    }

    this.logger.log(
      `✅ [GroupAgent v4] Saved LearningEvent=${decision.id} (Level L${finalLevel}) with ${savedInterventions.length} active activities (${decidedBy})`,
    );

    onEvent?.({
      step: 'DECISION_FINALIZED',
      phase: 'AGENT',
      message: `Agent đã cập nhật Living Memory (v${livingMemorySnapshot.version}) và ban hành quyết định: [${savedInterventions
        .map((i) => i.actionCode)
        .join(', ')}]`,
      decisionId: decision.id,
      strategyLevel: finalLevel,
      planSummary,
      selectedActions: savedInterventions.map((i) => i.actionCode),
      interventions: savedInterventions,
      timestamp: Date.now(),
    });

    onEvent?.({
      step: 'AGENT_COMPLETED',
      phase: 'AGENT',
      message: 'Chu trình AI Agent Sư phạm hoàn tất thành công.',
      decisionId: decision.id,
      strategyLevel: finalLevel,
      selectedActions: savedInterventions.map((i) => i.actionCode),
      interventions: savedInterventions,
      timestamp: Date.now(),
    });

    return {
      executed: true,
      decisionId: decision.id,
      correlationId,
      decidedBy,
      strategyLevel: finalLevel,
      planSummary,
      selectedActions: savedInterventions.map((i) => i.actionCode),
      interventions: savedInterventions,
      toolIterations: turnCount,
      durationMs: Date.now() - startedAt,
      fallbackReason: failureReason,
    };
  }

  private mergeDecisionsMatrix(
    defaultMatrix: ActionDecision[],
    llmMatrix: ActionDecision[] | undefined,
    activeCodes: AgenticActionCode[],
  ): ActionDecision[] {
    const allCodes: AgenticActionCode[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
    const nowIso = new Date().toISOString();

    return allCodes.map((code) => {
      const fromLlm = llmMatrix?.find((m) => m.actionId === code);
      const fromDefault = defaultMatrix.find((m) => m.actionId === code);
      const isActuallyActive = activeCodes.includes(code);

      if (isActuallyActive) {
        return {
          actionId: code,
          title: ACTION_TITLES[code],
          status: 'active',
          reason:
            fromLlm?.reason ||
            fromDefault?.reason ||
            'Được kích hoạt trong sự kiện hiện tại để hỗ trợ trực tiếp cho bạn.',
          triggerConditions:
            fromLlm?.triggerConditions && fromLlm.triggerConditions.length > 0
              ? fromLlm.triggerConditions
              : fromDefault?.triggerConditions || ['Kích hoạt tại sự kiện nộp bài hiện tại'],
          activatedAt: nowIso,
        };
      }

      const status =
        fromLlm?.status === 'deferred' || fromDefault?.status === 'deferred' ? 'deferred' : 'not_selected';

      return {
        actionId: code,
        title: ACTION_TITLES[code],
        status,
        reason:
          fromLlm?.reason ||
          fromDefault?.reason ||
          'Chưa cần kích hoạt ở bước hiện tại theo nguyên tắc hỗ trợ tăng dần.',
        triggerConditions:
          fromLlm?.triggerConditions && fromLlm.triggerConditions.length > 0
            ? fromLlm.triggerConditions
            : fromDefault?.triggerConditions || [],
      };
    });
  }

  private async upsertSingleLivingMemory(params: {
    groupId: string;
    studentId: string;
    submissionId: string;
    livingMemory: LivingMemoryDto;
    planSummary: string;
  }) {
    const { groupId, studentId, submissionId, livingMemory, planSummary } = params;
    try {
      const existing = await (this.prisma as any).groupStudentEvaluation.findUnique({
        where: { groupId_studentId: { groupId, studentId } },
      });

      let existingEvalObj: any = {};
      if (existing?.evaluationJson) {
        try {
          existingEvalObj = JSON.parse(existing.evaluationJson);
        } catch {}
      }

      const mergedEvalObj = {
        ...existingEvalObj,
        overallSummary: existingEvalObj.overallSummary || livingMemory.skillMastery.competencyAnalysis,
        livingMemory,
        learnerModeling: {
          currentCompetency: {
             ...(existingEvalObj?.learnerModeling?.currentCompetency || {}),
            summary: livingMemory.skillMastery.competencyAnalysis,
            masteryLevel:
              livingMemory.skillMastery.masteryAfter >= 80
                ? 'XUAT_SAC'
                : livingMemory.skillMastery.masteryAfter >= 65
                  ? 'KHA'
                  : livingMemory.skillMastery.masteryAfter >= 50
                    ? 'TRUNG_BINH'
                    : 'CAN_CO_GANG',
            masteryLevelLabel:
              livingMemory.skillMastery.masteryAfter >= 80
                ? 'Xuất sắc'
                : livingMemory.skillMastery.masteryAfter >= 65
                  ? 'Khá'
                  : livingMemory.skillMastery.masteryAfter >= 50
                    ? 'Trung bình'
                    : 'Cần cố gắng',
            averageMastery: livingMemory.skillMastery.masteryAfter,
            averageRisk: livingMemory.skillMastery.riskAfter,
            strongestSkill: livingMemory.skillMastery.skillTag,
            highestRiskSkill: livingMemory.skillMastery.skillTag,
            analysis: livingMemory.skillMastery.competencyAnalysis,
          },
          learningStyle: {
            ...(existingEvalObj?.learnerModeling?.learningStyle || {}),
            styleName: livingMemory.learningStyle.currentStyle,
            styleDescription: livingMemory.learningStyle.trendDescription,
            submissionHabit: livingMemory.learningStyle.historicalEvidence[0] || '',
            debuggingBehavior: livingMemory.learningStyle.historicalEvidence[1] || '',
          },
          behaviorAndPace: {
            ...(existingEvalObj?.learnerModeling?.behaviorAndPace || {}),
            learningPace: 'ON_DINH',
            learningPaceLabel: 'Đã đồng bộ Telemetry',
            timeAllocationAnalysis: livingMemory.behaviorAndPace.agentInference,
            avgTimePerSubmissionFormatted:
              livingMemory.behaviorAndPace.observedMetrics.historicalAvgDurationFormatted,
            practiceRhythm: `${livingMemory.behaviorAndPace.observedMetrics.submissionsPerDayAvg} bài/ngày`,
            frequentErrorsAnalysis: planSummary,
          },
        },
        latestChange: planSummary,
      };

      const nextVersion = (existing?.version || 0) + 1;
      const processedSubs = livingMemory.syncedHistoricalCount + 1;

      await (this.prisma as any).groupStudentEvaluation.upsert({
        where: { groupId_studentId: { groupId, studentId } },
        create: {
          groupId,
          studentId,
          evaluationJson: JSON.stringify(mergedEvalObj),
          version: 1,
          processedSubmissions: processedSubs,
          lastSubmissionId: submissionId,
          lastSubmissionAt: new Date(),
          lastUpdateMode: 'INCREMENTAL',
          lastEventJson: JSON.stringify({ submissionId, planSummary }),
          status: 'IDLE',
          llmModel: 'agent-living-memory-v4',
        },
        update: {
          evaluationJson: JSON.stringify(mergedEvalObj),
          version: nextVersion,
          processedSubmissions: processedSubs,
          lastSubmissionId: submissionId,
          lastSubmissionAt: new Date(),
          lastUpdateMode: 'INCREMENTAL',
          lastEventJson: JSON.stringify({ submissionId, planSummary }),
          status: 'IDLE',
        },
      });
    } catch (err: any) {
      this.logger.warn(`Failed to upsert single LivingMemory in GroupStudentEvaluation: ${err.message}`);
    }
  }

  private generateFallbackPlan(params: {
    snapshot: LearningSnapshot;
    code: string;
    ladderRec: StrategyLadderRecommendation;
    targetSkill: string;
  }): PlanValidationResult {
    const { snapshot, code, ladderRec, targetSkill } = params;
    const sanitizedActions: SanitizedInterventionItem[] = [];
    const isAc = snapshot.submission.isAc;
    const isBlank = snapshot.submission.isBlankOrTemplateCode;
    const problemTitle = snapshot.submission.problemTitle;
    const finalLevel: StrategyLevel = ladderRec.level;
    const activeSet = ladderRec.suggestedActions;

    const livingMemory = this.perceptionService.buildLivingMemoryDto(snapshot);

    for (const act of activeSet) {
      if (act === 'A1') {
        const hintMsg = isBlank
          ? `Trên bài tập "${problemTitle}" (Kỹ năng: ${targetSkill}), mã nguồn của bạn đang để trống. Bạn hãy bắt đầu bằng việc khai báo thư viện <iostream>, viết khung hàm int main() và đọc các biến đầu vào theo đúng mô tả đề bài.`
          : `Trên bài tập "${problemTitle}", chương trình đang dừng ở kết quả ${snapshot.submission.verdict} (${snapshot.submission.passedCases}/${snapshot.submission.totalCases} test cases). ${snapshot.submission.firstFailureDetail ? `Chi tiết kiểm thử: ${snapshot.submission.firstFailureDetail}.` : 'Bạn hãy rà soát lại biểu thức điều kiện và kiểu dữ liệu của biến lưu kết quả.'}`;

        sanitizedActions.push({
          actionCode: 'A1',
          clientContent: {
            hint: hintMsg,
            message: hintMsg,
            targetLines: isBlank ? 'Toàn bộ khung chương trình' : 'Vùng xử lý điều kiện & xuất kết quả',
          },
        });
      }

      if (act === 'A2') {
        sanitizedActions.push({
          actionCode: 'A2',
          clientContent: {
            concept: `Kiến thức cốt lõi kỹ năng "${targetSkill}" áp dụng cho bài "${problemTitle}"`,
            explanation: `Để giải quyết chính xác các bài toán thuộc kỹ năng "${targetSkill}" như "${problemTitle}", chương trình cần đảm bảo 3 yếu tố: (1) Đọc đúng định dạng và kiểu dữ liệu đầu vào tránh tràn số; (2) Thiết lập đúng biểu thức điều kiện / vòng lặp bao phủ cả các giá trị biên (0, số âm, giá trị cực đại); (3) Xuất kết quả khớp chính xác định dạng yêu cầu của đề bài.`,
            compilerMechanics:
              snapshot.submission.verdict === 'COMPILATION_ERROR'
                ? `Trình biên dịch và liên kết (Compiler & Linker) kiểm tra chặt chẽ cú pháp, kiểu dữ liệu và điểm khởi đầu int main(). Chi tiết log hiện tại: ${snapshot.submission.errorSignature || 'Lỗi cú pháp biên dịch'}.`
                : `Trong quá trình chấm tự động (Judge Runtime), chương trình được kiểm thử qua ${snapshot.submission.totalCases} bộ test độc lập bao gồm cả các trường hợp biên đặc biệt.`,
            syntaxAnatomy: `#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // 1. Khai báo biến đúng phạm vi dữ liệu\n    // 2. Xử lý logic kỹ năng: ${targetSkill}\n    // 3. In kết quả chuẩn định dạng\n    return 0;\n}`,
            commonPitfalls: `Quên kiểm tra trường hợp biên (như giá trị bằng 0 hoặc số âm), dùng kiểu int khi dữ liệu vượt quá 2*10^9, hoặc in dư chuỗi văn bản không có trong yêu cầu đề bài.`,
            example: `// Minh họa kiểm tra điều kiện an toàn trong C++\nlong long n;\nif (cin >> n) {\n    // Áp dụng quy tắc của bài "${problemTitle}"\n}`,
          },
        });
      }

      if (act === 'A3') {
        const socraticQuestions = isAc
          ? [
              `Trong giải pháp vừa đạt AC cho bài "${problemTitle}", câu lệnh hoặc điều kiện nào đóng vai trò quyết định giúp chương trình xử lý đúng các trường hợp biên?`,
              `Nếu giới hạn dữ liệu đầu vào của bài "${problemTitle}" tăng lên gấp 1000 lần (ví dụ 10^12), kiểu dữ liệu và thuật toán hiện tại của bạn có còn đảm bảo không bị tràn số hoặc quá thời gian (TLE) không?`,
            ]
          : isBlank
            ? [
                `Đối với bài toán "${problemTitle}", dữ liệu đầu vào (Input) gồm những biến nào và thuộc kiểu dữ liệu gì?`,
                `Điều kiện hoặc công thức cốt lõi cần viết bên trong hàm main() để biến đổi Input thành Output của bài "${problemTitle}" là gì?`,
              ]
            : [
                `Khi thử nghiệm đoạn code hiện tại của bạn cho bài "${problemTitle}" với giá trị biên nhỏ nhất (hoặc bằng 0 / số âm), chương trình sẽ đi vào nhánh lệnh nào?`,
                `So với yêu cầu của kỹ năng "${targetSkill}", kết quả đầu ra tại bộ test bị sai khác với kỳ vọng ở điểm nào?`,
                `Bạn cần điều chỉnh điều kiện nào trong code để xử lý triệt để trường hợp trên mà không làm ảnh hưởng tới ${snapshot.submission.passedCases} test case đã đúng?`,
              ];

        sanitizedActions.push({
          actionCode: 'A3',
          clientContent: {
            questions: socraticQuestions,
          },
        });
      }

      if (act === 'A4') {
        sanitizedActions.push({
          actionCode: 'A4',
          clientContent: {
            reflectionPrompt: `Sau khi phân tích bài "${problemTitle}" (Kỹ năng: ${targetSkill}), bạn rút ra nguyên tắc kiểm tra nào trước khi nộp bài tiếp theo?`,
            items: [
              {
                id: 'q_1',
                question: `Khi giải bài toán "${problemTitle}" thuộc kỹ năng "${targetSkill}", bước kiểm tra nào giúp phòng tránh lỗi sai kết quả ở các test case ẩn (Edge Cases)?`,
                options: [
                  'Kiểm tra kỹ miền giá trị biên (0, số âm, giá trị lớn nhất) và kiểu dữ liệu trước khi nộp',
                  'Chỉ cần thử với 1 ví dụ mẫu duy nhất trong đề bài là đủ',
                  'Bỏ qua việc khởi tạo giá trị ban đầu cho các biến tính toán',
                  'Không cần quan tâm đến định dạng xuống dòng hoặc khoảng trắng của kết quả',
                ],
              },
              {
                id: 'q_2',
                question: `Nếu chương trình gặp kết quả ${snapshot.submission.verdict} trên kỹ năng "${targetSkill}", cách tiếp cận gỡ lỗi nào hiệu quả và bền vững nhất?`,
                options: [
                  'Phân tích log lỗi / tự tạo test case nhỏ để truy vết giá trị biến qua từng dòng lệnh',
                  'Sửa ngẫu nhiên các dấu toán tử và bấm nộp liên tục để thử vận may',
                  'Xóa toàn bộ code mà không tìm hiểu nguyên nhân gây lỗi',
                  'Thay đổi tên biến nhưng giữ nguyên logic sai ban đầu',
                ],
              },
            ],
          },
          serverAnswerKey: {
            items: [
              {
                questionId: 'q_1',
                answerIndex: 0,
                explanation: `Các bộ test ẩn luôn kiểm tra miền giá trị biên (0, số âm, cực đại). Việc kiểm tra biên và kiểu dữ liệu giúp đảm bảo giải pháp cho bài "${problemTitle}" chính xác tuyệt đối.`,
              },
              {
                questionId: 'q_2',
                answerIndex: 0,
                explanation: `Truy vết giá trị biến với test case nhỏ giúp bạn định vị chính xác dòng lệnh gây lỗi thay vì thử-sai cảm tính.`,
              },
            ],
          },
        });
      }

      if (act === 'A5') {
        sanitizedActions.push({
          actionCode: 'A5',
          clientContent: {
            similarProblemTitle: `Bài toán tương tự cơ bản (Kỹ năng: ${targetSkill})`,
            walkthroughExplanation: `Để giúp bạn tháo gỡ vướng mắc trên bài "${problemTitle}", hãy quan sát cách giải quyết một bài toán tương tự dễ hơn cùng kỹ năng "${targetSkill}":\n- Bước 1: Đọc dữ liệu đầu vào vào biến có kiểu dữ liệu đủ lớn (long long).\n- Bước 2: Kiểm tra điều kiện phân nhánh rõ ràng, xử lý riêng trường hợp đặc biệt nếu có.\n- Bước 3: Xuất kết quả chuẩn xác và kết thúc hàm main() bằng return 0;.`,
            annotatedCode: `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Bước 1: Đọc dữ liệu đầu vào an toàn\n    long long x;\n    if (!(cin >> x)) return 0;\n\n    // Bước 2: Kiểm tra điều kiện cốt lõi (minh họa kỹ năng ${targetSkill})\n    if (x % 2 == 0) {\n        cout << "EVEN\\n";\n    } else {\n        cout << "ODD\\n";\n    }\n    return 0;\n}`,
          },
        });
      }

      if (act === 'A6') {
        sanitizedActions.push({
          actionCode: 'A6',
          clientContent: {
            challengeTitle: `Thử thách Tối ưu hóa & Mở rộng: "${problemTitle}"`,
            scenarioDescription: `Bạn đã giải quyết thành công bài "${problemTitle}" ở mức tiêu chuẩn. Giả sử bây giờ đề bài yêu cầu xử lý Q = 10^5 truy vấn liên tiếp trong giới hạn thời gian 1.0 giây trên cùng kỹ năng "${targetSkill}".`,
            complexityQuestion: `Độ phức tạp thời gian và bộ nhớ của thuật toán bạn vừa nộp là bao nhiêu? Làm thế nào để tối ưu hóa tốc độ nhập xuất và giảm số phép toán dư thừa cho mỗi truy vấn?`,
            edgeCasePrompt: `Hãy xác định 2 bộ dữ liệu đầu vào cực hạn (Extreme Test Cases) có thể làm các lời giải thông thường của bài "${problemTitle}" bị sai hoặc tràn số.`,
            starterHint: `Sử dụng ios::sync_with_stdio(false); cin.tie(nullptr); và tiền xử lý (hoặc công thức O(1)) thay vì tính toán lặp lại.`,
          },
        });
      }
    }

    const canonicalFallbackIssueKey = isAc
      ? 'ac.verified'
      : inferCanonicalIssueKey({
          verdict: snapshot.submission.verdict,
          compilerLog: snapshot.submission.compilerOrRuntimeLog,
          code,
          problemDescription: snapshot.submission.problemDescription,
          fallbackIssueKey: snapshot.submission.errorSignature,
        });

    const priorTraj = snapshot.priorTrajectory;
    const priorContinuityNote =
      !isAc && priorTraj
        ? priorTraj.hadPriorAcOnProblem
          ? ` [Đối chiếu lịch sử: Bạn đã từng đạt AC trên bài này, nhưng đang gặp lỗi ${priorTraj.consecutiveFailuresAfterAc} lần nộp liên tiếp sau lần AC${priorTraj.sameErrorStreakCount >= 2 ? ` (lặp lại lỗi "${canonicalFallbackIssueKey}" ${priorTraj.sameErrorStreakCount} lần liên tiếp)` : ''}.]`
          : priorTraj.sameErrorStreakCount >= 2
            ? ` [Đối chiếu lịch sử: Lỗi "${canonicalFallbackIssueKey}" đang lặp lại ${priorTraj.sameErrorStreakCount} lần liên tiếp (tổng lần thứ #${priorTraj.totalOccurrencesOfCurrentError} trên bài này), chưa được khắc phục so với nhận xét phiên liền trước.]`
            : ''
        : '';

    const diagnosis = isAc
      ? `Bạn đã hoàn thành chính xác ${snapshot.submission.passedCases}/${snapshot.submission.totalCases} bộ kiểm thử của bài "${problemTitle}" (Kỹ năng: ${targetSkill}).`
      : isBlank
        ? `Bài nộp hiện tại cho bài "${problemTitle}" vẫn đang để trống hoặc chỉ chứa comment mẫu bên trong chương trình.${priorContinuityNote}`
        : `Chương trình cho bài "${problemTitle}" đạt ${snapshot.submission.passedCases}/${snapshot.submission.totalCases} test cases (Kết quả: ${snapshot.submission.verdict}). ${snapshot.submission.firstFailureDetail || 'Cần kiểm tra lại điều kiện xử lý và cấu trúc chương trình.'}${priorContinuityNote}`;

    const planSummary = `Sự kiện ${snapshot.submission.verdict} trên bài "${problemTitle}": Kích hoạt [${activeSet.join(', ') || 'L0'}] — ${ladderRec.rationale}`;

    return {
      isValid: true,
      violations: [],
      sanitizedActions,
      diagnosis,
      planSummary,
      targetSkill,
      rationale: ladderRec.rationale,
      nextCheckCriteria: isAc
        ? 'Hoàn thành câu hỏi xác minh / thử thách nâng cao để khẳng định mức độ làm chủ kỹ năng.'
        : `Khắc phục lỗi ${snapshot.submission.verdict} (${canonicalFallbackIssueKey}) và vượt qua toàn bộ ${snapshot.submission.totalCases} bộ kiểm thử của bài "${problemTitle}".`,
      strategyLevel: finalLevel,
      resultAssessment: {
        levelBadge: `LEVEL_${finalLevel}` as any,
        observedFacts: `Kết quả ${snapshot.submission.verdict} (${snapshot.submission.passedCases}/${snapshot.submission.totalCases} tests · ${snapshot.submission.score}/100đ) · Thời gian: ${livingMemory.behaviorAndPace.observedMetrics.currentDurationFormatted}.`,
        agentInference: livingMemory.skillMastery.competencyAnalysis,
        reinforcementNote: ladderRec.whyStrategyChanged,
      },
      diagnosisReport: {
        primaryIssueKey: canonicalFallbackIssueKey,
        errorType: snapshot.submission.verdict === 'COMPILATION_ERROR' ? 'COMPILE' : 'LOGIC',
        causeCategory: isBlank ? 'CARELESS' : 'LOGIC_ERROR',
        codeLocationSnippet: code && code.trim() ? code.slice(0, 260) : '// Mã nguồn bài nộp đang trống',
        impact: diagnosis,
        whyStrategyChanged: priorContinuityNote
          ? `${ladderRec.whyStrategyChanged} ${priorContinuityNote.trim()}`
          : ladderRec.whyStrategyChanged,
        confidence: 0.9,
      },
      decisionsMatrix: ladderRec.decisionsMatrix,
    };
  }
}
