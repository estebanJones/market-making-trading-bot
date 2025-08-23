export interface DistributionDynamic {
  windowMs: number;

  // Volumes totaux par côté (agressif)
  buyVol: number;
  sellVol: number;
  totalVol: number;

  // Statistiques globales sur tailles (tous trades confondus)
  avgSize: number;
  medianSize: number;
  p90Size: number;
  p99Size: number;

  // Buckets sur TOUT le flux
  smallCount: number;
  smallVol: number;
  mediumCount: number;
  mediumVol: number;
  largeCount: number;
  largeVol: number;

  // Répartition par côté (volumes)
  bySide: {
    buy: { smallVol: number; mediumVol: number; largeVol: number; count: number };
    sell:{ smallVol: number; mediumVol: number; largeVol: number; count: number };
  };

  // Interprétations
  aggressorLabel: "buy-dominant" | "sell-dominant" | "balanced";
  participantLabel: "retail-dominated" | "whale-dominated" | "mixed";
}