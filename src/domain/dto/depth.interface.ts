import type { Bid } from "./bid.js"
import type { Ask } from "./ask.js"

export interface Depth {
      timestamp: string,
      bids: Bid[],
      asks: Ask[]
};