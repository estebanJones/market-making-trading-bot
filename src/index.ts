import logger from "./infrastructure/logger/logger.js";
import redisManager from "./infrastructure/redis/redis-manager.js";
import strategieRunner from "./strategie-runner.js";
import { ConstantesParametrage } from "./domain/config/ConstantesParametrage.js";
import { ConstanteExchangeSupport } from "./domain/config/ConstanteExchangeSupport.js";


async function start(exchange: string): Promise<void> {
  let runnable: boolean = false;
  if (exchange === ConstanteExchangeSupport.ASCENDEX) {
    runnable = await strategieRunner.isTokenTradableAscendex(
      ConstantesParametrage.SYMBOL_ASCENDEX,
      ConstantesParametrage.MINIMAL_VOLATILITY,
      ConstantesParametrage.MAXIMAL_VOLATILITY,
      ConstantesParametrage.MINIMAL_VOLUME,
      ConstantesParametrage.MAXIMAL_VOLUME,
      ConstantesParametrage.MINIMAL_QUANTITY_ORDER
    );
  } else if (exchange === ConstanteExchangeSupport.BINANCE) {
    runnable = await strategieRunner.isTokenTradableBinance(
      ConstantesParametrage.SYMBOL_BINANCE,
      ConstantesParametrage.MINIMAL_VOLATILITY,
      ConstantesParametrage.MAXIMAL_VOLATILITY,
      ConstantesParametrage.MINIMAL_VOLUME,
      ConstantesParametrage.MAXIMAL_VOLUME,
      ConstantesParametrage.MINIMAL_QUANTITY_ORDER
    );
  } else {
    throw new Error("EXCHANGE NON PRISE EN CHARGE");
  }

  run_bot(runnable, exchange);
}


async function run_bot(runnable: boolean, exchange: string): Promise<void> {
  if (!runnable) {
    logger.warning(`Le token ${ConstantesParametrage.SYMBOL_ASCENDEX} n'est pas tradable pour le moment.`);
    logger.shutdown(`Attendre 3 secondes avant de réessayer...`);
    setTimeout(start, ConstantesParametrage.WAITING_TIME); // Reconnexion après 3 secondes
  } else {
    logger.startup(`Le token ${ConstantesParametrage.SYMBOL_ASCENDEX} est tradable, démarrage du bot...`);
    await runStrategy(exchange);
  }
}

async function runStrategy(exchange: string): Promise<void> {
  let websocket;
  if (exchange === ConstanteExchangeSupport.ASCENDEX) {
    websocket = await strategieRunner.runStrategyAscendex(ConstantesParametrage.SYMBOL_ASCENDEX);
  } else if (exchange === ConstanteExchangeSupport.BINANCE) {
    websocket = await strategieRunner.runStrategyBinance(ConstantesParametrage.SYMBOL_BINANCE);
  } else {
    throw new Error("EXCHANGE NON PRISE EN CHARGE");
  }

  websocket.on("error", (err: any) => logger.error("WebSocket error" + err));
  websocket.on("close", () => {
    logger.shutdown("WebSocket fermé, reconnexion dans 3s...");
    setTimeout(run_bot, ConstantesParametrage.WAITING_TIME); // Reconnexion après 3 secondes
  });
}

redisManager.connectRedis();
start(ConstanteExchangeSupport.BINANCE);
