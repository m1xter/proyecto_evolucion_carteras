import { NextResponse } from "next/server";
import { buildMarketModel } from "@/lib/finance";
import { loadPrices } from "@/lib/prices";

export const revalidate = 3600;

export async function GET(request: Request) {
  const preferLive = new URL(request.url).searchParams.get("source") !== "csv";
  try {
    const dataset = await loadPrices(preferLive);
    const model = buildMarketModel(dataset);
    return NextResponse.json({
      source: dataset.source,
      fallbackReason: dataset.fallbackReason ?? null,
      startDate: dataset.dates[0],
      endDate: dataset.dates[dataset.dates.length - 1],
      tickers: model.tickers,
      annualReturns: model.annualReturns,
      annualVolatilities: model.annualVolatilities,
      covariance: model.covariance,
      observations: model.observations,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "error desconocido" },
      { status: 500 },
    );
  }
}
