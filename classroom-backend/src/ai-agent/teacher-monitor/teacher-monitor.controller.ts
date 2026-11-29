import {
  Controller,
  Get,
  Patch,
  Post,
  Param,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { GetUser } from '../../auth/decorators/get-user.decorator';
import { TeacherMonitorService } from './teacher-monitor.service';

@Controller('teacher-monitor')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('TEACHER', 'ADMIN')
export class TeacherMonitorController {
  constructor(private readonly teacherMonitorService: TeacherMonitorService) {}

  @Get('groups/:groupId/learners')
  async getGroupLearnersLevel(
    @Param('groupId') groupId: string,
    @GetUser() user: any,
  ) {
    const teacherId = user?.sub || user?.id;
    const role = user?.role;
    return this.teacherMonitorService.getGroupLearnersLevel(groupId, teacherId, role);
  }

  @Get('groups/:groupId/learners/:studentId')
  async getLearnerSkillDetail(
    @Param('groupId') groupId: string,
    @Param('studentId') studentId: string,
    @GetUser() user: any,
  ) {
    const teacherId = user?.sub || user?.id;
    const role = user?.role;
    return this.teacherMonitorService.getLearnerSkillDetail(groupId, studentId, teacherId, role);
  }

  @Get('groups/:groupId/alerts')
  async getGroupAlerts(
    @Param('groupId') groupId: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @GetUser() user?: any,
  ) {
    const teacherId = user?.sub || user?.id;
    const role = user?.role;
    return this.teacherMonitorService.getGroupAlerts(
      groupId,
      { status, priority, page, limit },
      teacherId,
      role,
    );
  }

  @Get('alerts/:id')
  async getAlertDetail(
    @Param('id') alertId: string,
    @GetUser() user: any,
  ) {
    const teacherId = user?.sub || user?.id;
    const role = user?.role;
    return this.teacherMonitorService.getAlertDetail(alertId, teacherId, role);
  }

  @Patch('alerts/:id/acknowledge')
  @HttpCode(HttpStatus.OK)
  async acknowledgeAlert(
    @Param('id') alertId: string,
    @Body() body: { teacherNotes?: string },
    @GetUser() user: any,
  ) {
    const teacherId = user?.sub || user?.id;
    return this.teacherMonitorService.acknowledgeAlert(alertId, teacherId, body?.teacherNotes);
  }

  @Patch('alerts/:id/monitoring')
  @HttpCode(HttpStatus.OK)
  async markMonitoringAlert(
    @Param('id') alertId: string,
    @Body() body: { teacherNotes?: string },
    @GetUser() user: any,
  ) {
    const teacherId = user?.sub || user?.id;
    return this.teacherMonitorService.markMonitoringAlert(alertId, teacherId, body?.teacherNotes);
  }

  @Patch('alerts/:id/resolve')
  @HttpCode(HttpStatus.OK)
  async resolveAlert(
    @Param('id') alertId: string,
    @Body() body: { resolutionSummary: string; teacherNotes?: string },
    @GetUser() user: any,
  ) {
    if (!body?.resolutionSummary || !body.resolutionSummary.trim()) {
      throw new BadRequestException('Vui lòng cung cấp tóm tắt giải quyết (resolutionSummary).');
    }
    const teacherId = user?.sub || user?.id;
    return this.teacherMonitorService.resolveAlert(
      alertId,
      teacherId,
      body.resolutionSummary.trim(),
      body?.teacherNotes,
    );
  }

  @Patch('alerts/:id/dismiss')
  @HttpCode(HttpStatus.OK)
  async dismissAlert(
    @Param('id') alertId: string,
    @Body() body: { reason: string; teacherNotes?: string },
    @GetUser() user: any,
  ) {
    if (!body?.reason || !body.reason.trim()) {
      throw new BadRequestException('Vui lòng cung cấp lý do đóng cảnh báo (reason).');
    }
    const teacherId = user?.sub || user?.id;
    return this.teacherMonitorService.dismissAlert(
      alertId,
      teacherId,
      body.reason.trim(),
      body?.teacherNotes,
    );
  }

  @Post('alerts/:id/notes')
  @HttpCode(HttpStatus.OK)
  async addTeacherNote(
    @Param('id') alertId: string,
    @Body() body: { note: string },
    @GetUser() user: any,
  ) {
    if (!body?.note || !body.note.trim()) {
      throw new BadRequestException('Vui lòng nhập nội dung ghi chú (note).');
    }
    const teacherId = user?.sub || user?.id;
    return this.teacherMonitorService.addTeacherNote(alertId, teacherId, body.note.trim());
  }

  @Patch('decisions/:id/review')
  @HttpCode(HttpStatus.OK)
  async reviewPedagogicalDecision(
    @Param('id') decisionId: string,
    @Body() body: { approved: boolean; teacherNotes?: string; overrideActions?: any },
    @GetUser() user: any,
  ) {
    if (typeof body?.approved !== 'boolean') {
      throw new BadRequestException('Trường approved (boolean) là bắt buộc.');
    }
    const teacherId = user?.sub || user?.id;
    return this.teacherMonitorService.reviewPedagogicalDecision(decisionId, teacherId, body);
  }
}
