import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  HttpCode,
  HttpStatus,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { StudentsService } from './students.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'TEACHER')
export class StudentsController {
  private readonly logger = new Logger(StudentsController.name);

  constructor(private readonly studentsService: StudentsService) { }

  @Post('students')
  async create(@Body() createStudentDto: CreateStudentDto) {
    this.logger.log(`Creating single student profile: ${createStudentDto.sbd} - ${createStudentDto.name}`);
    const student = await this.studentsService.createStudent(createStudentDto);
    return {
      success: true,
      message: 'Tạo tài khoản học sinh thành công.',
      student,
    };
  }

  @Post('students/import')
  @UseInterceptors(FileInterceptor('file'))
  async importStudents(
    @UploadedFile() file: Express.Multer.File,
    @Body('contestId') contestId: string,
  ) {
    if (!file) {
      throw new BadRequestException('Vui lòng tải lên file CSV.');
    }
    this.logger.log(`Importing students from CSV for contest ID: ${contestId}`);
    return this.studentsService.importStudentsFromCsv(file.buffer, contestId);
  }

  @Get('students')
  async findAll(
    @Query('search') search?: string,
    @Query('school') school?: string,
    @Query('class') classField?: string,
    @Query('type') type?: 'candidate' | 'user',
    @Query('role') role?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
  ) {
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const skip = (pageNum - 1) * limitNum;

    this.logger.log(`Listing student profiles: page ${pageNum}, limit ${limitNum}, search: "${search || ''}", type: "${type || ''}", role: "${role || ''}"`);

    const { data, total } = await this.studentsService.getStudents({
      search,
      school,
      classField,
      type,
      role,
      skip,
      take: limitNum,
    });

    return {
      success: true,
      data,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    };
  }

  @Get('students/:id')
  async findOne(@Param('id') id: string) {
    this.logger.log(`Retrieving student profile details for ID: ${id}`);
    const student = await this.studentsService.getStudentById(id);
    return {
      success: true,
      student,
    };
  }

  @Patch('students/:id')
  async update(
    @Param('id') id: string,
    @Body() updateStudentDto: UpdateStudentDto,
  ) {
    this.logger.log(`Updating student profile ID: ${id}`);
    const student = await this.studentsService.updateStudent(id, updateStudentDto);
    return {
      success: true,
      message: 'Cập nhật thông tin học sinh thành công.',
      student,
    };
  }

  @Delete('students/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    this.logger.log(`Deleting student profile ID: ${id}`);
    await this.studentsService.deleteStudent(id);
  }

  @Post('students/:id/toggle-block')
  @Roles('ADMIN')
  async toggleBlock(@Param('id') id: string) {
    this.logger.log(`Toggling block status for user ID: ${id}`);
    return this.studentsService.toggleBlock(id);
  }

  @Get('students/:id/permissions')
  @Roles('ADMIN')
  async getUserPermissions(@Param('id') id: string) {
    this.logger.log(`Fetching granular permissions for user ID: ${id}`);
    return this.studentsService.getUserPermissions(id);
  }

  @Post('students/:id/permissions')
  @Roles('ADMIN')
  async updateUserPermissions(
    @Param('id') id: string,
    @Body() body: { groupIds: string[]; subjectIds: string[]; olympicContestIds?: string[] },
  ) {
    this.logger.log(`Updating granular permissions for user ID: ${id}`);
    return this.studentsService.updateUserPermissions(
      id,
      body.groupIds || [],
      body.subjectIds || [],
      body.olympicContestIds,
    );
  }

  @Get('contests/:contestId/join-codes')
  async getJoinCodes(@Param('contestId') contestId: string) {
    this.logger.log(`Exporting student join codes for contest ID: ${contestId}`);
    const joinCodes = await this.studentsService.getContestJoinCodes(contestId);
    return {
      success: true,
      joinCodes: joinCodes.map(jc => ({
        id: jc.id,
        code: jc.code,
        status: jc.status,
        expiresAt: jc.expiresAt,
        student: jc.student,
      })),
    };
  }

  @Post('contests/:contestId/join-codes/regenerate')
  async regenerateJoinCode(
    @Param('contestId') contestId: string,
    @Body('studentId') studentId: string,
  ) {
    this.logger.log(`Regenerating join code for student ID: ${studentId} in contest ID: ${contestId}`);
    const newCodeRecord = await this.studentsService.regenerateStudentJoinCode(contestId, studentId);
    return {
      success: true,
      message: 'Tái cấp mã dự thi thành công.',
      joinCode: newCodeRecord.code,
      expiresAt: newCodeRecord.expiresAt,
      student: {
        id: newCodeRecord.student.id,
        sbd: newCodeRecord.student.sbd,
        name: newCodeRecord.student.name,
      },
    };
  }

