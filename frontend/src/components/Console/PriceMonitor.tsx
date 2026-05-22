import { useState, useEffect, memo, useCallback } from "react";
import { motion } from "framer-motion";
import { ChartLineUp } from "@phosphor-icons/react";
import Sparkline from "../shared/Sparkline";
import { useAgentStore } from "../../hooks/useAgent";
import { useI18n } from "../../i18n";
import { formatPercent } from "../../utils/format";

const accentColors: Record<string,string>={MNT:"#0ea5e9",WETH:"#0ea5e9",USDT:"#059669",USDC:"#0ea5e9"};

const PriceMonitor = memo(function PriceMonitor() {
  const prices=useAgentStore(s=>s.prices); const {t}=useI18n();
  const [flashMap,setFlashMap]=useState<Record<string,"up"|"down"|null>>({});
  const handleFlash=useCallback((sym:string,dir:"up"|"down")=>{setFlashMap(p=>({...p,[sym]:dir}));setTimeout(()=>setFlashMap(p=>({...p,[sym]:null})),500);},[]);
  useEffect(()=>{const iv=setInterval(()=>{const syms=Object.keys(prices);const s=syms[Math.floor(Math.random()*syms.length)];if(prices[s])handleFlash(s,Math.random()>0.5?"up":"down");},2000);return ()=>clearInterval(iv);},[prices,handleFlash]);
  return (
    <>
      <div className="flex items-center gap-2 mb-5"><ChartLineUp className="w-5 h-5 text-[#0ea5e9]" weight="duotone"/><span className="text-sm font-medium text-[#6b7280]">{t("price.monitor")}</span></div>
      <div className="grid grid-cols-2 gap-3">
        {Object.entries(prices).map(([sym,data],i)=>{const f=flashMap[sym];const ac=accentColors[sym]||"#0ea5e9";return(
          <motion.div key={sym} initial={{opacity:0,scale:0.95}} animate={{opacity:1,scale:1}} transition={{type:"spring",stiffness:100,damping:20,delay:i*0.05}}>
            <div className={`p-3 rounded-2xl bg-[#fafafa] border transition-all duration-300 ${f==="up"?"border-[#059669]/30 shadow-[0_0_12px_rgba(5,150,105,0.08)]":f==="down"?"border-[#dc2626]/30 shadow-[0_0_12px_rgba(220,38,38,0.08)]":"border-slate-200/50"}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold" style={{backgroundColor:ac}}>{sym.slice(0,2)}</div><span className="text-sm font-medium text-[#1d1d1f]">{sym}</span></div>
                <span className={`text-xs font-mono ${data.change24h>=0?"text-[#059669]":"text-[#dc2626]"}`}>{formatPercent(data.change24h)}</span>
              </div>
              <p className="text-lg font-bold text-[#1d1d1f] font-mono">${sym==="WETH"?data.price.toFixed(2):sym==="MNT"?data.price.toFixed(4):data.price.toFixed(2)}</p>
              <div className="mt-2"><Sparkline data={data.history||[]} color={ac} width={140} height={28} fill/></div>
            </div>
          </motion.div>
        );})}
      </div>
    </>
  );
});

export default PriceMonitor;
