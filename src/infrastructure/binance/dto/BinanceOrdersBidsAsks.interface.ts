import type { Bid } from "../../../domain/dto/bid.js"
import type { Ask } from "../../../domain/dto/ask.js"

export interface BinanceOrdersBidsAsks {
    lastUpdateId: number,
    bids: Bid[],
    asks: Ask[],
    timestamp: number
}