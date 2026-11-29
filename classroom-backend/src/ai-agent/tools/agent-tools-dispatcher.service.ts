import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { LearnerProfileToolsService } from './learner-profile-tools.service';
import { KnowledgePredictionToolsService } from './knowledge-prediction-tools.service';
import { LearningContentToolsService } from './learning-content-tools.service';
import { LearnerStateUpdateToolsService } from './learner-state-update-tools.service';
import { PedagogicalInterventionToolsService } from './pedagogical-intervention-tools.service';
import { AgentMemoryAuditToolsService } from './agent-memory-audit-tools.service';

export interface GeminiFunctionParameter {
  type: 'STRING' | 'NUMBER' | 'INTEGER' | 'BOOLEAN' | 'ARRAY' | 'OBJECT';
  description?: string;
  enum?: string[];
  items?: GeminiFunctionParameter;
  properties?: Record<string, GeminiFunctionParameter>;
  required?: string[];
}

export interface GeminiToolDeclaration {
  name: string;
  description: string;
  parameters: {
    type: 'OBJECT';
    properties: Record<string, GeminiFunctionParameter>;
    required?: string[];
  };
}

export interface ToolExecutionResponse<T = any> {
  toolName: string;
  success: boolean;
  data?: T;
  error?: string;
  executedAt: string;
}

@Injectable()
export class AgentToolsDispatcherService {
  private readonly logger = new Logger(AgentToolsDispatcherService.name);

  constructor(
    private readonly learnerProfileTools: LearnerProfileToolsService,
    private readonly knowledgePredictionTools: KnowledgePredictionToolsService,
    private readonly learningContentTools: LearningContentToolsService,
    private readonly learnerStateUpdateTools: LearnerStateUpdateToolsService,
    private readonly pedagogicalInterventionTools: PedagogicalInterventionToolsService,
    private readonly agentMemoryAuditTools: AgentMemoryAuditToolsService,
  ) {}

