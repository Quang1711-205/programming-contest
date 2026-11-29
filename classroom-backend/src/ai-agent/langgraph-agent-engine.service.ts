import { Injectable, Logger } from '@nestjs/common';
import { DktEngineService, DktEvaluationResult } from './dkt-engine.service';
import { LightGbmPredictorService, LightGbmPredictionResult } from './lightgbm-predictor.service';
import { RecommendationEngineService, RecommendedProblemItem } from './recommendation-engine.service';
import { AiRoadmapToolsService, RoadmapToolExecutionResult } from './ai-roadmap-tools.service';

import { PrismaService } from '../database/prisma.service';

export interface LangGraphAgentState {
  studentId: string;
  subjectId: string;
  lessonId: string;
  problemId: string;
  code: string;
  isCorrect: boolean;
  consecutiveFailures: number;
  watchedVideoPercent: number;
  
  dktResult?: DktEvaluationResult;
  lightgbmResult?: LightGbmPredictionResult;
  recommendedProblems?: RecommendedProblemItem[];
  toolExecutionResult?: RoadmapToolExecutionResult;
  agentDecisionLog: string[];
  executedAt: string;
}

@Injectable()
export class LangGraphAgentEngineService {
  private readonly logger = new Logger(LangGraphAgentEngineService.name);

  constructor(
    private readonly dktEngine: DktEngineService,
    private readonly lightgbmPredictor: LightGbmPredictorService,
    private readonly recommendationEngine: RecommendationEngineService,
    private readonly roadmapTools: AiRoadmapToolsService,
    private readonly prisma: PrismaService,
  ) {}

