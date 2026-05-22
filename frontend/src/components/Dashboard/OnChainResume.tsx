import { memo } from "react";
import { motion } from "framer-motion";
import { LinkSimple, TrendUp, TrendDown, ArrowsClockwise, ArrowUpRight } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";
import { useAgentStore } from "../../hooks/useAgent";
import { formatTimeAgo, truncateHash, formatPercent } from "../../utils/format";
import type { OnChainEntry } from "../../types";

const MANTLE_EXPLORER = "https://mantlescan.xyz/tx/";
const mockEntries: OnChainEntry[] = [
  { id: "1", timestamp: Date.now() - 60000, txHash: "0xabc1", pair: "MNT/USDT", roi: 2.04, type: "trade" },
  { id: "2", timestamp: Date.now() - 300000, txHash: "0xdef4", pair: "WETH/USDC", roi: -1.23, type: "trade" },
  { id: "3", timestamp: Date.now() - 900000, txHash: "0x789a", pair: "Portfolio", roi: 0, type: "rebalance" },
  { id: "4", timestamp: Date.now() - 1800000, txHash: "0x456d", pair: "MNT/WETH", roi: 4.12, type: "trade" },
];

const typeIcons: Record<string, typeof TrendUp> = { trade: TrendUp, rebalance: ArrowsClockwise, deposit: ArrowUpRight, withdraw: TrendDown };
const typeDotBg: Record<string, string> = { trade: "bg-[#0ea5e9]", rebalance: "bg-[#0ea5e9]/70", deposit: "bg-[#059669]", withdraw: "bg-[#dc2626]" };

const OnChainResume = memo(function OnChainResume() {
  const { t } = useI18n();
  const demoMode = useAgentStore((s) => s.demoMode);

  if (!demoMode) {
    return (
      <div className="py-10 text-center">
        <LinkSimple className="w-10 h-10 text-slate-200 mx-auto mb-3" weight="duotone" />
        <p className="text-sm text-[#6b7280]">{t("hero.connectPrompt")}</p>
        <p className="text-xs text-slate-400 mt-1">{t("hero.demo")}</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center gap-2 mb-5">
        <LinkSimple className="w-5 h-5 text-[#0ea5e9]" weight="duotone" />
        <span className="text-sm font-medium text-[#6b7280]">{t("onchain.title")}</span>
      </div>
      <div className="relative">
        <div className="absolute left-4 top-0 bottom-0 w-px bg-gradient-to-b from-[#0ea5e9]/40 via-[#0ea5e9]/20 to-transparent" />
        <div className="space-y-4">
          {mockEntries.map((entry, i) => {
            const Icon = typeIcons[entry.type] || TrendUp;
            const bg = typeDotBg[entry.type] || "bg-[#0ea5e9]";
            return (
              <motion.div key={entry.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
                transition={{ type: "spring", stiffness: 100, damping: 20, delay: i * 0.08 }}
                whileHover={{ x: 4 }} className="relative flex items-start gap-4 pl-2">
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 100, damping: 20, delay: i * 0.08 + 0.1 }}
                  className={`relative z-10 w-5 h-5 rounded-full ${bg} flex items-center justify-center shrink-0 mt-0.5`}>
                  <Icon className="w-3 h-3 text-white" weight="fill" />
                </motion.div>
                <div className="flex-1 pb-4 border-b border-slate-100 last:border-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#1d1d1f]">{entry.pair}</span>
                      <span className="text-xs text-[#6b7280] capitalize px-1.5 py-0.5 rounded bg-[#fafafa]">{entry.type}</span>
                    </div>
                    <span className="text-xs text-[#6b7280] font-mono">{formatTimeAgo(entry.timestamp)}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <a href={`${MANTLE_EXPLORER}${entry.txHash}`} target="_blank" rel="noopener"
                      className="inline-flex items-center gap-1 text-[#0ea5e9] hover:text-[#0284c7] font-mono text-xs transition-colors">
                      {truncateHash(entry.txHash)}<LinkSimple className="w-3 h-3" />
                    </a>
                    {entry.roi !== 0 && (
                      <span className={`text-xs font-mono font-medium ${entry.roi >= 0 ? "text-[#059669]" : "text-[#dc2626]"}`}>
                        {formatPercent(entry.roi)} ROI
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </>
  );
});

export default OnChainResume;
