import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { GroupsService } from '../groups/groups.service';

export interface CollectedProblemError {
  submissionId: string;
  problemId: string;
  problemTitle: string;
  subtopic: string;
  verdict: string;
  score: number;
  passedCases: number;
  totalCases: number;
  runtimeMs: number;
  durationSeconds: number;
  cleanCodeSnippet: string;
  compilerOrJudgeLog: string;
  submittedAt: Date;
}

export interface ProblemDetailInfo {
  problemId: string;
  title: string;
  description: string;
  sampleTestCases: Array<{ input: string; expectedOutput: string }>;
}

export interface StudentTheoryContext {
  studentId: string;
  groupId: string;
  targetProblemId?: string;
  isStreakAllAc: boolean;
  representativeErrors: CollectedProblemError[];
  skillsSummary: Array<{ subtopic: string; masteryScore: number; riskScore: number }>;
  previousMemoryNotes: Array<{ title: string; summary: string; errorSignatures: string[] }>;
  targetProblemInfo?: ProblemDetailInfo | null;
}

@Injectable()
export class TheoryInputCollectorService {
  private readonly logger = new Logger(TheoryInputCollectorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly groupsService: GroupsService,
  ) {}

  async collect(
    studentId: string,
    groupId: string,
    targetProblemId?: string,
  ): Promise<StudentTheoryContext> {
    const whereClause: any = {
      studentId,
      problem: {
        groupId,
      },
    };
    if (targetProblemId) {
      whereClause.problemId = targetProblemId;
    }

    const recentSubmissions = await this.prisma.contestSubmission.findMany({
      where: whereClause,
      include: {
        problem: {
          select: { id: true, title: true, category: true, subtopic: true },
        },
        result: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    if (recentSubmissions.length === 0) {
      return {
        studentId,
        groupId,
        targetProblemId,
        isStreakAllAc: false,
        representativeErrors: [],
        skillsSummary: [],
        previousMemoryNotes: [],
      };
    }

    const last5 = recentSubmissions.slice(0, 5);
    const isStreakAllAc =
      last5.length >= 3 &&
      last5.every((sub) => {
        const isAc =
          sub.result &&
          (sub.result.success ||
            sub.result.score === 100 ||
            ['AC', 'ACCEPTED', 'PASSED'].includes((sub.result.verdict || '').toUpperCase()));
        return Boolean(isAc);
      });

    if (isStreakAllAc) {
      return {
        studentId,
        groupId,
        targetProblemId,
        isStreakAllAc: true,
        representativeErrors: [],
        skillsSummary: [],
        previousMemoryNotes: [],
      };
    }

    const nonAcSubmissions = recentSubmissions
      .filter((sub) => {
        const isAc =
          sub.result &&
          (sub.result.success ||
            sub.result.score === 100 ||
            ['AC', 'ACCEPTED', 'PASSED'].includes((sub.result.verdict || '').toUpperCase()));
        return !isAc;
      })
      .slice(0, 5);

    const representativeErrors: CollectedProblemError[] = nonAcSubmissions.map((sub) => {
      const codeLines = (sub.code || '').split('\n').slice(0, 80).join('\n');

      const rawLogs = sub.result?.detailedLogs || '';
      const cleanLogs = rawLogs
        .split('=== AI_FEEDBACK ===')[0]
        .replace(/Expected Output:[\s\S]*?(?=\n\n|$)/gi, '')
        .substring(0, 1500);

      return {
        submissionId: sub.id,
        problemId: sub.problemId,
        problemTitle: sub.problem.title,
        subtopic: sub.problem.subtopic || sub.problem.category || 'Thuật toán cơ bản',
        verdict: sub.result?.verdict || 'WA',
        score: sub.result?.score ?? 0,
        passedCases: sub.result?.passedCases ?? 0,
        totalCases: sub.result?.totalCases ?? 0,
        runtimeMs: sub.result?.runtimeMs ?? 0,
        durationSeconds: sub.durationSeconds ?? 0,
        cleanCodeSnippet: codeLines,
        compilerOrJudgeLog: cleanLogs,
        submittedAt: sub.createdAt,
      };
    });

    let skillsSummary: Array<{ subtopic: string; masteryScore: number; riskScore: number }> = [];
    try {
      const skillsData = await this.groupsService.getStudentGroupSkills(
        groupId,
        studentId,
        studentId,
        'STUDENT',
      );
      if (skillsData && Array.isArray((skillsData as any).subtopics)) {
        skillsSummary = (skillsData as any).subtopics.map((st: any) => ({
          subtopic: st.subtopic,
          masteryScore: st.masteryScore ?? 0,
          riskScore: st.riskScore ?? 0,
        }));
      }
    } catch (err: any) {
      this.logger.warn(`Failed to fetch student group skills for context: ${err.message}`);
    }

    const prevNotes = await this.prisma.theoryNote.findMany({
      where: { studentId, groupId },
      orderBy: { createdAt: 'desc' },
      take: 2,
      select: {
        title: true,
        summary: true,
        errorSignaturesJson: true,
      },
    });

    const previousMemoryNotes = prevNotes.map((pn) => ({
      title: pn.title,
      summary: pn.summary || '',
      errorSignatures: pn.errorSignaturesJson ? JSON.parse(pn.errorSignaturesJson) : [],
    }));

    const targetProblemToQuery = targetProblemId || representativeErrors[0]?.problemId;
    let targetProblemInfo: ProblemDetailInfo | null = null;

    if (targetProblemToQuery) {
      try {
        const prob = await this.prisma.contestProblem.findUnique({
          where: { id: targetProblemToQuery },
          select: {
            id: true,
            title: true,
            description: true,
            testCases: {
              where: { isSample: true },
              select: {
                input: true,
                expectedOutput: true,
              },
              take: 3,
            },
          },
        });

        if (prob) {
          targetProblemInfo = {
            problemId: prob.id,
            title: prob.title,
            description: prob.description || '',
            sampleTestCases: (prob.testCases || []).map((tc) => ({
              input: tc.input || '',
              expectedOutput: tc.expectedOutput || '',
            })),
          };
        }
      } catch (err: any) {
        this.logger.warn(`Failed to fetch target problem details: ${err.message}`);
      }
    }

    return {
      studentId,
      groupId,
      targetProblemId,
      isStreakAllAc: false,
      representativeErrors,
      skillsSummary,
      previousMemoryNotes,
      targetProblemInfo,
    };
  }
}
