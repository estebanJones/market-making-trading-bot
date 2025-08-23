
import logger from "../../infrastructure/logger/logger.js";
import { ConstantesParametrage } from "../config/ConstantesParametrage.js";
import redisManager from "../../infrastructure/redis/redis-manager.js";
import type { ImbalanceVolumeControl } from "../dto/ImbalanceVolumeControl.interface.js";
import type { BinanceOrdersBidsAsks } from "../../infrastructure/binance/dto/BinanceOrdersBidsAsks.interface.js";
import type { Bid } from "../dto/bid.js";
import type { Ask } from "../dto/ask.js";
import type { OrderBookWall } from "../dto/OrderBookWall.interface.js";
import type { DetectWallsOptions } from "../dto/DetectWallsOptions.interface.js";
import type { CumulDepthDynamic } from "../dto/CumulDepthDynamic.interface.js";
import type { PotentialOrder } from "../../infrastructure/ascendex/dto/PotentialOrder.interface.js";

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

function getPotentialOrder(orderBook: BinanceOrdersBidsAsks): PotentialOrder {
    const bestBidPrice = orderBook.bids[0] ? parseFloat(orderBook.bids[0].price) : 0;
    const buyPrice = (bestBidPrice * (1 - ConstantesParametrage.SPREAD_OFFSET)).toFixed(2);

    const bestSellPrice = orderBook.asks[0] ? parseFloat(orderBook.asks[0].price) : 0;
    const sellPrice = (bestSellPrice * (1 + ConstantesParametrage.SPREAD_OFFSET)).toFixed(2);

    logger.info(`ℹ[SPREAD] Bid: ${bestBidPrice}, Ask: ${bestSellPrice}`);
    logger.info(`ℹMaking market: BUY @ ${buyPrice}, SELL @ ${sellPrice}`);

    return {
        bestBidPrice,
        bestSellPrice,
        buyPrice,
        sellPrice
    };
}

const depthAnalyzer = {
    imbalanceControleDominance,
    detectWalls,
    isLargeSpread,
    cumulDepthVolume,
    getPotentialOrder
}

export default depthAnalyzer;