  async runAgentStateGraphLoop(
    initialPayload: {
      studentId: string;
      subjectId: string;
      lessonId: string;
      problemId: string;
      code: string;
      isCorrect: boolean;
      consecutiveFailures: number;
      watchedVideoPercent: number;
      skillTag?: string;
    },
  ): Promise<LangGraphAgentState> {
    const {
      studentId,
      subjectId,
      lessonId,
      problemId,
      code,
      isCorrect,
      consecutiveFailures = 1,
      watchedVideoPercent = 0.85,
      skillTag = 'Loop programming',
    } = initialPayload;

    const decisionLogs: string[] = [];
    decisionLogs.push(`[LangGraph Node 1: Init] Agent state initialized for Student ${studentId} on Skill "${skillTag}".`);

    const dktResult = await this.dktEngine.updateSkillMastery(
      studentId,
      subjectId,
      skillTag,
      isCorrect,
    );
    decisionLogs.push(`[LangGraph Node 2: DKT Engine] Skill "${skillTag}" updated: ${dktResult.previousMasteryPercent}% -> ${dktResult.updatedMasteryPercent}%.`);

    const lightgbmResult = this.lightgbmPredictor.predict({
      watchedVideoPercent,
      consecutiveFailures,
      dktMasteryScore: dktResult.updatedMasteryPercent / 100.0,
      avgTimePerAttemptSec: 120,
      errorSeverity: isCorrect ? 0.0 : 0.8,
    });
    decisionLogs.push(`[LangGraph Node 3: LightGBM] P(AC)=${lightgbmResult.pSuccess}%, DropoutRisk=${lightgbmResult.dropoutRisk}%, Intervene=${lightgbmResult.shouldIntervene}.`);

    try {
      await this.prisma.studentTelemetryPrediction.upsert({
        where: { studentId_subjectId: { studentId, subjectId } },
        create: {
          studentId,
          subjectId,
          weakestSkillTitle: skillTag,
          masteryPercent: dktResult.updatedMasteryPercent,
          dropoutRisk: lightgbmResult.dropoutRisk,
          pSuccess: lightgbmResult.pSuccess,
          shouldIntervene: lightgbmResult.shouldIntervene,
          featureImportanceJson: JSON.stringify(lightgbmResult.featureImportance),
          treeDecisionPathJson: JSON.stringify(lightgbmResult.treeDecisionPath),
        },
        update: {
          weakestSkillTitle: skillTag,
          masteryPercent: dktResult.updatedMasteryPercent,
          dropoutRisk: lightgbmResult.dropoutRisk,
          pSuccess: lightgbmResult.pSuccess,
          shouldIntervene: lightgbmResult.shouldIntervene,
          featureImportanceJson: JSON.stringify(lightgbmResult.featureImportance),
          treeDecisionPathJson: JSON.stringify(lightgbmResult.treeDecisionPath),
        },
      });
    } catch (e: any) {
      this.logger.warn(`Failed to persist telemetry prediction: ${e?.message}`);
    }

    let recommendedProblems: RecommendedProblemItem[] = [];
    if (!isCorrect || lightgbmResult.shouldIntervene) {
      recommendedProblems = await this.recommendationEngine.recommendPracticeProblems(
        studentId,
        subjectId,
        skillTag,
        3,
      );
      decisionLogs.push(`[LangGraph Node 4: Recommendation Engine] Fetched ${recommendedProblems.length} unique practice problems matching skill "${skillTag}".`);
    }

    let toolExecutionResult: RoadmapToolExecutionResult | undefined = undefined;

    const dktMasteryPercent = dktResult?.updatedMasteryPercent ?? 100;
    const isWeakMastery = dktMasteryPercent < 50;

    const isTier2OrAbove =
      lightgbmResult.interventionTier === 'TIER_2_REMEDIAL' ||
      lightgbmResult.interventionTier === 'TIER_3_ROADMAP_RESTRUCTURE' ||
      consecutiveFailures >= 1 ||
      isWeakMastery;

    let isRemedialAllowed = true;
    try {
      const toolConfig = await (this.prisma as any).subjectToolConfig.findUnique({
        where: { subjectId },
      });
      const override = await (this.prisma as any).subjectStudentToolOverride.findUnique({
        where: { subjectId_studentId: { subjectId, studentId } },
      });
      isRemedialAllowed = override?.remedialProblems ?? toolConfig?.remedialProblems ?? true;
    } catch (e) {}

    if (!isRemedialAllowed) {
      decisionLogs.push(`[LangGraph Node 5: Feature Flags] Công cụ 'remedialProblems' (Bài Tập Bổ Trợ Cá Nhân Hóa) đang bị Giảng viên TẮT. Bỏ qua can thiệp chèn bài bổ trợ vào lộ trình.`);
    }

    if (!isCorrect && isTier2OrAbove && isRemedialAllowed) {
      if (recommendedProblems.length > 0) {
        for (const candidate of recommendedProblems) {
          const res = await this.roadmapTools.addProblemToRoadmap({
            studentId,
            lessonId,
            problemId: candidate.id,
            skillTag,
            reason: `[Chính sách Can thiệp ${lightgbmResult.interventionTier}] Học sinh làm sai ${consecutiveFailures} lần liên tiếp ở bài tập ${skillTag}. Rủi ro nản chí: ${lightgbmResult.dropoutRisk}%.`,
          });

          if (res.success && !res.executionLog?.includes('đã có sẵn')) {
            toolExecutionResult = res;
            decisionLogs.push(`[LangGraph Node 5: Tool Calling CRUD] Invoked function 'add_problem_to_roadmap' (${lightgbmResult.interventionTier}) -> New Problem ${candidate.title} (${candidate.id}) added to Lesson ${lessonId}.`);
            break;
          }
        }
      }

      if (!toolExecutionResult) {
        toolExecutionResult = await this.roadmapTools.insertRemedialNodeToRoadmap({
          studentId,
          lessonId,
          subjectId,
          weakSkillTag: skillTag,
          mistakeAnalysis: `[Chính sách Can thiệp ${lightgbmResult.interventionTier}] Sinh viên gặp trở ngại kỹ năng ${skillTag}. Hệ thống chèn gói ôn tập bổ trợ vi mô.`,
        });
        decisionLogs.push(`[LangGraph Node 5: Tool Calling CRUD] Invoked function 'insert_remedial_node_to_roadmap' -> Remedial Node ${toolExecutionResult.remedialNodeId} created.`);
      }
    } else if (!isCorrect && lightgbmResult.interventionTier === 'TIER_1_NUDGE') {
      decisionLogs.push(`[LangGraph Node 5: Tier 1 Nudge] LightGBM phát hiện ma sát sớm (Tier 1 Nudge: ${lightgbmResult.dropoutRisk}%). Giữ nguyên lộ trình học; cấp gợi ý scaffolding vi mô.`);
    } else {
      decisionLogs.push(`[LangGraph Node 5: Normal Flow] Trạng thái học tập ổn định, không can thiệp lộ trình bài học.`);
    }

    this.logger.log(`[LangGraph Agent Engine] State graph loop completed for Student ${studentId}.`);

    return {
      studentId,
      subjectId,
      lessonId,
      problemId,
      code,
      isCorrect,
      consecutiveFailures,
      watchedVideoPercent,
      dktResult,
      lightgbmResult,
      recommendedProblems,
      toolExecutionResult,
      agentDecisionLog: decisionLogs,
      executedAt: new Date().toISOString(),
    };
  }
}
