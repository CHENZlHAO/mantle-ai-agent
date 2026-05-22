import { memo } from "react";
import { motion } from "framer-motion";
import { Play, Stop, Lightning, Circle, Database, ShieldCheck, Lightbulb, Rocket, FileText } from "@phosphor-icons/react";
import { useAgentStore } from "../../hooks/useAgent";
import { useI18n } from "../../i18n";
import { useCountUp } from "../../hooks/useCountUp";
import { formatDuration } from "../../utils/format";

const BACKEND_URL = "http://localhost:8000";

const agentNodes = [
  {id:"data_collector",label:"Data Collector",icon:Database},
  {id:"risk_manager",label:"Risk Manager",icon:ShieldCheck},
  {id:"strategist",label:"Strategist",icon:Lightbulb},
  {id:"executor",label:"Executor",icon:Rocket},
  {id:"recorder",label:"Recorder",icon:FileText},
];

async function callAgent(action: "start" | "stop" | "trigger") {
  try {
    await fetch(`${BACKEND_URL}/api/agent/${action === "trigger" ? "trigger" : action}`, {
      method: "POST",
    });
  } catch { /* ignore network errors */ }
}

const AgentStatus = memo(function AgentStatus() {
  const agentStatus = useAgentStore(s=>s.agentStatus);
  const { t } = useI18n();
  const cTrades = useCountUp(agentStatus.totalTrades, {duration:800});
  const cSuccess = useCountUp(agentStatus.successfulTrades, {duration:800});
  const cWinRate = useCountUp(agentStatus.winRate, {duration:800});
  const cPnl = useCountUp(agentStatus.totalPnl, {duration:800});

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Circle className={`w-3 h-3 ${agentStatus.running?"text-[#059669]":"text-[#6b7280]"}`} weight="fill"/>
            {agentStatus.running && <motion.div className="absolute inset-0 rounded-full bg-[#059669]/30" animate={{scale:[1,2.5],opacity:[0.6,0]}} transition={{duration:1.5,repeat:Infinity}}/>}
          </div>
          <div>
            <h3 className="text-sm font-medium text-[#1d1d1f]">{t("agent.status")}</h3>
            <p className="text-xs text-[#6b7280]">{agentStatus.running ? `${t("agent.running")} · ${formatDuration(agentStatus.uptime)}` : t("agent.stopped")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {agentStatus.running ? (
            <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}} onClick={() => callAgent("stop")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#dc2626]/10 text-[#dc2626] border border-[#dc2626]/20 text-xs font-medium">
              <Stop className="w-3 h-3" weight="fill"/>{t("agent.stop")}
            </motion.button>
          ) : (
            <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}} onClick={() => callAgent("start")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#059669]/10 text-[#059669] border border-[#059669]/20 text-xs font-medium">
              <Play className="w-3 h-3" weight="fill"/>{t("agent.start")}
            </motion.button>
          )}
          <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}} onClick={() => callAgent("trigger")}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0ea5e9]/10 text-[#0ea5e9] border border-[#0ea5e9]/20 text-xs font-medium">
            <Lightning className="w-3 h-3" weight="fill"/>{t("agent.triggerOnce")}
          </motion.button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="p-3 rounded-xl bg-[#fafafa] border border-slate-200/50">
          <p className="text-xs text-[#6b7280] mb-1">{t("dashboard.totalTrades")}</p>
          <p className="text-lg font-bold text-[#1d1d1f] font-mono">{Math.round(cTrades)}</p>
        </div>
        <div className="p-3 rounded-xl bg-[#fafafa] border border-slate-200/50">
          <p className="text-xs text-[#6b7280] mb-1">{t("trade.confirmed")}</p>
          <p className="text-lg font-bold text-[#059669] font-mono">{Math.round(cSuccess)}</p>
        </div>
        <div className="p-3 rounded-xl bg-[#fafafa] border border-slate-200/50">
          <p className="text-xs text-[#6b7280] mb-1">{t("dashboard.winRate")}</p>
          <p className="text-lg font-bold text-[#0ea5e9] font-mono">{cWinRate.toFixed(1)}%</p>
        </div>
        <div className="p-3 rounded-xl bg-[#fafafa] border border-slate-200/50">
          <p className="text-xs text-[#6b7280] mb-1">{t("dashboard.totalPnl")}</p>
          <p className={`text-lg font-bold font-mono ${agentStatus.totalPnl>=0?"text-[#059669]":"text-[#dc2626]"}`}>
            {agentStatus.totalPnl>=0?"+":""}${cPnl.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Node pipeline */}
      <div className="relative flex items-center justify-between px-4">
        <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{zIndex:0}}>
          {agentNodes.slice(0,-1).map((_,i) => {
            const x1 = `${(i/(agentNodes.length-1))*100}%`;
            const x2 = `${((i+1)/(agentNodes.length-1))*100}%`;
            return <line key={i} x1={`calc(${x1} + 28px)`} y1="28px" x2={`calc(${x2} - 28px)`} y2="28px" stroke="rgba(14,165,233,0.2)" strokeWidth="2" strokeDasharray="6 4"/>;
          })}
        </svg>
        {agentNodes.map((node,i) => {
          const isActive = node.id === agentStatus.currentNode;
          const isPast = agentStatus.running && agentNodes.findIndex(n => n.id === agentStatus.currentNode) > i;
          const Icon = node.icon;
          return (
            <motion.div key={node.id} initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} transition={{type:"spring",stiffness:100,damping:20,delay:i*0.08}}
              className="relative z-10 flex flex-col items-center" style={{flex:1}}>
              <div className="relative">
                {isActive && <motion.div className="absolute inset-0 -m-2 rounded-2xl bg-[#0ea5e9]/10" animate={{boxShadow:["0 0 10px rgba(14,165,233,0.15)","0 0 25px rgba(14,165,233,0.3)","0 0 10px rgba(14,165,233,0.15)"]}} transition={{duration:2,repeat:Infinity}}/>}
                <motion.div whileHover={{scale:1.12,rotate:isActive?0:(i%2===0?3:-3)}}
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all ${
                    isActive?"bg-[#0ea5e9] shadow-lg shadow-[#0ea5e9]/30":
                    isPast?"bg-[#0ea5e9]/15 border border-[#0ea5e9]/20":
                    "bg-[#fafafa] border border-slate-200/50"
                  }`}>
                  <Icon className={`w-6 h-6 ${isActive?"text-white":isPast?"text-[#0ea5e9]":"text-[#6b7280]"}`} weight={isActive?"fill":"regular"}/>
                </motion.div>
              </div>
              <p className={`mt-2 text-xs font-medium text-center ${isActive?"text-[#1d1d1f]":isPast?"text-[#6b7280]":"text-slate-300"}`}>
                {node.label}
              </p>
            </motion.div>
          );
        })}
      </div>
    </>
  );
});

export default AgentStatus;
