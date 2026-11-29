import React from 'react';
import {
  BrainCircuit,
  Activity,
  ArrowRight,
  Layers,
  Repeat,
  Sparkles,
  Info,
} from 'lucide-react';
import type { LivingMemoryDto } from '../types/agentWorkspace.types';

interface LearningStyleCardProps {
  data: LivingMemoryDto['learningStyle'];
}

interface ParsedVerdictChip {
  code: string;
  label: string;
  style: string;
}

const mapVerdictToChip = (raw: string): ParsedVerdictChip => {
  const normalized = raw.trim().toUpperCase();
  if (normalized.includes('ACCEPTED') || normalized === 'AC') {
    return {
      code: 'AC',
      label: 'Đúng hoàn toàn',
      style: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    };
  }
  if (normalized.includes('TIME_LIMIT') || normalized === 'TLE') {
    return {
      code: 'TLE',
      label: 'Quá thời gian',
      style: 'bg-amber-100 text-amber-900 border-amber-300',
    };
  }
  if (normalized.includes('COMPILATION') || normalized === 'CE') {
    return {
      code: 'CE',
      label: 'Lỗi biên dịch',
      style: 'bg-rose-100 text-rose-900 border-rose-300',
    };
  }
  if (normalized.includes('RUNTIME') || normalized === 'RE') {
    return {
      code: 'RE',
      label: 'Lỗi thực thi',
      style: 'bg-purple-100 text-purple-900 border-purple-300',
    };
  }
  if (normalized.includes('WRONG') || normalized === 'WA') {
    return {
      code: 'WA',
      label: 'Sai kết quả',
      style: 'bg-orange-100 text-orange-900 border-orange-300',
    };
  }
  return {
    code: normalized.slice(0, 4) || 'SUB',
    label: raw.trim(),
    style: 'bg-stone-100 text-stone-700 border-stone-300',
  };
};

const humanizeIssueSignature = (rawIssue: string): string => {
  const s = rawIssue.toLowerCase();
  if (s.includes('missing_main') || s.includes('undefined_reference_to_main')) {
    return 'Thiếu hàm main()';
  }
  if (s.includes('empty_code') || s.includes('blank')) {
    return 'Mã nguồn để trống';
  }
  if (s.includes('time_limit_exceeded')) {
    const testMatch = s.match(/tests?_?([\d_]+)/);
    return testMatch
      ? `Quá thời gian (Test #${testMatch[1].replace(/_/g, ', #')})`
      : 'Quá giới hạn thời gian';
  }
  if (s.includes('wrong_answer')) {
    const testMatch = s.match(/tests?_?([\d_]+)/);
    return testMatch
      ? `Sai kết quả (Test #${testMatch[1].replace(/_/g, ', #')})`
      : 'Sai lệch trường hợp biên';
  }
  if (s.includes('syntax') || s.includes('compile')) {
    return 'Lỗi cú pháp chương trình';
  }
  return rawIssue.replace(/[._]/g, ' ');
};

