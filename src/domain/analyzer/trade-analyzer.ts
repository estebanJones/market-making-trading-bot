/**
 * Vérifier de quel côté se trouve la majorité des transactions
 * Analyse si la majorité des transactions réelles sont côté buy ou sell.
 */
function tradeDominance() {

}

/**
 * Vérifier de quel côté se trouve la majorité des transactions
 * Gros volumes exécutés côté ask = acheteurs agressifs.
 * Gros volumes exécutés côté bid = vendeurs agressifs.
 * Les petits trades multiples ≠ les gros ordres isolés.
 */
function whalesDominanceAndAverageVolume() {

}

/**
 * Si la majorité des trades viennent en taker buy → momentum haussier.
 * Si c’est taker sell → momentum baissier.
 */
function takerSide() {

}


/**
 * Si les trades s’enchaînent très vite → marché actif et volatil.
 * Si les trades ralentissent → marché calme, spreads peuvent être ajustés plus serrés.
 */
function tradeFrequency() {

}

/**
 * Détection de transactions anormalement grosses exécutées d’un coup.
 * Liquidations (futures/DeFi).
 * Whales qui entrent/sortent du marché.
 * Signal fort d’un mouvement imminent.
 */
function blockTrades() {

}

/**
 * Quand un gros trade passe → voir combien de ticks le prix se déplace.
 * mesure la liquidité réelle. beaucoup de slippage, il vaut mieux élargir le spread pour ne pas être pris au piège
 */
function slippage() {

}