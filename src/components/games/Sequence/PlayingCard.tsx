"use client";

import React from "react";
import { motion } from "framer-motion";
import { Eye, Sparkles } from "lucide-react";
import {
  BoardCellCard,
  CardCode,
  isOneEyedJack,
  isTwoEyedJack,
  parseCard,
} from "@/lib/sequenceData";

interface PlayingCardProps {
  card: BoardCellCard;
  variant?: "board" | "hand" | "mini";
  isSelected?: boolean;
  isDead?: boolean;
  isTargetHighlight?: boolean;
  isTwinHighlight?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export function PlayingCard({
  card,
  variant = "board",
  isSelected = false,
  isDead = false,
  isTargetHighlight = false,
  isTwinHighlight = false,
  disabled = false,
  onClick,
  onMouseEnter,
  onMouseLeave,
}: PlayingCardProps) {
  if (card === "FREE") {
    return (
      <div
        className={`relative w-full h-full rounded-[6px] sm:rounded-lg bg-[#fcfbf7] border border-slate-300/80 flex items-center justify-center overflow-hidden select-none shadow-sm ${
          variant === "board" ? "p-1" : "p-2"
        }`}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-amber-50/70 via-transparent to-teal-50/70 pointer-events-none" />
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
          className="relative flex items-center justify-center w-4/5 h-4/5 max-w-[36px] max-h-[36px]"
        >
          <svg viewBox="0 0 64 64" className="w-full h-full text-slate-800">
            <circle
              cx="32"
              cy="32"
              r="28"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeDasharray="6 3"
            />
            <circle
              cx="32"
              cy="32"
              r="21"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle cx="32" cy="18" r="2.5" fill="currentColor" />
            <circle cx="46" cy="32" r="2.5" fill="currentColor" />
            <circle cx="32" cy="46" r="2.5" fill="currentColor" />
            <circle cx="18" cy="32" r="2.5" fill="currentColor" />
          </svg>
        </motion.div>
        <span className="absolute text-[7px] sm:text-[8px] font-black tracking-tighter text-slate-900 bg-[#fcfbf7]/90 px-1 rounded">
          FREE
        </span>
      </div>
    );
  }

  const { rank, isRed, symbol } = parseCard(card as CardCode);
  const twoEyed = isTwoEyedJack(card as CardCode);
  const oneEyed = isOneEyedJack(card as CardCode);

  if (variant === "mini") {
    return (
      <div className="w-9 h-12 rounded-md bg-[#fcfbf7] border border-slate-300 shadow-sm flex flex-col items-center justify-between p-1 select-none shrink-0">
        <span
          className={`text-[10px] font-black leading-none self-start ${
            isRed ? "text-red-600" : "text-zinc-900"
          }`}
        >
          {rank}
        </span>
        <span
          className={`text-sm leading-none ${
            isRed ? "text-red-600" : "text-zinc-900"
          }`}
        >
          {symbol}
        </span>
        <span className="text-[7px] font-bold text-slate-400 leading-none self-end">
          {twoEyed ? "2E" : oneEyed ? "1E" : ""}
        </span>
      </div>
    );
  }

  if (variant === "hand") {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        disabled={disabled}
        whileHover={!disabled ? { y: -12, scale: 1.04 } : undefined}
        whileTap={!disabled ? { scale: 0.96 } : undefined}
        animate={
          isSelected
            ? { y: -16, scale: 1.06 }
            : { y: 0, scale: 1 }
        }
        transition={{ type: "spring", stiffness: 380, damping: 24 }}
        className={`relative w-16 h-24 sm:w-20 sm:h-28 rounded-xl bg-[#fcfbf7] flex flex-col items-center justify-center p-2 select-none transition-shadow cursor-pointer ${
          isSelected
            ? "ring-4 ring-amber-400 shadow-[0_12px_28px_-4px_rgba(251,191,36,0.55)] border-2 border-amber-500"
            : isDead
            ? "ring-2 ring-rose-500/80 border-2 border-rose-400 opacity-90"
            : twoEyed
            ? "border-2 border-amber-400/80 shadow-lg"
            : oneEyed
            ? "border-2 border-rose-400/80 shadow-lg"
            : "border border-slate-300 shadow-md hover:shadow-xl"
        } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
      >
        {/* Top corner */}
        <div
          className={`absolute top-1.5 left-2 flex flex-col items-center leading-none ${
            isRed ? "text-red-600" : "text-zinc-900"
          }`}
        >
          <span className="text-xs sm:text-sm font-black tracking-tight">
            {rank}
          </span>
          <span className="text-[11px] sm:text-xs">{symbol}</span>
        </div>

        {/* Center pip / Jack badge */}
        <div className="flex flex-col items-center justify-center">
          <span
            className={`text-2xl sm:text-3xl leading-none ${
              isRed ? "text-red-600" : "text-zinc-900"
            }`}
          >
            {symbol}
          </span>
          {(twoEyed || oneEyed) && (
            <span
              className={`mt-1 px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-black uppercase tracking-wider flex items-center gap-0.5 ${
                twoEyed
                  ? "bg-amber-100 text-amber-800 border border-amber-300"
                  : "bg-rose-100 text-rose-800 border border-rose-300"
              }`}
            >
              {twoEyed ? (
                <>
                  <Sparkles size={8} />
                  <span>WILD</span>
                </>
              ) : (
                <>
                  <Eye size={8} />
                  <span>REMOVE</span>
                </>
              )}
            </span>
          )}
        </div>

        {/* Bottom corner */}
        <div
          className={`absolute bottom-1.5 right-2 flex flex-col items-center leading-none rotate-180 ${
            isRed ? "text-red-600" : "text-zinc-900"
          }`}
        >
          <span className="text-xs sm:text-sm font-black tracking-tight">
            {rank}
          </span>
          <span className="text-[11px] sm:text-xs">{symbol}</span>
        </div>

        {isDead && (
          <span className="absolute -top-2 -right-2 bg-rose-600 text-white text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full shadow border border-white">
            Dead
          </span>
        )}
      </motion.button>
    );
  }

  // Board cell card
  return (
    <div
      className={`relative w-full h-full rounded-[5px] sm:rounded-md bg-[#fcfbf7] flex flex-col justify-between p-[2px] sm:p-1 select-none transition-all duration-200 ${
        isTargetHighlight
          ? "ring-2 sm:ring-[2.5px] ring-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.65)]"
          : isTwinHighlight
          ? "ring-2 ring-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.5)]"
          : "border border-slate-300/80 shadow-[0_1px_2px_rgba(0,0,0,0.18)]"
      }`}
    >
      <div
        className={`flex items-center gap-[1px] leading-none self-start ${
          isRed ? "text-red-600" : "text-zinc-900"
        }`}
      >
        <span className="text-[9px] sm:text-[11px] md:text-xs font-black tracking-tighter">
          {rank}
        </span>
        <span className="text-[8px] sm:text-[10px]">{symbol}</span>
      </div>

      <div className="flex items-center justify-center my-auto">
        <span
          className={`text-sm sm:text-lg md:text-xl leading-none ${
            isRed ? "text-red-600" : "text-zinc-900"
          } ${rank === "K" || rank === "Q" ? "font-serif font-bold" : ""}`}
        >
          {rank === "K" || rank === "Q" ? `${rank}${symbol}` : symbol}
        </span>
      </div>

      <div
        className={`flex items-center gap-[1px] leading-none self-end rotate-180 ${
          isRed ? "text-red-600" : "text-zinc-900"
        }`}
      >
        <span className="text-[9px] sm:text-[11px] md:text-xs font-black tracking-tighter">
          {rank}
        </span>
        <span className="text-[8px] sm:text-[10px]">{symbol}</span>
      </div>
    </div>
  );
}
