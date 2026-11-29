import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { GroupActivityAnalyticsService } from './group-activity-analytics.service';

@Controller('groups/:groupId/activity-analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('TEACHER', 'ADMIN')
export class GroupActivityAnalyticsController {
  constructor(private readonly service: GroupActivityAnalyticsService) {}

  @Get('overview')
  async getOverview(
    @Param('groupId') groupId: string,
    @Query('days') days?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const dayCount = days !== undefined ? parseInt(days, 10) : 30;
    const data = await this.service.getClassOverview(groupId, dayCount, startDate, endDate);
    return { success: true, data };
  }

  @Get('heatmap')
  async getHeatmap(
    @Param('groupId') groupId: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getHeatmap(groupId);
    return { success: true, data };
  }

  @Get('students')
  async getStudents(
    @Param('groupId') groupId: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getStudentList(groupId, {
      search,
      status,
      sortBy,
      sortOrder,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
    });
    return { success: true, data };
  }

  @Get('students/:studentId/overview')
  async getStudentOverview(
    @Param('groupId') groupId: string,
    @Param('studentId') studentId: string,
    @Query('days') days?: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const dayCount = days ? parseInt(days, 10) : 14;
    const data = await this.service.getStudentOverview(groupId, studentId, dayCount, user?.sub, user?.role);
    return { success: true, data };
  }

  @Get('students/:studentId/skills')
  async getStudentSkills(
    @Param('groupId') groupId: string,
    @Param('studentId') studentId: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getStudentSkills(groupId, studentId, user?.sub, user?.role);
    return { success: true, data };
  }

  @Get('students/:studentId/submissions')
  async getStudentSubmissions(
    @Param('groupId') groupId: string,
    @Param('studentId') studentId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('verdict') verdict?: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getStudentSubmissions(groupId, studentId, {
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
      search,
      verdict,
    });
    return { success: true, data };
  }

  @Get('submissions/:submissionId')
  async getSubmissionDetail(
    @Param('groupId') groupId: string,
    @Param('submissionId') submissionId: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getSubmissionDetail(groupId, submissionId);
    return { success: true, data };
  }

  @Get('alerts')
  async getAlerts(
    @Param('groupId') groupId: string,
    @Query('status') status?: string,
    @Query('studentId') studentId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getAlerts(groupId, {
      status,
      studentId,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
    });
    return { success: true, data };
  }

  @Patch('alerts/:alertId/read')
  async markAlertRead(
    @Param('groupId') groupId: string,
    @Param('alertId') alertId: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.updateAlertStatus(groupId, alertId, 'SEEN');
    return { success: true, data };
  }

  @Patch('alerts/:alertId/status')
  async updateAlertStatus(
    @Param('groupId') groupId: string,
    @Param('alertId') alertId: string,
    @Body('status') status: 'SEEN' | 'RESOLVED',
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.updateAlertStatus(groupId, alertId, status);
    return { success: true, data };
  }

  @Post('alerts/:alertId/notes')
  async addAlertNote(
    @Param('groupId') groupId: string,
    @Param('alertId') alertId: string,
    @Body('text') text: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const teacherName = user?.name || user?.username || 'Giảng viên';
    const data = await this.service.addTeacherAlertNote(groupId, alertId, user.sub, teacherName, text);
    return { success: true, data };
  }

  @Post('backfill')
  async backfill(
    @Param('groupId') groupId: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.backfillGroupSnapshots(groupId);
    return { success: true, data };
  }
}
