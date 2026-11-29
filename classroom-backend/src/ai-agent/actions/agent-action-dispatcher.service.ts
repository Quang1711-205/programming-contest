import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { ActionGovernanceService, GovernanceCheckResult } from './action-governance.service';
import { ContentManagementActionsService } from './content-management-actions.service';
import { AdaptiveHintActionsService } from './adaptive-hint-actions.service';
import { AdaptiveAssignmentActionsService } from './adaptive-assignment-actions.service';
import { PedagogicalInterventionActionsService } from './pedagogical-intervention-actions.service';
import { TeacherEscalationActionsService } from './teacher-escalation-actions.service';
import { LearnerCommunicationActionsService } from './learner-communication-actions.service';
import { PrismaService } from '../../database/prisma.service';
import { GeminiToolDeclaration } from '../tools';

export interface ActionExecutionResponse<T = any> {
  actionName: string;
  success: boolean;
  governance: GovernanceCheckResult;
  data?: T;
  error?: string;
  executedAt: string;
}

@Injectable()
export class AgentActionDispatcherService {
  private readonly logger = new Logger(AgentActionDispatcherService.name);

  constructor(
    private readonly governanceService: ActionGovernanceService,
    private readonly contentManagementActions: ContentManagementActionsService,
    private readonly adaptiveHintActions: AdaptiveHintActionsService,
    private readonly adaptiveAssignmentActions: AdaptiveAssignmentActionsService,
    private readonly pedagogicalInterventionActions: PedagogicalInterventionActionsService,
    private readonly teacherEscalationActions: TeacherEscalationActionsService,
    private readonly learnerCommunicationActions: LearnerCommunicationActionsService,
    private readonly prisma: PrismaService,
  ) {}

