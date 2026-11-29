import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateActivityLogDto } from './dto/create-activity-log.dto';
import { CreateAuditLogDto } from './dto/create-audit-log.dto';
import { ContestActivityLog, UserAuditLog } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class LogsService {
  private readonly logger = new Logger(LogsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createActivityLog(dto: CreateActivityLogDto): Promise<ContestActivityLog> {
    const { sessionId, action, payload } = dto;

    const log = await this.prisma.contestActivityLog.create({
      data: {
        id: uuidv4(),
        sessionId,
        action,
        payload: payload ? payload.substring(0, 200) : null,
      },
    });

    this.logger.log(`[Activity Log] Session: ${sessionId}, Action: ${action}`);
    return log;
  }

  async createAuditLog(dto: CreateAuditLogDto): Promise<UserAuditLog> {
    const { userId, studentId, actorEmail, actorName, actorRole, action, entity, entityId, ipAddress, userAgent, details } = dto;

    const log = await this.prisma.userAuditLog.create({
      data: {
        id: uuidv4(),
        userId: userId || null,
        studentId: studentId || null,
        actorEmail,
        actorName,
        actorRole,
        action,
        entity,
        entityId: entityId || null,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
        details: details || null,
      },
    });

    this.logger.log(`[Audit Log] Actor: ${actorName} (${actorRole}), Action: ${action} on ${entity} (${entityId || 'N/A'})`);
    return log;
  }

  async getActivityLogsBySession(sessionId: string): Promise<ContestActivityLog[]> {
    const logs = await this.prisma.contestActivityLog.findMany({
      where: { sessionId },
      orderBy: { timestamp: 'desc' },
    });
    return logs;
  }

  async getContestActivityLogs(contestId: string): Promise<any[]> {
    const logs = await this.prisma.contestActivityLog.findMany({
      where: {
        session: {
          contestId,
        },
      },
      include: {
        session: {
          include: {
            student: {
              select: {
                id: true,
                sbd: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: { timestamp: 'desc' },
    });

    return logs.map(log => ({
      id: log.id,
      sessionId: log.sessionId,
      action: log.action,
      payload: log.payload,
      timestamp: log.timestamp,
      student: log.session.student,
    }));
  }

  async getAuditLogs(targetUserId?: string): Promise<any[]> {
    const where: any = {};
    if (targetUserId) {
      where.OR = [
        { userId: targetUserId },
        { studentId: targetUserId }
      ];
    }

    return this.prisma.userAuditLog.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
        student: {
          select: {
            id: true,
            email: true,
            name: true,
            sbd: true,
          },
        },
      },
      orderBy: { timestamp: 'desc' },
    });
  }
}