export const LearningStyleCard: React.FC<LearningStyleCardProps> = ({ data }) => {
  const badgeStyle =
    data.attentionBadge === 'CẦN CHÚ Ý'
      ? 'bg-amber-100 text-amber-900 border-amber-300'
      : data.attentionBadge === 'TÍCH CỰC'
        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
        : 'bg-sky-100 text-sky-900 border-sky-300';

  const evidenceList = data.historicalEvidence || [];

  let totalSampleCount = 0;
  let consecutiveCount: number | null = null;
  let verdictSequence: ParsedVerdictChip[] = [];
  let issuePatternLabel = 'Chưa lặp mẫu lỗi';
  let issueRepeatCount: number | null = null;

  for (const item of evidenceList) {
    const histMatch = item.match(/(\d+)\s*bài nộp lịch sử\s*\+\s*(\d+)\s*sự kiện/i);
    if (histMatch) {
      totalSampleCount = Number(histMatch[1]) + Number(histMatch[2]);
    }

    const consecMatch = item.match(/(\d+)\s*lần nộp chưa đạt liên tiếp/i);
    if (consecMatch) {
      consecutiveCount = Number(consecMatch[1]);
    } else if (item.toLowerCase().includes('vượt qua bài toán')) {
      consecutiveCount = 0;
    }

    const seqMatch = item.match(/chuỗi kết quả[^:]*:\s*([^)]+)/i);
    if (seqMatch && seqMatch[1]) {
      const parts = seqMatch[1]
        .split(/→|->/)
        .map((s) => s.trim())
        .filter(Boolean);
      verdictSequence = parts.reverse().map(mapVerdictToChip);
    }

    const issueMatch = item.match(/Lỗi\s+"([^"]+)"\s+đã xuất hiện\s+(\d+)\s+lần/i);
    if (issueMatch) {
      issuePatternLabel = humanizeIssueSignature(issueMatch[1]);
      issueRepeatCount = Number(issueMatch[2]);
    }
  }

  const confidencePercent = Math.min(100, Math.max(20, Number(data.confidencePercent ?? 75)));
  const confidenceLevelText =
    confidencePercent >= 80
      ? 'Độ chắc chắn cao'
      : confidencePercent >= 60
        ? 'Độ chắc chắn khá'
        : 'Đang thu thập thêm';

  const cleanTrend = (data.trendDescription || '')
    .replace(/^Xu hướng\s*(tích cực|cần lưu ý|ổn định)?\s*:\s*/i, '')
    .trim();

  return (
    <div className="bg-white rounded-2xl border border-stone-200/90 p-4 shadow-2xs flex flex-col justify-between space-y-3.5">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              <BrainCircuit className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 block">
                Trụ cột 2 · Suy luận xác suất của AI
              </span>
              <h4 className="text-xs sm:text-sm font-black text-stone-900 m-0 truncate" title={data.currentStyle}>
                {data.currentStyle}
              </h4>
            </div>
          </div>
          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border shrink-0 ${badgeStyle}`}>
            {data.attentionBadge}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-stone-50/90 border border-stone-200/80 space-y-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-[11px] font-black uppercase tracking-wide text-stone-700">
              {confidenceLevelText}
            </span>
            <span className="font-mono text-xs font-black text-purple-700">
              {confidencePercent}%{totalSampleCount > 0 ? ` (${totalSampleCount} lần nộp)` : ''}
            </span>
          </div>
          <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 rounded-full transition-all duration-500"
              style={{ width: `${confidencePercent}%` }}
            />
          </div>
          <div className="flex items-center gap-1 text-[10px] text-stone-500 font-medium">
            <Info className="w-3 h-3 text-purple-500 shrink-0" />
            <span className="truncate">
              Nhận định tạm thời từ chuỗi thao tác, sẽ đổi khi bạn thay đổi cách giải.
            </span>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-stone-50/90 border border-stone-200/80 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-black uppercase tracking-wider text-stone-600 flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-purple-600" />
              Chuỗi 5 lần nộp gần nhất (Cũ → Mới):
            </span>
            {consecutiveCount !== null && consecutiveCount > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 font-mono text-[10px] font-black">
                Lần thử #{consecutiveCount}
              </span>
            )}
          </div>

          {verdictSequence.length > 0 ? (
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {verdictSequence.map((chip, idx) => {
                const isLast = idx === verdictSequence.length - 1;
                return (
                  <React.Fragment key={idx}>
                    <div
                      title={chip.label}
                      className={`px-2 py-1 rounded-lg border font-mono text-[11px] font-black flex items-center gap-1 ${chip.style} ${
                        isLast ? 'ring-2 ring-purple-400/50 shadow-2xs' : 'opacity-85'
                      }`}
                    >
                      <span>{chip.code}</span>
                      {isLast && (
                        <span className="text-[9px] font-sans font-bold uppercase opacity-80">
                          (Mới)
                        </span>
                      )}
                    </div>
                    {idx < verdictSequence.length - 1 && (
                      <ArrowRight className="w-3 h-3 text-stone-400 shrink-0" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-stone-500 font-medium">
              Đang ghi nhận chuỗi kết quả trên kỹ năng này.
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/70">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1">
              <Layers className="w-3 h-3 text-stone-500" />
              Điểm nghẽn hiện tại
            </span>
            <div className="mt-1 text-xs font-extrabold text-stone-900 truncate" title={issuePatternLabel}>
              {issuePatternLabel}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/70">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1">
              <Repeat className="w-3 h-3 text-stone-500" />
              Tần suất gặp lỗi này
            </span>
            <div className="mt-1 text-xs font-mono font-black text-purple-900">
              {issueRepeatCount !== null
                ? issueRepeatCount === 1
                  ? 'Lần đầu gặp (1 lần)'
                  : `Lặp lại ${issueRepeatCount} lần`
                : 'Đang theo dõi'}
            </div>
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-stone-100 flex items-start gap-2 text-xs">
        <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
        <div className="text-stone-700 font-semibold leading-snug line-clamp-2">
          <span className="font-black text-purple-950">Phản chiếu: </span>
          {cleanTrend || 'Hệ thống đang liên tục cập nhật xu hướng từ chuỗi kết quả và thời gian thao tác thực tế.'}
        </div>
      </div>
    </div>
  );
};
