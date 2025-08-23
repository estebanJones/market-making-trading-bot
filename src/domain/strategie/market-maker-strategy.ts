
import ascendexApi from "../../infrastructure/ascendex/ascendex-api.js";
import logger from "../../infrastructure/logger/logger.js";
import { ConstantesParametrage } from "../config/ConstantesParametrage.js";
import depthAnalyzer from "../analyzer/depth-analyzer.js";
import tradeAnalyzer from "../analyzer/trade-analyzer.js";
import spoofingGuard from "../rules/spoofing-guard.js";
import { TradeDominanceService } from "../analyzer/service/dominance/TradeDominanceService.service.js";
import type { SpoofingWall } from "../dto/SpoofingWall.js";
import type { PotentialOrder } from "../../infrastructure/ascendex/dto/PotentialOrder.interface.js";
import type { Trade } from "../../infrastructure/ascendex/dto/Trade.js";
import type { Wall } from "../../infrastructure/ascendex/dto/Wall.js";
import type { ImbalanceVolumeControl } from "../dto/ImbalanceVolumeControl.interface.js";
import type { BinanceOrdersBidsAsks } from "../../infrastructure/binance/dto/BinanceOrdersBidsAsks.interface.js";
import type { OrderBookWall } from "../dto/OrderBookWall.interface.js";
import type { SpreadDynamic } from "../dto/SpreadDynamic.interface.js";
import type { CumulDepthDynamic } from "../dto/CumulDepthDynamic.interface.js";
import type { DominanceSnapshot } from "../dto/DominanceSnapshot.interface.js";
import { TradeDistributionService } from "../analyzer/service/distribution/TradeDistributionService.service.js";
import type { DistributionDynamic } from "../dto/DistributionDynamic.interface.js";


let recentTrades: any[] = [];
let potentialOrdersWithSpread: PotentialOrder;
let imbalanceVolumeControl: ImbalanceVolumeControl;
let bidWall: OrderBookWall[] = [];
let askWall: OrderBookWall[] = [];
let spoofing: Map<string, Wall[]>;
let isLargeSpread: boolean;
let spreadDynamic: SpreadDynamic;
let cumulDepthDynamic: CumulDepthDynamic[];
let dominanceSnapshot: DominanceSnapshot;
let distributionDynamic: DistributionDynamic;


const dominanceService: TradeDominanceService = new TradeDominanceService({
  windowMs: 15_000,
  symbol: "ETHUSDT",
  bucketSeconds: 1,
  redisTtlSeconds: 120
});

const tradeDistributionService: TradeDistributionService = new TradeDistributionService({ windowMs: 60_000 });

async function handleDepth(binanceOrdersBidsAsks: BinanceOrdersBidsAsks | null): Promise<void> {
    //logger.debug(`Order book reçu: ${JSON.stringify(binanceOrdersBidsAsks)}`);
    if (binanceOrdersBidsAsks) {
        potentialOrdersWithSpread = depthAnalyzer.getPotentialOrder(binanceOrdersBidsAsks);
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
    spreadDynamic = await tradeAnalyzer.spreadDynamic(potentialOrdersWithSpread.bestBidPrice, potentialOrdersWithSpread.bestSellPrice);
    dominanceSnapshot = await tradeAnalyzer.trackDominance(trades, dominanceService);
    distributionDynamic = await tradeAnalyzer.whalesDominanceAndAverageVolume(trades, tradeDistributionService);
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



const marketMakerStrategy = { handleDepth, handleTrades, handleUserData };
export default marketMakerStrategy;