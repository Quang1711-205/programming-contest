import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { RequireAiTool } from './tool-registry/require-ai-tool.decorator';
import { AiToolGuard } from './tool-registry/ai-tool.guard';
import { TheoryNotebookService } from './theory-notebook.service';
import { TheoryResponseService, SubmitAnswerDto } from './theory-response.service';
import { TheoryFeedbackService } from './theory-feedback.service';
import { PrismaService } from '../database/prisma.service';

@Controller('groups/:groupId/theory')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StudentTheoryController {
  constructor(
    private readonly notebookService: TheoryNotebookService,
    private readonly responseService: TheoryResponseService,
    private readonly feedbackService: TheoryFeedbackService,
    private readonly prisma: PrismaService,
  ) {}

  private async assertStudentGroupMembership(studentId: string, groupId: string) {
    const isMember = await this.prisma.groupMember.findUnique({
      where: {
        groupId_studentId: { groupId, studentId },
      },
    });
    if (!isMember) {
      throw new ForbiddenException('Bạn chưa tham gia nhóm này.');
    }
  }

  @Get('latest')
  @Roles('STUDENT')
  @UseGuards(AiToolGuard)
  @RequireAiTool('GROUP_THEORY_NOTEBOOK')
  async getLatestNote(
    @Param('groupId') groupId: string,
    @Query('problemId') problemId: string,
    @GetUser() user: any,
  ) {
    const studentId = user.sub;
    await this.assertStudentGroupMembership(studentId, groupId);
    return this.notebookService.getLatestNote(studentId, groupId, problemId);
  }

  @Post('generate')
  @Roles('STUDENT')
  @UseGuards(AiToolGuard)
  @RequireAiTool('GROUP_THEORY_NOTEBOOK')
  async generateNotebook(
    @Param('groupId') groupId: string,
    @Body('problemId') problemId: string,
    @Body('isManualRegenerate') isManualRegenerate: boolean,
    @GetUser() user: any,
  ) {
    const studentId = user.sub;
    await this.assertStudentGroupMembership(studentId, groupId);
    return this.notebookService.generateNotebook(studentId, groupId, problemId, Boolean(isManualRegenerate));
  }

  @Get('history')
  @Roles('STUDENT')
  @UseGuards(AiToolGuard)
  @RequireAiTool('GROUP_THEORY_NOTEBOOK')
  async getNoteHistory(
    @Param('groupId') groupId: string,
    @Query('problemId') problemId: string,
    @GetUser() user: any,
  ) {
    const studentId = user.sub;
    await this.assertStudentGroupMembership(studentId, groupId);
    const history = await this.notebookService.getNoteHistory(studentId, groupId, problemId);
    return {
      success: true,
      history,
    };
  }

  @Get('notes/:noteId')
  @Roles('STUDENT')
  @UseGuards(AiToolGuard)
  @RequireAiTool('GROUP_THEORY_NOTEBOOK')
  async getNoteById(
    @Param('groupId') groupId: string,
    @Param('noteId') noteId: string,
    @GetUser() user: any,
  ) {
    const studentId = user.sub;
    await this.assertStudentGroupMembership(studentId, groupId);
    return this.notebookService.getNoteById(studentId, groupId, noteId);
  }

  @Post('items/:itemId/answer')
  @Roles('STUDENT')
  @UseGuards(AiToolGuard)
  @RequireAiTool('GROUP_THEORY_NOTEBOOK')
  async submitAnswer(
    @Param('groupId') groupId: string,
    @Param('itemId') itemId: string,
    @Body() dto: SubmitAnswerDto,
    @GetUser() user: any,
  ) {
    const studentId = user.sub;
    await this.assertStudentGroupMembership(studentId, groupId);
    return this.responseService.submitAnswer(itemId, studentId, dto);
  }

  @Get('notifications')
  @Roles('STUDENT')
  async getNotifications(
    @Param('groupId') groupId: string,
    @GetUser() user: any,
  ) {
    const studentId = user.sub;
    await this.assertStudentGroupMembership(studentId, groupId);
    return this.feedbackService.getStudentNotifications(studentId, groupId);
  }

  @Patch('notifications/:nid/read')
  @Roles('STUDENT')
  async markNotificationRead(
    @Param('groupId') groupId: string,
    @Param('nid') nid: string,
    @GetUser() user: any,
  ) {
    const studentId = user.sub;
    await this.assertStudentGroupMembership(studentId, groupId);
    return this.feedbackService.markNotificationAsRead(nid, studentId);
  }
}
