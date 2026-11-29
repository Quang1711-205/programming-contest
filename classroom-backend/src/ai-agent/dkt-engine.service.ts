import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export interface DktEvaluationResult {
  skillTag: string;
  previousMasteryPercent: number;
  updatedMasteryPercent: number;
  deltaPercent: number;
  totalAttempts: number;
  correctAttempts: number;
  assessedAt: string;
}

@Injectable()
export class DktEngineService {
  private readonly logger = new Logger(DktEngineService.name);

  private readonly pInit = 0.416;
  private readonly pTransit = 0.15;
  private readonly pSlip = 0.10;
  private readonly pGuess = 0.20;

  constructor(private readonly prisma: PrismaService) {}

  async updateSkillMastery(
    studentId: string,
    subjectId: string,
    skillTag: string,
    isCorrect: boolean,
  ): Promise<DktEvaluationResult> {
    const existing = await this.prisma.studentMasteryScore.findFirst({
      where: { studentId, subjectId, learningObjectiveId: skillTag },
    });

    const previousMasteryProb = existing ? existing.masteryPercent / 100.0 : this.pInit;
    const totalAttempts = (existing?.totalAttempts || 0) + 1;
    const correctAttempts = (existing?.correctAttempts || 0) + (isCorrect ? 1 : 0);

    let pObs: number;
    if (isCorrect) {
      const num = previousMasteryProb * (1.0 - this.pSlip);
      const den = previousMasteryProb * (1.0 - this.pSlip) + (1.0 - previousMasteryProb) * this.pGuess;
      pObs = num / (den || 1.0);
    } else {
      const num = previousMasteryProb * this.pSlip;
      const den = previousMasteryProb * this.pSlip + (1.0 - previousMasteryProb) * (1.0 - this.pGuess);
      pObs = num / (den || 1.0);
    }

    const updatedMasteryProb = pObs + (1.0 - pObs) * (isCorrect ? this.pTransit : 0.05);
    const updatedMasteryPercent = Math.max(5.0, Math.min(99.0, Math.round(updatedMasteryProb * 1000) / 10.0));
    const previousMasteryPercent = Math.round(previousMasteryProb * 1000) / 10.0;
    const deltaPercent = Math.round((updatedMasteryPercent - previousMasteryPercent) * 10) / 10;

    if (existing) {
      await this.prisma.studentMasteryScore.update({
        where: { id: existing.id },
        data: {
          masteryPercent: updatedMasteryPercent,
          totalAttempts,
          correctAttempts,
        },
      });
    } else {
      await this.prisma.studentMasteryScore.create({
        data: {
          studentId,
          subjectId,
          learningObjectiveId: skillTag,
          loTitle: skillTag,
          masteryPercent: updatedMasteryPercent,
          totalAttempts,
          correctAttempts,
        },
      });
    }

    this.logger.log(
      `[DKT Engine] Student ${studentId} skill "${skillTag}": ${previousMasteryPercent}% -> ${updatedMasteryPercent}% (Delta: ${deltaPercent >= 0 ? '+' : ''}${deltaPercent}%)`
    );

    return {
      skillTag,
      previousMasteryPercent,
      updatedMasteryPercent,
      deltaPercent,
      totalAttempts,
      correctAttempts,
      assessedAt: new Date().toISOString(),
    };
  }
}
