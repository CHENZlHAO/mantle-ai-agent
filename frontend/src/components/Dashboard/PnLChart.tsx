import { useState, memo, useMemo } from "react";
import { motion } from "framer-motion";
import { ChartLineUp } from "@phosphor-icons/react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { useAgentStore } from "../../hooks/useAgent";
import { useI18n } from "../../i18n";

type TimeRange = "1h" | "24h" | "7d" | "30d";
const timeRanges: { key: TimeRange; label: string }[] = [
  { key: "1h", label: "1H" }, { key: "24h", label: "24H" }, { key: "7d", label: "7D" }, { key: "30d", label: "30D" },
];

function generatePnLData(range: TimeRange) {
  const points = range === "1h" ? 12 : range === "24h" ? 24 : range === "7d" ? 7 : 30;
  const data: { name: string; pnl: number }[] = [];
  let cumulative = 0;
  for (let i = 0; i < points; i++) {
    const change = (Math.random() - 0.45) * (range === "1h" ? 50 : range === "24h" ? 100 : 300);
    cumulative += change;
    const label = range === "1h" ? `${(points-i)*5}m` : range === "24h" ? `${(points-i)}h` : range === "7d" ? `Day ${i+1}` : `${i+1}`;
    data.push({ name: label, pnl: Math.round(cumulative * 100) / 100 });
  }
  return data;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  const v = payload[0].value;
  return (
    <div className="bg-white rounded-xl border border-slate-200/50 px-3 py-2 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.08)]">
      <p className="text-xs text-[#6b7280] mb-0.5">{label}</p>
      <p className={`text-sm font-mono font-semibold ${v>=0?'text-[#059669]':'text-[#dc2626]'}`}>{v>=0?'+':''}${v.toFixed(2)}</p>
    </div>
  );
};

const PnLChart = memo(function PnLChart() {
  const [range, setRange] = useState<TimeRange>("24h");
  const totalPnl = useAgentStore((s) => s.agentStatus.totalPnl);
  const demoMode = useAgentStore((s) => s.demoMode);
  const { t } = useI18n();
  const data = useMemo(() => (demoMode ? generatePnLData(range) : []), [range, demoMode]);
  const isPositive = totalPnl >= 0;

  if (!demoMode) {
    return (
      <div className="py-12 text-center">
        <ChartLineUp className="w-10 h-10 text-slate-200 mx-auto mb-3" weight="duotone" />
        <p className="text-sm text-[#6b7280]">{t("hero.connectPrompt")}</p>
        <p className="text-xs text-slate-400 mt-1">{t("hero.demo")}</p>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <ChartLineUp className="w-5 h-5 text-[#0ea5e9]" weight="duotone" />
          <span className="text-sm font-medium text-[#6b7280]">{t("dashboard.portfolioPerformance")}</span>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#fafafa] rounded-xl">
          {timeRanges.map((r) => (
            <button key={r.key} onClick={() => setRange(r.key)}
              className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${range===r.key?'text-white':'text-[#6b7280] hover:text-[#1d1d1f]'}`}>
              {range===r.key && <motion.div layoutId="pnl-range" className="absolute inset-0 bg-[#0ea5e9] rounded-lg" transition={{type:"spring",stiffness:100,damping:20}} />}
              <span className="relative z-10">{r.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="pnlGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isPositive?'#059669':'#dc2626'} stopOpacity={0.2} />
                <stop offset="100%" stopColor={isPositive?'#059669':'#dc2626'} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.06)" />
            <XAxis dataKey="name" tick={{fill:'#6b7280',fontSize:11}} axisLine={false} tickLine={false} />
            <YAxis tick={{fill:'#6b7280',fontSize:11}} axisLine={false} tickLine={false} tickFormatter={(v)=>`$${v}`} />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="pnl" stroke={isPositive?'#059669':'#dc2626'} strokeWidth={2} fill="url(#pnlGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="text-xs text-[#6b7280]">{t("dashboard.totalPnl")}</span>
        <span className={`text-lg font-mono font-bold ${isPositive?'text-[#059669]':'text-[#dc2626]'}`}>
          {isPositive?'+':''}${totalPnl.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}
        </span>
      </div>
    </>
  );
});

export default PnLChart;
