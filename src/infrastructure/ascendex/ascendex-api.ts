import axios from "axios";
import logger from "../logger/logger.js";
import dotenv from "dotenv";
import crypto from "crypto";
import { ConstantesParametrage } from "../../domain/config/ConstantesParametrage.js";
import { ConstantesUrlsAPI } from "../../domain/config/ConstantesUrlsAPI.js";
import type { Depth } from "../../domain/dto/depth.interface.js";
dotenv.config();
const API_SECRET = process.env.API_SECRET_KEY;


async function get24hVolume(symbol = ConstantesParametrage.SYMBOL_ASCENDEX): Promise<number> {
  try {
    const res = await axios.get(`${ConstantesUrlsAPI.URL_ASCENDEX_BASE_API}/ticker?symbol=${symbol}`);
    const data = res.data.data;
    return data.volume;
  } catch (err: any) {
    logger.error("Erreur en récupérant le volume :" + err.message);
    return 0;
  }
}

async function getLast60Prices(symbol = ConstantesParametrage.SYMBOL_ASCENDEX, interval = "1") {
  try {
    const res = await axios.get(`${ConstantesUrlsAPI.URL_ASCENDEX_BASE_API}/barhist`, {
      params: {
        symbol,
        interval, // 1 min
        n: 60
      }
    });
    
    const candles = res.data.data;
    const closePrices = candles.map((candle:any) => parseFloat(candle.data.c)); // [timestamp, open, high, low, close, volume]
    return closePrices;
  } catch (e: any) {
    logger.error("Erreur API bougies :" + e.message);
    return []; 
  }
}

async function getDepth(symbol = ConstantesParametrage.SYMBOL_ASCENDEX): Promise<Depth | null> {
  try {
    const res = await axios.get(`${ConstantesUrlsAPI.URL_ASCENDEX_BASE_API}/depth`, {
      params: { symbol, level: 20 }
    });
    const bidsAndAsksDepth = res.data.data.data;
    //logger.debug(`Profondeur récupérée pour ${symbol}:${JSON.stringify(bidsAndAsksDepth)}`);
    return {
      timestamp: bidsAndAsksDepth.ts,
      bids: bidsAndAsksDepth.bids.map(),
      asks: bidsAndAsksDepth.asks
    } as Depth;
  } catch (err: any) {
    logger.error("Erreur API profondeur :" + err.message);
    return null;
  }
}

async function placeLimitOrder(symbol: string, side: string, price: string, size: number) {
  const method = 'POST';
  const path = `${ConstantesUrlsAPI.URL_ASCENDEX_BASE_API}/cash/order`;
  const bodyObj = {
    id: 'bot_' + Date.now(),
    time: Date.now(),
    symbol,
    orderPrice: price.toString(),
    orderQty: size.toString(),
    side: side.toUpperCase(), // BUY or SELL
    orderType: 'limit'
  };

  const body = JSON.stringify(bodyObj);
  const headers = signRequest(method, path, body, API_SECRET != undefined ? API_SECRET : "");

  try {
    // const res = await axios.post(path, bodyObj, { headers });
    // const result = res.data;
    // return result;
    logger.execution(`Placement d'un ordre à ${price} / quantité ${size} / Pair: ${symbol} / Side: ${side}`);
  } catch (err: any) {
    logger.error(`Order failed:` + err.response?.data || err.message);
  }
}

async function cancelAll(symbol: string) {
  const method = 'DELETE';
  const path = `${ConstantesUrlsAPI.URL_ASCENDEX_BASE_API}/cash/order/all`;
  const body = JSON.stringify({ symbol });
  const headers = signRequest(method, path, body, API_SECRET != undefined ? API_SECRET : "");

  try {
    const res = await axios.delete(path, {
      headers,
      data: JSON.parse(body)
    });
    const result = res.data;
    return result;
  } catch (err: any) {
    logger.error(`Cancel failed:` + err.response?.data || err.message);
  }
}

// -------- Auth Helpers --------
function signRequest(method: string, path: string, body = "", API_SECRET: string): any {
  const ts = Date.now();
  const payload = `${ts}+${method}+${path}+${body}`;
  const sig = crypto.createHmac("sha256", API_SECRET).update(payload).digest("hex");
  return {
    'x-auth-key': API_SECRET,
    'x-auth-signature': sig,
    'x-auth-timestamp': ts,
    'Content-Type': 'application/json',
  };
}

const ascendexApi = {
  get24hVolume,
  getLast60Prices,
  getDepth,
  placeLimitOrder,
  cancelAll,
  signRequest
};
export default ascendexApi;