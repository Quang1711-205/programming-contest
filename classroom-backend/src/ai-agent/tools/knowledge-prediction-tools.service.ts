import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  LightGbmPredictorService,
  LightGbmFeatureVector,
  LightGbmPredictionResult,
  RiskForecastResult,
} from '../lightgbm-predictor.service';

export interface SkillMasteryItem {
  skillTag: string;
  loTitle?: string | null;
  masteryPercent: number;
  totalAttempts: number;
  correctAttempts: number;
  lastAssessedAt: string;
}

export interface LearnerStateResult {
  studentId: string;
  subjectId: string;
  averageMasteryPercent: number;
  weakestSkills: SkillMasteryItem[];
  strongestSkills: SkillMasteryItem[];
  consecutiveFailures: number;
  currentDropoutRisk: number;
  currentSuccessProb: number;
  interventionTier: string;
  lastEvaluatedAt?: string;
}

@Injectable()
export class KnowledgePredictionToolsService {
  private readonly logger = new Logger(KnowledgePredictionToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly lightgbmPredictor: LightGbmPredictorService,
  ) {}

  private async extractStudentFeatures(
    studentId: string,
    subjectId?: string,
    lessonId?: string,
    overrideFeatures?: Partial<LightGbmFeatureVector>,
  ): Promise<LightGbmFeatureVector> {
    let dktMastery = 0.416;
    const masteryRecord = await this.prisma.studentMasteryScore.findFirst({
      where: {
        studentId,
        ...(subjectId ? { subjectId } : {}),
      },
      orderBy: { lastAssessedAt: 'desc' },
    });
    if (masteryRecord) {
      dktMastery = Math.max(0.05, Math.min(0.99, masteryRecord.masteryPercent / 100.0));
    }

    let watchedVideoPercent = 0.85;
    if (lessonId) {
      const progress = await this.prisma.studentLessonProgress.findUnique({
        where: { studentId_lessonId: { studentId, lessonId } },
      });
      if (progress && progress.durationSeconds > 0) {
        watchedVideoPercent = Math.min(1.0, progress.watchedSeconds / progress.durationSeconds);
      }
    }

    const recentSubmissions = await this.prisma.contestSubmission.findMany({
      where: { studentId },
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: { result: true },
    });

    let consecutiveFailures = 0;
    for (const sub of recentSubmissions) {
      const isAc = sub.result?.verdict === 'AC' || sub.result?.verdict === 'Accepted' || (sub.result?.score || 0) >= 100;
      if (!isAc) {
        consecutiveFailures++;
      } else {
        break;
      }
    }

    let avgTime = 120;
    const recentSessions = await this.prisma.studentProblemSession.findMany({
      where: { studentId },
      take: 3,
      orderBy: { lastActiveAt: 'desc' },
    });
    if (recentSessions.length > 0) {
      const sumDur = recentSessions.reduce((acc, s) => acc + s.durationSeconds, 0);
      avgTime = Math.max(30, Math.round(sumDur / recentSessions.length));
    }

    const latestResult = recentSubmissions[0]?.result;
    let errorSeverity = 0.5;
    if (latestResult) {
      if (latestResult.verdict === 'CTE' || latestResult.verdict === 'Compilation Error') {
        errorSeverity = 0.9;
      } else if (latestResult.verdict === 'RTE' || latestResult.verdict === 'Runtime Error') {
        errorSeverity = 0.8;
      } else if (latestResult.verdict === 'TLE') {
        errorSeverity = 0.6;
      } else if (latestResult.verdict === 'AC') {
        errorSeverity = 0.0;
      }
    }

    return {
      watchedVideoPercent: overrideFeatures?.watchedVideoPercent ?? watchedVideoPercent,
      consecutiveFailures: overrideFeatures?.consecutiveFailures ?? Math.max(consecutiveFailures, 1),
      dktMasteryScore: overrideFeatures?.dktMasteryScore ?? dktMastery,
      avgTimePerAttemptSec: overrideFeatures?.avgTimePerAttemptSec ?? avgTime,
      errorSeverity: overrideFeatures?.errorSeverity ?? errorSeverity,
    };
  }

