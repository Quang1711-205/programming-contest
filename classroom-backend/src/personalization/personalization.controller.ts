import { Controller, Get, Post, Put, Body, Param, UseGuards, Req } from '@nestjs/common';
import { PersonalizationService } from './personalization.service';
import { CreateChallengeTestDto } from './dto/create-challenge-test.dto';
import { SubmitChallengeDto } from './dto/submit-challenge.dto';
import { SubmitAiQuizDto, SubmitAiExerciseDto, GenerateObjectivesDto, GenerateChallengePromptDto } from './dto/ai-interaction.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

@Controller('personalization')
export class PersonalizationController {
  constructor(private readonly personalizationService: PersonalizationService) {}

  @Get('lessons/:lessonId/challenge/status')
  @UseGuards(JwtAuthGuard)
  async getStudentChallengeStatus(@Req() req: any, @Param('lessonId') lessonId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getStudentChallengeStatus(studentId, lessonId);
  }

  @Get('lessons/:lessonId/challenge/history')
  @UseGuards(JwtAuthGuard)
  async getChallengeHistory(@Req() req: any, @Param('lessonId') lessonId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getChallengeHistory(studentId, lessonId);
  }

  @Get('lessons/:lessonId/challenge')
  @UseGuards(JwtAuthGuard)
  async getStudentChallengeTest(@Req() req: any, @Param('lessonId') lessonId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getStudentChallengeTest(studentId, lessonId);
  }

  @Post('lessons/:lessonId/challenge/submit')
  @UseGuards(JwtAuthGuard)
  async submitStudentChallengeTest(
    @Req() req: any,
    @Param('lessonId') lessonId: string,
    @Body() dto: SubmitChallengeDto,
  ) {
    const studentId = req.user?.sub;
    return this.personalizationService.submitStudentChallengeTest(studentId, lessonId, dto);
  }

  @Get('lessons/:lessonId/ai-content')
  @UseGuards(JwtAuthGuard)
  async getStudentAiContent(@Req() req: any, @Param('lessonId') lessonId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getStudentAiContent(studentId, lessonId);
  }

  @Post('ai-quiz/:quizId/submit')
  @UseGuards(JwtAuthGuard)
  async submitAiQuiz(
    @Req() req: any,
    @Param('quizId') quizId: string,
    @Body() dto: SubmitAiQuizDto,
  ) {
    const studentId = req.user?.sub;
    return this.personalizationService.submitAiQuiz(studentId, quizId, dto);
  }

  @Post('ai-exercise/:exerciseId/submit')
  @UseGuards(JwtAuthGuard)
  async submitAiExercise(
    @Req() req: any,
    @Param('exerciseId') exerciseId: string,
    @Body() dto: SubmitAiExerciseDto,
  ) {
    const studentId = req.user?.sub;
    return this.personalizationService.submitAiExercise(studentId, exerciseId, dto);
  }

  @Post('ai-exercise/:exerciseId/run-sql')
  @UseGuards(JwtAuthGuard)
  async runAiExerciseSql(
    @Param('exerciseId') exerciseId: string,
    @Body() body: { code: string },
  ) {
    return this.personalizationService.runAiExerciseSql(exerciseId, body.code);
  }

  @Get('placement/:subjectId/result')
  @UseGuards(JwtAuthGuard)
  async getStudentPlacementResult(@Req() req: any, @Param('subjectId') subjectId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getStudentPlacementResult(studentId, subjectId);
  }

  @Get('onboarding-status/:subjectId')
  @UseGuards(JwtAuthGuard)
  async getStudentOnboardingStatus(@Req() req: any, @Param('subjectId') subjectId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getStudentPlacementResult(studentId, subjectId);
  }

  @Post('placement/:subjectId/generate')
  @UseGuards(JwtAuthGuard)
  async generatePlacementTest(
    @Req() req: any,
    @Param('subjectId') subjectId: string,
    @Body() body: { selfAssessedLessonIds: string[] },
  ) {
    const studentId = req.user?.sub;
    return this.personalizationService.generatePlacementTest(studentId, subjectId, body.selfAssessedLessonIds || []);
  }

  @Post('placement/:subjectId/submit')
  @UseGuards(JwtAuthGuard)
  async submitPlacementTest(
    @Req() req: any,
    @Param('subjectId') subjectId: string,
    @Body() body: {
      selfAssessedLessonIds: string[];
      answers: Record<string, any>;
      codingSolutions?: Record<string, string>;
      editorLanguage?: string;
    },
  ) {
    const studentId = req.user?.sub;
    return this.personalizationService.submitPlacementTest(studentId, subjectId, body);
  }

