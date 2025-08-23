
import WebSocket from "ws";
import crypto from "crypto";
import logger from "../logger/logger.js";
import dotenv from "dotenv";
import channels from "./channels.js"
import { ConstantesParametrage } from "../../domain/config/ConstantesParametrage.js";
import { ConstantesUrlsAPI } from "../../domain/config/ConstantesUrlsAPI.js";

dotenv.config();
const PUBLIC_KEY = process.env.PUBLIC_KEY_ASCENDEX
const API_SECRET = process.env.API_SECRET_KEY_ASCENDEX;

const ws = new WebSocket(ConstantesUrlsAPI.BASE_WS_ASCENDEX);

function openTradesAndOrderBookLevel2(symbol: string): any {
  logger.startup(`Ouverture du WebSocket pour les trades et l'order book de ${symbol}`);
  ws.on("open", () => {
    logger.startup("WebSocket connecté à AscendEX");
    ws.send(JSON.stringify(channels.level2channel(symbol)));
    ws.send(JSON.stringify(channels.tradesChannel(symbol)));
  });

  return ws;
}

// 🔐 Connexion 3 : Suivi des ordres personnels (authentifié)
function initOrderWS() {
  // orderWS = new WebSocket(BASE_WS);

  // orderWS.on('open', () => {
  //   console.log('🔐 [order] Connected');
  //   const authMsg = signWsAuth(PUBLIC_KEY, API_SECRET);
  //   orderWS.send(JSON.stringify(authMsg));
  // });

  // orderWS.on('message', (data) => {
  //   const msg = JSON.parse(data);

  //   if (msg.code === 0 && msg.op === 'auth') {
  //     console.log('🔐 [order] Auth OK');
  //     orderWS.send(JSON.stringify({
  //       op: 'sub',
  //       ch: 'order:cash'
  //     }));
  //   } else if (msg.m && msg.m.data) {
  //     console.log('🔐 [order update]', msg.m.data);
  //   }
  // });
}


// 📘 Utilitaire de signature pour le WebSocket d’ordre
function signWsAuth(apiKey: string, secret: string) {
  const ts = Date.now().toString();
  const payload = `${ts}+stream`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  return {
    op: 'auth',
    t: ts,
    key: apiKey,
    sig,
  };
}

const ascendexWebsocket =  {
  openTradesAndOrderBookLevel2,
  initOrderWS,
  signWsAuth
};
export default ascendexWebsocket;