  getGeminiActionDeclarations(group?: string): GeminiToolDeclaration[] {
    const allActions: Array<{ group: string; declaration: GeminiToolDeclaration }> = [
      {
        group: 'content_management',
        declaration: {
          name: 'create_exercise',
          description: 'Tạo bài tập mới dạng Draft/AI_Generated lưu vào kho bổ trợ. Tách quyền: Cần phê duyệt trước khi xuất bản vào lớp.',
          parameters: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING', description: 'Tiêu đề bài tập' },
              description: { type: 'STRING', description: 'Mô tả chi tiết đề bài' },
              skillTag: { type: 'STRING', description: 'Thẻ kỹ năng mục tiêu' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              lessonId: { type: 'STRING', description: 'Mã bài học liên quan' },
              difficulty: { type: 'STRING', enum: ['EASY', 'MEDIUM', 'HARD'], description: 'Độ khó' },
              timeLimitMs: { type: 'INTEGER', description: 'Giới hạn thời gian (ms)' },
              memoryLimitMb: { type: 'INTEGER', description: 'Giới hạn bộ nhớ (MB)' },
              sampleInput: { type: 'STRING', description: 'Dữ liệu đầu vào mẫu' },
              sampleOutput: { type: 'STRING', description: 'Kết quả đầu ra mẫu' },
              testCasesJson: { type: 'STRING', description: 'JSON danh sách test case' },
            },
            required: ['title', 'description', 'skillTag', 'subjectId'],
          },
        },
      },
      {
        group: 'content_management',
        declaration: {
          name: 'create_content',
          description: 'Tạo bản tóm tắt lý thuyết khắc phục ngộ nhận từ lỗi sai và kết quả làm bài trước đó của người học.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              lessonId: { type: 'STRING', description: 'Mã bài học' },
              skillTag: { type: 'STRING', description: 'Kỹ năng cần tóm tắt' },
              mistakeSummary: { type: 'STRING', description: 'Tóm tắt các lỗi học sinh đã mắc phải' },
              remedialTheoryMarkdown: { type: 'STRING', description: 'Nội dung lý thuyết bổ trợ định dạng Markdown' },
            },
            required: ['studentId', 'skillTag', 'mistakeSummary', 'remedialTheoryMarkdown'],
          },
        },
      },
      {
        group: 'content_management',
        declaration: {
          name: 'clone_exercise',
          description: 'Tạo biến thể từ bài tập có sẵn trong hệ thống (thay đổi tham số, dữ liệu test để học sinh luyện lại).',
          parameters: {
            type: 'OBJECT',
            properties: {
              sourceProblemId: { type: 'STRING', description: 'Mã bài tập gốc' },
              newTitle: { type: 'STRING', description: 'Tiêu đề biến thể mới' },
              targetSkillTag: { type: 'STRING', description: 'Thẻ kỹ năng' },
              parameterAdjustments: { type: 'STRING', description: 'Mô tả thay đổi tham số' },
            },
            required: ['sourceProblemId', 'newTitle'],
          },
        },
      },
      {
        group: 'content_management',
        declaration: {
          name: 'validate_exercise',
          description: 'Kiểm tra cấu trúc, test case, độ khó và tính hợp lệ của bài tập trước khi lưu trữ.',
          parameters: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING', description: 'Tiêu đề bài tập' },
              description: { type: 'STRING', description: 'Mô tả đề bài' },
              sampleInput: { type: 'STRING', description: 'Input mẫu' },
              sampleOutput: { type: 'STRING', description: 'Output mẫu' },
              timeLimitMs: { type: 'INTEGER', description: 'Thời gian chạy' },
            },
            required: ['title', 'description'],
          },
        },
      },

      {
        group: 'adaptive_hint',
        declaration: {
          name: 'generate_hint',
          description: 'Tạo gợi ý phân cấp theo thang nhận thức M1 (Định hướng) -> M2 (Gợi mở cách tiếp cận) -> M3 (Mã giả từng bước) -> M4 (Ví dụ tương tự). Tuyệt đối không đưa code hoàn chỉnh.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              problemId: { type: 'STRING', description: 'Mã bài tập' },
              currentLevel: {
                type: 'STRING',
                enum: ['M1_DIRECTIONAL', 'M2_LEADING_APPROACH', 'M3_STEP_BY_STEP', 'M4_ANALOGOUS_EXAMPLE'],
                description: 'Cấp độ gợi ý mong muốn (nếu bỏ trống hệ thống tự tính toán)',
              },
              errorLog: { type: 'STRING', description: 'Nhật ký lỗi của lần nộp gần nhất' },
              studentCode: { type: 'STRING', description: 'Mã nguồn hiện tại của sinh viên' },
            },
            required: ['studentId', 'problemId'],
          },
        },
      },
      {
        group: 'adaptive_hint',
        declaration: {
          name: 'get_next_hint_level',
          description: 'Xác định cấp độ gợi ý kế tiếp cho học sinh dựa trên lịch sử gợi ý đã nhận và số lần thử lại.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              problemId: { type: 'STRING', description: 'Mã bài tập' },
            },
            required: ['studentId', 'problemId'],
          },
        },
      },
      {
        group: 'adaptive_hint',
        declaration: {
          name: 'deliver_hint',
          description: 'Gửi gợi ý đã xác thực đến giao diện IDE của người học qua thông báo hoặc popup.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              problemId: { type: 'STRING', description: 'Mã bài tập' },
              hintLevel: {
                type: 'STRING',
                enum: ['M1_DIRECTIONAL', 'M2_LEADING_APPROACH', 'M3_STEP_BY_STEP', 'M4_ANALOGOUS_EXAMPLE'],
                description: 'Cấp độ gợi ý',
              },
              hintContent: { type: 'STRING', description: 'Nội dung văn bản gợi ý' },
            },
            required: ['studentId', 'problemId', 'hintLevel', 'hintContent'],
          },
        },
      },
      {
        group: 'adaptive_hint',
        declaration: {
          name: 'explain_error',
          description: 'Giải thích nguyên nhân lỗi cú pháp, kiểu dữ liệu hoặc tư duy logic và đặt câu hỏi gợi mở Socratic.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              problemId: { type: 'STRING', description: 'Mã bài tập' },
              codeSnippet: { type: 'STRING', description: 'Đoạn mã bị lỗi' },
              errorLog: { type: 'STRING', description: 'Thông báo lỗi từ trình chấm hoặc compiler' },
            },
            required: ['studentId', 'problemId', 'codeSnippet', 'errorLog'],
          },
        },
      },

      {
        group: 'adaptive_assignment',
        declaration: {
          name: 'assign_exercise',
          description: 'Giao một bài tập luyện tập cụ thể cho người học với lý do sư phạm rõ ràng.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              problemId: { type: 'STRING', description: 'Mã bài tập cần giao' },
              lessonId: { type: 'STRING', description: 'Mã bài học' },
              assignedReason: { type: 'STRING', description: 'Lý do sư phạm giao bài' },
            },
            required: ['studentId', 'problemId', 'assignedReason'],
          },
        },
      },
      {
        group: 'adaptive_assignment',
        declaration: {
          name: 'recommend_exercises',
          description: 'Chọn các bài tập phù hợp với kỹ năng còn yếu dựa trên vùng phát triển gần ZPD.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              skillTag: { type: 'STRING', description: 'Thẻ kỹ năng cần bổ trợ' },
              limit: { type: 'INTEGER', description: 'Số lượng bài cần lấy' },
            },
            required: ['studentId', 'subjectId'],
          },
        },
      },
      {
        group: 'adaptive_assignment',
        declaration: {
          name: 'create_practice_set',
          description: 'Tạo bộ bài luyện tập cá nhân hóa theo kỹ năng hiện tại (gọi DKT Mastery & LightGBM Dropout Risk để lấy kết quả).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              focusSkillTags: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Danh sách kỹ năng trọng tâm' },
              totalProblems: { type: 'INTEGER', description: 'Số lượng bài tập trong bộ' },
              practiceTitle: { type: 'STRING', description: 'Tiêu đề bộ luyện tập' },
            },
            required: ['studentId', 'subjectId'],
          },
        },
      },

      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'create_intervention',
          description: 'Khởi tạo kế hoạch can thiệp sư phạm đa bước (Tier 1: Nhắc nhở -> Tier 2: Bổ trợ vi mô -> Tier 3: Tái cấu trúc lộ trình).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              lessonId: { type: 'STRING', description: 'Mã bài học' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              skillTag: { type: 'STRING', description: 'Kỹ năng mục tiêu' },
              interventionTier: {
                type: 'STRING',
                enum: ['NONE', 'TIER_1_NUDGE', 'TIER_2_REMEDIAL', 'TIER_3_ROADMAP_RESTRUCTURE'],
                description: 'Tầng can thiệp',
              },
              pedagogicalGoal: { type: 'STRING', description: 'Mục tiêu sư phạm' },
              triggerReason: { type: 'STRING', description: 'Nguyên nhân kích hoạt (Dự báo LightGBM, số lần sai)' },
            },
            required: ['studentId', 'lessonId', 'skillTag', 'interventionTier', 'pedagogicalGoal', 'triggerReason'],
          },
        },
      },
      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'execute_intervention',
          description: 'Thực thi một bước cụ thể trong kế hoạch can thiệp đã được phê duyệt.',
          parameters: {
            type: 'OBJECT',
            properties: {
              interventionId: { type: 'STRING', description: 'Mã kế hoạch can thiệp' },
              stepIndex: { type: 'INTEGER', description: 'Chỉ số bước cần thực thi (0, 1, 2...)' },
              stepActionName: { type: 'STRING', description: 'Tên hành động thực thi' },
            },
            required: ['interventionId', 'stepIndex', 'stepActionName'],
          },
        },
      },
      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'update_intervention_status',
          description: 'Cập nhật trạng thái tiến trình can thiệp sư phạm.',
          parameters: {
            type: 'OBJECT',
            properties: {
              interventionId: { type: 'STRING', description: 'Mã can thiệp' },
              status: {
                type: 'STRING',
                enum: ['PENDING', 'ACTIVE', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED'],
                description: 'Trạng thái mới',
              },
              notes: { type: 'STRING', description: 'Ghi chú cập nhật' },
            },
            required: ['interventionId', 'status'],
          },
        },
      },
      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'cancel_intervention',
          description: 'Hủy kế hoạch can thiệp khi không còn phù hợp (học sinh đã tự giải được hoặc chuyển chiến lược).',
          parameters: {
            type: 'OBJECT',
            properties: {
              interventionId: { type: 'STRING', description: 'Mã can thiệp' },
              cancellationReason: { type: 'STRING', description: 'Lý do hủy' },
            },
            required: ['interventionId', 'cancellationReason'],
          },
        },
      },
      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'close_intervention',
          description: 'Kết thúc can thiệp khi người học đã đạt tiêu chí làm chủ kiến thức.',
          parameters: {
            type: 'OBJECT',
            properties: {
              interventionId: { type: 'STRING', description: 'Mã can thiệp' },
              isPassed: { type: 'BOOLEAN', description: 'Đã vượt qua hay chưa' },
              completionSummary: { type: 'STRING', description: 'Tóm tắt kết quả' },
            },
            required: ['interventionId', 'isPassed', 'completionSummary'],
          },
        },
      },

      {
        group: 'teacher_escalation',
        declaration: {
          name: 'create_teacher_alert',
          description: 'Tạo cảnh báo sư phạm tới giảng viên khi học sinh gặp nguy cơ bỏ cuộc cao hoặc bế tắc bất thường, kèm gói bằng chứng đầy đủ.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              skillTag: { type: 'STRING', description: 'Kỹ năng gặp khó' },
              severity: { type: 'STRING', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], description: 'Mức độ nghiêm trọng' },
              alertTitle: { type: 'STRING', description: 'Tiêu đề cảnh báo' },
              evidencePackage: {
                type: 'OBJECT',
                properties: {
                  dropoutRisk: { type: 'NUMBER', description: 'Rủi ro nản chí (%)' },
                  consecutiveFailures: { type: 'INTEGER', description: 'Số lần sai liên tiếp' },
                },
                required: ['dropoutRisk', 'consecutiveFailures'],
                description: 'Gói bằng chứng định lượng',
              },
            },
            required: ['studentId', 'skillTag', 'severity', 'alertTitle', 'evidencePackage'],
          },
        },
      },
      {
        group: 'teacher_escalation',
        declaration: {
          name: 'send_teacher_notification',
          description: 'Gửi thông báo cảnh báo đến kênh đã cấu hình của giảng viên (Dashboard/Email/WebSocket).',
          parameters: {
            type: 'OBJECT',
            properties: {
              alertId: { type: 'STRING', description: 'Mã cảnh báo đã tạo' },
              channel: { type: 'STRING', enum: ['DASHBOARD_BADGE', 'EMAIL', 'WEBSOCKET'], description: 'Kênh gửi' },
            },
            required: ['alertId'],
          },
        },
      },
      {
        group: 'teacher_escalation',
        declaration: {
          name: 'escalate_learning_case',
          description: 'Leo thang trường hợp can thiệp sâu cấp độ Giảng viên/Khoa khi sinh viên rơi vào bế tắc kéo dài.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              escalationReason: { type: 'STRING', description: 'Lý do leo thang' },
              caseSummary: { type: 'STRING', description: 'Tóm tắt toàn bộ ca học tập' },
              recommendedPedagogicalStrategy: {
                type: 'STRING',
                enum: ['ONE_ON_ONE_TUTORING', 'CURRICULUM_RESTRUCTURE', 'PREREQUISITE_BACKTRACKING'],
                description: 'Chiến lược đề xuất cho giảng viên',
              },
            },
            required: ['studentId', 'escalationReason', 'caseSummary', 'recommendedPedagogicalStrategy'],
          },
        },
      },
      {
        group: 'teacher_escalation',
        declaration: {
          name: 'acknowledge_teacher_alert',
          description: 'Ghi nhận giảng viên đã tiếp nhận cảnh báo.',
          parameters: {
            type: 'OBJECT',
            properties: {
              alertId: { type: 'STRING', description: 'Mã cảnh báo' },
              teacherNotes: { type: 'STRING', description: 'Ghi chú của giảng viên' },
            },
            required: ['alertId'],
          },
        },
      },
      {
        group: 'teacher_escalation',
        declaration: {
          name: 'resolve_teacher_alert',
          description: 'Đóng cảnh báo sau khi giảng viên đã xử lý xong.',
          parameters: {
            type: 'OBJECT',
            properties: {
              alertId: { type: 'STRING', description: 'Mã cảnh báo' },
              resolutionSummary: { type: 'STRING', description: 'Tóm tắt giải pháp đã áp dụng' },
            },
            required: ['alertId', 'resolutionSummary'],
          },
        },
      },

      {
        group: 'learner_communication',
        declaration: {
          name: 'send_learning_message',
          description: 'Gửi thông điệp học tập, khích lệ tinh thần hoặc định hướng phương pháp học đến người học.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              messageType: {
                type: 'STRING',
                enum: ['ENCOURAGEMENT', 'CONCEPT_NUDGE', 'MILESTONE_CONGRATS', 'STUDY_STRATEGY'],
                description: 'Loại thông điệp',
              },
              title: { type: 'STRING', description: 'Tiêu đề' },
              content: { type: 'STRING', description: 'Nội dung thông điệp' },
            },
            required: ['studentId', 'messageType', 'title', 'content'],
          },
        },
      },
      {
        group: 'learner_communication',
        declaration: {
          name: 'send_practice_reminder',
          description: 'Gửi lời nhắc hoàn thành bài luyện tập tồn đọng (có cơ chế rate limit chống spam).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              pendingProblemsCount: { type: 'INTEGER', description: 'Số bài tập còn tồn' },
              targetLessonTitle: { type: 'STRING', description: 'Tên bài học' },
              reminderTone: { type: 'STRING', enum: ['GENTLE', 'URGENT', 'MOTIVATIONAL'], description: 'Văn phong nhắc nhở' },
            },
            required: ['studentId', 'pendingProblemsCount'],
          },
        },
      },
      {
        group: 'learner_communication',
        declaration: {
          name: 'send_progress_feedback',
          description: 'Phản hồi tiến độ học tập dựa trên mức tăng trưởng điểm thành thạo DKT.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              masteryDelta: { type: 'NUMBER', description: 'Mức tăng điểm thành thạo' },
              masteredSkills: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Các kỹ năng tiến bộ' },
              feedbackCommentary: { type: 'STRING', description: 'Nhận xét chi tiết' },
            },
            required: ['studentId', 'subjectId', 'masteryDelta', 'masteredSkills', 'feedbackCommentary'],
          },
        },
      },
      {
        group: 'learner_communication',
        declaration: {
          name: 'schedule_learning_notification',
          description: 'Lên lịch thông báo học tập vào thời điểm cụ thể.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              notificationType: { type: 'STRING', description: 'Loại thông báo' },
              title: { type: 'STRING', description: 'Tiêu đề' },
              body: { type: 'STRING', description: 'Nội dung' },
              scheduledFor: { type: 'STRING', description: 'Thời điểm gửi (ISO string)' },
            },
            required: ['studentId', 'notificationType', 'title', 'body', 'scheduledFor'],
          },
        },
      },
      {
        group: 'learner_communication',
        declaration: {
          name: 'cancel_scheduled_notification',
          description: 'Hủy thông báo đã lên lịch.',
          parameters: {
            type: 'OBJECT',
            properties: {
              scheduledId: { type: 'STRING', description: 'Mã thông báo đã lên lịch' },
              cancellationReason: { type: 'STRING', description: 'Lý do hủy' },
            },
            required: ['scheduledId'],
          },
        },
      },
    ];

    if (group) {
      return allActions.filter((a) => a.group === group).map((a) => a.declaration);
    }
    return allActions.map((a) => a.declaration);
  }

  async executeAction(
    actionName: string,
    args: any,
    callerRole: string = 'AI_AGENT',
  ): Promise<ActionExecutionResponse> {
    const executedAt = new Date().toISOString();
    this.logger.log(`[AgentActionDispatcher] Executing action '${actionName}' (Role: ${callerRole}) with args: ${JSON.stringify(args).substring(0, 150)}...`);

    const governance = await this.governanceService.checkGovernance({
      actionName,
      studentId: args.studentId,
      callerRole,
      payload: args,
    });

    if (!governance.authorized) {
      this.logger.warn(`[AgentActionDispatcher] Action '${actionName}' blocked by Governance: ${governance.reason}`);
      return {
        actionName,
        success: false,
        governance,
        error: governance.reason || 'Hành động bị chặn bởi chính sách an toàn sư phạm.',
        executedAt,
      };
    }

    try {
      let data: any;

      switch (actionName) {
        case 'create_exercise':
          data = await this.contentManagementActions.createExercise(args);
          break;

        case 'create_content':
          data = await this.contentManagementActions.createContent(args);
          break;

        case 'clone_exercise':
          data = await this.contentManagementActions.cloneExercise(args);
          break;

        case 'validate_exercise':
          data = await this.contentManagementActions.validateExercise(args);
          break;

        case 'generate_hint':
          data = await this.adaptiveHintActions.generateHint(args);
          break;

        case 'get_next_hint_level':
          data = await this.adaptiveHintActions.getNextHintLevel(args.studentId, args.problemId);
          break;

        case 'deliver_hint':
          data = await this.adaptiveHintActions.deliverHint(args);
          break;

        case 'explain_error':
          data = await this.adaptiveHintActions.explainError(args);
          break;

        case 'assign_exercise':
          data = await this.adaptiveAssignmentActions.assignExercise(args);
          break;

        case 'recommend_exercises':
          data = await this.adaptiveAssignmentActions.recommendExercises(args);
          break;

        case 'create_practice_set':
          data = await this.adaptiveAssignmentActions.createPracticeSet(args);
          break;

        case 'create_intervention':
          data = await this.pedagogicalInterventionActions.createIntervention(args);
          break;

        case 'execute_intervention':
          data = await this.pedagogicalInterventionActions.executeIntervention(args);
          break;

        case 'update_intervention_status':
          data = await this.pedagogicalInterventionActions.updateInterventionStatus(args);
          break;

        case 'cancel_intervention':
          data = await this.pedagogicalInterventionActions.cancelIntervention(args);
          break;

        case 'close_intervention':
          data = await this.pedagogicalInterventionActions.closeIntervention(args);
          break;

        case 'create_teacher_alert':
          data = await this.teacherEscalationActions.createTeacherAlert(args);
          break;

        case 'send_teacher_notification':
          data = await this.teacherEscalationActions.sendTeacherNotification(args);
          break;

        case 'escalate_learning_case':
          data = await this.teacherEscalationActions.escalateLearningCase(args);
          break;

        case 'acknowledge_teacher_alert':
          data = await this.teacherEscalationActions.acknowledgeTeacherAlert(args);
          break;

        case 'resolve_teacher_alert':
          data = await this.teacherEscalationActions.resolveTeacherAlert(args);
          break;

        case 'send_learning_message':
          data = await this.learnerCommunicationActions.sendLearningMessage(args);
          break;

        case 'send_practice_reminder':
          data = await this.learnerCommunicationActions.sendPracticeReminder(args);
          break;

        case 'send_progress_feedback':
          data = await this.learnerCommunicationActions.sendProgressFeedback(args);
          break;

        case 'schedule_learning_notification':
          data = await this.learnerCommunicationActions.scheduleLearningNotification(args);
          break;

        case 'cancel_scheduled_notification':
          data = await this.learnerCommunicationActions.cancelScheduledNotification(args);
          break;

        default:
          throw new NotFoundException(`Công cụ tác động '${actionName}' không tồn tại trong hệ thống.`);
      }

      if (args.studentId) {
        await this.prisma.userAuditLog.create({
          data: {
            studentId: args.studentId,
            actorEmail: 'agent.actuator@codeadapt.ai',
            actorName: 'CodeAdapt Pedagogical Actuator',
            actorRole: 'AI_AGENT',
            action: `ACTION_EXECUTE_${actionName.toUpperCase()}`,
            entity: 'AGENT_ACTUATOR',
            ipAddress: '127.0.0.1',
            userAgent: 'CodeAdapt-ActionDispatcher/2.5',
            details: `Thực thi thành công tác động: ${actionName} (Risk: ${governance.riskLevel})`,
          },
        });
      }

      return {
        actionName,
        success: true,
        governance,
        data,
        executedAt,
      };
    } catch (err: any) {
      this.logger.error(`[AgentActionDispatcher] Action '${actionName}' failed: ${err.message}`, err.stack);

      let sanitized = err.message || 'Lỗi xử lý nội bộ trong hệ thống công cụ tác động.';
      if (
        sanitized.includes('Prisma') ||
        sanitized.includes('Foreign key') ||
        sanitized.includes('SELECT') ||
        sanitized.includes('INSERT') ||
        sanitized.includes('UPDATE')
      ) {
        sanitized = 'Lỗi dữ liệu: Ràng buộc thực thể không hợp lệ hoặc dữ liệu không tồn tại trong CSDL.';
      }

      return {
        actionName,
        success: false,
        governance,
        error: sanitized,
        executedAt,
      };
    }
  }
}
