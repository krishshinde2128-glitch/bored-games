"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Room,
  SequenceGameState,
  updateGameState,
  resetRoomToLobby,
} from "@/lib/firebase/rooms";
import {
  CardCode,
  SequenceTeam,
  chooseBestBotMove,
  createDoubleDeck,
  drawCardWithReshuffle,
  findNewValidSequences,
  getCardsPerPlayer,
  getEffectiveTeamCount,
  getSequencesToWin,
  getValidTargetsForCard,
  hasAnyLegalMove,
  isCardDead,
  isOneEyedJack,
  isTwoEyedJack,
  parseCard,
  resolveSequenceTeams,
} from "@/lib/sequenceData";
import {
  Bot,
  Check,
  Crown,
  Eye,
  HelpCircle,
  Layers,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  AlertTriangle,
  SkipForward,
} from "lucide-react";
import { SequenceBoard } from "./SequenceBoard";
import { PlayingCard } from "./PlayingCard";

interface SequenceProps {
  roomId: string;
  currentUserId: string;
  roomData: Room;
}

type SeqSoundType =
  | "card"
  | "chip"
  | "wild"
  | "remove"
  | "sequence"
  | "win"
  | "penalty"
  | "dead";

function playSeqTone(type: SeqSoundType) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;

    if (type === "card") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === "chip") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.09);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === "wild") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === "remove") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === "sequence") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      osc.frequency.setValueAtTime(1046.5, now + 0.3);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.55);
    } else if (type === "win") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.12);
      osc.frequency.setValueAtTime(659.25, now + 0.24);
      osc.frequency.setValueAtTime(880, now + 0.36);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.75);
      osc.start(now);
      osc.stop(now + 0.75);
    } else if (type === "penalty") {
      osc.type = "square";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === "dead") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.setValueAtTime(480, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  } catch {
    // Ignore autoplay errors
  }
}

const TEAM_LABELS: Record<
  SequenceTeam,
  { name: string; dot: string; badge: string; text: string }
> = {
  blue: {
    name: "Blue Team",
    dot: "bg-blue-500",
    badge: "bg-blue-500/15 border-blue-400/40 text-blue-300",
    text: "text-blue-400",
  },
  green: {
    name: "Green Team",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/15 border-emerald-400/40 text-emerald-300",
    text: "text-emerald-400",
  },
  red: {
    name: "Red Team",
    dot: "bg-rose-500",
    badge: "bg-rose-500/15 border-rose-400/40 text-rose-300",
    text: "text-rose-400",
  },
};

function formatCardLabel(card: CardCode): string {
  const { rank, symbol } = parseCard(card);
  return `${rank}${symbol}`;
}

const CLASSIC_DRAW_DURATION_MS = 5000;

