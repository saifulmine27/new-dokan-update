import { useState } from 'react';
import { formatBDT } from '../utils/format';
import { Language } from '../types/store';

export interface PieSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

interface PieChartCardProps {
  categorySlices: PieSlice[];
  paymentSlices: PieSlice[];
  expenseSlices: PieSlice[];
  lang: Language;
}

type PieMode = 'category' | 'payment' | 'expense';

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcSector(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const outerStart = polarToCartesian(cx, cy, outerR, endAngle);
  const outerEnd = polarToCartesian(cx, cy, outerR, startAngle);
  const innerStart = polarToCartesian(cx, cy, innerR, endAngle);
  const innerEnd = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';

  return [
    'M',
    outerStart.x,
    outerStart.y,
    'A',
    outerR,
    outerR,
    0,
    largeArc,
    0,
    outerEnd.x,
    outerEnd.y,
    'L',
    innerEnd.x,
    innerEnd.y,
    'A',
    innerR,
    innerR,
    0,
    largeArc,
    1,
    innerStart.x,
    innerStart.y,
    'Z',
  ].join(' ');
}

export function PieChartCard({
  categorySlices,
  paymentSlices,
  expenseSlices,
  lang,
}: PieChartCardProps) {
  const [mode, setMode] = useState<PieMode>('category');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const slices =
    mode === 'category'
      ? categorySlices
      : mode === 'payment'
        ? paymentSlices
        : expenseSlices;

  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const activeSlice = slices.find((s) => s.id === hoveredId) || null;

  let runningAngle = 0;
  const computed = slices.map((s) => {
    const pct = total > 0 ? (s.value / total) * 100 : 0;
    const sweep = total > 0 ? (s.value / total) * 360 : 0;
    const startAngle = runningAngle;
    const endAngle = runningAngle + sweep;
    runningAngle = endAngle;
    return {
      ...s,
      pct,
      startAngle,
      endAngle,
    };
  });

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {lang === 'bn' ? 'বিক্রি ও খরচের পাই চার্ট' : 'Breakdown Pie Chart'}
        </h3>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          {(
            [
              { id: 'category', label: lang === 'bn' ? 'ক্যাটাগরি' : 'Category' },
              { id: 'payment', label: lang === 'bn' ? 'পেমেন্ট' : 'Payment' },
              { id: 'expense', label: lang === 'bn' ? 'খরচ' : 'Expense' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                setHoveredId(null);
              }}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                mode === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {slices.length === 0 || total <= 0 ? (
        <div className="flex-1 flex items-center justify-center p-10 text-xs text-slate-400 dark:text-slate-500">
          {lang === 'bn' ? 'এই সময়ের মধ্যে কোনো তথ্য নেই' : 'No data available for this period'}
        </div>
      ) : (
        <div className="p-5 flex-1 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
          {/* SVG Donut / Pie */}
          <div className="sm:col-span-5 flex items-center justify-center">
            <div className="relative w-48 h-48">
              <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible">
                {computed.length === 1 ? (
                  <circle
                    cx="100"
                    cy="100"
                    r="67"
                    fill="none"
                    stroke={computed[0].color}
                    strokeWidth="42"
                    onMouseEnter={() => setHoveredId(computed[0].id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className="cursor-pointer transition-opacity"
                  />
                ) : (
                  computed.map((slice) => {
                    const isHovered = hoveredId === slice.id;
                    const path = describeArcSector(
                      100,
                      100,
                      isHovered ? 92 : 88,
                      48,
                      slice.startAngle,
                      slice.endAngle
                    );
                    return (
                      <path
                        key={slice.id}
                        d={path}
                        fill={slice.color}
                        strokeWidth="2"
                        onMouseEnter={() => setHoveredId(slice.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        className="cursor-pointer transition-all duration-150 stroke-white dark:stroke-slate-900"
                        style={{
                          opacity: hoveredId && !isHovered ? 0.55 : 1,
                        }}
                      />
                    );
                  })
                )}
              </svg>

              {/* Center Label */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[96px]">
                  {activeSlice
                    ? activeSlice.label
                    : mode === 'expense'
                      ? lang === 'bn'
                        ? 'মোট খরচ'
                        : 'Total Exp.'
                      : lang === 'bn'
                        ? 'মোট বিক্রি'
                        : 'Total Sales'}
                </span>
                <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatBDT(activeSlice ? activeSlice.value : total)}
                </span>
                {activeSlice && (
                  <span className="font-mono-num text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {((activeSlice.value / total) * 100).toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Legend */}
          <div className="sm:col-span-7 divide-y divide-slate-100 dark:divide-slate-800">
            {computed.map((slice) => {
              const isHovered = hoveredId === slice.id;
              return (
                <div
                  key={slice.id}
                  onMouseEnter={() => setHoveredId(slice.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={`flex items-center justify-between gap-3 py-2 px-2 rounded-md transition-colors cursor-default ${
                    isHovered ? 'bg-slate-50 dark:bg-slate-800/70' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                      {slice.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 font-mono-num text-xs">
                    <span className="text-slate-400 dark:text-slate-500 w-11 text-right">
                      {slice.pct.toFixed(1)}%
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 w-20 text-right">
                      {formatBDT(slice.value)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
