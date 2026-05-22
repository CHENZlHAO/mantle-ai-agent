import { memo } from "react";
import { motion } from "framer-motion";
import type { WalletProvider } from "../../config/wallets";

interface WalletCardProps {
  wallet: WalletProvider;
  detected?: boolean;
  onSelect: (id: string) => void;
}

const WalletCard = memo(function WalletCard({ wallet, detected, onSelect }: WalletCardProps) {
  return (
    <motion.button
      whileHover={{ scale: 1.04, y: -4 }}
      whileTap={{ scale: 0.96 }}
      onClick={() => onSelect(wallet.id)}
      className="relative flex flex-col items-center gap-2 p-4 rounded-2xl bg-white border border-slate-200/50 hover:border-[#0ea5e9]/30 hover:shadow-[0_16px_32px_-12px_rgba(14,165,233,0.15)] transition-all duration-200 group overflow-hidden"
    >
      {/* Hover shine */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#0ea5e9]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

      <div className="relative z-10 w-12 h-12 rounded-2xl bg-[#fafafa] border border-slate-200/50 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform">
        {wallet.icon}
      </div>

      <span className="relative z-10 text-xs font-medium text-[#1d1d1f] text-center leading-tight">
        {wallet.name}
      </span>

      {detected && (
        <span className="relative z-10 text-[10px] text-[#059669] bg-[#059669]/10 px-1.5 py-0.5 rounded-full">
          Detected
        </span>
      )}
    </motion.button>
  );
});

export default WalletCard;
