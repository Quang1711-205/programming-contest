import React from 'react';
import { Database, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface SqlResultTableProps {
  columns: string[];
  rows: any[][];
  error?: string;
  runtimeMs?: number;
  loading?: boolean;
}

export const SqlResultTable: React.FC<SqlResultTableProps> = ({
  columns,
  rows,
  error,
  runtimeMs,
  loading = false,
}) => {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-stone-500 space-y-2 select-none">
        <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-bold text-stone-600 uppercase">Đang thực thi câu truy vấn SQL trên SQLite WASM...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50/80 border border-red-200 rounded-xl space-y-2 text-left select-text">
        <div className="flex items-center gap-2 text-red-700 font-bold text-xs uppercase">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>Lỗi Thực Thi Truy Vấn SQL (Execution / Syntax Error)</span>
        </div>
        <pre className="p-3 bg-red-100/60 border border-red-200 rounded-lg text-red-800 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
          {error}
        </pre>
      </div>
    );
  }

  if (columns.length === 0 && rows.length === 0) {
    return (
      <div className="py-8 text-center text-stone-400 text-xs italic select-none">
        Nhấn nút "Chạy thử" để xem bảng kết quả truy vấn SQL.
      </div>
    );
  }

  return (
    <div className="space-y-2 text-left">
      <div className="flex items-center justify-between text-[11px] font-bold text-stone-600 pb-1 select-none">
        <span className="flex items-center gap-1.5 text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Truy vấn thành công — {rows.length} hàng, {columns.length} cột
        </span>
        {runtimeMs !== undefined && (
          <span className="text-stone-400 font-mono">Thời gian thực thi: {runtimeMs}ms</span>
        )}
      </div>

      <div className="overflow-x-auto border border-stone-200 rounded-xl shadow-inner max-h-56">
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead>
            <tr className="bg-stone-100 border-b border-stone-200 text-stone-700 font-extrabold sticky top-0">
              <th className="px-3 py-2 border-r border-stone-200 text-[10px] uppercase text-stone-400 font-mono w-10 text-center select-none">
                #
              </th>
              {columns.map((col, i) => (
                <th key={i} className="px-3 py-2 border-r border-stone-200 last:border-r-0 whitespace-nowrap bg-stone-100">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200/60 bg-white">
            {rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-sky-50/50 transition-colors">
                <td className="px-3 py-1.5 border-r border-stone-200/60 text-[10px] text-stone-400 text-center font-mono select-none bg-stone-50/40">
                  {rIdx + 1}
                </td>
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3 py-1.5 border-r border-stone-200/60 last:border-r-0 whitespace-nowrap font-medium text-stone-850">
                    {cell === null || cell === undefined ? (
                      <span className="text-stone-400 italic font-mono text-[10px]">NULL</span>
                    ) : (
                      String(cell)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
