# Evolución de Carteras · Búsqueda del Portafolio Tangente

Sistema computacional basado en **algoritmos genéticos** que aproxima la **frontera eficiente de Markowitz** maximizando el **Índice de Sharpe** sobre activos del **NASDAQ-100**.

Construido con **Next.js 15 (App Router) + TypeScript + Tailwind + Recharts**, listo para desplegar en **Vercel**.

## Arquitectura

```
src/
  app/
    api/market/route.ts   Endpoint que entrega el modelo de mercado (retornos, covarianzas)
    page.tsx              Dashboard
  components/
    dashboard.tsx         UI, parámetros del GA y métricas
    charts.tsx            Convergencia, distribución de activos, frontera, diversidad
  lib/
    finance.ts            Retornos logarítmicos, covarianzas, métricas de cartera
    ga.ts                 Motor evolutivo (selección, cruce, mutación, normalización)
    prices.ts             Yahoo Finance API + respaldo CSV
    tickers.ts            Universo de activos
data/
  prices.csv              Respaldo: 3 años de cierres ajustados (20 activos NASDAQ-100)
  tickers.json            Universo de activos
scripts/
  fetch-prices.mjs        Regenera data/prices.csv desde Yahoo Finance
docs/
  informe.md              Informe de desarrollo
```

### Flujo de datos

1. `/api/market` intenta descargar 3 años de cierres ajustados desde la API pública de Yahoo Finance.
2. Si la API falla (rate limit, red, respuesta inválida), cae automáticamente al CSV local `data/prices.csv` e informa el motivo en el dashboard.
3. El servidor calcula retornos logarítmicos diarios, retornos anualizados y la matriz de varianzas–covarianzas anualizada.
4. El cliente ejecuta el algoritmo genético sobre ese modelo y renderiza las gráficas.

## Modelo financiero

- **Retornos logarítmicos diarios**: `r_t = ln(P_t / P_{t-1})`.
- **Anualización**: `μ_anual = media(r) · 252`, `Σ_anual = Cov(r) · 252` (estimador muestral con `n − 1`).
- **Retorno de cartera**: `μ_p = wᵀ μ`.
- **Riesgo de cartera**: `σ_p = √(wᵀ Σ w)`.
- **Fitness (Índice de Sharpe)**: `S = (μ_p − r_f) / σ_p`, con `r_f` configurable (4% por defecto).

## Motor evolutivo

| Componente | Implementación |
|---|---|
| Cromosoma | Vector de pesos `w ∈ R^n`, un gen por activo |
| Población inicial | 100 carteras estocásticas (distribución exponencial normalizada ≈ Dirichlet) |
| Selección | Torneo de tamaño `k` (3 por defecto) |
| Cruce | Mezcla aritmética: `hijo = α·p₁ + (1−α)·p₂`, `α ~ U(0,1)` |
| Mutación | Ruido gaussiano gen a gen (probabilidad y fuerza configurables) |
| Elitismo | Los 2 mejores individuos pasan intactos |
| Criterio de parada | 500 generaciones |
| Reproducibilidad | PRNG determinista (mulberry32) con semilla configurable |

### Marco de viabilidad material

Tras **cualquier** operación evolutiva (cruce o mutación) se aplica `normalize()`, que recorta pesos negativos cuando no se permiten cortos y divide entre la suma total, de modo que **∑ wᵢ = 100%** exactamente, sin alterar la proporción relativa de la cartera. El dashboard muestra la suma de pesos como verificación en vivo.

## Dashboard

- Convergencia del fitness (mejor Sharpe y Sharpe promedio por generación).
- Distribución de activos del portafolio tangente.
- Frontera de Markowitz: nube de 1 500 carteras aleatorias, activos individuales, portafolio tangente y línea de mercado de capitales.
- Diversidad poblacional por generación.
- Métricas finales de riesgo/retorno y comparación contra la cartera equiponderada (1/N).
- Todos los parámetros del GA son editables y la simulación se puede re-ejecutar en caliente.
- Botón de modo claro/oscuro: respeta la preferencia del sistema en la primera visita y guarda la elección en `localStorage`.

## Uso local

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # build de producción
npm run lint
npm run fetch:prices   # regenera data/prices.csv desde Yahoo Finance
```

## Despliegue en Vercel

1. Importar el repositorio de GitHub en Vercel (framework detectado: Next.js).
2. Sin variables de entorno requeridas.
3. Cada push a `main` genera un despliegue de producción; cada PR, un preview.
