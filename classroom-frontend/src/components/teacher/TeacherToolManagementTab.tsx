import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Sparkles,
  Layers,
  Lightbulb,
  CheckCircle2,
  Zap,
  BookOpen,
  History,
  TrendingUp,
  Bot,
  MessageSquare,
  Check,
  X,
  Shield,
  AlertTriangle,
  RefreshCw,
  Save,
  Info,
  Award,
  HelpCircle,
  Eye,
  EyeOff,
  Radio,
  FileCode,
  Users,
} from 'lucide-react';
import api from '../../services/api';
import { StudentToolPermissionModal } from './StudentToolPermissionModal';

export interface SubjectToolConfig {
  id?: string;
  subjectId: string;
  scaffoldingAgent: boolean;
  pedagogicalFeedback: boolean;
  remedialProblems: boolean;
  diagnosticDossier: boolean;
  aiChatbot: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

interface TeacherToolManagementTabProps {
  subject: {
    id: string;
    name: string;
    code: string;
  };
}

export const TeacherToolManagementTab: React.FC<TeacherToolManagementTabProps> = ({ subject }) => {
  const [configs, setConfigs] = useState<SubjectToolConfig>({
    subjectId: subject.id,
    scaffoldingAgent: true,
    pedagogicalFeedback: true,
    remedialProblems: true,
    diagnosticDossier: true,
    aiChatbot: true,
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedToolForPermission, setSelectedToolForPermission] = useState<any | null>(null);

  const fetchConfigs = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get(`/subjects/${subject.id}/tool-configs`);
      if (res.data) {
        setConfigs({
          subjectId: subject.id,
          scaffoldingAgent: res.data.scaffoldingAgent ?? true,
          pedagogicalFeedback: res.data.pedagogicalFeedback ?? true,
          remedialProblems: res.data.remedialProblems ?? true,
          diagnosticDossier: res.data.diagnosticDossier ?? true,
          aiChatbot: res.data.aiChatbot ?? true,
          updatedBy: res.data.updatedBy,
          updatedAt: res.data.updatedAt,
        });
      }
    } catch (err: any) {
      console.error('Failed to load tool configs:', err);
      setErrorMsg('Không thể tải cấu hình công cụ lúc này. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subject.id) {
      fetchConfigs();
    }
  }, [subject.id]);

