import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Key, CaretDown, Globe, ArrowLeft, Wallet } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";
import { WALLETS, CHAINS, DEFAULT_CHAIN_ID, MANUAL_RPC_DEFAULT, type ChainConfig } from "../../config/wallets";
import WalletCard from "./WalletCard";

interface WalletSelectorProps {
  onClose: () => void;
  onWalletConnect: (walletId: string, address: string, privateKey: string, rpcUrl: string, chainId: number) => void;
  onManualConnect: (privateKey: string, rpcUrl: string, chainId: number) => void;
  savedPrivateKey?: string;
  savedRpcUrl?: string;
  savedAddress?: string;
}

const spring = { type: "spring" as const, stiffness: 100, damping: 20 };

type View = "grid" | "walletForm" | "manualForm";

export default function WalletSelector({
  onClose,
  onWalletConnect,
  onManualConnect,
  savedPrivateKey,
  savedRpcUrl,
  savedAddress,
}: WalletSelectorProps) {
  const { t, lang } = useI18n();
  const isZh = lang === "zh";
  const [view, setView] = useState<View>("grid");
  const [selectedWalletId, setSelectedWalletId] = useState("");
  const [selectedWalletName, setSelectedWalletName] = useState("");

  // Wallet-specific form fields
  const [walletAddress, setWalletAddress] = useState(savedAddress || "");
  const [walletPk, setWalletPk] = useState(savedPrivateKey || "");
  const [walletRpc, setWalletRpc] = useState(savedRpcUrl || MANUAL_RPC_DEFAULT);
  const [walletChain, setWalletChain] = useState<ChainConfig>(
    CHAINS.find((c) => c.id === DEFAULT_CHAIN_ID) || CHAINS[0]
  );
  const [showChainDropdown, setShowChainDropdown] = useState(false);
  const [showKey, setShowKey] = useState(false);

  // Manual form fields
  const [manualPk, setManualPk] = useState(savedPrivateKey || "");
  const [manualRpc, setManualRpc] = useState(savedRpcUrl || MANUAL_RPC_DEFAULT);
  const [manualChain, setManualChain] = useState<ChainConfig>(
    CHAINS.find((c) => c.id === DEFAULT_CHAIN_ID) || CHAINS[0]
  );
  const [showManualChainDropdown, setShowManualChainDropdown] = useState(false);
  const [showManualKey, setShowManualKey] = useState(false);

  const handleWalletSelect = (walletId: string) => {
    const w = WALLETS.find((x) => x.id === walletId);
    setSelectedWalletId(walletId);
    setSelectedWalletName(w?.name || walletId);
    setView("walletForm");
  };

  const handleWalletFormSubmit = () => {
    if (!walletAddress.trim() && !walletPk.trim()) return;
    onWalletConnect(selectedWalletId, walletAddress, walletPk, walletRpc, walletChain.id);
  };

  const handleManualSubmit = () => {
    if (!manualPk.trim()) return;
    onManualConnect(manualPk, manualRpc, manualChain.id);
  };

  const handleBackToGrid = () => setView("grid");

  const chainDropdown = (
    selected: ChainConfig,
    onSelect: (c: ChainConfig) => void,
    isOpen: boolean,
    toggle: () => void
  ) => (
    <div className="relative">
      <button
        onClick={toggle}
        className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-[#1d1d1f] hover:border-slate-300 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${selected.testnet ? "bg-amber-500" : "bg-[#059669]"}`} />
          {selected.name}
          {selected.testnet && (
            <span className="text-[10px] text-[#6b7280] bg-slate-100 px-1.5 py-0.5 rounded-full">Testnet</span>
          )}
        </div>
        <CaretDown weight="bold" className="w-4 h-4 text-slate-400" />
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute z-20 top-full mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto"
          >
            {CHAINS.map((chain) => (
              <button
                key={chain.id}
                onClick={() => { onSelect(chain); toggle(); }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-[#fafafa] transition-colors text-left"
              >
                <span className={`w-2 h-2 rounded-full ${chain.testnet ? "bg-amber-500" : "bg-[#059669]"}`} />
                <span className="text-[#1d1d1f]">{chain.name}</span>
                {chain.testnet && <span className="text-[10px] text-[#6b7280]">Testnet</span>}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/30 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={spring}
        className="relative w-full max-w-lg bg-white rounded-[2.5rem] shadow-[0_32px_64px_-24px_rgba(0,0,0,0.15)] border border-slate-200/50 overflow-hidden"
      >
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 z-10 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
        >
          <X weight="bold" className="w-4 h-4" />
        </button>

        {/* ---- GRID VIEW ---- */}
        {view === "grid" && (
          <div className="p-8 pt-8 pb-6">
            <h2 className="text-xl font-bold text-[#1d1d1f] mb-1">{t("wallet.connect")}</h2>
            <p className="text-sm text-[#6b7280] mb-6">{t("wallet.choosePrompt")}</p>

            <div className="grid grid-cols-4 gap-3 mb-6">
              {WALLETS.slice(0, 8).map((w) => (
                <WalletCard
                  key={w.id}
                  wallet={w}
                  detected={!!w.detectKey}
                  onSelect={handleWalletSelect}
                />
              ))}
            </div>

            <button
              onClick={() => setView("manualForm")}
              className="w-full flex items-center justify-center gap-2 py-3 text-sm text-[#6b7280] hover:text-[#1d1d1f] border-t border-slate-100 pt-4 transition-colors"
            >
              {t("wallet.manualEntry")}
              <Key weight="regular" className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ---- WALLET CONNECT FORM ---- */}
        {view === "walletForm" && (
          <div className="p-8 pt-8 pb-6">
            <button onClick={handleBackToGrid} className="flex items-center gap-1.5 text-sm text-[#6b7280] hover:text-[#1d1d1f] mb-5 transition-colors">
              <ArrowLeft weight="bold" className="w-4 h-4" />
              {isZh ? "返回钱包列表" : "Back to wallets"}
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-[#fafafa] border border-slate-200/50 flex items-center justify-center text-2xl">
                {WALLETS.find((w) => w.id === selectedWalletId)?.icon || "🔗"}
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#1d1d1f]">{t("wallet.connectWith")} {selectedWalletName}</h2>
                <p className="text-xs text-[#6b7280]">{t("wallet.enterDetails")}</p>
              </div>
            </div>

            <div className="space-y-4">
              {/* Wallet Address */}
              <div>
                <label className="block text-xs font-medium text-[#6b7280] mb-1.5">{t("wallet.walletAddress")}</label>
                <input
                  type="text"
                  value={walletAddress}
                  onChange={(e) => setWalletAddress(e.target.value)}
                  placeholder="0x..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] focus:ring-2 focus:ring-[#0ea5e9]/10 placeholder:text-slate-300"
                />
              </div>

              {/* Chain */}
              {chainDropdown(walletChain, (c) => { setWalletChain(c); setWalletRpc(c.rpcUrl); }, showChainDropdown, () => setShowChainDropdown(!showChainDropdown))}

              {/* RPC */}
              <div>
                <label className="block text-xs font-medium text-[#6b7280] mb-1.5">
                  <Globe weight="regular" className="inline w-3.5 h-3.5 mr-1" />RPC URL
                </label>
                <input
                  type="text"
                  value={walletRpc}
                  onChange={(e) => setWalletRpc(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] focus:ring-2 focus:ring-[#0ea5e9]/10"
                />
              </div>

              {/* Private Key (optional) */}
              <div>
                <label className="block text-xs font-medium text-[#6b7280] mb-1.5">
                  {t("wallet.privateKey")} <span className="text-slate-300 font-normal">({isZh ? "可选" : "optional"})</span>
                </label>
                <div className="relative">
                  <input
                    type={showKey ? "text" : "password"}
                    value={walletPk}
                    onChange={(e) => setWalletPk(e.target.value)}
                    placeholder="0x..."
                    className="w-full px-4 py-2.5 pr-16 rounded-xl border border-slate-200 bg-white text-sm font-mono text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] focus:ring-2 focus:ring-[#0ea5e9]/10 placeholder:text-slate-300"
                  />
                  <button onClick={() => setShowKey(!showKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600">
                    {showKey ? (isZh ? "隐藏" : "Hide") : (isZh ? "显示" : "Show")}
                  </button>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleWalletFormSubmit}
                disabled={!walletAddress.trim() && !walletPk.trim()}
                className={`w-full py-3 rounded-xl font-medium text-white transition-all ${
                  (walletAddress.trim() || walletPk.trim()) ? "bg-[#0ea5e9] hover:bg-sky-600" : "bg-slate-300 cursor-not-allowed"
                }`}
              >
                {t("wallet.connectLaunch")}
              </motion.button>

              <p className="text-[11px] text-slate-400 text-center">{t("wallet.localOnly")}</p>
            </div>
          </div>
        )}

        {/* ---- MANUAL FORM ---- */}
        {view === "manualForm" && (
          <div className="p-8 pt-8 pb-6">
            <button onClick={handleBackToGrid} className="flex items-center gap-1.5 text-sm text-[#6b7280] hover:text-[#1d1d1f] mb-5 transition-colors">
              <ArrowLeft weight="bold" className="w-4 h-4" />
              {isZh ? "返回钱包列表" : "Back to wallets"}
            </button>

            <h2 className="text-xl font-bold text-[#1d1d1f] mb-1">{t("wallet.manualEntry")}</h2>
            <p className="text-sm text-[#6b7280] mb-6">{t("wallet.enterDetails")}</p>

            <div className="space-y-4">
              {chainDropdown(manualChain, (c) => { setManualChain(c); setManualRpc(c.rpcUrl); }, showManualChainDropdown, () => setShowManualChainDropdown(!showManualChainDropdown))}

              <div>
                <label className="block text-xs font-medium text-[#6b7280] mb-1.5">
                  <Globe weight="regular" className="inline w-3.5 h-3.5 mr-1" />RPC URL
                </label>
                <input
                  type="text"
                  value={manualRpc}
                  onChange={(e) => setManualRpc(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-mono text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] focus:ring-2 focus:ring-[#0ea5e9]/10"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6b7280] mb-1.5">{t("wallet.privateKey")}</label>
                <div className="relative">
                  <input
                    type={showManualKey ? "text" : "password"}
                    value={manualPk}
                    onChange={(e) => setManualPk(e.target.value)}
                    placeholder="0x..."
                    className="w-full px-4 py-2.5 pr-16 rounded-xl border border-slate-200 bg-white text-sm font-mono text-[#1d1d1f] focus:outline-none focus:border-[#0ea5e9] focus:ring-2 focus:ring-[#0ea5e9]/10 placeholder:text-slate-300"
                  />
                  <button onClick={() => setShowManualKey(!showManualKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600">
                    {showManualKey ? (isZh ? "隐藏" : "Hide") : (isZh ? "显示" : "Show")}
                  </button>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleManualSubmit}
                disabled={!manualPk.trim()}
                className={`w-full py-3 rounded-xl font-medium text-white transition-all ${manualPk.trim() ? "bg-[#0ea5e9] hover:bg-sky-600" : "bg-slate-300 cursor-not-allowed"}`}
              >
                {t("wallet.connectLaunch")}
              </motion.button>

              <p className="text-[11px] text-slate-400 text-center">{t("wallet.localOnly")}</p>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
