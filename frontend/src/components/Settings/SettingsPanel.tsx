import { useState, useEffect, memo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Gear, FloppyDisk, CheckCircle, Wallet, ArrowsLeftRight, Fingerprint } from "@phosphor-icons/react";
import { useI18n } from "../../i18n";

const BACKEND_URL = "http://localhost:8000";

interface ConfigData {
  erc8004_contract_address: string;
  agent_id: string;
  payment_contract_address: string;
  merchant_moe_router: string;
  agni_finance_router: string;
  izumi_router: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const inputClass = "w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-[#1d1d1f] font-mono focus:outline-none focus:border-[#0ea5e9] focus:ring-1 focus:ring-[#0ea5e9]/20 placeholder:text-slate-300 transition-all";
const labelClass = "block text-xs font-medium text-[#6b7280] mb-1.5";

function SectionHeader({ icon: Icon, title }: { icon: any; title: string }) {
  return (
    <div className="flex items-center gap-2 mb-3 pt-4 first:pt-0 border-t border-slate-100 first:border-0">
      <Icon className="w-4 h-4 text-[#0ea5e9]" weight="duotone" />
      <span className="text-sm font-semibold text-[#1d1d1f]">{title}</span>
    </div>
  );
}

const SettingsPanel = memo(function SettingsPanel({ isOpen, onClose }: Props) {
  const { lang } = useI18n();
  const isZh = lang === "zh";
  const [config, setConfig] = useState<ConfigData>({
    erc8004_contract_address: "", agent_id: "", payment_contract_address: "",
    merchant_moe_router: "", agni_finance_router: "", izumi_router: "",
  });
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    fetch(`${BACKEND_URL}/api/config`)
      .then((r) => r.json())
      .then((data) => setConfig({
        erc8004_contract_address: data.erc8004_contract_address || "",
        agent_id: data.agent_id || "",
        payment_contract_address: data.payment_contract_address || "",
        merchant_moe_router: data.merchant_moe_router || "",
        agni_finance_router: data.agni_finance_router || "",
        izumi_router: data.izumi_router || "",
      }))
      .catch(() => setError(isZh ? "获取配置失败" : "Failed to fetch config"));
  }, [isOpen, isZh]);

  const handleSave = useCallback(async () => {
    setLoading(true); setError(""); setSaved(false);
    try {
      const res = await fetch(`${BACKEND_URL}/api/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error("Save failed");
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setError(isZh ? "保存失败" : "Save failed");
    } finally { setLoading(false); }
  }, [config, isZh]);

  const update = (key: keyof ConfigData, value: string) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
            className="bg-white rounded-3xl shadow-[0_24px_64px_-16px_rgba(0,0,0,0.15)] w-full max-w-lg max-h-[85dvh] overflow-y-auto"
          >
            <div className="sticky top-0 bg-white/90 backdrop-blur-md z-10 flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#0ea5e9]/10 flex items-center justify-center">
                  <Gear className="w-4 h-4 text-[#0ea5e9]" weight="fill" />
                </div>
                <h2 className="text-base font-semibold text-[#1d1d1f]">
                  {isZh ? "合约配置" : "Contract Settings"}
                </h2>
              </div>
              <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 transition-colors">
                <X className="w-5 h-5 text-[#6b7280]" />
              </button>
            </div>

            <div className="px-6 py-4 space-y-2">
              <SectionHeader icon={Fingerprint} title={isZh ? "智能体身份 (ERC-8004)" : "Agent Identity (ERC-8004)"} />
              <div>
                <label className={labelClass}>{isZh ? "ERC-8004 合约地址" : "ERC-8004 Contract Address"}</label>
                <input type="text" className={inputClass}
                  placeholder="0x8004A3718bD35CF767BC0E718bf21Ec4073502f0"
                  value={config.erc8004_contract_address}
                  onChange={(e) => update("erc8004_contract_address", e.target.value)} />
                <p className="text-[10px] text-slate-400 mt-1 ml-1">
                  {isZh ? "Byreal 提供的 ERC-8004 身份 NFT 合约地址" : "ERC-8004 identity NFT contract from Byreal"}
                </p>
              </div>
              <div>
                <label className={labelClass}>Agent ID</label>
                <input type="text" className={inputClass}
                  placeholder="0x0000...0001"
                  value={config.agent_id}
                  onChange={(e) => update("agent_id", e.target.value)} />
              </div>

              <SectionHeader icon={Wallet} title={isZh ? "A2A 支付合约" : "A2A Payment Contract"} />
              <div>
                <label className={labelClass}>{isZh ? "支付合约地址" : "Payment Contract Address"}</label>
                <input type="text" className={inputClass} placeholder="0x..."
                  value={config.payment_contract_address}
                  onChange={(e) => update("payment_contract_address", e.target.value)} />
                <p className="text-[10px] text-slate-400 mt-1 ml-1">
                  {isZh ? "部署 AgentPayment.sol 后填入，开启链上 A2A 支付" : "Fill after deploying AgentPayment.sol to enable on-chain A2A payments"}
                </p>
              </div>

              <SectionHeader icon={ArrowsLeftRight} title={isZh ? "DEX 路由地址" : "DEX Router Addresses"} />
              <div className="space-y-3">
                {[{ key: "merchant_moe_router", label: "Merchant Moe", placeholder: "0x726153B847D1C5e37F0b9849536aD1782fa738D0" },
                  { key: "agni_finance_router", label: "Agni Finance", placeholder: "0xca880b2Be4a25F0e86d4F80B5Aa783288EF7eD98" },
                  { key: "izumi_router", label: "iZUMi Finance", placeholder: "0x8b0Faf4C3455FD64d2ab9A4Ef2521Cf93666BCa2" },
                ].map((item) => (
                  <div key={item.key}>
                    <label className={labelClass}>{item.label}</label>
                    <input type="text" className={inputClass} placeholder={item.placeholder}
                      value={config[item.key as keyof ConfigData]}
                      onChange={(e) => update(item.key as keyof ConfigData, e.target.value)} />
                  </div>
                ))}
              </div>

              {error && <p className="text-xs text-[#dc2626] mt-2">{error}</p>}
            </div>

            <div className="sticky bottom-0 bg-white/90 backdrop-blur-md px-6 py-4 border-t border-slate-100 flex items-center justify-between">
              <p className="text-xs text-slate-400">
                {isZh ? "修改后需重启后端生效" : "Restart backend after saving"}
              </p>
              <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                onClick={handleSave} disabled={loading}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0ea5e9] text-white text-sm font-medium hover:bg-sky-600 transition-colors disabled:opacity-50">
                {saved ? (
                  <><CheckCircle weight="fill" className="w-4 h-4" />{isZh ? "已保存" : "Saved"}</>
                ) : loading ? (
                  <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
                    <Gear className="w-4 h-4" weight="fill" />
                  </motion.div>
                ) : (
                  <><FloppyDisk weight="bold" className="w-4 h-4" />{isZh ? "保存配置" : "Save Settings"}</>
                )}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});

export default SettingsPanel;
