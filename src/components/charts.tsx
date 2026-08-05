"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { GenerationStat } from "@/lib/ga";
import { useTheme } from "@/components/theme";

const pct = (value: number) => `${(value * 100).toFixed(1)}%`;

/** Colores de ejes, grilla y tooltip según el tema activo. */
function useChartTheme() {
  const { theme } = useTheme();
  const dark = theme === "dark";
  return {
    axis: { stroke: dark ? "#94a3b8" : "#64748b", fontSize: 12 },
    grid: dark ? "#1e293b" : "#e2e8f0",
    cloud: dark ? "#475569" : "#94a3b8",
    tooltip: {
      backgroundColor: dark ? "#0f172a" : "#ffffff",
      border: `1px solid ${dark ? "#334155" : "#cbd5e1"}`,
      borderRadius: 8,
      color: dark ? "#e2e8f0" : "#0f172a",
      fontSize: 12,
    },
  };
}

export function ConvergenceChart({ history }: { history: GenerationStat[] }) {
  const { axis: AXIS, grid, tooltip: TOOLTIP_STYLE } = useChartTheme();
  const data = history.filter((_, i) => i % Math.max(1, Math.floor(history.length / 250)) === 0);
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={grid} />
        <XAxis dataKey="generation" tick={AXIS} label={undefined} />
        <YAxis tick={AXIS} domain={["auto", "auto"]} tickFormatter={(v) => v.toFixed(2)} />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          formatter={(value: number) => value.toFixed(4)}
          labelFormatter={(label) => `Generación ${label}`}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line
          type="monotone"
          dataKey="bestSharpe"
          name="Mejor Sharpe"
          stroke="#38bdf8"
          dot={false}
          strokeWidth={2}
        />
        <Line
          type="monotone"
          dataKey="averageSharpe"
          name="Sharpe promedio"
          stroke="#a78bfa"
          dot={false}
          strokeWidth={1.5}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function DiversityChart({ history }: { history: GenerationStat[] }) {
  const { axis: AXIS, grid, tooltip: TOOLTIP_STYLE } = useChartTheme();
  const data = history.filter((_, i) => i % Math.max(1, Math.floor(history.length / 250)) === 0);
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={grid} />
        <XAxis dataKey="generation" tick={AXIS} />
        <YAxis tick={AXIS} tickFormatter={(v) => v.toFixed(3)} />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          formatter={(value: number) => value.toFixed(5)}
          labelFormatter={(label) => `Generación ${label}`}
        />
        <Line
          type="monotone"
          dataKey="diversity"
          name="Diversidad poblacional"
          stroke="#f472b6"
          dot={false}
          strokeWidth={2}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function AllocationChart({
  tickers,
  weights,
}: {
  tickers: string[];
  weights: number[];
}) {
  const { theme } = useTheme();
  const { axis: AXIS, grid, tooltip: TOOLTIP_STYLE } = useChartTheme();
  const barColor = theme === "dark" ? "#22d3ee" : "#0891b2";
  const data = tickers
    .map((ticker, i) => ({ ticker, weight: weights[i] }))
    .filter((d) => d.weight > 0.0005)
    .sort((a, b) => b.weight - a.weight);
  return (
    <ResponsiveContainer width="100%" height={Math.max(260, data.length * 24)}>
      <BarChart data={data} layout="vertical" margin={{ top: 8, right: 32, bottom: 8, left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={grid} horizontal={false} />
        <XAxis type="number" tick={AXIS} tickFormatter={pct} />
        <YAxis type="category" dataKey="ticker" tick={AXIS} width={60} />
        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value: number) => pct(value)} />
        <Bar dataKey="weight" name="Asignación" radius={[0, 4, 4, 0]}>
          {data.map((entry) => (
            <Cell key={entry.ticker} fill={barColor} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface FrontierPoint {
  volatility: number;
  return: number;
}

export function FrontierChart({
  cloud,
  assets,
  tangent,
  riskFreeRate,
}: {
  cloud: FrontierPoint[];
  assets: (FrontierPoint & { ticker: string })[];
  tangent: FrontierPoint;
  riskFreeRate: number;
}) {
  const { axis: AXIS, grid, cloud: cloudColor, tooltip: TOOLTIP_STYLE } = useChartTheme();
  const maxVol = Math.max(tangent.volatility, ...cloud.map((p) => p.volatility)) * 1.1;
  const slope = (tangent.return - riskFreeRate) / tangent.volatility;
  const cml = [
    { volatility: 0, return: riskFreeRate },
    { volatility: maxVol, return: riskFreeRate + slope * maxVol },
  ];
  return (
    <ResponsiveContainer width="100%" height={340}>
      <ScatterChart margin={{ top: 8, right: 16, bottom: 16, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={grid} />
        <XAxis
          type="number"
          dataKey="volatility"
          name="Volatilidad"
          tick={AXIS}
          tickFormatter={pct}
          domain={[0, maxVol]}
        />
        <YAxis type="number" dataKey="return" name="Retorno" tick={AXIS} tickFormatter={pct} />
        <ZAxis range={[40, 40]} />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          formatter={(value: number) => pct(value)}
          cursor={{ strokeDasharray: "3 3" }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Scatter name="Carteras aleatorias" data={cloud} fill={cloudColor} />
        <Scatter name="Activos individuales" data={assets} fill="#eab308" />
        <Scatter name="Línea de mercado de capitales" data={cml} fill="#f97316" line shape="cross" />
        <Scatter name="Portafolio tangente (GA)" data={[tangent]} fill="#22c55e" shape="star" />
      </ScatterChart>
    </ResponsiveContainer>
  );
}
