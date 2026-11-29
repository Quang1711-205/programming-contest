import { Injectable, Logger, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AiToolRegistryService } from '../tool-registry/ai-tool-registry.service';

export interface RateLimitCheckResult {
  allowed: boolean;
  usedCount: number;
  maxAllowed: number;
  remaining: number;
  nextResetIso: string;
  nextResetDisplay: string;
}

@Injectable()
export class VietnamRateLimiterService {
  private readonly logger = new Logger(VietnamRateLimiterService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly toolRegistry: AiToolRegistryService,
  ) {}

  public getVietnamWindow(resetPolicy: string, resetIntervalHours: number = 1): { windowStart: Date; nextReset: Date } {
    const nowUtc = new Date();
    const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
    const vnTimeMs = nowUtc.getTime() + VN_OFFSET_MS;
    const vnDate = new Date(vnTimeMs);

    const year = vnDate.getUTCFullYear();
    const month = vnDate.getUTCMonth();
    const day = vnDate.getUTCDate();
    const hour = vnDate.getUTCHours();

    let windowStartVn: Date;
    let nextResetVn: Date;

    if (resetPolicy === 'DAILY_MIDNIGHT') {
      windowStartVn = new Date(Date.UTC(year, month, day, 0, 0, 0));
      nextResetVn = new Date(Date.UTC(year, month, day + 1, 0, 0, 0));
    } else if (resetPolicy === 'EVERY_N_HOURS') {
      const interval = Math.max(1, Math.min(24, resetIntervalHours));
      const bucket = Math.floor(hour / interval) * interval;
      windowStartVn = new Date(Date.UTC(year, month, day, bucket, 0, 0));
      nextResetVn = new Date(Date.UTC(year, month, day, bucket + interval, 0, 0));
    } else {
      windowStartVn = new Date(Date.UTC(year, month, day, hour, 0, 0));
      nextResetVn = new Date(Date.UTC(year, month, day, hour + 1, 0, 0));
    }

    const windowStartUtc = new Date(windowStartVn.getTime() - VN_OFFSET_MS);
    const nextResetUtc = new Date(nextResetVn.getTime() - VN_OFFSET_MS);

    return {
      windowStart: windowStartUtc,
      nextReset: nextResetUtc,
    };
  }

  async checkRateLimit(studentId: string, groupId: string, problemId?: string): Promise<RateLimitCheckResult> {
    const config = await this.toolRegistry.getToolConfig('GROUP_THEORY_NOTEBOOK');
    const maxRegenerate = config.maxRegenerate !== undefined ? Number(config.maxRegenerate) : 5;
    const resetPolicy = config.resetPolicy || 'HOURLY';
    const resetIntervalHours = Number(config.resetIntervalHours) || 1;

    if (maxRegenerate === -1) {
      const { nextReset } = this.getVietnamWindow(resetPolicy, resetIntervalHours);
      return {
        allowed: true,
        usedCount: 0,
        maxAllowed: -1,
        remaining: 9999,
        nextResetIso: nextReset.toISOString(),
        nextResetDisplay: 'Không giới hạn',
      };
    }

    const { windowStart, nextReset } = this.getVietnamWindow(resetPolicy, resetIntervalHours);

    const whereClause: any = {
      studentId,
      groupId,
      createdAt: { gte: windowStart },
    };
    if (problemId) {
      whereClause.problemId = problemId;
    }

    const usedCount = await this.prisma.theoryNote.count({
      where: whereClause,
    });

    const allowed = usedCount < maxRegenerate;
    const remaining = Math.max(0, maxRegenerate - usedCount);

    const formatter = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
    const nextResetDisplay = `${formatter.format(nextReset)} (Giờ VN)`;

    return {
      allowed,
      usedCount,
      maxAllowed: maxRegenerate,
      remaining,
      nextResetIso: nextReset.toISOString(),
      nextResetDisplay,
    };
  }

  async assertRateLimit(studentId: string, groupId: string, problemId?: string) {
    const check = await this.checkRateLimit(studentId, groupId, problemId);
    if (!check.allowed) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'RATE_LIMIT_EXCEEDED',
        message: `Bạn đã sử dụng hết ${check.usedCount}/${check.maxAllowed} lượt tạo lại trong chu kỳ này. Lượt mới sẽ được làm mới vào lúc ${check.nextResetDisplay}.`,
        nextReset: check.nextResetIso,
        nextResetDisplay: check.nextResetDisplay,
      });
    }
    return check;
  }
}
