'use client';

import React from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatStateValue, type StateIndicator } from '../../services/stateDataService';

interface StateSeriesChartProps {
  series: { year: number; value: number | null }[];
  indicator: StateIndicator;
  selectedYear: number;
}

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

// Série histórica de um estado. Anos sem dado ficam como lacuna na linha (nada é interpolado).
export default function StateSeriesChart({ series, indicator, selectedYear }: StateSeriesChartProps) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={series} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.1)" strokeDasharray="2 2" />
          <XAxis dataKey="year" stroke="rgba(255,255,255,0.6)" tick={{ fill: 'rgba(255,255,255,0.75)', fontSize: 12 }} minTickGap={16} />
          <YAxis
            stroke="rgba(255,255,255,0.6)"
            tick={{ fill: 'rgba(255,255,255,0.75)', fontSize: 12 }}
            tickFormatter={v => (indicator.unit === '%' ? `${v}%` : compact.format(v))}
            width={56}
          />
          <Tooltip
            cursor={{ stroke: 'rgba(255,255,255,0.4)' }}
            contentStyle={{ background: 'rgba(0,33,71,0.95)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, color: '#fff' }}
            labelStyle={{ color: 'rgba(255,255,255,0.7)' }}
            itemStyle={{ color: '#fff' }}
            formatter={(value: number) => [formatStateValue(value ?? null, indicator, true), indicator.title]}
            labelFormatter={year => (indicator.provisionalYears.includes(Number(year)) ? `${year} (estimativa preliminar)` : String(year))}
          />
          <Line
            type="linear"
            dataKey="value"
            stroke="#FFEB3B"
            strokeWidth={2}
            connectNulls={false}
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; payload?: { year: number; value: number | null } }) => {
              const { cx, cy, payload } = props;
              if (cx === undefined || cy === undefined || payload?.value === null || payload?.value === undefined) return <g key={`d-${payload?.year}`} />;
              const current = payload.year === selectedYear;
              return <circle key={`d-${payload.year}`} cx={cx} cy={cy} r={current ? 5 : 3} fill={current ? '#FFEB3B' : '#002147'} stroke="#FFEB3B" strokeWidth={2} />;
            }}
            activeDot={{ r: 5, fill: '#FFEB3B', stroke: '#002147', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
