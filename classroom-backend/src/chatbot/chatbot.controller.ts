import { Controller, Post, Get, Body, Res, Req, Query, UsePipes, ValidationPipe } from '@nestjs/common';
import { Response } from 'express';
import { ChatbotService } from './chatbot.service';
import { SendMessageDto } from './dto/chatbot.dto';

@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  private getUserKey(req: any, bodyStudentId?: string): string {
    const studentIdHeader = req?.headers?.['x-student-id'];
    const authHeader = req?.headers?.['authorization'];
    const rawIp =
      req?.headers?.['x-forwarded-for']?.toString().split(',')[0] ||
      req?.ip ||
      req?.socket?.remoteAddress ||
      'anonymous-user';

    const accountIdentifier = bodyStudentId || studentIdHeader || authHeader || rawIp;
    return accountIdentifier.toString().trim();
  }

  @Get('quota-status')
  getQuotaStatus(@Req() req: any) {
    const userKey = this.getUserKey(req);
    return this.chatbotService.getQuotaStatus(userKey);
  }

  @Get('admin/logs')
  getAdminLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.chatbotService.getAdminLogs(
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
      search || '',
    );
  }

  @Post('stream')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async streamMessage(@Req() req: any, @Body() dto: SendMessageDto, @Res() res: any) {
    const userKey = this.getUserKey(req);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    try {
      await this.chatbotService.processMessageStream(
        userKey,
        dto.message,
        dto.history || [],
        dto.rollingSummary,
        (meta) => {
          res.write(`data: ${JSON.stringify({ type: 'meta', rollingSummary: meta.rollingSummary })}\n\n`);
        },
        (token) => {
          res.write(`data: ${JSON.stringify({ type: 'token', token })}\n\n`);
        },
      );

      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();
    } catch (error: any) {
      res.write(`data: ${JSON.stringify({ type: 'error', message: '❌ Đã xảy ra lỗi kết nối AI.' })}\n\n`);
      res.end();
    }
  }

  @Post('stream-with-context')
  async streamMessageWithContext(@Req() req: any, @Body() body: any, @Res() res: any) {
    const userKey = this.getUserKey(req, body?.exerciseContext?.studentCode ? undefined : body?.studentId);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    try {
      await this.chatbotService.processMessageStreamWithContext(
        userKey,
        body.message || '',
        body.history || [],
        body.rollingSummary,
        body.exerciseContext || {},
        (meta) => {
          res.write(`data: ${JSON.stringify({ type: 'meta', rollingSummary: meta.rollingSummary })}\n\n`);
        },
        (token) => {
          res.write(`data: ${JSON.stringify({ type: 'token', token })}\n\n`);
        },
      );

      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();
    } catch (error: any) {
      res.write(`data: ${JSON.stringify({ type: 'error', message: '❌ Đã xảy ra lỗi kết nối AI Hint.' })}\n\n`);
      res.end();
    }
  }

  @Post('message')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async sendMessage(@Req() req: any, @Body() dto: SendMessageDto) {
    const userKey = this.getUserKey(req);
    const { reply, rollingSummary } = await this.chatbotService.processMessage(
      userKey,
      dto.message,
      dto.history || [],
      dto.rollingSummary,
    );
    return { reply, rollingSummary };
  }
}
