import {
  Controller,
  Get,
  Put,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { GroupAgentService } from './group-agent.service';
import { UpdateGroupAgentPolicyDto } from './dto/update-group-agent-policy.dto';
import { SubmitQuizAnswerDto } from './dto/submit-quiz-answer.dto';
import { SubmitSocraticAnswerDto } from './dto/submit-socratic-answer.dto';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class GroupAgentController {
  constructor(private readonly service: GroupAgentService) {}

  @Get('groups/:groupId/agent/policy')
  @Roles('ADMIN')
  async getPolicy(@Param('groupId') groupId: string, @GetUser() user: any) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getGroupPolicy(groupId);
    return { success: true, data };
  }

  @Put('groups/:groupId/agent/policy')
  @Roles('ADMIN')
  async updatePolicy(
    @Param('groupId') groupId: string,
    @Body() dto: UpdateGroupAgentPolicyDto,
    @GetUser() user: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.updateGroupPolicy(groupId, dto, user.sub);
    return { success: true, data };
  }

  @Get('groups/:groupId/agent/decisions')
  @Roles('ADMIN')
  async getDecisions(
    @Param('groupId') groupId: string,
    @Query('studentId') studentId?: string,
    @Query('skillTag') skillTag?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @GetUser() user?: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getDecisions(groupId, {
      studentId,
      skillTag,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 25,
    });
    return { success: true, data };
  }

  @Get('groups/:groupId/agent/stats')
  @Roles('ADMIN')
  async getStats(@Param('groupId') groupId: string, @GetUser() user: any) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getAgentStats(groupId);
    return { success: true, data };
  }

  @Get('groups/:groupId/agent/learners-memory')
  @Roles('ADMIN')
  async getLearnersMemory(@Param('groupId') groupId: string, @GetUser() user: any) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getGroupLearnersMemory(groupId);
    return { success: true, data };
  }

  @Patch('groups/:groupId/agent/interventions/:id/approval')
  @Roles('ADMIN')
  async approveIntervention(
    @Param('groupId') groupId: string,
    @Param('id') id: string,
    @Body('action') action: 'APPROVE' | 'REJECT' | 'REVOKE',
    @Body('editedContent') editedContent: any,
    @GetUser() user: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.updateInterventionApproval(groupId, id, action, user.sub, editedContent);
    return { success: true, data };
  }

  @Patch('groups/:groupId/agent/decisions/:id/review')
  @Roles('ADMIN')
  async reviewDecision(
    @Param('groupId') groupId: string,
    @Param('id') id: string,
    @Body() body: { verdict: 'ACCURATE' | 'NEEDS_TUNING'; note?: string },
    @GetUser() user: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.reviewDecision(groupId, id, user.sub, body);
    return { success: true, data };
  }

  @Get('student/groups/:groupId/agent/status')
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async getStudentGroupAgentStatus(
    @Param('groupId') groupId: string,
    @GetUser() user: any,
  ) {
    await this.service.assertStudentOrManagerAccessGroup(user.sub, user.role, groupId, user.email);
    const policy = await this.service.getGroupPolicy(groupId);
    return {
      success: true,
      data: {
        enabled: policy?.enabled !== false,
        mode: policy?.mode || 'AUTO_GUIDED',
      },
    };
  }

  @Get('student/groups/:groupId/agent/workspace')
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async getStudentWorkspace(
    @Param('groupId') groupId: string,
    @Query('skillTag') skillTag: string,
    @Query('problemId') problemId: string,
    @GetUser() user: any,
  ) {
    const studentId = user.sub;
    await this.service.assertStudentOrManagerAccessGroup(studentId, user.role, groupId, user.email);
    const data = await this.service.getStudentAgentWorkspace(studentId, groupId, skillTag, problemId);
    return { success: true, data };
  }

  @Get('student/groups/:groupId/agent/interventions')
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async getStudentInterventions(
    @Param('groupId') groupId: string,
    @Query('skillTag') skillTag: string,
    @Query('problemId') problemId: string,
    @GetUser() user: any,
  ) {
    const studentId = user.sub;
    await this.service.assertStudentOrManagerAccessGroup(studentId, user.role, groupId, user.email);
    const data = await this.service.getStudentInterventions(studentId, groupId, skillTag, problemId);
    return { success: true, data };
  }

  @Patch('student/agent/interventions/:id/lifecycle')
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async updateActivityLifecycle(
    @Param('id') id: string,
    @Body()
    body: {
      lifecycleStatus?: 'pending' | 'in_progress' | 'answered' | 'completed' | 'skipped';
      currentStepIndex?: number;
      draftResponse?: any;
      challengeAnswer?: string;
    },
    @GetUser() user: any,
  ) {
    const data = await this.service.updateActivityLifecycle(id, user.sub, body);
    return { success: true, data };
  }

  @Post('student/agent/interventions/:id/viewed')
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async markViewed(@Param('id') id: string, @GetUser() user: any) {
    const data = await this.service.markInterventionViewed(id, user.sub);
    return { success: true, data };
  }

  @Post('student/agent/interventions/:id/answer')
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async answerQuiz(
    @Param('id') id: string,
    @Body() dto: SubmitQuizAnswerDto,
    @GetUser() user: any,
  ) {
    const data = await this.service.submitQuizAnswer(id, user.sub, dto);
    return { success: true, data };
  }

  @Post('student/agent/interventions/:id/socratic-answer')
  @Roles('STUDENT', 'TEACHER', 'ADMIN')
  async answerSocratic(
    @Param('id') id: string,
    @Body() dto: SubmitSocraticAnswerDto,
    @GetUser() user: any,
  ) {
    const data = await this.service.submitSocraticAnswer(id, user.sub, dto);
    return { success: true, data };
  }
}