export function Sequence({ roomId, currentUserId, roomData }: SequenceProps) {
  const isHost = roomData.hostId === currentUserId;
  const players = roomData.players || [];
  const playerNames = roomData.playerNames || {};
  const isSpectator = !players.includes(currentUserId);

  const [selectedHandIndex, setSelectedHandIndex] = useState<number | null>(
    null
  );
  const [hoveredHandIndex, setHoveredHandIndex] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [dismissedWinModal, setDismissedWinModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [classicCountdown, setClassicCountdown] = useState<number>(100);
  const [classicSecondsLeft, setClassicSecondsLeft] = useState<number>(5.0);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  // 1. Host Initializes Sequence Game State
  useEffect(() => {
    if (!roomData.gameState && isHost && players.length >= 2) {
      const teamCount = getEffectiveTeamCount(
        players.length,
        roomData.settings?.sequenceTeamCount
      );
      const sequencesToWin = getSequencesToWin(teamCount);
      const drawMode = roomData.settings?.sequenceDrawMode || "auto";
      const callMode = roomData.settings?.sequenceCallMode || "auto";
      const aiDifficulty = roomData.settings?.sequenceAiDifficulty || "medium";

      const { playerOrder, playerTeams, activeTeams } = resolveSequenceTeams(
        players,
        teamCount,
        roomData.settings?.sequencePlayerTeams
      );
      const cardsPerPlayer = getCardsPerPlayer(playerOrder.length);

      const deck = createDoubleDeck();
      const hands: Record<string, CardCode[]> = {};
      const discardPiles: Record<string, CardCode[]> = {};

      for (const pId of playerOrder) {
        hands[pId] = deck.splice(0, cardsPerPlayer);
        discardPiles[pId] = [];
      }

      const startIdx = Math.floor(Math.random() * playerOrder.length);
      const starterId = playerOrder[startIdx];

      const initialState: SequenceGameState = {
        phase: "playing",
        playerOrder,
        playerTeams,
        activeTeams,
        teamCount,
        sequencesToWin,
        drawMode,
        callMode,
        aiDifficulty,
        currentTurnIndex: startIdx,
        pendingDrawPlayerId: null,
        usedDeadCardThisTurn: false,
        chips: {},
        completedSequences: [],
        hands,
        drawPile: deck,
        discardPiles,
        lastAction: null,
        logs: [
          {
            id: Date.now().toString(),
            text: `Game started! ${playerNames[starterId] || "Player 1"} goes first (${cardsPerPlayer} cards each).`,
            team: playerTeams[starterId],
            timestamp: Date.now(),
          },
        ],
        winner: null,
      };

      updateGameState(roomId, initialState).catch((err) =>
        console.error("Failed to initialize Sequence game state", err)
      );
    }
  }, [roomData.gameState, isHost, players, roomData.settings, roomId, playerNames]);

  const gameState = roomData.gameState as SequenceGameState | undefined;
  const latestGameStateRef = useRef<SequenceGameState | undefined>(gameState);
  latestGameStateRef.current = gameState;

  // Derived values (safe even before gameState loads)
  const myTeam: SequenceTeam | null = gameState
    ? gameState.playerTeams[currentUserId] || null
    : null;
  const currentPlayerId = gameState
    ? gameState.playerOrder[gameState.currentTurnIndex]
    : null;
  const isMyTurn = Boolean(
    gameState &&
      gameState.phase === "playing" &&
      currentPlayerId === currentUserId &&
      !isSpectator
  );
  const myHand: CardCode[] = useMemo(
    () => (gameState ? gameState.hands[currentUserId] || [] : []),
    [gameState, currentUserId]
  );

  // Active card (selected takes priority over hovered)
  const activeHandIndex =
    selectedHandIndex !== null
      ? selectedHandIndex
      : hoveredHandIndex !== null
      ? hoveredHandIndex
      : null;

  const activeCard: CardCode | null =
    isMyTurn && activeHandIndex !== null && myHand[activeHandIndex]
      ? myHand[activeHandIndex]
      : null;

  const validTargets = useMemo(() => {
    if (!gameState || !activeCard || !myTeam) return [];
    return getValidTargetsForCard(
      activeCard,
      myTeam,
      gameState.chips || {},
      gameState.completedSequences || []
    );
  }, [gameState, activeCard, myTeam]);

  // Clear selection when turn changes or hand shrinks
  useEffect(() => {
    setSelectedHandIndex(null);
    setHoveredHandIndex(null);
  }, [gameState?.currentTurnIndex, myHand.length]);

  // Sound trigger for remote/bot lastAction changes
  useEffect(() => {
    if (!soundEnabled || !gameState?.lastAction) return;
    const act = gameState.lastAction;
    if (act.playerId === currentUserId) return;
    if (act.type === "place") playSeqTone("chip");
    else if (act.type === "wild") playSeqTone("wild");
    else if (act.type === "remove") playSeqTone("remove");
    else if (act.type === "call_sequence") playSeqTone("sequence");
    else if (act.type === "forgot_draw") playSeqTone("penalty");
    else if (act.type === "dead_card") playSeqTone("dead");
  }, [gameState?.lastAction?.id, soundEnabled, currentUserId]);

  useEffect(() => {
    if (!soundEnabled || !gameState?.winner) return;
    playSeqTone("win");
  }, [gameState?.winner, soundEnabled]);

  useEffect(() => {
    if (gameState?.phase === "playing") {
      setDismissedWinModal(false);
    }
  }, [gameState?.phase]);

  // Classic 5-second Draw countdown visual bar & timeout expiration
  useEffect(() => {
    if (
      !gameState ||
      gameState.phase !== "playing" ||
      gameState.drawMode !== "classic" ||
      gameState.pendingDrawPlayerId !== currentUserId
    ) {
      setClassicCountdown(100);
      setClassicSecondsLeft(5.0);
      return;
    }

    const start = Date.now();
    const interval = setInterval(() => {
      const remainingMs = Math.max(
        0,
        CLASSIC_DRAW_DURATION_MS - (Date.now() - start)
      );
      setClassicCountdown((remainingMs / CLASSIC_DRAW_DURATION_MS) * 100);
      setClassicSecondsLeft(Number((remainingMs / 1000).toFixed(1)));
    }, 80);

    let expireTimer: ReturnType<typeof setTimeout> | null = null;
    if (!currentPlayerId?.startsWith("bot_")) {
      expireTimer = setTimeout(async () => {
        const latest = latestGameStateRef.current;
        if (
          !latest ||
          latest.phase !== "playing" ||
          latest.pendingDrawPlayerId !== currentUserId
        ) {
          return;
        }
        if (soundEnabled) playSeqTone("penalty");
        try {
          await updateGameState(roomId, {
            ...latest,
            pendingDrawPlayerId: null,
            lastAction: {
              id: `${Date.now()}_timeout_draw`,
              playerId: currentUserId,
              team: latest.playerTeams[currentUserId] || "blue",
              type: "forgot_draw",
              card: null,
              cellIndex: null,
              removedTeam: null,
              timestamp: Date.now(),
            },
            logs: [
              ...(latest.logs || []),
              {
                id: `${Date.now()}_timeout_draw`,
                text: `⚠️ ${playerNames[currentUserId] || "Player"} didn't draw within 5s — 1 fewer card!`,
                team: latest.playerTeams[currentUserId] || null,
                timestamp: Date.now(),
              },
            ].slice(-30),
          });
        } catch (err) {
          console.error("Failed to expire draw window", err);
        }
      }, CLASSIC_DRAW_DURATION_MS);
    }

    return () => {
      clearInterval(interval);
      if (expireTimer) clearTimeout(expireTimer);
    };
  }, [
    gameState?.phase,
    gameState?.drawMode,
    gameState?.pendingDrawPlayerId,
    currentUserId,
    currentPlayerId,
    roomId,
    playerNames,
    soundEnabled,
  ]);

  // Helper to execute a play for any playerId (used by both human click and AI bot)
  const executePlayCard = async (
    state: SequenceGameState,
    actorId: string,
    handIndex: number,
    cellIndex: number
  ) => {
    const team = state.playerTeams[actorId];
    const hand = [...(state.hands[actorId] || [])];
    const card = hand[handIndex];
    if (!card || !team) return;

    const chips = { ...(state.chips || {}) };
    const completedSequences = [...(state.completedSequences || [])];
    const discardPiles: Record<string, CardCode[]> = {};
    for (const key of Object.keys(state.discardPiles || {})) {
      discardPiles[key] = [...(state.discardPiles[key] || [])];
    }
    const hands: Record<string, CardCode[]> = {};
    for (const key of Object.keys(state.hands || {})) {
      hands[key] = [...(state.hands[key] || [])];
    }

    const nextLogs = [...(state.logs || [])];
    let drawPile = [...(state.drawPile || [])];
    let pendingDrawPlayerId = state.pendingDrawPlayerId;

    // 1. Check Classic "Forgot to Draw" penalty from previous player
    if (
      state.drawMode === "classic" &&
      pendingDrawPlayerId &&
      pendingDrawPlayerId !== actorId
    ) {
      const prevName = playerNames[pendingDrawPlayerId] || "Previous player";
      nextLogs.push({
        id: `${Date.now()}_forgot`,
        text: `⚠️ ${prevName} forgot to draw before ${playerNames[actorId] || "next player"} played — 1 fewer card for the rest of the match!`,
        team: state.playerTeams[pendingDrawPlayerId] || null,
        timestamp: Date.now(),
      });
      pendingDrawPlayerId = null;
    }

    // 2. Remove card from hand and push to personal discard pile
    hand.splice(handIndex, 1);
    hands[actorId] = hand;
    discardPiles[actorId] = [...(discardPiles[actorId] || []), card];

    // 3. Apply chip placement or removal
    let actionType: "place" | "wild" | "remove" = "place";
    let removedTeam: SequenceTeam | null = null;
    let newlyCompleted: typeof completedSequences = [];

    if (isOneEyedJack(card)) {
      actionType = "remove";
      removedTeam = chips[cellIndex] || null;
      delete chips[cellIndex];
      nextLogs.push({
        id: `${Date.now()}_rem`,
        text: `${playerNames[actorId] || "Player"} used ${formatCardLabel(card)} (One-Eyed Jack) to remove a ${removedTeam || "opponent"} chip!`,
        team,
        timestamp: Date.now(),
      });
    } else {
      actionType = isTwoEyedJack(card) ? "wild" : "place";
      chips[cellIndex] = team;
      nextLogs.push({
        id: `${Date.now()}_pl`,
        text: `${playerNames[actorId] || "Player"} played ${formatCardLabel(card)}${
          actionType === "wild" ? " (Two-Eyed Wild)" : ""
        }.`,
        team,
        timestamp: Date.now(),
      });

      if (state.callMode === "auto") {
        newlyCompleted = findNewValidSequences(
          team,
          chips,
          completedSequences,
          cellIndex
        );
        if (newlyCompleted.length > 0) {
          completedSequences.push(...newlyCompleted);
          nextLogs.push({
            id: `${Date.now()}_seq`,
            text: `✨ ${TEAM_LABELS[team].name} completed ${newlyCompleted.length} Sequence${
              newlyCompleted.length > 1 ? "s" : ""
            }!`,
            team,
            timestamp: Date.now(),
          });
        }
      }
    }

    // 4. Check win condition
    const teamSeqCount = completedSequences.filter((s) => s.team === team).length;
    let winner: SequenceTeam | "draw" | null =
      teamSeqCount >= state.sequencesToWin ? team : null;

    // 5. Handle Drawing
    let nextPendingDraw: string | null = null;
    if (!winner) {
      if (state.drawMode === "auto") {
        const drawRes = drawCardWithReshuffle(drawPile, discardPiles);
        drawPile = drawRes.drawPile;
        Object.assign(discardPiles, drawRes.discardPiles);
        if (drawRes.card) {
          hands[actorId] = [...hands[actorId], drawRes.card];
        }
        if (drawRes.reshuffled) {
          nextLogs.push({
            id: `${Date.now()}_reshuf`,
            text: "🔄 Draw pile emptied — discard piles reshuffled into a fresh deck!",
            team: null,
            timestamp: Date.now(),
          });
        }
      } else {
        // Classic mode: player must manually click Draw before next player acts
        nextPendingDraw = actorId;
      }
    }

    // Check stalemate (all hands empty and draw/discard empty)
    const anyCardsLeft =
      drawPile.length > 0 ||
      Object.values(hands).some((h) => h.length > 0) ||
      Object.values(discardPiles).some((d) => d.length > 0);
    if (!winner && !anyCardsLeft) {
      winner = "draw";
    }

    const nextTurnIndex =
      (state.currentTurnIndex + 1) % state.playerOrder.length;

    const nextState: SequenceGameState = {
      ...state,
      phase: winner ? "finished" : "playing",
      currentTurnIndex: winner ? state.currentTurnIndex : nextTurnIndex,
      pendingDrawPlayerId: winner ? null : nextPendingDraw,
      usedDeadCardThisTurn: false,
      chips,
      completedSequences,
      hands,
      drawPile,
      discardPiles,
      lastAction: {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        playerId: actorId,
        team,
        type: actionType,
        card,
        cellIndex,
        removedTeam,
        timestamp: Date.now(),
      },
      logs: nextLogs.slice(-30),
      winner,
    };

    await updateGameState(roomId, nextState);
  };

  // Host Bot Orchestration
  useEffect(() => {
    if (!isHost || !gameState || gameState.phase !== "playing") return;

    const pendingId = gameState.pendingDrawPlayerId;

    // 1. If a bot has a pending draw, draw immediately
    if (pendingId && pendingId.startsWith("bot_")) {
      const timer = setTimeout(async () => {
        const hands: Record<string, CardCode[]> = {};
        for (const k of Object.keys(gameState.hands)) {
          hands[k] = [...(gameState.hands[k] || [])];
        }
        const drawRes = drawCardWithReshuffle(
          gameState.drawPile || [],
          gameState.discardPiles || {}
        );
        if (drawRes.card) {
          hands[pendingId] = [...(hands[pendingId] || []), drawRes.card];
        }
        const nextLogs = [...(gameState.logs || [])];
        if (drawRes.reshuffled) {
          nextLogs.push({
            id: `${Date.now()}_reshuf`,
            text: "🔄 Discard piles reshuffled into a fresh draw deck.",
            team: null,
            timestamp: Date.now(),
          });
        }
        await updateGameState(roomId, {
          ...gameState,
          hands,
          drawPile: drawRes.drawPile,
          discardPiles: drawRes.discardPiles,
          pendingDrawPlayerId: null,
          logs: nextLogs.slice(-30),
        });
      }, 550);
      return () => clearTimeout(timer);
    }

    // 2. If manual call mode is active, check if any bot's team has an uncalled sequence
    if (gameState.callMode === "manual") {
      const botWithUncalledSeq = gameState.playerOrder.find((pId) => {
        if (!pId.startsWith("bot_")) return false;
        const team = gameState.playerTeams[pId];
        return (
          findNewValidSequences(
            team,
            gameState.chips || {},
            gameState.completedSequences || []
          ).length > 0
        );
      });

      if (botWithUncalledSeq) {
        const timer = setTimeout(async () => {
          const team = gameState.playerTeams[botWithUncalledSeq];
          const found = findNewValidSequences(
            team,
            gameState.chips || {},
            gameState.completedSequences || []
          );
          if (found.length === 0) return;

          const updatedSeqs = [...(gameState.completedSequences || []), ...found];
          const totalForTeam = updatedSeqs.filter((s) => s.team === team).length;
          const winner =
            totalForTeam >= gameState.sequencesToWin ? team : null;

          await updateGameState(roomId, {
            ...gameState,
            phase: winner ? "finished" : "playing",
            completedSequences: updatedSeqs,
            winner,
            lastAction: {
              id: `${Date.now()}_bot_call`,
              playerId: botWithUncalledSeq,
              team,
              type: "call_sequence",
              card: null,
              cellIndex: null,
              removedTeam: null,
              timestamp: Date.now(),
            },
            logs: [
              ...(gameState.logs || []),
              {
                id: `${Date.now()}_seq`,
                text: `📣 ${playerNames[botWithUncalledSeq] || "AI"} called SEQUENCE for ${TEAM_LABELS[team].name}!`,
                team,
                timestamp: Date.now(),
              },
            ].slice(-30),
          });
        }, 700);
        return () => clearTimeout(timer);
      }
    }

    // 3. If current turn is a bot, compute & make its move
    const turnPlayerId = gameState.playerOrder[gameState.currentTurnIndex];
    if (!turnPlayerId || !turnPlayerId.startsWith("bot_")) return;

    // Give human player a fair 5s grace window in Classic Draw mode before bot acts
    const delay =
      gameState.drawMode === "classic" &&
      pendingId &&
      !pendingId.startsWith("bot_")
        ? CLASSIC_DRAW_DURATION_MS
        : 950;

    const timer = setTimeout(async () => {
      const botTeam = gameState.playerTeams[turnPlayerId];
      const botHand = gameState.hands[turnPlayerId] || [];
      const decision = chooseBestBotMove({
        hand: botHand,
        team: botTeam,
        teamCount: gameState.teamCount,
        activeTeams: gameState.activeTeams,
        chips: gameState.chips || {},
        completedSequences: gameState.completedSequences || [],
        usedDeadCardThisTurn: gameState.usedDeadCardThisTurn,
        difficulty: gameState.aiDifficulty || "medium",
      });

      if (decision.action === "dead_card") {
        const hand = [...botHand];
        const deadCard = hand[decision.handIndex];
        hand.splice(decision.handIndex, 1);

        const discardPiles: Record<string, CardCode[]> = {};
        for (const k of Object.keys(gameState.discardPiles || {})) {
          discardPiles[k] = [...(gameState.discardPiles[k] || [])];
        }
        discardPiles[turnPlayerId] = [
          ...(discardPiles[turnPlayerId] || []),
          deadCard,
        ];

        const drawRes = drawCardWithReshuffle(
          gameState.drawPile || [],
          discardPiles
        );
        if (drawRes.card) {
          hand.push(drawRes.card);
        }

        await updateGameState(roomId, {
          ...gameState,
          hands: { ...gameState.hands, [turnPlayerId]: hand },
          drawPile: drawRes.drawPile,
          discardPiles: drawRes.discardPiles,
          usedDeadCardThisTurn: true,
          lastAction: {
            id: `${Date.now()}_bot_dead`,
            playerId: turnPlayerId,
            team: botTeam,
            type: "dead_card",
            card: deadCard,
            cellIndex: null,
            removedTeam: null,
            timestamp: Date.now(),
          },
          logs: [
            ...(gameState.logs || []),
            {
              id: `${Date.now()}_dead`,
              text: `${playerNames[turnPlayerId] || "AI"} traded dead card ${formatCardLabel(deadCard)}.`,
              team: botTeam,
              timestamp: Date.now(),
            },
          ].slice(-30),
        });
      } else if (decision.action === "play") {
        await executePlayCard(
          gameState,
          turnPlayerId,
          decision.handIndex,
          decision.cellIndex
        );
      } else {
        // Pass turn if bot has no playable moves
        const nextTurnIndex =
          (gameState.currentTurnIndex + 1) % gameState.playerOrder.length;
        await updateGameState(roomId, {
          ...gameState,
          currentTurnIndex: nextTurnIndex,
          usedDeadCardThisTurn: false,
          lastAction: {
            id: `${Date.now()}_bot_pass`,
            playerId: turnPlayerId,
            team: botTeam,
            type: "pass",
            card: null,
            cellIndex: null,
            removedTeam: null,
            timestamp: Date.now(),
          },
          logs: [
            ...(gameState.logs || []),
            {
              id: `${Date.now()}_pass`,
              text: `${playerNames[turnPlayerId] || "AI"} had no playable cards and passed.`,
              team: botTeam,
              timestamp: Date.now(),
            },
          ].slice(-30),
        });
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [
    isHost,
    roomId,
    gameState,
    playerNames,
  ]);

  if (!gameState) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-center">
        <div className="w-14 h-14 border-4 border-teal-400 border-t-transparent rounded-full animate-spin mb-4" />
        <h3 className="text-xl font-bold text-slate-100">
          Shuffling Two 52-Card Decks...
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          Setting up the 10×10 board and dealing hands.
        </p>
      </div>
    );
  }

  // Human Handlers
  const handleCellClick = async (cellIndex: number) => {
    if (!isMyTurn || isSubmitting || selectedHandIndex === null) return;
    const card = myHand[selectedHandIndex];
    if (!card) return;
    if (!validTargets.includes(cellIndex)) return;

    setIsSubmitting(true);
    if (soundEnabled) {
      if (isOneEyedJack(card)) playSeqTone("remove");
      else if (isTwoEyedJack(card)) playSeqTone("wild");
      else playSeqTone("chip");
    }

    try {
      await executePlayCard(gameState, currentUserId, selectedHandIndex, cellIndex);
      setSelectedHandIndex(null);
    } catch (err) {
      console.error("Failed to play card", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDrawPendingCard = async () => {
    if (
      isSubmitting ||
      isSpectator ||
      gameState.pendingDrawPlayerId !== currentUserId
    ) {
      return;
    }
    setIsSubmitting(true);
    if (soundEnabled) playSeqTone("card");
    try {
      const hands: Record<string, CardCode[]> = {};
      for (const k of Object.keys(gameState.hands)) {
        hands[k] = [...(gameState.hands[k] || [])];
      }
      const drawRes = drawCardWithReshuffle(
        gameState.drawPile || [],
        gameState.discardPiles || {}
      );
      if (drawRes.card) {
        hands[currentUserId] = [...(hands[currentUserId] || []), drawRes.card];
      }

      const nextLogs = [...(gameState.logs || [])];
      if (drawRes.reshuffled) {
        nextLogs.push({
          id: `${Date.now()}_reshuf`,
          text: "🔄 Draw pile emptied — discard piles reshuffled into a fresh deck!",
          team: null,
          timestamp: Date.now(),
        });
      }

      await updateGameState(roomId, {
        ...gameState,
        hands,
        drawPile: drawRes.drawPile,
        discardPiles: drawRes.discardPiles,
        pendingDrawPlayerId: null,
        logs: nextLogs.slice(-30),
      });
    } catch (err) {
      console.error("Failed to draw card", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSwapDeadCard = async (handIndex: number) => {
    if (
      !isMyTurn ||
      isSubmitting ||
      gameState.usedDeadCardThisTurn ||
      !myHand[handIndex]
    ) {
      return;
    }
    const deadCard = myHand[handIndex];
    if (!isCardDead(deadCard, gameState.chips || {})) return;

    setIsSubmitting(true);
    if (soundEnabled) playSeqTone("dead");
    try {
      const nextHand = [...myHand];
      nextHand.splice(handIndex, 1);

      const discardPiles: Record<string, CardCode[]> = {};
      for (const k of Object.keys(gameState.discardPiles || {})) {
        discardPiles[k] = [...(gameState.discardPiles[k] || [])];
      }
      discardPiles[currentUserId] = [
        ...(discardPiles[currentUserId] || []),
        deadCard,
      ];

      const drawRes = drawCardWithReshuffle(
        gameState.drawPile || [],
        discardPiles
      );
      if (drawRes.card) {
        nextHand.push(drawRes.card);
      }

      const nextLogs = [...(gameState.logs || [])];
      nextLogs.push({
        id: `${Date.now()}_dead`,
        text: `${playerNames[currentUserId] || "You"} swapped dead card ${formatCardLabel(deadCard)} for a replacement.`,
        team: myTeam,
        timestamp: Date.now(),
      });
      if (drawRes.reshuffled) {
        nextLogs.push({
          id: `${Date.now()}_reshuf`,
          text: "🔄 Discard piles reshuffled into a fresh draw deck.",
          team: null,
          timestamp: Date.now(),
        });
      }

      await updateGameState(roomId, {
        ...gameState,
        hands: { ...gameState.hands, [currentUserId]: nextHand },
        drawPile: drawRes.drawPile,
        discardPiles: drawRes.discardPiles,
        usedDeadCardThisTurn: true,
        lastAction: {
          id: `${Date.now()}_dead_act`,
          playerId: currentUserId,
          team: myTeam || "blue",
          type: "dead_card",
          card: deadCard,
          cellIndex: null,
          removedTeam: null,
          timestamp: Date.now(),
        },
        logs: nextLogs.slice(-30),
      });
      setSelectedHandIndex(null);
      showToast(`Swapped dead card ${formatCardLabel(deadCard)}!`);
    } catch (err) {
      console.error("Failed to swap dead card", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCallSequence = async () => {
    if (!myTeam || isSpectator || isSubmitting || gameState.phase !== "playing")
      return;

    const found = findNewValidSequences(
      myTeam,
      gameState.chips || {},
      gameState.completedSequences || []
    );

    if (found.length === 0) {
      showToast("No uncalled Sequence on the board yet.");
      return;
    }

    setIsSubmitting(true);
    if (soundEnabled) playSeqTone("sequence");
    try {
      const updatedSeqs = [...(gameState.completedSequences || []), ...found];
      const totalForTeam = updatedSeqs.filter((s) => s.team === myTeam).length;
      const winner =
        totalForTeam >= gameState.sequencesToWin ? myTeam : null;

      await updateGameState(roomId, {
        ...gameState,
        phase: winner ? "finished" : "playing",
        completedSequences: updatedSeqs,
        winner,
        lastAction: {
          id: `${Date.now()}_call`,
          playerId: currentUserId,
          team: myTeam,
          type: "call_sequence",
          card: null,
          cellIndex: null,
          removedTeam: null,
          timestamp: Date.now(),
        },
        logs: [
          ...(gameState.logs || []),
          {
            id: `${Date.now()}_seq`,
            text: `📣 ${playerNames[currentUserId] || "Player"} called SEQUENCE for ${TEAM_LABELS[myTeam].name}!`,
            team: myTeam,
            timestamp: Date.now(),
          },
        ].slice(-30),
      });
      showToast("Sequence locked in!");
    } catch (err) {
      console.error("Failed to call sequence", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePassTurn = async () => {
    if (!isMyTurn || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const nextTurnIndex =
        (gameState.currentTurnIndex + 1) % gameState.playerOrder.length;
      await updateGameState(roomId, {
        ...gameState,
        currentTurnIndex: nextTurnIndex,
        usedDeadCardThisTurn: false,
        lastAction: {
          id: `${Date.now()}_pass`,
          playerId: currentUserId,
          team: myTeam || "blue",
          type: "pass",
          card: null,
          cellIndex: null,
          removedTeam: null,
          timestamp: Date.now(),
        },
        logs: [
          ...(gameState.logs || []),
          {
            id: `${Date.now()}_pass`,
            text: `${playerNames[currentUserId] || "Player"} had no legal moves and passed.`,
            team: myTeam,
            timestamp: Date.now(),
          },
        ].slice(-30),
      });
    } catch (err) {
      console.error("Failed to pass turn", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReturnToLobby = async () => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await resetRoomToLobby(roomId);
    } catch (err) {
      console.error("Failed to return to lobby", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const teamsList: SequenceTeam[] =
    gameState.activeTeams && gameState.activeTeams.length > 0
      ? gameState.activeTeams
      : gameState.teamCount === 3
      ? ["blue", "green", "red"]
      : ["blue", "green"];

  const teamSeqCounts: Record<SequenceTeam, number> = {
    blue: (gameState.completedSequences || []).filter((s) => s.team === "blue")
      .length,
    green: (gameState.completedSequences || []).filter(
      (s) => s.team === "green"
    ).length,
    red: (gameState.completedSequences || []).filter((s) => s.team === "red")
      .length,
  };

  const selectedCard =
    selectedHandIndex !== null ? myHand[selectedHandIndex] || null : null;
  const selectedIsDead =
    selectedCard !== null && isCardDead(selectedCard, gameState.chips || {});

  const canMakeAnyMove = isMyTurn
    ? hasAnyLegalMove(
        myHand,
        myTeam || "blue",
        gameState.chips || {},
        gameState.completedSequences || [],
        gameState.usedDeadCardThisTurn
      )
    : true;

  const hasBotPlayers = gameState.playerOrder.some((id) =>
    id.startsWith("bot_")
  );
  const myPendingDraw = gameState.pendingDrawPlayerId === currentUserId;

  return (
    <div className="w-full max-w-6xl mx-auto px-2 sm:px-4 pb-8 font-sans">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-slate-900/95 border border-teal-400/50 text-slate-100 text-xs font-bold shadow-2xl backdrop-blur-md"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Minimal Status Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4 rounded-2xl bg-slate-900/80 border border-white/10 backdrop-blur-md shadow-xl">
        {/* Team Scores */}
        <div className="flex flex-wrap items-center gap-2">
          {teamsList.map((t) => {
            const count = teamSeqCounts[t];
            const isMine = myTeam === t;
            return (
              <div
                key={t}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                  TEAM_LABELS[t].badge
                } ${isMine ? "ring-1 ring-white/40" : "opacity-85"}`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${TEAM_LABELS[t].dot}`} />
                <span>{TEAM_LABELS[t].name}</span>
                <span className="font-mono font-black px-1.5 py-0.5 rounded bg-black/25 text-white">
                  {count}/{gameState.sequencesToWin}
                </span>
              </div>
            );
          })}
        </div>

        {/* Turn Status Pill */}
        <div className="flex items-center gap-2">
          <div
            className={`px-3.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-2 ${
              isMyTurn
                ? "bg-amber-500/20 border-amber-400 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.25)]"
                : "bg-slate-800/80 border-white/10 text-slate-300"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isMyTurn ? "bg-amber-400 animate-ping" : "bg-slate-500"
              }`}
            />
            <span>
              {gameState.phase === "finished"
                ? "Match Complete"
                : isMyTurn
                ? "Your Turn — Select a card"
                : `${playerNames[currentPlayerId || ""] || "Player"}'s Turn`}
            </span>
          </div>
        </div>

        {/* Mode Badges & Utility Buttons */}
        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span className="px-2 py-1 rounded-lg bg-slate-800/90 border border-white/10">
              {gameState.drawMode === "classic" ? "Classic Draw" : "Auto-Draw"}
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-800/90 border border-white/10">
              {gameState.callMode === "manual" ? "Manual Call" : "Auto-Lock"}
            </span>
            {hasBotPlayers && (
              <span className="px-2 py-1 rounded-lg bg-teal-950/70 border border-teal-500/30 text-teal-300">
                {gameState.aiDifficulty} AI
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2 rounded-xl bg-slate-800/90 border border-white/10 text-slate-300 hover:text-white transition-colors"
            title={soundEnabled ? "Mute sound" : "Enable sound"}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            className="p-2 rounded-xl bg-slate-800/90 border border-white/10 text-slate-300 hover:text-white transition-colors flex items-center gap-1 text-xs font-bold"
            title="Sequence Rules"
          >
            <HelpCircle size={16} />
            <span className="hidden sm:inline">Rules</span>
          </button>
        </div>
      </div>

      {/* Post-Game Review Banner (shown when Victory modal is dismissed) */}
      <AnimatePresence>
        {gameState.phase === "finished" && dismissedWinModal && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mb-4 flex flex-wrap items-center justify-between gap-3 p-3.5 sm:px-5 rounded-2xl bg-slate-900/90 border border-amber-400/40 backdrop-blur-md shadow-xl"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400">
                <Trophy size={18} />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  Reviewing Finished Board
                </div>
                <div className="text-sm font-black text-white">
                  {gameState.winner === "draw"
                    ? "Stalemate Draw!"
                    : gameState.winner
                    ? `${TEAM_LABELS[gameState.winner].name} Won!`
                    : "Match Complete"}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDismissedWinModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-white/15 font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Show Results
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={handleReturnToLobby}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>Play Again / Return to Lobby</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Grid: Board + Sleek Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Board Column */}
        <div className="lg:col-span-8">
          <SequenceBoard
            chips={gameState.chips || {}}
            completedSequences={gameState.completedSequences || []}
            validTargets={validTargets}
            activeCard={activeCard}
            myTeam={myTeam}
            isMyTurn={isMyTurn}
            recentCellIndex={gameState.lastAction?.cellIndex ?? null}
            onCellClick={handleCellClick}
          />
        </div>

        {/* Right Sidebar: Deck, Manual Call, Turn Order & Discards, Log */}
        <div className="lg:col-span-4 space-y-4">
          {/* Draw Pile Info */}
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 backdrop-blur-md shadow-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="relative w-11 h-14 rounded-lg bg-gradient-to-br from-[#c84b89] to-[#3492a0] border border-white/30 shadow-md flex items-center justify-center">
                  <Layers size={18} className="text-white/90" />
                  <span className="absolute -bottom-1 -right-1 w-11 h-14 rounded-lg border border-white/15 bg-slate-800 -z-10" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Draw Pile
                  </div>
                  <div className="text-xl font-black text-white font-mono">
                    {gameState.drawPile?.length || 0}{" "}
                    <span className="text-xs font-normal text-slate-400">
                      cards
                    </span>
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-slate-800/80 border border-white/10 text-slate-300">
                {gameState.drawMode === "classic" ? "Classic" : "Auto"}
              </span>
            </div>
          </div>

          {/* Players Turn Order & Personal Discard Piles */}
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 backdrop-blur-md shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Players & Discards
              </span>
              <span className="text-[10px] text-slate-500 font-semibold">
                No table talk!
              </span>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {gameState.playerOrder.map((pId, idx) => {
                const team = gameState.playerTeams[pId];
                const isTurn = idx === gameState.currentTurnIndex && gameState.phase === "playing";
                const handCount = gameState.hands[pId]?.length || 0;
                const discardPile = gameState.discardPiles[pId] || [];
                const topDiscard =
                  discardPile.length > 0
                    ? discardPile[discardPile.length - 1]
                    : null;
                const isBot = pId.startsWith("bot_");

                return (
                  <div
                    key={pId}
                    className={`flex items-center justify-between p-2.5 rounded-xl border transition-all ${
                      isTurn
                        ? "bg-white/10 border-amber-400/70 shadow-sm"
                        : "bg-slate-800/40 border-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${TEAM_LABELS[team].dot}`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-100 truncate flex items-center gap-1.5">
                          <span className="truncate">
                            {playerNames[pId] || `Player ${idx + 1}`}
                          </span>
                          {pId === currentUserId && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-teal-500/20 text-teal-300 border border-teal-400/30">
                              You
                            </span>
                          )}
                          {isBot && (
                            <Bot size={12} className="text-slate-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-medium">
                          {handCount} card{handCount === 1 ? "" : "s"} in hand
                          {gameState.pendingDrawPlayerId === pId && (
                            <span className="ml-1.5 text-amber-400 font-bold">
                              • Draw pending
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Top of personal discard pile */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {topDiscard ? (
                        <PlayingCard card={topDiscard} variant="mini" />
                      ) : (
                        <div className="w-9 h-12 rounded-md border border-dashed border-white/15 flex items-center justify-center text-[9px] text-slate-500">
                          Empty
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Compact Live Activity Log */}
          <div className="p-4 rounded-2xl bg-slate-900/70 border border-white/10 backdrop-blur-md">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Recent Moves
            </div>
            <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1 text-[11px]">
              {(gameState.logs || [])
                .slice(-5)
                .reverse()
                .map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start gap-2 text-slate-300 leading-snug"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${
                        log.team ? TEAM_LABELS[log.team].dot : "bg-slate-500"
                      }`}
                    />
                    <span>{log.text}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Player Hand Dock */}
      {!isSpectator && (
        <div className="mt-5 p-4 sm:p-5 rounded-2xl bg-slate-900/85 border border-white/10 backdrop-blur-xl shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Your Hand ({myHand.length})
              </span>
              {selectedCard && (
                <span className="text-xs font-bold text-amber-300">
                  •{" "}
                  {isTwoEyedJack(selectedCard)
                    ? "Two-Eyed Wild: click any open board square"
                    : isOneEyedJack(selectedCard)
                    ? "One-Eyed Jack: click an unlocked opponent chip to remove"
                    : selectedIsDead
                    ? "Dead card! Both board slots occupied"
                    : `${validTargets.length} open spot${
                        validTargets.length === 1 ? "" : "s"
                      } highlighted`}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isMyTurn &&
                selectedIsDead &&
                selectedHandIndex !== null &&
                !gameState.usedDeadCardThisTurn && (
                  <button
                    type="button"
                    onClick={() => handleSwapDeadCard(selectedHandIndex)}
                    disabled={isSubmitting}
                    className="px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    <RefreshCw size={13} />
                    <span>Swap Dead Card</span>
                  </button>
                )}

              {isMyTurn && !canMakeAnyMove && (
                <button
                  type="button"
                  onClick={handlePassTurn}
                  disabled={isSubmitting}
                  className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <SkipForward size={13} />
                  <span>Pass Turn (No Legal Moves)</span>
                </button>
              )}

              {/* Draw Card Button (near hand in Classic Draw mode) */}
              {gameState.drawMode === "classic" && (
                <motion.button
                  type="button"
                  onClick={handleDrawPendingCard}
                  disabled={!myPendingDraw || isSubmitting}
                  animate={myPendingDraw ? { scale: [1, 1.05, 1] } : { scale: 1 }}
                  transition={
                    myPendingDraw ? { duration: 0.9, repeat: Infinity } : undefined
                  }
                  className={`px-4 py-2 rounded-xl font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all ${
                    myPendingDraw
                      ? "bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-[0_0_18px_rgba(245,158,11,0.45)] cursor-pointer"
                      : "bg-slate-800/80 border border-white/10 text-slate-400 cursor-not-allowed opacity-70"
                  }`}
                >
                  <Layers size={14} />
                  <span>
                    {myPendingDraw
                      ? `Draw Card! (${classicSecondsLeft.toFixed(1)}s)`
                      : `Draw Pile: ${gameState.drawPile?.length || 0}`}
                  </span>
                </motion.button>
              )}

              {/* Call Sequence Button (near hand in Manual Call mode) */}
              {gameState.callMode === "manual" && (
                <button
                  type="button"
                  onClick={handleCallSequence}
                  disabled={isSubmitting || gameState.phase !== "playing"}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles size={14} />
                  <span>Call Sequence!</span>
                </button>
              )}
            </div>
          </div>

          {myPendingDraw && (
            <div className="mb-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-1.5">
              <div className="text-[11px] font-bold text-amber-300 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle size={13} className="shrink-0" />
                  <span>
                    Classic Rule: Click <strong>Draw Card!</strong> within 5s before the next player plays or lose 1 card!
                  </span>
                </span>
                <span className="font-mono text-amber-200 shrink-0">
                  {classicSecondsLeft.toFixed(1)}s
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-100"
                  style={{ width: `${classicCountdown}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-center flex-wrap gap-2.5 sm:gap-3.5 pt-3 pb-1 min-h-[112px]">
            {myHand.length === 0 ? (
              <div className="text-xs text-slate-400 italic">
                No cards left in hand.
              </div>
            ) : (
              myHand.map((card, idx) => {
                const dead = isCardDead(card, gameState.chips || {});
                const isSelected = selectedHandIndex === idx;
                return (
                  <PlayingCard
                    key={`${card}_${idx}`}
                    card={card}
                    variant="hand"
                    isSelected={isSelected}
                    isDead={dead}
                    disabled={!isMyTurn && !dead}
                    onMouseEnter={() => {
                      if (isMyTurn) setHoveredHandIndex(idx);
                    }}
                    onMouseLeave={() => setHoveredHandIndex(null)}
                    onClick={() => {
                      if (!isMyTurn) {
                        showToast("Wait for your turn to play.");
                        return;
                      }
                      setSelectedHandIndex(isSelected ? null : idx);
                    }}
                  />
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Victory Overlay Modal */}
      <AnimatePresence>
        {gameState.phase === "finished" && !dismissedWinModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDismissedWinModal(true)}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl bg-slate-900 border border-white/15 p-8 text-center shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setDismissedWinModal(true)}
                aria-label="Close win popup and review board"
                className="absolute top-4 right-4 p-2 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400">
                <Trophy size={32} />
              </div>

              <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">
                Match Complete
              </div>
              <h2 className="text-3xl font-black text-white mb-2">
                {gameState.winner === "draw"
                  ? "Stalemate Draw!"
                  : gameState.winner
                  ? `${TEAM_LABELS[gameState.winner].name} Wins!`
                  : "Game Over"}
              </h2>
              <p className="text-xs text-slate-400 mb-6">
                {gameState.winner && gameState.winner !== "draw"
                  ? `Completed ${teamSeqCounts[gameState.winner]} Sequence${
                      teamSeqCounts[gameState.winner] === 1 ? "" : "s"
                    } to claim victory.`
                  : "All cards were exhausted."}
              </p>

              {/* Winning Players */}
              {gameState.winner && gameState.winner !== "draw" && (
                <div className="mb-6 flex flex-wrap justify-center gap-2">
                  {gameState.playerOrder
                    .filter((pId) => gameState.playerTeams[pId] === gameState.winner)
                    .map((pId) => (
                      <span
                        key={pId}
                        className={`px-3 py-1 rounded-full text-xs font-bold border ${
                          TEAM_LABELS[gameState.winner as SequenceTeam].badge
                        }`}
                      >
                        <Crown size={11} className="inline mr-1" />
                        {playerNames[pId] || "Player"}
                      </span>
                    ))}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setDismissedWinModal(true)}
                  className="w-full py-3 px-6 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-white/15 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Eye size={15} />
                  <span>Review Board</span>
                </button>

                {isHost ? (
                  <button
                    type="button"
                    onClick={handleReturnToLobby}
                    disabled={isSubmitting}
                    className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw size={16} />
                    <span>Play Again / Return to Lobby</span>
                  </button>
                ) : (
                  <div className="text-xs text-slate-400 font-semibold pt-1">
                    Waiting for host to return to the lobby...
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Collapsible Rules Quick-Reference Modal */}
      <AnimatePresence>
        {showRulesModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowRulesModal(false)}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-3xl bg-slate-900 border border-white/15 p-6 text-slate-200 shadow-2xl max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                <h3 className="text-lg font-black text-white">
                  Sequence — Quick Rules
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(false)}
                  className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3 text-xs leading-relaxed text-slate-300">
                <p>
                  <strong className="text-white">Goal:</strong> Form rows of{" "}
                  <strong>5 chips</strong> horizontally, vertically, or diagonally.
                  With 2 teams you need <strong>2 Sequences</strong>; with 3 teams
                  you need <strong>1 Sequence</strong>.
                </p>
                <p>
                  <strong className="text-white">Free Corners:</strong> The 4
                  corners act as wild chips for everyone simultaneously (so only 4
                  chips connected to a corner form a Sequence).
                </p>
                <p>
                  <strong className="text-amber-300">
                    Two-Eyed Jacks (J♣, J♦):
                  </strong>{" "}
                  Wild! Place a chip on any open non-corner square.
                </p>
                <p>
                  <strong className="text-rose-300">
                    One-Eyed Jacks (J♠, J♥):
                  </strong>{" "}
                  Remove one opponent chip from any space not locked in a
                  completed Sequence.
                </p>
                <p>
                  <strong className="text-white">Dead Cards:</strong> If both
                  board squares for a card are occupied, swap up to 1 dead card per
                  turn before playing.
                </p>
                <p>
                  <strong className="text-white">Overlapping Rule:</strong> A
                  second Sequence may share at most <strong>1 intersecting chip</strong>{" "}
                  (like a +, T, or L). Extending a line of 5 into 6–9 does not
                  count as two.
                </p>
                <p>
                  <strong className="text-white">Classic Draw Rule:</strong> When
                  enabled in lobby, click <em>Draw Card!</em> before the next player
                  plays or you forfeit that draw permanently.
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