  async getLearnerState(params: {
    studentId: string;
    subjectId?: string;
  }): Promise<LearnerStateResult> {
    const { studentId, subjectId = 'default-subject' } = params;

    const masteryList = await this.prisma.studentMasteryScore.findMany({
      where: {
        studentId,
        ...(subjectId !== 'default-subject' ? { subjectId } : {}),
      },
      orderBy: { masteryPercent: 'asc' },
    });

    const mappedSkills: SkillMasteryItem[] = masteryList.map((m) => ({
      skillTag: m.learningObjectiveId,
      loTitle: m.loTitle,
      masteryPercent: m.masteryPercent,
      totalAttempts: m.totalAttempts,
      correctAttempts: m.correctAttempts,
      lastAssessedAt: m.lastAssessedAt.toISOString(),
    }));

    const avgMastery =
      mappedSkills.length > 0
        ? Math.round(
            (mappedSkills.reduce((acc, m) => acc + m.masteryPercent, 0) / mappedSkills.length) * 10,
          ) / 10
        : 41.6;

    const weakestSkills = mappedSkills.slice(0, 3);
    const strongestSkills = [...mappedSkills].reverse().slice(0, 3);

    const features = await this.extractStudentFeatures(studentId, subjectId);
    const lgbResult = this.lightgbmPredictor.predict(features);

    return {
      studentId,
      subjectId,
      averageMasteryPercent: avgMastery,
      weakestSkills,
      strongestSkills,
      consecutiveFailures: features.consecutiveFailures,
      currentDropoutRisk: lgbResult.dropoutRisk,
      currentSuccessProb: lgbResult.pSuccess,
      interventionTier: lgbResult.interventionTier,
      lastEvaluatedAt: new Date().toISOString(),
    };
  }

  async getSkillMastery(params: {
    studentId: string;
    subjectId?: string;
    skillTag?: string;
  }): Promise<SkillMasteryItem[]> {
    const { studentId, subjectId, skillTag } = params;

    const scores = await this.prisma.studentMasteryScore.findMany({
      where: {
        studentId,
        ...(subjectId ? { subjectId } : {}),
        ...(skillTag ? { learningObjectiveId: skillTag } : {}),
      },
      orderBy: { masteryPercent: 'desc' },
    });

    return scores.map((s) => ({
      skillTag: s.learningObjectiveId,
      loTitle: s.loTitle,
      masteryPercent: s.masteryPercent,
      totalAttempts: s.totalAttempts,
      correctAttempts: s.correctAttempts,
      lastAssessedAt: s.lastAssessedAt.toISOString(),
    }));
  }

  async getSuccessPrediction(params: {
    studentId: string;
    subjectId?: string;
    lessonId?: string;
    customFeatures?: Partial<LightGbmFeatureVector>;
  }): Promise<{
    pSuccess: number;
    zpdFitScore: number;
    localAttribution: LightGbmPredictionResult['localAttribution'];
    featuresUsed: LightGbmFeatureVector;
    reasoningExplanation: string;
  }> {
    const { studentId, subjectId, lessonId, customFeatures } = params;
    const features = await this.extractStudentFeatures(studentId, subjectId, lessonId, customFeatures);
    const pred = this.lightgbmPredictor.predict(features);

    return {
      pSuccess: pred.pSuccess,
      zpdFitScore: pred.zpdFitScore,
      localAttribution: pred.localAttribution,
      featuresUsed: features,
      reasoningExplanation: `Dự báo xác suất giải thành công P(AC) = ${pred.pSuccess}% dựa trên DKT mastery ${(features.dktMasteryScore * 100).toFixed(1)}% và ${features.consecutiveFailures} lần làm sai liên tiếp. Điểm phù hợp vùng phát triển gần ZPD là ${pred.zpdFitScore}/100.`,
    };
  }

  async getDropoutRisk(params: {
    studentId: string;
    subjectId?: string;
    lessonId?: string;
    customFeatures?: Partial<LightGbmFeatureVector>;
  }): Promise<{
    dropoutRisk: number;
    riskLevel: string;
    shouldIntervene: boolean;
    interventionTier: string;
    treeDecisionPath: string[];
    featuresUsed: LightGbmFeatureVector;
  }> {
    const { studentId, subjectId, lessonId, customFeatures } = params;
    const features = await this.extractStudentFeatures(studentId, subjectId, lessonId, customFeatures);
    const pred = this.lightgbmPredictor.predict(features);

    return {
      dropoutRisk: pred.dropoutRisk,
      riskLevel: LightGbmPredictorService.riskLevelOf(pred.dropoutRisk),
      shouldIntervene: pred.shouldIntervene,
      interventionTier: pred.interventionTier,
      treeDecisionPath: pred.treeDecisionPath,
      featuresUsed: features,
    };
  }

  async getRiskForecast(params: {
    studentId: string;
    subjectId?: string;
    lessonId?: string;
    horizon?: number;
    customFeatures?: Partial<LightGbmFeatureVector>;
  }): Promise<RiskForecastResult> {
    const { studentId, subjectId, lessonId, horizon = 3, customFeatures } = params;
    const features = await this.extractStudentFeatures(studentId, subjectId, lessonId, customFeatures);
    return this.lightgbmPredictor.forecastNextSessions(features, { horizon });
  }
}
