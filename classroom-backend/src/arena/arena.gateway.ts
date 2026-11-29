import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { LogsService } from '../logs/logs.service';
import { RedisService } from '../redis/redis.service';
import { ActivityAction } from '@prisma/client';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class ArenaGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ArenaGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly logsService: LogsService,
    private readonly redisService: RedisService,
  ) {}

  async handleConnection(socket: Socket) {
    try {
      let token = socket.handshake.auth?.token || socket.handshake.headers?.authorization;
      if (!token) {
        this.logger.warn(`Socket connection rejected: No token found. Socket ID: ${socket.id}`);
        socket.disconnect();
        return;
      }

      if (token.startsWith('Bearer ')) {
        token = token.slice(7);
      }

      let payload: any;
      let isLobbyToken = false;

      try {
        const secret = this.configService.get<string>('JWT_SECRET');
        payload = await this.jwtService.verifyAsync(token, { secret });
      } catch (e) {
        const lobbySecret = this.configService.get<string>('LOBBY_JWT_SECRET');
        payload = await this.jwtService.verifyAsync(token, { secret: lobbySecret });
        isLobbyToken = true;
      }

      if (!payload || !payload.role) {
        throw new Error('Invalid token payload');
      }

      let contestId = payload.contestId || null;
      const studentId = payload.role === 'STUDENT' ? payload.sub : null;

      if (payload.role === 'STUDENT' && !isLobbyToken && payload.jti) {
        const isBlacklisted = await this.redisService.get(`revoked_jti:${payload.jti}`);
        if (isBlacklisted) {
          this.logger.warn(`Socket connection rejected: Session JTI ${payload.jti} is blacklisted.`);
          socket.disconnect();
          return;
        }

        const session = await this.prisma.contestSession.findUnique({
          where: { jti: payload.jti },
        });
        if (session) {
          if (session.status === 'EXPIRED') {
            this.logger.warn(`Socket connection rejected: Session for jti ${payload.jti} is expired.`);
            socket.disconnect();
            return;
          }
          contestId = session.contestId;
        }
      }

      socket.data = {
        userId: payload.sub,
        email: payload.email,
        role: payload.role,
        contestId,
        jti: payload.jti || null,
      };

      this.logger.log(`Socket connected: ID: ${socket.id}, User ID: ${payload.sub}, Role: ${payload.role}`);

      if (contestId) {
        await socket.join(`contest:${contestId}`);
        this.logger.log(`Socket ${socket.id} joined room contest:${contestId}`);
      }
      if (payload.sub) {
        await socket.join(`user:${payload.sub}`);
      }
      if (payload.role === 'STUDENT' && (studentId || payload.sub)) {
        const sid = studentId || payload.sub;
        await socket.join(`student:${sid}`);
        this.logger.log(`Socket ${socket.id} joined room student:${sid}`);
      } else if (payload.role === 'TEACHER' || payload.role === 'ADMIN') {
        await socket.join(`teacher:${payload.sub}`);
        this.logger.log(`Socket ${socket.id} joined room teacher:${payload.sub}`);
      }

    } catch (err) {
      this.logger.warn(`Socket connection rejected: Invalid token. Error: ${err.message}`);
      socket.disconnect();
    }
  }

  handleDisconnect(socket: Socket) {
    this.logger.log(`Socket disconnected: ID: ${socket.id}, User ID: ${socket.data?.userId || 'unknown'}`);
  }

  @SubscribeMessage('subscribe_contest')
  async handleSubscribeContest(
    @ConnectedSocket() socket: Socket,
    @MessageBody() data: { contestId: string },
  ) {
    if (data && data.contestId) {
      await socket.join(`contest:${data.contestId}`);
      this.logger.log(`Socket ${socket.id} subscribed to contest:${data.contestId}`);
      return { success: true, message: `Subscribed to contest:${data.contestId}` };
    }
    return { success: false, message: 'Invalid contest ID' };
  }

  @SubscribeMessage('subscribe_submission')
  async handleSubscribeSubmission(
    @ConnectedSocket() socket: Socket,
    @MessageBody() data: { submissionId: string },
  ) {
    if (data && data.submissionId) {
      await socket.join(`submission:${data.submissionId}`);
      this.logger.log(`Socket ${socket.id} subscribed to submission:${data.submissionId}`);
      return { success: true, message: `Subscribed to submission:${data.submissionId}` };
    }
    return { success: false, message: 'Invalid submission ID' };
  }

  @SubscribeMessage('student_joined')
  async handleStudentJoined(@ConnectedSocket() socket: Socket) {
    const { userId: studentId, contestId, role } = socket.data;
    if (role !== 'STUDENT' || !contestId || !studentId) return;

    try {
      const student = await this.prisma.student.findUnique({
        where: { id: studentId },
        include: { avatar: true, cccd: true },
      });
      if (!student) return;

      const session = await this.prisma.contestSession.findFirst({
        where: { studentId, contestId },
        orderBy: { joinedAt: 'desc' },
      });

      this.server.to(`contest:${contestId}`).emit('student_joined', {
        studentId,
        sbd: student.sbd,
        name: student.name,
        class: student.class || 'Lớp mẫu',
        school: student.school || 'Trường mẫu',
        email: student.email || '',
        phone: student.phone || '',
        avatar: student.avatar ? { id: student.avatar.id, url: student.avatar.url } : null,
        cccd: student.cccd ? { id: student.cccd.id, url: student.cccd.url } : null,
        joinedAt: session?.joinedAt ?? new Date(),
      });

      this.logger.log(`student_joined broadcast: SBD=${student.sbd}, Contest=${contestId}`);
    } catch (e) {
      this.logger.error(`Error in handleStudentJoined: ${e.message}`);
    }
  }

  @SubscribeMessage('student_started')
  async handleStudentStarted(@ConnectedSocket() socket: Socket) {
    const { userId: studentId, contestId, role } = socket.data;
    if (role !== 'STUDENT' || !contestId || !studentId) return;

    try {
      const session = await this.prisma.contestSession.findFirst({
        where: { studentId, contestId },
        orderBy: { joinedAt: 'desc' },
      });
      if (!session || session.status !== 'STARTED') return;

      this.server.to(`contest:${contestId}`).emit('student_started', {
        studentId,
        startedAt: session.startedAt ?? new Date(),
      });

      this.logger.log(`student_started broadcast: StudentID=${studentId}, Contest=${contestId}`);
    } catch (e) {
      this.logger.error(`Error in handleStudentStarted: ${e.message}`);
    }
  }

  @SubscribeMessage('student_submitted')
  async handleStudentSubmitted(
    @ConnectedSocket() socket: Socket,
    @MessageBody() data: { submissionId: string; problemId: string; language: string },
  ) {
    const { userId: studentId, contestId, role } = socket.data;
    if (role !== 'STUDENT' || !contestId || !studentId) return;
    if (!data?.submissionId || !data?.problemId || !data?.language) return;

    try {
      this.server.to(`contest:${contestId}`).emit('student_submitted', {
        submissionId: data.submissionId,
        studentId,
        problemId: data.problemId,
        language: data.language,
      });

      this.logger.log(`student_submitted broadcast: SubmissionID=${data.submissionId}, StudentID=${studentId}`);
    } catch (e) {
      this.logger.error(`Error in handleStudentSubmitted: ${e.message}`);
    }
  }

  @SubscribeMessage('student_completed')
  async handleStudentCompleted(@ConnectedSocket() socket: Socket) {
    const { userId: studentId, contestId, role } = socket.data;
    if (role !== 'STUDENT' || !contestId || !studentId) return;

    try {
      const session = await this.prisma.contestSession.findFirst({
        where: { studentId, contestId },
        orderBy: { joinedAt: 'desc' },
      });

      this.server.to(`contest:${contestId}`).emit('student_completed', {
        studentId,
        submittedAt: session?.submittedAt ?? new Date(),
      });

      this.logger.log(`student_completed broadcast: StudentID=${studentId}, Contest=${contestId}`);
    } catch (e) {
      this.logger.error(`Error in handleStudentCompleted: ${e.message}`);
    }
  }

  @SubscribeMessage('student_exit')
  async handleStudentExit(@ConnectedSocket() socket: Socket) {
    const { userId: studentId, contestId, role } = socket.data;
    if (role !== 'STUDENT' || !contestId || !studentId) return;

    try {
      const student = await this.prisma.student.findUnique({ where: { id: studentId } });

      this.server.to(`contest:${contestId}`).emit('student_exit', {
        studentId,
        sbd: student?.sbd ?? '',
      });

      this.logger.log(`student_exit broadcast: StudentID=${studentId}, SBD=${student?.sbd}, Contest=${contestId}`);
    } catch (e) {
      this.logger.error(`Error in handleStudentExit: ${e.message}`);
    }
  }

  @SubscribeMessage('student_tab_blur')
  async handleTabBlur(@ConnectedSocket() socket: Socket) {
    const { userId: studentId, contestId, role } = socket.data;
    if (role !== 'STUDENT' || !contestId || !studentId) return;

    try {
      const session = await this.prisma.contestSession.findFirst({
        where: { studentId, contestId },
        orderBy: { joinedAt: 'desc' },
      });
      if (!session || session.status !== 'STARTED') return;

      const log = await this.logsService.createActivityLog({
        sessionId: session.id,
        action: ActivityAction.TAB_BLUR,
        payload: 'Thí sinh rời khỏi tab thi đấu (blur).',
      });

      const student = await this.prisma.student.findUnique({ where: { id: studentId } });
      this.server.to(`contest:${contestId}`).emit('student_tab_blur', {
        studentId,
        sbd: student?.sbd ?? '',
        name: student?.name ?? '',
        timestamp: log.timestamp,
      });
    } catch (e) {
      this.logger.error(`Error in handleTabBlur: ${e.message}`);
    }
  }

  @SubscribeMessage('student_tab_focus')
  async handleTabFocus(@ConnectedSocket() socket: Socket) {
    const { userId: studentId, contestId, role } = socket.data;
    if (role !== 'STUDENT' || !contestId || !studentId) return;

    try {
      const session = await this.prisma.contestSession.findFirst({
        where: { studentId, contestId },
        orderBy: { joinedAt: 'desc' },
      });
      if (!session || session.status !== 'STARTED') return;

      const log = await this.logsService.createActivityLog({
        sessionId: session.id,
        action: ActivityAction.TAB_FOCUS,
        payload: 'Thí sinh quay lại tab thi đấu (focus).',
      });

      const student = await this.prisma.student.findUnique({ where: { id: studentId } });
      this.server.to(`contest:${contestId}`).emit('student_tab_focus', {
        studentId,
        sbd: student?.sbd ?? '',
        name: student?.name ?? '',
        timestamp: log.timestamp,
      });
    } catch (e) {
      this.logger.error(`Error in handleTabFocus: ${e.message}`);
    }
  }

  @SubscribeMessage('activity_created')
  async handleActivityCreated(
    @ConnectedSocket() socket: Socket,
    @MessageBody() data: { action: ActivityAction; payload?: string },
  ) {
    const { userId: studentId, contestId, role } = socket.data;
    if (role !== 'STUDENT' || !contestId || !studentId) return;

    try {
      const truncatedPayload = data.payload ? data.payload.substring(0, 200) : undefined;
      const student = await this.prisma.student.findUnique({ where: { id: studentId } });

      this.server.to(`contest:${contestId}`).emit('activity_created', {
        studentId,
        sbd: student?.sbd ?? '',
        name: student?.name ?? '',
        action: data.action,
        payload: truncatedPayload,
        timestamp: new Date().toISOString(),
      });
    } catch (e) {
      this.logger.error(`Error in handleActivityCreated: ${e.message}`);
    }
  }

  emitSubmissionUpdated(
    studentId: string,
    contestId: string,
    payload: {
      submissionId: string;
      status: string;
      verdict: string;
      score: number;
      runtimeMs: number;
      passedCases: number;
    },
  ) {
    this.server.to(`student:${studentId}`).emit('submission_updated', payload);
    this.server.to(`contest:${contestId}`).emit('submission_updated', payload);
  }

  emitScoreboardUpdated(contestId: string, scoreboard: any[]) {
    this.server.to(`contest:${contestId}`).emit('scoreboard_updated', { scoreboard });
  }

  emitContestEnded(contestId: string, endedAt: Date) {
    this.server.to(`contest:${contestId}`).emit('contest_ended', { contestId, endedAt });
  }

  emitContestExtended(contestId: string, newEndTime: Date) {
    this.server.to(`contest:${contestId}`).emit('contest_extended', { contestId, newEndTime });
  }
}
