import { Controller, Get, Param, UseGuards, Logger, Post, Body, HttpCode, HttpStatus, Query } from '@nestjs/common';
import { LogsService } from './logs.service';
import { CreateActivityLogDto } from './dto/create-activity-log.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('logs')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LogsController {
  private readonly logger = new Logger(LogsController.name);

  constructor(private readonly logsService: LogsService) {}

  @Post('activity')
  @HttpCode(HttpStatus.CREATED)
  @Roles('STUDENT')
  async createActivityLog(@Body() createActivityLogDto: CreateActivityLogDto) {
    this.logger.log(`Recording student activity log via REST: Action=${createActivityLogDto.action}`);
    const log = await this.logsService.createActivityLog(createActivityLogDto);
    return {
      success: true,
      log,
    };
  }

  @Get('teacher/contests/:contestId')
  @Roles('TEACHER', 'ADMIN')
  async getContestLogs(@Param('contestId') contestId: string) {
    this.logger.log(`Fetching activity logs for Contest ID: ${contestId}`);
    const logs = await this.logsService.getContestActivityLogs(contestId);
    return {
      success: true,
      logs,
    };
  }

  @Get('teacher/sessions/:sessionId')
  @Roles('TEACHER', 'ADMIN')
  async getSessionLogs(@Param('sessionId') sessionId: string) {
    this.logger.log(`Fetching activity logs for Session ID: ${sessionId}`);
    const logs = await this.logsService.getActivityLogsBySession(sessionId);
    return {
      success: true,
      logs,
    };
  }

  @Get('admin/audit')
  @Roles('ADMIN')
  async getSystemAuditLogs(@Query('targetUserId') targetUserId?: string) {
    this.logger.log(`Fetching system audit logs, targetUserId: ${targetUserId || 'ALL'}`);
    const logs = await this.logsService.getAuditLogs(targetUserId);
    return {
      success: true,
      logs,
    };
  }
}
