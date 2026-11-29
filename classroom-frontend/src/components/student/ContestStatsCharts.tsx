import React, { useState } from 'react';
import { BarChart2, PieChart as PieIcon } from 'lucide-react';

interface ChartsData {
  verdictDistributionByProblem: Array<{
    problem: string;
    ac: number;
    wa: number;
    tle: number;
    re: number;
    ce: number;
    other: number;
    acCount: number;
    waCount: number;
    tleCount: number;
    reCount: number;
    ceCount: number;
    otherCount: number;
    total: number;
  }>;
  languageDistribution: Record<string, number>;
  languageAcRate: Record<string, number>;
  verdictDistribution: {
    ac: number;
    wa: number;
    tle: number;
    re: number;
    ce: number;
    mle: number;
    total: number;
  };
}

interface ContestStatsChartsProps {
  data: ChartsData;
}

const COLORS = {
  ac: '#00b027',
  wa: '#e53b1b',
  ce: '#324458',
  tle: '#acbdc5',
  err: '#ff9c00',
};

const LANG_COLORS: Record<string, string> = {
  c: '#2563eb',
  cpp: '#ea580c',
  cpp11: '#dc2626',
  cpp14: '#06b6d4',
  cpp17: '#d97706',
  cpp20: '#16a34a',
  python: '#eab308',
  python3: '#eab308',
  pypy3: '#84cc16',
  java: '#4f46e5',
  java19: '#4f46e5',
  pascal: '#ec4899',
  c11: '#10b981',
  c03: '#a855f7',
  c8: '#6366f1',
};

const getLanguageColor = (lang: string) => {
  const normalized = lang.toLowerCase().replace(/\s+/g, '');
  return LANG_COLORS[normalized] || '#64748b';
};