  @Post('placement/grade-problem')
  @UseGuards(JwtAuthGuard)
  async gradeSingleProblem(
    @Req() req: any,
    @Body() body: { problemId: string; code: string; language?: string },
  ) {
    const studentId = req.user?.sub;
    return this.personalizationService.gradeSinglePlacementProblem(studentId, body);
  }

  @Get('mastery/:subjectId')
  @UseGuards(JwtAuthGuard)
  async getStudentMasteryMap(@Req() req: any, @Param('subjectId') subjectId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getStudentMasteryMap(studentId, subjectId);
  }

  @Get('mastery/:subjectId/skill-xai/:skillTag')
  @UseGuards(JwtAuthGuard)
  async getSkillXaiDetail(
    @Req() req: any,
    @Param('subjectId') subjectId: string,
    @Param('skillTag') skillTag: string,
  ) {
    const studentId = req.user?.sub;
    return this.personalizationService.getSkillXaiDetail(studentId, subjectId, decodeURIComponent(skillTag));
  }

  @Get('telemetry-prediction/:subjectId')
  @UseGuards(JwtAuthGuard)
  async getTelemetryPrediction(@Req() req: any, @Param('subjectId') subjectId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getOrComputeTelemetryPrediction(studentId, subjectId);
  }

  @Get('notifications/:subjectId')
  @UseGuards(JwtAuthGuard)
  async getStudentAiNotifications(@Req() req: any, @Param('subjectId') subjectId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getStudentAiNotifications(studentId, subjectId);
  }

  @Get('remedial/:lessonId')
  @UseGuards(JwtAuthGuard)
  async getStudentRemedialNodes(@Req() req: any, @Param('lessonId') lessonId: string) {
    const studentId = req.user?.sub;
    return this.personalizationService.getStudentRemedialNodes(studentId, lessonId);
  }

  @Post('stealth/:lessonId/evaluate')
  @UseGuards(JwtAuthGuard)
  async evaluateStealthCheckpoint(
    @Req() req: any,
    @Param('lessonId') lessonId: string,
    @Body() body: { exerciseResults: any[] },
  ) {
    const studentId = req.user?.sub;
    return this.personalizationService.evaluateStealthCheckpoint(studentId, lessonId, body.exerciseResults || []);
  }

  @Get('teacher/mastery/:subjectId/overview')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getTeacherClassMasteryOverview(@Param('subjectId') subjectId: string) {
    return this.personalizationService.getTeacherClassMasteryOverview(subjectId);
  }

  @Get('teacher/lessons/:lessonId/challenge')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getTeacherChallengeTest(@Param('lessonId') lessonId: string) {
    return this.personalizationService.getTeacherChallengeTest(lessonId);
  }

  @Post('teacher/lessons/:lessonId/challenge')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async saveTeacherChallengeTest(
    @Param('lessonId') lessonId: string,
    @Body() dto: CreateChallengeTestDto,
  ) {
    return this.personalizationService.saveTeacherChallengeTest(lessonId, dto);
  }

  @Post('teacher/lessons/:lessonId/objectives')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async saveTeacherLearningObjectives(
    @Param('lessonId') lessonId: string,
    @Body() body: { objectives: any[] },
  ) {
    return this.personalizationService.saveTeacherLearningObjectives(lessonId, body.objectives);
  }

  @Post('teacher/lessons/:lessonId/generate-objectives')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async generateTeacherLearningObjectives(
    @Param('lessonId') lessonId: string,
    @Body() dto: GenerateObjectivesDto,
  ) {
    return this.personalizationService.generateTeacherLearningObjectives(lessonId, dto);
  }

  @Post('teacher/lessons/:lessonId/generate-challenge')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async generateTeacherChallengeTest(
    @Param('lessonId') lessonId: string,
    @Body() dto: GenerateChallengePromptDto,
  ) {
    return this.personalizationService.generateTeacherChallengeTest(lessonId, dto);
  }

  @Get('teacher/lessons/:lessonId/stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getTeacherPersonalizationStats(@Param('lessonId') lessonId: string) {
    return this.personalizationService.getTeacherPersonalizationStats(lessonId);
  }

  @Get('teacher/subjects/:subjectId/notifications')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getTeacherClassNotifications(@Param('subjectId') subjectId: string) {
    return this.personalizationService.getTeacherClassNotifications(subjectId);
  }

  @Get('teacher/subjects/:subjectId/activities')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getTeacherClassActivities(@Param('subjectId') subjectId: string) {
    return this.personalizationService.getTeacherClassActivities(subjectId);
  }
}
