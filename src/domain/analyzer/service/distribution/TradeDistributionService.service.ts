import type { Trade } from "../../../../infrastructure/ascendex/dto/Trade.js";
import type { TradeDistributionOptions } from "./TradeDistributionOptions.interface.js";
import type { DistributionDynamic } from "../../../dto/DistributionDynamic.interface.js";


export class TradeDistributionService {
  private windowMs: number;
  private dominanceThresholdPct: number;
  private smallPct: number;  // p50
  private largePct: number;  // p90
  private volDec: number;
  private sizeDec: number;

  private recentTrades: Trade[] = [];    // file des trades récents
  private buyVol = 0;
  private sellVol = 0;

  constructor(opts: TradeDistributionOptions = {}) {
    this.windowMs = opts.windowMs ?? 60_000;
    this.dominanceThresholdPct = opts.dominanceThresholdPct ?? 55;
    this.smallPct = opts.smallPct ?? 50; // médiane
    this.largePct = opts.largePct ?? 90; // p90
    this.volDec = opts.volumeDecimals ?? 6;
    this.sizeDec = opts.sizeDecimals ?? 6;
  }

  private prune(now = Date.now()) {
    const recentDate = this.recentTrades[0]?.timestamp ? this.recentTrades[0].timestamp : Date.now();
    while (this.recentTrades.length && (now - recentDate) > this.windowMs) {
      const old = this.recentTrades.shift()!;
      if (old.side === "buy") this.buyVol -= old.quantity;
      else this.sellVol -= old.quantity;
    }
  }

  public trackDistribution(trade: Trade, now = Date.now()) {
    this.recentTrades.push(trade);
    if (trade.side === "buy") this.buyVol += trade.quantity;
    else this.sellVol += trade.quantity;
    this.prune(now);
  }

  private percentile(sortedSizes: number[], p: number): number {
    if (sortedSizes.length === 0) return 0;
    const idx = Math.min(sortedSizes.length - 1, Math.max(0, Math.floor((p / 100) * sortedSizes.length)));
    return sortedSizes[idx] ? sortedSizes[idx] : 0;
  }

  public snapshot(now = Date.now()): DistributionDynamic {
    this.prune(now);

    const totalVol = this.buyVol + this.sellVol;
    const sizes = this.recentTrades.map(t => t.quantity).slice().sort((a,b)=>a-b);

    const median = this.percentile(sizes, this.smallPct);
    const p90    = this.percentile(sizes, this.largePct);
    const p99    = this.percentile(sizes, 99);

    const avg = sizes.length ? (sizes.reduce((a,b)=>a+b,0) / sizes.length) : 0;

    // Bucketing global small/medium/large basé sur médiane/p90 courants
    let smallCount=0, smallVol=0, mediumCount=0, mediumVol=0, largeCount=0, largeVol=0;

    // Bucketing par côté (volumes)
    let buySmallVol=0, buyMediumVol=0, buyLargeVol=0, buyCount=0;
    let sellSmallVol=0, sellMediumVol=0, sellLargeVol=0, sellCount=0;

    for (const t of this.recentTrades) {
      const isSmall = t.quantity < Math.max(median, 1e-12);
      const isLarge = t.quantity >= Math.max(p90, 1e-12);
      const isMedium = !isSmall && !isLarge;

      if (isSmall) { smallCount++; smallVol += t.quantity; }
      else if (isLarge) { largeCount++; largeVol += t.quantity; }
      else { mediumCount++; mediumVol += t.quantity; }

      if (t.side === "buy") {
        buyCount++;
        if (isSmall) buySmallVol += t.quantity;
        else if (isLarge) buyLargeVol += t.quantity;
        else buyMediumVol += t.quantity;
      } else {
        sellCount++;
        if (isSmall) sellSmallVol += t.quantity;
        else if (isLarge) sellLargeVol += t.quantity;
        else sellMediumVol += t.quantity;
      }
    }

    // Dominance côté agressif
    const buyPct = totalVol > 0 ? (this.buyVol / totalVol) * 100 : 0;
    const sellPct = 100 - buyPct;
    const aggressorLabel =
      buyPct > this.dominanceThresholdPct ? "buy-dominant" :
      sellPct > this.dominanceThresholdPct ? "sell-dominant" : "balanced";

    // Retail vs Whales : si la part de largeVol est élevée → whales
    const largeShare = totalVol > 0 ? (largeVol / totalVol) * 100 : 0;
    const participantLabel =
      largeShare >= 60 ? "whale-dominated" :
      largeShare <= 30 ? "retail-dominated" : "mixed";

    const round = (x: number, d: number) => +x.toFixed(d);

    return {
      windowMs: this.windowMs,
      buyVol: round(this.buyVol, this.volDec),
      sellVol: round(this.sellVol, this.volDec),
      totalVol: round(totalVol, this.volDec),

      avgSize: round(avg, this.sizeDec),
      medianSize: round(median, this.sizeDec),
      p90Size: round(p90, this.sizeDec),
      p99Size: round(p99, this.sizeDec),

      smallCount,
      smallVol: round(smallVol, this.volDec),
      mediumCount,
      mediumVol: round(mediumVol, this.volDec),
      largeCount,
      largeVol: round(largeVol, this.volDec),

      bySide: {
        buy: {
          smallVol: round(buySmallVol, this.volDec),
          mediumVol: round(buyMediumVol, this.volDec),
          largeVol: round(buyLargeVol, this.volDec),
          count: buyCount
        },
        sell: {
          smallVol: round(sellSmallVol, this.volDec),
          mediumVol: round(sellMediumVol, this.volDec),
          largeVol: round(sellLargeVol, this.volDec),
          count: sellCount
        }
      },

      aggressorLabel,
      participantLabel
    };
  }
}