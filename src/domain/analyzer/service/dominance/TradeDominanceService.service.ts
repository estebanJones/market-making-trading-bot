import redisManager from "../../../../infrastructure/redis/redis-manager.js";
import type { Trade } from "../../../../infrastructure/ascendex/dto/Trade.js";
import type { DominanceSnapshot } from "../../../dto/DominanceSnapshot.interface.js";
import type { TradeDominanceOptions } from "./TradeDominanceOptions.interface.js";

// ✅ Service principal de dominance de trades
/**
 * Vérifier de quel côté se trouve la majorité des transactions
 * Analyse si la majorité des transactions réelles sont côté buy ou sell.
 */
export class TradeDominanceService {
  // ✅ File (queue) en mémoire des trades récents (ordonnés par timestamp)
  private queue: Trade[] = [];
  // ✅ Compteurs cumulés dans la fenêtre courante (permet d'éviter de re-sommer la queue à chaque snapshot)
  private buyVol = 0;
  private sellVol = 0;

  // ✅ Paramètres configurables
  private readonly windowMs: number;
  private readonly dominanceThresholdPct: number;
  private readonly volDecimals: number;
  private readonly pctDecimals: number;

  // ✅ Paramètres Redis optionnels
  private readonly symbol: string;
  private readonly bucketSeconds: number;
  private readonly redisTtlSeconds: number;

  // ✅ Constructeur pour injecter options et dépendances
  constructor(opts: TradeDominanceOptions = {}) {
    // ✅ Définit la taille de la fenêtre (par défaut 15 secondes)
    this.windowMs = opts.windowMs ?? 15_000;
    // ✅ Définit le seuil de dominance (ex: >55% = dominant)
    this.dominanceThresholdPct = opts.dominanceThresholdPct ?? 55;
    // ✅ Décimales pour arrondir les volumes dans le snapshot
    this.volDecimals = opts.decimals?.volume ?? 6;
    // ✅ Décimales pour arrondir les pourcentages dans le snapshot
    this.pctDecimals = opts.decimals?.percent ?? 2;

    // ✅ Symbole pour les clés Redis (utile si tu suis plusieurs paires)
    this.symbol = (opts.symbol ?? "GENERIC").toUpperCase();
    // ✅ Granularité de l'agrégat Redis (1s par défaut)
    this.bucketSeconds = opts.bucketSeconds ?? 1;
    // ✅ Durée de vie des buckets Redis (2 minutes par défaut)
    this.redisTtlSeconds = opts.redisTtlSeconds ?? 120;
  }

  // ✅ Supprime de la file les trades qui sont sortis de la fenêtre temporelle
  private prune(nowMs = Date.now()): void {
    const firstTimestamp = this.queue[0]?.timestamp ? this.queue[0]?.timestamp : Date.now();
    // ✅ Tant que le 1er trade est trop ancien, on le retire et on met à jour les cumuls
    while (this.queue.length && (nowMs - firstTimestamp) > this.windowMs) {
      const old = this.queue.shift()!;                      // ✅ retire le plus ancien trade
      if (old.side === "buy") this.buyVol -= old.quantity;  // ✅ décrémente le cumul buy si besoin
      else this.sellVol -= old.quantity;                     // ✅ décrémente le cumul sell sinon
    }
  }

  // ✅ Ajoute un trade dans la fenêtre in-memory et agrège (optionnellement) dans Redis
  public async trackDominance(t: Trade, nowMs = Date.now()): Promise<void> {
    // ✅ Ajoute le trade à la file
    this.queue.push(t);
    // ✅ Met à jour les cumuls in-memory
    if (t.side === "buy") this.buyVol += t.quantity;
    else this.sellVol += t.quantity;

    // ✅ Éjecte les trades trop anciens hors fenêtre
    this.prune(nowMs);

    // ✅ Si un client Redis est fourni, on agrège dans un bucket par seconde
    if (redisManager) {
      // ✅ Calcule le timestamp du bucket (arrondi à la seconde)
      const bucketTs = Math.floor(t.timestamp / (this.bucketSeconds * 1000)) * (this.bucketSeconds * 1000);
      // ✅ Compose une clé Redis lisible et spécifique au symbole
      const key = `td:${this.symbol}:${bucketTs}`;
      // ✅ Choisit le champ selon le côté du trade
      const sideField = t.side === "buy" ? "buyVol" : "sellVol";

      // ✅ Incrémente en float le volume côté 'buy' ou 'sell'
      await redisManager.hIncrByFloat(key, sideField, t.quantity);
      // ✅ Comptabilise le nombre total de trades dans le bucket
      await redisManager.hIncrBy(key, "count", 1);
      // ✅ Applique un TTL pour éviter d'accumuler des données inutiles
      await redisManager.expire(key, this.redisTtlSeconds);
    }
  }

