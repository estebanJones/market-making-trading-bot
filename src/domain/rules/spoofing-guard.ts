import logger from "../../infrastructure/logger/logger.js";
import redisManager from "../../infrastructure/redis/redis-manager.js";

import type { Wall } from "../../infrastructure/ascendex/dto/Wall.js";
import type { OrderBookWall } from "../dto/OrderBookWall.interface.js";
import { ConstantesParametrage } from "../config/ConstantesParametrage.js";
import type { Bid } from "../dto/bid.js";
import type { Ask } from "../dto/ask.js";

function detectSpoofing(order: Bid | Ask, currentPrice: number, medianOrderSize: number): string {
  const now = Date.now();

  const rules = {
    bigOrder: parseFloat(order.quantity) >= medianOrderSize * 10,
    nearPrice: Math.abs(parseFloat(order.price) - currentPrice) <= currentPrice * 0.005,
    shortLife: (now - order.timestamp) / 1000 < 5,
    //cancelledWithoutExec: order.cancelled && order.executedVolume === 0,
  };

  // Spoofing confirmé
//   if (rules.bigOrder && rules.shortLife && rules.cancelledWithoutExec) {
//     return "spoofing_confirmed";
//   }

  // Spoofing suspect
  const score = Object.values(rules).filter(Boolean).length;
  if (score >= 2) {
    return "spoofing_suspected";
  }

  return "clean";
}

/**
 * Détecte les murs de liquidité et le spoofing dans l'order book
 * @param depth - Order book contenant les bids et asks
 * @param minimalVolume - Volume minimal requis pour détecter un mur
 * @returns Un objet indiquant si des murs de liquidité ou du spoofing ont été détectés
 */
async function isSpoofingDetected(bidWall: OrderBookWall[], askWall: OrderBookWall[]): Promise<Map<string, Wall[]>> {
    const spoofing = new Map<string, Wall[]>();
    if (bidWall.length !== 0) {
        const walls: Wall[] = await saveCachedWall("bidWall", bidWall, ConstantesParametrage.SPOOFING_MAX_LIFETIME);
        spoofing.set("spoofingBidWall", walls);
    }
    if (askWall.length !== 0) {
        const walls: Wall[] = await saveCachedWall("askWall", askWall, ConstantesParametrage.SPOOFING_MAX_LIFETIME);
        spoofing.set("spoofingAskWall", walls);
    }
    logger.info("Spoofing: " + JSON.stringify(spoofing));
    return spoofing;
}


/**
 * Si un Wall existe en cache et que ça durée de vie est supérieur à 5 secondes
 * Alors 
 * @param sideWall 
 * @param wall 
 * @param wallDuration 
 * @returns è_
 */
async function saveCachedWall(sideWall: string, wall: Wall[], spoofingMaxDuration: number): Promise<Wall[]> {
    const spoofingWall = [];
    for (const w of wall) {
        const key = `${sideWall}_${w.price}_${w.volume}`;
        logger.info(`Checking spoofing for key ${key} with wall: ${JSON.stringify(wall)}`);
        const isKeyExist = await redisManager.isKeyExist(key);
        if (isKeyExist) {
            const wallData = await redisManager.getKeyObject(key);
            const lifetime = (Date.now() - wallData.timestamp) / 1000; // en secondes
            if (lifetime < spoofingMaxDuration) { // 5 seconds
                logger.warning(`Spoofing detecté key ${key}, wall: ${JSON.stringify(wallData)}`);
                spoofingWall.push(wallData);
            }
        } else {
            await redisManager.setKeyObject(key, w);
            logger.info(`Set wall pour la clé ${key}`);
        }
    }
    return spoofingWall;
}


const spoofingGuard = {
    isSpoofingDetected
};
export default spoofingGuard;