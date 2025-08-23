import logger from "../../logger/logger.js";
import type { CloserBidsAsks } from "../dto/CloserBidsAsks.interface.js";
import type { Bid } from "../../../domain/dto/bid.js";
import type { Ask } from "../../../domain/dto/ask.js";
import type { BinanceOrdersBidsAsks } from "../../binance/dto/BinanceOrdersBidsAsks.interface.js";

function mapCloserBidsAsks(msg: any): BinanceOrdersBidsAsks | null {
    const isValid = isMappingValid(msg);
    if (isValid) {
        const orders = msg.data;

        //logger.debug("Order book data received:" + JSON.stringify(orders));
        return {
            lastUpdateId: orders.lastUpdateId,
            timestamp: Date.now(),
            bids: mapBidAsk(orders.bids),
            asks: mapBidAsk(orders.asks),
        };
    }
    return null;
}

function mapBidAsk(bidsAndAsks: any): Bid[] | Ask[] {
  return bidsAndAsks.map((bid: any[]) => {
      return  {
        price: bid[0],
        quantity: bid[1],
        timestamp: Date.now()
      }
  });
}

function isMappingValid(msg: any): boolean {
    return msg && msg.data && msg.data.bids.length > 0 && msg.data.bids[0] && msg.data.bids[0].length && msg.data.asks.length > 0 &&  msg.data.asks[1] && msg.data.asks[1].length;
}

const orderBookDataMapper = {
    mapCloserBidsAsks
};
export default orderBookDataMapper;