/**
 * Motor evolutivo: algoritmo genético que maximiza el Índice de Sharpe
 * aproximando el portafolio tangente de la frontera de Markowitz.
 */
import { MarketModel, PortfolioMetrics, portfolioMetrics } from "./finance";

export interface GaConfig {
  populationSize: number;
  generations: number;
  tournamentSize: number;
  crossoverRate: number;
  mutationRate: number;
  /** Desviación estándar del ruido gaussiano aplicado en la mutación */
  mutationStrength: number;
  /** Individuos élite que pasan intactos a la siguiente generación */
  elitism: number;
  riskFreeRate: number;
  allowShortSelling: boolean;
  seed: number;
}

export const DEFAULT_CONFIG: GaConfig = {
  populationSize: 100,
  generations: 500,
  tournamentSize: 3,
  crossoverRate: 0.9,
  mutationRate: 0.15,
  mutationStrength: 0.1,
  elitism: 2,
  riskFreeRate: 0.04,
  allowShortSelling: false,
  seed: 42,
};

export interface Individual {
  weights: number[];
  metrics: PortfolioMetrics;
}

export interface GenerationStat {
  generation: number;
  bestSharpe: number;
  averageSharpe: number;
  bestReturn: number;
  bestVolatility: number;
  diversity: number;
}

export interface GaResult {
  best: Individual;
  history: GenerationStat[];
  finalPopulation: Individual[];
}

/** PRNG determinista (mulberry32) para que las corridas sean reproducibles. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Marco de viabilidad material: la suma de los pesos debe ser exactamente 100%
 * conservando la proporción relativa de la cartera.
 */
export function normalize(weights: number[], allowShortSelling: boolean): number[] {
  const clipped = allowShortSelling ? weights.slice() : weights.map((w) => Math.max(w, 0));
  const sum = clipped.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(sum) || Math.abs(sum) < 1e-12) {
    return new Array<number>(weights.length).fill(1 / weights.length);
  }
  return clipped.map((w) => w / sum);
}

function randomWeights(size: number, rng: () => number, allowShortSelling: boolean): number[] {
  const raw = Array.from({ length: size }, () =>
    allowShortSelling ? rng() * 2 - 0.5 : -Math.log(1 - rng()),
  );
  return normalize(raw, allowShortSelling);
}

function evaluate(weights: number[], model: MarketModel, riskFreeRate: number): Individual {
  return { weights, metrics: portfolioMetrics(weights, model, riskFreeRate) };
}

function tournament(population: Individual[], rng: () => number, size: number): Individual {
  let best = population[Math.floor(rng() * population.length)];
  for (let i = 1; i < size; i++) {
    const challenger = population[Math.floor(rng() * population.length)];
    if (challenger.metrics.sharpe > best.metrics.sharpe) best = challenger;
  }
  return best;
}

/** Cruce por mezcla aritmética: hijo = α·padre1 + (1-α)·padre2. */
export function arithmeticCrossover(a: number[], b: number[], alpha: number): [number[], number[]] {
  const child1 = a.map((w, i) => alpha * w + (1 - alpha) * b[i]);
  const child2 = a.map((w, i) => (1 - alpha) * w + alpha * b[i]);
  return [child1, child2];
}

/** Mutación gaussiana gen a gen para preservar la diversidad poblacional. */
export function mutate(
  weights: number[],
  rng: () => number,
  rate: number,
  strength: number,
): number[] {
  return weights.map((w) => {
    if (rng() >= rate) return w;
    const u = Math.max(rng(), 1e-12);
    const gaussian = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
    return w + gaussian * strength;
  });
}

function diversityOf(population: Individual[]): number {
  const k = population[0].weights.length;
  let acc = 0;
  for (let i = 0; i < k; i++) {
    const values = population.map((ind) => ind.weights[i]);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    acc += values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length;
  }
  return Math.sqrt(acc / k);
}

export function runGeneticAlgorithm(model: MarketModel, config: GaConfig): GaResult {
  const rng = createRng(config.seed);
  const k = model.tickers.length;
  const { allowShortSelling, riskFreeRate } = config;

  let population = Array.from({ length: config.populationSize }, () =>
    evaluate(randomWeights(k, rng, allowShortSelling), model, riskFreeRate),
  );

  const history: GenerationStat[] = [];
  let best = population.reduce((a, b) => (b.metrics.sharpe > a.metrics.sharpe ? b : a));

  for (let generation = 1; generation <= config.generations; generation++) {
    const sorted = [...population].sort((a, b) => b.metrics.sharpe - a.metrics.sharpe);
    const next: Individual[] = sorted.slice(0, config.elitism);

    while (next.length < config.populationSize) {
      const parent1 = tournament(population, rng, config.tournamentSize);
      const parent2 = tournament(population, rng, config.tournamentSize);
      let childA = parent1.weights;
      let childB = parent2.weights;
      if (rng() < config.crossoverRate) {
        [childA, childB] = arithmeticCrossover(parent1.weights, parent2.weights, rng());
      }
      for (const child of [childA, childB]) {
        if (next.length >= config.populationSize) break;
        const mutated = mutate(child, rng, config.mutationRate, config.mutationStrength);
        next.push(evaluate(normalize(mutated, allowShortSelling), model, riskFreeRate));
      }
    }

    population = next;
    const generationBest = population.reduce((a, b) => (b.metrics.sharpe > a.metrics.sharpe ? b : a));
    if (generationBest.metrics.sharpe > best.metrics.sharpe) best = generationBest;

    history.push({
      generation,
      bestSharpe: best.metrics.sharpe,
      averageSharpe:
        population.reduce((a, ind) => a + ind.metrics.sharpe, 0) / population.length,
      bestReturn: best.metrics.return,
      bestVolatility: best.metrics.volatility,
      diversity: diversityOf(population),
    });
  }

  return { best, history, finalPopulation: population };
}

/** Nube de carteras aleatorias usada como referencia visual de la frontera eficiente. */
export function randomPortfolioCloud(
  model: MarketModel,
  count: number,
  riskFreeRate: number,
  seed: number,
): PortfolioMetrics[] {
  const rng = createRng(seed);
  return Array.from({ length: count }, () =>
    portfolioMetrics(randomWeights(model.tickers.length, rng, false), model, riskFreeRate),
  );
}
