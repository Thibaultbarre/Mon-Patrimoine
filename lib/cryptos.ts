export const POPULAR_CRYPTOS = [
  { id: "bitcoin",      name: "Bitcoin",      symbol: "BTC",  image: "https://assets.coingecko.com/coins/images/1/thumb/bitcoin.png" },
  { id: "ethereum",     name: "Ethereum",     symbol: "ETH",  image: "https://assets.coingecko.com/coins/images/279/thumb/ethereum.png" },
  { id: "solana",       name: "Solana",       symbol: "SOL",  image: "https://assets.coingecko.com/coins/images/4128/thumb/solana.png" },
  { id: "binancecoin",  name: "BNB",          symbol: "BNB",  image: "https://assets.coingecko.com/coins/images/825/thumb/bnb-icon2_2x.png" },
  { id: "ripple",       name: "XRP",          symbol: "XRP",  image: "https://assets.coingecko.com/coins/images/44/thumb/xrp-symbol-white-128.png" },
  { id: "cardano",      name: "Cardano",      symbol: "ADA",  image: "https://assets.coingecko.com/coins/images/975/thumb/cardano.png" },
  { id: "avalanche-2",  name: "Avalanche",    symbol: "AVAX", image: "https://assets.coingecko.com/coins/images/12559/thumb/Avalanche_Circle_RedWhite_Trans.png" },
  { id: "polkadot",     name: "Polkadot",     symbol: "DOT",  image: "https://assets.coingecko.com/coins/images/12171/thumb/polkadot.png" },
  { id: "chainlink",    name: "Chainlink",    symbol: "LINK", image: "https://assets.coingecko.com/coins/images/877/thumb/chainlink-new-logo.png" },
  { id: "uniswap",      name: "Uniswap",      symbol: "UNI",  image: "https://assets.coingecko.com/coins/images/12504/thumb/uni.jpg" },
  { id: "dogecoin",     name: "Dogecoin",     symbol: "DOGE", image: "https://coin-images.coingecko.com/coins/images/5/large/dogecoin.png" },
  { id: "shiba-inu",    name: "Shiba Inu",    symbol: "SHIB", image: "https://coin-images.coingecko.com/coins/images/11939/large/shiba.png" },
  { id: "cosmos",       name: "Cosmos",       symbol: "ATOM", image: "https://coin-images.coingecko.com/coins/images/1481/large/cosmos_hub.png" },
  { id: "tron",         name: "Tron",         symbol: "TRX", image: "https://coin-images.coingecko.com/coins/images/1094/large/photo_2026-04-13_09-59-16.png" },
  { id: "connect-token-wct", name: "WalletConnect", symbol: "WCT", image: "/wct.png" },
];

// Record du bitcoin en euros (6 octobre 2025). CoinGecko le met à jour s'il est battu.
export const RECORD_BTC = 107_662;

export async function fetchCryptoPrices(ids: string[]): Promise<Record<string, { price: number; image?: string; ath?: number }>> {
  if (!ids.length) return {};
  const res = await fetch(
    `https://api.coingecko.com/api/v3/coins/markets?ids=${ids.join(",")}&vs_currency=eur`
  );
  const data = await res.json();
  const arr = Array.isArray(data) ? data : [];
  return Object.fromEntries(arr.map((c: any) => [c.id, { price: c.current_price ?? 0, image: c.image, ath: c.ath }]));
}
