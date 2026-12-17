"use client";

import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Crosshair } from "lucide-react";
import {
  CardCode,
  SEQUENCE_BOARD,
  SequenceCompletedLine,
  SequenceTeam,
  getLockedCells,
  isCorner,
  isOneEyedJack,
} from "@/lib/sequenceData";
import { PlayingCard } from "./PlayingCard";
import { BoardChip } from "./BoardChip";

interface SequenceBoardProps {
  chips: Record<number, SequenceTeam>;
  completedSequences: SequenceCompletedLine[];
  validTargets: number[];
  activeCard: CardCode | null;
  myTeam: SequenceTeam | null;
  isMyTurn: boolean;
  recentCellIndex: number | null;
  onCellClick: (cellIndex: number) => void;
}

const LINE_COLORS: Record<SequenceTeam, string> = {
  blue: "#60a5fa",
  green: "#34d399",
  red: "#fb7185",
};

const GHOST_CHIP_COLORS: Record<SequenceTeam, string> = {
  blue: "bg-blue-500/50 border-blue-200",
  green: "bg-emerald-500/50 border-emerald-200",
  red: "bg-rose-500/50 border-rose-200",
};

export function SequenceBoard({
  chips,
  completedSequences,
  validTargets,
  activeCard,
  myTeam,
  isMyTurn,
  recentCellIndex,
  onCellClick,
}: SequenceBoardProps) {
  const [hoveredCell, setHoveredCell] = useState<number | null>(null);

  const validTargetSet = useMemo(() => new Set(validTargets), [validTargets]);
  const lockedCells = useMemo(
    () => getLockedCells(completedSequences),
    [completedSequences]
  );

  const hasActiveTargets = Boolean(activeCard) && validTargets.length > 0;
  const isRemovalMode = Boolean(activeCard && isOneEyedJack(activeCard));

  // Find twin card on board when hovering any non-corner card
  const hoveredTwinIndex = useMemo(() => {
    if (hoveredCell === null) return null;
    const card = SEQUENCE_BOARD[hoveredCell];
    if (card === "FREE") return null;
    for (let i = 0; i < SEQUENCE_BOARD.length; i++) {
      if (i !== hoveredCell && SEQUENCE_BOARD[i] === card) {
        return i;
      }
    }
    return null;
  }, [hoveredCell]);

  return (
    <div className="relative w-full max-w-[660px] mx-auto select-none">
      {/* Outer Magenta / Rose Frame inspired by the classic board */}
      <div className="rounded-2xl sm:rounded-3xl p-1.5 sm:p-2.5 bg-gradient-to-br from-[#c84b89] via-[#b83f7b] to-[#9b3265] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] border border-white/20">
        {/* Teal Board Surface */}
        <div className="relative rounded-xl sm:rounded-2xl bg-gradient-to-b from-[#45b0be] to-[#3492a0] p-2 sm:p-3.5 md:px-7 overflow-hidden">
          {/* Minimalistic Side Labels (visible on sm+) */}
          <div className="hidden md:flex absolute left-1.5 top-0 bottom-0 flex-col items-center justify-between py-8 pointer-events-none">
            <span className="text-[8px] font-black tracking-[0.2em] text-white/75 uppercase [writing-mode:vertical-rl] rotate-180 border border-white/30 rounded-full py-2 px-0.5">
              Two-Eyed Jacks Wild
            </span>
            <span className="text-xs font-black tracking-[0.35em] text-white/90 uppercase [writing-mode:vertical-rl] rotate-180">
              Sequence
            </span>
            <span className="text-[8px] font-black tracking-[0.2em] text-white/75 uppercase [writing-mode:vertical-rl] rotate-180 border border-white/30 rounded-full py-2 px-0.5">
              One-Eyed Jacks Remove
            </span>
          </div>

          <div className="hidden md:flex absolute right-1.5 top-0 bottom-0 flex-col items-center justify-between py-8 pointer-events-none">
            <span className="text-[8px] font-black tracking-[0.2em] text-white/75 uppercase [writing-mode:vertical-rl] border border-white/30 rounded-full py-2 px-0.5">
              One-Eyed Jacks Remove
            </span>
            <span className="text-xs font-black tracking-[0.35em] text-white/90 uppercase [writing-mode:vertical-rl]">
              Sequence
            </span>
            <span className="text-[8px] font-black tracking-[0.2em] text-white/75 uppercase [writing-mode:vertical-rl] border border-white/30 rounded-full py-2 px-0.5">
              Two-Eyed Jacks Wild
            </span>
          </div>

          {/* 10x10 Grid Wrapper */}
          <div className="relative">
            {/* Subtle Center Fold Seam between Row 4 and Row 5 */}
            <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[2px] bg-teal-950/20 pointer-events-none z-10" />

            <div className="grid grid-cols-10 gap-[3px] sm:gap-1.5 relative z-0">
              {SEQUENCE_BOARD.map((cellCard, idx) => {
                const chipTeam = chips[idx];
                const isTarget = validTargetSet.has(idx);
                const isLocked = lockedCells.has(idx);
                const isRecent = recentCellIndex === idx;
                const isHovered = hoveredCell === idx;
                const isTwin = hoveredTwinIndex === idx;
                const corner = isCorner(idx);
                const dimmed = hasActiveTargets && !isTarget && !corner;

                return (
                  <motion.button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (isMyTurn && isTarget) {
                        onCellClick(idx);
                      }
                    }}
                    onMouseEnter={() => setHoveredCell(idx)}
                    onMouseLeave={() => setHoveredCell(null)}
                    whileHover={
                      isMyTurn && isTarget
                        ? { scale: 1.07, zIndex: 20 }
                        : undefined
                    }
                    whileTap={
                      isMyTurn && isTarget ? { scale: 0.94 } : undefined
                    }
                    className={`relative aspect-[3/4] w-full rounded-[5px] sm:rounded-md transition-opacity duration-200 focus:outline-none ${
                      isMyTurn && isTarget
                        ? "cursor-pointer z-10"
                        : "cursor-default"
                    } ${dimmed ? "opacity-55" : "opacity-100"}`}
                  >
                    <PlayingCard
                      card={cellCard}
                      variant="board"
                      isTargetHighlight={isMyTurn && isTarget}
                      isTwinHighlight={isTwin}
                    />

                    {/* Subtle pulsing beacon on valid target spaces */}
                    {isMyTurn && isTarget && (
                      <motion.span
                        animate={{ opacity: [0.35, 0.85, 0.35] }}
                        transition={{ duration: 1.4, repeat: Infinity }}
                        className={`absolute inset-0 rounded-[5px] sm:rounded-md pointer-events-none border-2 ${
                          isRemovalMode
                            ? "border-rose-500 bg-rose-500/15"
                            : "border-amber-300 bg-amber-300/15"
                        }`}
                      />
                    )}

                    {/* Placed Chip Overlay */}
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <AnimatePresence>
                        {chipTeam && (
                          <BoardChip
                            key={`${idx}_${chipTeam}`}
                            team={chipTeam}
                            isLocked={isLocked}
                            isRecent={isRecent}
                          />
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Hover Preview: Ghost Chip or Removal Crosshair */}
                    {isMyTurn && isTarget && isHovered && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                        {isRemovalMode ? (
                          <motion.div
                            initial={{ scale: 0.6, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-rose-600/85 border-2 border-white flex items-center justify-center text-white shadow-lg"
                          >
                            <Crosshair className="w-4 h-4 sm:w-5 sm:h-5" />
                          </motion.div>
                        ) : (
                          myTeam && (
                            <motion.div
                              initial={{ scale: 0.7, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              className={`w-[74%] h-[74%] max-w-[34px] max-h-[34px] rounded-full border-2 shadow-md ${GHOST_CHIP_COLORS[myTeam]}`}
                            />
                          )
                        )}
                      </div>
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* Animated SVG Overlay for Completed Sequence Lines */}
            {completedSequences.length > 0 && (
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none z-20"
              >
                {completedSequences.map((seq) => {
                  const first = seq.cells[0];
                  const last = seq.cells[seq.cells.length - 1];
                  const x1 = (first % 10) * 100 + 50;
                  const y1 = Math.floor(first / 10) * 100 + 50;
                  const x2 = (last % 10) * 100 + 50;
                  const y2 = Math.floor(last / 10) * 100 + 50;
                  const strokeColor = LINE_COLORS[seq.team];

                  return (
                    <g key={seq.id}>
                      {/* Outer gold aura */}
                      <motion.line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#fbbf24"
                        strokeWidth="22"
                        strokeLinecap="round"
                        strokeOpacity="0.45"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.55, ease: "easeOut" }}
                      />
                      {/* Inner team stripe */}
                      <motion.line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={strokeColor}
                        strokeWidth="10"
                        strokeLinecap="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.55, ease: "easeOut" }}
                      />
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