  const handleSaveConfigs = async (updatedConfigs: SubjectToolConfig) => {
    setSaving(true);
    setErrorMsg(null);
    setSaveSuccess(false);
    try {
      const res = await api.put(`/subjects/${subject.id}/tool-configs`, updatedConfigs);
      if (res.data) {
        setConfigs(res.data);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    } catch (err: any) {
      console.error('Failed to save tool configs:', err);
      setErrorMsg(err.response?.data?.message || 'Lỗi khi lưu cấu hình công cụ.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = (key: keyof Omit<SubjectToolConfig, 'id' | 'subjectId' | 'updatedBy' | 'updatedAt'>) => {
    const updated = {
      ...configs,
      [key]: !configs[key],
    };
    setConfigs(updated);
    handleSaveConfigs(updated);
  };

  const handleToggleAll = (enable: boolean) => {
    const updated: SubjectToolConfig = {
      ...configs,
      scaffoldingAgent: enable,
      pedagogicalFeedback: enable,
      remedialProblems: enable,
      diagnosticDossier: enable,
      aiChatbot: enable,
    };
    setConfigs(updated);
    handleSaveConfigs(updated);
  };

  const toolsList = [
    {
      key: 'scaffoldingAgent' as const,
      badge: 'AGENT CAN THIỆP SƯ PHẠM',
      badgeColor: 'bg-orange-100 text-orange-800 border-orange-200',
      icon: Sparkles,
      iconColor: 'text-orange-500 bg-orange-50 border-orange-200',
      title: 'Agent Can Thiệp 4 Mức (Adaptive Scaffolding)',
      shortDesc: 'Form và Nút "Agent Can thiệp 4 Mức", Drawer mở Giàn giáo sư phạm 4 cấp độ.',
      fullDesc: 'Hệ thống can thiệp sư phạm CodeAdapt với 4 cấp độ: M1 Gợi ý tư duy, M2 Khung code mẫu, M3 Bài tập tương đương, M4 Bài tập bổ trợ cơ bản.',
      studentImpactOn: 'Học sinh thấy nút "Agent Can thiệp 4 Mức" trên Header thanh công cụ làm bài và có thể mở Drawer nhận can thiệp khi gặp bế tắc.',
      studentImpactOff: 'Toàn bộ form, nút "Agent Can thiệp 4 Mức" và Drawer giàn giáo sẽ hoàn toàn biến mất khỏi giao diện làm bài của học sinh.',
    },
    {
      key: 'pedagogicalFeedback' as const,
      badge: 'PHẢN HỒI CHẤM BÀI',
      badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      icon: Lightbulb,
      iconColor: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      title: 'Gợi Ý & Nhận Xét Sư Phạm Sau Lần Nộp',
      shortDesc: 'Bóc tách điểm sáng, nguyên nhân sai sót và chỉ dẫn khắc phục mã nguồn sau khi chấm bài.',
      fullDesc: 'Sau mỗi lần nộp bài chưa đạt (WA, CE, TLE), AI Agent tự động bóc tách lỗi, nhận diện ngộ nhận cốt lõi và đưa ra lời khuyên sư phạm mang tính khích lệ.',
      studentImpactOn: 'Học sinh nhận được nhận xét sư phạm chi tiết, chỉ dẫn từng bước sửa code và khuyến nghị học tập sau khi nộp bài.',
      studentImpactOff: 'Học sinh chỉ nhìn thấy kết quả điểm số và test case thuần túy (AC, WA, CE), ẩn hoàn toàn mọi phân tích và gợi ý sửa lỗi của AI.',
    },
    {
      key: 'remedialProblems' as const,
      badge: 'BÀI TẬP BỔ SUNG AI',
      badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
      icon: Zap,
      iconColor: 'text-purple-600 bg-purple-50 border-purple-200',
      title: 'Bài Tập Bổ Trợ Cá Nhân Hóa (Remedial Problem Bank)',
      shortDesc: 'Đề xuất và tự động chèn bài tập bổ trợ theo đúng thẻ kỹ năng (skill tag) khi học sinh chưa đạt.',
      fullDesc: 'Khi học sinh làm bài chưa đạt, hệ thống chọn lọc bài tập phù hợp từ Kho Bài Tập Bổ Sung riêng (remedial_problem_bank) theo đúng skill tag và không trùng lặp.',
      studentImpactOn: 'Hiển thị danh sách bài tập bổ trợ cá nhân hóa và nút "Làm bài bổ trợ ngay" trong không gian học tập của học sinh.',
      studentImpactOff: 'Ẩn hoàn toàn danh sách bài tập bổ trợ và nút yêu cầu bài tập bổ sung, học sinh chỉ làm các bài tập chính khóa.',
    },
    {
      key: 'diagnosticDossier' as const,
      badge: 'HỒ SƠ BẰNG CHỨNG',
      badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
      icon: History,
      iconColor: 'text-blue-600 bg-blue-50 border-blue-200',
      title: 'Hồ Sơ Bằng Chứng & Báo Cáo Chẩn Đoán Toàn Bộ Lần Nộp',
      shortDesc: 'Không gian trang riêng phân tích chuỗi các lần nộp thực tế và Báo cáo chẩn đoán LLM.',
      fullDesc: 'Trang Dossier (/submissions-dossier) cho phép học sinh đối soát lịch sử từng lần nộp, trích xuất mã nguồn và nhận Báo cáo chẩn đoán toàn diện nén bởi Gemini LLM.',
      studentImpactOn: 'Hiển thị nút "Hồ sơ bằng chứng toàn bộ lần nộp thực tế", mở trang chẩn đoán dossier để học sinh mổ xẻ tiến trình.',
      studentImpactOff: 'Ẩn nút truy cập hồ sơ bằng chứng và chặn học sinh truy cập trang chẩn đoán dossier đối với bài tập trong môn học này.',
    },
    {
      key: 'aiChatbot' as const,
      badge: 'TRỢ LÝ CHATBOT',
      badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-200',
      icon: Bot,
      iconColor: 'text-indigo-600 bg-indigo-50 border-indigo-200',
      title: 'Trợ Lý AI Chatbot Đồng Hành (Floating Chatbot)',
      shortDesc: 'Hộp thoại Chatbot AI nổi ở góc phải màn hình hỗ trợ học sinh giải đáp thắc mắc bài tập.',
      fullDesc: 'Chatbot tích hợp ngữ cảnh đề bài, giúp học sinh hỏi đáp thuật toán, gợi ý tư duy giải thuật mà không tiết lộ mã nguồn giải hộ.',
      studentImpactOn: 'Biểu tượng nổi và khung Chatbot xuất hiện ở góc dưới bên phải màn hình để học sinh trò chuyện khi cần.',
      studentImpactOff: 'Ẩn hoàn toàn biểu tượng nút nổi và khung Chatbot AI ở góc màn hình làm bài của học sinh.',
    },
  ];

  const totalEnabled = Object.values(configs).filter((v) => v === true).length;
  const allEnabled = totalEnabled === toolsList.length;
  const allDisabled = totalEnabled === 0;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      <div className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-7 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Sliders className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-lg sm:text-xl text-stone-900 tracking-tight">
                  Quản Lý Công Cụ & Quyền Can Thiệp Sư Phạm
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 font-mono text-xs font-black border border-indigo-200">
                  {subject.code}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-stone-500 max-w-3xl leading-relaxed">
                Thiết lập cắm cờ (Feature Flags) để <strong>Bật</strong> hoặc <strong>Tắt</strong> các công cụ hỗ trợ, giàn giáo can thiệp và phản hồi AI dành cho người học trong môn <strong>{subject.name}</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <button
              onClick={fetchConfigs}
              disabled={loading || saving}
              className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border border-stone-200 active:scale-95 disabled:opacity-50"
              title="Tải lại cấu hình từ máy chủ"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>

            <button
              onClick={() => handleToggleAll(true)}
              disabled={loading || saving || allEnabled}
              className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border border-emerald-200 active:scale-95 disabled:opacity-50"
              title="Bật tất cả 5 công cụ hỗ trợ"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Bật tất cả</span>
            </button>

            <button
              onClick={() => handleToggleAll(false)}
              disabled={loading || saving || allDisabled}
              className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border border-rose-200 active:scale-95 disabled:opacity-50"
              title="Tắt toàn bộ công cụ hỗ trợ (Dành cho kỳ thi độc lập)"
            >
              <X className="w-3.5 h-3.5 text-rose-600" />
              <span>Tắt tất cả</span>
            </button>
          </div>
        </div>

        {saveSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-bold flex items-center gap-2 animate-fadeIn">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>Đã lưu và áp dụng cấu hình cắm cờ công cụ thành công vào hệ thống!</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-bold flex items-center gap-2 animate-fadeIn">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="pt-2 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-stone-500 font-medium">Trạng thái hiện tại:</span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{totalEnabled} / {toolsList.length} Công cụ ĐANG BẬT</span>
            </span>
            {totalEnabled < toolsList.length && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                ⚠️ {toolsList.length - totalEnabled} Công cụ ĐANG TẮT
              </span>
            )}
          </div>

          <span className="text-[11px] text-stone-400 font-mono">
            {configs.updatedAt ? `Cập nhật lần cuối: ${new Date(configs.updatedAt).toLocaleString('vi-VN')}` : 'Cấu hình mặc định hệ thống'}
          </span>
        </div>
      </div>

      <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-50/80 via-orange-50/60 to-amber-50/80 border border-amber-200 rounded-2xl flex items-start gap-3.5 shadow-2xs">
        <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 border border-amber-300">
          <Info className="w-5 h-5" />
        </div>
        <div className="space-y-1 text-xs">
          <h5 className="font-extrabold text-amber-950 text-sm flex items-center gap-2">
            <span>Cơ Chế Cắm Cờ Kiểm Soát Công Cụ (Feature Flags)</span>
            <span className="px-2 py-0.2 bg-amber-200 text-amber-900 rounded text-[10px] font-mono font-bold">
              REAL-TIME SYNC
            </span>
          </h5>
          <p className="text-amber-900 leading-relaxed font-medium">
            Mỗi khi bạn chuyển trạng thái sang <strong>Đóng/Tắt</strong>, máy chủ sẽ ghi nhận và <strong>loại bỏ ngay lập tức</strong> nút bấm, form can thiệp, phản hồi AI và gợi ý tương ứng khỏi toàn bộ giao diện của người học. Tính năng này giúp giảng viên tổ chức các buổi thi, kiểm tra độc lập hoặc rèn luyện tự thân cho sinh viên mà không bị phụ thuộc vào AI.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {toolsList.map((tool) => {
          const isEnabled = configs[tool.key];
          const ToolIcon = tool.icon;

          return (
            <div
              key={tool.key}
              onClick={() => setSelectedToolForPermission(tool)}
              className={`p-5 sm:p-6 rounded-2xl border transition-all shadow-2xs cursor-pointer hover:shadow-md ${
                isEnabled
                  ? 'bg-white border-stone-200 hover:border-orange-300'
                  : 'bg-stone-50/60 border-stone-200/80 opacity-90'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-4 flex-1 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border shadow-2xs ${
                      isEnabled ? tool.iconColor : 'bg-stone-100 text-stone-400 border-stone-200'
                    }`}
                  >
                    <ToolIcon className="w-6 h-6" />
                  </div>

                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-black border uppercase tracking-wider ${tool.badgeColor}`}>
                        {tool.badge}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border flex items-center gap-1 ${
                          isEnabled
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : 'bg-stone-100 text-stone-600 border-stone-300'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-stone-400'
                          }`}
                        />
                        <span>{isEnabled ? 'ĐANG BẬT (HOẠT ĐỘNG)' : 'ĐÃ ĐÓNG (ẨN KHỎI NGƯỜI HỌC)'}</span>
                      </span>
                    </div>

                    <h4 className="font-extrabold text-base text-stone-900 leading-snug">
                      {tool.title}
                    </h4>

                    <p className="text-xs sm:text-sm text-stone-600 leading-relaxed font-medium">
                      {tool.fullDesc}
                    </p>

                    <div className="pt-2">
                      <div
                        className={`p-3 rounded-xl border text-xs leading-relaxed space-y-1 ${
                          isEnabled
                            ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950 font-medium'
                            : 'bg-rose-50/60 border-rose-200 text-rose-950 font-medium'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10.5px]">
                          {isEnabled ? (
                            <>
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-800">Hiệu lực đối với người học khi BẬT:</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5 text-rose-600" />
                              <span className="text-rose-800">Hiệu lực đối với người học khi ĐÓNG/TẮT:</span>
                            </>
                          )}
                        </div>
                        <p>{isEnabled ? tool.studentImpactOn : tool.studentImpactOff}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                  <span className="text-xs font-bold text-stone-500 sm:hidden">Trạng thái môn:</span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggle(tool.key);
                    }}
                    disabled={saving}
                    className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2 ${
                      isEnabled ? 'bg-emerald-500' : 'bg-stone-300'
                    }`}
                    role="switch"
                    aria-checked={isEnabled}
                    title={isEnabled ? 'Nhấn để Tắt công cụ này cho cả môn' : 'Nhấn để Bật công cụ này cho cả môn'}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        isEnabled ? 'translate-x-7' : 'translate-x-0'
                      }`}
                    />
                  </button>

                  <span
                    className={`text-[11px] font-mono font-bold ${
                      isEnabled ? 'text-emerald-700' : 'text-stone-400'
                    }`}
                  >
                    {isEnabled ? 'ACTIVE' : 'DISABLED'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 mt-4 border-t border-stone-150">
                <div className="flex items-center gap-2 text-xs text-stone-600 font-medium">
                  <Users className="w-3.5 h-3.5 text-stone-400" />
                  <span>Phân quyền riêng theo từng người học trong lớp</span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedToolForPermission(tool);
                  }}
                  className="px-3.5 py-1.5 bg-stone-100 hover:bg-orange-50 hover:text-orange-700 hover:border-orange-300 text-stone-750 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border border-stone-200 shadow-2xs active:scale-95"
                >
                  <Sliders className="w-3.5 h-3.5 text-orange-600" />
                  <span>Phân quyền người học ➔</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <StudentToolPermissionModal
        isOpen={selectedToolForPermission !== null}
        onClose={() => setSelectedToolForPermission(null)}
        subject={subject}
        tool={selectedToolForPermission}
        globalConfigEnabled={selectedToolForPermission ? configs[selectedToolForPermission.key as keyof SubjectToolConfig] as boolean : true}
        onOverrideUpdated={fetchConfigs}
      />
    </div>
  );
};
