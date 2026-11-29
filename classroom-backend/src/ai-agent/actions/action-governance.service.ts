import { Injectable, Logger, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';

export type ActionRiskLevel = 'SAFE' | 'MEDIUM_RISK' | 'HIGH_RISK';

export interface ActionGovernanceRule {
  riskLevel: ActionRiskLevel;
  requiresTeacherApproval: boolean;
  cooldownSeconds?: number;
  rateLimitPerHour?: number;
  description: string;
}

export interface GovernanceCheckResult {
  authorized: boolean;
  riskLevel: ActionRiskLevel;
  requiresHumanApproval: boolean;
  status: 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED_COOLDOWN' | 'REJECTED_RATE_LIMIT' | 'REJECTED_GUARDRAIL';
  reason?: string;
}

@Injectable()
export class ActionGovernanceService {
  private readonly logger = new Logger(ActionGovernanceService.name);

  private readonly rules: Record<string, ActionGovernanceRule> = {
    create_exercise: {
      riskLevel: 'HIGH_RISK',
      requiresTeacherApproval: true,
      description: 'Tạo bài tập mới dạng Draft/AI_Generated, cần duyệt trước khi đưa vào lớp',
    },
    create_content: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Tạo bản tóm tắt lý thuyết cá nhân hóa từ lỗi sai',
    },
    clone_exercise: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      description: 'Tạo biến thể bài tập cho học sinh luyện tập cá nhân',
    },
    validate_exercise: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Kiểm tra cấu trúc, test case và tính hợp lệ của bài tập',
    },

    generate_hint: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      cooldownSeconds: 10,
      description: 'Tạo gợi ý theo thang nhận thức M1-M4 (chặn tiết lộ đáp án trực tiếp)',
    },
    get_next_hint_level: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Xác định mức gợi ý kế tiếp cho học sinh',
    },
    deliver_hint: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Gửi gợi ý đã xác thực đến giao diện học sinh',
    },
    explain_error: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Giải thích lỗi và đặt câu hỏi gợi mở Socratic',
    },

    assign_exercise: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      description: 'Giao bài tập bổ trợ cá nhân cho học sinh',
    },
    recommend_exercises: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Lựa chọn bài tập gợi ý phù hợp vùng ZPD',
    },
    create_practice_set: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      description: 'Tạo bộ bài luyện tập theo vector kỹ năng hổng',
    },

    create_intervention: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      description: 'Khởi tạo kế hoạch can thiệp sư phạm đa bước',
    },
    execute_intervention: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      description: 'Thực thi các bước trong kế hoạch can thiệp',
    },
    update_intervention_status: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Cập nhật tiến trình can thiệp',
    },
    cancel_intervention: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      description: 'Hủy kế hoạch can thiệp không còn phù hợp',
    },
    close_intervention: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Kết thúc can thiệp khi đạt tiêu chí làm chủ',
    },

    create_teacher_alert: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      cooldownSeconds: 900,
      rateLimitPerHour: 5,
      description: 'Tạo cảnh báo sư phạm tới giảng viên kèm bằng chứng',
    },
    send_teacher_notification: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      cooldownSeconds: 900,
      description: 'Gửi thông báo đến kênh giảng viên',
    },
    escalate_learning_case: {
      riskLevel: 'HIGH_RISK',
      requiresTeacherApproval: true,
      description: 'Leo thang can thiệp sâu cấp độ Giảng viên/Khoa',
    },
    acknowledge_teacher_alert: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Giảng viên xác nhận đã tiếp nhận cảnh báo',
    },
    resolve_teacher_alert: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Đóng cảnh báo sau khi giảng viên đã xử lý',
    },

    send_learning_message: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      cooldownSeconds: 30,
      description: 'Gửi thông điệp định hướng và khích lệ người học',
    },
    send_practice_reminder: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      cooldownSeconds: 3600,
      description: 'Nhắc nhở hoàn thành bài luyện tập tồn đọng',
    },
    send_progress_feedback: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Gửi phản hồi tiến độ học tập',
    },
    schedule_learning_notification: {
      riskLevel: 'MEDIUM_RISK',
      requiresTeacherApproval: false,
      description: 'Lên lịch gửi thông báo vào thời điểm thích hợp',
    },
    cancel_scheduled_notification: {
      riskLevel: 'SAFE',
      requiresTeacherApproval: false,
      description: 'Hủy thông báo đã lên lịch',
    },
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService?: RedisService,
  ) {}

  getRule(actionName: string): ActionGovernanceRule {
    return (
      this.rules[actionName] || {
        riskLevel: 'MEDIUM_RISK',
        requiresTeacherApproval: false,
        description: 'Quy tắc tác động mặc định',
      }
    );
  }

  async checkGovernance(params: {
    actionName: string;
    studentId?: string;
    callerRole?: string;
    payload: any;
  }): Promise<GovernanceCheckResult> {
    const { actionName, studentId, callerRole = 'AI_AGENT', payload } = params;
    const rule = this.getRule(actionName);

    if (actionName === 'generate_hint' || actionName === 'deliver_hint') {
      const hintLevel = payload?.hintLevel || payload?.level || 'M1_DIRECTIONAL';
      const content = payload?.content || payload?.hintText || payload?.hintContent || '';
      const isBelowM4 = hintLevel !== 'M4_ANALOGOUS_EXAMPLE';
      if (isBelowM4 && this.containsFullSolutionLeak(content)) {
        this.logger.warn(`[Guardrail Blocked] Hint Level ${hintLevel} chứa mã nguồn giải hoàn chỉnh.`);
        return {
          authorized: false,
          riskLevel: rule.riskLevel,
          requiresHumanApproval: false,
          status: 'REJECTED_GUARDRAIL',
          reason: 'Rào chắn an toàn: Gợi ý cấp M1-M3 không được tiết lộ toàn bộ lời giải hoặc mã nguồn hoàn chỉnh.',
        };
      }
    }

    if (actionName === 'create_exercise') {
      const isPublished = Boolean(payload?.isPublished);
      if (isPublished && callerRole !== 'TEACHER' && callerRole !== 'ADMIN') {
        this.logger.warn(`[Governance Alert] AI Agent cố gắng xuất bản trực tiếp bài tập vào lớp mà chưa có phê duyệt.`);
        return {
          authorized: true,
          riskLevel: 'HIGH_RISK',
          requiresHumanApproval: true,
          status: 'PENDING_APPROVAL',
          reason: 'Bài tập được tạo ở trạng thái BẢN THẢO (DRAFT). Cần giảng viên phê duyệt trước khi xuất bản vào lớp.',
        };
      }
    }

    if (
      (actionName === 'acknowledge_teacher_alert' || actionName === 'resolve_teacher_alert') &&
      callerRole === 'AI_AGENT'
    ) {
      return {
        authorized: false,
        riskLevel: rule.riskLevel,
        requiresHumanApproval: true,
        status: 'PENDING_APPROVAL',
        reason: 'Quyền hạn: Chỉ giảng viên (TEACHER) hoặc ADMIN mới có quyền xác nhận hoặc đóng cảnh báo.',
      };
    }

    if (rule.cooldownSeconds && studentId) {
      const cooldownKey = `cooldown:${actionName}:${studentId}`;
      const isCoolingDown = await this.isKeyInCooldown(cooldownKey);
      if (isCoolingDown) {
        return {
          authorized: false,
          riskLevel: rule.riskLevel,
          requiresHumanApproval: false,
          status: 'REJECTED_COOLDOWN',
          reason: `Hành động '${actionName}' đang trong thời gian chờ (cooldown ${rule.cooldownSeconds}s) để chống gửi trùng lặp.`,
        };
      }
      await this.setCooldown(cooldownKey, rule.cooldownSeconds);
    }

    if (rule.riskLevel === 'HIGH_RISK' && rule.requiresTeacherApproval) {
      if (callerRole !== 'TEACHER' && callerRole !== 'ADMIN') {
        return {
          authorized: true,
          riskLevel: rule.riskLevel,
          requiresHumanApproval: true,
          status: 'PENDING_APPROVAL',
          reason: 'Hành động có rủi ro cao: Hệ thống đã tạo yêu cầu và đang chờ giảng viên tiếp nhận/phê duyệt.',
        };
      }
    }

    return {
      authorized: true,
      riskLevel: rule.riskLevel,
      requiresHumanApproval: false,
      status: 'APPROVED',
    };
  }

  private containsFullSolutionLeak(text: string): boolean {
    if (!text || typeof text !== 'string') return false;
    const lower = text.toLowerCase();
    const hasCompleteMainFunction =
      (lower.includes('int main()') || lower.includes('def main(')) &&
      (lower.includes('return 0') || lower.includes('if __name__ =='));
    const hasExplicitCodeSolution =
      lower.includes('đây là code hoàn chỉnh') ||
      lower.includes('đây là toàn bộ lời giải') ||
      lower.includes('code đầy đủ:');
    return hasCompleteMainFunction || hasExplicitCodeSolution;
  }

  private readonly inMemoryCooldowns = new Map<string, number>();

  private async isKeyInCooldown(key: string): Promise<boolean> {
    const now = Date.now();
    const memExpiry = this.inMemoryCooldowns.get(key);
    if (memExpiry && memExpiry > now) {
      return true;
    }
    if (this.redisService) {
      try {
        const val = await this.redisService.get(key);
        if (val) return true;
      } catch (err: any) {
        this.logger.warn(`Redis isKeyInCooldown failed, using in-memory: ${err.message}`);
      }
    }
    return false;
  }

  private async setCooldown(key: string, seconds: number): Promise<void> {
    this.inMemoryCooldowns.set(key, Date.now() + seconds * 1000);
    if (this.redisService) {
      try {
        await this.redisService.set(key, '1', seconds);
      } catch (err: any) {
        this.logger.warn(`Redis setCooldown failed, using in-memory: ${err.message}`);
      }
    }
  }
}
