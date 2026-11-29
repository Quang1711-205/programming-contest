import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RuleEngineService } from './rule-engine.service';
import { AiGeneratorService } from './ai-generator.service';
import { SqlJudgeService } from '../arena/sql-judge.service';
import { JudgeService } from '../arena/judge.service';
import { LightGbmPredictorService } from '../ai-agent/lightgbm-predictor.service';
import { CreateChallengeTestDto } from './dto/create-challenge-test.dto';
import { SubmitChallengeDto } from './dto/submit-challenge.dto';
import { SubmitAiQuizDto, SubmitAiExerciseDto, GenerateObjectivesDto, GenerateChallengePromptDto } from './dto/ai-interaction.dto';

@Injectable()
export class PersonalizationService {
  private readonly logger = new Logger(PersonalizationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ruleEngine: RuleEngineService,
    private readonly aiGenerator: AiGeneratorService,
    private readonly sqlJudgeService: SqlJudgeService,
    private readonly judgeService: JudgeService,
    private readonly lightgbmPredictor: LightGbmPredictorService,
  ) {}

  async getStudentChallengeStatus(studentId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { challengeTest: true },
    });

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    const test = lesson.challengeTest;

    const attempts = await this.prisma.studentChallengeAttempt.findMany({
      where: { studentId, lessonId },
      orderBy: { createdAt: 'desc' },
    });

    const maxAttempts = test?.maxAttempts || 2;
    const cooldownHours = test?.cooldownHours || 24;
    const attemptsUsed = attempts.length;
    const isPassed = attempts.some((a) => a.isPassed);

    let canAttempt = !isPassed && attemptsUsed < maxAttempts;
    let cooldownLeftSeconds = 0;

    if (attempts.length > 0 && !isPassed) {
      const lastAttempt = attempts[0];
      const now = new Date().getTime();
      const lastTime = new Date(lastAttempt.createdAt).getTime();
      const cooldownMs = cooldownHours * 3600 * 1000;
      const timePassed = now - lastTime;

      if (timePassed < cooldownMs) {
        cooldownLeftSeconds = Math.ceil((cooldownMs - timePassed) / 1000);
        canAttempt = false;
      }
    }

    let learningObjectives = [];
    if (lesson.learningObjectivesJson) {
      try {
        learningObjectives = JSON.parse(lesson.learningObjectivesJson);
      } catch (e) {}
    }

    return {
      hasTest: Boolean(test && test.isActive),
      passThreshold: test?.passThreshold || 90,
      timeLimitMinutes: test?.timeLimitMinutes || 15,
      maxAttempts,
      cooldownHours,
      attemptsUsed,
      attemptsRemaining: Math.max(0, maxAttempts - attemptsUsed),
      isPassed,
      canAttempt,
      cooldownLeftSeconds,
      learningObjectives,
      attempts: attempts.map((a) => ({
        id: a.id,
        attemptNumber: a.attemptNumber,
        score: a.score,
        isPassed: a.isPassed,
        createdAt: a.createdAt,
      })),
    };
  }

  async getChallengeHistory(studentId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { challengeTest: true },
    });

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    const attempts = await this.prisma.studentChallengeAttempt.findMany({
      where: { studentId, lessonId },
      orderBy: { createdAt: 'desc' },
    });

    let questions: any[] = [];
    if (lesson.challengeTest?.questionsJson) {
      try {
        questions = JSON.parse(lesson.challengeTest.questionsJson);
      } catch (e) {}
    }

    const formattedAttempts = attempts.map((a) => {
      let answers: Record<string, any> = {};
      let codingAnswers: Record<string, any> = {};
      let aiFeedback: any = null;

      if (a.answersJson) {
        try { answers = JSON.parse(a.answersJson); } catch (e) {}
      }
      if (a.codingAnswersJson) {
        try { codingAnswers = JSON.parse(a.codingAnswersJson); } catch (e) {}
      }
      if (a.aiFeedbackJson) {
        try { aiFeedback = JSON.parse(a.aiFeedbackJson); } catch (e) {}
      }

      return {
        id: a.id,
        attemptNumber: a.attemptNumber,
        score: a.score,
        totalQuestions: a.totalQuestions,
        correctCount: a.correctCount,
        isPassed: a.isPassed,
        durationSeconds: a.durationSeconds,
        answers,
        codingAnswers,
        aiFeedback,
        createdAt: a.createdAt,
      };
    });

    return {
      lessonId,
      lessonTitle: lesson.title,
      maxAttempts: lesson.challengeTest?.maxAttempts || 2,
      passThreshold: lesson.challengeTest?.passThreshold || 90,
      questions,
      attempts: formattedAttempts,
    };
  }

  async getStudentChallengeTest(studentId: string, lessonId: string) {
    const status = await this.getStudentChallengeStatus(studentId, lessonId);

    if (!status.hasTest) {
      throw new NotFoundException('Bài học này chưa có bài test thử thách.');
    }

    if (!status.canAttempt && !status.isPassed) {
      if (status.cooldownLeftSeconds > 0) {
        const hours = Math.ceil(status.cooldownLeftSeconds / 3600);
        throw new BadRequestException(
          `Bạn đang trong thời gian chờ (cooldown). Vui lòng thử lại sau ${hours} giờ.`,
        );
      }
      throw new BadRequestException(
        `Bạn đã sử dụng hết ${status.maxAttempts} lượt tham gia thử thách bài học này. Vui lòng học theo lộ trình chuẩn.`,
      );
    }

    const test = await this.prisma.lessonChallengeTest.findUnique({
      where: { lessonId },
    });

    if (!test) {
      throw new NotFoundException('Bài học này chưa có bài test thử thách.');
    }

    let questions = [];
    if (test.questionsJson) {
      try {
        questions = JSON.parse(test.questionsJson);
      } catch (e) {}
    }

    const sanitizedQuestions = questions.map((q: any) => {
      const { correctIndex, testCasesJson, ...rest } = q;
      return rest;
    });

    return {
      testId: test.id,
      lessonId,
      timeLimitMinutes: test.timeLimitMinutes,
      passThreshold: test.passThreshold,
      attemptNumber: status.attemptsUsed + 1,
      maxAttempts: status.maxAttempts,
      questions: sanitizedQuestions,
      learningObjectives: status.learningObjectives,
    };
  }

  async submitStudentChallengeTest(
    studentId: string,
    lessonId: string,
    dto: SubmitChallengeDto,
  ) {
    const status = await this.getStudentChallengeStatus(studentId, lessonId);

    if (!status.hasTest) {
      throw new NotFoundException('Bài học này chưa có bài test thử thách.');
    }

    if (status.attemptsUsed >= status.maxAttempts && !status.isPassed) {
      throw new BadRequestException('Bạn đã hết lượt tham gia thử thách cho bài học này.');
    }

    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { challengeTest: true, topic: { include: { subject: true } } },
    });

    if (!lesson || !lesson.challengeTest) {
      throw new NotFoundException('Bài test thử thách không tồn tại.');
    }

    const subjectName = lesson.topic?.subject?.name;
    const subjectCode = lesson.topic?.subject?.code;

    const test = lesson.challengeTest;
    let questions: any[] = [];
    if (test?.questionsJson) {
      try {
        questions = JSON.parse(test.questionsJson);
      } catch (e) {}
    }

    let learningObjectives: any[] = [];
    if (lesson.learningObjectivesJson) {
      try {
        learningObjectives = JSON.parse(lesson.learningObjectivesJson);
      } catch (e) {}
    }

    let totalPoints = 0;
    let earnedPoints = 0;
    let correctCount = 0;
    const weakLOIds: string[] = [];

    const codingEvaluations: Record<string, any> = {};
    const details: Record<string, any> = {};

    for (const q of questions) {
      const qPts = q.points || 1;
      totalPoints += qPts;
      const loId = q.learningObjectiveId || q.knowledgeTag || 'GENERAL';

      if (q.type === 'QUIZ') {
        const studentAns = dto.answers[q.id];
        const isCorrect = studentAns !== undefined && Number(studentAns) === Number(q.correctIndex);
        if (isCorrect) {
          earnedPoints += qPts;
          correctCount++;
        } else {
          weakLOIds.push(loId);
        }
        details[q.id] = {
          isCorrect,
          correctAnswer: Number(q.correctIndex),
          studentAnswer: studentAns !== undefined ? Number(studentAns) : null,
          explanation: q.explanation || '',
        };
      } else if (q.type === 'CODING') {
        const codingAns = dto.codingAnswers?.[q.id];
        const rawCode = codingAns?.code || '';
        const isSql = (subjectCode || '').toUpperCase().includes('SQL') || (subjectName || '').toLowerCase().includes('cơ sở dữ liệu');

        let isCodeValid = false;
        let evalFeedback = '';
        let sqlAiFeedbackObj: any = null;

        if (isSql) {
          const cleanCode = (rawCode || '').trim();
          const hasPlaceholder = !cleanCode || cleanCode.includes('...') || cleanCode.includes('SELECT * FROM ...');

          if (hasPlaceholder) {
            isCodeValid = false;
            sqlAiFeedbackObj = await this.aiGenerator.generateSqlAiFeedback(
              q.title || q.question || 'Bài tập thực hành SQL',
              q.problemDescription || q.question || '',
              rawCode,
              'WRONG_ANSWER',
              false,
              'Mã nguồn còn chứa ký tự giữ chỗ (...) hoặc chưa viết truy vấn SQL hoàn thiện.',
            );
            evalFeedback = sqlAiFeedbackObj.feedback;
          } else {
            const initScript = q.sampleInput || q.sqlInitScript || `
CREATE TABLE IF NOT EXISTS NhanVien (id INT PRIMARY KEY, ho_ten VARCHAR(100), phong_ban VARCHAR(50), luong INT);
INSERT OR IGNORE INTO NhanVien VALUES (1, 'Nguyễn An', 'IT', 18000000), (2, 'Trần Bình', 'Marketing', 12000000), (3, 'Lê Chi', 'IT', 22000000), (4, 'Phạm Dũng', 'HR', 14000000), (5, 'Hoàng Lan', 'IT', 16000000), (6, 'Mai Hương', 'Finance', 25000000);
CREATE TABLE IF NOT EXISTS SanPham (id INT PRIMARY KEY, ten_san_pham VARCHAR(100), danh_muc VARCHAR(50), gia INT, so_luong INT);
INSERT OR IGNORE INTO SanPham VALUES (1, 'Laptop Dell XPS 13', 'Laptop', 19500000, 15), (2, 'Laptop MacBook Air M2', 'Laptop', 24900000, 8), (3, 'Chuột không dây Logitech', 'Phụ kiện', 450000, 50), (4, 'Bàn phím cơ Keychron', 'Phụ kiện', 1850000, 20);
`;
            const expectedQuery = q.sampleOutput || q.expectedOutput || q.expectedQuery || q.solution || '';

            let judgeRes: any;
            if (expectedQuery && expectedQuery.trim() !== '') {
              judgeRes = this.sqlJudgeService.judge(initScript, expectedQuery, cleanCode);
            } else {
              const runRes = this.sqlJudgeService.runQuery(initScript, cleanCode);
              judgeRes = {
                success: runRes.success && runRes.rows.length > 0,
                verdict: runRes.success && runRes.rows.length > 0 ? 'ACCEPTED' : (runRes.error ? 'SYNTAX_ERROR' : 'WRONG_ANSWER'),
                score: runRes.success && runRes.rows.length > 0 ? 100 : 0,
                detailedLogs: runRes.error || (runRes.success ? `Thực thi thành công (${runRes.rows.length} dòng)` : 'Không có dữ liệu trả về'),
              };
            }

            isCodeValid = judgeRes.verdict === 'ACCEPTED';

            sqlAiFeedbackObj = await this.aiGenerator.generateSqlAiFeedback(
              q.title || q.question || 'Bài tập thực hành SQL',
              q.problemDescription || q.question || '',
              rawCode,
              judgeRes.verdict,
              isCodeValid,
              judgeRes.detailedLogs,
            );
            evalFeedback = sqlAiFeedbackObj.feedback;
          }
        } else {
          const aiEval = await this.aiGenerator.evaluateWebCodeWithGemini(
            q.title || q.question || 'Bài tập thực hành Web',
            q.problemDescription || q.question || '',
            rawCode,
          );
          isCodeValid = aiEval.isPassed;
          evalFeedback = aiEval.feedback;
        }

        codingEvaluations[q.id] = {
          isPassed: isCodeValid,
          feedback: evalFeedback,
          overview: sqlAiFeedbackObj?.overview,
          strengths: sqlAiFeedbackObj?.strengths,
          improvements: sqlAiFeedbackObj?.improvements,
          code: rawCode,
        };

        details[q.id] = {
          isCorrect: isCodeValid,
          feedback: evalFeedback,
          overview: sqlAiFeedbackObj?.overview,
          strengths: sqlAiFeedbackObj?.strengths,
          improvements: sqlAiFeedbackObj?.improvements,
          code: rawCode,
        };

        if (isCodeValid) {
          earnedPoints += qPts;
          correctCount++;
        } else {
          weakLOIds.push(loId);
        }
      }
    }

    const score = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
    const passThreshold = test?.passThreshold || 90;
    const isPassed = score >= passThreshold;
    const attemptNumber = status.attemptsUsed + 1;
    const uniqueWeakLOs = Array.from(new Set(weakLOIds));

    const attempt = await this.prisma.studentChallengeAttempt.create({
      data: {
        studentId,
        lessonId,
        attemptNumber,
        answersJson: JSON.stringify(dto.answers || {}),
        codingAnswersJson: JSON.stringify(codingEvaluations),
        score,
        totalQuestions: questions.length,
        correctCount,
        isPassed,
        weakTagsJson: JSON.stringify(uniqueWeakLOs),
        durationSeconds: dto.durationSeconds || 0,
      },
    });

    if (isPassed) {
      await this.prisma.studentLessonProgress.upsert({
        where: { studentId_lessonId: { studentId, lessonId } },
        create: {
          studentId,
          lessonId,
          isCompleted: true,
          completedVia: 'CHALLENGE',
          completedAt: new Date(),
        },
        update: {
          isCompleted: true,
          completedVia: 'CHALLENGE',
          completedAt: new Date(),
        },
      });

      const aiFeedback = await this.aiGenerator.generateChallengeFeedback(
        lesson.title,
        score,
        questions.length,
        correctCount,
        [],
        subjectName,
      );

      await this.prisma.studentChallengeAttempt.update({
        where: { id: attempt.id },
        data: { aiFeedbackJson: JSON.stringify(aiFeedback) },
      });

      return {
        isPassed: true,
        score,
        passThreshold,
        attemptNumber,
        totalQuestions: questions.length,
        correctCount,
        aiFeedback,
        details,
        codingEvaluations,
        generatedContent: null,
      };
    }

    const weakLOObjects = learningObjectives.filter((lo: any) => uniqueWeakLOs.includes(lo.id));
    const decision = this.ruleEngine.evaluateWeakness(uniqueWeakLOs, learningObjectives.length || 3);

    let generatedQuiz: any[] = [];
    let generatedExercise: any[] = [];

    if (decision.shouldGenerate) {
      const cacheKey = this.ruleEngine.buildCacheKey(lessonId, uniqueWeakLOs);

      this.logger.log(`Generating fresh AI Insert content via Gemini for lesson ${lessonId}`);
      const lessonContext = `${lesson.title} - Môn: ${subjectName || ''} (${subjectCode || ''}), Chủ đề: ${lesson.topic?.name || ''}`;
      const content = await this.aiGenerator.generatePersonalizedContent(
        lesson.title,
        weakLOObjects.length > 0 ? weakLOObjects : [{ id: 'LO1', title: lesson.title, description: 'Ôn tập kiến thức' }],
        decision.quizCount,
        decision.exerciseCount,
        subjectName,
        subjectCode,
        lessonContext,
      );
      generatedQuiz = content.quiz;
      generatedExercise = content.practice;

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30);

      await this.prisma.aiGeneratedContentCache.upsert({
        where: { cacheKey },
        create: {
          cacheKey,
          lessonId,
          weakTagsJson: JSON.stringify(uniqueWeakLOs),
          quizContentJson: JSON.stringify(generatedQuiz),
          exerciseContentJson: JSON.stringify(generatedExercise),
          expiresAt,
        },
        update: {
          quizContentJson: JSON.stringify(generatedQuiz),
          exerciseContentJson: JSON.stringify(generatedExercise),
          expiresAt,
        },
      });

      if (generatedQuiz.length > 0) {
        await this.prisma.aiInsertedQuiz.create({
          data: {
            studentId,
            lessonId,
            attemptId: attempt.id,
            cacheKey,
            questionsJson: JSON.stringify(generatedQuiz),
            totalQuestions: generatedQuiz.length,
          },
        });
      }

      const needsReview = attemptNumber >= 2;
      for (const ex of generatedExercise) {
        await this.prisma.aiInsertedExercise.create({
          data: {
            studentId,
            lessonId,
            attemptId: attempt.id,
            cacheKey,
            title: ex.title,
            description: ex.description,
            knowledgeTag: ex.knowledgeTag,
            learningObjectiveId: ex.learningObjectiveId,
            difficulty: ex.difficulty || 'EASY',
            sampleInput: ex.sampleInput,
            sampleOutput: ex.sampleOutput,
            hintsJson: JSON.stringify(ex.hints || []),
            needsReview,
          },
        });
      }
    }

    const aiFeedback = await this.aiGenerator.generateChallengeFeedback(
      lesson.title,
      score,
      questions.length,
      correctCount,
      weakLOObjects,
    );

    await this.prisma.studentChallengeAttempt.update({
      where: { id: attempt.id },
      data: { aiFeedbackJson: JSON.stringify(aiFeedback) },
    });

    return {
      isPassed: false,
      score,
      passThreshold,
      attemptNumber,
      totalQuestions: questions.length,
      correctCount,
      attemptsRemaining: Math.max(0, status.maxAttempts - attemptNumber),
      decisionReason: decision.reason,
      aiFeedback,
      details,
      codingEvaluations,
      hasAiInserted: decision.shouldGenerate,
      insertedQuizCount: generatedQuiz.length,
      insertedExerciseCount: generatedExercise.length,
    };
  }

  async getStudentAiContent(studentId: string, lessonId: string) {
    const [quizzes, exercises] = await Promise.all([
      this.prisma.aiInsertedQuiz.findMany({
        where: { studentId, lessonId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.aiInsertedExercise.findMany({
        where: { studentId, lessonId },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const formattedQuizzes = quizzes.map((q) => {
      let questions = [];
      let answers = {};
      try {
        if (q.questionsJson) questions = JSON.parse(q.questionsJson);
        if (q.answersJson) answers = JSON.parse(q.answersJson);
      } catch (e) {}

      return {
        id: q.id,
        attemptId: q.attemptId,
        totalQuestions: q.totalQuestions,
        isCompleted: q.isCompleted,
        score: q.score,
        completedAt: q.completedAt,
        questions,
        answers,
        createdAt: q.createdAt,
      };
    });

    const formattedExercises = exercises.map((ex) => {
      let hints = [];
      let aiFeedback = null;
      try {
        if (ex.hintsJson) hints = JSON.parse(ex.hintsJson);
        if (ex.aiFeedbackJson) aiFeedback = JSON.parse(ex.aiFeedbackJson);
      } catch (e) {}

      return {
        id: ex.id,
        attemptId: ex.attemptId,
        title: ex.title,
        description: ex.description,
        knowledgeTag: ex.knowledgeTag,
        learningObjectiveId: ex.learningObjectiveId,
        difficulty: ex.difficulty,
        sampleInput: ex.sampleInput,
        sampleOutput: ex.sampleOutput,
        hints,
        studentCode: ex.studentCode,
        studentLanguage: ex.studentLanguage,
        isCompleted: ex.isCompleted,
        needsReview: ex.needsReview,
        aiFeedback,
        createdAt: ex.createdAt,
      };
    });

    return {
      quizzes: formattedQuizzes,
      exercises: formattedExercises,
    };
  }

  async submitAiQuiz(studentId: string, quizId: string, dto: SubmitAiQuizDto) {
    const quiz = await this.prisma.aiInsertedQuiz.findUnique({
      where: { id: quizId },
    });

    if (!quiz || quiz.studentId !== studentId) {
      throw new NotFoundException('Bài Quiz không tồn tại.');
    }

    let questions: any[] = [];
    try {
      if (quiz.questionsJson) questions = JSON.parse(quiz.questionsJson);
    } catch (e) {}

    let correct = 0;
    questions.forEach((q: any, idx: number) => {
      const qKey = q.id || `ai_q_${idx + 1}`;
      const ans = dto.answers[qKey] ?? dto.answers[`q_${idx}`];
      if (ans !== undefined && Number(ans) === Number(q.correctIndex)) {
        correct++;
      }
    });

    const score = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0;

    const updated = await this.prisma.aiInsertedQuiz.update({
      where: { id: quizId },
      data: {
        answersJson: JSON.stringify(dto.answers),
        score,
        isCompleted: true,
        completedAt: new Date(),
      },
    });

    return {
      quizId,
      score,
      correctCount: correct,
      totalQuestions: questions.length,
      isCompleted: true,
    };
  }

  async submitAiExercise(
    studentId: string,
    exerciseId: string,
    dto: SubmitAiExerciseDto,
  ) {
    const exercise = await this.prisma.aiInsertedExercise.findUnique({
      where: { id: exerciseId },
      include: {
        lesson: {
          include: {
            topic: {
              include: {
                subject: true,
              },
            },
          },
        },
      },
    });

    if (!exercise || exercise.studentId !== studentId) {
      throw new NotFoundException('Bài tập thực hành không tồn tại.');
    }

    const subjectCode = (exercise?.lesson?.topic?.subject?.code || '').toUpperCase();
    const subjectName = (exercise?.lesson?.topic?.subject?.name || '').toLowerCase();
    const lessonTitle = (exercise?.lesson?.title || '').toLowerCase();
    const exTitle = (exercise?.title || '').toLowerCase();
    const exDesc = (exercise?.description || '').toLowerCase();

    const isSql = subjectCode.includes('SQL') || subjectCode.includes('CSDL') ||
      subjectName.includes('sql') || subjectName.includes('cơ sở dữ liệu') || subjectName.includes('database') ||
      lessonTitle.includes('sql') || lessonTitle.includes('cơ sở dữ liệu') || lessonTitle.includes('select') ||
      exTitle.includes('sql') || exTitle.includes('select') || exDesc.includes('select') || exDesc.includes('truy vấn');

    let hints: string[] = [];
    try {
      if (exercise.hintsJson) hints = JSON.parse(exercise.hintsJson);
    } catch (e) {}

    let isPassed = false;
    let score = 0;
    let aiFeedback: any = null;

    if (isSql) {
      const rawCode = dto.code || '';
      const cleanCode = rawCode.trim();
      const hasPlaceholder = !cleanCode || cleanCode.includes('...') || cleanCode.includes('SELECT * FROM ...');

      let feedbackSummary = '';
      let sqlAiFeedbackObj: any = null;

      if (hasPlaceholder) {
        isPassed = false;
        score = 0;
        sqlAiFeedbackObj = await this.aiGenerator.generateSqlAiFeedback(
          exercise.title || 'Bài tập thực hành SQL',
          exercise.description || exercise.title || '',
          rawCode,
          'WRONG_ANSWER',
          false,
          'Mã nguồn còn chứa ký tự giữ chỗ (...) hoặc chưa viết truy vấn SQL hoàn thiện.',
        );
        feedbackSummary = sqlAiFeedbackObj.feedback || 'Mã nguồn còn chứa ký tự giữ chỗ (...) hoặc chưa viết truy vấn SQL hoàn thiện.';
      } else {
        const initScript = exercise.sampleInput || `
CREATE TABLE IF NOT EXISTS sinh_vien (id INT PRIMARY KEY, ho_ten VARCHAR(100), diem_tb FLOAT, lop VARCHAR(50));
INSERT OR IGNORE INTO sinh_vien VALUES (1, 'Nguyễn Văn A', 8.5, 'CNTT1'), (2, 'Trần Thị B', 6.0, 'CNTT1'), (3, 'Lê Văn C', 9.0, 'CNTT2'), (4, 'Phạm Thị D', 4.5, 'CNTT2');
CREATE TABLE IF NOT EXISTS nhan_vien (id INT PRIMARY KEY, ho_ten VARCHAR(100), phong_ban VARCHAR(50), luong INT);
INSERT OR IGNORE INTO nhan_vien VALUES (1, 'Nguyễn An', 'IT', 18000000), (2, 'Trần Bình', 'Marketing', 12000000), (3, 'Lê Chi', 'IT', 22000000);
CREATE TABLE IF NOT EXISTS san_pham (id INT PRIMARY KEY, ten_san_pham VARCHAR(100), gia INT, so_luong INT);
INSERT OR IGNORE INTO san_pham VALUES (1, 'Laptop Dell XPS', 19500000, 15), (2, 'MacBook Air M2', 24900000, 8), (3, 'Chuột Logitech', 450000, 50);
`;
        const expectedQuery = exercise.sampleOutput || '';

        let judgeRes: any;
        if (expectedQuery && expectedQuery.trim() !== '') {
          judgeRes = this.sqlJudgeService.judge(initScript, expectedQuery, cleanCode);
        } else {
          const runRes = this.sqlJudgeService.runQuery(initScript, cleanCode);
          judgeRes = {
            success: runRes.success && runRes.rows && runRes.rows.length > 0,
            verdict: runRes.success && runRes.rows && runRes.rows.length > 0 ? 'ACCEPTED' : (runRes.error ? 'SYNTAX_ERROR' : 'WRONG_ANSWER'),
            score: runRes.success && runRes.rows && runRes.rows.length > 0 ? 100 : 0,
            detailedLogs: runRes.error || (runRes.success ? `Thực thi SQL thành công (${runRes.rows.length} dòng dữ liệu trả về)` : 'Không có dữ liệu trả về'),
          };
        }

        isPassed = judgeRes.verdict === 'ACCEPTED';
        score = isPassed ? 100 : (judgeRes.score || 0);

        sqlAiFeedbackObj = await this.aiGenerator.generateSqlAiFeedback(
          exercise.title || 'Bài tập thực hành SQL',
          exercise.description || exercise.title || '',
          rawCode,
          judgeRes.verdict,
          isPassed,
          judgeRes.detailedLogs,
        );
        feedbackSummary = sqlAiFeedbackObj.feedback || (isPassed ? 'Câu lệnh SQL thực thi chính xác và đạt 100% kết quả yêu cầu!' : 'Câu lệnh SQL chưa đạt kết quả mong muốn.');
      }

      aiFeedback = {
        isPassed,
        score,
        summary: feedbackSummary,
        overview: sqlAiFeedbackObj?.overview,
        strengths: sqlAiFeedbackObj?.strengths,
        improvements: sqlAiFeedbackObj?.improvements,
        hints: hints.length > 0 ? hints : (sqlAiFeedbackObj?.improvements ? [sqlAiFeedbackObj.improvements] : []),
        suggestions: [
          isPassed
            ? 'Thực thi SQL thành công! Bạn đã nắm vững cú pháp truy vấn của bài học.'
            : 'Hãy kiểm tra lại điều kiện lọc (WHERE) hoặc danh sách cột truy vấn (SELECT) theo đề bài.',
        ],
      };
    } else {
      const aiEval = await this.aiGenerator.evaluateAiInsertedWebCodeWithGemini(
        exercise.title || 'Bài tập thực hành bổ trợ AI',
        exercise.description || exercise.title || '',
        dto.code || '',
        exercise.sampleInput || '',
        exercise.sampleOutput || '',
      );

      isPassed = aiEval.isPassed;
      score = aiEval.score;

      aiFeedback = {
        isPassed: aiEval.isPassed,
        score: aiEval.score,
        summary: aiEval.feedback,
        overview: aiEval.overview,
        strengths: aiEval.strengths,
        improvements: aiEval.improvements,
        criteriaResults: aiEval.criteriaResults,
        hints,
        suggestions: [
          aiEval.isPassed
            ? 'Chương trình thực thi đạt yêu cầu! Bạn đã nắm vững các thẻ phần tử của bài học.'
            : 'Hãy kiểm tra lại thông tin gợi ý hướng dẫn và bổ sung thêm các thẻ phần tử theo đề bài.',
        ],
      };
    }

    const updated = await this.prisma.aiInsertedExercise.update({
      where: { id: exerciseId },
      data: {
        studentCode: dto.code,
        studentLanguage: dto.language || (isSql ? 'sql' : 'html'),
        isCompleted: isPassed,
        completedAt: isPassed ? new Date() : null,
        aiFeedbackJson: JSON.stringify(aiFeedback),
      },
    });

    return {
      exerciseId,
      isCompleted: isPassed,
      aiFeedback,
    };
  }

  async runAiExerciseSql(exerciseId: string, code: string) {
    const exercise = await this.prisma.aiInsertedExercise.findUnique({
      where: { id: exerciseId },
    });

    if (!exercise) {
      throw new NotFoundException('Bài tập thực hành không tồn tại.');
    }

    const initScript = exercise.sampleInput || `
CREATE TABLE IF NOT EXISTS sinh_vien (id INT PRIMARY KEY, ho_ten VARCHAR(100), diem_tb FLOAT, lop VARCHAR(50));
INSERT OR IGNORE INTO sinh_vien VALUES (1, 'Nguyễn Văn A', 8.5, 'CNTT1'), (2, 'Trần Thị B', 6.0, 'CNTT1'), (3, 'Lê Văn C', 9.0, 'CNTT2'), (4, 'Phạm Thị D', 4.5, 'CNTT2');
CREATE TABLE IF NOT EXISTS nhan_vien (id INT PRIMARY KEY, ho_ten VARCHAR(100), phong_ban VARCHAR(50), luong INT);
INSERT OR IGNORE INTO nhan_vien VALUES (1, 'Nguyễn An', 'IT', 18000000), (2, 'Trần Bình', 'Marketing', 12000000), (3, 'Lê Chi', 'IT', 22000000);
CREATE TABLE IF NOT EXISTS san_pham (id INT PRIMARY KEY, ten_san_pham VARCHAR(100), gia INT, so_luong INT);
INSERT OR IGNORE INTO san_pham VALUES (1, 'Laptop Dell XPS', 19500000, 15), (2, 'MacBook Air M2', 24900000, 8), (3, 'Chuột Logitech', 450000, 50);
`;

    return this.sqlJudgeService.runQuery(initScript, code || '');
  }

  async getTeacherChallengeTest(lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { challengeTest: true },
    });

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    let learningObjectives: any[] = [];
    if (lesson.learningObjectivesJson) {
      try {
        learningObjectives = JSON.parse(lesson.learningObjectivesJson);
      } catch (e) {}
    }

    const test = lesson.challengeTest;
    let questions: any[] = [];
    if (test?.questionsJson) {
      try {
        questions = JSON.parse(test.questionsJson);
      } catch (e) {}
    }

    return {
      lessonId,
      hasTest: Boolean(test && test.isActive),
      passThreshold: test?.passThreshold || 90,
      timeLimitMinutes: test?.timeLimitMinutes || 15,
      maxAttempts: test?.maxAttempts || 2,
      cooldownHours: test?.cooldownHours || 24,
      isActive: test?.isActive ?? true,
      learningObjectives,
      questions,
    };
  }

  async saveTeacherChallengeTest(lessonId: string, dto: CreateChallengeTestDto) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    return this.prisma.lessonChallengeTest.upsert({
      where: { lessonId },
      create: {
        lessonId,
        questionsJson: dto.questionsJson,
        passThreshold: dto.passThreshold || 90,
        timeLimitMinutes: dto.timeLimitMinutes || 15,
        maxAttempts: dto.maxAttempts || 2,
        cooldownHours: dto.cooldownHours || 24,
        isActive: dto.isActive !== undefined ? Boolean(dto.isActive) : true,
      },
      update: {
        questionsJson: dto.questionsJson,
        passThreshold: dto.passThreshold !== undefined ? dto.passThreshold : 90,
        timeLimitMinutes: dto.timeLimitMinutes !== undefined ? dto.timeLimitMinutes : 15,
        maxAttempts: dto.maxAttempts !== undefined ? dto.maxAttempts : 2,
        cooldownHours: dto.cooldownHours !== undefined ? dto.cooldownHours : 24,
        isActive: dto.isActive !== undefined ? Boolean(dto.isActive) : true,
      },
    });
  }

  async saveTeacherLearningObjectives(lessonId: string, objectives: any[]) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    return this.prisma.lesson.update({
      where: { id: lessonId },
      data: {
        learningObjectivesJson: JSON.stringify(objectives),
      },
    });
  }

  async generateTeacherLearningObjectives(lessonId: string, dto?: GenerateObjectivesDto) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { include: { subject: true } } },
    });
    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    const subjectName = lesson.topic?.subject?.name;
    const subjectCode = lesson.topic?.subject?.code;

    return this.aiGenerator.generateLearningObjectives(
      lesson.title,
      lesson.content || undefined,
      dto?.customPrompt,
      subjectName,
      subjectCode,
    );
  }

  async generateTeacherChallengeTest(lessonId: string, dto?: GenerateChallengePromptDto) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { include: { subject: true } } },
    });
    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    const subjectName = lesson.topic?.subject?.name;
    const subjectCode = lesson.topic?.subject?.code;

    let objectives: any[] = [];
    if (lesson.learningObjectivesJson) {
      try {
        objectives = JSON.parse(lesson.learningObjectivesJson);
      } catch (e) {}
    }

    if (objectives.length === 0) {
      const generatedLOs = await this.aiGenerator.generateLearningObjectives(
        lesson.title,
        lesson.content || undefined,
        undefined,
        subjectName,
        subjectCode,
      );
      objectives = generatedLOs.objectives;
    }

    const questions = await this.aiGenerator.generateChallengeTest(
      lesson.title,
      objectives,
      dto?.customPrompt,
      subjectName,
      subjectCode,
    );

    return {
      lessonId,
      learningObjectives: objectives,
      questions,
    };
  }

  async getTeacherPersonalizationStats(lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: { include: { subject: true } } },
    });

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    const [attempts, progresses] = await Promise.all([
      this.prisma.studentChallengeAttempt.findMany({
        where: { lessonId },
        include: {
          student: { select: { id: true, name: true, sbd: true, class: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studentLessonProgress.findMany({
        where: { lessonId, isCompleted: true },
        include: {
          student: { select: { id: true, name: true, sbd: true } },
        },
      }),
    ]);

    const totalAttempts = attempts.length;
    const passedAttempts = attempts.filter((a) => a.isPassed).length;
    const passRate = totalAttempts > 0 ? Math.round((passedAttempts / totalAttempts) * 100) : 0;

    const completedViaChallenge = progresses.filter((p) => p.completedVia === 'CHALLENGE').length;
    const completedViaNormal = progresses.filter((p) => p.completedVia !== 'CHALLENGE').length;

    return {
      lessonTitle: lesson.title,
      subjectName: lesson.topic?.subject?.name,
      totalAttempts,
      passedAttempts,
      passRate,
      completedViaChallenge,
      completedViaNormal,
      recentAttempts: attempts.map((a) => ({
        id: a.id,
        studentName: a.student?.name || 'Học viên',
        studentSbd: a.student?.sbd,
        attemptNumber: a.attemptNumber,
        score: a.score,
        isPassed: a.isPassed,
        createdAt: a.createdAt,
      })),
    };
  }

  private evaluateWebDomStructure(rawCode: string, promptTitle: string): boolean {
    if (!rawCode || !rawCode.trim()) return false;

    const cleanCode = rawCode
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<head[\s\S]*?<\/head>/gi, '')
      .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
      .replace(/<html[\s\S]*?>/gi, '')
      .replace(/<\/html>/gi, '')
      .replace(/<body[\s\S]*?>/gi, '')
      .replace(/<\/body>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*/g, '')
      .trim();

    const tagMatches = Array.from(cleanCode.matchAll(/<([a-z1-6]+)\b[^>]*>/gi))
      .map((m) => m[1].toLowerCase())
      .filter((t) => !['html', 'head', 'meta', 'title', 'body', 'style', 'script'].includes(t));

    const attrMatches = Array.from(cleanCode.matchAll(/\b(href|src|alt|id|class|style|target|type)\s*=/gi)).map((m) => m[1].toLowerCase());

    if (tagMatches.length === 0) return false;

    const titleLower = (promptTitle || '').toLowerCase();

    if (titleLower.includes('danh sách') || titleLower.includes('liên kết')) {
      const hasListTag = tagMatches.includes('ol') || tagMatches.includes('ul');
      const hasLiTag = tagMatches.includes('li');
      const hasLinkTag = tagMatches.includes('a') || attrMatches.includes('href');
      if (titleLower.includes('liên kết')) {
        return hasListTag && hasLiTag && hasLinkTag;
      }
      return hasListTag && hasLiTag;
    }

    if (titleLower.includes('tiêu đề') || titleLower.includes('h1')) {
      const hasHeading = tagMatches.some((t) => ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header'].includes(t));
      return hasHeading;
    }

    if (titleLower.includes('form') || titleLower.includes('ô nhập')) {
      return tagMatches.some((t) => ['form', 'input', 'textarea', 'button', 'select'].includes(t));
    }

    return tagMatches.length >= 1;
  }

  async getStudentPlacementResult(studentId: string, subjectId: string) {
    const res = await this.prisma.studentPlacementResult.findUnique({
      where: { studentId_subjectId: { studentId, subjectId } },
    });

    let skippedLessonIds: string[] = [];
    if (res?.skippedLessonIds) {
      try { skippedLessonIds = JSON.parse(res.skippedLessonIds); } catch (e) {}
    }

    const progressCount = await this.prisma.studentLessonProgress.count({
      where: {
        studentId,
        lesson: { topic: { subjectId } },
      },
    });

    const hasData = Boolean(res?.isCompleted || progressCount > 0);

    return {
      isCompleted: Boolean(res?.isCompleted),
      hasData,
      testScore: res?.testScore || 0,
      skippedLessonIds,
      createdAt: res?.createdAt || null,
    };
  }

  private extractSkillTagsForLesson(lessonTitle: string, loJson?: string | null): string[] {
    const tags: string[] = [];
    const lowerTitle = (lessonTitle || '').toLowerCase();

    if (loJson) {
      try {
        const parsed = JSON.parse(loJson);
        if (Array.isArray(parsed)) {
          for (const lo of parsed) {
            if (typeof lo === 'string') tags.push(lo);
            else if (lo?.title) tags.push(lo.title);
            else if (lo?.tag) tags.push(lo.tag);
            else if (lo?.skillTag) tags.push(lo.skillTag);
            else if (lo?.id) tags.push(lo.id);
          }
        }
      } catch (e) {}
    }

    if (lowerTitle.includes('nhập xuất') || lowerTitle.includes('cú pháp') || lowerTitle.includes('biến')) {
      tags.push('Input and Output', 'Syntax');
    }
    if (lowerTitle.includes('toán tử') || lowerTitle.includes('điều kiện') || lowerTitle.includes('if')) {
      tags.push('Operators', 'Decision');
    }
    if (lowerTitle.includes('vòng lặp') || lowerTitle.includes('for') || lowerTitle.includes('while')) {
      tags.push('Loop');
    }
    if (lowerTitle.includes('mảng')) {
      tags.push('Array');
    }
    if (lowerTitle.includes('hàm') || lowerTitle.includes('function')) {
      tags.push('Function');
    }
    if (lowerTitle.includes('xâu') || lowerTitle.includes('chuỗi') || lowerTitle.includes('string')) {
      tags.push('String');
    }
    if (lowerTitle.includes('con trỏ') || lowerTitle.includes('pointer')) {
      tags.push('Pointer');
    }
    if (lowerTitle.includes('đệ quy') || lowerTitle.includes('recursion')) {
      tags.push('Recursion');
    }

    return Array.from(new Set(tags));
  }

  async generatePlacementTest(
    studentId: string,
    subjectId: string,
    selfAssessedLessonIds: string[],
  ) {
    if (!selfAssessedLessonIds || selfAssessedLessonIds.length === 0) {
      return { questions: [], lessonIds: [] };
    }

    const lessons = await this.prisma.lesson.findMany({
      where: {
        id: { in: selfAssessedLessonIds },
        topic: { subjectId },
      },
      include: { challengeTest: true },
    });

    const lessonSkillMap: Record<string, string[]> = {};
    const allSkillsSet = new Set<string>();

    for (const l of lessons) {
      const skills = this.extractSkillTagsForLesson(l.title, l.learningObjectivesJson);
      lessonSkillMap[l.id] = skills;
      skills.forEach((s) => allSkillsSet.add(s));
    }

    const allSkillTags = Array.from(allSkillsSet);

    const remedialBankProblems = await this.prisma.remedialProblemBank.findMany({
      where: {
        subjectId,
        skillTag: { in: allSkillTags },
      },
    });

    const shuffleArray = <T>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const usedProblemIds = new Set<string>();
    const usedProblemTitles = new Set<string>();
    const questions: any[] = [];

    for (const l of lessons) {
      const lSkills = lessonSkillMap[l.id] || [];
      const matchingRemedial = remedialBankProblems.filter((p) => lSkills.includes(p.skillTag));

      const availableUnused = shuffleArray(
        matchingRemedial.filter(
          (p) => !usedProblemIds.has(p.id) && !usedProblemTitles.has(p.title.trim().toLowerCase())
        )
      );

      const targetCount = lessons.length === 1 ? 2 : 1;
      const selectedProblems = availableUnused.slice(0, targetCount);

      if (selectedProblems.length > 0) {
        for (const p of selectedProblems) {
          usedProblemIds.add(p.id);
          usedProblemTitles.add(p.title.trim().toLowerCase());

          let testCases = [];
          if (p.testCasesJson) {
            try {
              testCases = JSON.parse(p.testCasesJson);
            } catch (e) {}
          }

          questions.push({
            id: p.id,
            lessonId: l.id,
            lessonTitle: l.title,
            skillTag: p.skillTag,
            type: 'REMEDIAL_CODING',
            title: p.title,
            description: p.description,
            inputFormat: p.inputFormat,
            outputFormat: p.outputFormat,
            sampleInput: p.sampleInput,
            sampleOutput: p.sampleOutput,
            testCases,
            difficulty: p.difficulty,
            timeLimitMs: p.timeLimitMs,
            question: `[Thẻ Skill: ${p.skillTag}] ${p.title}: ${p.description}`,
            options: [
              `Kết quả mẫu: ${p.sampleOutput || 'Chính xác'} (Hoàn thành bài tập với các testcase)`,
              `Viết chương trình không kiểm soát dữ liệu đầu vào`,
              `Tắt biên dịch và không xử lý testcase`,
              `Không có kết quả đầu ra`,
            ],
            correctIndex: 0,
          });
        }
      } else if (l.challengeTest?.questionsJson) {
        let qList: any[] = [];
        try {
          qList = JSON.parse(l.challengeTest.questionsJson);
        } catch (e) {}
        const quizOnly = qList.filter((q) => q.type === 'QUIZ' && !usedProblemIds.has(q.id));
        const mapped = quizOnly.slice(0, 1).map((q) => {
          usedProblemIds.add(q.id);
          const { correctIndex, ...rest } = q;
          return { ...rest, lessonId: l.id, lessonTitle: l.title, skillTag: lSkills[0] || 'Tổng hợp' };
        });
        questions.push(...mapped);
      } else {
        const skillName = lSkills[0] || 'Căn bản';
        const qId = `place_${l.id}_1`;
        if (!usedProblemIds.has(qId)) {
          usedProblemIds.add(qId);
          questions.push({
            id: qId,
            lessonId: l.id,
            lessonTitle: l.title,
            skillTag: skillName,
            type: 'REMEDIAL_QUIZ',
            question: `[Thẻ Skill: ${skillName}] Bài "${l.title}": Khái niệm nào mô tả đúng nhất về nội dung cốt lõi của kỹ năng này?`,
            options: [
              `Nắm vững cú pháp, logic thực thi và vượt qua các testcase kiểm thử của ${l.title}`,
              `Chỉ đọc qua lý thuyết không chạy mã nguồn`,
              `Bỏ qua kiểm tra lỗi biên dịch`,
              `Không thể ứng dụng trong lập trình`,
            ],
            correctIndex: 0,
          });
        }
      }
    }

    return {
      subjectId,
      totalQuestions: questions.length,
      questions,
      selfAssessedLessonIds,
    };
  }

  async submitPlacementTest(
    studentId: string,
    subjectId: string,
    dto: {
      selfAssessedLessonIds: string[];
      answers: Record<string, any>;
      codingSolutions?: Record<string, string>;
      editorLanguage?: string;
    },
  ) {
    const lessons = await this.prisma.lesson.findMany({
      where: {
        id: { in: dto.selfAssessedLessonIds },
        topic: { subjectId },
      },
      include: { challengeTest: true },
    });

    const remedialBankProblems = await this.prisma.remedialProblemBank.findMany({
      where: { subjectId },
    });

    const problemMap = new Map<string, any>();
    remedialBankProblems.forEach((p) => problemMap.set(p.id, p));

    let totalQ = 0;
    let correctQ = 0;
    const lessonResultMap: Record<string, { total: number; correct: number; details?: any[] }> = {};
    const problemGradeResults: Record<string, { passed: boolean; score: number; passedCases: number; totalCases: number }> = {};

    for (const l of lessons) {
      const lSkills = this.extractSkillTagsForLesson(l.title, l.learningObjectivesJson);

      const codingKeys = Object.keys(dto.codingSolutions || {});
      const submittedForLesson = remedialBankProblems.filter(
        (p) => lSkills.includes(p.skillTag) && (codingKeys.includes(p.id) || dto.answers?.[p.id] !== undefined)
      );

      const targetProblems = submittedForLesson.length > 0
        ? submittedForLesson
        : remedialBankProblems.filter((p) => lSkills.includes(p.skillTag)).slice(0, 2);

      if (targetProblems.length > 0) {
        lessonResultMap[l.id] = { total: targetProblems.length, correct: 0, details: [] };

        for (const p of targetProblems) {
          totalQ++;
          const codeSolution = dto.codingSolutions?.[p.id] || (typeof dto.answers?.[p.id] === 'string' ? dto.answers[p.id] : null);
          const lang = dto.editorLanguage || 'cpp';

          let isCorrect = false;
          let testcasePassedCount = 0;
          let totalTestCasesCount = 1;

          if (codeSolution && typeof codeSolution === 'string' && codeSolution.trim().length > 0) {
            let testCases: Array<{ id: string; input: string; expectedOutput: string }> = [];
            if (p.testCasesJson) {
              try {
                const parsed = JSON.parse(p.testCasesJson);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  testCases = parsed.map((tc: any, index: number) => ({
                    id: tc.id || `tc_${index + 1}`,
                    input: tc.input || tc.stdin || '',
                    expectedOutput: tc.output || tc.expectedOutput || tc.stdout || '',
                  }));
                }
              } catch (e) {}
            }

            if (testCases.length === 0) {
              testCases.push({
                id: `sample_1`,
                input: p.sampleInput || '',
                expectedOutput: p.sampleOutput || '',
              });
            }

            totalTestCasesCount = testCases.length;

            try {
              const judgeResult = await this.judgeService.submit(
                `place_${studentId.slice(0, 6)}_${p.id.slice(0, 6)}`,
                p.id,
                codeSolution,
                lang,
                testCases,
                p.timeLimitMs || 3000,
                p.memoryLimitMb || 256,
              );

              testcasePassedCount = judgeResult.passedCases || 0;
              if (judgeResult.success || (totalTestCasesCount > 0 && (testcasePassedCount / totalTestCasesCount) >= 0.5)) {
                isCorrect = true;
              }
            } catch (err) {
              this.logger.error(`Placement judge error for problem ${p.id}: ${err.message}`);
              isCorrect = false;
            }
          }

          if (isCorrect) {
            correctQ++;
            lessonResultMap[l.id].correct++;
          }

          problemGradeResults[p.id] = {
            passed: isCorrect,
            score: Math.round((testcasePassedCount / totalTestCasesCount) * 100),
            passedCases: testcasePassedCount,
            totalCases: totalTestCasesCount,
          };

          lessonResultMap[l.id].details?.push({
            problemId: p.id,
            problemTitle: p.title,
            skillTag: p.skillTag,
            isCorrect,
            passedCases: testcasePassedCount,
            totalCases: totalTestCasesCount,
          });
        }
      } else {
        let qList: any[] = [];
        if (l.challengeTest?.questionsJson) {
          try { qList = JSON.parse(l.challengeTest.questionsJson); } catch (e) {}
        }
        const quizOnly = qList.filter((q) => q.type === 'QUIZ').slice(0, 2);

        if (quizOnly.length > 0) {
          lessonResultMap[l.id] = { total: quizOnly.length, correct: 0, details: [] };
          for (const q of quizOnly) {
            totalQ++;
            const ans = dto.answers[q.id];
            if (ans !== undefined && Number(ans) === Number(q.correctIndex)) {
              correctQ++;
              lessonResultMap[l.id].correct++;
            }
          }
        } else {
          lessonResultMap[l.id] = { total: 1, correct: 0, details: [] };
          totalQ++;
        }
      }
    }

    const testScore = totalQ > 0 ? Math.round((correctQ / totalQ) * 100) : 0;
    const skippedLessonIds: string[] = [];

    for (const [lId, stats] of Object.entries(lessonResultMap)) {
      if (stats.total > 0 && (stats.correct / stats.total) >= 0.5) {
        skippedLessonIds.push(lId);

        await this.prisma.studentLessonProgress.upsert({
          where: { studentId_lessonId: { studentId, lessonId: lId } },
          create: { studentId, lessonId: lId, isCompleted: true, completedVia: 'PLACEMENT' },
          update: { isCompleted: true, completedVia: 'PLACEMENT' },
        });
      }
    }

    const placement = await this.prisma.studentPlacementResult.upsert({
      where: { studentId_subjectId: { studentId, subjectId } },
      create: {
        studentId,
        subjectId,
        skippedLessonIds: JSON.stringify(skippedLessonIds),
        testScore,
        testResultsJson: JSON.stringify({ lessonResultMap, problemGradeResults }),
        isCompleted: true,
      },
      update: {
        skippedLessonIds: JSON.stringify(skippedLessonIds),
        testScore,
        testResultsJson: JSON.stringify({ lessonResultMap, problemGradeResults }),
        isCompleted: true,
      },
    });

    return {
      testScore,
      totalQuestions: totalQ,
      correctCount: correctQ,
      skippedLessonCount: skippedLessonIds.length,
      skippedLessonIds,
      problemGradeResults,
    };
  }

  async gradeSinglePlacementProblem(
    studentId: string,
    dto: {
      problemId: string;
      code: string;
      language?: string;
    },
  ) {
    const { problemId, code, language = 'cpp' } = dto;

    if (!code || code.trim().length === 0) {
      throw new BadRequestException('Mã nguồn không được để trống.');
    }

    const problem = await this.prisma.remedialProblemBank.findUnique({
      where: { id: problemId },
    });

    if (!problem) {
      throw new NotFoundException('Không tìm thấy dữ liệu bài tập.');
    }

    let testCases: Array<{ id: string; input: string; expectedOutput: string }> = [];
    if (problem.testCasesJson) {
      try {
        const parsed = JSON.parse(problem.testCasesJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          testCases = parsed.map((tc: any, index: number) => ({
            id: tc.id || `tc_${index + 1}`,
            input: tc.input || tc.stdin || '',
            expectedOutput: tc.output || tc.expectedOutput || tc.stdout || '',
          }));
        }
      } catch (e) {}
    }

    if (testCases.length === 0) {
      testCases.push({
        id: `sample_1`,
        input: problem.sampleInput || '',
        expectedOutput: problem.sampleOutput || '',
      });
    }

    const totalTestCases = testCases.length;

    try {
      const judgeResult = await this.judgeService.submit(
        `single_${studentId.slice(0, 6)}_${problemId.slice(0, 6)}`,
        problemId,
        code,
        language,
        testCases,
        problem.timeLimitMs || 3000,
        problem.memoryLimitMb || 256,
      );

      const passedCases = judgeResult.passedCases || 0;
      const score = Math.round((passedCases / totalTestCases) * 100);
      const isPassed = judgeResult.success || (totalTestCases > 0 && (passedCases / totalTestCases) >= 0.5);

      let verdictText = 'CHÍNH XÁC (ACCEPTED)';
      if (judgeResult.verdict === 'WRONG_ANSWER') verdictText = 'KẾT QUẢ SAI (WRONG ANSWER)';
      else if (judgeResult.verdict === 'COMPILATION_ERROR') verdictText = 'LỖI BIÊN DỊCH (COMPILATION ERROR)';
      else if (judgeResult.verdict === 'TIME_LIMIT_EXCEEDED') verdictText = 'QUÁ THỜI GIAN (TIME LIMIT EXCEEDED)';
      else if (judgeResult.verdict === 'RUNTIME_ERROR') verdictText = 'LỖI THỰC THI (RUNTIME ERROR)';
      else if (!isPassed) verdictText = 'CHƯA ĐẠT KẾT QUẢ KỲ VỌNG';

      const tcResults = judgeResult.testCaseResults || [];
      const maxRuntimeMs = tcResults.length > 0 ? Math.max(...tcResults.map((tc: any) => tc.runtimeMs || 0)) : 0;
      const totalRuntimeMs = tcResults.reduce((sum: number, tc: any) => sum + (tc.runtimeMs || 0), 0);
      const maxMemoryMb = tcResults.length > 0 ? Math.max(...tcResults.map((tc: any) => tc.memoryMb || 1.85)) : 1.85;

      return {
        success: isPassed,
        verdict: judgeResult.verdict || (isPassed ? 'ACCEPTED' : 'WRONG_ANSWER'),
        verdictText,
        score,
        passedCases,
        totalCases: totalTestCases,
        maxRuntimeMs,
        totalRuntimeMs,
        maxMemoryMb,
        detailedLogs: judgeResult.detailedLogs || '',
        testCaseResults: tcResults,
      };
    } catch (err: any) {
      this.logger.error(`Single problem judge error: ${err.message}`);
      return {
        success: false,
        verdict: 'JUDGE_ERROR',
        verdictText: 'LỖI CHẤM BÀI',
        score: 0,
        passedCases: 0,
        totalCases: totalTestCases,
        detailedLogs: err.message,
        testCaseResults: [],
      };
    }
  }

  async getStudentMasteryMap(studentId: string, subjectId: string) {
    try {
      const lessons = await this.prisma.lesson.findMany({
        where: { topic: { subjectId } },
        include: {
          problems: { select: { id: true } },
        },
      });

      const problemToLessonMap = new Map<string, { lessonId: string; loId: string }>();
      for (const lesson of lessons) {
        const loId = lesson.learningObjectivesJson
          ? (this.extractSkillTagsForLesson(lesson.title, lesson.learningObjectivesJson)[0] || 'Basic Code')
          : 'Basic Code';
        for (const p of lesson.problems) {
          problemToLessonMap.set(p.id, { lessonId: lesson.id, loId });
        }
      }

      const problemIds = Array.from(problemToLessonMap.keys());
      if (problemIds.length > 0) {
        const submissions = await this.prisma.contestSubmission.findMany({
          where: {
            studentId,
            problemId: { in: problemIds },
          },
          include: { result: true },
          orderBy: { createdAt: 'asc' },
        });

        const loSubmissionsMap: Record<string, any[]> = {};
        for (const sub of submissions) {
          const info = problemToLessonMap.get(sub.problemId);
          if (info) {
            const loId = info.loId;
            if (!loSubmissionsMap[loId]) loSubmissionsMap[loId] = [];
            loSubmissionsMap[loId].push(sub);
          }
        }

        for (const [loId, subList] of Object.entries(loSubmissionsMap)) {
          let pProb = 0.3;
          let totalAttempts = 0;
          let correctAttempts = 0;
          const pTransit = 0.15;
          const pSlip = 0.1;
          const pGuess = 0.2;

          for (const sub of subList) {
            totalAttempts++;
            const isCorrect = Boolean(sub.result?.success || sub.result?.verdict === 'ACCEPTED');
            if (isCorrect) correctAttempts++;

            let pObs: number;
            if (isCorrect) {
              const num = pProb * (1.0 - pSlip);
              const den = pProb * (1.0 - pSlip) + (1.0 - pProb) * pGuess;
              pObs = num / (den || 1.0);
            } else {
              const num = pProb * pSlip;
              const den = pProb * pSlip + (1.0 - pProb) * (1.0 - pGuess);
              pObs = num / (den || 1.0);
            }
            pProb = pObs + (1.0 - pObs) * (isCorrect ? pTransit : 0.05);
          }

          const dktMasteryPercent = Math.max(5.0, Math.min(99.0, Math.round(pProb * 1000) / 10.0));

          const existingScore = await this.prisma.studentMasteryScore.findFirst({
            where: { studentId, subjectId, learningObjectiveId: loId },
          });

          const finalMasteryPercent = existingScore
            ? Math.max(existingScore.masteryPercent, dktMasteryPercent)
            : dktMasteryPercent;

          await this.prisma.studentMasteryScore.upsert({
            where: {
              studentId_subjectId_learningObjectiveId: {
                studentId,
                subjectId,
                learningObjectiveId: loId,
              },
            },
            create: {
              studentId,
              subjectId,
              learningObjectiveId: loId,
              loTitle: loId,
              masteryPercent: finalMasteryPercent,
              totalAttempts,
              correctAttempts,
            },
            update: {
              masteryPercent: finalMasteryPercent,
              totalAttempts,
              correctAttempts,
            },
          });
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed to auto-sync student mastery map: ${err?.message}`);
    }

    const scores = await this.prisma.studentMasteryScore.findMany({
      where: { studentId, subjectId },
      orderBy: { masteryPercent: 'desc' },
    });

    const scoresWithFailures = await Promise.all(
      scores.map(async (s) => {
        const lessons = await this.prisma.lesson.findMany({
          where: { topic: { subjectId } },
          select: { id: true, title: true, learningObjectivesJson: true, problems: { select: { id: true } } },
        });

        const targetProblemIds: string[] = [];
        for (const l of lessons) {
          const tag = l.learningObjectivesJson
            ? (this.extractSkillTagsForLesson(l.title, l.learningObjectivesJson)[0] || 'Basic Code')
            : 'Basic Code';
          if (tag === s.learningObjectiveId) {
            targetProblemIds.push(...l.problems.map((p) => p.id));
          }
        }

        let consecutiveFailures = 0;
        if (targetProblemIds.length > 0) {
          const recentSubs = await this.prisma.contestSubmission.findMany({
            where: { studentId, problemId: { in: targetProblemIds } },
            include: { result: true },
            orderBy: { createdAt: 'desc' },
            take: 10,
          });

          for (const sub of recentSubs) {
            const isCorrect = Boolean(sub.result?.success || sub.result?.verdict === 'ACCEPTED');
            if (isCorrect) break;
            consecutiveFailures++;
          }
        }

        const dktScore = Math.max(0.01, s.masteryPercent / 100);
        const lightgbmResult = this.lightgbmPredictor.predict({
          watchedVideoPercent: 0.85,
          consecutiveFailures,
          dktMasteryScore: dktScore,
          avgTimePerAttemptSec: 120,
          errorSeverity: consecutiveFailures > 0 ? 0.8 : 0.2,
        });

        return {
          loId: s.learningObjectiveId,
          loTitle: s.loTitle,
          masteryPercent: s.masteryPercent,
          totalAttempts: s.totalAttempts,
          correctAttempts: s.correctAttempts,
          consecutiveFailures,
          riskPercent: lightgbmResult.dropoutRisk,
          lastAssessedAt: s.lastAssessedAt,
        };
      })
    );

    if (scoresWithFailures.length > 0) {
      try {
        const sortedByRisk = [...scoresWithFailures].sort((a, b) => (b.riskPercent ?? 0) - (a.riskPercent ?? 0));
        const sortedByMastery = [...scoresWithFailures].sort((a, b) => a.masteryPercent - b.masteryPercent);
        const weakest = sortedByRisk[0] || sortedByMastery[0];
        const strongest = [...scoresWithFailures].sort((a, b) => b.masteryPercent - a.masteryPercent)[0];

        if (weakest) {
          await this.prisma.studentTelemetryPrediction.upsert({
            where: { studentId_subjectId: { studentId, subjectId } },
            create: {
              studentId,
              subjectId,
              weakestSkillTitle: weakest.loTitle || weakest.loId,
              strongestSkillTitle: strongest?.loTitle || strongest?.loId,
              masteryPercent: Math.round(weakest.masteryPercent * 10) / 10,
              dropoutRisk: weakest.riskPercent ?? 50,
              pSuccess: Math.round((100 - (weakest.riskPercent ?? 50)) * 10) / 10,
              shouldIntervene: (weakest.riskPercent ?? 0) >= 50,
            },
            update: {
              weakestSkillTitle: weakest.loTitle || weakest.loId,
              strongestSkillTitle: strongest?.loTitle || strongest?.loId,
              masteryPercent: Math.round(weakest.masteryPercent * 10) / 10,
              dropoutRisk: weakest.riskPercent ?? 50,
              pSuccess: Math.round((100 - (weakest.riskPercent ?? 50)) * 10) / 10,
              shouldIntervene: (weakest.riskPercent ?? 0) >= 50,
              updatedAt: new Date(),
            },
          });
        }
      } catch (e: any) {
        this.logger.warn(`Could not sync student telemetry prediction: ${e?.message}`);
      }
    }

    return {
      studentId,
      subjectId,
      scores: scoresWithFailures,
    };
  }

  async getOrComputeTelemetryPrediction(studentId: string, subjectId: string) {
    const masteryData = await this.getStudentMasteryMap(studentId, subjectId);
    const scores = masteryData.scores || [];

    const sortedByRisk = [...scores].sort((a, b) => {
      const aFail = a.consecutiveFailures || 0;
      const bFail = b.consecutiveFailures || 0;
      if (aFail !== bFail) return bFail - aFail;
      return (b.riskPercent ?? 0) - (a.riskPercent ?? 0);
    });

    const sortedByMastery = [...scores].sort((a, b) => b.masteryPercent - a.masteryPercent);

    const weakest = sortedByRisk[0];
    const strongest = sortedByMastery[0];

    const consecutiveFailures = weakest?.consecutiveFailures || 0;
    const masteryPercent = weakest ? Math.round(weakest.masteryPercent * 10) / 10 : 41.6;

    const dktScore = Math.max(0.01, masteryPercent / 100);
    const featureVector = {
      watchedVideoPercent: 0.85,
      consecutiveFailures,
      dktMasteryScore: dktScore,
      avgTimePerAttemptSec: 120,
      errorSeverity: consecutiveFailures > 0 ? 0.8 : 0.2,
    };
    const lightgbmResult = this.lightgbmPredictor.predict(featureVector);
    const riskForecast = this.lightgbmPredictor.forecastNextSessions(featureVector, { horizon: 3 });

    const record = await this.prisma.studentTelemetryPrediction.upsert({
      where: { studentId_subjectId: { studentId, subjectId } },
      create: {
        studentId,
        subjectId,
        weakestSkillTitle: weakest?.loTitle || null,
        strongestSkillTitle: strongest?.loTitle || null,
        masteryPercent,
        dropoutRisk: lightgbmResult.dropoutRisk,
        pSuccess: lightgbmResult.pSuccess,
        shouldIntervene: lightgbmResult.shouldIntervene,
        featureImportanceJson: JSON.stringify(lightgbmResult.featureImportance),
        treeDecisionPathJson: JSON.stringify(lightgbmResult.treeDecisionPath),
      },
      update: {
        weakestSkillTitle: weakest?.loTitle || null,
        strongestSkillTitle: strongest?.loTitle || null,
        masteryPercent,
        dropoutRisk: lightgbmResult.dropoutRisk,
        pSuccess: lightgbmResult.pSuccess,
        shouldIntervene: lightgbmResult.shouldIntervene,
        featureImportanceJson: JSON.stringify(lightgbmResult.featureImportance),
        treeDecisionPathJson: JSON.stringify(lightgbmResult.treeDecisionPath),
        updatedAt: new Date(),
      },
    });

    return {
      id: record.id,
      studentId: record.studentId,
      subjectId: record.subjectId,
      weakestSkillTitle: record.weakestSkillTitle,
      strongestSkillTitle: record.strongestSkillTitle,
      masteryPercent: record.masteryPercent,
      dropoutRisk: record.dropoutRisk,
      pSuccess: record.pSuccess,
      shouldIntervene: record.shouldIntervene,
      interventionTier: lightgbmResult.interventionTier,
      localAttribution: lightgbmResult.localAttribution,
      featureImportance: lightgbmResult.featureImportance,
      treeDecisionPath: lightgbmResult.treeDecisionPath,
      riskForecast,
      updatedAt: record.updatedAt,
    };
  }

  async updateMasteryScore(
    studentId: string,
    subjectId: string,
    loId: string,
    isCorrect: boolean,
    loTitle?: string,
  ) {
    const existing = await this.prisma.studentMasteryScore.findUnique({
      where: { studentId_subjectId_learningObjectiveId: { studentId, subjectId, learningObjectiveId: loId } },
    });

    const total = (existing?.totalAttempts || 0) + 1;
    const correct = (existing?.correctAttempts || 0) + (isCorrect ? 1 : 0);
    const masteryPercent = Math.round((correct / total) * 100);

    return this.prisma.studentMasteryScore.upsert({
      where: { studentId_subjectId_learningObjectiveId: { studentId, subjectId, learningObjectiveId: loId } },
      create: {
        studentId,
        subjectId,
        learningObjectiveId: loId,
        loTitle: loTitle || loId,
        masteryPercent,
        totalAttempts: total,
        correctAttempts: correct,
      },
      update: {
        loTitle: loTitle || existing?.loTitle || loId,
        masteryPercent,
        totalAttempts: total,
        correctAttempts: correct,
      },
    });
  }

  async getTeacherClassMasteryOverview(subjectId: string) {
    const scores = await this.prisma.studentMasteryScore.findMany({
      where: { subjectId },
      include: {
        student: { select: { id: true, name: true, sbd: true, class: true } },
      },
    });

    const loMap: Record<string, { loTitle: string; studentCount: number; avgMastery: number; atRiskCount: number }> = {};

    for (const s of scores) {
      if (!loMap[s.learningObjectiveId]) {
        loMap[s.learningObjectiveId] = {
          loTitle: s.loTitle || s.learningObjectiveId,
          studentCount: 0,
          avgMastery: 0,
          atRiskCount: 0,
        };
      }
      const item = loMap[s.learningObjectiveId];
      item.studentCount++;
      item.avgMastery += s.masteryPercent;
      if (s.masteryPercent < 50) item.atRiskCount++;
    }

    const summary = Object.entries(loMap).map(([loId, val]) => ({
      loId,
      loTitle: val.loTitle,
      studentCount: val.studentCount,
      avgMasteryPercent: val.studentCount > 0 ? Math.round(val.avgMastery / val.studentCount) : 0,
      atRiskCount: val.atRiskCount,
    }));

    return {
      subjectId,
      totalAssessedRecords: scores.length,
      loSummary: summary,
    };
  }

  async getStudentRemedialNodes(studentId: string, lessonId: string) {
    return this.prisma.studentRemedialNode.findMany({
      where: { studentId, lessonId },
      orderBy: { attemptNumber: 'asc' },
    });
  }

  async evaluateStealthCheckpoint(
    studentId: string,
    lessonId: string,
    exerciseResults: { exerciseId: string; isPassed: boolean; learningObjectiveId?: string }[],
  ) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { topic: true },
    });

    if (!lesson) {
      throw new NotFoundException('Bài học không tồn tại.');
    }

    const subjectId = lesson.topic.subjectId;
    let correctCount = 0;
    const weakLOs: string[] = [];

    for (const res of exerciseResults) {
      const loId = res.learningObjectiveId || 'LO1';
      await this.updateMasteryScore(studentId, subjectId, loId, res.isPassed);

      if (res.isPassed) {
        correctCount++;
      } else {
        weakLOs.push(loId);
      }
    }

    const total = exerciseResults.length;
    const isPassed = total > 0 && (correctCount / total) >= 0.8;

    if (!isPassed) {
      const existingNodes = await this.prisma.studentRemedialNode.findMany({
        where: { studentId, lessonId },
      });
      const attemptNumber = existingNodes.length + 1;

      await this.prisma.studentRemedialNode.create({
        data: {
          studentId,
          lessonId,
          subjectId,
          attemptNumber,
          weakLOsJson: JSON.stringify(Array.from(new Set(weakLOs))),
          mistakeAnalysis: `Sinh viên làm chưa đạt bài đánh giá Stealth Checkpoint (${correctCount}/${total} câu đúng). Cần ôn lại các Chuẩn đầu ra: ${weakLOs.join(', ')}.`,
          isCompleted: false,
          isPassed: false,
        },
      });
    }

    return {
      lessonId,
      isPassed,
      totalExercises: total,
      correctCount,
      remedialInserted: !isPassed,
    };
  }

  async getSkillXaiDetail(studentId: string, subjectId: string, skillTag: string) {
    const lessons = await this.prisma.lesson.findMany({
      where: { topic: { subjectId } },
      include: {
        problems: { select: { id: true, title: true } },
      },
    });

    const targetProblemIds: string[] = [];
    const problemTitleMap = new Map<string, string>();

    for (const lesson of lessons) {
      const loId = lesson.learningObjectivesJson
        ? (this.extractSkillTagsForLesson(lesson.title, lesson.learningObjectivesJson)[0] || 'Basic Code')
        : 'Basic Code';

      if (loId === skillTag) {
        for (const p of lesson.problems) {
          targetProblemIds.push(p.id);
          problemTitleMap.set(p.id, p.title);
        }
      }
    }

    const submissions = targetProblemIds.length > 0
      ? await this.prisma.contestSubmission.findMany({
          where: {
            studentId,
            problemId: { in: targetProblemIds },
          },
          include: { result: true },
          orderBy: { createdAt: 'asc' },
        })
      : [];

    const pInit = 0.416;
    const pTransit = 0.15;
    const pSlip = 0.10;
    const pGuess = 0.20;

    let currentMastery = pInit;
    let totalAttempts = 0;
    let correctAttempts = 0;
    let consecutiveFailures = 0;
    let tempConsecutiveFailures = 0;
    let totalPositiveDelta = 0;
    let totalNegativeDelta = 0;

    const masteryTimeline: {
      index: number;
      createdAt: string;
      isCorrect: boolean;
      masteryBefore: number;
      masteryAfter: number;
      delta: number;
      problemTitle: string;
    }[] = [];

    masteryTimeline.push({
      index: 0,
      createdAt: submissions.length > 0 ? submissions[0].createdAt.toISOString() : new Date().toISOString(),
      isCorrect: true,
      masteryBefore: 0,
      masteryAfter: Math.round(pInit * 1000) / 10,
      delta: Math.round(pInit * 1000) / 10,
      problemTitle: 'Khởi tạo BKT (P₀ = 41.6%)',
    });

    for (const sub of submissions) {
      totalAttempts++;
      const isCorrect = Boolean(sub.result?.success || sub.result?.verdict === 'ACCEPTED');
      if (isCorrect) {
        correctAttempts++;
        tempConsecutiveFailures = 0;
      } else {
        tempConsecutiveFailures++;
      }

      const masteryBefore = currentMastery;

      let pObs: number;
      if (isCorrect) {
        const num = currentMastery * (1.0 - pSlip);
        const den = currentMastery * (1.0 - pSlip) + (1.0 - currentMastery) * pGuess;
        pObs = num / (den || 1.0);
      } else {
        const num = currentMastery * pSlip;
        const den = currentMastery * pSlip + (1.0 - currentMastery) * (1.0 - pGuess);
        pObs = num / (den || 1.0);
      }

      currentMastery = pObs + (1.0 - pObs) * (isCorrect ? pTransit : 0.05);
      currentMastery = Math.max(0.05, Math.min(0.99, currentMastery));

      const masteryBeforePct = Math.round(masteryBefore * 1000) / 10;
      const masteryAfterPct = Math.round(currentMastery * 1000) / 10;
      const delta = Math.round((masteryAfterPct - masteryBeforePct) * 10) / 10;

      if (delta > 0) totalPositiveDelta += delta;
      if (delta < 0) totalNegativeDelta += delta;

      masteryTimeline.push({
        index: totalAttempts,
        createdAt: sub.createdAt.toISOString(),
        isCorrect,
        masteryBefore: masteryBeforePct,
        masteryAfter: masteryAfterPct,
        delta,
        problemTitle: problemTitleMap.get(sub.problemId) || `Bài #${totalAttempts}`,
      });
    }

    consecutiveFailures = tempConsecutiveFailures;

    const finalMasteryPct = Math.round(currentMastery * 1000) / 10;
    const incorrectSubmissions = totalAttempts - correctAttempts;

    const avgDeltaPerCorrect = correctAttempts > 0 ? Math.round((totalPositiveDelta / correctAttempts) * 10) / 10 : 0;
    const avgDeltaPerIncorrect = incorrectSubmissions > 0 ? Math.round((totalNegativeDelta / incorrectSubmissions) * 10) / 10 : 0;

    let explanation = '';
    if (totalAttempts === 0) {
      explanation = `Chưa có dữ liệu nộp bài cho kỹ năng "${skillTag}". Điểm thành thạo mặc định là 41.6% (xác suất ban đầu P₀ theo chuẩn ACcoding benchmark).`;
    } else {
      explanation = `Bắt đầu từ xác suất ban đầu P₀ = 41.6%. `
        + `Qua ${totalAttempts} lần nộp bài (${correctAttempts} đúng, ${incorrectSubmissions} sai): `
        + `mỗi lần đúng tăng trung bình +${avgDeltaPerCorrect}% nhờ cập nhật Bayes P(L|Correct) và chuyển tiếp P(Transit)=${(pTransit * 100).toFixed(0)}%; `
        + `mỗi lần sai giảm trung bình ${avgDeltaPerIncorrect}% do P(L|Incorrect) với P(Slip)=${(pSlip * 100).toFixed(0)}%. `
        + `Kết quả cuối cùng: ${finalMasteryPct}%.`;
    }

    const bktBreakdown = {
      initialPrior: 41.6,
      correctSubmissions: correctAttempts,
      incorrectSubmissions,
      totalPositiveDelta: Math.round(totalPositiveDelta * 10) / 10,
      totalNegativeDelta: Math.round(totalNegativeDelta * 10) / 10,
      avgDeltaPerCorrect,
      avgDeltaPerIncorrect,
      pTransit: pTransit * 100,
      pSlip: pSlip * 100,
      pGuess: pGuess * 100,
      explanation,
    };

    const existingScore = await this.prisma.studentMasteryScore.findFirst({
      where: { studentId, subjectId, learningObjectiveId: skillTag },
    });
    const effectiveMastery = existingScore?.masteryPercent ?? finalMasteryPct;

    const dktScore = Math.max(0.01, effectiveMastery / 100);
    const accuracyPct = totalAttempts > 0 ? (correctAttempts / totalAttempts) * 100 : 41.6;

    const featureVector = {
      watchedVideoPercent: 0.85,
      consecutiveFailures,
      dktMasteryScore: dktScore,
      avgTimePerAttemptSec: 120,
      errorSeverity: consecutiveFailures > 0 ? 0.8 : 0.2,
    };
    const lightgbmResult = this.lightgbmPredictor.predict(featureVector);
    const riskForecast = this.lightgbmPredictor.forecastNextSessions(featureVector, { horizon: 3 });

    const riskFactors: { factor: string; value: number; impact: string; contribution: number; description: string }[] = [];

    riskFactors.push({
      factor: 'Số lần sai liên tiếp gần nhất',
      value: consecutiveFailures,
      impact: consecutiveFailures >= 2 ? 'negative' : 'positive',
      contribution: lightgbmResult.featureImportance.consecutiveFailures || 32.5,
      description: consecutiveFailures >= 2
        ? `${consecutiveFailures} lần sai liên tiếp — yếu tố rủi ro kích hoạt cảnh báo sớm từ LightGBM (ngưỡng can thiệp >= 18.5%).`
        : consecutiveFailures > 0
        ? `${consecutiveFailures} lần sai liên tiếp — mức ma sát nhẹ, chưa vượt ngưỡng can thiệp.`
        : `Không có lần sai liên tiếp — dấu hiệu tích cực, giảm đáng kể rủi ro.`,
    });

    riskFactors.push({
      factor: 'Điểm thành thạo DKT',
      value: effectiveMastery,
      impact: effectiveMastery >= 50 ? 'positive' : 'negative',
      contribution: lightgbmResult.featureImportance.dktMasteryScore || 36.8,
      description: effectiveMastery >= 75
        ? `Mastery ${effectiveMastery}% — xuất sắc, mô hình đánh giá kỹ năng vững chắc (-1.10 logit).`
        : effectiveMastery >= 50
        ? `Mastery ${effectiveMastery}% — trung bình khá, cần tiếp tục thực hành để củng cố.`
        : `Mastery ${effectiveMastery}% — dưới 50%, mô hình LightGBM đánh giá hổng kiến thức (+1.30 logit).`,
    });

    riskFactors.push({
      factor: 'Tỷ lệ làm đúng thực tế',
      value: Math.round(accuracyPct * 10) / 10,
      impact: accuracyPct >= 50 ? 'positive' : 'negative',
      contribution: lightgbmResult.featureImportance.problemAcRate || 15.2,
      description: `${correctAttempts}/${totalAttempts} lần nộp đạt (${Math.round(accuracyPct)}%). `
        + (accuracyPct >= 60 ? 'Tỷ lệ cao, hỗ trợ giảm rủi ro.' : 'Tỷ lệ dưới kỳ vọng benchmark, góp phần tăng rủi ro.'),
    });

    const riskAnalysis = {
      dropoutRisk: lightgbmResult.dropoutRisk,
      pSuccess: lightgbmResult.pSuccess,
      shouldIntervene: lightgbmResult.shouldIntervene,
      interventionTier: lightgbmResult.interventionTier,
      featureImportance: lightgbmResult.featureImportance,
      localAttribution: lightgbmResult.localAttribution,
      treeDecisionPath: lightgbmResult.treeDecisionPath,
      riskFactors,
      riskForecast,
    };

    return {
      skillTag,
      masteryPercent: effectiveMastery,
      totalAttempts,
      correctAttempts,
      consecutiveFailures,
      lastAssessedAt: existingScore?.lastAssessedAt?.toISOString() || null,
      masteryTimeline,
      bktBreakdown,
      riskAnalysis,
    };
  }

  async getStudentAiNotifications(studentId: string, subjectId: string) {
    const notifications: {
      id: string;
      type: 'HIGH_RISK_REMEDIATION' | 'FAST_TRACK_EXCELLENCE' | 'ZPD_PRACTICE_RECOMMENDATION' | 'SYSTEM_INITIALIZATION';
      title: string;
      timestamp: string;
      createdAt: Date;
      reason: string;
      dktSkill: string;
      dktScore: number;
      lightgbmPrediction: {
        successProb: number;
        dropoutRisk: number;
      };
      aiAction: string;
      status: 'READ' | 'UNREAD';
    }[] = [];

    const standardAiActionText = 'Hệ thống dựa trên quá trình làm bài và phát hiện các kiến thức còn thiếu đã tự động cá nhân hóa bổ sung các bài tập phù hợp';

    const masteryScores = await this.prisma.studentMasteryScore.findMany({
      where: { studentId, subjectId },
    });
    const skillTitleMap = new Map<string, string>();
    masteryScores.forEach((m) => {
      skillTitleMap.set(m.learningObjectiveId, m.loTitle || m.learningObjectiveId);
    });

    const telemetry = await this.getOrComputeTelemetryPrediction(studentId, subjectId);

    const lessons = await this.prisma.lesson.findMany({
      where: { topic: { subjectId } },
      include: {
        problems: { select: { id: true, title: true } },
      },
    });

    const allProblemIds: string[] = [];
    const problemToSkillMap = new Map<string, { skill: string; title: string }>();

    for (const l of lessons) {
      const skill = l.learningObjectivesJson
        ? (this.extractSkillTagsForLesson(l.title, l.learningObjectivesJson)[0] || 'Basic Code')
        : 'Basic Code';
      for (const p of l.problems) {
        allProblemIds.push(p.id);
        problemToSkillMap.set(p.id, { skill, title: p.title });
        if (!skillTitleMap.has(skill)) {
          skillTitleMap.set(skill, skill);
        }
      }
    }

    const submissions = allProblemIds.length > 0
      ? await this.prisma.contestSubmission.findMany({
          where: { studentId, problemId: { in: allProblemIds } },
          include: { result: true },
          orderBy: { createdAt: 'asc' },
        })
      : [];

    const skillStateMap = new Map<string, {
      mastery: number;
      consecutiveFailures: number;
      consecutiveSuccesses: number;
    }>();

    const pInit = 0.3;
    const pTransit = 0.15;
    const pSlip = 0.1;
    const pGuess = 0.2;

    for (let i = 0; i < submissions.length; i++) {
      const sub = submissions[i];
      const meta = problemToSkillMap.get(sub.problemId);
      if (!meta) continue;

      const skillTag = meta.skill;
      const skillTitle = skillTitleMap.get(skillTag) || skillTag;
      const isCorrect = Boolean(sub.result?.success || sub.result?.verdict === 'ACCEPTED');

      let state = skillStateMap.get(skillTag);
      if (!state) {
        state = { mastery: pInit, consecutiveFailures: 0, consecutiveSuccesses: 0 };
      }

      if (isCorrect) {
        state.consecutiveSuccesses++;
        state.consecutiveFailures = 0;
      } else {
        state.consecutiveFailures++;
        state.consecutiveSuccesses = 0;
      }

      let pObs: number;
      if (isCorrect) {
        const num = state.mastery * (1.0 - pSlip);
        const den = state.mastery * (1.0 - pSlip) + (1.0 - state.mastery) * pGuess;
        pObs = num / (den || 1.0);
      } else {
        const num = state.mastery * pSlip;
        const den = state.mastery * pSlip + (1.0 - state.mastery) * (1.0 - pGuess);
        pObs = num / (den || 1.0);
      }
      state.mastery = Math.max(0.05, Math.min(0.99, pObs + (1.0 - pObs) * (isCorrect ? pTransit : 0.05)));
      skillStateMap.set(skillTag, state);

      const masteryPct = Math.round(state.mastery * 1000) / 10;
      const dktScore = Math.max(0.01, state.mastery);

      const lgb = this.lightgbmPredictor.predict({
        watchedVideoPercent: 0.85,
        consecutiveFailures: state.consecutiveFailures,
        dktMasteryScore: dktScore,
        avgTimePerAttemptSec: 120,
        errorSeverity: isCorrect ? 0.1 : 0.8,
      });

      if (!isCorrect) {
        notifications.push({
          id: `notif_sub_${sub.id}_${i}`,
          type: 'HIGH_RISK_REMEDIATION',
          title: `⚠️ Cảnh báo Nản chí & AI Agent đã can thiệp cho kỹ năng "${skillTitle}"`,
          timestamp: this.formatExactDateTime(sub.createdAt),
          createdAt: new Date(sub.createdAt),
          reason: `Bạn đã nộp sai ${state.consecutiveFailures > 1 ? `${state.consecutiveFailures} lần liên tiếp ` : ''}ở bài tập "${meta.title}".`,
          dktSkill: skillTitle,
          dktScore: masteryPct,
          lightgbmPrediction: {
            successProb: lgb.pSuccess,
            dropoutRisk: lgb.dropoutRisk,
          },
          aiAction: standardAiActionText,
          status: 'UNREAD',
        });
      } else if (state.consecutiveSuccesses >= 2 || masteryPct >= 75) {
        notifications.push({
          id: `notif_sub_${sub.id}_${i}`,
          type: 'FAST_TRACK_EXCELLENCE',
          title: `🌟 Dự đoán Năng lực Xuất sắc ở kỹ năng "${skillTitle}"`,
          timestamp: this.formatExactDateTime(sub.createdAt),
          createdAt: new Date(sub.createdAt),
          reason: state.consecutiveSuccesses > 1
            ? `Bạn đã giải thành công liên tiếp ${state.consecutiveSuccesses} bài tập ở kỹ năng "${skillTitle}".`
            : `Bạn đã giải thành công bài tập "${meta.title}". Điểm thành thạo DKT đạt mức xuất sắc ${masteryPct}%.`,
          dktSkill: skillTitle,
          dktScore: masteryPct,
          lightgbmPrediction: {
            successProb: lgb.pSuccess,
            dropoutRisk: lgb.dropoutRisk,
          },
          aiAction: standardAiActionText,
          status: 'READ',
        });
      } else {
        notifications.push({
          id: `notif_sub_${sub.id}_${i}`,
          type: 'ZPD_PRACTICE_RECOMMENDATION',
          title: `🎯 Đề xuất Bài tập Thích ứng ZPD cho kỹ năng "${skillTitle}"`,
          timestamp: this.formatExactDateTime(sub.createdAt),
          createdAt: new Date(sub.createdAt),
          reason: `Bạn đã hoàn thành bài tập "${meta.title}". Điểm thành thạo DKT đạt ${masteryPct}%.`,
          dktSkill: skillTitle,
          dktScore: masteryPct,
          lightgbmPrediction: {
            successProb: lgb.pSuccess,
            dropoutRisk: lgb.dropoutRisk,
          },
          aiAction: standardAiActionText,
          status: 'READ',
        });
      }
    }

    if (notifications.length === 0) {
      notifications.push({
        id: 'init_welcome',
        type: 'SYSTEM_INITIALIZATION',
        title: '🤖 Khởi tạo Ma trận Năng lực DKT & Mô hình LightGBM AI Agent',
        timestamp: this.formatExactDateTime(new Date()),
        createdAt: new Date(),
        reason: 'Hệ thống đã kết nối dữ liệu học phần và sẵn sàng giám sát tiến trình học tập cá nhân hóa.',
        dktSkill: 'Toàn bộ học phần',
        dktScore: 30.0,
        lightgbmPrediction: {
          successProb: telemetry?.pSuccess ?? 50.0,
          dropoutRisk: telemetry?.dropoutRisk ?? 25.0,
        },
        aiAction: standardAiActionText,
        status: 'UNREAD',
      });
    }

    notifications.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    return {
      subjectId,
      notifications,
    };
  }

  async getTeacherClassNotifications(subjectId: string) {
    const lessons = await this.prisma.lesson.findMany({
      where: { topic: { subjectId } },
      select: { id: true, title: true, problems: { select: { id: true } } },
    });
    const lessonIds = lessons.map((l) => l.id);
    const problemIds = Array.from(new Set(lessons.flatMap((l) => (l.problems || []).map((p) => p.id))));

    const notifications: any[] = [];

    let aiExercises = await this.prisma.aiInsertedExercise.findMany({
      where: lessonIds.length > 0 ? { lessonId: { in: lessonIds } } : undefined,
      include: {
        student: { select: { id: true, name: true, sbd: true } },
        lesson: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    if (aiExercises.length === 0) {
      aiExercises = await this.prisma.aiInsertedExercise.findMany({
        include: {
          student: { select: { id: true, name: true, sbd: true } },
          lesson: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
    }

    let lowMasteryScores = await this.prisma.studentMasteryScore.findMany({
      where: { masteryPercent: { lt: 60 } },
      include: {
        student: { select: { id: true, name: true, sbd: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    let telemetryRisks = await this.prisma.studentTelemetryPrediction.findMany({
      include: {
        student: { select: { id: true, name: true, sbd: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 20,
    });

    let problemSessions = await this.prisma.studentProblemSession.findMany({
      where: lessonIds.length > 0 ? {
        OR: [
          { lessonId: { in: lessonIds } },
          { problemId: { in: problemIds } },
        ],
      } : undefined,
      include: {
        student: { select: { id: true, name: true, sbd: true } },
        problem: { select: { id: true, title: true } },
      },
      orderBy: { lastActiveAt: 'desc' },
      take: 30,
    });
    if (problemSessions.length === 0) {
      problemSessions = await this.prisma.studentProblemSession.findMany({
        include: {
          student: { select: { id: true, name: true, sbd: true } },
          problem: { select: { id: true, title: true } },
        },
        orderBy: { lastActiveAt: 'desc' },
        take: 30,
      });
    }

    for (const t of telemetryRisks) {
      if (t.dropoutRisk >= 30 || t.shouldIntervene) {
        const isHigh = t.dropoutRisk >= 50;
        notifications.push({
          id: `notif_risk_tel_${t.id}`,
          type: 'HIGH_RISK_WARNING',
          title: `Cảnh báo rủi ro cao: Học sinh ${t.student?.name || 'Học sinh'}`,
          description: `Mô hình AI dự đoán rủi ro học tập/bỏ bài ${Math.round(t.dropoutRisk)}%. Lý do: Yếu ở kỹ năng "${t.weakestSkillTitle || 'Tổng hợp'}", tiến độ học gián đoạn.`,
          studentName: t.student?.name || 'Học sinh',
          studentSbd: t.student?.sbd || '---',
          riskLevel: isHigh ? 'HIGH' : 'MEDIUM',
          masteryScore: Math.round(t.masteryPercent || 35),
          acProbability: Math.round(t.pSuccess || 42),
          timestamp: this.formatExactDateTime(t.updatedAt || t.createdAt),
          createdAt: new Date(t.updatedAt || t.createdAt),
          actionRecommendation: 'Giáo viên cần hỗ trợ 1-1 hoặc kiểm tra mã nguồn nộp bài của học viên.',
        });
      }
    }

    for (const s of lowMasteryScores) {
      const stdName = s.student?.name || 'Học sinh';
      const stdSbd = s.student?.sbd || '---';
      if (!notifications.some((n) => n.studentSbd === stdSbd && n.type === 'HIGH_RISK_WARNING')) {
        notifications.push({
          id: `notif_risk_mas_${s.id}`,
          type: 'HIGH_RISK_WARNING',
          title: `Cảnh báo hổng kiến thức: Học sinh ${stdName}`,
          description: `Điểm thành thạo DKT cho Chuẩn đầu ra "${s.loTitle || s.learningObjectiveId}" hiện chỉ đạt ${Math.round(s.masteryPercent)}%.`,
          studentName: stdName,
          studentSbd: stdSbd,
          riskLevel: s.masteryPercent < 35 ? 'HIGH' : 'MEDIUM',
          masteryScore: Math.round(s.masteryPercent),
          acProbability: Math.round(s.masteryPercent * 1.1),
          timestamp: this.formatExactDateTime(s.createdAt),
          createdAt: new Date(s.createdAt),
          actionRecommendation: 'Hệ thống khuyến nghị giao thêm bài tập bổ sung cho chuẩn đầu ra này.',
        });
      }
    }

    for (const ai of aiExercises) {
      notifications.push({
        id: `notif_ai_ins_${ai.id}`,
        type: 'AI_INSERTION',
        title: `AI tự động chèn bài tập bổ sung cho ${ai.student?.name || 'Học sinh'}`,
        description: `Hệ thống dựa trên quá trình làm bài và phát hiện các kiến thức còn thiếu đã tự động cá nhân hóa bổ sung bài tập "${ai.title}" (Skill: ${ai.knowledgeTag || 'DKT Remedial'}).`,
        studentName: ai.student?.name || 'Học sinh',
        studentSbd: ai.student?.sbd || '---',
        riskLevel: 'LOW',
        masteryScore: 65,
        acProbability: 78,
        timestamp: this.formatExactDateTime(ai.createdAt),
        createdAt: new Date(ai.createdAt),
        actionRecommendation: 'Theo dõi kết quả làm bài tập bổ sung của học viên trên bảng Hoạt động.',
      });
    }

    for (const sess of problemSessions) {
      const isAC = sess.isSolved || sess.verdict === 'ACCEPTED' || sess.verdict === 'AC';
      const stdName = sess.student?.name || 'Học sinh';
      const stdSbd = sess.student?.sbd || '---';
      const probTitle = sess.problem?.title || 'Bài tập';

      notifications.push({
        id: `notif_sess_${sess.id}`,
        type: 'SUBMISSION_ALERT',
        title: isAC ? `Bài nộp đạt điểm tối đa (AC): ${stdName}` : `Bài tập thực hành: ${stdName}`,
        description: `Học sinh ${stdName} (${stdSbd}) vừa nộp bài "${probTitle}". Kết quả: ${sess.verdict || (isAC ? 'ACCEPTED' : 'IN_PROGRESS')} (${sess.score || (isAC ? 100 : 0)}đ).`,
        studentName: stdName,
        studentSbd: stdSbd,
        riskLevel: isAC ? 'LOW' : 'MEDIUM',
        masteryScore: isAC ? 85 : 48,
        acProbability: isAC ? 92 : 54,
        timestamp: this.formatExactDateTime(sess.lastActiveAt || sess.createdAt),
        createdAt: new Date(sess.lastActiveAt || sess.createdAt),
        actionRecommendation: isAC ? 'Học viên làm bài tốt, sẵn sàng cho bài tiếp theo.' : 'Xem chi tiết mã nguồn nộp bài để phản hồi.',
      });
    }

    const seenIds = new Set<string>();
    const uniqueNotifs = notifications.filter((n) => {
      if (seenIds.has(n.id)) return false;
      seenIds.add(n.id);
      return true;
    });

    uniqueNotifs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    return {
      subjectId,
      totalCount: uniqueNotifs.length,
      highRiskCount: uniqueNotifs.filter((n) => n.type === 'HIGH_RISK_WARNING').length,
      aiInsertCount: uniqueNotifs.filter((n) => n.type === 'AI_INSERTION').length,
      submissionCount: uniqueNotifs.filter((n) => n.type === 'SUBMISSION_ALERT').length,
      notifications: uniqueNotifs,
    };
  }

  async getTeacherClassActivities(subjectId: string) {
    const lessons = await this.prisma.lesson.findMany({
      where: { topic: { subjectId } },
      include: { problems: { select: { id: true } } },
    });
    const lessonIds = lessons.map((l) => l.id);
    const problemIds = Array.from(new Set(lessons.flatMap((l) => (l.problems || []).map((p) => p.id))));

    const activities: any[] = [];

    let problemSessions = await this.prisma.studentProblemSession.findMany({
      where: lessonIds.length > 0 ? {
        OR: [
          { lessonId: { in: lessonIds } },
          { problemId: { in: problemIds } },
        ],
      } : undefined,
      include: {
        student: { select: { id: true, name: true, sbd: true } },
        problem: { select: { id: true, title: true } },
      },
      orderBy: { lastActiveAt: 'desc' },
      take: 50,
    });

    if (problemSessions.length === 0) {
      problemSessions = await this.prisma.studentProblemSession.findMany({
        include: {
          student: { select: { id: true, name: true, sbd: true } },
          problem: { select: { id: true, title: true } },
        },
        orderBy: { lastActiveAt: 'desc' },
        take: 50,
      });
    }

    for (const sess of problemSessions) {
      const isAC = sess.isSolved || sess.verdict === 'ACCEPTED' || sess.verdict === 'AC';
      const isFailed = sess.verdict && sess.verdict !== 'PENDING' && !isAC;
      const probTitle = sess.problem?.title || 'Bài tập thực hành';
      const stdName = sess.student?.name || 'Học sinh';
      const stdSbd = sess.student?.sbd || '---';

      const latestSub = await this.prisma.contestSubmission.findFirst({
        where: { studentId: sess.studentId, problemId: sess.problemId },
        orderBy: { createdAt: 'desc' },
        include: { result: true },
      });

      activities.push({
        id: `act_sess_${sess.id}`,
        activityType: 'SUBMISSION',
        studentId: sess.studentId,
        problemId: sess.problemId,
        studentName: stdName,
        studentSbd: stdSbd,
        title: isAC
          ? `Nộp bài thành công (ACCEPTED): ${probTitle}`
          : isFailed
          ? `Nộp bài chưa đạt (${sess.verdict || 'WA'}): ${probTitle}`
          : `Đang thực hiện làm bài tập: ${probTitle}`,
        description: `Thời gian làm bài: ${Math.round((sess.durationSeconds || 0) / 60)} phút • Số lần nộp: ${sess.attemptCount || 1} lần • Điểm: ${sess.score || (isAC ? 100 : 0)}/100`,
        verdict: sess.verdict || (isAC ? 'ACCEPTED' : sess.score > 0 ? 'PARTIAL' : 'IN_PROGRESS'),
        score: sess.score || (isAC ? 100 : 0),
        status: isAC ? 'SUCCESS' : isFailed ? 'DANGER' : 'INFO',
        timestamp: this.formatExactDateTime(sess.lastActiveAt || sess.createdAt),
        createdAt: new Date(sess.lastActiveAt || sess.createdAt),
        problemTitle: probTitle,
        code: latestSub?.code || undefined,
        language: latestSub?.language || 'cpp',
        detailedLogs: latestSub?.result?.detailedLogs || undefined,
        passedCases: latestSub?.result?.passedCases || undefined,
        totalCases: latestSub?.result?.totalCases || undefined,
        runtimeMs: latestSub?.result?.runtimeMs || 0,
      });

    }

    let submissions = await this.prisma.contestSubmission.findMany({
      where: problemIds.length > 0 ? { problemId: { in: problemIds } } : undefined,
      include: {
        student: { select: { id: true, name: true, sbd: true } },
        problem: { select: { id: true, title: true } },
        result: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    if (submissions.length === 0) {
      submissions = await this.prisma.contestSubmission.findMany({
        include: {
          student: { select: { id: true, name: true, sbd: true } },
          problem: { select: { id: true, title: true } },
          result: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
    }

    for (const sub of submissions) {
      const isAC = sub.result?.verdict === 'ACCEPTED' || sub.result?.verdict === 'AC';
      const stdName = sub.student?.name || 'Học sinh';
      const stdSbd = sub.student?.sbd || '---';
      const probTitle = sub.problem?.title || 'Bài tập thực hành';

      activities.push({
        id: `act_sub_${sub.id}`,
        activityType: 'SUBMISSION',
        studentId: sub.studentId,
        problemId: sub.problemId,
        studentName: stdName,
        studentSbd: stdSbd,
        title: isAC ? `Nộp bài thành công (ACCEPTED): ${probTitle}` : `Nộp bài chưa đạt (${sub.result?.verdict || 'WA'}): ${probTitle}`,
        description: `Thời gian thực thi: ${sub.result?.runtimeMs || 0}ms • Điểm: ${sub.result?.score || 0}/100 • Ngôn ngữ: ${sub.language}`,
        verdict: sub.result?.verdict || 'PENDING',
        score: sub.result?.score || 0,
        status: isAC ? 'SUCCESS' : 'DANGER',
        timestamp: this.formatExactDateTime(sub.createdAt),
        createdAt: new Date(sub.createdAt),
        code: sub.code,
        language: sub.language,
        detailedLogs: sub.result?.detailedLogs || undefined,
        passedCases: sub.result?.passedCases || undefined,
        totalCases: sub.result?.totalCases || undefined,
        runtimeMs: sub.result?.runtimeMs || 0,
        problemTitle: probTitle,
      });

    }

    let lessonProgresses = await this.prisma.studentLessonProgress.findMany({
      where: lessonIds.length > 0 ? { lessonId: { in: lessonIds } } : undefined,
      include: {
        student: { select: { id: true, name: true, sbd: true } },
        lesson: { select: { id: true, title: true } },
      },
      orderBy: { lastWatchedAt: 'desc' },
      take: 30,
    });

    if (lessonProgresses.length === 0) {
      lessonProgresses = await this.prisma.studentLessonProgress.findMany({
        include: {
          student: { select: { id: true, name: true, sbd: true } },
          lesson: { select: { id: true, title: true } },
        },
        orderBy: { lastWatchedAt: 'desc' },
        take: 30,
      });
    }

    for (const prog of lessonProgresses) {
      const stdName = prog.student?.name || 'Học sinh';
      const stdSbd = prog.student?.sbd || '---';
      const lesTitle = prog.lesson?.title || 'Bài học';

      activities.push({
        id: `act_prog_${prog.id}`,
        activityType: 'CHALLENGE_ATTEMPT',
        studentId: prog.studentId,
        studentName: stdName,
        studentSbd: stdSbd,
        title: prog.isCompleted ? `Hoàn thành bài học: ${lesTitle}` : `Đang học video bài giảng: ${lesTitle}`,
        description: `Thời gian xem video: ${Math.round((prog.watchedSeconds || 0) / 60)} phút • Trạng thái: ${prog.isCompleted ? '100% (Đã xong)' : 'Đang theo dõi'}`,
        verdict: prog.isCompleted ? 'COMPLETED' : 'IN_PROGRESS',
        score: prog.isCompleted ? 100 : 50,
        status: prog.isCompleted ? 'SUCCESS' : 'INFO',
        timestamp: this.formatExactDateTime(prog.lastWatchedAt || prog.createdAt),
        createdAt: new Date(prog.lastWatchedAt || prog.createdAt),
        problemTitle: lesTitle,
      });
    }

    let aiExercises = await this.prisma.aiInsertedExercise.findMany({
      where: lessonIds.length > 0 ? { lessonId: { in: lessonIds } } : undefined,
      include: {
        student: { select: { id: true, name: true, sbd: true } },
        lesson: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    if (aiExercises.length === 0) {
      aiExercises = await this.prisma.aiInsertedExercise.findMany({
        include: {
          student: { select: { id: true, name: true, sbd: true } },
          lesson: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });
    }

    for (const ai of aiExercises) {
      activities.push({
        id: `act_ai_${ai.id}`,
        activityType: 'AI_INSERTION',
        studentId: ai.studentId,
        studentName: ai.student?.name || 'Học sinh',
        studentSbd: ai.student?.sbd || '---',
        title: `AI tự động bổ sung bài tập: ${ai.title}`,
        description: `Hệ thống dựa trên quá trình làm bài và phát hiện các kiến thức còn thiếu đã tự động cá nhân hóa bổ sung bài tập phù hợp (${ai.knowledgeTag || 'DKT Skill'}).`,
        verdict: ai.isCompleted ? 'SOLVED' : 'IN_PROGRESS',
        score: ai.isCompleted ? 100 : 0,
        status: 'WARNING',
        timestamp: this.formatExactDateTime(ai.createdAt),
        createdAt: new Date(ai.createdAt),
        skillTag: ai.knowledgeTag || 'DKT Skill',
        problemTitle: ai.title,
      });
    }

    let challengeAttempts = await this.prisma.studentChallengeAttempt.findMany({
      where: lessonIds.length > 0 ? { lessonId: { in: lessonIds } } : undefined,
      include: {
        student: { select: { id: true, name: true, sbd: true } },
        lesson: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    if (challengeAttempts.length === 0) {
      challengeAttempts = await this.prisma.studentChallengeAttempt.findMany({
        include: {
          student: { select: { id: true, name: true, sbd: true } },
          lesson: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });
    }

    for (const att of challengeAttempts) {
      activities.push({
        id: `act_cha_${att.id}`,
        activityType: 'CHALLENGE_ATTEMPT',
        studentId: att.studentId,
        studentName: att.student?.name || 'Học sinh',
        studentSbd: att.student?.sbd || '---',
        title: att.isPassed ? `Vượt qua Bài test Thử thách AI: ${att.lesson?.title}` : `Thử sức Bài test Thử thách chưa đạt: ${att.lesson?.title}`,
        description: `Kết quả: ${att.correctCount}/${att.totalQuestions} câu đúng • Điểm: ${Math.round(att.score)}% • Thời gian: ${Math.round(att.durationSeconds / 60)} phút`,
        verdict: att.isPassed ? 'PASSED' : 'FAILED',
        score: Math.round(att.score),
        status: att.isPassed ? 'SUCCESS' : 'INFO',
        timestamp: this.formatExactDateTime(att.createdAt),
        createdAt: new Date(att.createdAt),
        problemTitle: att.lesson?.title,
      });
    }

    let telemetryRisks = await this.prisma.studentTelemetryPrediction.findMany({
      include: {
        student: { select: { id: true, name: true, sbd: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 20,
    });

    for (const t of telemetryRisks) {
      const riskVal = Math.round(t.dropoutRisk || 0);
      const masteryVal = Math.round(t.masteryPercent || 0);
      const isHigh = riskVal >= 50 || t.shouldIntervene;

      activities.push({
        id: `act_risk_tel_${t.id}`,
        activityType: 'RISK_ALERT',
        studentId: t.studentId,
        studentName: t.student?.name || 'Học sinh',
        studentSbd: t.student?.sbd || '---',
        title: `Cảnh báo rủi ro học tập: Sinh viên ${t.student?.name || 'Học sinh'} (Mức rủi ro ${riskVal}%)`,
        description: `Phát hiện nguy cơ vướng mắc kiến thức (${t.weakestSkillTitle || 'Chủ đề DKT'}). Điểm thành thạo kỹ năng yếu nhất: ${masteryVal}% • Dự báo AI Telemetry rủi ro: ${riskVal}%.`,
        verdict: isHigh ? 'HIGH_RISK' : 'MEDIUM_RISK',
        riskPercent: riskVal,
        masteryPercent: masteryVal,
        score: riskVal,
        status: 'DANGER',
        timestamp: this.formatExactDateTime(t.updatedAt || t.createdAt),
        createdAt: new Date(t.updatedAt || t.createdAt),
        problemTitle: t.weakestSkillTitle || 'Cảnh báo rủi ro AI Telemetry',
      });
    }

    const realAlerts = await this.prisma.teacherAlert.findMany({
      where: {
        OR: [
          { subjectId },
          { subjectId: null },
        ],
        status: { in: ['OPEN', 'MONITORING', 'WAITING_TEACHER', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED'] },
      },
      include: {
        student: { select: { id: true, name: true, sbd: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    for (const alt of realAlerts) {
      let ev: any = {};
      try { ev = alt.evidenceJson ? JSON.parse(alt.evidenceJson) : {}; } catch (e) {}
      activities.push({
        id: `alert_case_${alt.id}`,
        alertId: alt.id,
        activityType: 'RISK_ALERT',
        studentId: alt.studentId,
        studentName: alt.student?.name || 'Học sinh',
        studentSbd: alt.student?.sbd || '---',
        title: alt.title,
        description: `Trường hợp cảnh báo sư phạm [${alt.priority}] • Tái diễn: ${ev.recurrenceCount || 1} lần • Trạng thái: ${alt.status}`,
        verdict: alt.priority === 'CRITICAL' ? 'CRITICAL_RISK' : alt.priority === 'HIGH' ? 'HIGH_RISK' : 'MEDIUM_RISK',
        riskPercent: Math.round((ev.dropoutRisk || 0.6) * 100),
        masteryPercent: Math.round(ev.dktMasteryPercent || (ev.dktMasteryScore ? ev.dktMasteryScore * 100 : 40)),
        score: Math.round((ev.dropoutRisk || 0.6) * 100),
        status: alt.priority === 'CRITICAL' ? 'DANGER' : alt.priority === 'HIGH' ? 'WARNING' : 'INFO',
        timestamp: this.formatExactDateTime(alt.updatedAt || alt.createdAt),
        createdAt: new Date(alt.updatedAt || alt.createdAt),
        skillTag: alt.skillTag,
        recurrenceCount: ev.recurrenceCount || 1,
        alertStatus: alt.status,
        priority: alt.priority,
        evidence: ev,
      });
    }

    const seenIds = new Set<string>();
    const uniqueActivities = activities.filter((a) => {
      if (seenIds.has(a.id)) return false;
      seenIds.add(a.id);
      return true;
    });

    uniqueActivities.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    return {
      subjectId,
      totalActivities: uniqueActivities.length,
      activities: uniqueActivities,
    };
  }

  private formatExactDateTime(date: Date): string {
    const d = new Date(date);
    const pad = (n: number) => String(n).padStart(2, '0');
    const hh = pad(d.getHours());
    const mm = pad(d.getMinutes());
    const ss = pad(d.getSeconds());
    const DD = pad(d.getDate());
    const MM = pad(d.getMonth() + 1);
    const YYYY = d.getFullYear();
    return `${hh}:${mm}:${ss}, ${DD}/${MM}/${YYYY}`;
  }
}

