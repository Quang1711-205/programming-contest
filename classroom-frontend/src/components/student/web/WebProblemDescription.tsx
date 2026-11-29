import React, { useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Award,
  Sparkles,
  FileText,
  Maximize2,
  Minimize2,
  Target,
  CheckCircle2,
  Code2,
} from 'lucide-react';

interface WebProblemDescriptionProps {
  problem: any;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const WebProblemDescription: React.FC<WebProblemDescriptionProps> = ({
  problem,
  isCollapsed,
  onToggleCollapse,
}) => {
  const [isWide, setIsWide] = useState(false);

  if (isCollapsed) {
    return (
      <aside className="h-full bg-white border border-stone-200 rounded-2xl flex flex-col items-center py-4 px-2 select-none shadow-xs transition-all duration-300 w-12 shrink-0 justify-between">
        <button
          onClick={onToggleCollapse}
          className="p-2 hover:bg-orange-50 rounded-xl text-stone-600 hover:text-orange-600 transition-colors border-none bg-transparent cursor-pointer"
          title="Mở rộng Đề bài chi tiết"
        >
          <ChevronRight className="w-5 h-5 text-orange-600" />
        </button>

        <div className="flex flex-col items-center gap-6 text-stone-400">
          <BookOpen className="w-5 h-5 text-stone-400" />
          <span className="text-[10px] font-black uppercase tracking-widest text-stone-500 [writing-mode:vertical-lr] rotate-180">
            ĐỀ BÀI CHI TIẾT
          </span>
        </div>

        <button
          onClick={onToggleCollapse}
          className="w-8 h-8 rounded-xl bg-stone-100 hover:bg-orange-100 text-stone-700 hover:text-orange-700 font-bold text-xs flex items-center justify-center border-none cursor-pointer"
          title="Mở rộng đề bài"
        >
          ★
        </button>
      </aside>
    );
  }

  const rawDescription = problem.description || '';

  const renderFormattedDescription = (text: string) => {
    if (!text) return null;

    const lines = text.split('\n');

    return (
      <div className="space-y-3">
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed) return <div key={idx} className="h-1" />;

          if (/^(#+|📌|\*?\s*Yêu cầu|\*?\s*Nội dung|\*?\s*Tiêu chí)/i.test(trimmed)) {
            const headingText = trimmed.replace(/^#+\s*(?:📌\s*)?|\*/g, '').trim();
            return (
              <div key={idx} className="flex items-center gap-2 pt-2 pb-1 border-b border-stone-200/80">
                <Target className="w-4 h-4 text-orange-600 shrink-0" />
                <h3 className="font-extrabold text-xs text-stone-900 uppercase tracking-wide">
                  {headingText}
                </h3>
              </div>
            );
          }

          if (/^<[a-z1-6]+>/i.test(trimmed) || /<\/[a-z1-6]+>/i.test(trimmed)) {
            return (
              <div key={idx} className="inline-block mr-2 my-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 font-mono text-xs font-bold shadow-2xs">
                  <Code2 className="w-3 h-3 text-orange-500" />
                  {trimmed}
                </span>
              </div>
            );
          }

          if (/^[-*•]\s+/.test(trimmed)) {
            const bulletContent = trimmed.replace(/^[-*•]\s+/, '');
            return (
              <div key={idx} className="flex items-start gap-2.5 pl-2 text-stone-800">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-1.5 shrink-0" />
                <span className="text-xs leading-relaxed font-medium">{bulletContent}</span>
              </div>
            );
          }

          return (
            <p key={idx} className="text-xs text-stone-800 leading-relaxed font-medium">
              {trimmed.replace(/\*\*/g, '')}
            </p>
          );
        })}
      </div>
    );
  };

  const widthClasses = isWide
    ? 'w-[520px] xl:w-[620px] 2xl:w-[700px] shrink-0'
    : 'w-[350px] xl:w-[400px] 2xl:w-[440px] shrink-0';

  return (
    <aside
      className={`h-full bg-white border border-stone-200 rounded-2xl flex flex-col overflow-hidden shadow-xs transition-all duration-300 ${widthClasses}`}
    >
      <div className="px-4 py-3 border-b border-stone-200 bg-stone-50/90 flex items-center justify-between select-none shrink-0">
        <div className="flex items-center gap-2 text-xs font-bold text-stone-800">
          <BookOpen className="w-4 h-4 text-orange-600" />
          <span>ĐỀ BÀI CHI TIẾT</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsWide(!isWide)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all border cursor-pointer ${
              isWide
                ? 'bg-orange-100 text-orange-800 border-orange-300'
                : 'bg-white text-stone-600 border-stone-200 hover:border-orange-400 hover:text-orange-600'
            }`}
            title={isWide ? 'Thu hẹp độ rộng bảng đề bài' : 'Mở rộng kích thước bảng đề bài (Dễ đọc hơn)'}
          >
            {isWide ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Thu nhỏ</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Phóng to bảng</span>
              </>
            )}
          </button>

          <button
            onClick={onToggleCollapse}
            className="p-1.5 hover:bg-stone-200/70 rounded-lg text-stone-500 hover:text-stone-800 transition-colors border-none bg-transparent cursor-pointer"
            title="Thu gọn bảng đề bài"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5 text-left">
        <div className="space-y-2 border-b border-stone-150 pb-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-orange-50 text-orange-700 border border-orange-200 font-mono">
              {problem.category || problem.problemType || 'WEB FRONTEND'}
            </span>
            {problem.topic && (
              <span className="text-xs font-bold text-stone-500">
                • {problem.topic}
              </span>
            )}
          </div>

          <h1 className="text-lg font-black text-stone-900 leading-tight">
            {problem.title}
          </h1>
        </div>

        <div className="p-4 bg-stone-50/80 border border-stone-200/90 rounded-2xl space-y-3 shadow-2xs">
          <div className="flex items-center justify-between border-b border-stone-200/60 pb-2">
            <div className="flex items-center gap-2 text-xs font-black text-stone-800 uppercase tracking-wide">
              <FileText className="w-4 h-4 text-orange-600" />
              <span>Nội dung & Yêu cầu bài tập</span>
            </div>
            <span className="text-[10px] text-stone-400 font-mono">Học phần Web Frontend</span>
          </div>

          <div className="pl-0.5">
            {renderFormattedDescription(rawDescription)}
          </div>
        </div>
      </div>
    </aside>
  );
};
