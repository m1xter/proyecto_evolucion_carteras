"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AllocationChart,
  ConvergenceChart,
  DiversityChart,
  FrontierChart,
} from "@/components/charts";
import { MarketModel, portfolioMetrics } from "@/lib/finance";
import { DEFAULT_CONFIG, GaConfig, GaResult, randomPortfolioCloud, runGeneticAlgorithm } from "@/lib/ga";
import { ThemeToggle } from "@/components/theme";

interface MarketResponse {
  source: "yahoo" | "csv";
  fallbackReason: string | null;
  startDate: string;
  endDate: string;
  tickers: string[];
  annualReturns: number[];
  annualVolatilities: number[];
  covariance: number[][];
  observations: number;
}

const pct = (value: number) => `${(value * 100).toFixed(2)}%`;

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800/70 dark:shadow-none">
      <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
      {description ? (
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">{description}</p>
      ) : null}
      {children}
    </section>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-400">
      {label}
      <input
        type="number"
        value={value}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(Number(e.target.value))}
        className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
      />
    </label>
  );
}

export default function Dashboard() {
  const [market, setMarket] = useState<MarketResponse | null>(null);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [config, setConfig] = useState<GaConfig>(DEFAULT_CONFIG);
  const [result, setResult] = useState<GaResult | null>(null);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    fetch("/api/market")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "no se pudo cargar el mercado");
        setMarket(json as MarketResponse);
      })
      .catch((error: Error) => setMarketError(error.message));
  }, []);

  const model: MarketModel | null = useMemo(
    () =>
      market
        ? {
            tickers: market.tickers,
            dailyReturns: [],
            annualReturns: market.annualReturns,
            annualVolatilities: market.annualVolatilities,
            covariance: market.covariance,
            observations: market.observations,
          }
        : null,
    [market],
  );

  const run = useCallback(() => {
    if (!model) return;
    setRunning(true);
    setTimeout(() => {
      const start = performance.now();
      const gaResult = runGeneticAlgorithm(model, config);
      setElapsed(performance.now() - start);
      setResult(gaResult);
      setRunning(false);
    }, 30);
  }, [model, config]);

  useEffect(() => {
    if (model && !result) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  const cloud = useMemo(
    () =>
      model
        ? randomPortfolioCloud(model, 1500, config.riskFreeRate, config.seed + 1).map((m) => ({
            volatility: m.volatility,
            return: m.return,
          }))
        : [],
    [model, config.riskFreeRate, config.seed],
  );

  const assetPoints = useMemo(
    () =>
      model
        ? model.tickers.map((ticker, i) => ({
            ticker,
            volatility: model.annualVolatilities[i],
            return: model.annualReturns[i],
          }))
        : [],
    [model],
  );

  const equalWeight = useMemo(() => {
    if (!model) return null;
    const k = model.tickers.length;
    return portfolioMetrics(new Array(k).fill(1 / k), model, config.riskFreeRate);
  }, [model, config.riskFreeRate]);

  const weightSum = result ? result.best.weights.reduce((a, b) => a + b, 0) : 0;

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-50">
            Evolución de Carteras · Portafolio Tangente
          </h1>
          <ThemeToggle />
        </div>
        <p className="max-w-3xl text-sm text-slate-600 dark:text-slate-400">
          Algoritmo genético que aproxima la frontera eficiente de Markowitz maximizando el Índice
          de Sharpe sobre activos del NASDAQ-100.
        </p>
        {market ? (
          <p className="text-xs text-slate-500">
            Fuente de datos:{" "}
            <span className="text-slate-700 dark:text-slate-300">
              {market.source === "yahoo" ? "Yahoo Finance API" : "CSV local (respaldo)"}
            </span>{" "}
            · {market.tickers.length} activos · {market.observations + 1} cotizaciones ·{" "}
            {market.startDate} → {market.endDate}
            {market.fallbackReason ? ` · API no disponible: ${market.fallbackReason}` : ""}
          </p>
        ) : null}
      </header>

      {marketError ? (
        <p className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
          Error cargando datos de mercado: {marketError}
        </p>
      ) : null}

      <Panel
        title="Parámetros del motor evolutivo"
        description="Configuración del algoritmo genético y del modelo financiero."
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-8">
          <NumberField
            label="Población"
            value={config.populationSize}
            min={10}
            step={10}
            onChange={(v) => setConfig({ ...config, populationSize: Math.max(10, v) })}
          />
          <NumberField
            label="Generaciones"
            value={config.generations}
            min={1}
            step={50}
            onChange={(v) => setConfig({ ...config, generations: Math.max(1, v) })}
          />
          <NumberField
            label="Torneo (k)"
            value={config.tournamentSize}
            min={2}
            onChange={(v) => setConfig({ ...config, tournamentSize: Math.max(2, v) })}
          />
          <NumberField
            label="Prob. cruce"
            value={config.crossoverRate}
            step={0.05}
            min={0}
            max={1}
            onChange={(v) => setConfig({ ...config, crossoverRate: v })}
          />
          <NumberField
            label="Prob. mutación"
            value={config.mutationRate}
            step={0.01}
            min={0}
            max={1}
            onChange={(v) => setConfig({ ...config, mutationRate: v })}
          />
          <NumberField
            label="Fuerza mutación"
            value={config.mutationStrength}
            step={0.01}
            min={0}
            onChange={(v) => setConfig({ ...config, mutationStrength: v })}
          />
          <NumberField
            label="Tasa libre riesgo"
            value={config.riskFreeRate}
            step={0.005}
            min={0}
            onChange={(v) => setConfig({ ...config, riskFreeRate: v })}
          />
          <NumberField
            label="Semilla"
            value={config.seed}
            step={1}
            onChange={(v) => setConfig({ ...config, seed: v })}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={run}
            disabled={!model || running}
            className="rounded-lg bg-cyan-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400 dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
          >
            {running ? "Evolucionando..." : "Ejecutar algoritmo genético"}
          </button>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={config.allowShortSelling}
              onChange={(e) => setConfig({ ...config, allowShortSelling: e.target.checked })}
              className="h-4 w-4 accent-cyan-500"
            />
            Permitir posiciones cortas (pesos negativos)
          </label>
          {result ? (
            <span className="text-xs text-slate-500">
              Última corrida: {result.history.length} generaciones en {elapsed.toFixed(0)} ms
            </span>
          ) : null}
        </div>
      </Panel>

      {result && model ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Metric label="Índice de Sharpe" value={result.best.metrics.sharpe.toFixed(4)} hint={`rf = ${pct(config.riskFreeRate)}`} />
            <Metric label="Retorno anualizado" value={pct(result.best.metrics.return)} />
            <Metric label="Volatilidad anualizada" value={pct(result.best.metrics.volatility)} />
            <Metric
              label="Suma de pesos"
              value={pct(weightSum)}
              hint="Restricción de viabilidad: exactamente 100%"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel
              title="Convergencia del fitness"
              description="Evolución del Índice de Sharpe a lo largo de las generaciones."
            >
              <ConvergenceChart history={result.history} />
            </Panel>
            <Panel
              title="Distribución de activos"
              description="Asignación de capital del portafolio tangente encontrado."
            >
              <AllocationChart tickers={model.tickers} weights={result.best.weights} />
            </Panel>
          </div>

          <Panel
            title="Frontera de Markowitz"
            description="Nube de carteras aleatorias, activos individuales, portafolio tangente y línea de mercado de capitales."
          >
            <FrontierChart
              cloud={cloud}
              assets={assetPoints}
              tangent={{
                volatility: result.best.metrics.volatility,
                return: result.best.metrics.return,
              }}
              riskFreeRate={config.riskFreeRate}
            />
          </Panel>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel
              title="Diversidad poblacional"
              description="Desviación estándar promedio de los pesos; mide la exploración del espacio de búsqueda."
            >
              <DiversityChart history={result.history} />
            </Panel>
            <Panel title="Pesos del portafolio tangente">
              <div className="max-h-[320px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white text-left text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Activo</th>
                      <th className="px-3 py-2 text-right">Peso</th>
                      <th className="px-3 py-2 text-right">Retorno anual</th>
                      <th className="px-3 py-2 text-right">Volatilidad</th>
                    </tr>
                  </thead>
                  <tbody className="text-slate-800 dark:text-slate-200">
                    {model.tickers
                      .map((ticker, i) => ({
                        ticker,
                        weight: result.best.weights[i],
                        ret: model.annualReturns[i],
                        vol: model.annualVolatilities[i],
                      }))
                      .sort((a, b) => b.weight - a.weight)
                      .map((row) => (
                        <tr key={row.ticker} className="border-t border-slate-200 dark:border-slate-800">
                          <td className="px-3 py-2 font-medium">{row.ticker}</td>
                          <td className="px-3 py-2 text-right">{pct(row.weight)}</td>
                          <td className="px-3 py-2 text-right text-slate-500 dark:text-slate-400">
                            {pct(row.ret)}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-500 dark:text-slate-400">
                            {pct(row.vol)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          {equalWeight ? (
            <Panel
              title="Comparación con cartera equiponderada"
              description="Referencia ingenua (1/N) frente al portafolio optimizado por el algoritmo genético."
            >
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                <Metric label="Sharpe 1/N" value={equalWeight.sharpe.toFixed(4)} />
                <Metric label="Retorno 1/N" value={pct(equalWeight.return)} />
                <Metric label="Volatilidad 1/N" value={pct(equalWeight.volatility)} />
              </div>
            </Panel>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {marketError ? "Sin datos disponibles." : "Cargando datos de mercado y ejecutando la simulación..."}
        </p>
      )}
    </main>
  );
}
