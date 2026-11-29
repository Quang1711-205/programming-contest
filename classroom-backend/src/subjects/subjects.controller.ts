import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Req, Query } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { SubjectsService } from './subjects.service';
import { CreateSubjectDto, UpdateSubjectDto } from './dto/create-subject.dto';
import { CreateTopicDto, UpdateTopicDto } from './dto/create-topic.dto';
import { CreateLessonDto, UpdateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonProgressDto } from './dto/update-lesson-progress.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

@Controller('subjects')
export class SubjectsController {
  constructor(
    private readonly subjectsService: SubjectsService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  async findAll(@Req() req: any) {
    let user: any = req.user;
    if (!user && req.headers?.authorization?.startsWith('Bearer ')) {
      try {
        const token = req.headers.authorization.split(' ')[1];
        const secret = this.configService.get<string>('JWT_SECRET');
        user = await this.jwtService.verifyAsync(token, { secret });
      } catch (err) {
      }
    }
    return this.subjectsService.findAll(user);
  }

  @Post('lessons/:id/progress')
  @UseGuards(JwtAuthGuard)
  async updateLessonProgress(
    @Req() req: any,
    @Param('id') lessonId: string,
    @Body() dto: UpdateLessonProgressDto,
  ) {
    const studentId = req.user?.sub;
    return this.subjectsService.updateStudentLessonProgress(studentId, lessonId, dto);
  }

  @Get('lessons/:id/progress')
  @UseGuards(JwtAuthGuard)
  async getLessonProgress(@Req() req: any, @Param('id') lessonId: string) {
    const studentId = req.user?.sub;
    return this.subjectsService.getStudentLessonProgress(studentId, lessonId);
  }

  @Get(':id/progress')
  @UseGuards(JwtAuthGuard)
  async getSubjectProgress(@Req() req: any, @Param('id') subjectId: string) {
    const studentId = req.user?.sub;
    return this.subjectsService.getStudentSubjectProgress(studentId, subjectId);
  }

  @Get(':id/student-dashboard-analytics')
  @UseGuards(JwtAuthGuard)
  async getStudentSubjectDashboardAnalytics(@Req() req: any, @Param('id') subjectId: string) {
    const studentId = req.user?.sub;
    return this.subjectsService.getStudentSubjectDashboardAnalytics(studentId, subjectId);
  }

  @Get('teacher/lessons/:id/progress')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getTeacherLessonProgress(@Param('id') lessonId: string) {
    return this.subjectsService.getTeacherLessonProgress(lessonId);
  }

  @Get('teacher/:id/progress')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getTeacherSubjectProgress(@Param('id') subjectId: string) {
    return this.subjectsService.getTeacherSubjectProgress(subjectId);
  }

  @Get('teacher/:id/dashboard-analytics')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getTeacherSubjectDashboardAnalytics(
    @Param('id') subjectId: string,
    @Req() req: any,
  ) {
    const startDate = req.query?.startDate as string | undefined;
    const endDate = req.query?.endDate as string | undefined;
    const preset = req.query?.preset as string | undefined;
    return this.subjectsService.getTeacherSubjectDashboardAnalytics(subjectId, { startDate, endDate, preset });
  }

  @Get('teacher/:id/ai-insert-list')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getTeacherSubjectAiInsertList(@Param('id') subjectId: string) {
    return this.subjectsService.getTeacherSubjectAiInsertList(subjectId);
  }

  @Put('teacher/ai-insert/quiz/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async updateTeacherAiInsertQuiz(@Param('id') quizId: string, @Body() dto: any) {
    return this.subjectsService.updateTeacherAiInsertQuiz(quizId, dto);
  }

  @Put('teacher/ai-insert/exercise/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async updateTeacherAiInsertExercise(@Param('id') exerciseId: string, @Body() dto: any) {
    return this.subjectsService.updateTeacherAiInsertExercise(exerciseId, dto);
  }

  @Delete('teacher/ai-insert/quiz/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async deleteTeacherAiInsertQuiz(@Param('id') quizId: string) {
    return this.subjectsService.deleteTeacherAiInsertQuiz(quizId);
  }

  @Delete('teacher/ai-insert/exercise/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async deleteTeacherAiInsertExercise(@Param('id') exerciseId: string) {
    return this.subjectsService.deleteTeacherAiInsertExercise(exerciseId);
  }

  @Get('lessons/:id')
  async findLesson(@Param('id') id: string) {
    return this.subjectsService.findLesson(id);
  }

  @Get('topics/:topicId/lessons')
  async findTopicLessons(@Param('topicId') topicId: string) {
    return this.subjectsService.findTopicLessons(topicId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.subjectsService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async create(@Body() dto: CreateSubjectDto, @Req() req: any) {
    return this.subjectsService.create(dto, req.user?.sub);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async update(@Param('id') id: string, @Body() dto: UpdateSubjectDto) {
    return this.subjectsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async remove(@Param('id') id: string) {
    return this.subjectsService.remove(id);
  }

  @Post(':id/topics')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async createTopic(@Param('id') subjectId: string, @Body() dto: CreateTopicDto) {
    return this.subjectsService.createTopic(subjectId, dto);
  }

  @Put('topics/:topicId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async updateTopic(@Param('topicId') topicId: string, @Body() dto: UpdateTopicDto) {
    return this.subjectsService.updateTopic(topicId, dto);
  }

  @Delete('topics/:topicId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async removeTopic(@Param('topicId') topicId: string) {
    return this.subjectsService.removeTopic(topicId);
  }

  @Post('topics/:topicId/lessons')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async createLesson(
    @Param('topicId') topicId: string,
    @Body() body: CreateLessonDto & { problemIds?: string[] },
  ) {
    const { problemIds, ...dto } = body;
    return this.subjectsService.createLesson(topicId, dto, problemIds);
  }

  @Put('lessons/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async updateLesson(
    @Param('id') id: string,
    @Body() body: UpdateLessonDto & { problemIds?: string[] },
  ) {
    const { problemIds, ...dto } = body;
    return this.subjectsService.updateLesson(id, dto, problemIds);
  }

  @Delete('lessons/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async removeLesson(@Param('id') id: string) {
    return this.subjectsService.removeLesson(id);
  }

  @Get('teacher/:id/remedial-problems')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getRemedialProblems(@Param('id') subjectId: string) {
    return this.subjectsService.getRemedialProblems(subjectId);
  }

  @Post('teacher/:id/remedial-problems')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async createRemedialProblem(@Param('id') subjectId: string, @Body() dto: any) {
    return this.subjectsService.createRemedialProblem(subjectId, dto);
  }

  @Put('teacher/remedial-problems/:problemId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async updateRemedialProblem(@Param('problemId') problemId: string, @Body() dto: any) {
    return this.subjectsService.updateRemedialProblem(problemId, dto);
  }

  @Delete('teacher/remedial-problems/:problemId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async deleteRemedialProblem(@Param('problemId') problemId: string) {
    return this.subjectsService.deleteRemedialProblem(problemId);
  }

  @Get(':id/tool-configs')
  async getSubjectToolConfigs(@Param('id') subjectId: string) {
    return this.subjectsService.getSubjectToolConfigs(subjectId);
  }

  @Put(':id/tool-configs')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async updateSubjectToolConfigs(
    @Param('id') subjectId: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    const updatedBy = req.user?.email || req.user?.name || req.user?.sub || 'TEACHER';
    return this.subjectsService.updateSubjectToolConfigs(subjectId, dto, updatedBy);
  }

  @Get(':id/tool-permissions/students')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async getSubjectStudentsToolPermissions(@Param('id') subjectId: string) {
    return this.subjectsService.getSubjectStudentsToolPermissions(subjectId);
  }

  @Put(':id/tool-permissions/students/:studentId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async updateStudentToolOverride(
    @Param('id') subjectId: string,
    @Param('studentId') studentId: string,
    @Body() dto: any,
    @Req() req: any,
  ) {
    const updatedBy = req.user?.email || req.user?.name || req.user?.sub || 'TEACHER';
    return this.subjectsService.updateStudentToolOverride(subjectId, studentId, dto, updatedBy);
  }

  @Post(':id/tool-permissions/batch')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  async batchUpdateStudentsToolPermission(
    @Param('id') subjectId: string,
    @Body() body: { toolKey: string; studentIds: string[]; value: boolean | null },
    @Req() req: any,
  ) {
    const updatedBy = req.user?.email || req.user?.name || req.user?.sub || 'TEACHER';
    return this.subjectsService.batchUpdateStudentsToolPermission(
      subjectId,
      body.toolKey,
      body.studentIds || [],
      body.value,
      updatedBy,
    );
  }

  @Get('problems/:problemId/tool-configs')
  async getProblemToolConfigs(
    @Param('problemId') problemId: string,
    @Req() req: any,
    @Query('studentId') queryStudentId?: string,
  ) {
    const studentId = queryStudentId || req.user?.sub || req.user?.id;
    return this.subjectsService.getProblemToolConfigs(problemId, studentId);
  }
}

