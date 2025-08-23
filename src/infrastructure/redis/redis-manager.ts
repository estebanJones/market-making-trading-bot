import { createClient } from 'redis';
import logger from "../logger/logger.js";
import { ConstantesUrlsAPI } from '../../domain/config/ConstantesUrlsAPI.js';

const CLIENT = createClient({
    url: ConstantesUrlsAPI.REDIS_LOCAL_URL
});

async function connectRedis() {
    CLIENT.on('error', (err: any) => logger.error('Redis Client Error' + err));
    await CLIENT.connect();
    logger.startup('Connexion à Redis réussie');
}

async function getKeyObject(key: string): Promise<any | null> {
    const value = await CLIENT.get(key);
    if (value) {
        return JSON.parse(value);
    }
    logger.warning(`Aucune valeur trouvée pour la clé ${key}`);
    return null;
}

async function setKeyObject(key: string, value: any): Promise<void> {
    await CLIENT.set(key, JSON.stringify(value));
}

async function getKeyValue(key: string): Promise<string | null> {
    const value = await CLIENT.get(key);
    if (value) {
        return value;
    }
    logger.warning(`Aucune valeur trouvée pour la clé ${key}`);
    return null;
}

async function setKeyValue(key: string, value: string): Promise<void> {
    await CLIENT.set(key, value.toString());
}

async function isKeyExist(key: string): Promise<boolean> {
    const exists = await CLIENT.exists(key);
    return exists === 1;
}

async function hIncrByFloat(key: string, field: string, value: number) {
    const res = await CLIENT.sendCommand([
        "HINCRBYFLOAT",
        key,
        field,
        value.toString(),
    ]);
    return res; // ex: "12.3456" (string)
}

/**
 * Incrémente un champ entier d’un hash (HINCRBY)
 */
async function hIncrBy(key: string, field: string, value: number): Promise<any> {
    // redis attend un entier -> on arrondit si jamais value est float
    const intValue = Math.trunc(value);
    // Renvoie le nouveau total (number)
    const res = await CLIENT.hIncrBy(key, field, intValue);
    return res;
}

/**
 * Récupère tous les champs d’un hash (HGETALL)
 * Renvoie Record<string, string>
 */
async function hGetAll(key: string): Promise<Record<string, string>> {
    const res = await CLIENT.hGetAll(key);
    // Si la clé n’existe pas, redis renvoie {}
    return res;
}

 /**
   * Définit un TTL en secondes (EXPIRE)
   */
  async function expire(key: string, seconds: number): Promise<any> {
    // Renvoie 1 si le TTL a été appliqué, 0 sinon
    const res = await CLIENT.expire(key, seconds);
    return res;
  }

  /**
   * Démarre un pipeline/transaction MULTI
   * (Chaîner des commandes puis faire .exec())
   */
  async function multi(): Promise<any> {
    return CLIENT.multi();
  }

const redisManager = {
    connectRedis,
    getKeyObject,
    getKeyValue,
    setKeyObject,
    setKeyValue,
    isKeyExist,
    expire,
    hIncrByFloat,
    multi,
    hGetAll,
    hIncrBy
};

export default redisManager;