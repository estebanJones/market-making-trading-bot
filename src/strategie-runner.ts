import marketMakerStrategy from "./domain/strategie/market-maker-strategy.js";
import ascendexWebsocket from "./infrastructure/ascendex/ascendex-websocket-service.js";
import logger from "./infrastructure/logger/logger.js";
import binanceWebsocket from "./infrastructure/binance/binance-websocket-service.js";
import orderBookDataMapper from "./infrastructure/ascendex/mapper/orderbook-data-mapper.js";
import tradeMapper from "./infrastructure/ascendex/mapper/trade-mapper.js";
import ascendexApi from "./infrastructure/ascendex/ascendex-api.js";
import binanceApi from "./infrastructure/binance/binance-api.js";
import rules from "./domain/rules/rules.js";
import { ConstantesParametrage } from "./domain/config/ConstantesParametrage.js";
import type { BinanceOrdersBidsAsks } from "./infrastructure/binance/dto/BinanceOrdersBidsAsks.interface.js";

async function runStrategyAscendex(symbol: string): Promise<any> {
  logger.startup(`Plateforme: Ascendex /Lancement de la stratégie de market making pour ${symbol}...`);
  const ws = await ascendexWebsocket.openTradesAndOrderBookLevel2(symbol);
  ws.on("message", async (raw: any) => {
    const msg = JSON.parse(raw);
    if (msg.m.startsWith('depth')) {
      const orderBook = orderBookDataMapper.mapCloserBidsAsks(msg);
      marketMakerStrategy.handleDepth(orderBook);
    }
    if (msg.m.startsWith('trades')) {
      const trades = tradeMapper.mapAscendexTrade(msg);
      marketMakerStrategy.handleTrades(trades, symbol);
    }

  });

  return ws;
}

async function runStrategyBinance(symbol: string): Promise<any> {
  logger.startup(`Plateforme: Binance / Lancement de la stratégie de market making pour ${symbol}...`);
  const ws = await binanceWebsocket.openOrderBook(symbol);
  ws.on("message", (raw: any) => {
    const msg = JSON.parse(raw);
    const m = msg.data ? msg.data : msg;
    const stream = msg.stream || ''; ""

    // Depth
    if (stream.endsWith('@depth20@100ms') || m.bids) {
      const binanceOrdersBidsAsks: BinanceOrdersBidsAsks | null = orderBookDataMapper.mapCloserBidsAsks(msg);
      marketMakerStrategy.handleDepth(binanceOrdersBidsAsks);
    }
    /*
      Corrélation Depth → Trades
      Un gros mur d’achat suivi de trades réels à la hausse → valide la pression acheteuse réelle.
      Si un mur disparaît avant les trades → probable spoofing/manipulation.
    */

    // Trades
    if (stream.endsWith('@trade') || m.e === 'trade') {
      logger.debug("BINANCE@trade " + JSON.stringify(m));
      const trades = tradeMapper.mapBinanceTrade([m]);
      marketMakerStrategy.handleTrades(trades, symbol);
    }
  });

  const listenKey = await binanceApi.getUsersDataStream();
  const userWebsocket = await binanceWebsocket.openUserStream(listenKey);
  
  userWebsocket.on("message", (raw: any) => {
    const event = JSON.parse(raw);
    if (event.e === "executionReport") {
      const status = event.X; // état de l’ordre
      const orderId = event.i;

      marketMakerStrategy.handleUserData(status); 
    }
  });
  return ws;
}


async function isTokenTradableAscendex(
  symbol: string,
  minimalVolatility: number,
  maximalVolatility: number,
  minimalVolume: number,
  maximalVolume: number,
  minimalOrderQuantity: number,
): Promise<boolean> {
  const volume = await ascendexApi.get24hVolume(symbol);
  const volumeSufficient = await rules.checkVolumeSufficient(volume, minimalVolume, maximalVolume);
  if (!volumeSufficient) {
    throw new Error("Volume insuffisant.");
  }

  const prices1minForHours = await ascendexApi.getLast60Prices(symbol, "1");
  const volatilitySufficient = rules.checkVolatilitySufficient(prices1minForHours, minimalVolatility, maximalVolatility);
  if (!volatilitySufficient) {
    throw new Error(
      `Volatilité supérieur ou inférieur aux paramétrages. 
      MIN: ${ConstantesParametrage.MINIMAL_VOLATILITY} 
      MAX: ${ConstantesParametrage.MAXIMAL_VOLATILITY}`
    );
  }

  // const depth = await ascendexApi.getDepth(symbol);
  // const wallAndSpoofingDetected = await rules.checkWallAndSpoofingDetected(depth, minimalOrderQuantity);
  // if (wallAndSpoofingDetected) {
  //   throw new Error("Wall spoofing détecté.");
  // }
  return true;
}

async function isTokenTradableBinance(
  symbol: string,
  minimalVolatility: number,
  maximalVolatility: number,
  minimalVolume: number,
  maximalVolume: number,
  minimalOrderQuantity: number,
): Promise<boolean> {
  const volume = await binanceApi.get24hVolume(symbol);
  const volumeSufficient = rules.checkVolumeSufficient(volume, minimalVolume, maximalVolume);
  if (!volumeSufficient) {
    throw new Error("Volume insuffisant.");
  }

  const prices1minForHours = await binanceApi.getLast60Prices(symbol, "1m", "60");
  const volatilitySufficient = rules.checkVolatilitySufficient(prices1minForHours, minimalVolatility, maximalVolatility);
  if (!volatilitySufficient) {
    throw new Error(
      `Volatilité supérieur ou inférieur aux paramétrages. 
      MIN: ${ConstantesParametrage.MINIMAL_VOLATILITY} 
      MAX: ${ConstantesParametrage.MAXIMAL_VOLATILITY}`
    );
  }

  // const depth = await binanceApi.getDepth(symbol);
  // const wallAndSpoofingDetected = await rules.checkWallAndSpoofingDetected(depth, minimalOrderQuantity);
  // if (wallAndSpoofingDetected) {
  //   throw new Error("Wall spoofing détecté.");
  // }

  return true;
}


const strategieRunner = { runStrategyAscendex, runStrategyBinance, isTokenTradableAscendex, isTokenTradableBinance }
export default strategieRunner;