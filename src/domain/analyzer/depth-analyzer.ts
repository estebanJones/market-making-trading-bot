
import logger from "../../infrastructure/logger/logger.js";
import { ConstantesParametrage } from "../config/ConstantesParametrage.js";
import redisManager from "../../infrastructure/redis/redis-manager.js";
import type { ImbalanceVolumeControl } from "../dto/ImbalanceVolumeControl.interface.js";
import type { BinanceOrdersBidsAsks } from "../../infrastructure/binance/dto/BinanceOrdersBidsAsks.interface.js";
import type { Bid } from "../dto/bid.js";
import type { Ask } from "../dto/ask.js";
import type { OrderBookWall } from "../dto/OrderBookWall.interface.js";
import type { DetectWallsOptions } from "../dto/DetectWallsOptions.interface.js";
import type { SpreadDynamic } from "../dto/SpreadDynamic.interface.js";
import type { CumulDepthDynamic } from "../dto/CumulDepthDynamic.interface.js";

/**
 * Déséquilibre entre bids (acheteurs) et asks (vendeurs)
 * Compare le volume cumulé côté achat (bids) et côté vente (asks).
 */
function imbalanceControleDominance(ordersBidsAsks: BinanceOrdersBidsAsks): ImbalanceVolumeControl {
    const buyVol = ordersBidsAsks.bids.reduce((a, t) => a + parseFloat(t.quantity), 0);
    const sellVol = ordersBidsAsks.asks.reduce((a, t) => a + parseFloat(t.quantity), 0);

    const imbalance = (buyVol - sellVol) / (buyVol + sellVol);

    let imbalanceControl: ImbalanceVolumeControl = { isBuyDominance: false, isSellDominance: false, isEqualDominance: false, imbalance };
    if (imbalance > 0) {
        imbalanceControl.isBuyDominance = true;
        logger.info(`imbalance > 0: Dominance acheteuse: ${imbalance}`);
    }

    if (imbalance < 0) {
        imbalanceControl.isSellDominance = true;
        logger.info(`imbalance < 0: Dominance vendeuse: ${imbalance}`);
    }

    if (imbalance == 0) {
        imbalanceControl.isEqualDominance = true;
        logger.info(`imbalance < 0: Dominance vendeuse: ${imbalance}`);
    }
    /**
     * Résultat > 0 → dominance acheteuse,
     * Résultat < 0 → dominance vendeuse.
     */
    logger.info(`ImbalanceControl: ${JSON.stringify(imbalanceControl)}`);

    return imbalanceControl;
}

/**
 * Un spread étroit → marché compétitif, souvent équilibré.
 * Un spread large → moins de liquidité immédiate, tendance plus fragile.
 * Si le spread s’élargit soudainement côté ask → vendeurs hésitent à vendre (pression acheteuse).
 * Si le spread s’élargit côté bid → acheteurs se retirent (pression vendeuse).
 */
async function spreadDynamic(
    bestBid: number,
    bestAsk: number
): Promise<SpreadDynamic> {
    const spread = bestAsk - bestBid;
    let previousSpread = await redisManager.getKeyValue("spread");
    const spreadDynamic: SpreadDynamic = { buyPreasure: false, sellPreasure: false, hesitation: false };
    // Évolution du spread
    if (previousSpread !== null) {
        if (spread > parseFloat(previousSpread)) {
            // Spread s’élargit → on regarde le côté
            const askChange = bestAsk - (bestBid + parseFloat(previousSpread));

            if (askChange > 0) {
                spreadDynamic.buyPreasure = true;
                logger.info(
                    " | 📈 Spread s’élargit côté ASK → vendeurs hésitent → pression acheteuse.");

            } else {
                spreadDynamic.sellPreasure = true;
                logger.info(
                    " | 📉 Spread s’élargit côté BID → acheteurs se retirent → pression vendeuse.");

            }
        } else if (spread < parseFloat(previousSpread)) {
            spreadDynamic.hesitation = true;
            logger.info(" | 🔄 Spread se resserre → compétition accrue, arbitrage.");
        }
    };
    return spreadDynamic;
}

