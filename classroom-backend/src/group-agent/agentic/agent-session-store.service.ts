import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';
import { LearningSnapshot } from './agentic.types';

export interface ToolCallLedgerEntry {
  tool: string;
  args: any;
  purpose: string;
  resultDigest: string;
  fullResult?: any;
  durationMs: number;
  newEvidence: boolean;
}

export interface TurnLedgerEntry {
  turn: number;
  reasoningSummary: string;
  hypotheses: Array<{ id: string; statement: string; confidence: number }>;
  toolCalls: ToolCallLedgerEntry[];
}

export interface EvidenceSlotsState {
  E1_submissionFacts: boolean;
  E2_skillState: boolean;
  E3_learnerModel: boolean;
  E4_previousOutcome: boolean;
  E5_primaryIssueLocated: boolean;
  E6_causeCategorized: boolean;
  E7_issueTracked: boolean;
  E8_actionResourcesReady: boolean;
}

export interface AgentSession {
  sessionId: string;
  groupId: string;
  studentId: string;
  problemId: string;
  submissionId: string;
  skillTag: string;
  goal: string;
  startedAt: number;
  turn: number;
  budget: {
    maxTurns: number;
    maxToolCalls: number;
    deadlineMs: number;
    toolCallsCount: number;
  };
  snapshot: LearningSnapshot;
  turns: TurnLedgerEntry[];
  evidence: EvidenceSlotsState;
  sufficiency: 'INSUFFICIENT' | 'SUFFICIENT' | 'FORCED';
  stopReason?: string;
}

@Injectable()
export class AgentSessionStoreService {
  private readonly logger = new Logger(AgentSessionStoreService.name);
  private readonly memoryCache = new Map<string, AgentSession>();

  constructor(private readonly redisService?: RedisService) {}

  public createSession(params: {
    sessionId: string;
    groupId: string;
    studentId: string;
    problemId: string;
    submissionId: string;
    skillTag: string;
    snapshot: LearningSnapshot;
    maxTurns?: number;
    maxToolCalls?: number;
    deadlineMs?: number;
  }): AgentSession {
    const {
      sessionId,
      groupId,
      studentId,
      problemId,
      submissionId,
      skillTag,
      snapshot,
      maxTurns = 4,
      maxToolCalls = 8,
      deadlineMs = 35000,
    } = params;

    const evidence: EvidenceSlotsState = {
      E1_submissionFacts: true,
      E2_skillState: snapshot.skillState.mastery !== null,
      E3_learnerModel: snapshot.learnerModel.available,
      E4_previousOutcome: snapshot.previousOutcome !== null,
      E5_primaryIssueLocated: false,
      E6_causeCategorized: false,
      E7_issueTracked: snapshot.matchedIssue !== null,
      E8_actionResourcesReady: false,
    };

    const session: AgentSession = {
      sessionId,
      groupId,
      studentId,
      problemId,
      submissionId,
      skillTag,
      goal: `Chẩn đoán lỗi chính và ban hành kế hoạch sư phạm phù hợp cho bài nộp "${snapshot.submission.problemTitle}" (Kỹ năng: ${skillTag}).`,
      startedAt: Date.now(),
      turn: 0,
      budget: {
        maxTurns,
        maxToolCalls,
        deadlineMs,
        toolCallsCount: 0,
      },
      snapshot,
      turns: [],
      evidence,
      sufficiency: 'INSUFFICIENT',
    };

    this.saveSession(session);
    return session;
  }

  public recordTurn(session: AgentSession, entry: TurnLedgerEntry) {
    session.turns.push(entry);
    session.turn = entry.turn;
    session.budget.toolCallsCount += entry.toolCalls.length;
    this.saveSession(session);
  }

  public buildSessionMemoryDigest(session: AgentSession): string {
    if (session.turns.length === 0) return '';

    const lines: string[] = ['--- BỘ NHỚ PHIÊN LÀM VIỆC (WORKING MEMORY - CÁC LƯỢT TRƯỚC) ---'];
    for (const t of session.turns) {
      lines.push(`\n[LƯỢT ${t.turn}]`);
      if (t.reasoningSummary) lines.push(`- Suy luận tóm tắt: ${t.reasoningSummary}`);
      if (t.hypotheses && t.hypotheses.length > 0) {
        lines.push(
          `- Giả thuyết đang theo dõi: ${t.hypotheses.map((h) => `"${h.statement}" (tin cậy ${(h.confidence * 100).toFixed(0)}%)`).join('; ')}`,
        );
      }
      if (t.toolCalls && t.toolCalls.length > 0) {
        lines.push('- Các công cụ đã gọi và kết quả tóm tắt:');
        for (const tc of t.toolCalls) {
          lines.push(`  + [${tc.tool}] Mục đích: ${tc.purpose}. Kết quả: ${tc.resultDigest}`);
        }
      }
    }

    return lines.join('\n');
  }

  public isDuplicateToolCall(session: AgentSession, toolName: string, args: any): boolean {
    const serialized = JSON.stringify(args || {});
    for (const t of session.turns) {
      for (const tc of t.toolCalls) {
        if (tc.tool === toolName && JSON.stringify(tc.args || {}) === serialized) {
          return true;
        }
      }
    }
    return false;
  }

  private async saveSession(session: AgentSession) {
    this.memoryCache.set(session.sessionId, session);
    if (this.redisService) {
      try {
        await this.redisService.set(
          `agent_session:${session.sessionId}`,
          JSON.stringify(session),
          3600,
        );
      } catch (err: any) {
        this.logger.warn(`Lỗi lưu session vào Redis: ${err.message}`);
      }
    }
  }
}
