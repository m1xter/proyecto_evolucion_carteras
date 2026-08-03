/**
 * Descarga precios de cierre ajustado de Yahoo Finance y genera el CSV de respaldo
 * usado cuando la API no está disponible: `npm run fetch:prices`
 */
import { writeFileSync, mkdirSync } from "node:fs";
import TICKERS from "../data/tickers.json" with { type: "json" };

const RANGE = "3y";

async function fetchTicker(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=${RANGE}&interval=1d&events=div%7Csplit`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`${symbol}: HTTP ${res.status}`);
  const json = await res.json();
  const result = json.chart?.result?.[0];
  if (!result) throw new Error(`${symbol}: respuesta vacía`);
  const timestamps = result.timestamp ?? [];
  const adjclose =
    result.indicators?.adjclose?.[0]?.adjclose ??
    result.indicators?.quote?.[0]?.close ??
    [];
  const series = new Map();
  timestamps.forEach((ts, i) => {
    const price = adjclose[i];
    if (typeof price === "number" && Number.isFinite(price)) {
      series.set(new Date(ts * 1000).toISOString().slice(0, 10), price);
    }
  });
  return series;
}

const seriesByTicker = new Map();
for (const symbol of TICKERS) {
  const series = await fetchTicker(symbol);
  seriesByTicker.set(symbol, series);
  console.log(`${symbol}: ${series.size} cotizaciones`);
  await new Promise((r) => setTimeout(r, 300));
}

const dates = [...seriesByTicker.values()]
  .map((s) => new Set(s.keys()))
  .reduce((acc, set) => new Set([...acc].filter((d) => set.has(d))));

const sorted = [...dates].sort();
const rows = [
  ["date", ...TICKERS].join(","),
  ...sorted.map((date) =>
    [date, ...TICKERS.map((t) => seriesByTicker.get(t).get(date).toFixed(6))].join(","),
  ),
];

mkdirSync("data", { recursive: true });
writeFileSync("data/prices.csv", rows.join("\n") + "\n");
console.log(`data/prices.csv -> ${sorted.length} fechas x ${TICKERS.length} activos`);