function isLargeSpread(bestBid: number, bestAsk: number) {
    const spread = bestAsk - bestBid;
    redisManager.setKeyValue("spread", spread.toString());
    // Niveau absolu du spread
    if (spread < bestBid * ConstantesParametrage.SPREAD_TOLERANCE) {
        logger.info("🔹 Spread étroit → marché compétitif, équilibré");
        return false;
    } else {
        logger.info("⚠️ Spread large → liquidité faible, tendance fragile");
        return true;
    }
}


/**
 * Regarder le volume disponible à +/- 0.5%, 1%, 2% du prix actuel.
 * Si le carnet est plus chargé en profondeur côté bid → support potentiel.
 * S’il est plus chargé côté ask → résistance plus forte.
 */
function cumulDepthVolume(
    bestBid: number,
    bestAsk: number,
    bids: Bid[],
    asks: Ask[]
): CumulDepthDynamic[] {
    const midPrice = (bestBid + bestAsk) / 2;

    // Profondeurs en %
    const ranges = ConstantesParametrage.PERCENT_CONTROL_VOLUME_TRADE; // 0.5%, 1%, 2%

    const cumulDepthVolume: CumulDepthDynamic[] = [];
    ranges.map((r) => {
        const lower = midPrice * (1 - r);
        const upper = midPrice * (1 + r);

        // Volume cumulé côté BID dans [lower, midPrice]
        const bidVol = bids
            .filter(bid => parseFloat(bid.price) >= lower && parseFloat(bid.price) <= midPrice)
            .reduce((sum, bid) => sum + parseFloat(bid.quantity), 0);

        // Volume cumulé côté ASK dans [midPrice, upper]
        const askVol = asks
            .filter(ask => parseFloat(ask.price) <= upper && parseFloat(ask.price) >= midPrice)
            .reduce((sum, ask) => sum + parseFloat(ask.quantity), 0);

        cumulDepthVolume.push({
            range: `${(r * 100).toFixed(1)}%`,
            bidVolume: bidVol,
            askVolume: askVol,
            buyPreasure: bidVol > askVol,
            sellPreasure: bidVol < askVol,
            hesitation: bidVol == askVol
        });
    });
    logger.info("Résultat d'analyse des cumuls de volume: " + JSON.stringify(cumulDepthVolume))
    return cumulDepthVolume;
}

/**
 * Parfois de petits ordres visibles se rechargent automatiquement après exécution → signe d’une main forte cachée (iceberg order).
 * Détection : un petit ordre (par ex. 10 BTC) reste toujours là, malgré qu’il soit partiellement mangé plusieurs fois.
 */
function icebergOrderAndAnomalies() {

}

/**
 * Détecte les murs de liquidité dans un order book AscendEX
 * @param side - Liste des bids ou asks : [ [ 'prix', 'quantité' ], ... ]
 * @param options - Options pour ajuster les critères de détection
 * @returns Liste des murs détectés : [ { price, volume, timestamp } ]
 */
function detectWalls(
    orders: Bid[] | Ask[],
    { multiplier = 5, minimalOrderQuantity = 10 }: DetectWallsOptions = {}
): OrderBookWall[] {
    // logger.debug(`Détection des murs pour les ordres: ${JSON.stringify(orders)}`);

    if (!orders) {
        logger.error("Aucun ordres fournient pour la détection des murs.");
        return [];
    }

    const volumes = orders.map(order => parseFloat(order.quantity));
    const median =
        [...volumes].sort((a, b) => a - b)[Math.floor(volumes.length / 2)] || 0;

    const walls = orders
        .filter((order) => {
            const volume = parseFloat(order.quantity);
            // logger.debug(
            //     `Prix: ${order.price}, Volume: ${volume}, Médiane: ${median}, Multiplicateur: ${multiplier}`
            // );
            return volume >= Math.max(minimalOrderQuantity, median * multiplier);
        })
        .map((order) => ({
            price: parseFloat(order.price),
            volume: parseFloat(order.quantity),
            timestamp: order.timestamp ?? Date.now(), // Ajout du timestamp si disponible
        }));

    return walls;
}

const depthAnalyzer = {
    imbalanceControleDominance,
    detectWalls,
    isLargeSpread,
    spreadDynamic,
    cumulDepthVolume
}

export default depthAnalyzer;