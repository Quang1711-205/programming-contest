import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { GetUser } from '../../auth/decorators/get-user.decorator';
import { StudentLearningEvaluationService } from './student-learning-evaluation.service';

@Controller('groups/:groupId/activity-analytics/students/:studentId/evaluation')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('TEACHER', 'ADMIN')
export class StudentLearningEvaluationController {
  constructor(private readonly service: StudentLearningEvaluationService) {}

  @Get()
  async getEvaluation(
    @Param('groupId') groupId: string,
    @Param('studentId') studentId: string,
    @GetUser() user: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.getEvaluation(groupId, studentId);
    return { success: true, data };
  }

  @Post()
  async triggerEvaluation(
    @Param('groupId') groupId: string,
    @Param('studentId') studentId: string,
    @Body('mode') mode: 'AUTO' | 'REBUILD' = 'AUTO',
    @GetUser() user: any,
  ) {
    await this.service.assertTeacherManageGroup(user.sub, user.role, groupId);
    const data = await this.service.triggerManual(groupId, studentId, mode === 'REBUILD' ? 'REBUILD' : 'AUTO');
    return { success: true, data };
  }
}
