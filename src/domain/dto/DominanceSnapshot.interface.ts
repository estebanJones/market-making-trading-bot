export interface DominanceSnapshot {
  windowMs: number;
  buyVol: number;
  sellVol: number;
  totalVol: number;
  buyPct: number;     // 0..100
  sellPct: number;    // 0..100
  label: "buy-dominant" | "sell-dominant" | "balanced";
}