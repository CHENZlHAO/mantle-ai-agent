import { useState, useEffect, memo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Warning, Info, ShieldCheck, X } from "@phosphor-icons/react";
import { useAgentStore } from "../../hooks/useAgent";
import { useI18n } from "../../i18n";
import { formatTimeAgo } from "../../utils/format";
import type { RiskAlert as RA } from "../../types";

const sevCfg: Record<string,{icon:typeof Warning;bg:string;border:string;text:string;bar:string;dur:number}> = {
  critical:{icon:Warning,bg:"bg-[#dc2626]/5",border:"border-[#dc2626]/20",text:"text-[#dc2626]",bar:"bg-[#dc2626]",dur:30000},
  high:{icon:Warning,bg:"bg-orange-500/[0.05]",border:"border-orange-500/20",text:"text-orange-500",bar:"bg-orange-500",dur:20000},
  medium:{icon:Warning,bg:"bg-amber-500/[0.05]",border:"border-amber-500/20",text:"text-amber-500",bar:"bg-amber-500",dur:15000},
  low:{icon:Info,bg:"bg-[#0ea5e9]/5",border:"border-[#0ea5e9]/20",text:"text-[#0ea5e9]",bar:"bg-[#0ea5e9]",dur:10000},
};

function AlertCard({alert,onDismiss}:{alert:RA;onDismiss:(id:string)=>void}) {
  const [progress,setProgress]=useState(100);
  const c=sevCfg[alert.severity]||sevCfg.low; const Icon=c.icon;
  useEffect(()=>{const st=Date.now();const iv=setInterval(()=>{const e=Date.now()-st;const r=Math.max(0,100-(e/c.dur)*100);setProgress(r);if(r<=0){clearInterval(iv);onDismiss(alert.id);}},100);return ()=>clearInterval(iv);},[alert.id,c.dur,onDismiss]);
  return (
    <motion.div initial={{x:300,opacity:0}} animate={{x:0,opacity:1}} exit={{x:300,opacity:0}} transition={{type:"spring",stiffness:100,damping:20}}
      className={`relative overflow-hidden rounded-xl ${c.bg} border ${c.border} p-4`}>
      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-black/5"><motion.div className={`h-full ${c.bar}`} style={{width:`${progress}%`}}/></div>
      <div className="flex items-start gap-3">
        <Icon className={`w-5 h-5 ${c.text} shrink-0 mt-0.5`} weight="fill"/>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2"><h4 className={`text-sm font-medium ${c.text}`}>{alert.title}</h4><button onClick={()=>onDismiss(alert.id)} className="p-1 rounded-lg hover:bg-black/5 text-[#6b7280]"><X className="w-3.5 h-3.5" weight="bold"/></button></div>
          <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">{alert.message}</p>
          <div className="flex items-center justify-between mt-2"><span className="text-xs text-[#6b7280] font-mono">{formatTimeAgo(alert.timestamp)}</span>{alert.value!==undefined&&alert.threshold!==undefined&&<span className="text-xs text-[#6b7280]">{alert.value}/{alert.threshold} threshold</span>}</div>
        </div>
      </div>
    </motion.div>
  );
}

const RiskAlerts = memo(function RiskAlerts() {
  const alerts=useAgentStore(s=>s.riskAlerts); const rm=useAgentStore(s=>s.removeRiskAlert); const {t}=useI18n();
  const dismiss=useCallback((id:string)=>rm(id),[rm]);
  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-[#0ea5e9]" weight="duotone"/><span className="text-sm font-medium text-[#6b7280]">{t("risk.alerts")}</span></div>
        <span className="text-xs text-[#6b7280]">{alerts.length} active</span>
      </div>
      <div className="space-y-3 max-h-[400px] overflow-y-auto">
        <AnimatePresence mode="popLayout">
          {alerts.length===0?(
            <div className="py-8 text-center"><ShieldCheck className="w-8 h-8 text-slate-200 mx-auto mb-2" weight="duotone"/><p className="text-sm text-[#6b7280]">{t("risk.noAlerts")}</p></div>
          ):alerts.map(a=><AlertCard key={a.id} alert={a} onDismiss={dismiss}/>)}
        </AnimatePresence>
      </div>
    </>
  );
});

export default RiskAlerts;
