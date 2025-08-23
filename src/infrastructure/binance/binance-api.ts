import axios from "axios";
import logger from "../logger/logger.js";
import dotenv from "dotenv";
import crypto from "crypto";
import { ConstantesParametrage } from "../../domain/config/ConstantesParametrage.js";
import { ConstantesUrlsAPI } from "../../domain/config/ConstantesUrlsAPI.js";
import type { Depth } from "../../domain/dto/depth.interface.js";
import type { BinanceOrder } from "./dto/BinanceOrder.interface.js";
import type { Bid } from "../../domain/dto/bid.js";
import type { Ask } from "../../domain/dto/ask.js";

dotenv.config();
const API_SECRET = process.env.BINANCE_API_SECRET;
const API_KEY = process.env.BINANCE_API_KEY;

async function get24hVolume(symbol = ConstantesParametrage.SYMBOL_BINANCE): Promise<number> {
  try {
    logger.debug(`${ConstantesUrlsAPI.URL_BINANCE_MAINNET_BASE_API}/ticker/24hr?symbol=${symbol.toUpperCase()}`);
    const res = await axios.get(`${ConstantesUrlsAPI.URL_BINANCE_MAINNET_BASE_API}/ticker/24hr?symbol=${symbol.toUpperCase()}`);
    const data = res.data;
    return data.quoteVolume;
  } catch (err: any) {
    logger.error("Erreur en récupérant le volume :" + err.message);
    return 0;
  }
}

async function getUsersDataStream(): Promise<string> {
  try {
    const { data } = await axios.post(`${ConstantesUrlsAPI.URL_BINANCE_MAINNET_BASE_API}/userDataStream`, null, {
      headers: { "X-MBX-APIKEY": API_KEY }
    });
    return data.listenKey;
  } catch (err: any) {
    logger.error("Erreur en récupérant le volume :" + err.message);
    throw new Error("Recupération de la listenKey impossible.");
  }
}

async function getLast60Prices(symbol = ConstantesParametrage.SYMBOL_ASCENDEX, interval = "1m", limit = "60") {
  try {
    logger.debug(`${ConstantesUrlsAPI.URL_BINANCE_MAINNET_BASE_API}/klines?symbol=${symbol.toUpperCase()}&interval=${interval}&limit=${limit}`)
    const res = await axios.get(`${ConstantesUrlsAPI.URL_BINANCE_MAINNET_BASE_API}/klines?symbol=${symbol.toUpperCase()}&interval=${interval}&limit=${limit}`);
    // Chaque kline est un tableau → on le mappe en objet
    const candles = res.data.map((candle: any) => ({
      t: candle[0],         // timestamp
      o: parseFloat(candle[1]),
      h: parseFloat(candle[2]),
      l: parseFloat(candle[3]),
      c: parseFloat(candle[4]),
      v: parseFloat(candle[5])
    }));

    // Extrait juste les closes
    const closePrices = candles.map((c: any) => c.c);
    return closePrices;
  } catch (e: any) {

    logger.error("Erreur API bougies :" + e.message);
    return [];
  }
}

async function getDepth(symbol = ConstantesParametrage.SYMBOL_ASCENDEX): Promise<Depth | null> {
  try {
    symbol = symbol.toUpperCase();
    const res = await axios.get(`${ConstantesUrlsAPI.URL_BINANCE_MAINNET_BASE_API}/depth`, {
      params: { symbol, limit: ConstantesParametrage.LIMIT_ORDERBOOK_DEPTH }
    });
    const bidsAndAsksDepth = res.data;
    const bids: Bid[] = mapBidAsk(bidsAndAsksDepth.bids);
    const asks: Ask[] = mapBidAsk(bidsAndAsksDepth.asks);
    return {
      timestamp: bidsAndAsksDepth.lastUpdateId,
      bids: bids,
      asks: asks
    } as Depth;
  } catch (err: any) {
    logger.error("Erreur API profondeur :" + err.message);
    return null;
  }
}

async function placeLimitOrder(symbol: string, side: string, price: string, size: number): Promise<void> {
  const path = `${ConstantesUrlsAPI.URL_BINANCE_TESTNET_BASE_API}/order`;
  const params = {
    symbol,
    side,
    type: "LIMIT",
    timeInForce: "GTC",
    size,
    price,
    timestamp: Date.now()
  };

  // Générer signature
  const sign = signRequest(params, API_SECRET != undefined ? API_SECRET : "");

  try {
    await axios.post(`${path}?${sign.query}&signature=${sign.signature}`, null, {
      headers: { "X-MBX-APIKEY": API_KEY }
    });
    logger.execution(`Placement d'un ordre à ${price} / quantité ${size} / Pair: ${symbol} / Side: ${side}`);
  } catch (err: any) {
    logger.error(`Order failed:` + err.response?.data || err.message);
  }
}

async function cancelAll(symbol: string): Promise<BinanceOrder[]> {
  const path = `${ConstantesUrlsAPI.URL_BINANCE_TESTNET_BASE_API}/openOrders`;
  const params = {
    symbol,
    timestamp: Date.now()
  };
  const sign = signRequest(params, API_SECRET != undefined ? API_SECRET : "");

  try {
    const res = await axios.delete(`${path}?${sign.query}&signature=${sign.signature}`, {
      headers: { "X-MBX-APIKEY": API_KEY }
    });
    return res.data;
  } catch (err: any) {
    logger.error(`Cancel failed:` + err.response?.data || err.message);
    return [];
  }
}

// -------- Auth Helpers --------
function signRequest(params: any, API_SECRET: string): any {
  const query = new URLSearchParams(params).toString();
  const signature = crypto.createHmac("sha256", API_SECRET).update(query).digest("hex");
  return {query, signature};
}

function mapBidAsk(bidsAndAsks: any): Bid[] | Ask[] {
  return bidsAndAsks.map((bid: any[]) => {
    logger.debug(JSON.stringify(bid));
      return  {
        price: bid[0],
        quantity: bid[1]
      }
  });
}
const binanceApi = {
  get24hVolume,
  getLast60Prices,
  getUsersDataStream,
  getDepth,
  placeLimitOrder,
  cancelAll,
  signRequest
};
export default binanceApi;