export const ContestStatsCharts: React.FC<ContestStatsChartsProps> = ({ data }) => {
  const [hoveredItem, setHoveredItem] = useState<{
    chart: string;
    label: string;
    details: any;
    x: number;
    y: number;
  } | null>(null);

  if (!data) return null;

  const {
    verdictDistributionByProblem = [],
    languageDistribution = {},
    languageAcRate = {},
    verdictDistribution = { ac: 0, wa: 0, tle: 0, re: 0, ce: 0, mle: 0, total: 0 },
  } = data;

  const problemsForStatus = verdictDistributionByProblem.map(p => {
    const ac = p.acCount || 0;
    const wa = p.waCount || 0;
    const ce = p.ceCount || 0;
    const tle = p.tleCount || 0;
    const err = (p.reCount || 0) + (p.otherCount || 0);
    const total = p.total || 0;
    return {
      name: p.problem,
      ac, wa, ce, tle, err, total,
    };
  });

  const totalContestSubmissions = verdictDistribution.total || 0;
  const maxTotalSubmissions = Math.max(...problemsForStatus.map(p => p.total), 10);
  
  let ceilMax = 10;
  if (maxTotalSubmissions <= 10) {
    ceilMax = 10;
  } else if (maxTotalSubmissions <= 50) {
    ceilMax = Math.ceil(maxTotalSubmissions / 10) * 10;
  } else if (maxTotalSubmissions <= 200) {
    ceilMax = Math.ceil(maxTotalSubmissions / 20) * 20;
  } else if (maxTotalSubmissions <= 500) {
    ceilMax = Math.ceil(maxTotalSubmissions / 50) * 50;
  } else {
    ceilMax = Math.ceil(maxTotalSubmissions / 100) * 100;
  }

  const chartWidth = 650;
  const pStartX = 180;
  const pBarAreaWidth = chartWidth - pStartX - 30;

  const ticks1 = Array.from({ length: 6 }).map((_, i) => Math.round((ceilMax / 5) * i));

  const problemsAcRate = verdictDistributionByProblem.map(p => {
    return {
      name: p.problem,
      rate: p.ac,
      total: p.total,
    };
  });

  const totalLangSubmissions = Object.values(languageDistribution).reduce((a, b) => a + b, 0);
  const langSegments = Object.entries(languageDistribution)
    .map(([lang, count]) => {
      const percentage = totalLangSubmissions > 0 ? (count / totalLangSubmissions) * 100 : 0;
      return {
        name: lang,
        value: count,
        percent: percentage,
        color: getLanguageColor(lang),
      };
    })
    .sort((a, b) => b.value - a.value);

  const cx = 100;
  const cy = 100;
  const r = 65;
  const strokeWidth = 38;
  const circumference = 2 * Math.PI * r;
  let accumulatedPercent = 0;

  const donutSegments = langSegments.map(seg => {
    const strokeLength = (seg.percent / 100) * circumference;
    const strokeOffset = -(accumulatedPercent / 100) * circumference;
    accumulatedPercent += seg.percent;
    return {
      ...seg,
      strokeLength,
      strokeOffset,
    };
  });

  const langAcRates = Object.entries(languageAcRate)
    .map(([lang, rate]) => ({
      name: lang,
      rate,
    }))
    .sort((a, b) => b.rate - a.rate);

  const lStartX = 110;
  const lBarAreaWidth = chartWidth - lStartX - 30;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 relative select-none items-stretch">
      
      <div className="light-glass-card p-6 bg-white/70 border border-stone-200/80 rounded-2xl shadow-xl flex flex-col h-full min-h-[320px]">
        <div className="flex justify-between items-center border-b border-stone-100 pb-3 mb-4 shrink-0">
          <h3 className="font-sans font-bold text-sm tracking-wide text-stone-850 uppercase flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-orange-500" />
            Phân phối theo trạng thái
          </h3>
          <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-widest">Status Distribution</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4 text-[11px] font-bold text-stone-500 uppercase shrink-0">
          <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded" style={{ backgroundColor: COLORS.ac }} /> AC</div>
          <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded" style={{ backgroundColor: COLORS.wa }} /> WA</div>
          <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded" style={{ backgroundColor: COLORS.ce }} /> CE</div>
          <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded" style={{ backgroundColor: COLORS.tle }} /> TLE</div>
          <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded" style={{ backgroundColor: COLORS.err }} /> ERR</div>
          <div className="text-stone-500 font-semibold lowercase tracking-normal pl-2 border-l border-stone-200 text-[12px]">
            Tổng lượt nộp: <strong className="text-stone-850 font-mono font-bold uppercase">{totalContestSubmissions}</strong>
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-center">
          {problemsForStatus.length === 0 ? (
            <div className="text-center py-12 text-xs font-bold text-stone-400">Không có dữ liệu bài nộp nào</div>
          ) : (
            <div className="w-full overflow-visible relative">
              <svg className="w-full overflow-visible" viewBox={`0 0 ${chartWidth} ${problemsForStatus.length * 64 + 30}`}>
                {ticks1.map((val, idx) => {
                  const pct = val / ceilMax;
                  const x = pStartX + pct * pBarAreaWidth;
                  return (
                    <g key={idx}>
                      <line x1={x} y1={0} x2={x} y2={problemsForStatus.length * 64} stroke="rgba(120, 113, 108, 0.25)" strokeWidth="1" strokeDasharray="3 3" className="opacity-30" />
                      <text x={x} y={problemsForStatus.length * 64 + 18} fill="#292524" fontSize="16px" fontWeight="bold" fontFamily="monospace" textAnchor="middle">
                        {val}
                      </text>
                    </g>
                  );
                })}

                {problemsForStatus.map((prob, idx) => {
                  const y = idx * 64 + 10;
                  const barHeight = 30;

                  const acW = (prob.ac / ceilMax) * pBarAreaWidth;
                  const waW = (prob.wa / ceilMax) * pBarAreaWidth;
                  const ceW = (prob.ce / ceilMax) * pBarAreaWidth;
                  const tleW = (prob.tle / ceilMax) * pBarAreaWidth;
                  const errW = (prob.err / ceilMax) * pBarAreaWidth;

                  let currentX = pStartX;

                  return (
                    <g key={prob.name}>
                      <text
                        x={pStartX - 15}
                        y={y + 20}
                        fill="#1c1917"
                        fontSize="16px"
                        fontWeight="bold"
                        textAnchor="end"
                      >
                        {prob.name.length > 20 ? `${prob.name.slice(0, 19)}...` : prob.name}
                        <title>{prob.name}</title>
                      </text>

                      {prob.total === 0 ? (
                        <rect
                          x={pStartX}
                          y={y}
                          width={pBarAreaWidth}
                          height={barHeight}
                          fill="rgba(120, 113, 108, 0.04)"
                          stroke="rgba(120, 113, 108, 0.1)"
                          strokeWidth="1"
                          rx="4"
                          ry="4"
                        />
                      ) : (
                        <>
                          <rect
                            x={pStartX}
                            y={y}
                            width={pBarAreaWidth}
                            height={barHeight}
                            fill="rgba(120, 113, 108, 0.02)"
                            rx="4"
                            ry="4"
                          />

                          {acW > 0 && (
                            <rect
                              x={currentX}
                              y={y}
                              width={acW}
                              height={barHeight}
                              fill={COLORS.ac}
                              className="transition-all duration-300 hover:opacity-90 cursor-pointer"
                              onMouseMove={(e) => {
                                setHoveredItem({
                                  chart: 'status',
                                  label: prob.name,
                                  details: { verdict: 'AC (Accepted)', count: prob.ac, pct: Math.round((prob.ac / prob.total) * 100) },
                                  x: e.clientX,
                                  y: e.clientY,
                                });
                              }}
                              onMouseLeave={() => setHoveredItem(null)}
                            />
                          )}
                          {(() => { currentX += acW; })()}

                          {waW > 0 && (
                            <rect
                              x={currentX}
                              y={y}
                              width={waW}
                              height={barHeight}
                              fill={COLORS.wa}
                              className="transition-all duration-300 hover:opacity-90 cursor-pointer"
                              onMouseMove={(e) => {
                                setHoveredItem({
                                  chart: 'status',
                                  label: prob.name,
                                  details: { verdict: 'WA (Wrong Answer)', count: prob.wa, pct: Math.round((prob.wa / prob.total) * 100) },
                                  x: e.clientX,
                                  y: e.clientY,
                                });
                              }}
                              onMouseLeave={() => setHoveredItem(null)}
                            />
                          )}
                          {(() => { currentX += waW; })()}

                          {ceW > 0 && (
                            <rect
                              x={currentX}
                              y={y}
                              width={ceW}
                              height={barHeight}
                              fill={COLORS.ce}
                              className="transition-all duration-300 hover:opacity-90 cursor-pointer"
                              onMouseMove={(e) => {
                                setHoveredItem({
                                  chart: 'status',
                                  label: prob.name,
                                  details: { verdict: 'CE (Compile Error)', count: prob.ce, pct: Math.round((prob.ce / prob.total) * 100) },
                                  x: e.clientX,
                                  y: e.clientY,
                                });
                              }}
                              onMouseLeave={() => setHoveredItem(null)}
                            />
                          )}
                          {(() => { currentX += ceW; })()}

                          {tleW > 0 && (
                            <rect
                              x={currentX}
                              y={y}
                              width={tleW}
                              height={barHeight}
                              fill={COLORS.tle}
                              className="transition-all duration-300 hover:opacity-90 cursor-pointer"
                              onMouseMove={(e) => {
                                setHoveredItem({
                                  chart: 'status',
                                  label: prob.name,
                                  details: { verdict: 'TLE (Time Limit Exceeded)', count: prob.tle, pct: Math.round((prob.tle / prob.total) * 100) },
                                  x: e.clientX,
                                  y: e.clientY,
                                });
                              }}
                              onMouseLeave={() => setHoveredItem(null)}
                            />
                          )}
                          {(() => { currentX += tleW; })()}

                          {errW > 0 && (
                            <rect
                              x={currentX}
                              y={y}
                              width={errW}
                              height={barHeight}
                              fill={COLORS.err}
                              className="transition-all duration-300 hover:opacity-90 cursor-pointer"
                              onMouseMove={(e) => {
                                setHoveredItem({
                                  chart: 'status',
                                  label: prob.name,
                                  details: { verdict: 'ERR (Runtime/System Error)', count: prob.err, pct: Math.round((prob.err / prob.total) * 100) },
                                  x: e.clientX,
                                  y: e.clientY,
                                });
                              }}
                              onMouseLeave={() => setHoveredItem(null)}
                            />
                          )}
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </div>

      <div className="light-glass-card p-6 bg-white/70 border border-stone-200/80 rounded-2xl shadow-xl flex flex-col h-full min-h-[320px]">
        <div className="flex justify-between items-center border-b border-stone-100 pb-3 mb-4 shrink-0">
          <h3 className="font-sans font-bold text-sm tracking-wide text-stone-850 uppercase flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-emerald-500" />
            Tỉ lệ AC
          </h3>
          <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-widest">AC Rate by Problem</span>
        </div>

        <div className="flex items-center gap-x-4 mb-4 text-[10px] font-bold text-stone-500 uppercase shrink-0">
          <div className="flex items-center gap-1.5"><span className="w-3.5 h-3.5 rounded border border-stone-350 bg-[#d8e2eb]" /> Tỉ lệ solve đúng (%)</div>
        </div>

        <div className="flex-1 flex flex-col justify-center">
          {problemsAcRate.length === 0 ? (
            <div className="text-center py-12 text-xs font-bold text-stone-400">Không có dữ liệu bài nộp nào</div>
          ) : (
            <div className="w-full overflow-visible relative">
              <svg className="w-full overflow-visible" viewBox={`0 0 ${chartWidth} ${problemsAcRate.length * 64 + 30}`}>
                {[0, 20, 40, 60, 80, 100].map((val) => {
                  const pct = val / 100;
                  const x = pStartX + pct * pBarAreaWidth;
                  return (
                    <g key={val}>
                      <line x1={x} y1={0} x2={x} y2={problemsAcRate.length * 64} stroke="rgba(120, 113, 108, 0.2)" strokeWidth="1" strokeDasharray="3 3" className="opacity-30" />
                      <text x={x} y={problemsAcRate.length * 64 + 18} fill="#292524" fontSize="16px" fontWeight="bold" fontFamily="monospace" textAnchor="middle">
                        {val}
                      </text>
                    </g>
                  );
                })}

                {problemsAcRate.map((prob, idx) => {
                  const y = idx * 64 + 10;
                  const barHeight = 30;
                  const barW = (prob.rate / 100) * pBarAreaWidth;

                  return (
                    <g key={prob.name}>
                      <text
                        x={pStartX - 15}
                        y={y + 20}
                        fill="#1c1917"
                        fontSize="16px"
                        fontWeight="bold"
                        textAnchor="end"
                      >
                        {prob.name.length > 20 ? `${prob.name.slice(0, 19)}...` : prob.name}
                        <title>{prob.name}</title>
                      </text>

                      <rect
                        x={pStartX}
                        y={y}
                        width={pBarAreaWidth}
                        height={barHeight}
                        fill="rgba(120, 113, 108, 0.03)"
                        rx="4"
                        ry="4"
                      />

                      <rect
                        x={pStartX}
                        y={y}
                        width={barW}
                        height={barHeight}
                        fill="#d8e2eb"
                        stroke="#b8c5d6"
                        strokeWidth="1"
                        rx="4"
                        ry="4"
                        className="transition-all duration-300 hover:fill-blue-200 cursor-pointer"
                        onMouseMove={(e) => {
                          setHoveredItem({
                            chart: 'acRate',
                            label: prob.name,
                            details: { rate: prob.rate, total: prob.total },
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                        onMouseLeave={() => setHoveredItem(null)}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </div>

      <div className="light-glass-card p-6 bg-white/70 border border-stone-200/80 rounded-2xl shadow-xl flex flex-col h-full min-h-[320px]">
        <div className="flex justify-between items-center border-b border-stone-100 pb-3 mb-4 shrink-0">
          <h3 className="font-sans font-bold text-sm tracking-wide text-stone-850 uppercase flex items-center gap-2">
            <PieIcon className="w-4 h-4 text-indigo-500" />
            Bài nộp theo ngôn ngữ
          </h3>
          <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-widest">Language Shares</span>
        </div>

        <div className="flex-1 flex flex-col justify-center">
          {langSegments.length === 0 ? (
            <div className="text-center py-12 text-xs font-bold text-stone-400">Không có dữ liệu bài nộp nào</div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-8 py-2">
              <div className="relative w-48 h-48 flex-shrink-0 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90 overflow-visible" viewBox="0 0 200 200">
                  <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(120, 113, 108, 0.05)" strokeWidth={strokeWidth} />
                  {donutSegments.map((seg) => {
                    return (
                      <circle
                        key={seg.name}
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={strokeWidth}
                        strokeDasharray={`${seg.strokeLength} ${circumference}`}
                        strokeDashoffset={seg.strokeOffset}
                        className="cursor-pointer transition-all duration-200 hover:opacity-90"
                        onMouseMove={(e) => {
                          setHoveredItem({
                            chart: 'langShare',
                            label: seg.name.toUpperCase(),
                            details: { count: seg.value, pct: Math.round(seg.percent) },
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                        onMouseLeave={() => setHoveredItem(null)}
                      />
                    );
                  })}
                </svg>
              </div>

              <div className="flex-grow w-full sm:w-auto max-h-[190px] overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
                {langSegments.map((seg) => (
                  <div
                    key={seg.name}
                    className="flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg border bg-stone-50/50 border-stone-100 text-stone-600 hover:bg-stone-100/50 text-[12px]"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                      <span className="font-bold truncate uppercase">{seg.name}</span>
                    </div>
                    <span className="font-extrabold font-mono shrink-0">
                      {seg.value} <span className="text-[10px] font-normal text-stone-400">({Math.round(seg.percent)}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="light-glass-card p-6 bg-white/70 border border-stone-200/80 rounded-2xl shadow-xl flex flex-col h-full min-h-[320px]">
        <div className="flex justify-between items-center border-b border-stone-100 pb-3 mb-4 shrink-0">
          <h3 className="font-sans font-bold text-sm tracking-wide text-stone-850 uppercase flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-blue-500" />
            Tỉ lệ AC theo ngôn ngữ
          </h3>
          <span className="text-[10px] font-extrabold text-stone-400 uppercase tracking-widest">AC Rate by Language</span>
        </div>

        <div className="flex-1 flex flex-col justify-center">
          {langAcRates.length === 0 ? (
            <div className="text-center py-12 text-xs font-bold text-stone-400">Không có dữ liệu bài nộp nào</div>
          ) : (
            <div className="w-full overflow-visible relative">
              <svg className="w-full overflow-visible" viewBox={`0 0 ${chartWidth} ${langAcRates.length * 64 + 30}`}>
                {[0, 20, 40, 60, 80, 100].map((val) => {
                  const pct = val / 100;
                  const x = lStartX + pct * lBarAreaWidth;
                  return (
                    <g key={val}>
                      <line x1={x} y1={0} x2={x} y2={langAcRates.length * 64} stroke="rgba(120, 113, 108, 0.2)" strokeWidth="1" strokeDasharray="3 3" className="opacity-30" />
                      <text x={x} y={langAcRates.length * 64 + 18} fill="#292524" fontSize="16px" fontWeight="bold" fontFamily="monospace" textAnchor="middle">
                        {val}
                      </text>
                    </g>
                  );
                })}

                {langAcRates.map((lang, idx) => {
                  const y = idx * 64 + 10;
                  const barHeight = 30;
                  const barW = (lang.rate / 100) * lBarAreaWidth;

                  return (
                    <g key={lang.name}>
                      <text
                        x={lStartX - 15}
                        y={y + 20}
                        fill="#1c1917"
                        fontSize="16px"
                        fontWeight="bold"
                        textAnchor="end"
                      >
                        {lang.name.toUpperCase()}
                      </text>

                      <rect
                        x={lStartX}
                        y={y}
                        width={lBarAreaWidth}
                        height={barHeight}
                        fill="rgba(120, 113, 108, 0.03)"
                        rx="4"
                        ry="4"
                      />

                      <rect
                        x={lStartX}
                        y={y}
                        width={barW}
                        height={barHeight}
                        fill="#d8e2eb"
                        stroke="#b8c5d6"
                        strokeWidth="1"
                        rx="4"
                        ry="4"
                        className="transition-all duration-300 hover:fill-blue-200 cursor-pointer"
                        onMouseMove={(e) => {
                          setHoveredItem({
                            chart: 'langAcRate',
                            label: lang.name.toUpperCase(),
                            details: { rate: lang.rate },
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                        onMouseLeave={() => setHoveredItem(null)}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </div>

      {hoveredItem && (
        <div
          className="fixed bg-stone-900/95 backdrop-blur-md text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-2xl pointer-events-none z-[9999] border border-stone-800 flex flex-col gap-0.5 leading-relaxed"
          style={{
            top: `${hoveredItem.y + 12}px`,
            left: `${hoveredItem.x + 12}px`,
          }}
        >
          <span className="text-[10px] text-stone-400 font-extrabold uppercase tracking-wide border-b border-stone-850 pb-0.5 mb-0.5 block">
            {hoveredItem.label}
          </span>
          {hoveredItem.chart === 'status' && (
            <span>
              Trạng thái: <strong>{hoveredItem.details.verdict}</strong>
              <br />
              Lượt nộp: <strong>{hoveredItem.details.count} bài</strong> ({hoveredItem.details.pct}%)
            </span>
          )}
          {hoveredItem.chart === 'acRate' && (
            <span>
              Tỉ lệ AC: <strong>{hoveredItem.details.rate}%</strong>
              <br />
              Tổng bài nộp: <strong>{hoveredItem.details.total} lượt</strong>
            </span>
          )}
          {hoveredItem.chart === 'langShare' && (
            <span>
              Số lượt nộp: <strong>{hoveredItem.details.count} bài</strong> ({hoveredItem.details.pct}%)
            </span>
          )}
          {hoveredItem.chart === 'langAcRate' && (
            <span>
              Tỉ lệ AC: <strong>{hoveredItem.details.rate}%</strong>
            </span>
          )}
        </div>
      )}
    </div>
  );
};