  // ✅ Retourne un snapshot de la dominance sur la fenêtre courante (depuis la mémoire)
  public snapshot(nowMs = Date.now()): DominanceSnapshot {
    // ✅ Assure la fraîcheur de la fenêtre avant calcul
    this.prune(nowMs);

    // ✅ Calcule le total de volume
    const total = this.buyVol + this.sellVol;
    // ✅ Évite la division par zéro ; calcule les pourcentages si total > 0
    const buyPct = total > 0 ? (this.buyVol / total) * 100 : 0;
    const sellPct = 100 - buyPct;

    // ✅ Détermine l'étiquette de dominance selon le seuil paramétré
    const label: DominanceSnapshot["label"] =
      buyPct > this.dominanceThresholdPct
        ? "buy-dominant"
        : sellPct > this.dominanceThresholdPct
        ? "sell-dominant"
        : "balanced";

    // ✅ Retourne un objet proprement arrondi pour lecture/logs
    return {
      windowMs: this.windowMs,
      buyVol: +this.buyVol.toFixed(this.volDecimals),
      sellVol: +this.sellVol.toFixed(this.volDecimals),
      totalVol: +total.toFixed(this.volDecimals),
      buyPct: +buyPct.toFixed(this.pctDecimals),
      sellPct: +sellPct.toFixed(this.pctDecimals),
      label
    };
  }

  // ✅ Calcule un snapshot à partir des agrégats Redis (si tu veux cross-check ou partager l'état)
  public async snapshotFromRedis(windowMs = this.windowMs, nowMs = Date.now()): Promise<DominanceSnapshot> {
    // ✅ Si pas de Redis, on renvoie le snapshot mémoire
    if (!redisManager) return this.snapshot(nowMs);

    // ✅ Détermine les bornes de buckets (par seconde) sur la fenêtre demandée
    const fromBucket = Math.floor((nowMs - windowMs) / 1000);
    const toBucket   = Math.floor(nowMs / 1000);

    // ✅ Initialise accumulateurs
    let buyVol = 0;
    let sellVol = 0;

    // ✅ Option simple : requêtes séquentielles (clair et suffisant au début)
    for (let b = fromBucket; b <= toBucket; b++) {
      const key = `td:${this.symbol}:${b * 1000}`;
      const row = await redisManager.hGetAll(key);            // ✅ récupère les champs du bucket
      if (!row || (row.buyVol === undefined && row.sellVol === undefined)) continue;
      buyVol  += parseFloat(row.buyVol  ?? "0");            // ✅ ajoute le volume buy du bucket
      sellVol += parseFloat(row.sellVol ?? "0");            // ✅ ajoute le volume sell du bucket
    }

    // ✅ Calcule total et pourcentages
    const total = buyVol + sellVol;
    const buyPct = total > 0 ? (buyVol / total) * 100 : 0;
    const sellPct = 100 - buyPct;

    // ✅ Détermine l'étiquette finale
    const label: DominanceSnapshot["label"] =
      buyPct > this.dominanceThresholdPct
        ? "buy-dominant"
        : sellPct > this.dominanceThresholdPct
        ? "sell-dominant"
        : "balanced";

    // ✅ Formate et renvoie le snapshot agrégé depuis Redis
    return {
      windowMs,
      buyVol: +buyVol.toFixed(this.volDecimals),
      sellVol: +sellVol.toFixed(this.volDecimals),
      totalVol: +total.toFixed(this.volDecimals),
      buyPct: +buyPct.toFixed(this.pctDecimals),
      sellPct: +sellPct.toFixed(this.pctDecimals),
      label
    };
  }

  // ✅ Réinitialise la fenêtre en mémoire (utile pour tests ou reset de stratégie)
  public reset(): void {
    this.queue = [];            // ✅ vide la file
    this.buyVol = 0;            // ✅ remet les compteurs à zéro
    this.sellVol = 0;           // ✅ idem
  }
}