import logger from "../../infrastructure/logger/logger.js";
import spoofingGuard from "./spoofing-guard.js";
import type { Wall } from "../../infrastructure/ascendex/dto/Wall.js";

async function checkWallAndSpoofingDetected(depth: any, minimalOrderQuantity: number): Promise<Map<string, Wall[]>> {
    const spoofingWall = await spoofingGuard.isSpoofingDetected(depth.bids, depth.asks);
    return spoofingWall
}

function checkVolatilitySufficient(prices1minForHours: any[], minimalVolatility: number, maximalVolatility: number): boolean {
    logger.info("Historique des prix sur 1 minute pour les dernières heures:" + prices1minForHours);
    if (!isVolatilitySufficient(prices1minForHours, minimalVolatility, maximalVolatility)) {
        return false;
    }
    return true;
}

function checkVolumeSufficient(volume: number, minimalVolume: number, maximalVolume: number): boolean {
    if (!isVolumeSufficient(volume, minimalVolume, maximalVolume)) {
        return false;
    }
    return true;
}


/**
 * Vérifie si le volume est suffisant pour une stratégie de trading
 * @param volume - Volume à vérifier
 * @param minimalVolume - Volume minimal requis
 * @param maximalVolume - Volume maximal autorisé
 * @returns true si le volume est suffisant, false sinon
 */
function isVolumeSufficient(volume: number, minimalVolume = 100_000, maximalVolume = 100_000_000): boolean {
    if (volume < minimalVolume) {
        logger.warning(`Volume insuffisant: ${volume} < ${minimalVolume}`);
        return false;
    }

    if (volume >= maximalVolume) {
        logger.warning(`Volume trop important: ${volume} < ${maximalVolume}`);
        return false;
    }
    logger.info(`Volume suffisant: ${volume}`);
    logger.info(`Volume entre ${minimalVolume} et ${maximalVolume}`);
    return true;
}

/**
 * Vérifie si la volatilité des prix est suffisante pour une stratégie de trading
 * @param pricesHistory - Historique des prix
 * @param minimalVolatility - Volatilité minimale requise
 * @param maximalVolatility - Volatilité maximale autorisée
 * @returns true si la volatilité est suffisante, false sinon
 */
function isVolatilitySufficient(pricesHistory: any[], minimalVolatility = 0.02, maximalVolatility = 0.05): boolean {
    // Calcule de la moyenne
    const ecartType = getEcartType(pricesHistory);
    if (ecartType <= minimalVolatility) {
        logger.warning(`Volatilité insuffisante: ${ecartType} < ${minimalVolatility}`);
        return false;
    }

    if (ecartType > maximalVolatility) {
        logger.warning(`Volatilité trop élévée: ${ecartType} > ${maximalVolatility}`);
        return false;
    }

    logger.info(`Volatilité suffisante: ${ecartType}`);
    logger.info(`Volatilité entre ${minimalVolatility} et ${maximalVolatility}`);
    return true;
}


/**
 * Calcule l'écart type d'un tableau de prix
 * @param prices - Tableau de prix
 * @returns L'écart type des prix
 */
function getEcartType(prices: any[]): number {
    const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
    const variance = prices.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / prices.length;
    const ecartType = Math.sqrt(variance);
    return ecartType;
}


const rules = {
    checkWallAndSpoofingDetected,
    checkVolatilitySufficient, 
    checkVolumeSufficient
};
export default rules;
