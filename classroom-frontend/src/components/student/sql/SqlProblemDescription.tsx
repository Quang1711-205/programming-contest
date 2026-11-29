import React from 'react';
import { Database, ChevronLeft, ChevronRight, Target, Table, Lightbulb, FileText } from 'lucide-react';

interface SqlProblemDescriptionProps {
  problem: {
    id: string;
    title: string;
    description: string;
    points: number;
    category?: string;
    sqlInitScript?: string;
  };
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const SqlProblemDescription: React.FC<SqlProblemDescriptionProps> = ({
  problem,
  isCollapsed,
  onToggleCollapse,
}) => {
  if (isCollapsed) {
    return (
      <section
        onClick={onToggleCollapse}
        className="md:col-span-1 h-full flex flex-col items-center py-5 bg-stone-50 border border-stone-200 hover:border-orange-300 rounded-xl cursor-pointer hover:bg-stone-100/50 transition-all shadow-sm select-none"
        title="Mở rộng đề bài SQL"
      >
        <Database className="w-4 h-4 text-sky-600" />
        <div className="flex flex-col items-center gap-1.5 mt-6 font-black text-[9.5px] text-stone-450 tracking-wider">
          {'MỞ RỘNG'.split('').map((c, i) => <span key={i}>{c}</span>)}
          <span className="h-1" />
          {'ĐỀ BÀI'.split('').map((c, i) => <span key={i}>{c}</span>)}
        </div>
        <ChevronRight className="w-4 h-4 text-stone-450 mt-auto animate-pulse" />
      </section>
    );
  }

  const extractTableSchemas = (script?: string) => {
    if (!script) return [];
    const tables: { tableName: string; statement: string }[] = [];
    const regex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([^\s(]+)\s*\(([^;]+)\);/gim;
    let match;
    while ((match = regex.exec(script)) !== null) {
      tables.push({
        tableName: match[1].replace(/[`"']/g, ''),
        statement: match[2].trim(),
      });
    }
    return tables;
  };

  const parseDescriptionFields = (rawDesc: string) => {
    if (!rawDesc) return null;

    const cleanDesc = rawDesc
      .replace(/^#+\s*(?:📌\s*)?/gm, 'SECTION:')
      .replace(/\*\*/g, '');

    const sections = cleanDesc.split(/SECTION:/i).filter(s => s.trim() !== '');

    let requirement = '';
    let expectedResult = '';
    let notes = '';

    sections.forEach(sec => {
      const lower = sec.toLowerCase();
      if (lower.includes('yêu cầu') || lower.includes('requirement')) {
        requirement = sec.replace(/yêu cầu[^\n]*/i, '').trim();
      } else if (lower.includes('kết quả') || lower.includes('hiển thị') || lower.includes('output')) {
        expectedResult = sec.replace(/kết quả[^\n]*/i, '').replace(/hiển thị[^\n]*/i, '').trim();
      } else if (lower.includes('lưu ý') || lower.includes('ghi chú') || lower.includes('note')) {
        notes = sec.replace(/lưu ý[^\n]*/i, '').replace(/ghi chú[^\n]*/i, '').trim();
      }
    });

    if (!requirement && !expectedResult && !notes) {
      return null;
    }

    return { requirement, expectedResult, notes };
  };

  const schemas = extractTableSchemas(problem.sqlInitScript);
  const structuredData = parseDescriptionFields(problem.description);

  return (
    <section className="md:col-span-4 h-full min-h-0 flex flex-col bg-white border border-stone-200 rounded-xl overflow-hidden shadow-md">
      <div className="h-11 border-b border-stone-200 bg-stone-50/50 flex items-center gap-2 px-4 flex-shrink-0 text-xs font-bold select-none text-stone-700">
        <Database className="w-4 h-4 text-sky-600" />
        <span>YÊU CẦU BÀI TẬP SQL</span>
        <button
          onClick={onToggleCollapse}
          className="p-1 hover:bg-stone-200/60 rounded text-stone-400 hover:text-stone-700 transition-colors border-none bg-transparent cursor-pointer ml-auto flex items-center justify-center"
          title="Thu gọn đề bài"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5 text-left">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black px-2 py-0.5 rounded bg-sky-100 text-sky-800 uppercase font-mono border border-sky-200">
              SQL QUERY
            </span>
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">
              {problem.category || 'Cơ sở dữ liệu'}
            </span>
          </div>
          <h1 className="text-xl font-black text-stone-950 mt-1">{problem.title}</h1>
          <div className="flex items-center gap-3 text-[10px] text-stone-500 font-bold uppercase tracking-wider pt-1">
            <span>Điểm: <strong className="text-orange-600">★ {problem.points.toFixed(1)}</strong></span>
            <span>Chế độ: <strong className="text-stone-700">SQLite Sandbox</strong></span>
          </div>
        </div>

        {structuredData ? (
          <div className="space-y-4 pt-2">
            {structuredData.requirement && (
              <div className="p-4 bg-sky-50/70 border border-sky-200/80 rounded-2xl space-y-1.5 shadow-2xs">
                <div className="flex items-center gap-2 text-xs font-black text-sky-900 uppercase">
                  <Target className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>Yêu Cầu Bài Toán</span>
                </div>
                <p className="text-xs text-stone-800 font-medium leading-relaxed whitespace-pre-wrap pl-6">
                  {structuredData.requirement}
                </p>
              </div>
            )}

            {structuredData.expectedResult && (
              <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-2xl space-y-1.5 shadow-2xs">
                <div className="flex items-center gap-2 text-xs font-black text-emerald-900 uppercase">
                  <Table className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Kết Quả Cần Hiển Thị</span>
                </div>
                <p className="text-xs text-stone-800 font-medium leading-relaxed whitespace-pre-wrap pl-6">
                  {structuredData.expectedResult}
                </p>
              </div>
            )}

            {structuredData.notes && (
              <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl space-y-1.5 shadow-2xs">
                <div className="flex items-center gap-2 text-xs font-black text-amber-900 uppercase">
                  <Lightbulb className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Ghi Chú & Lưu Ý</span>
                </div>
                <p className="text-xs text-stone-800 font-medium leading-relaxed whitespace-pre-wrap pl-6">
                  {structuredData.notes}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-700 uppercase">
              <FileText className="w-4 h-4 text-stone-500" />
              <span>Nội dung yêu cầu</span>
            </div>
            <div
              className="text-stone-800 text-xs leading-relaxed whitespace-pre-wrap font-medium pl-6"
              dangerouslySetInnerHTML={{ __html: problem.description.replace(/\*\*/g, '') }}
            />
          </div>
        )}

        {schemas.length > 0 && (
          <div className="space-y-3 border-t border-stone-100 pt-5">
            <h3 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-sky-600" />
              <span>Cấu trúc CSDL tham khảo (Database Schema)</span>
            </h3>

            {schemas.map((st, idx) => (
              <div key={idx} className="space-y-1">
                <span className="text-[11px] font-mono font-bold text-sky-700 uppercase">
                  Bảng: {st.tableName}
                </span>
                <pre className="p-3.5 bg-stone-100 border border-stone-200/80 text-stone-800 rounded-xl font-mono text-[11px] font-semibold leading-relaxed overflow-x-auto shadow-2xs select-all">
                  {`CREATE TABLE ${st.tableName} (\n  ${st.statement}\n);`}
                </pre>
              </div>
            ))}
          </div>
        )}

        {schemas.length === 0 && problem.sqlInitScript && (
          <div className="space-y-2 border-t border-stone-100 pt-5">
            <h3 className="font-extrabold text-xs text-stone-900 uppercase tracking-wider">
              Script Khởi Tạo CSDL (Schema & Seed)
            </h3>
            <pre className="p-3.5 bg-stone-100 border border-stone-200/80 text-stone-800 rounded-xl font-mono text-[11px] font-semibold leading-relaxed overflow-x-auto shadow-2xs select-all max-h-60">
              {problem.sqlInitScript}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
};
