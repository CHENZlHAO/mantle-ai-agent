import { useState, useEffect, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, PaperPlaneTilt, CheckCircle, Link, LinkBreak,
  TelegramLogo, DiscordLogo, SlackLogo, ChatCenteredText, Plugs
} from "@phosphor-icons/react";
import { useI18n } from "../../i18n";

const BACKEND_URL = "http://localhost:8000";

interface Platform {
  id: string; name: string; icon: string; description: string;
  fields: { key: string; label: string; type: string; placeholder: string }[];
  howto: string; docs_url: string;
  connected: boolean; masked_token: string;
}

interface Props { isOpen: boolean; onClose: () => void; }

const iconMap: Record<string, any> = {
  telegram: TelegramLogo, discord: DiscordLogo, slack: SlackLogo,
  feishu: ChatCenteredText, dingtalk: ChatCenteredText,
};

const colorMap: Record<string, string> = {
  telegram: "#24A1DE", discord: "#5865F2", slack: "#4A154B",
  feishu: "#3370FF", dingtalk: "#0089FF",
};

const inputClass = "w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono focus:outline-none focus:border-[#0ea5e9] placeholder:text-slate-300";

const SocialIntegrations = memo(function SocialIntegrations({ isOpen, onClose }: Props) {
  const { lang } = useI18n();
  const isZh = lang === "zh";
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetch(`${BACKEND_URL}/api/social/platforms`)
      .then(r => r.json())
      .then(d => setPlatforms(d.platforms || []))
      .catch(() => {});
  }, [isOpen]);

  const handleConnect = async (platformId: string) => {
    setLoading(platformId);
    const p = platforms.find(p => p.id === platformId);
    if (!p) return;
    const body: any = { platform: platformId, enabled: true };
    if (platformId === "telegram") body.bot_token = formValues[`${platformId}_bot_token`] || "";
    else body.webhook_url = formValues[`${platformId}_webhook_url`] || "";
    try {
      const r = await fetch(`${BACKEND_URL}/api/social/connect`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (r.ok) {
        setMessage({ text: isZh ? `${p.name} 连接成功!` : `${p.name} connected!`, ok: true });
        // Refresh
        const d = await fetch(`${BACKEND_URL}/api/social/platforms`).then(r => r.json());
        setPlatforms(d.platforms || []);
      } else {
        setMessage({ text: isZh ? "连接失败" : "Connection failed", ok: false });
      }
    } catch {
      setMessage({ text: isZh ? "网络错误" : "Network error", ok: false });
    } finally { setLoading(null); }
  };

  const handleDisconnect = async (platformId: string) => {
    setLoading(platformId);
    try {
      await fetch(`${BACKEND_URL}/api/social/disconnect/${platformId}`, { method: "POST" });
      const d = await fetch(`${BACKEND_URL}/api/social/platforms`).then(r => r.json());
      setPlatforms(d.platforms || []);
      setMessage({ text: isZh ? "已断开" : "Disconnected", ok: true });
    } catch { setMessage({ text: isZh ? "失败" : "Failed", ok: false }); }
    finally { setLoading(null); }
  };

  const handleTest = async (platformId: string) => {
    setLoading(platformId);
    try {
      const r = await fetch(`${BACKEND_URL}/api/social/test/${platformId}`, { method: "POST" });
      if (r.ok) setMessage({ text: isZh ? "测试消息已发送!" : "Test message sent!", ok: true });
      else setMessage({ text: isZh ? "发送失败" : "Send failed", ok: false });
    } catch { setMessage({ text: isZh ? "错误" : "Error", ok: false }); }
    finally { setLoading(null); }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-sm p-4"
          onClick={e => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
            className="bg-white rounded-3xl shadow-[0_24px_64px_-16px_rgba(0,0,0,0.15)] w-full max-w-lg max-h-[85dvh] overflow-y-auto"
          >
            {/* Header */}
            <div className="sticky top-0 bg-white/90 backdrop-blur-md z-10 flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#059669]/10 flex items-center justify-center">
                  <Plugs className="w-4 h-4 text-[#059669]" weight="fill" />
                </div>
                <h2 className="text-base font-semibold text-[#1d1d1f]">
                  {isZh ? "社交应用接入" : "Social Integrations"}
                </h2>
              </div>
              <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100"><X className="w-5 h-5 text-[#6b7280]" /></button>
            </div>

            {/* Message toast */}
            <AnimatePresence>
              {message && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className={`mx-6 mt-3 px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-2 ${message.ok ? 'bg-[#059669]/10 text-[#059669]' : 'bg-[#dc2626]/10 text-[#dc2626]'}`}
                  onAnimationEnd={() => setTimeout(() => setMessage(null), 2500)}
                >
                  <CheckCircle weight="fill" className="w-3.5 h-3.5" />{message.text}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Platforms */}
            <div className="px-6 py-4 space-y-3">
              <p className="text-xs text-slate-400 mb-1">
                {isZh ? "连接社交平台以实时接收交易告警、查询状态和下达指令" : "Connect social platforms for real-time alerts, status checks, and commands"}
              </p>

              {platforms.map(platform => {
                const Icon = iconMap[platform.icon] || Plugs;
                const color = colorMap[platform.id] || "#0ea5e9";
                const isExpanded = expanded === platform.id;
                const isConnected = platform.connected;
                const isBusy = loading === platform.id;

                return (
                  <motion.div
                    key={platform.id}
                    whileHover={{ borderColor: isConnected ? "rgba(5,150,105,0.3)" : "rgba(14,165,233,0.2)" }}
                    className={`rounded-2xl border transition-all ${isConnected ? 'border-[#059669]/20 bg-[#059669]/[0.02]' : 'border-slate-200 bg-white'}`}
                  >
                    {/* Platform row */}
                    <div className="flex items-center gap-3 p-4">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: color + "15" }}>
                        <Icon className="w-5 h-5" style={{ color }} weight="fill" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#1d1d1f]">{platform.name}</span>
                          {isConnected && <span className="w-1.5 h-1.5 rounded-full bg-[#059669]" />}
                        </div>
                        <p className="text-xs text-[#6b7280] truncate">{platform.description}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        {isConnected ? (
                          <>
                            <motion.button
                              whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                              onClick={() => handleTest(platform.id)}
                              disabled={isBusy}
                              className="p-1.5 rounded-lg text-[#0ea5e9] hover:bg-[#0ea5e9]/10"
                            >
                              <PaperPlaneTilt className="w-4 h-4" weight="fill" />
                            </motion.button>
                            <motion.button
                              whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                              onClick={() => handleDisconnect(platform.id)}
                              disabled={isBusy}
                              className="p-1.5 rounded-lg text-[#dc2626] hover:bg-red-50"
                            >
                              <LinkBreak className="w-4 h-4" weight="fill" />
                            </motion.button>
                          </>
                        ) : (
                          <motion.button
                            whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                            onClick={() => setExpanded(isExpanded ? null : platform.id)}
                            className="p-1.5 rounded-lg text-[#0ea5e9] hover:bg-[#0ea5e9]/10"
                          >
                            <Link className="w-4 h-4" weight="fill" />
                          </motion.button>
                        )}
                      </div>
                    </div>

                    {/* Expanded config form */}
                    <AnimatePresence>
                      {isExpanded && !isConnected && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="px-4 pb-4 space-y-3 border-t border-slate-100 pt-3 mx-4">
                            {/* How-to */}
                            <div className="text-[11px] text-slate-400 leading-relaxed whitespace-pre-line bg-[#fafafa] rounded-xl p-3">
                              {platform.howto}
                            </div>

                            {/* Fields */}
                            {platform.fields.map(field => (
                              <div key={field.key}>
                                <label className="block text-xs font-medium text-[#6b7280] mb-1">{field.label}</label>
                                <input
                                  type="password"
                                  className={inputClass}
                                  placeholder={field.placeholder}
                                  value={formValues[`${platform.id}_${field.key}`] || ""}
                                  onChange={e => setFormValues(prev => ({ ...prev, [`${platform.id}_${field.key}`]: e.target.value }))}
                                />
                              </div>
                            ))}

                            {/* Connect button */}
                            <div className="flex items-center gap-2 pt-1">
                              <motion.button
                                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                                onClick={() => handleConnect(platform.id)}
                                disabled={isBusy}
                                className="flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-medium transition-colors disabled:opacity-50"
                                style={{ backgroundColor: color }}
                              >
                                {isBusy ? (
                                  <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
                                    <Plugs className="w-3.5 h-3.5" />
                                  </motion.div>
                                ) : (
                                  <Link weight="bold" className="w-3.5 h-3.5" />
                                )}
                                {isZh ? "连接" : "Connect"}
                              </motion.button>
                              {platform.docs_url && (
                                <a href={platform.docs_url} target="_blank" rel="noopener"
                                  className="text-[10px] text-slate-400 hover:text-[#0ea5e9] transition-colors">
                                  {isZh ? "查看文档 →" : "View docs →"}
                                </a>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Connected badge */}
                    {isConnected && (
                      <div className="px-4 pb-3 mx-4 text-[10px] text-slate-400 border-t border-slate-100 pt-2">
                        {platform.masked_token ? `${isZh ? 'Token:' : 'Token:'} ${platform.masked_token}` : (isZh ? '已连接' : 'Connected')}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});

export default SocialIntegrations;
