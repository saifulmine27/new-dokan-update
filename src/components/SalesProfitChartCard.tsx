import { useState } from 'react';
import { Language } from '../types/store';
import { formatBDT } from '../utils/format';

export interface SalesProfitPoint {
  dateKey: string;
  label: string;
  sales: number;
  netProfit: number;
}

interface SalesProfitChartCardProps {
  points: SalesProfitPoint[];
  lang: Language;
}

export function SalesProfitChartCard({ points, lang }: SalesProfitChartCardProps) {
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activePoint =
    hoveredIdx !== null && points[hoveredIdx]
      ? points[hoveredIdx]
      : points[points.length - 1] || null;

  const maxAbs = Math.max(
    500,
    ...points.map((p) => Math.max(p.sales, Math.abs(p.netProfit)))
  );
  const minVal = Math.min(0, ...points.map((p) => p.netProfit));
  const rangeSpan = maxAbs - minVal || 1;

  // SVG coordinate system for line mode
  const width = 520;
  const height = 190;
  const padX = 22;
  const padTop = 16;
  const padBottom = 26;
  const plotH = height - padTop - padBottom;
  const plotW = width - padX * 2;

  const yForValue = (val: number) =>
    padTop + ((maxAbs - val) / rangeSpan) * plotH;
  const zeroY = yForValue(0);

  const xForIndex = (idx: number) =>
    points.length <= 1
      ? padX + plotW / 2
      : padX + (idx / (points.length - 1)) * plotW;

  const salesPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xForIndex(idx).toFixed(1)} ${yForValue(p.sales).toFixed(1)}`)
    .join(' ');

  const profitPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xForIndex(idx).toFixed(1)} ${yForValue(p.netProfit).toFixed(1)}`)
    .join(' ');

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'বিক্রি ও নিট লাভের চার্ট' : 'Sales & Net Profit Chart'}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'bn'
              ? 'সবুজ: মোট বিক্রি · নীল/লাল: নিট লাভ'
              : 'Emerald: Sales · Blue/Red: Net Profit'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          {(
            [
              { id: 'bar', label: lang === 'bn' ? 'বার চার্ট' : 'Bar' },
              { id: 'line', label: lang === 'bn' ? 'লাইন চার্ট' : 'Line' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setChartType(mode.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                chartType === mode.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-10 text-xs text-slate-400 dark:text-slate-500">
          {lang === 'bn' ? 'এই সময়ের মধ্যে কোনো বিক্রি নেই' : 'No sales data for this range'}
        </div>
      ) : (
        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
          {/* Active Point Summary Strip */}
          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 px-3.5 py-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">{activePoint.label}</span>
              <div className="flex items-center gap-4 font-mono-num">
                <span className="text-slate-600 dark:text-slate-400">
                  {lang === 'bn' ? 'বিক্রি:' : 'Sales:'}{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">{formatBDT(activePoint.sales)}</strong>
                </span>
                <span className="text-slate-600 dark:text-slate-400">
                  {lang === 'bn' ? 'নিট লাভ:' : 'Net Profit:'}{' '}
                  <strong
                    className={
                      activePoint.netProfit >= 0
                        ? 'text-sky-700 dark:text-sky-400'
                        : 'text-red-600 dark:text-red-400'
                    }
                  >
                    {formatBDT(activePoint.netProfit)}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {chartType === 'bar' ? (
            <div className="flex items-end gap-2 h-48 pt-2 overflow-x-auto">
              {points.map((p, idx) => {
                const salesH = Math.max(4, Math.round((p.sales / maxAbs) * 136));
                const profitH = Math.max(
                  4,
                  Math.round((Math.abs(p.netProfit) / maxAbs) * 136)
                );
                const isActive = hoveredIdx === idx;
                return (
                  <div
                    key={p.dateKey}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={`flex-1 min-w-[36px] flex flex-col items-center justify-end gap-1.5 h-full rounded-lg px-1 py-1 transition-colors cursor-default ${
                      isActive ? 'bg-slate-50 dark:bg-slate-800/60' : ''
                    }`}
                  >
                    <div className="flex items-end gap-1 h-[140px]">
                      <div
                        title={`${lang === 'bn' ? 'বিক্রি' : 'Sales'}: ${formatBDT(p.sales)}`}
                        style={{ height: `${salesH}px` }}
                        className="w-3 sm:w-4 rounded-t bg-emerald-600 dark:bg-emerald-500 transition-all"
                      />
                      <div
                        title={`${lang === 'bn' ? 'নিট লাভ' : 'Net Profit'}: ${formatBDT(p.netProfit)}`}
                        style={{ height: `${profitH}px` }}
                        className={`w-3 sm:w-4 rounded-t transition-all ${
                          p.netProfit >= 0
                            ? 'bg-sky-600 dark:bg-sky-500'
                            : 'bg-red-500'
                        }`}
                      />
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {p.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="w-full">
              <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible">
                {/* Zero baseline */}
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={zeroY}
                  y2={zeroY}
                  className="stroke-slate-200 dark:stroke-slate-700"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                {/* Mid guideline */}
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={padTop + plotH * 0.4}
                  y2={padTop + plotH * 0.4}
                  className="stroke-slate-100 dark:stroke-slate-800"
                  strokeWidth="1"
                />

                {points.length > 1 && (
                  <>
                    <path
                      d={salesPath}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={profitPath}
                      fill="none"
                      stroke="#0EA5E9"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}

                {points.map((p, idx) => {
                  const cx = xForIndex(idx);
                  const sy = yForValue(p.sales);
                  const py = yForValue(p.netProfit);
                  const isActive = hoveredIdx === idx;
                  return (
                    <g
                      key={p.dateKey}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={cx - 18}
                        y={padTop}
                        width="36"
                        height={plotH}
                        fill="transparent"
                      />
                      {isActive && (
                        <line
                          x1={cx}
                          x2={cx}
                          y1={padTop}
                          y2={height - padBottom}
                          className="stroke-slate-300 dark:stroke-slate-700"
                          strokeWidth="1"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={sy}
                        r={isActive ? 5 : 3.5}
                        fill="#10B981"
                        className="stroke-white dark:stroke-slate-900"
                        strokeWidth="1.5"
                      />
                      <circle
                        cx={cx}
                        cy={py}
                        r={isActive ? 5 : 3.5}
                        fill={p.netProfit >= 0 ? '#0EA5E9' : '#EF4444'}
                        className="stroke-white dark:stroke-slate-900"
                        strokeWidth="1.5"
                      />
                      <text
                        x={cx}
                        y={height - 6}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 text-[10px]"
                      >
                        {p.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500" />
                {lang === 'bn' ? 'মোট বিক্রি' : 'Gross Sales'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-600 dark:bg-sky-500" />
                {lang === 'bn' ? 'নিট লাভ' : 'Net Profit'}
              </span>
            </div>
            <span className="font-mono-num">
              {points.length} {lang === 'bn' ? 'দিনের হিসাব' : 'days'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
