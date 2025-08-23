export interface TradeDistributionOptions {
  windowMs?: number;               // fenêtre roulante (ms), ex 60_000
  dominanceThresholdPct?: number;  // seuil pour label dominant, ex 55 (%)
  smallPct?: number;               // borne small = < p50 (médiane)
  largePct?: number;               // borne large = >= p90 par défaut
  volumeDecimals?: number;         // arrondi des volumes
  sizeDecimals?: number;           // arrondi des tailles
}