  @Get('analytics/contests/:contestId')
  async getContestAnalytics(@Param('contestId') contestId: string, @GetUser() user: any) {
    this.logger.log(`Retrieving contest analytics for contest ID: ${contestId}`);
    return this.studentsService.getContestAnalytics(contestId, user?.sub, user?.role, user?.email);
  }

  @Get('analytics/score-distribution')
  async getScoreDistribution(
    @Query('contestId') contestId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    this.logger.log(`Retrieving score distribution analytics for contest: ${contestId || 'all'}, dates: ${startDate} to ${endDate}`);
    return this.studentsService.getScoreDistributionData(contestId, startDate, endDate);
  }

  @Get('analytics/dashboard')
  async getDashboardAnalytics(
    @Query('contestId') contestId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    this.logger.log(`Retrieving main analytics dashboard statistics for contest: ${contestId || 'all'}, dates: ${startDate} to ${endDate}`);
    return this.studentsService.getDashboardAnalyticsData(contestId, startDate, endDate);
  }

  @Get('analytics/contests-list')
  async getContestsList() {
    this.logger.log('Retrieving contests list with analytical overview');
    return this.studentsService.getContestsList();
  }

  @Get('analytics/problems-list')
  async getProblemsList() {
    this.logger.log('Retrieving problems list with analytical overview');
    return this.studentsService.getProblemsList();
  }

  @Get('analytics/schools-list')
  async getSchoolsList() {
    this.logger.log('Retrieving schools list with analytical overview');
    return this.studentsService.getSchoolsList();
  }

  @Get('analytics/contests/:contestId/summary')
  async getContestAnalyticsSummary(@Param('contestId') contestId: string, @GetUser() user: any) {
    this.logger.log(`Retrieving contest analytics summary for: ${contestId}`);
    return this.studentsService.getContestAnalyticsSummary(contestId, user?.sub, user?.role, user?.email);
  }

  @Get('analytics/contests/:contestId/charts')
  async getContestAnalyticsCharts(@Param('contestId') contestId: string, @GetUser() user: any) {
    this.logger.log(`Retrieving contest analytics charts for: ${contestId}`);
    return this.studentsService.getContestAnalyticsCharts(contestId, user?.sub, user?.role, user?.email);
  }

  @Get('analytics/problems/:problemId/summary')
  async getProblemAnalyticsSummary(@Param('problemId') problemId: string) {
    this.logger.log(`Retrieving problem analytics summary for: ${problemId}`);
    return this.studentsService.getProblemAnalyticsSummary(problemId);
  }

  @Get('analytics/problems/:problemId/charts')
  async getProblemAnalyticsCharts(@Param('problemId') problemId: string) {
    this.logger.log(`Retrieving problem analytics charts for: ${problemId}`);
    return this.studentsService.getProblemAnalyticsCharts(problemId);
  }

  @Get('analytics/schools/:schoolId/summary')
  async getSchoolAnalyticsSummary(@Param('schoolId') schoolId: string) {
    this.logger.log(`Retrieving school analytics summary for: ${schoolId}`);
    return this.studentsService.getSchoolAnalyticsSummary(schoolId);
  }

  @Get('analytics/schools/:schoolId/charts')
  async getSchoolAnalyticsCharts(@Param('schoolId') schoolId: string) {
    this.logger.log(`Retrieving school analytics charts for: ${schoolId}`);
    return this.studentsService.getSchoolAnalyticsCharts(schoolId);
  }

  @Get('analytics/judge/summary')
  async getJudgeAnalyticsSummary() {
    this.logger.log('Retrieving judge worker analytics summary');
    return this.studentsService.getJudgeAnalyticsSummary();
  }

  @Get('analytics/judge/charts')
  async getJudgeAnalyticsCharts() {
    this.logger.log('Retrieving judge worker analytics charts');
    return this.studentsService.getJudgeAnalyticsCharts();
  }

  @Get('analytics/health')
  async getSystemHealth() {
    this.logger.log('Retrieving system health status');
    return this.studentsService.getSystemHealth();
  }
}
