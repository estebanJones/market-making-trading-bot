function level2channel(symbol: string) {
      return {
            op: "sub",
            ch: `depth:${symbol}`
      }
};

function tradesChannel(symbol: string) {
      return {
            op: "sub",
            ch: `trades:${symbol}`
      }
};

function ordersChannel(symbol: string) {
      return {
            op: 'sub',
            ch: 'order:cash'
      }
};

const channels = {
      level2channel,
      ordersChannel,
      tradesChannel
}
export default channels;