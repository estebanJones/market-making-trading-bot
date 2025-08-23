// ✅ Options de configuration du service
export interface TradeDominanceOptions {
  windowMs?: number;                 // taille de la fenêtre roulante (par défaut 15s)
  //redis?: MinimalRedis | null;       // client Redis optionnel (si fourni, on agrège aussi côté Redis)
  symbol?: string;                   // symbole (ex: "ETHUSDT") pour les clés Redis
  bucketSeconds?: number;            // granularité d'agrégat Redis (par défaut 1 seconde)
  redisTtlSeconds?: number;          // TTL des buckets Redis (ex: 120s)
  dominanceThresholdPct?: number;    // seuil pour dire "dominant" (par défaut 55%)
  decimals?: {                       // arrondis pour l'affichage/retour
    volume?: number;                 // décimales volumes (par défaut 6)
    percent?: number;                // décimales pourcentages (par défaut 2)
  };
}