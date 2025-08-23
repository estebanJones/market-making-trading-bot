import { createClient } from 'redis';
import logger from "../logger/logger.js";
import { ConstantesParametrage } from '../../domain/config/ConstantesParametrage.js';

const CLIENT = createClient({
  url: ConstantesParametrage.REDIS_LOCAL_URL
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

const redisManager = {
    connectRedis,
    getKeyObject,
    getKeyValue,
    setKeyObject,
    setKeyValue,
    isKeyExist
};

export default redisManager;