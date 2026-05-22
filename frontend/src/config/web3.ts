import { createConfig, http, injected } from "@wagmi/core";
import { mantleSepoliaTestnet, mantle } from "@wagmi/core/chains";

export const wagmiConfig = createConfig({
  chains: [mantleSepoliaTestnet, mantle],
  connectors: [
    injected({ target: "metaMask" }),
  ],
  transports: {
    [mantleSepoliaTestnet.id]: http("https://rpc.sepolia.mantle.xyz"),
    [mantle.id]: http("https://rpc.mantle.xyz"),
  },
});
