import { ReactNode, useCallback } from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import clsx from "clsx";

interface Tab {
  id: string;
  label: string;
  icon: LucideIcon;
  content?: ReactNode;
}

interface AnimatedTabsProps {
  tabs: Tab[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}

export default function AnimatedTabs({
  tabs,
  activeTab,
  onChange,
  className = "",
}: AnimatedTabsProps) {
  const handleChange = useCallback(
    (id: string) => () => onChange(id),
    [onChange]
  );

  return (
    <div className={clsx("flex items-center gap-1 p-1 glass rounded-xl", className)}>
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        const Icon = tab.icon;

        return (
          <button
            key={tab.id}
            onClick={handleChange(tab.id)}
            className={clsx(
              "relative flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors z-10",
              isActive ? "text-white" : "text-slate-400 hover:text-slate-200"
            )}
          >
            {isActive && (
              <motion.div
                layoutId="tab-indicator"
                className="absolute inset-0 bg-gradient-to-r from-indigo-500/80 to-violet-500/80 rounded-lg"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
            <Icon className="w-4 h-4 relative z-10" />
            <span className="relative z-10">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
