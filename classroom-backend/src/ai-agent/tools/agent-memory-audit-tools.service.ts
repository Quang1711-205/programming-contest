import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';

export interface AgentMemoryEntry {
  memoryKey: string;
  category: 'CODING_STYLE' | 'RECURRING_MISCONCEPTION' | 'PREFERENCE' | 'COGNITIVE_PACE' | 'GENERAL';
  content: string;
  confidenceScore: number;
  lastUpdated: string;
}

export interface DecisionTraceItem {
  stage: 'EVIDENCE' | 'DECISION' | 'INTERVENTION' | 'OUTCOME';
  timestamp: string;
  title: string;
  description: string;
  metadata?: any;
}

@Injectable()
export class AgentMemoryAuditToolsService {
  private readonly logger = new Logger(AgentMemoryAuditToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  async getAgentMemory(studentId: string, category?: string): Promise<AgentMemoryEntry[]> {
    const redisKey = `agent:memory:${studentId}`;

    if (this.redisService) {
      try {
        const cached = await this.redisService.get(redisKey);
        if (cached) {
          const list: AgentMemoryEntry[] = JSON.parse(cached);
          if (category) {
            return list.filter((m) => m.category === category);
          }
          return list;
        }
      } catch (err: any) {
        this.logger.debug(`Redis read error: ${err.message}`);
      }
    }

    const memoryLogs = await this.prisma.chatbotLog.findMany({
      where: {
        studentId,
        userKey: 'AGENT_LONG_TERM_MEMORY',
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    const memories: AgentMemoryEntry[] = [];
    const seenKeys = new Set<string>();

    for (const log of memoryLogs) {
      if (log.contextJson) {
        try {
          const parsed = JSON.parse(log.contextJson);
          if (parsed.memoryKey && !seenKeys.has(parsed.memoryKey)) {
            seenKeys.add(parsed.memoryKey);
            memories.push({
              memoryKey: parsed.memoryKey,
              category: parsed.category || 'GENERAL',
              content: log.reply || log.message,
              confidenceScore: parsed.confidenceScore || 0.9,
              lastUpdated: log.createdAt.toISOString(),
            });
          }
        } catch {}
      }
    }

    if (this.redisService && memories.length > 0) {
      try {
        await this.redisService.set(redisKey, JSON.stringify(memories), 3600);
      } catch {}
    }

    if (category) {
      return memories.filter((m) => m.category === category);
    }

    return memories;
  }

  async saveAgentMemory(params: {
    studentId: string;
    memoryKey: string;
    category: 'CODING_STYLE' | 'RECURRING_MISCONCEPTION' | 'PREFERENCE' | 'COGNITIVE_PACE' | 'GENERAL';
    content: string;
    confidenceScore?: number;
  }): Promise<{
    success: boolean;
    memoryKey: string;
    savedAt: string;
  }> {
    const { studentId, memoryKey, category, content, confidenceScore = 0.95 } = params;

    const payload = {
      memoryKey,
      category,
      confidenceScore,
      timestamp: new Date().toISOString(),
    };

    const log = await this.prisma.chatbotLog.create({
      data: {
        studentId,
        userKey: 'AGENT_LONG_TERM_MEMORY',
        message: `Agent Memory [${category}]: ${memoryKey}`,
        reply: content,
        contextJson: JSON.stringify(payload),
      },
    });

    if (this.redisService) {
      try {
        const redisKey = `agent:memory:${studentId}`;
        await this.redisService.del(redisKey);
      } catch {}
    }

    this.logger.log(`[save_agent_memory] Memory '${memoryKey}' saved for student ${studentId}.`);

    return {
      success: true,
      memoryKey,
      savedAt: log.createdAt.toISOString(),
    };
  }

  async writeAuditLog(params: {
    studentId?: string;
    action: string;
    entity: string;
    entityId?: string;
    details: string;
  }): Promise<{ success: boolean; logId: string; timestamp: string }> {
    const { studentId, action, entity, entityId, details } = params;

    const audit = await this.prisma.userAuditLog.create({
      data: {
        studentId,
        actorEmail: 'pedagogical.agent@codeadapt.ai',
        actorName: 'CodeAdapt Pedagogical Agent',
        actorRole: 'AI_AGENT',
        action,
        entity,
        entityId,
        ipAddress: '127.0.0.1',
        userAgent: 'CodeAdapt-LangGraph-Runtime/2.5',
        details,
      },
    });

    return {
      success: true,
      logId: audit.id,
      timestamp: audit.timestamp.toISOString(),
    };
  }

  async getDecisionTrace(params: {
    studentId: string;
    lessonId?: string;
    limit?: number;
  }): Promise<DecisionTraceItem[]> {
    const { studentId, lessonId, limit = 20 } = params;

    const [auditLogs, decisionLogs, remedialNodes] = await Promise.all([
      this.prisma.userAuditLog.findMany({
        where: {
          studentId,
          actorRole: 'AI_AGENT',
        },
        take: limit,
        orderBy: { timestamp: 'desc' },
      }),
      this.prisma.chatbotLog.findMany({
        where: {
          studentId,
          userKey: { in: ['AGENT_DECISION_RECORD', 'ERROR_PATTERN_TRACE', 'SESSION_SUMMARY'] },
        },
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.studentRemedialNode.findMany({
        where: {
          studentId,
          ...(lessonId ? { lessonId } : {}),
        },
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const trace: DecisionTraceItem[] = [];

    for (const dl of decisionLogs) {
      let meta: any = null;
      if (dl.contextJson) {
        try {
          meta = JSON.parse(dl.contextJson);
        } catch {}
      }

      if (dl.userKey === 'ERROR_PATTERN_TRACE') {
        trace.push({
          stage: 'EVIDENCE',
          timestamp: dl.createdAt.toISOString(),
          title: `Phát hiện mẫu lỗi [${meta?.errorCategory || 'Lỗi logic'}]`,
          description: dl.reply || dl.message,
          metadata: meta,
        });
      } else if (dl.userKey === 'AGENT_DECISION_RECORD') {
        trace.push({
          stage: 'DECISION',
          timestamp: dl.createdAt.toISOString(),
          title: `Quyết định sư phạm [${meta?.interventionTier || 'Can thiệp'}]`,
          description: dl.reply || dl.message,
          metadata: meta,
        });
      }
    }

    for (const rn of remedialNodes) {
      trace.push({
        stage: 'INTERVENTION',
        timestamp: rn.createdAt.toISOString(),
        title: `Chèn bài bổ trợ vi mô (Lần thử ${rn.attemptNumber})`,
        description: rn.mistakeAnalysis || 'Gợi ý củng cố kiến thức hổng',
        metadata: {
          nodeId: rn.id,
          weakLOs: rn.weakLOsJson,
        },
      });

      if (rn.isCompleted) {
        trace.push({
          stage: 'OUTCOME',
          timestamp: rn.completedAt ? rn.completedAt.toISOString() : rn.createdAt.toISOString(),
          title: `Kết quả can thiệp: ${rn.isPassed ? 'ĐÃ ĐẠT (Passed)' : 'CHƯA ĐẠT'}`,
          description: `Học sinh đã hoàn thành bài tập củng cố với trạng thái isPassed=${rn.isPassed}.`,
          metadata: { nodeId: rn.id },
        });
      }
    }

    for (const al of auditLogs) {
      trace.push({
        stage: 'DECISION',
        timestamp: al.timestamp.toISOString(),
        title: `Kiểm toán hành động: ${al.action}`,
        description: al.details || `Tác động lên ${al.entity} (${al.entityId || 'N/A'})`,
      });
    }

    return trace
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .slice(-limit);
  }
}
