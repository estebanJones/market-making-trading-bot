import type { Trade } from "../dto/Trade.js";

function mapAscendexTrade(msg: any): Trade[] {
    if (msg.data && msg.data.length > 0) {
        return msg.data.map((data: any) => ({
            price: data.p,
            quantity: data.q,
            timestamp: data.t,
            side: data.bm ? 'sell' : 'buy', // 'bm' indicates a buy market
        }));
    }
    return [];
}

function mapBinanceTrade(msg: any[]): Trade[] {
    if (msg && msg.length > 0) {
        return msg.map((data: any) => ({
            price: data.p,
            quantity: data.q,
            timestamp: data.T,
            side: data.m ? 'sell' : 'buy', // 'bm' indicates a buy market
        }));
    }
    return [];
}

function filterTrade(memoryTrades: any, actualTrades: any, tradeLookbackMs = 15000) {
    const now = Date.now();
    return [
        ...memoryTrades.filter((t: any) => now - t.ts < tradeLookbackMs),
        ...actualTrades.map((t: any) => ({
            quantity: parseFloat(t.quantity),
            side: t.side, // 'buy' ou 'sell'
            timestamp: t.timestamp || now,
        }))
    ];
}

const tradeMapper = {
    mapAscendexTrade,
    mapBinanceTrade,
    filterTrade
};
export default tradeMapper;