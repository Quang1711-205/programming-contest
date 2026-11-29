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
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { GroupsService } from './groups.service';
import { ProblemsService } from '../problems/problems.service';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { JoinGroupDto } from './dto/join-group.dto';
import { UpdateAiCompareConfigDto } from './dto/update-ai-compare-config.dto';
import { CreateProblemDto } from '../problems/dto/create-problem.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';

@Controller('groups')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GroupsController {
  private readonly logger = new Logger(GroupsController.name);

  constructor(
    private readonly groupsService: GroupsService,
    private readonly problemsService: ProblemsService,
  ) {}

  @Post()
  @Roles('TEACHER', 'ADMIN')
  async createGroup(@Body() dto: CreateGroupDto, @GetUser() user: any) {
    this.logger.log(`Received createGroup request from user: ${user.sub}`);
    const group = await this.groupsService.createGroup(dto, user.sub);
    return {
      success: true,
      message: 'Tạo nhóm/tổ chức mới thành công.',
      group,
    };
  }

  @Patch(':id')
  @Roles('TEACHER', 'ADMIN')
  async updateGroup(
    @Param('id') id: string,
    @Body() dto: UpdateGroupDto,
    @GetUser() user: any,
  ) {
    this.logger.log(`Received updateGroup request for Group ID: ${id} from user: ${user.sub}`);
    const group = await this.groupsService.updateGroup(id, dto, user.sub, user.role);
    return {
      success: true,
      message: 'Cập nhật thông tin nhóm thành công.',
      group,
    };
  }

  @Delete(':id')
  @Roles('TEACHER', 'ADMIN')
  async deleteGroup(@Param('id') id: string, @GetUser() user: any) {
    this.logger.log(`Received deleteGroup request for Group ID: ${id} from user: ${user.sub}`);
    const result = await this.groupsService.deleteGroup(id, user.sub, user.role);
    return result;
  }

  @Post('join')
  @Roles('STUDENT')
  async joinGroup(@Body() dto: JoinGroupDto, @GetUser() user: any) {
    this.logger.log(`Received joinGroup request from student: ${user.sub}`);
    const membership = await this.groupsService.joinGroup(dto, user.sub);
    return {
      success: true,
      message: 'Tham gia nhóm/tổ chức thành công.',
      group: membership.group,
    };
  }

  @Get('teacher')
  @Roles('TEACHER', 'ADMIN')
  async getTeacherGroups(@GetUser() user: any) {
    this.logger.log(`Received getTeacherGroups request from user: ${user.sub} (role: ${user.role})`);
    const groups = await this.groupsService.getGroupsByTeacher(user.sub, user.role);
    return {
      success: true,
      groups,
    };
  }

  @Get('student')
  @Roles('STUDENT')
  async getStudentGroups(@GetUser() user: any) {
    this.logger.log(`Received getStudentGroups request from student: ${user.sub}`);
    const groups = await this.groupsService.getGroupsByStudent(user.sub);
    return {
      success: true,
      groups,
    };
  }

  @Get('ai-compare/config')
  @Roles('ADMIN', 'TEACHER')
  async getAiCompareConfig() {
    this.logger.log('Received getAiCompareConfig request');
    const config = await this.groupsService.getAiCompareConfig();
    return {
      success: true,
      config,
    };
  }

  @Post('ai-compare/config')
  @Roles('ADMIN')
  async updateAiCompareConfig(@Body() dto: UpdateAiCompareConfigDto) {
    this.logger.log(`Received updateAiCompareConfig request: ${JSON.stringify(dto)}`);
    const config = await this.groupsService.updateAiCompareConfig(dto);
    return {
      success: true,
      message: 'Cập nhật cấu hình giới hạn AI thành công!',
      config,
    };
  }

  @Get('ai-compare/usage-status')
  @Roles('TEACHER', 'ADMIN')
  async getAiCompareUsageStatus(@GetUser() user: any) {
    this.logger.log(`Received getAiCompareUsageStatus request from user: ${user.sub}`);
    const status = await this.groupsService.getAiCompareUsageStatus(user.sub);
    return {
      success: true,
      status,
    };
  }

  @Get(':id/members')
  @Roles('TEACHER', 'ADMIN')
  async getGroupMembers(@Param('id') id: string, @GetUser() user: any) {
    this.logger.log(`Received getGroupMembers request for Group ID: ${id} from user: ${user.sub}`);
    const members = await this.groupsService.getGroupMembers(id, user.sub, user.role);
    return {
      success: true,
      members,
    };
  }

  @Get(':id/members/:studentId/history')
  @Roles('TEACHER', 'ADMIN')
  async getGroupMemberHistory(
    @Param('id') groupId: string,
    @Param('studentId') studentId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('verdict') verdict?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @GetUser() user?: any,
  ) {
    this.logger.log(`Received getGroupMemberHistory request for Group ID: ${groupId}, Student ID: ${studentId} (page=${page}, limit=${limit}, startDate=${startDate}, endDate=${endDate}) from user: ${user?.sub}`);
    const history = await this.groupsService.getGroupMemberHistory(
      groupId,
      studentId,
      user?.sub,
      user?.role,
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 10,
      search,
      verdict,
      startDate,
      endDate,
    );
    return {
      success: true,
      ...history,
    };
  }

  @Get(':id/submissions')
  @Roles('TEACHER', 'ADMIN', 'STUDENT')
  async getGroupSubmissions(
    @Param('id') groupId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('verdict') verdict?: string,
    @GetUser() user?: any,
  ) {
    this.logger.log(`Received getGroupSubmissions request for Group ID: ${groupId} (page=${page}, limit=${limit}) from user: ${user?.sub}`);
    const data = await this.groupsService.getGroupSubmissions(
      groupId,
      user?.sub,
      user?.role,
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 10,
      search,
      verdict,
    );
    return {
      success: true,
      ...data,
    };
  }

  @Get(':id/student-stats')
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async getStudentGroupStats(
    @Param('id') groupId: string,
    @Query('studentId') studentId: string,
    @GetUser() user: any,
  ) {
    this.logger.log(`Received getStudentGroupStats for Group: ${groupId} from user: ${user.sub}`);
    const stats = await this.groupsService.getStudentGroupStats(
      groupId,
      studentId,
      user.sub,
      user.role,
    );
    return {
      success: true,
      ...stats,
    };
  }

  @Get(':id/student-skills')
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async getStudentGroupSkills(
    @Param('id') groupId: string,
    @Query('studentId') studentId: string,
    @Query('submissionId') submissionId: string,
    @GetUser() user: any,
  ) {
    this.logger.log(`Received getStudentGroupSkills for Group: ${groupId}, submissionId: ${submissionId} from user: ${user.sub}`);
    const skills = await this.groupsService.getStudentGroupSkills(
      groupId,
      studentId,
      user.sub,
      user.role,
      submissionId,
    );
    return {
      success: true,
      ...skills,
    };
  }

  @Get(':id/problems')
  async getGroupProblems(@Param('id') id: string, @GetUser() user: any) {
    this.logger.log(`Received getGroupProblems request for Group ID: ${id} from user: ${user.sub}`);
    const problems = await this.groupsService.getGroupProblems(id, user.sub, user.role);
    return {
      success: true,
      problems,
    };
  }

  @Post(':id/problems')
  @Roles('TEACHER', 'ADMIN')
  async createGroupProblem(
    @Param('id') groupId: string,
    @Body() dto: CreateProblemDto,
    @GetUser() user: any,
  ) {
    this.logger.log(`Received createGroupProblem request for Group ID: ${groupId} from teacher: ${user.sub}`);
    const problem = await this.problemsService.createProblem({
      ...dto,
      contestId: undefined,
      groupId,
    } as any);

    return {
      success: true,
      message: 'Tạo bài tập riêng cho nhóm thành công.',
      problem,
    };
  }

  @Post(':id/problems/import')
  @Roles('TEACHER', 'ADMIN')
  async importGroupProblems(
    @Param('id') groupId: string,
    @Body() body: { problems: any[] },
    @GetUser() user: any,
  ) {
    this.logger.log(`Received importGroupProblems request for Group ID: ${groupId} from teacher: ${user.sub}`);
    if (!body.problems || !Array.isArray(body.problems)) {
      throw new BadRequestException('Trường problems phải là một mảng.');
    }
    const count = await this.problemsService.importProblems(groupId, body.problems);
    return {
      success: true,
      message: `Nhập thành công ${count} bài tập.`,
      count,
    };
  }

  @Patch(':id/problems/:problemId/lock')
  @Roles('TEACHER', 'ADMIN')
  async toggleGroupProblemLock(
    @Param('id') groupId: string,
    @Param('problemId') problemId: string,
    @Body('isLocked') isLocked: boolean,
    @GetUser() user: any,
  ) {
    this.logger.log(`Received toggleGroupProblemLock request for Group: ${groupId}, Problem: ${problemId}, isLocked: ${isLocked}`);
    const problem = await this.groupsService.toggleGroupProblemLock(
      groupId,
      problemId,
      Boolean(isLocked),
      user.sub,
      user.role,
    );
    return {
      success: true,
      message: isLocked ? 'Đã khóa bài tập.' : 'Đã mở khóa bài tập.',
      problem,
    };
  }

  @Patch(':id/problems/lock-session')
  @Roles('TEACHER', 'ADMIN')
  async toggleSessionProblemsLock(
    @Param('id') groupId: string,
    @Body('session') session: number | undefined,
    @Body('isLocked') isLocked: boolean,
    @GetUser() user: any,
  ) {
    this.logger.log(`Received toggleSessionProblemsLock request for Group: ${groupId}, session: ${session}, isLocked: ${isLocked}`);
    const result = await this.groupsService.toggleSessionProblemsLock(
      groupId,
      session !== undefined && session !== null ? Number(session) : undefined,
      Boolean(isLocked),
      user.sub,
      user.role,
    );
    return {
      message: isLocked ? `Đã khóa ${result.count} bài tập.` : `Đã mở khóa ${result.count} bài tập.`,
      ...result,
    };
  }

  @Get(':id/analytics')
  @Roles('TEACHER', 'ADMIN')
  async getGroupAnalytics(@Param('id') id: string, @GetUser() user: any) {
    this.logger.log(`Received getGroupAnalytics request for Group ID: ${id} from teacher: ${user.sub}`);
    const analytics = await this.groupsService.getGroupAnalytics(id, user.sub, user.role);
    return {
      success: true,
      analytics,
    };
  }

  @Post(':id/problems/:problemId/compare-ai')
  @Roles('TEACHER', 'ADMIN')
  async compareProblemAlgorithms(
    @Param('id') groupId: string,
    @Param('problemId') problemId: string,
    @Body('forceRefresh') forceRefresh: boolean,
    @Query('forceRefresh') forceRefreshQuery: string,
    @GetUser() user: any,
  ) {
    const isForce = forceRefresh === true || forceRefreshQuery === 'true';
    this.logger.log(`Received compareProblemAlgorithms request for Group: ${groupId}, Problem: ${problemId} (forceRefresh=${isForce}) from user: ${user.sub}`);
    const data = await this.groupsService.compareProblemAlgorithms(groupId, problemId, user.sub, user.role, isForce);
    return {
      success: true,
      data,
    };
  }

  @Get(':id/problems/:problemId/compare-ai')
  @Roles('TEACHER', 'ADMIN')
  async getCompareProblemAlgorithms(
    @Param('id') groupId: string,
    @Param('problemId') problemId: string,
    @GetUser() user: any,
  ) {
    this.logger.log(`Received getCompareProblemAlgorithms (read-only DB) for Group: ${groupId}, Problem: ${problemId} from user: ${user.sub}`);
    const data = await this.groupsService.getSavedAiAnalysis(groupId, problemId, user.sub, user.role);
    return {
      success: true,
      data,
    };
  }

  @Get(':id/problems/:problemId/compare-ai-errors')
  @Roles('TEACHER', 'ADMIN')
  async getCompareProblemErrors(
    @Param('id') groupId: string,
    @Param('problemId') problemId: string,
    @GetUser() user: any,
  ) {
    this.logger.log(`Received getCompareProblemErrors (read-only DB) for Group: ${groupId}, Problem: ${problemId} from user: ${user.sub}`);
    const data = await this.groupsService.getSavedAiErrorAnalysis(groupId, problemId, user.sub, user.role);
    return {
      success: true,
      data,
    };
  }

  @Post(':id/problems/:problemId/compare-ai-errors')
  @Roles('TEACHER', 'ADMIN')
  async compareProblemErrors(
    @Param('id') groupId: string,
    @Param('problemId') problemId: string,
    @Body('forceRefresh') forceRefresh: boolean,
    @Query('forceRefresh') forceRefreshQuery: string,
    @GetUser() user: any,
  ) {
    const isForce = forceRefresh === true || forceRefreshQuery === 'true';
    this.logger.log(`Received compareProblemErrors request for Group: ${groupId}, Problem: ${problemId} (forceRefresh=${isForce}) from user: ${user.sub}`);
    const data = await this.groupsService.compareProblemErrors(groupId, problemId, user.sub, user.role, isForce);
    return {
      success: true,
      data,
    };
  }
}
