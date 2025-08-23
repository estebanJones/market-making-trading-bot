import type { Trade } from "../../infrastructure/ascendex/dto/Trade.js";
import type { DominanceSnapshot } from "../dto/DominanceSnapshot.interface.js";
import type { SpreadDynamic } from "../dto/SpreadDynamic.interface.js";
import type { DistributionDynamic } from "../dto/DistributionDynamic.interface.js";
import logger from "../../infrastructure/logger/logger.js";
import redisManager from "../../infrastructure/redis/redis-manager.js";
import { TradeDominanceService } from "./service/dominance/TradeDominanceService.service.js";
import { TradeDistributionService } from "./service/distribution/TradeDistributionService.service.js";
/**
 * Vérifier de quel côté se trouve la majorité des transactions
 * Analyse si la majorité des transactions réelles sont côté buy ou sell.
 */

function trackDominance(trades: Trade[], dominanceService: TradeDominanceService): Promise<DominanceSnapshot> {
    const trade = trades[0] ? trades[0] : {} as Trade;
    dominanceService.trackDominance(trade);
    return dominanceService.snapshotFromRedis();
}

/**
 * Vérifier de quel côté se trouve la majorité des transactions
 * Gros volumes exécutés côté ask = acheteurs agressifs.
 * Gros volumes exécutés côté bid = vendeurs agressifs.
 * Les petits trades multiples ≠ les gros ordres isolés.
 */
function whalesDominanceAndAverageVolume(trades: Trade[], tradeDistributionService: TradeDistributionService): DistributionDynamic {
    const trade = trades[0] ? trades[0] : {} as Trade;
    tradeDistributionService.trackDistribution(trade);

    return tradeDistributionService.snapshot();
}

/**
 * Si la majorité des trades viennent en taker buy → momentum haussier.
 * Si c’est taker sell → momentum baissier.
 */
function takerSide() {

}


/**
 * Si les trades s’enchaînent très vite → marché actif et volatil.
 * Si les trades ralentissent → marché calme, spreads peuvent être ajustés plus serrés.
 */
function tradeFrequency() {

}

/**
 * Détection de transactions anormalement grosses exécutées d’un coup.
 * Liquidations (futures/DeFi).
 * Whales qui entrent/sortent du marché.
 * Signal fort d’un mouvement imminent.
 */
function blockTrades() {

}

/**
 * Quand un gros trade passe → voir combien de ticks le prix se déplace.
 * mesure la liquidité réelle. beaucoup de slippage, il vaut mieux élargir le spread pour ne pas être pris au piège
 */
function slippage() {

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

const tradeAnalyzer = {
    trackDominance,
    spreadDynamic,
    whalesDominanceAndAverageVolume
}
export default tradeAnalyzer;