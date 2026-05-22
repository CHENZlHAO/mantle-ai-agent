export interface WalletProvider {
  id: string;
  name: string;
  icon: string;
  detectKey?: string;
  connector: "injected" | "walletConnect" | "coinbaseWallet" | "manual";
}

export interface ChainConfig {
  id: number;
  name: string;
  shortName: string;
  rpcUrl: string;
  explorerUrl: string;
  testnet: boolean;
}

export const WALLETS: WalletProvider[] = [
  { id: "metamask", name: "MetaMask", icon: "🦊", detectKey: "ethereum?.isMetaMask", connector: "injected" },
  { id: "walletconnect", name: "WalletConnect", icon: "🔗", connector: "walletConnect" },
  { id: "coinbase", name: "Coinbase Wallet", icon: "🔵", detectKey: "ethereum?.isCoinbaseWallet", connector: "coinbaseWallet" },
  { id: "trustwallet", name: "Trust Wallet", icon: "🛡️", detectKey: "ethereum?.isTrust", connector: "injected" },
  { id: "okx", name: "OKX Wallet", icon: "🟢", detectKey: "ethereum?.isOKXWallet", connector: "injected" },
  { id: "rainbow", name: "Rainbow", icon: "🌈", detectKey: "ethereum?.isRainbow", connector: "injected" },
  { id: "phantom", name: "Phantom", icon: "👻", detectKey: "ethereum?.isPhantom", connector: "injected" },
  { id: "argent", name: "Argent", icon: "🛡️", detectKey: "ethereum?.isArgent", connector: "injected" },
  { id: "imtoken", name: "imToken", icon: "📱", detectKey: "ethereum?.isImToken", connector: "injected" },
  { id: "tokenpocket", name: "TokenPocket", icon: "🔐", detectKey: "ethereum?.isTokenPocket", connector: "injected" },
];

export const CHAINS: ChainConfig[] = [
  { id: 5000, name: "Mantle", shortName: "Mantle", rpcUrl: "https://rpc.mantle.xyz", explorerUrl: "https://mantlescan.xyz", testnet: false },
  { id: 5003, name: "Mantle Sepolia", shortName: "Mantle-Test", rpcUrl: "https://rpc.sepolia.mantle.xyz", explorerUrl: "https://sepolia.mantlescan.xyz", testnet: true },
  { id: 1, name: "Ethereum", shortName: "ETH", rpcUrl: "https://eth.llamarpc.com", explorerUrl: "https://etherscan.io", testnet: false },
  { id: 137, name: "Polygon", shortName: "Polygon", rpcUrl: "https://polygon.llamarpc.com", explorerUrl: "https://polygonscan.com", testnet: false },
  { id: 42161, name: "Arbitrum One", shortName: "Arbitrum", rpcUrl: "https://arb1.arbitrum.io/rpc", explorerUrl: "https://arbiscan.io", testnet: false },
  { id: 10, name: "Optimism", shortName: "OP", rpcUrl: "https://mainnet.optimism.io", explorerUrl: "https://optimistic.etherscan.io", testnet: false },
  { id: 8453, name: "Base", shortName: "Base", rpcUrl: "https://mainnet.base.org", explorerUrl: "https://basescan.org", testnet: false },
  { id: 56, name: "BNB Smart Chain", shortName: "BSC", rpcUrl: "https://bsc-dataseed.binance.org", explorerUrl: "https://bscscan.com", testnet: false },
  { id: 43114, name: "Avalanche C-Chain", shortName: "AVAX", rpcUrl: "https://api.avax.network/ext/bc/C/rpc", explorerUrl: "https://snowtrace.io", testnet: false },
];

export const DEFAULT_CHAIN_ID = 5003;
export const MANUAL_RPC_DEFAULT = "https://rpc.sepolia.mantle.xyz";
