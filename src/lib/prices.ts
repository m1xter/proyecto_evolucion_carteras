/** Carga de precios: API de Yahoo Finance con respaldo en CSV local. */
import { promises as fs } from "node:fs";
import path from "node:path";
import { PriceSeries } from "./finance";
import { TICKERS } from "./tickers";

export type PriceSource = "yahoo" | "csv";

export interface PriceDataset extends PriceSeries {
  source: PriceSource;
  /** Motivo por el que se usó el respaldo CSV, si aplica */
  fallbackReason?: string;
}

const YAHOO_RANGE = "3y";

export function parsePricesCsv(csv: string): PriceSeries {
  const lines = csv.trim().split(/\r?\n/);
  const header = lines[0].split(",");
  const tickers = header.slice(1);
  const dates: string[] = [];
  const prices: number[][] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(",");
    const row = cells.slice(1).map(Number);
    if (row.some((v) => !Number.isFinite(v) || v <= 0)) continue;
    dates.push(cells[0]);
    prices.push(row);
  }
  return { dates, tickers, prices };
}

export async function loadCsvPrices(): Promise<PriceSeries> {
  const file = path.join(process.cwd(), "data", "prices.csv");
  return parsePricesCsv(await fs.readFile(file, "utf8"));
}

async function fetchYahooSeries(symbol: string): Promise<Map<string, number>> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=${YAHOO_RANGE}&interval=1d&events=div%7Csplit`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(10_000),
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`${symbol}: HTTP ${res.status}`);
  const json = (await res.json()) as {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: {
          adjclose?: Array<{ adjclose?: (number | null)[] }>;
          quote?: Array<{ close?: (number | null)[] }>;
        };
      }>;
    };
  };
  const result = json.chart?.result?.[0];
  const timestamps = result?.timestamp ?? [];
  const closes =
    result?.indicators?.adjclose?.[0]?.adjclose ?? result?.indicators?.quote?.[0]?.close ?? [];
  const series = new Map<string, number>();
  timestamps.forEach((ts, i) => {
    const price = closes[i];
    if (typeof price === "number" && Number.isFinite(price) && price > 0) {
      series.set(new Date(ts * 1000).toISOString().slice(0, 10), price);
    }
  });
  if (series.size < 60) throw new Error(`${symbol}: histórico insuficiente (${series.size})`);
  return series;
}

async function fetchYahooPrices(): Promise<PriceSeries> {
  const seriesList = await Promise.all(TICKERS.map(fetchYahooSeries));
  const commonDates = seriesList
    .map((s) => new Set(s.keys()))
    .reduce((acc, set) => new Set([...acc].filter((d) => set.has(d))));
  const dates = [...commonDates].sort();
  if (dates.length < 60) throw new Error("fechas comunes insuficientes entre activos");
  return {
    dates,
    tickers: TICKERS,
    prices: dates.map((date) => seriesList.map((s) => s.get(date) as number)),
  };
}

export async function loadPrices(preferLive = true): Promise<PriceDataset> {
  if (preferLive) {
    try {
      return { ...(await fetchYahooPrices()), source: "yahoo" };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return { ...(await loadCsvPrices()), source: "csv", fallbackReason: reason };
    }
  }
  return { ...(await loadCsvPrices()), source: "csv" };
}
