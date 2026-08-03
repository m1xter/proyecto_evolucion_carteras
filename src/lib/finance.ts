/** Modelo financiero: retornos logarítmicos, matriz de covarianzas y métricas de cartera. */

export const TRADING_DAYS = 252;

export interface PriceSeries {
  dates: string[];
  tickers: string[];
  /** prices[t][i] = precio de cierre ajustado del activo i en la fecha t */
  prices: number[][];
}

export interface MarketModel {
  tickers: string[];
  /** Retornos logarítmicos diarios: returns[t][i] */
  dailyReturns: number[][];
  /** Retorno esperado anualizado por activo */
  annualReturns: number[];
  /** Volatilidad anualizada por activo */
  annualVolatilities: number[];
  /** Matriz de covarianzas anualizada */
  covariance: number[][];
  observations: number;
}

export interface PortfolioMetrics {
  return: number;
  volatility: number;
  sharpe: number;
}

export function logReturns(prices: number[][]): number[][] {
  const out: number[][] = [];
  for (let t = 1; t < prices.length; t++) {
    const row: number[] = [];
    for (let i = 0; i < prices[t].length; i++) {
      row.push(Math.log(prices[t][i] / prices[t - 1][i]));
    }
    out.push(row);
  }
  return out;
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Matriz de varianzas y covarianzas anualizada (estimador muestral, n-1). */
export function covarianceMatrix(returns: number[][]): number[][] {
  const n = returns.length;
  const k = returns[0].length;
  const means = Array.from({ length: k }, (_, i) => mean(returns.map((r) => r[i])));
  const cov: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < k; i++) {
    for (let j = i; j < k; j++) {
      let acc = 0;
      for (let t = 0; t < n; t++) {
        acc += (returns[t][i] - means[i]) * (returns[t][j] - means[j]);
      }
      const value = (acc / (n - 1)) * TRADING_DAYS;
      cov[i][j] = value;
      cov[j][i] = value;
    }
  }
  return cov;
}

export function buildMarketModel(series: PriceSeries): MarketModel {
  const dailyReturns = logReturns(series.prices);
  const k = series.tickers.length;
  const annualReturns = Array.from(
    { length: k },
    (_, i) => mean(dailyReturns.map((r) => r[i])) * TRADING_DAYS,
  );
  const covariance = covarianceMatrix(dailyReturns);
  return {
    tickers: series.tickers,
    dailyReturns,
    annualReturns,
    annualVolatilities: covariance.map((row, i) => Math.sqrt(row[i])),
    covariance,
    observations: dailyReturns.length,
  };
}

export function portfolioReturn(weights: number[], annualReturns: number[]): number {
  let acc = 0;
  for (let i = 0; i < weights.length; i++) acc += weights[i] * annualReturns[i];
  return acc;
}

export function portfolioVariance(weights: number[], covariance: number[][]): number {
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    const wi = weights[i];
    if (wi === 0) continue;
    for (let j = 0; j < weights.length; j++) {
      acc += wi * weights[j] * covariance[i][j];
    }
  }
  return acc;
}

export function portfolioMetrics(
  weights: number[],
  model: Pick<MarketModel, "annualReturns" | "covariance">,
  riskFreeRate: number,
): PortfolioMetrics {
  const ret = portfolioReturn(weights, model.annualReturns);
  const volatility = Math.sqrt(Math.max(portfolioVariance(weights, model.covariance), 0));
  return {
    return: ret,
    volatility,
    sharpe: volatility > 0 ? (ret - riskFreeRate) / volatility : 0,
  };
}
