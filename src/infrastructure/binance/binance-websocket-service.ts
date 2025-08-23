
import WebSocket from "ws";
import logger from "../logger/logger.js";
import { ConstantesUrlsAPI } from "../../domain/config/ConstantesUrlsAPI.js";


async function openOrderBook(symbol: string): Promise<any> {
  logger.startup(`Ouverture du WebSocket Binance pour les trades et l'order book de ${symbol}`);
  const url = `${ConstantesUrlsAPI.BASE_WS_BINANCE_SPOT_STREAM_MAINNET}/stream?streams=${symbol}@trade/${symbol}@depth20@100ms`
  logger.startup(`Binance websocket url: ${url}`);
  const ws = new WebSocket(url);
  
  //let lastDepth: { bestBid: number; bestAsk: number; spreadRel: number } | null = null;

  ws.on('open', () => { 
    console.log(`🔌 WS connecté 'MAINNET' ${symbol}`);
  });
  return ws;
}

async function openUserStream(listenKey: string): Promise<any> {
  logger.startup(`Ouverture du WebSocket Binance UserDataStream`);
  const url = `${ConstantesUrlsAPI.BASE_WS_BINANCE_SPOT_STREAM_MAINNET}/ws/${listenKey}`
  logger.startup(`Binance websocket url: ${url}`);
  const ws = new WebSocket(url);

  return ws;
}

const binanceWebsocket = {
  openOrderBook,
  openUserStream
};
export default binanceWebsocket;