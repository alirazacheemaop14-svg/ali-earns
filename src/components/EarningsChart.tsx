import { useState } from 'react';
import { formatPKR } from '../lib/format';

interface SeriesPoint {
  date: string;
  label: string;
  earned: number;
  withdrawn: number;
}

export function EarningsChart({ data }: { data: SeriesPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxValue = Math.max(
    500,
    ...data.map((d) => Math.max(d.earned, d.withdrawn))
  );

  const chartHeight = 190;
  const chartWidth = 640;
  const padLeft = 48;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 32;
  const innerWidth = chartWidth - padLeft - padRight;
  const innerHeight = chartHeight - padTop - padBottom;
  const groupWidth = innerWidth / Math.max(1, data.length);
  const barWidth = Math.min(24, groupWidth * 0.3);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(maxValue * ratio));

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0B1F3A]">7-Day Task Earnings & Payouts</h3>
          <p className="text-xs text-slate-500">Verified task rewards vs. approved withdrawals in PKR</p>
        </div>
        <div className="flex items-center gap-5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#16A34A]" />
            Approved Earnings
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0B1F3A]" />
            Approved Withdrawals
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full min-w-[480px] h-52 select-none"
          role="img"
          aria-label="7-day task earnings and withdrawal chart"
        >
          {yTicks.map((val, i) => {
            const y = padTop + innerHeight - (val / maxValue) * innerHeight;
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={chartWidth - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray={i === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const centerX = padLeft + idx * groupWidth + groupWidth / 2;
            const earnedH = (d.earned / maxValue) * innerHeight;
            const withdrawnH = (d.withdrawn / maxValue) * innerHeight;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={d.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                {isHovered && (
                  <rect
                    x={padLeft + idx * groupWidth + 4}
                    y={padTop}
                    width={groupWidth - 8}
                    height={innerHeight}
                    rx={6}
                    fill="#F1F5F9"
                  />
                )}
                <rect
                  x={centerX - barWidth - 2}
                  y={padTop + innerHeight - Math.max(2, earnedH)}
                  width={barWidth}
                  height={Math.max(2, earnedH)}
                  rx={3}
                  fill={d.earned > 0 ? '#16A34A' : '#CBD5E1'}
                />
                <rect
                  x={centerX + 2}
                  y={padTop + innerHeight - Math.max(2, withdrawnH)}
                  width={barWidth}
                  height={Math.max(2, withdrawnH)}
                  rx={3}
                  fill={d.withdrawn > 0 ? '#0B1F3A' : '#E2E8F0'}
                />
                <text
                  x={centerX}
                  y={chartHeight - 10}
                  textAnchor="middle"
                  className="fill-slate-500 text-[11px]"
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredIdx !== null && data[hoveredIdx] && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span className="font-medium text-[#0B1F3A]">{data[hoveredIdx].label}</span>
            <div className="flex items-center gap-4 font-mono tabular-nums">
              <span className="text-[#16A34A]">Earned: {formatPKR(data[hoveredIdx].earned)}</span>
              <span className="text-[#0B1F3A]">Withdrawn: {formatPKR(data[hoveredIdx].withdrawn)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
