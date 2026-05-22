import { memo } from "react";
import { motion } from "framer-motion";
import { useI18n } from "../../i18n";
import { formatPercent, formatUSD } from "../../utils/format";
import { useCountUp } from "../../hooks/useCountUp";
import { useAgentStore } from "../../hooks/useAgent";

interface Holding {
  symbol: string;
  name: string;
  balance: number;
  valueUSD: number;
  change24h: number;
  iconSymbol: string;
}

const mockHoldings: Holding[] = [
  { symbol: "MNT", name: "Mantle", balance: 12500, valueUSD: 15500, change24h: 3.45, iconSymbol: "MT" },
  { symbol: "WETH", name: "Wrapped Ether", balance: 1.2, valueUSD: 4611, change24h: -1.23, iconSymbol: "WE" },
  { symbol: "USDT", name: "Tether", balance: 8500, valueUSD: 8500, change24h: 0.01, iconSymbol: "UT" },
  { symbol: "USDC", name: "USD Coin", balance: 4200, valueUSD: 4200, change24h: -0.02, iconSymbol: "UC" },
];

const Holdings = memo(function Holdings() {
  const { t } = useI18n();
  const demoMode = useAgentStore((s) => s.demoMode);

  const totalValue = demoMode ? mockHoldings.reduce((acc, h) => acc + h.valueUSD, 0) : 0;
  const countedTotal = useCountUp(totalValue, { duration: 1200 });

  if (!demoMode) {
    return (
      <div className="py-12 text-center">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3">
          <span className="text-xl text-slate-300">⊡</span>
        </div>
        <p className="text-sm text-[#6b7280]">{t("hero.connectPrompt")}</p>
        <p className="text-xs text-slate-400 mt-1">
          {t("wallet.connect") || "Connect wallet"} {t("hero.demo") || "or start demo"}
        </p>
      </div>
    );
  }

  return (
    <div className="-mx-1">
      <div className="mb-4 p-4 rounded-2xl bg-gradient-to-br from-[#fafafa] to-slate-50 border border-slate-200/50">
        <span className="text-xs text-[#6b7280]">{t("dashboard.value")}</span>
        <p className="text-2xl font-bold text-[#1d1d1f] font-mono mt-0.5 tabular-nums">
          {formatUSD(countedTotal)}
        </p>
      </div>

      <div className="space-y-2">
        {mockHoldings.map((holding, i) => (
          <motion.div
            key={holding.symbol}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 20, delay: 0.05 * i }}
            className="flex items-center justify-between p-3 rounded-xl hover:bg-[#fafafa] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#0ea5e9]/10 flex items-center justify-center text-[#0ea5e9] text-xs font-bold">
                {holding.iconSymbol}
              </div>
              <div>
                <p className="text-sm font-medium text-[#1d1d1f]">{holding.symbol}</p>
                <p className="text-xs text-[#6b7280]">{holding.name}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold text-[#1d1d1f]">{formatUSD(holding.valueUSD)}</p>
              <p className="text-xs text-[#6b7280] font-mono">{holding.balance.toLocaleString()} {holding.symbol}</p>
            </div>
            <div className="text-right ml-4 min-w-[60px]">
              <span className={`text-xs font-mono ${holding.change24h >= 0 ? "text-[#059669]" : "text-[#dc2626]"}`}>
                {formatPercent(holding.change24h)}
              </span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
});

export default Holdings;
