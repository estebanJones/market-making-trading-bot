
import ascendexApi from "../../infrastructure/ascendex/ascendex-api.js";
import logger from "../../infrastructure/logger/logger.js";
import { ConstantesParametrage } from "../config/ConstantesParametrage.js";
import depthAnalyzer from "../analyzer/depth-analyzer.js";
import spoofingGuard from "../rules/spoofing-guard.js";
import type { SpoofingWall } from "../dto/SpoofingWall.js";
import type { PotentialOrder } from "../../infrastructure/ascendex/dto/PotentialOrder.interface.js";
import type { Trade } from "../../infrastructure/ascendex/dto/Trade.js";
import type { Wall } from "../../infrastructure/ascendex/dto/Wall.js";
import type { ImbalanceVolumeControl } from "../dto/ImbalanceVolumeControl.interface.js";
import type { BinanceOrdersBidsAsks } from "../../infrastructure/binance/dto/BinanceOrdersBidsAsks.interface.js";
import type { OrderBookWall } from "../dto/OrderBookWall.interface.js";
import type { SpreadDynamic } from "../dto/SpreadDynamic.interface.js";
import type { CumulDepthDynamic } from "../dto/CumulDepthDynamic.interface.js";

let recentTrades: any[] = [];
let potentialOrdersWithSpread: PotentialOrder;
let imbalanceVolumeControl: ImbalanceVolumeControl;
let bidWall: OrderBookWall[] = [];
let askWall: OrderBookWall[] = [];
let spoofing: Map<string, Wall[]>;
let isLargeSpread: boolean;
let spreadDynamic: SpreadDynamic;
let cumulDepthDynamic: CumulDepthDynamic[];

async function handleDepth(binanceOrdersBidsAsks: BinanceOrdersBidsAsks | null): Promise<void> {
    //logger.debug(`Order book reçu: ${JSON.stringify(binanceOrdersBidsAsks)}`);
    if (binanceOrdersBidsAsks) {
        potentialOrdersWithSpread = getPotentialOrder(binanceOrdersBidsAsks);
        logger.data('')
        imbalanceVolumeControl = depthAnalyzer.imbalanceControleDominance(binanceOrdersBidsAsks);
        bidWall = depthAnalyzer.detectWalls(binanceOrdersBidsAsks.bids);
        askWall = depthAnalyzer.detectWalls(binanceOrdersBidsAsks.asks);
        isLargeSpread = depthAnalyzer.isLargeSpread(potentialOrdersWithSpread.bestBidPrice, potentialOrdersWithSpread.bestSellPrice);
        cumulDepthDynamic = depthAnalyzer.cumulDepthVolume(
            potentialOrdersWithSpread.bestBidPrice,
            potentialOrdersWithSpread.bestSellPrice,
            binanceOrdersBidsAsks.bids,
            binanceOrdersBidsAsks.asks
        )
        // Option : cancel previous orders (à implémenter)
    }
}

async function handleTrades(trades: Trade[], symbol: string): Promise<void> {
    logger.debug(`Trades reçus: ${JSON.stringify(trades)}`);
    if (!trades || trades.length === 0) {
        logger.warning("Aucun trade trouvé dans le message");
        return;
    }
    spoofing = await spoofingGuard.isSpoofingDetected(bidWall, askWall);
    spreadDynamic = await depthAnalyzer.spreadDynamic(potentialOrdersWithSpread.bestBidPrice, potentialOrdersWithSpread.bestSellPrice);
    // recentTrades = tradeMapper.filterTrade(recentTrades, trades, ConstantesParametrage.TRADE_LOOKBACK_MS);
    // logger.debug("recentTrades " + JSON.stringify(recentTrades))
    // const imbalance = calculsUtils.getImbalance(recentTrades);
    // const wall = {} as SpoofingWall; // await rules.isWallAndSpoofingDetected(recentTrades, imbalance);
    // await maybePlaceOrder(wall, imbalance, symbol, ConstantesParametrage.BUY, ConstantesParametrage.ORDER_SIZE);
}

async function handleUserData(orderStatus: string): Promise<void> {
    if (orderStatus === "CANCELED") {
        const wall = bidWall;
        const wallTimestamp = 0;
        if (wall && Date.now() - wallTimestamp < 5000) {
            console.log("🚨 Spoofing détecté ! Ordre annulé trop vite :", wall);
        }
    }
}

// 3️⃣ Action commune
async function maybePlaceOrder(
    wall: SpoofingWall,
    imbalance: number,
    symbol: string,
    side: string,
    size: number
): Promise<void> {
    if (wall.isBidWallSpoofingDetected && imbalance > imbalance) {
        const price = wall.bidPrice ? wall.bidPrice : 0;
        const entryPrice = (price + 0.01).toFixed(2);
        await ascendexApi.placeLimitOrder(symbol, side, entryPrice, size);
        wall.isBidWallSpoofingDetected = false; // éviter de re-spammer
    }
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

const marketMakerStrategy = { handleDepth, handleTrades, handleUserData };
export default marketMakerStrategy;