# Informe de desarrollo — Evolución de Carteras (Frontera de Markowitz)

## 1. Objetivo

Encontrar la asignación óptima de capital entre activos del NASDAQ-100 mediante un algoritmo genético que maximiza el Índice de Sharpe, aproximando así el portafolio tangente de la frontera eficiente de Markowitz.

## 2. Entorno y arquitectura técnica

- **Framework**: Next.js 15 (App Router) con TypeScript. El cálculo del modelo de mercado ocurre en el servidor (`/api/market`) y el motor evolutivo se ejecuta en el cliente, lo que permite re-ejecutar simulaciones interactivamente sin costo de servidor.
- **Despliegue**: Vercel con integración continua conectada a GitHub (preview por PR, producción por `main`).
- **Fuente de datos**: API pública de Yahoo Finance (`/v8/finance/chart`), 3 años de precios de cierre **ajustado** con frecuencia diaria para 20 activos del NASDAQ-100. Ante fallo de la API se usa el respaldo `data/prices.csv` (753 fechas × 20 activos), y el dashboard indica explícitamente qué fuente se está usando.
- **Universo de activos**: AAPL, MSFT, NVDA, AMZN, GOOGL, META, TSLA, AVGO, COST, PEP, ADBE, CSCO, AMD, NFLX, INTC, QCOM, TXN, AMGN, SBUX, BKNG.

## 3. Modelo financiero

1. **Retornos logarítmicos diarios**: `r_{t,i} = ln(P_{t,i} / P_{t-1,i})`, preferidos por su aditividad temporal.
2. **Anualización**: `μ_i = media_t(r_{t,i}) · 252`.
3. **Matriz de varianzas–covarianzas**: estimador muestral insesgado (`n − 1`) escalado por 252.
4. **Métricas de cartera**: `μ_p = wᵀμ`, `σ_p = √(wᵀΣw)`.
5. **Función de aptitud**: `Sharpe = (μ_p − r_f) / σ_p`, con `r_f = 4%` anual por defecto (editable).

Maximizar el Sharpe equivale a buscar la recta de máxima pendiente desde `r_f` tangente a la frontera eficiente: el **portafolio tangente**.

## 4. Diseño del motor evolutivo

- **Codificación**: cromosoma real `w = (w₁,…,wₙ)`, cada gen es el porcentaje de capital en un activo.
- **Población inicial**: 100 individuos generados estocásticamente mediante `-ln(1-u)` normalizado, equivalente a un muestreo Dirichlet(1,…,1); cubre uniformemente el símplex de carteras.
- **Selección por torneo**: se toman `k = 3` individuos al azar y se elige el de mayor Sharpe. Presión selectiva moderada que preserva diversidad frente a la selección proporcional.
- **Cruce aritmético**: `hijo₁ = α·p₁ + (1−α)·p₂`, `hijo₂ = (1−α)·p₁ + α·p₂`, con `α ~ U(0,1)` y probabilidad de cruce 0.9. Al ser una combinación convexa de dos carteras válidas, el resultado ya suma 100%.
- **Mutación gaussiana**: cada gen se perturba con probabilidad 0.15 usando ruido `N(0, 0.1²)` (transformada de Box–Muller). Es la operación que puede romper la restricción presupuestaria y la que motiva la normalización.
- **Elitismo**: los 2 mejores individuos pasan intactos, garantizando que el mejor Sharpe sea monótono no decreciente.
- **Criterio de parada**: 500 generaciones.
- **Reproducibilidad**: PRNG determinista (mulberry32) con semilla configurable; la misma semilla produce exactamente la misma corrida.

## 5. Marco de viabilidad material

La función `normalize(w)` se aplica después de toda operación evolutiva:

1. Si no se permiten posiciones cortas, recorta los pesos negativos a 0.
2. Divide cada peso entre la suma total, preservando las proporciones relativas.
3. Si la suma es degenerada (≈ 0 o no finita), devuelve la cartera equiponderada.

Así, todo individuo evaluado cumple `∑ wᵢ = 100%`. El dashboard muestra la suma de pesos del mejor individuo como verificación en vivo. Existe además un modo opcional de posiciones cortas (pesos negativos permitidos, suma normalizada igualmente a 100%).

## 6. Resultados y análisis

El dashboard reporta, para cada corrida:

- **Curva de convergencia**: el mejor Sharpe crece rápidamente en las primeras ~50 generaciones y se estabiliza mucho antes de la generación 500; el Sharpe promedio de la población converge hacia el mejor, señal de convergencia poblacional.
- **Distribución de activos**: la cartera óptima concentra capital en los activos con mejor relación retorno/riesgo y en aquellos con baja correlación, que aportan diversificación.
- **Frontera de Markowitz**: la nube de 1 500 carteras aleatorias queda dominada por el portafolio tangente, que se ubica en el borde superior izquierdo; la línea de mercado de capitales trazada desde `r_f` es tangente a esa nube.
- **Diversidad poblacional**: decrece con las generaciones, consistente con la convergencia; la mutación evita el colapso total.
- **Comparación 1/N**: el portafolio evolucionado supera consistentemente en Sharpe a la cartera equiponderada, que sirve como referencia ingenua.

Los valores numéricos exactos dependen de la ventana de datos descargada y de la semilla; el dashboard indica el rango de fechas y la fuente usada en cada ejecución.

## 7. Limitaciones y trabajo futuro

- El modelo asume estacionariedad de retornos y covarianzas (estimación histórica sin ponderación temporal ni modelos GARCH).
- No se consideran costos de transacción, impuestos ni restricciones de liquidez.
- Posibles extensiones: optimización multiobjetivo (NSGA-II) para trazar la frontera completa en lugar de un único punto tangente, restricciones de peso máximo por activo o sector, y rebalanceo con validación fuera de muestra (walk-forward).

## 8. Entregables

- Código fuente documentado en GitHub.
- Despliegue funcional en Vercel.
- Dashboard interactivo con convergencia, distribución de activos, frontera y métricas de riesgo.
- Este informe de desarrollo.