  getGeminiToolDeclarations(group?: string): GeminiToolDeclaration[] {
    const allTools: Array<{ group: string; declaration: GeminiToolDeclaration }> = [
      {
        group: 'learner_profile',
        declaration: {
          name: 'get_learner_profile',
          description: 'Lấy thông tin học tập cần thiết của người học, bao gồm kết quả bài kiểm tra đầu vào (Placement Test), mục tiêu và lớp học.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh duy nhất của học sinh (UUID)' },
              subjectId: { type: 'STRING', description: 'Mã môn học (tùy chọn)' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'learner_profile',
        declaration: {
          name: 'get_learning_history',
          description: 'Lấy lịch sử làm bài, số lần thử, thời gian chạy và kết quả nộp bài (AC, WA, TLE, CTE) gần đây của học sinh.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh duy nhất của học sinh (UUID)' },
              limit: { type: 'INTEGER', description: 'Số lượng bài nộp cần lấy (mặc định: 10, tối đa: 50)' },
              subjectId: { type: 'STRING', description: 'Lọc theo môn học cụ thể (tùy chọn)' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'learner_profile',
        declaration: {
          name: 'get_recent_interactions',
          description: 'Lấy các tương tác gần nhất giữa người học và hệ thống (chuyển tab, sao chép code, câu hỏi chatbot, phiên giải bài).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh của học sinh' },
              limit: { type: 'INTEGER', description: 'Số lượng tương tác cần lấy (mặc định: 15)' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'learner_profile',
        declaration: {
          name: 'get_current_session',
          description: 'Lấy trạng thái phiên học/phiên làm bài hiện tại hoặc gần nhất của học sinh (bài đang làm, số lần nộp, thời lượng, trạng thái giải).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh của học sinh' },
              lessonId: { type: 'STRING', description: 'Lọc theo bài học cụ thể (tùy chọn)' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'learner_profile',
        declaration: {
          name: 'get_learner_level',
          description: 'Lấy mức phân loại người học 4 mức (Giỏi, Khá, Trung bình, Yếu), tín hiệu kết hợp (DKT/LightGBM) và các hành động được phép.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh của học sinh' },
              skillTag: { type: 'STRING', description: 'Tên kỹ năng (tùy chọn)' },
              subjectId: { type: 'STRING', description: 'Mã môn học (tùy chọn)' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'learner_profile',
        declaration: {
          name: 'get_teacher_alert_policy_status',
          description: 'Kiểm tra trạng thái chính sách cảnh báo giảng viên: xác định học sinh đã chạm ngưỡng kích hoạt cảnh báo bất thường chưa.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh của học sinh' },
              skillTag: { type: 'STRING', description: 'Tên kỹ năng cần kiểm tra' },
              subjectId: { type: 'STRING', description: 'Mã môn học (tùy chọn)' },
            },
            required: ['studentId', 'skillTag'],
          },
        },
      },

      {
        group: 'knowledge_prediction',
        declaration: {
          name: 'get_learner_state',
          description: 'Lấy trạng thái người học hiện tại: kỹ năng yếu nhất, kỹ năng mạnh nhất, mastery trung bình, chuỗi bài sai và mức độ rủi ro.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh của học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học (mặc định: default-subject)' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'knowledge_prediction',
        declaration: {
          name: 'get_skill_mastery',
          description: 'Lấy mức độ thành thạo theo từng kỹ năng từ mô hình Deep Knowledge Tracing / BKT trong CSDL.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh của học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              skillTag: { type: 'STRING', description: 'Thẻ kỹ năng cụ thể cần tra cứu (ví dụ: "Vòng lặp", "Mảng 1 chiều")' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'knowledge_prediction',
        declaration: {
          name: 'get_success_prediction',
          description: 'Gọi mô hình LightGBM GBDT để tính xác suất giải đúng P(AC) ở lần thử tiếp theo, điểm phù hợp ZPD và phân tích đóng góp đặc trưng (Local Attribution).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh của học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              lessonId: { type: 'STRING', description: 'Mã bài học hiện tại' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'knowledge_prediction',
        declaration: {
          name: 'get_dropout_risk',
          description: 'Gọi mô hình LightGBM GBDT để tính xác suất rủi ro nản chí/bỏ cuộc (Dropout Risk) và phân cấp can thiệp sư phạm (Tier 1/2/3).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh của học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              lessonId: { type: 'STRING', description: 'Mã bài học hiện tại' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'knowledge_prediction',
        declaration: {
          name: 'get_risk_forecast',
          description: 'Gọi chuỗi mô hình động LightGBM + BKT để dự báo rủi ro qua các phiên học tiếp theo (3-5 phiên), so sánh kịch bản giữ nguyên vs có can thiệp.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã định danh của học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              lessonId: { type: 'STRING', description: 'Mã bài học hiện tại' },
              horizon: { type: 'INTEGER', description: 'Số phiên học cần dự báo (mặc định: 3, tối đa: 5)' },
            },
            required: ['studentId'],
          },
        },
      },

      {
        group: 'learning_content',
        declaration: {
          name: 'get_problem_details',
          description: 'Lấy chi tiết đề bài, độ khó, giới hạn thời gian/bộ nhớ và sample test cases từ ngân hàng bài tập hoặc kho bổ trợ.',
          parameters: {
            type: 'OBJECT',
            properties: {
              problemId: { type: 'STRING', description: 'Mã bài tập cần lấy thông tin' },
            },
            required: ['problemId'],
          },
        },
      },
      {
        group: 'learning_content',
        declaration: {
          name: 'get_available_learning_resources',
          description: 'Tìm bài giảng, video hướng dẫn và tài liệu lý thuyết phù hợp với kỹ năng mục tiêu hoặc chủ đề hổng.',
          parameters: {
            type: 'OBJECT',
            properties: {
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              topicId: { type: 'STRING', description: 'Mã chủ đề bài giảng' },
              skillTag: { type: 'STRING', description: 'Tên kỹ năng cần tìm tài liệu' },
              limit: { type: 'INTEGER', description: 'Số tài liệu tối đa cần lấy' },
            },
          },
        },
      },
      {
        group: 'learning_content',
        declaration: {
          name: 'get_remedial_candidates',
          description: 'Lấy danh sách bài luyện tập bổ trợ từ kho bài tập bổ trợ (remedial_problem_bank) phù hợp với kỹ năng yếu, đã khử trùng lặp các bài đã giải.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              skillTag: { type: 'STRING', description: 'Thẻ kỹ năng cần bổ trợ' },
              limit: { type: 'INTEGER', description: 'Số lượng bài cần lấy (mặc định: 3)' },
            },
            required: ['studentId', 'skillTag'],
          },
        },
      },
      {
        group: 'learning_content',
        declaration: {
          name: 'get_prerequisite_skills',
          description: 'Lấy các kỹ năng tiên quyết của một bài học hoặc kỹ năng mục tiêu, kèm trạng thái hoàn thành của học sinh.',
          parameters: {
            type: 'OBJECT',
            properties: {
              lessonId: { type: 'STRING', description: 'Mã bài học cần kiểm tra tiên quyết' },
              skillTag: { type: 'STRING', description: 'Tên kỹ năng cần kiểm tra tiên quyết' },
              studentId: { type: 'STRING', description: 'Mã học sinh để kiểm tra xem đã đạt mastery chưa' },
            },
          },
        },
      },

      {
        group: 'learner_state_update',
        declaration: {
          name: 'update_learner_state',
          description: 'Cập nhật trạng thái học tập đã được xác thực (đánh dấu hoàn thành bài học hoặc phiên giải bài).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              lessonId: { type: 'STRING', description: 'Mã bài học' },
              problemId: { type: 'STRING', description: 'Mã bài tập' },
              isLessonCompleted: { type: 'BOOLEAN', description: 'Đánh dấu bài học đã hoàn thành' },
              watchedSeconds: { type: 'NUMBER', description: 'Số giây video đã xem' },
              isProblemSolved: { type: 'BOOLEAN', description: 'Đánh dấu bài tập đã giải đúng' },
              problemScore: { type: 'NUMBER', description: 'Điểm số bài tập' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'learner_state_update',
        declaration: {
          name: 'record_skill_evidence',
          description: 'Lưu bằng chứng học tập và kích hoạt cập nhật Bayesian BKT/DKT chính thống trong CSDL. LLM không tự gán điểm mastery.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
              skillTag: { type: 'STRING', description: 'Thẻ kỹ năng được đánh giá' },
              isCorrect: { type: 'BOOLEAN', description: 'Kết quả làm bài (true: đúng/AC, false: sai)' },
              evidenceContext: { type: 'STRING', description: 'Mô tả ngữ cảnh bằng chứng (lý do sai/đúng)' },
            },
            required: ['studentId', 'subjectId', 'skillTag', 'isCorrect'],
          },
        },
      },
      {
        group: 'learner_state_update',
        declaration: {
          name: 'record_error_pattern',
          description: 'Lưu loại lỗi cụ thể (cú pháp, thuật toán, timeout, ngộ nhận khái niệm) vào nhật ký để phân tích sư phạm.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              problemId: { type: 'STRING', description: 'Mã bài tập bị lỗi' },
              lessonId: { type: 'STRING', description: 'Mã bài học' },
              errorCategory: {
                type: 'STRING',
                enum: [
                  'SYNTAX_ERROR',
                  'LOGICAL_ERROR',
                  'TIME_LIMIT_EXCEEDED',
                  'MEMORY_LIMIT_EXCEEDED',
                  'RUNTIME_ERROR',
                  'CONCEPTUAL_MISCONCEPTION',
                ],
                description: 'Phân loại lỗi chính xác',
              },
              errorMessage: { type: 'STRING', description: 'Chi tiết thông điệp lỗi hoặc phân tích của Agent' },
              codeSnippet: { type: 'STRING', description: 'Đoạn mã gây lỗi (tùy chọn)' },
              detectedMisconception: { type: 'STRING', description: 'Ngộ nhận khái niệm cốt lõi (nếu có)' },
            },
            required: ['studentId', 'problemId', 'errorCategory', 'errorMessage'],
          },
        },
      },
      {
        group: 'learner_state_update',
        declaration: {
          name: 'save_session_summary',
          description: 'Lưu tóm tắt phiên học (kiến thức trọng tâm, khái niệm đang gặp khó khăn, các bước hành động tiếp theo) để dùng ở các phiên sau.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              lessonId: { type: 'STRING', description: 'Mã bài học' },
              summary: { type: 'STRING', description: 'Nội dung tóm tắt phiên học' },
              strugglingConcepts: {
                type: 'ARRAY',
                items: { type: 'STRING' },
                description: 'Danh sách các khái niệm sinh viên đang gặp khó',
              },
              keyTakeaways: {
                type: 'ARRAY',
                items: { type: 'STRING' },
                description: 'Các điểm mấu chốt đã tiếp thu',
              },
              recommendedNextSteps: {
                type: 'ARRAY',
                items: { type: 'STRING' },
                description: 'Đề xuất hành động tiếp theo',
              },
            },
            required: ['studentId', 'summary'],
          },
        },
      },

      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'get_intervention_history',
          description: 'Kiểm tra lịch sử những can thiệp đã từng thực hiện cho người học (các bài bổ trợ, gợi ý AI Scaffolding).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              lessonId: { type: 'STRING', description: 'Lọc theo bài học' },
              limit: { type: 'INTEGER', description: 'Số bản ghi cần lấy' },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'save_agent_decision',
          description: 'Lưu quyết định sư phạm của LLM kèm căn cứ suy luận (Reasoning Chain) và tầng can thiệp (NONE / TIER_1_NUDGE / TIER_2_REMEDIAL / TIER_3_ROADMAP_RESTRUCTURE).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              interventionTier: {
                type: 'STRING',
                enum: ['NONE', 'TIER_1_NUDGE', 'TIER_2_REMEDIAL', 'TIER_3_ROADMAP_RESTRUCTURE'],
                description: 'Tầng can thiệp quyết định theo LightGBM',
              },
              rationale: { type: 'STRING', description: 'Chuỗi lý giải tại sao đưa ra quyết định này' },
              decisionAction: { type: 'STRING', description: 'Hành động cụ thể được quyết định thực thi' },
              lessonId: { type: 'STRING', description: 'Mã bài học' },
              subjectId: { type: 'STRING', description: 'Mã môn học' },
            },
            required: ['studentId', 'interventionTier', 'rationale', 'decisionAction'],
          },
        },
      },
      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'record_intervention_result',
          description: 'Ghi nhận kết quả sau khi người học làm bài can thiệp bổ trợ (đã vượt qua hay chưa, điểm số).',
          parameters: {
            type: 'OBJECT',
            properties: {
              interventionId: { type: 'STRING', description: 'Mã can thiệp (Remedial Node ID hoặc Exercise ID)' },
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              isPassed: { type: 'BOOLEAN', description: 'Trạng thái hoàn thành đạt yêu cầu' },
              score: { type: 'NUMBER', description: 'Điểm số đạt được' },
              completionNotes: { type: 'STRING', description: 'Ghi chú đánh giá thêm' },
            },
            required: ['interventionId', 'studentId', 'isPassed'],
          },
        },
      },
      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'schedule_remedial_activity',
          description: 'Lên lịch hoặc chèn trực tiếp bài tập bổ trợ / node can thiệp vi mô vào lộ trình học tập của học sinh.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              lessonId: { type: 'STRING', description: 'Mã bài học cần chèn' },
              skillTag: { type: 'STRING', description: 'Kỹ năng cần củng cố' },
              problemId: { type: 'STRING', description: 'Mã bài tập từ kho bổ trợ (nếu có)' },
              remediationType: {
                type: 'STRING',
                enum: ['AI_SCAFFOLDING_HINT', 'REMEDIAL_EXERCISE', 'REMEDIAL_QUIZ', 'ROADMAP_NODE'],
                description: 'Hình thức can thiệp',
              },
              instructions: { type: 'STRING', description: 'Hướng dẫn sư phạm hoặc phân tích lỗi sai cho học sinh' },
            },
            required: ['studentId', 'lessonId', 'skillTag', 'remediationType', 'instructions'],
          },
        },
      },
      {
        group: 'pedagogical_intervention',
        declaration: {
          name: 'mark_intervention_status',
          description: 'Cập nhật trạng thái thực hiện của một can thiệp sư phạm cụ thể.',
          parameters: {
            type: 'OBJECT',
            properties: {
              interventionId: { type: 'STRING', description: 'Mã can thiệp cần cập nhật' },
              isCompleted: { type: 'BOOLEAN', description: 'Đã hoàn thành hay chưa' },
              isPassed: { type: 'BOOLEAN', description: 'Đã vượt qua hay chưa' },
            },
            required: ['interventionId', 'isCompleted'],
          },
        },
      },

      {
        group: 'agent_memory_audit',
        declaration: {
          name: 'get_agent_memory',
          description: 'Lấy thông tin ghi nhớ dài hạn liên quan đến người học (phong cách code, lỗi hay lặp lại, đặc điểm nhận thức).',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              category: {
                type: 'STRING',
                enum: ['CODING_STYLE', 'RECURRING_MISCONCEPTION', 'PREFERENCE', 'COGNITIVE_PACE', 'GENERAL'],
                description: 'Lọc theo danh mục ghi nhớ',
              },
            },
            required: ['studentId'],
          },
        },
      },
      {
        group: 'agent_memory_audit',
        declaration: {
          name: 'save_agent_memory',
          description: 'Lưu thông tin ghi nhớ dài hạn đã được chọn lọc về người học vào hệ sinh thái bộ nhớ của Agent.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              memoryKey: { type: 'STRING', description: 'Khóa nhận diện thông tin ghi nhớ (ví dụ: "recursion_off_by_one_habit")' },
              category: {
                type: 'STRING',
                enum: ['CODING_STYLE', 'RECURRING_MISCONCEPTION', 'PREFERENCE', 'COGNITIVE_PACE', 'GENERAL'],
                description: 'Danh mục trí nhớ',
              },
              content: { type: 'STRING', description: 'Nội dung chi tiết thông tin ghi nhớ' },
            },
            required: ['studentId', 'memoryKey', 'category', 'content'],
          },
        },
      },
      {
        group: 'agent_memory_audit',
        declaration: {
          name: 'write_audit_log',
          description: 'Ghi nhận hành động và kết quả thực thi của Agent vào Audit Trail minh bạch của hệ thống.',
          parameters: {
            type: 'OBJECT',
            properties: {
              action: { type: 'STRING', description: 'Tên hành động thực thi' },
              entity: { type: 'STRING', description: 'Thực thể bị tác động (STUDENT, REMEDIAL_NODE, LESSON...)' },
              details: { type: 'STRING', description: 'Chi tiết hành động thực thi' },
              studentId: { type: 'STRING', description: 'Mã học sinh liên quan' },
              entityId: { type: 'STRING', description: 'Mã thực thể liên quan' },
            },
            required: ['action', 'entity', 'details'],
          },
        },
      },
      {
        group: 'agent_memory_audit',
        declaration: {
          name: 'get_decision_trace',
          description: 'Truy xuất chuỗi bằng chứng -> quyết định -> can thiệp -> kết quả (Decision Trace) để giảng viên hoặc hệ thống kiểm toán.',
          parameters: {
            type: 'OBJECT',
            properties: {
              studentId: { type: 'STRING', description: 'Mã học sinh' },
              lessonId: { type: 'STRING', description: 'Mã bài học' },
              limit: { type: 'INTEGER', description: 'Số lượng mắt xích tối đa cần lấy (mặc định: 20)' },
            },
            required: ['studentId'],
          },
        },
      },
    ];

    if (group) {
      return allTools.filter((t) => t.group === group).map((t) => t.declaration);
    }
    return allTools.map((t) => t.declaration);
  }

  async executeTool(toolName: string, args: any): Promise<ToolExecutionResponse> {
    const executedAt = new Date().toISOString();
    this.logger.log(`[AgentToolsDispatcher] Executing tool '${toolName}' with args: ${JSON.stringify(args).substring(0, 150)}...`);

    try {
      let data: any;

      switch (toolName) {
        case 'get_learner_profile':
          data = await this.learnerProfileTools.getLearnerProfile(args.studentId, args.subjectId);
          break;

        case 'get_learning_history':
          data = await this.learnerProfileTools.getLearningHistory(args);
          break;

        case 'get_recent_interactions':
          data = await this.learnerProfileTools.getRecentInteractions(args);
          break;

        case 'get_current_session':
          data = await this.learnerProfileTools.getCurrentSession(args.studentId, args.lessonId);
          break;

        case 'get_learner_level':
          data = await this.learnerProfileTools.getLearnerLevel(args);
          break;

        case 'get_teacher_alert_policy_status':
          data = await this.learnerProfileTools.getTeacherAlertPolicyStatus(args);
          break;

        case 'get_learner_state':
          data = await this.knowledgePredictionTools.getLearnerState(args);
          break;

        case 'get_skill_mastery':
          data = await this.knowledgePredictionTools.getSkillMastery(args);
          break;

        case 'get_success_prediction':
          data = await this.knowledgePredictionTools.getSuccessPrediction(args);
          break;

        case 'get_dropout_risk':
          data = await this.knowledgePredictionTools.getDropoutRisk(args);
          break;

        case 'get_risk_forecast':
          data = await this.knowledgePredictionTools.getRiskForecast(args);
          break;

        case 'get_problem_details':
          data = await this.learningContentTools.getProblemDetails(args.problemId);
          break;

        case 'get_available_learning_resources':
          data = await this.learningContentTools.getAvailableLearningResources(args);
          break;

        case 'get_remedial_candidates':
          data = await this.learningContentTools.getRemedialCandidates(args);
          break;

        case 'get_prerequisite_skills':
          data = await this.learningContentTools.getPrerequisiteSkills(args);
          break;

        case 'update_learner_state':
          data = await this.learnerStateUpdateTools.updateLearnerState(args);
          await this.agentMemoryAuditTools.writeAuditLog({
            studentId: args.studentId,
            action: 'UPDATE_LEARNER_STATE',
            entity: 'LEARNER_PROGRESS',
            details: `Cập nhật trạng thái học tập: ${JSON.stringify(args)}`,
          });
          break;

        case 'record_skill_evidence':
          data = await this.learnerStateUpdateTools.recordSkillEvidence(args);
          await this.agentMemoryAuditTools.writeAuditLog({
            studentId: args.studentId,
            action: 'RECORD_SKILL_EVIDENCE',
            entity: 'DKT_MASTERY_SCORE',
            details: `Bằng chứng kỹ năng ${args.skillTag}: isCorrect=${args.isCorrect}`,
          });
          break;

        case 'record_error_pattern':
          data = await this.learnerStateUpdateTools.recordErrorPattern(args);
          break;

        case 'save_session_summary':
          data = await this.learnerStateUpdateTools.saveSessionSummary(args);
          break;

        case 'get_intervention_history':
          data = await this.pedagogicalInterventionTools.getInterventionHistory(args);
          break;

        case 'save_agent_decision':
          data = await this.pedagogicalInterventionTools.saveAgentDecision(args);
          await this.agentMemoryAuditTools.writeAuditLog({
            studentId: args.studentId,
            action: 'SAVE_AGENT_DECISION',
            entity: 'PEDAGOGICAL_DECISION',
            details: `Quyết định can thiệp [${args.interventionTier}]: ${args.decisionAction}`,
          });
          break;

        case 'record_intervention_result':
          data = await this.pedagogicalInterventionTools.recordInterventionResult(args);
          break;

        case 'schedule_remedial_activity':
          data = await this.pedagogicalInterventionTools.scheduleRemedialActivity(args);
          await this.agentMemoryAuditTools.writeAuditLog({
            studentId: args.studentId,
            action: 'SCHEDULE_REMEDIAL_ACTIVITY',
            entity: 'ROADMAP_NODE',
            details: `Lên lịch can thiệp [${args.remediationType}] cho kỹ năng ${args.skillTag}`,
          });
          break;

        case 'mark_intervention_status':
          data = await this.pedagogicalInterventionTools.markInterventionStatus(args);
          break;

        case 'get_agent_memory':
          data = await this.agentMemoryAuditTools.getAgentMemory(args.studentId, args.category);
          break;

        case 'save_agent_memory':
          data = await this.agentMemoryAuditTools.saveAgentMemory(args);
          break;

        case 'write_audit_log':
          data = await this.agentMemoryAuditTools.writeAuditLog(args);
          break;

        case 'get_decision_trace':
          data = await this.agentMemoryAuditTools.getDecisionTrace(args);
          break;

        default:
          throw new NotFoundException(`Tool '${toolName}' không tồn tại trong hệ sinh thái CodeAdapt Database Tools.`);
      }

      return {
        toolName,
        success: true,
        data,
        executedAt,
      };
    } catch (err: any) {
      this.logger.error(`[AgentToolsDispatcher] Tool '${toolName}' failed: ${err.message}`, err.stack);
      
      let sanitizedMessage = err.message || 'Lỗi xử lý nội bộ trong hệ thống công cụ Agent.';
      if (
        sanitizedMessage.includes('Prisma') ||
        sanitizedMessage.includes('Foreign key') ||
        sanitizedMessage.includes('SELECT') ||
        sanitizedMessage.includes('INSERT') ||
        sanitizedMessage.includes('UPDATE') ||
        sanitizedMessage.includes('DELETE') ||
        sanitizedMessage.includes('Unknown argument')
      ) {
        sanitizedMessage = 'Lỗi dữ liệu: Ràng buộc thực thể không hợp lệ hoặc dữ liệu không tồn tại trong CSDL.';
      }

      return {
        toolName,
        success: false,
        error: sanitizedMessage,
        executedAt,
      };
    }
  }
}
