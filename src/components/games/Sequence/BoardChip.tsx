"use client";

import React from "react";
import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import { SequenceTeam } from "@/lib/sequenceData";

interface BoardChipProps {
  team: SequenceTeam;
  isLocked?: boolean;
  isRecent?: boolean;
}

const TEAM_STYLES: Record<
  SequenceTeam,
  { bg: string; ring: string; border: string; glow: string }
> = {
  blue: {
    bg: "from-blue-500 to-blue-700",
    ring: "border-blue-200/70",
    border: "border-blue-900",
    glow: "rgba(59, 130, 246, 0.55)",
  },
  green: {
    bg: "from-emerald-400 to-emerald-700",
    ring: "border-emerald-100/70",
    border: "border-emerald-950",
    glow: "rgba(16, 185, 129, 0.55)",
  },
  red: {
    bg: "from-rose-500 to-rose-700",
    ring: "border-rose-200/70",
    border: "border-rose-950",
    glow: "rgba(244, 63, 94, 0.55)",
  },
};

export function BoardChip({
  team,
  isLocked = false,
  isRecent = false,
}: BoardChipProps) {
  const style = TEAM_STYLES[team];

  return (
    <motion.div
      initial={{ scale: 1.55, y: -12, opacity: 0 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      exit={{ scale: 0.2, opacity: 0, rotate: 45 }}
      transition={{ type: "spring", stiffness: 460, damping: 24 }}
      className="relative w-[78%] h-[78%] max-w-[38px] max-h-[38px] aspect-square flex items-center justify-center pointer-events-none select-none"
    >
      {/* Placement ripple on recent chip */}
      {isRecent && (
        <motion.span
          initial={{ scale: 0.85, opacity: 0.85 }}
          animate={{ scale: 1.45, opacity: 0 }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
          className="absolute inset-0 rounded-full border-2 border-white/80"
        />
      )}

      {/* Main 3D poker chip disc */}
      <div
        className={`w-full h-full rounded-full bg-gradient-to-br ${style.bg} border-2 ${
          isLocked ? "border-amber-300 ring-2 ring-amber-400/70" : style.border
        } shadow-[0_4px_10px_rgba(0,0,0,0.45),inset_0_2px_3px_rgba(255,255,255,0.4)] flex items-center justify-center relative`}
        style={{
          boxShadow: isRecent
            ? `0 0 14px ${style.glow}, 0 4px 8px rgba(0,0,0,0.45)`
            : undefined,
        }}
      >
        {/* Dashed inner poker-chip ring */}
        <div
          className={`w-[74%] h-[74%] rounded-full border border-dashed ${style.ring} flex items-center justify-center`}
        >
          {isLocked ? (
            <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-200 drop-shadow" />
          ) : (
            <div className="w-1.5 h-1.5 rounded-full bg-white/40" />
          )}
        </div>
      </div>
    </motion.div>
  );
}
