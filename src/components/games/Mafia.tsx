"use client";

import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Room,
  MafiaGameState,
  MafiaRole,
  updateGameState,
  resetRoomToLobby,
} from "@/lib/firebase/rooms";
import {
  Skull,
  Shield,
  Heart,
  Eye,
  EyeOff,
  Crown,
  Users,
  Play,
  Sun,
  Moon,
  Sparkles,
  Check,
  AlertTriangle,
  RotateCcw,
  Vote,
  Clock,
  Volume2,
  VolumeX,
  ChevronRight,
  ChevronLeft,
  Radio,
} from "lucide-react";

interface MafiaProps {
  roomId: string;
  currentUserId: string;
  roomData: Room;
}

// Lightweight Web Audio SFX helper (pure browser synthesis, zero assets/network requests)
function playTone(type: "ready" | "night" | "dawn" | "gavel" | "win" | "chime") {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (type === "ready") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.12); // E5
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === "night") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, now); // A3
      osc.frequency.exponentialRampToValueAtTime(146.83, now + 0.4); // D3
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
      osc.start(now);
      osc.stop(now + 0.6);
    } else if (type === "dawn") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(392, now); // G4
      osc.frequency.setValueAtTime(523.25, now + 0.12); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.25); // E5
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
      osc.start(now);
      osc.stop(now + 0.5);
    } else if (type === "gavel") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.18);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === "win") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.12);
      osc.frequency.setValueAtTime(659.25, now + 0.25);
      osc.frequency.setValueAtTime(880, now + 0.38);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.8);
      osc.start(now);
      osc.stop(now + 0.8);
    } else if (type === "chime") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  } catch {
    // Ignore autoplay or browser restrictions
  }
}

export function Mafia({ roomId, currentUserId, roomData }: MafiaProps) {
  const isHost = roomData.hostId === currentUserId;
  const players = roomData.players || [];
  const playerNames = roomData.playerNames || {};
  const playerAvatars = roomData.playerAvatars || {};
  const isSpectator = !players.includes(currentUserId);

  const [roleRevealed, setRoleRevealed] = useState(true);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [narratorStep, setNarratorStep] = useState(0);

  // 1. Host initializes the game state if not already initialized
  useEffect(() => {
    if (!roomData.gameState && isHost && players.length >= 2) {
      const playMode = roomData.settings?.mafiaPlayMode || "online";
      const mafiaCount = Math.max(
        1,
        Math.min(
          roomData.settings?.mafiaCount || 1,
          Math.floor((players.length - 1) / 2) || 1
        )
      );
      const doctorCount = Math.max(
        0,
        Math.min(
          roomData.settings?.doctorCount ?? 1,
          players.length - mafiaCount - 1
        )
      );

      // Randomly shuffle players
      const shuffled = [...players].sort(() => Math.random() - 0.5);
      const roles: Record<string, MafiaRole> = {};

      shuffled.forEach((pId, idx) => {
        if (idx < mafiaCount) {
          roles[pId] = "mafia";
        } else if (idx < mafiaCount + doctorCount) {
          roles[pId] = "doctor";
        } else {
          roles[pId] = "innocent";
        }
      });

      const initialGameState: MafiaGameState = {
        playMode,
        phase: "role_reveal",
        roles,
        readyPlayers: [],
        alivePlayers: [...players],
        eliminatedPlayers: [],
        dayNumber: 1,
        mafiaVotes: {},
        doctorPick: {},
        lastNightVictim: null,
        lastNightSaved: false,
        dayVotes: {},
        lastEliminated: null,
        logs: [
          {
            id: "1",
            text: `Match launched in ${playMode.toUpperCase()} mode. Review your secret identity.`,
            type: "reveal",
            timestamp: Date.now(),
          },
        ],
        winner: null,
      };

      updateGameState(roomId, initialGameState).catch((err) =>
        console.error("Failed to initialize Mafia game state", err)
      );
    }
  }, [roomData.gameState, isHost, players, roomData.settings, roomId]);

  const gameState = roomData.gameState as MafiaGameState | undefined;

  // Clear target when phase changes
  useEffect(() => {
    setSelectedTarget(null);
  }, [gameState?.phase, gameState?.dayNumber]);

  // Sound triggers on phase transition
  useEffect(() => {
    if (!soundEnabled || !gameState?.phase) return;
    if (gameState.phase === "night") playTone("night");
    else if (gameState.phase === "night_results") playTone("dawn");
    else if (gameState.phase === "day_voting") playTone("gavel");
    else if (gameState.phase === "game_over") playTone("win");
  }, [gameState?.phase, soundEnabled]);

  // Automated behaviors for Test Subjects (Bots)
  useEffect(() => {
    if (!isHost || !gameState || !gameState.roles) return;

    // 1. Role Reveal: Bots confirm readiness after 1 second
    if (gameState.phase === "role_reveal") {
      const unreadyBots = gameState.alivePlayers.filter(
        (id) => id.startsWith("bot_") && !gameState.readyPlayers.includes(id)
      );
      if (unreadyBots.length > 0) {
        const timer = setTimeout(async () => {
          const newReady = Array.from(new Set([...gameState.readyPlayers, ...unreadyBots]));
          await updateGameState(roomId, {
            ...gameState,
            readyPlayers: newReady,
          });
        }, 1000);
        return () => clearTimeout(timer);
      }
    }

    // 2. Online Night Phase: Bots with roles submit night actions
    if (gameState.phase === "night" && gameState.playMode === "online") {
      const aliveBotMafias = gameState.alivePlayers.filter(
        (id) => id.startsWith("bot_") && gameState.roles[id] === "mafia" && !gameState.mafiaVotes[id]
      );
      const aliveBotDoctors = gameState.alivePlayers.filter(
        (id) => id.startsWith("bot_") && gameState.roles[id] === "doctor" && !gameState.doctorPick[id]
      );

      if (aliveBotMafias.length > 0 || aliveBotDoctors.length > 0) {
        const timer = setTimeout(async () => {
          const newMafiaVotes = { ...gameState.mafiaVotes };
          const newDoctorPick = { ...gameState.doctorPick };

          // Mafia picks random non-mafia target
          const potentialVictims = gameState.alivePlayers.filter(
            (id) => gameState.roles[id] !== "mafia"
          );
          if (potentialVictims.length > 0) {
            aliveBotMafias.forEach((botId) => {
              const randomTarget = potentialVictims[Math.floor(Math.random() * potentialVictims.length)];
              newMafiaVotes[botId] = randomTarget;
            });
          }

          // Doctor picks random alive target
          if (gameState.alivePlayers.length > 0) {
            aliveBotDoctors.forEach((botId) => {
              const randomTarget = gameState.alivePlayers[Math.floor(Math.random() * gameState.alivePlayers.length)];
              newDoctorPick[botId] = randomTarget;
            });
          }

          await updateGameState(roomId, {
            ...gameState,
            mafiaVotes: newMafiaVotes,
            doctorPick: newDoctorPick,
          });
        }, 1400);
        return () => clearTimeout(timer);
      }
    }

    // 3. Online Day Voting Phase: Bots vote on alive players
    if (gameState.phase === "day_voting" && gameState.playMode === "online") {
      const unvotedBots = gameState.alivePlayers.filter(
        (id) => id.startsWith("bot_") && !gameState.dayVotes[id]
      );
      if (unvotedBots.length > 0) {
        const timer = setTimeout(async () => {
          const newDayVotes = { ...gameState.dayVotes };
          unvotedBots.forEach((botId) => {
            const shouldSkip = Math.random() < 0.15;
            if (shouldSkip) {
              newDayVotes[botId] = "skip";
            } else {
              const targets = gameState.alivePlayers.filter((id) => id !== botId);
              if (targets.length > 0) {
                newDayVotes[botId] = targets[Math.floor(Math.random() * targets.length)];
              } else {
                newDayVotes[botId] = "skip";
              }
            }
          });

          await updateGameState(roomId, {
            ...gameState,
            dayVotes: newDayVotes,
          });
        }, 1600);
        return () => clearTimeout(timer);
      }
    }
  }, [
    isHost,
    roomId,
    gameState?.phase,
    gameState?.playMode,
    gameState?.readyPlayers,
    gameState?.mafiaVotes,
    gameState?.doctorPick,
    gameState?.dayVotes,
    gameState?.alivePlayers,
    gameState?.roles,
  ]);

  const myRole: MafiaRole = gameState?.roles?.[currentUserId] || "innocent";

  // Find syndicate partners (other Mafias)
  const fellowMafias = useMemo(() => {
    if (!gameState?.roles || myRole !== "mafia") return [];
    return Object.entries(gameState.roles)
      .filter(([pId, r]) => r === "mafia" && pId !== currentUserId)
      .map(([pId]) => playerNames[pId] || "Unknown Mafia");
  }, [gameState?.roles, myRole, currentUserId, playerNames]);

  if (!gameState || !gameState.roles) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <div className="w-16 h-16 border-4 border-red-500 border-t-transparent rounded-full animate-spin mb-4" />
        <h3 className="text-xl font-bold text-stone-100">Dealing Secret Roles...</h3>
        <p className="text-xs text-stone-400 mt-1">Preparing classified dossiers for all players.</p>
      </div>
    );
  }

  const isOffline = gameState.playMode === "offline";
  const isAlive = gameState.alivePlayers.includes(currentUserId);
  const isReady = gameState.readyPlayers.includes(currentUserId);
  const allReady =
    gameState.alivePlayers.length > 0 &&
    gameState.alivePlayers.every((pId) => gameState.readyPlayers.includes(pId));

  // Handler: Click Ready
  const handleToggleReady = async () => {
    if (isReady || isSubmitting || isSpectator) return;
    setIsSubmitting(true);
    if (soundEnabled) playTone("ready");
    try {
      const updatedReady = Array.from(new Set([...gameState.readyPlayers, currentUserId]));
      await updateGameState(roomId, {
        ...gameState,
        readyPlayers: updatedReady,
      });
    } catch (err) {
      console.error("Failed to set ready", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Host starts game from Role Reveal phase
  const handleStartGameFromReveal = async () => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    if (soundEnabled) playTone("night");
    try {
      if (isOffline) {
        // Offline Mode: Proceed to in-person narrator guidance screen
        await updateGameState(roomId, {
          ...gameState,
          phase: "offline_play",
          logs: [
            ...gameState.logs,
            {
              id: Date.now().toString(),
              text: "All players confirmed their roles! In-person offline play has started.",
              type: "info",
              timestamp: Date.now(),
            },
          ],
        });
      } else {
        // Online Mode: Proceed to interactive Night 1
        await updateGameState(roomId, {
          ...gameState,
          phase: "night",
          dayNumber: 1,
          mafiaVotes: {},
          doctorPick: {},
          logs: [
            ...gameState.logs,
            {
              id: Date.now().toString(),
              text: "All players confirmed their roles. Night 1 begins. The town goes to sleep.",
              type: "info",
              timestamp: Date.now(),
            },
          ],
        });
      }
    } catch (err) {
      console.error("Failed to start game", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Offline Mode - Host toggles a player's elimination status in real-time
  const handleTogglePlayerStatusOffline = async (targetId: string) => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    if (soundEnabled) playTone("chime");
    try {
      const isCurrentlyAlive = gameState.alivePlayers.includes(targetId);
      let updatedAlive = [...gameState.alivePlayers];
      let updatedEliminated = [...gameState.eliminatedPlayers];

      if (isCurrentlyAlive) {
        updatedAlive = updatedAlive.filter((id) => id !== targetId);
        if (!updatedEliminated.includes(targetId)) updatedEliminated.push(targetId);
      } else {
        updatedEliminated = updatedEliminated.filter((id) => id !== targetId);
        if (!updatedAlive.includes(targetId)) updatedAlive.push(targetId);
      }

      // Check win condition
      const aliveMafias = updatedAlive.filter((id) => gameState.roles[id] === "mafia");
      const aliveInnocents = updatedAlive.filter((id) => gameState.roles[id] !== "mafia");

      let winner: "mafia" | "innocents" | null = null;
      if (aliveMafias.length === 0) {
        winner = "innocents";
      } else if (aliveMafias.length >= aliveInnocents.length) {
        winner = "mafia";
      }

      await updateGameState(roomId, {
        ...gameState,
        alivePlayers: updatedAlive,
        eliminatedPlayers: updatedEliminated,
        winner,
        logs: [
          ...gameState.logs,
          {
            id: Date.now().toString(),
            text: isCurrentlyAlive
              ? `${playerNames[targetId]} was marked as eliminated.`
              : `${playerNames[targetId]} was restored to alive.`,
            type: "info",
            timestamp: Date.now(),
          },
        ],
      });
    } catch (err) {
      console.error("Failed to toggle player status", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Offline Mode - Conclude Match
  const handleFinishOfflineMatch = async (winnerOverride?: "mafia" | "innocents" | null) => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    if (soundEnabled) playTone("win");
    try {
      const aliveMafias = gameState.alivePlayers.filter((id) => gameState.roles[id] === "mafia");
      const finalWinner =
        winnerOverride !== undefined
          ? winnerOverride
          : aliveMafias.length === 0
          ? "innocents"
          : "mafia";

      await updateGameState(roomId, {
        ...gameState,
        phase: "game_over",
        winner: finalWinner,
        logs: [
          ...gameState.logs,
          {
            id: Date.now().toString(),
            text: `In-person game finished. Winner declared: ${finalWinner?.toUpperCase()}`,
            type: "info",
            timestamp: Date.now(),
          },
        ],
      });
    } catch (err) {
      console.error("Failed to finish offline match", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Online Mode Handler: Mafia Target Pick
  const handleMafiaTarget = async (targetId: string) => {
    if (!isAlive || myRole !== "mafia" || isSubmitting || isSpectator) return;
    setIsSubmitting(true);
    if (soundEnabled) playTone("chime");
    try {
      const updatedMafiaVotes = {
        ...gameState.mafiaVotes,
        [currentUserId]: targetId,
      };
      await updateGameState(roomId, {
        ...gameState,
        mafiaVotes: updatedMafiaVotes,
      });
      setSelectedTarget(targetId);
    } catch (err) {
      console.error("Failed to submit mafia vote", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Online Mode Handler: Doctor Protect Pick
  const handleDoctorProtect = async (targetId: string) => {
    if (!isAlive || myRole !== "doctor" || isSubmitting || isSpectator) return;
    setIsSubmitting(true);
    if (soundEnabled) playTone("chime");
    try {
      const updatedDoctorPick = {
        ...gameState.doctorPick,
        [currentUserId]: targetId,
      };
      await updateGameState(roomId, {
        ...gameState,
        doctorPick: updatedDoctorPick,
      });
      setSelectedTarget(targetId);
    } catch (err) {
      console.error("Failed to submit doctor pick", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Online Mode Handler: Resolve Night & Bring Dawn
  const handleResolveNight = async () => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    try {
      // 1. Determine Mafia target (most voted)
      const votesCount: Record<string, number> = {};
      Object.entries(gameState.mafiaVotes).forEach(([, target]) => {
        votesCount[target] = (votesCount[target] || 0) + 1;
      });

      let mafiaTarget: string | null = null;
      let highestVotes = 0;
      Object.entries(votesCount).forEach(([target, count]) => {
        if (count > highestVotes) {
          highestVotes = count;
          mafiaTarget = target;
        }
      });

      // 2. Determine Doctor protection
      const doctorProtected = Object.values(gameState.doctorPick);
      const isSaved = !!mafiaTarget && doctorProtected.includes(mafiaTarget);

      let victim: string | null = null;
      let updatedAlive = [...gameState.alivePlayers];
      let updatedEliminated = [...gameState.eliminatedPlayers];

      if (mafiaTarget && !isSaved) {
        victim = mafiaTarget;
        updatedAlive = updatedAlive.filter((id) => id !== victim);
        updatedEliminated.push(victim);
      }

      // Check win conditions
      const aliveMafias = updatedAlive.filter((id) => gameState.roles[id] === "mafia");
      const aliveInnocents = updatedAlive.filter((id) => gameState.roles[id] !== "mafia");

      let winner: "mafia" | "innocents" | null = null;
      if (aliveMafias.length === 0) {
        winner = "innocents";
      } else if (aliveMafias.length >= aliveInnocents.length) {
        winner = "mafia";
      }

      const logText = isSaved
        ? `Night ${gameState.dayNumber}: The Mafia attacked, but the Doctor saved the victim! Nobody died.`
        : victim
        ? `Night ${gameState.dayNumber}: ${playerNames[victim] || "A citizen"} was eliminated by the Mafia.`
        : `Night ${gameState.dayNumber}: No victims were claimed tonight.`;

      await updateGameState(roomId, {
        ...gameState,
        alivePlayers: updatedAlive,
        eliminatedPlayers: updatedEliminated,
        lastNightVictim: victim,
        lastNightSaved: isSaved,
        phase: winner ? "game_over" : "night_results",
        winner,
        logs: [
          ...gameState.logs,
          {
            id: Date.now().toString(),
            text: logText,
            type: isSaved ? "save" : victim ? "kill" : "info",
            timestamp: Date.now(),
          },
        ],
      });
    } catch (err) {
      console.error("Failed to resolve night", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Online Mode Handler: Proceed to Day Discussion
  const handleStartDayDiscussion = async () => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await updateGameState(roomId, {
        ...gameState,
        phase: "day_discussion",
        dayVotes: {},
        lastEliminated: null,
      });
    } catch (err) {
      console.error("Failed to start day discussion", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Online Mode Handler: Proceed to Day Voting
  const handleStartDayVoting = async () => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await updateGameState(roomId, {
        ...gameState,
        phase: "day_voting",
        dayVotes: {},
      });
    } catch (err) {
      console.error("Failed to start day voting", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Online Mode Handler: Cast Day Vote
  const handleCastVote = async (targetId: string) => {
    if (!isAlive || isSubmitting || isSpectator) return;
    setIsSubmitting(true);
    if (soundEnabled) playTone("chime");
    try {
      const updatedDayVotes = {
        ...gameState.dayVotes,
        [currentUserId]: targetId,
      };
      await updateGameState(roomId, {
        ...gameState,
        dayVotes: updatedDayVotes,
      });
      setSelectedTarget(targetId);
    } catch (err) {
      console.error("Failed to cast vote", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Online Mode Handler: Tally Day Votes
  const handleTallyDayVotes = async () => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    if (soundEnabled) playTone("gavel");
    try {
      const voteTally: Record<string, number> = {};
      Object.values(gameState.dayVotes).forEach((target) => {
        voteTally[target] = (voteTally[target] || 0) + 1;
      });

      let topTarget: string | null = null;
      let topVotes = 0;
      let isTie = false;

      Object.entries(voteTally).forEach(([target, count]) => {
        if (count > topVotes) {
          topVotes = count;
          topTarget = target;
          isTie = false;
        } else if (count === topVotes && topVotes > 0) {
          isTie = true;
        }
      });

      let updatedAlive = [...gameState.alivePlayers];
      let updatedEliminated = [...gameState.eliminatedPlayers];
      let eliminatedId: string | null = null;
      let eliminatedRole: MafiaRole | null = null;

      if (!isTie && topTarget && topTarget !== "skip") {
        eliminatedId = topTarget;
        eliminatedRole = gameState.roles[eliminatedId] || "innocent";
        updatedAlive = updatedAlive.filter((id) => id !== eliminatedId);
        updatedEliminated.push(eliminatedId);
      }

      // Check win condition
      const aliveMafias = updatedAlive.filter((id) => gameState.roles[id] === "mafia");
      const aliveInnocents = updatedAlive.filter((id) => gameState.roles[id] !== "mafia");

      let winner: "mafia" | "innocents" | null = null;
      if (aliveMafias.length === 0) {
        winner = "innocents";
      } else if (aliveMafias.length >= aliveInnocents.length) {
        winner = "mafia";
      }

      const logText = isTie
        ? `Day ${gameState.dayNumber}: The vote was tied. No one was executed.`
        : topTarget === "skip"
        ? `Day ${gameState.dayNumber}: The town voted to skip execution today.`
        : eliminatedId
        ? `Day ${gameState.dayNumber}: The town executed ${playerNames[eliminatedId] || "a player"}. They were a ${eliminatedRole?.toUpperCase()}!`
        : `Day ${gameState.dayNumber}: No votes were cast.`;

      await updateGameState(roomId, {
        ...gameState,
        alivePlayers: updatedAlive,
        eliminatedPlayers: updatedEliminated,
        lastEliminated: {
          userId: eliminatedId,
          role: eliminatedRole,
          isTie,
          isSkipped: topTarget === "skip",
        },
        phase: winner ? "game_over" : "voting_results",
        winner,
        logs: [
          ...gameState.logs,
          {
            id: Date.now().toString(),
            text: logText,
            type: "vote",
            timestamp: Date.now(),
          },
        ],
      });
    } catch (err) {
      console.error("Failed to tally day votes", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Online Mode Handler: Proceed to Next Night
  const handleProceedToNextNight = async () => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await updateGameState(roomId, {
        ...gameState,
        phase: "night",
        dayNumber: gameState.dayNumber + 1,
        mafiaVotes: {},
        doctorPick: {},
        lastNightVictim: null,
        lastNightSaved: false,
        dayVotes: {},
        lastEliminated: null,
        logs: [
          ...gameState.logs,
          {
            id: Date.now().toString(),
            text: `Night ${gameState.dayNumber + 1} begins. Darkness falls.`,
            type: "info",
            timestamp: Date.now(),
          },
        ],
      });
    } catch (err) {
      console.error("Failed to proceed to next night", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Return to Lobby
  const handleReturnToLobby = async () => {
    if (!isHost || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await resetRoomToLobby(roomId);
    } catch (err) {
      console.error("Failed to reset room to lobby", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Role Metadata
  const roleInfo = {
    mafia: {
      name: "Mafia Syndicate",
      color: "#8f2a31",
      badgeColor: "bg-red-950 text-red-200 border-red-700",
      icon: Skull,
      tagline: "Assassinate citizens by night, blend in by day.",
      description:
        "You belong to the secret crime syndicate. Work with fellow Mafias to eliminate innocent citizens. By day, deflect suspicion and convince the town to execute innocents instead.",
    },
    doctor: {
      name: "Town Doctor",
      color: "#3a9b8d",
      badgeColor: "bg-teal-950 text-teal-200 border-teal-700",
      icon: Heart,
      tagline: "Protect and heal one citizen every night.",
      description:
        "You are the town's savior. Each night, choose one person to protect from the Mafia's attack. If the Mafia chooses your patient, their life will be saved! You can also protect yourself.",
    },
    innocent: {
      name: "Innocent Citizen",
      color: "#7c423b",
      badgeColor: "bg-amber-950 text-amber-200 border-amber-700",
      icon: Shield,
      tagline: "Uncover the mob and vote them out before it's too late.",
      description:
        "You are an honest citizen. You have no night abilities, but your voice and vote are your greatest weapons. Listen carefully to town discussion, spot contradictions, and vote to lynch the hidden Mafias.",
    },
  }[myRole];

  const RoleIcon = roleInfo.icon;
  const aliveTargets = gameState.alivePlayers;

  // Narrator step script for Offline mode
  const NARRATOR_STEPS = [
    {
      title: "1. Town Goes to Sleep",
      icon: Moon,
      color: "text-indigo-400",
      speech: "“Night has fallen upon the town. Everyone close your eyes and go to sleep. Keep your heads down.”",
      tip: "Ensure all players have their eyes closed before continuing.",
    },
    {
      title: "2. Mafia Wake Up",
      icon: Skull,
      color: "text-red-400",
      speech: "“Mafia, wake up. Look around, find your partners, and silently point to choose your victim.”",
      tip: "Note the person the Mafias agree on silently.",
    },
    {
      title: "3. Mafia Sleep",
      icon: Moon,
      color: "text-indigo-400",
      speech: "“Mafia, close your eyes and go back to sleep.”",
      tip: "Wait 2 seconds so no movement gives away roles.",
    },
    {
      title: "4. Doctor Wake Up",
      icon: Heart,
      color: "text-teal-400",
      speech: "“Doctor, wake up. Silently point to one person you wish to heal and protect tonight.”",
      tip: "Note if the Doctor protected the Mafia's victim.",
    },
    {
      title: "5. Doctor Sleep",
      icon: Moon,
      color: "text-indigo-400",
      speech: "“Doctor, close your eyes and go back to sleep.”",
      tip: "Wait 2 seconds before calling the dawn.",
    },
    {
      title: "6. Town Wakes Up",
      icon: Sun,
      color: "text-amber-400",
      speech: "“Morning has arrived! Everyone wake up and open your eyes.”",
      tip: "Announce whether someone died or if the Doctor saved the victim!",
    },
    {
      title: "7. Town Discussion & Accusations",
      icon: Users,
      color: "text-amber-300",
      speech: "“The town square is now open for discussion. Who do you suspect is in the Mafia?”",
      tip: "Allow 2-3 minutes for citizens to debate and make accusations.",
    },
    {
      title: "8. Town Trial & Vote",
      icon: Vote,
      color: "text-red-400",
      speech: "“We will now hold a town vote. Point to the suspect you wish to eliminate on the count of three.”",
      tip: "Tally the votes. The player with the most votes is executed. Mark them dead below!",
    },
  ];

  return (
    <div className="w-full max-w-4xl mx-auto p-4 md:p-6 font-sans select-none">
      {/* Top Banner: Game Phase & Status */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6 flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-stone-900 border-2 border-stone-800 text-stone-100 shadow-xl"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-950 border border-red-700 flex items-center justify-center text-red-400 font-bold shadow-md">
            {gameState.phase === "offline_play" ? (
              <Users size={20} className="text-amber-400" />
            ) : gameState.phase === "night" ? (
              <Moon size={20} className="text-indigo-400" />
            ) : gameState.phase === "role_reveal" ? (
              <Sparkles size={20} className="text-amber-400" />
            ) : (
              <Sun size={20} className="text-amber-400" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-red-400">
                {gameState.phase === "role_reveal"
                  ? "Phase 2: Role Confirmation"
                  : gameState.phase === "offline_play"
                  ? "Offline In-Person Play"
                  : gameState.phase === "night"
                  ? `Night ${gameState.dayNumber}`
                  : gameState.phase === "game_over"
                  ? "Match Complete"
                  : `Day ${gameState.dayNumber}`}
              </span>
              <span
                className={`text-[9px] font-black uppercase px-2 py-0.2 rounded-full border ${
                  isOffline
                    ? "bg-amber-950/80 text-amber-300 border-amber-700"
                    : "bg-teal-950/80 text-teal-300 border-teal-700"
                }`}
              >
                {isOffline ? "👥 Offline Mode" : "🌐 Online Mode"}
              </span>
            </div>
            <h2 className="text-lg md:text-xl font-black text-stone-100 flex items-center gap-2">
              <span>
                {gameState.phase === "role_reveal" && "Role Confirmation & Readiness"}
                {gameState.phase === "offline_play" && "In-Person Match in Progress"}
                {gameState.phase === "night" && "Night Falls Over Town"}
                {gameState.phase === "night_results" && "Dawn Breaks (Night Results)"}
                {gameState.phase === "day_discussion" && "Town Assembly Discussion"}
                {gameState.phase === "day_voting" && "Town Trial & Elimination"}
                {gameState.phase === "voting_results" && "Trial Verdict Results"}
                {gameState.phase === "game_over" && "Game Finished"}
              </span>
            </h2>
          </div>
        </div>

        {/* Status Pills */}
        <div className="flex items-center gap-2 text-xs font-bold">
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2 rounded-xl bg-stone-800 border border-stone-700 text-stone-300 hover:text-white transition-colors"
            title={soundEnabled ? "Mute SFX" : "Enable SFX"}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <div className="px-3 py-1.5 rounded-xl bg-stone-800 border border-stone-700 text-stone-300 flex items-center gap-1.5">
            <Users size={14} className="text-teal-400" />
            <span>
              {gameState.alivePlayers.length} Alive / {gameState.eliminatedPlayers.length} Dead
            </span>
          </div>

          {isSpectator ? (
            <div className="px-3 py-1.5 rounded-xl border bg-purple-950/80 border-purple-700 text-purple-300 flex items-center gap-1.5">
              <Eye size={14} />
              <span>Spectating</span>
            </div>
          ) : (
            <div
              className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 ${
                isAlive
                  ? "bg-emerald-950/80 border-emerald-700 text-emerald-300"
                  : "bg-red-950/80 border-red-700 text-red-300"
              }`}
            >
              {isAlive ? <Check size={14} /> : <Skull size={14} />}
              <span>{isAlive ? "You are Alive" : "You are Dead"}</span>
            </div>
          )}
        </div>
      </motion.div>

      {/* ========================================================================= */}
      {/* 2. ROLE REVEAL & PLAYER READINESS PHASE (Present in BOTH modes) */}
      {/* ========================================================================= */}
      {gameState.phase === "role_reveal" && (
        <div className="space-y-6">
          {/* Secret Role Card */}
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="p-6 md:p-8 rounded-3xl bg-stone-900 border-4 border-stone-800 shadow-2xl relative overflow-hidden"
          >
            <div className="flex items-center justify-between pb-4 border-b border-stone-800 mb-6">
              <span className="text-[11px] font-mono uppercase tracking-widest text-stone-400 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                <span>Classified Identity Dossier</span>
              </span>
              <button
                type="button"
                onClick={() => setRoleRevealed(!roleRevealed)}
                className="flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-200 bg-stone-800 px-3 py-1 rounded-lg border border-stone-700 transition-colors"
              >
                {roleRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                <span>{roleRevealed ? "Hide Role" : "Peek Role"}</span>
              </button>
            </div>

            {roleRevealed ? (
              <div className="flex flex-col md:flex-row items-center gap-6">
                <div
                  className="w-24 h-24 rounded-3xl flex items-center justify-center border-4 shadow-xl shrink-0"
                  style={{
                    backgroundColor: `${roleInfo.color}25`,
                    borderColor: roleInfo.color,
                  }}
                >
                  <RoleIcon size={48} style={{ color: roleInfo.color }} />
                </div>

                <div className="flex-1 text-center md:text-left">
                  <div
                    className={`inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border mb-2 ${roleInfo.badgeColor}`}
                  >
                    {roleInfo.name}
                  </div>
                  <h3 className="text-2xl md:text-3xl font-black text-stone-100 mb-2">
                    {myRole === "mafia" && "You are a MAFIA"}
                    {myRole === "doctor" && "You are the DOCTOR"}
                    {myRole === "innocent" && "You are an INNOCENT CITIZEN"}
                  </h3>
                  <p className="text-stone-300 text-sm leading-relaxed mb-4">
                    {roleInfo.description}
                  </p>

                  {/* Syndicate partner reveal for Mafias */}
                  {myRole === "mafia" && (
                    <div className="p-3 bg-red-950/40 border border-red-900 rounded-xl text-xs text-red-200">
                      <strong>Syndicate Partners:</strong>{" "}
                      {fellowMafias.length > 0 ? (
                        <span>{fellowMafias.join(", ")}</span>
                      ) : (
                        <span className="italic">You are the sole Mafia operative in town.</span>
                      )}
                    </div>
                  )}

                  {isOffline && (
                    <div className="mt-3 p-2.5 bg-amber-950/30 border border-amber-800/40 rounded-xl text-xs text-amber-200/90">
                      👥 <strong>Offline Mode:</strong> Once everyone clicks ready, the host starts the in-person match and guides the night/day verbally!
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-stone-400">
                <EyeOff size={36} className="mx-auto mb-2 text-stone-500" />
                <p className="font-bold text-sm">Role Hidden for Privacy</p>
                <button
                  type="button"
                  onClick={() => setRoleRevealed(true)}
                  className="mt-3 px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-bold rounded-xl border border-stone-700"
                >
                  Click to Reveal
                </button>
              </div>
            )}

            {/* Ready Confirmation Button */}
            {!isSpectator && (
              <div className="mt-8 pt-6 border-t border-stone-800 flex flex-col items-center">
                {!isReady ? (
                  <button
                    type="button"
                    onClick={handleToggleReady}
                    disabled={isSubmitting}
                    className="w-full max-w-md py-4 px-6 rounded-2xl bg-gradient-to-r from-red-700 to-amber-700 hover:from-red-600 hover:to-amber-600 text-white font-black text-base uppercase tracking-wider shadow-lg hover:shadow-red-900/40 active:scale-[0.98] transition-all flex items-center justify-center gap-2 border-2 border-red-500"
                  >
                    <Check size={20} />
                    <span>I Have Seen My Role — Ready!</span>
                  </button>
                ) : (
                  <div className="w-full max-w-md p-4 rounded-2xl bg-emerald-950/80 border-2 border-emerald-600 text-emerald-200 font-bold flex items-center justify-center gap-2 shadow-inner text-center">
                    <Check size={20} className="text-emerald-400" />
                    <span>You are Ready! Waiting for other players...</span>
                  </div>
                )}
              </div>
            )}
          </motion.div>

          {/* Real-time Player Readiness Board */}
          <div className="p-6 rounded-3xl bg-stone-900 border-2 border-stone-800 text-stone-100 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-sm font-black uppercase tracking-wider text-stone-400 flex items-center gap-2">
                <Users size={16} />
                <span>
                  Player Readiness ({gameState.readyPlayers.length}/{gameState.alivePlayers.length})
                </span>
              </h4>
              <span className="text-xs font-mono font-bold text-amber-400">
                {allReady
                  ? "100% Ready!"
                  : `${Math.round(
                      (gameState.readyPlayers.length / (gameState.alivePlayers.length || 1)) * 100
                    )}% Confirmed`}
              </span>
            </div>

            {/* Progress bar */}
            <div className="w-full h-3 bg-stone-800 rounded-full overflow-hidden mb-6 border border-stone-700">
              <motion.div
                className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full"
                animate={{
                  width: `${(gameState.readyPlayers.length / (gameState.alivePlayers.length || 1)) * 100}%`,
                }}
                transition={{ duration: 0.4 }}
              />
            </div>

            {/* Players Grid with Ready Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {gameState.alivePlayers.map((pId) => {
                const name = playerNames[pId] || "Player";
                const playerIsReady = gameState.readyPlayers.includes(pId);
                const playerIsHost = pId === roomData.hostId;
                const isMe = pId === currentUserId;

                return (
                  <div
                    key={pId}
                    className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${
                      playerIsReady
                        ? "bg-emerald-950/30 border-emerald-700/60 text-emerald-200"
                        : "bg-stone-800/50 border-stone-700 text-stone-300"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <div
                        className="w-8 h-8 rounded-full border-2 border-stone-700 flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0"
                        style={{
                          backgroundColor: playerAvatars[pId] || "var(--color-stormy-teal)",
                        }}
                      >
                        {name.charAt(0).toUpperCase()}
                      </div>
                      <div className="truncate">
                        <div className="text-xs font-bold truncate flex items-center gap-1">
                          <span>{name}</span>
                          {isMe && (
                            <span className="text-[9px] bg-stone-700 text-stone-200 px-1 py-0.2 rounded font-mono">
                              You
                            </span>
                          )}
                        </div>
                        {playerIsHost && (
                          <span className="text-[10px] text-amber-400 font-bold flex items-center gap-0.5">
                            <Crown size={10} /> Host
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 ml-2">
                      {playerIsReady ? (
                        <span className="flex items-center gap-1 text-[11px] font-black text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded-full border border-emerald-700">
                          <Check size={12} /> Ready
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[11px] font-black text-amber-400 bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-800 animate-pulse">
                          <Clock size={12} /> Viewing...
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Host Action to Start Game */}
            <div className="mt-8 pt-6 border-t border-stone-800">
              {isHost ? (
                <div>
                  <button
                    type="button"
                    onClick={handleStartGameFromReveal}
                    disabled={!allReady || isSubmitting}
                    className={`w-full py-4 px-6 rounded-2xl font-black text-base uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl border-2 transition-all ${
                      allReady
                        ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-emerald-400 animate-pulse cursor-pointer shadow-emerald-950"
                        : "bg-stone-800 text-stone-500 border-stone-700 cursor-not-allowed opacity-60"
                    }`}
                  >
                    <Play size={20} fill="currentColor" />
                    <span>
                      {allReady
                        ? isOffline
                          ? "Everyone is Ready! Start In-Person Match ➔"
                          : "Everyone is Ready! Start Night 1 ➔"
                        : `Waiting for all players (${gameState.readyPlayers.length}/${gameState.alivePlayers.length})`}
                    </span>
                  </button>
                  {!allReady && (
                    <p className="text-center text-xs text-stone-400 mt-2 font-medium">
                      The game will unlock once every player confirms they have seen their role.
                    </p>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-stone-800/80 border border-stone-700 text-center">
                  <div className="text-xs font-bold text-amber-300 flex items-center justify-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                    <span>
                      {allReady
                        ? `All players ready! Host is about to start ${isOffline ? "in-person play" : "Night 1"}...`
                        : `Waiting for remaining players (${gameState.readyPlayers.length}/${gameState.alivePlayers.length} ready)...`}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* OFFLINE IN-PERSON MATCH PHASE (Exclusive to Offline Mode) */}
      {/* ========================================================================= */}
      {gameState.phase === "offline_play" && (
        <div className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-6 md:p-8 rounded-3xl bg-stone-900 border-2 border-stone-800 text-stone-100 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-4 border-b border-stone-800 mb-6">
              <div className="flex items-center gap-2">
                <Users size={22} className="text-amber-400" />
                <h3 className="text-xl font-black text-stone-100">
                  Offline In-Person Match in Progress
                </h3>
              </div>
              <span className="text-xs text-amber-300 bg-amber-950/80 px-3 py-1 rounded-full border border-amber-700 font-bold flex items-center gap-1.5">
                <Radio size={12} className="text-amber-400 animate-pulse" />
                <span>Playing in Real Life</span>
              </span>
            </div>

            {/* Host Narrator Facilitator Screen */}
            {isHost ? (
              <div className="space-y-8">
                {/* Narrator Script Step-by-Step */}
                <div className="p-6 rounded-2xl bg-stone-800/90 border-2 border-amber-500/40">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-400">
                      📖 Narrator Guide: Step {narratorStep + 1} of {NARRATOR_STEPS.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setNarratorStep((prev) => Math.max(0, prev - 1))}
                        disabled={narratorStep === 0}
                        className="p-1.5 rounded-lg bg-stone-700 hover:bg-stone-600 disabled:opacity-30"
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setNarratorStep((prev) => (prev + 1) % NARRATOR_STEPS.length)}
                        className="p-1.5 rounded-lg bg-stone-700 hover:bg-stone-600"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="mb-4">
                    <h4 className="text-lg font-black text-stone-100 flex items-center gap-2 mb-2">
                      <span>{NARRATOR_STEPS[narratorStep].title}</span>
                    </h4>
                    <div className="p-4 bg-stone-900 rounded-xl border border-stone-700 text-amber-200 font-bold text-sm md:text-base leading-relaxed italic">
                      {NARRATOR_STEPS[narratorStep].speech}
                    </div>
                    <p className="text-xs text-stone-400 mt-2">
                      💡 Tip: {NARRATOR_STEPS[narratorStep].tip}
                    </p>
                  </div>

                  <div className="flex justify-between items-center pt-2">
                    <button
                      type="button"
                      onClick={() => setNarratorStep((prev) => (prev + 1) % NARRATOR_STEPS.length)}
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs rounded-xl flex items-center gap-1"
                    >
                      <span>Next Narrator Step</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>

                {/* Host's Town Tracker with Secret Roles */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-black uppercase tracking-wider text-stone-300">
                      Town Roster & Status (Tap to Mark Dead/Alive)
                    </h4>
                    <span className="text-xs text-stone-400">
                      Only you (the host) see secret roles on this screen
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {players.map((pId) => {
                      const name = playerNames[pId] || "Player";
                      const role = gameState.roles[pId];
                      const alive = gameState.alivePlayers.includes(pId);

                      return (
                        <div
                          key={pId}
                          className={`p-3.5 rounded-2xl border-2 flex items-center justify-between transition-all ${
                            alive
                              ? "bg-stone-800 border-stone-700 text-stone-200"
                              : "bg-red-950/20 border-red-900/60 text-stone-500 opacity-60"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <div
                              className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0"
                              style={{
                                backgroundColor: playerAvatars[pId] || "var(--color-stormy-teal)",
                              }}
                            >
                              {name.charAt(0).toUpperCase()}
                            </div>
                            <div className="truncate">
                              <div className="text-xs font-bold truncate">{name}</div>
                              <span
                                className={`text-[10px] font-black uppercase ${
                                  role === "mafia"
                                    ? "text-red-400"
                                    : role === "doctor"
                                    ? "text-teal-400"
                                    : "text-amber-400"
                                }`}
                              >
                                {role}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleTogglePlayerStatusOffline(pId)}
                            className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                              alive
                                ? "bg-red-900/60 hover:bg-red-800 text-red-200 border-red-700"
                                : "bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 border-emerald-700"
                            }`}
                          >
                            {alive ? "Eliminate 💀" : "Revive 🛡️"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Host Conclude Match Buttons */}
                <div className="pt-6 border-t border-stone-800 flex flex-wrap gap-3 justify-center">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleFinishOfflineMatch("innocents")}
                    className="py-3 px-6 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-black text-xs uppercase tracking-wider border border-teal-500"
                  >
                    🏆 Declare Innocents Won
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleFinishOfflineMatch("mafia")}
                    className="py-3 px-6 rounded-xl bg-red-700 hover:bg-red-600 text-white font-black text-xs uppercase tracking-wider border border-red-500"
                  >
                    🔪 Declare Mafia Won
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleFinishOfflineMatch(undefined)}
                    className="py-3 px-6 rounded-xl bg-stone-700 hover:bg-stone-600 text-white font-black text-xs uppercase tracking-wider border border-stone-500"
                  >
                    Reveal Final Roles & Finish ➔
                  </button>
                </div>
              </div>
            ) : (
              /* Non-Host Player In-Person View */
              <div className="space-y-6">
                <div className="p-6 rounded-2xl bg-stone-800/80 border border-stone-700 text-center">
                  <div
                    className={`inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border mb-3 ${roleInfo.badgeColor}`}
                  >
                    Your Secret Role: {roleInfo.name}
                  </div>
                  <h4 className="text-xl font-black text-stone-100 mb-2">
                    {myRole === "mafia" && "You are a MAFIA"}
                    {myRole === "doctor" && "You are the DOCTOR"}
                    {myRole === "innocent" && "You are an INNOCENT CITIZEN"}
                  </h4>
                  <p className="text-xs text-stone-300 max-w-md mx-auto leading-relaxed">
                    {roleInfo.description}
                  </p>

                  {myRole === "mafia" && fellowMafias.length > 0 && (
                    <div className="mt-4 p-3 bg-red-950/40 border border-red-900 rounded-xl text-xs text-red-200">
                      <strong>Your Mafia Partners:</strong> {fellowMafias.join(", ")}
                    </div>
                  )}
                </div>

                {/* Real-time Living / Dead Town Members */}
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-stone-400 mb-3">
                    Town Survival Status
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {players.map((pId) => {
                      const name = playerNames[pId] || "Player";
                      const alive = gameState.alivePlayers.includes(pId);
                      const isMe = pId === currentUserId;

                      return (
                        <div
                          key={pId}
                          className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                            alive
                              ? "bg-stone-800 border-stone-700 text-stone-200"
                              : "bg-red-950/20 border-red-950 text-stone-500 line-through"
                          }`}
                        >
                          <div
                            className="w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] text-white shrink-0"
                            style={{
                              backgroundColor: playerAvatars[pId] || "var(--color-stormy-teal)",
                            }}
                          >
                            {name.charAt(0).toUpperCase()}
                          </div>
                          <span className="text-xs font-bold truncate">
                            {name} {isMe && "(You)"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-800/40 text-center text-xs text-amber-200">
                  👂 Listen closely to the spoken instructions of the host ({playerNames[roomData.hostId]}).
                  Keep your eyes closed during the night until told to wake up!
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. ONLINE MODE: NIGHT PHASE */}
      {/* ========================================================================= */}
      {!isOffline && gameState.phase === "night" && (
        <div className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-6 md:p-8 rounded-3xl bg-stone-900 border-2 border-stone-800 text-stone-100 shadow-2xl relative overflow-hidden"
          >
            <div className="flex items-center justify-between pb-4 border-b border-stone-800 mb-6">
              <div className="flex items-center gap-2">
                <Moon size={22} className="text-indigo-400" />
                <h3 className="text-xl font-black text-stone-100">
                  Night {gameState.dayNumber} Actions
                </h3>
              </div>
              <span className="text-xs text-indigo-300 bg-indigo-950/80 px-3 py-1 rounded-full border border-indigo-700 font-bold">
                Town is Asleep 🌙
              </span>
            </div>

            {/* Living Mafia Turn */}
            {isAlive && myRole === "mafia" && !isSpectator && (
              <div className="p-6 rounded-2xl bg-red-950/30 border-2 border-red-800 mb-6">
                <div className="flex items-center gap-2 mb-2 text-red-400 font-black text-sm uppercase tracking-wider">
                  <Skull size={18} />
                  <span>Mafia Syndicate Strike Order</span>
                </div>
                <p className="text-xs text-stone-300 mb-4">
                  Select an innocent citizen to eliminate tonight. If there are other Mafias, coordinate your votes!
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {aliveTargets.map((targetId) => {
                    const name = playerNames[targetId] || "Player";
                    const isFellowMafia = gameState.roles[targetId] === "mafia";
                    const isMyPick = gameState.mafiaVotes[currentUserId] === targetId;

                    return (
                      <button
                        key={targetId}
                        type="button"
                        disabled={isFellowMafia || isSubmitting}
                        onClick={() => handleMafiaTarget(targetId)}
                        className={`p-3 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                          isMyPick
                            ? "bg-red-800 border-red-400 text-white font-bold shadow-lg shadow-red-950"
                            : isFellowMafia
                            ? "bg-stone-800/40 border-stone-700/40 text-stone-500 opacity-60 cursor-not-allowed"
                            : "bg-stone-800 hover:bg-stone-700 border-stone-700 text-stone-200"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0"
                            style={{
                              backgroundColor: playerAvatars[targetId] || "var(--color-stormy-teal)",
                            }}
                          >
                            {name.charAt(0).toUpperCase()}
                          </div>
                          <div className="truncate">
                            <span className="truncate text-xs font-bold block">
                              {name} {isFellowMafia && "(Mafia Partner)"}
                            </span>
                            {Object.entries(gameState.mafiaVotes).filter(
                              ([vId, tId]) => tId === targetId && vId !== currentUserId
                            ).length > 0 && (
                              <span className="text-[10px] text-red-300 font-bold flex items-center gap-1">
                                <Skull size={10} /> Partner targeting this citizen
                              </span>
                            )}
                          </div>
                        </div>
                        {isMyPick && <Check size={16} className="text-white shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {gameState.mafiaVotes[currentUserId] && (
                  <div className="mt-4 p-3 rounded-xl bg-red-900/60 border border-red-600 text-xs text-red-100 font-bold flex items-center gap-2">
                    <Check size={16} />
                    <span>Target locked: {playerNames[gameState.mafiaVotes[currentUserId]]}</span>
                  </div>
                )}
              </div>
            )}

            {/* Living Doctor Turn */}
            {isAlive && myRole === "doctor" && !isSpectator && (
              <div className="p-6 rounded-2xl bg-teal-950/30 border-2 border-teal-800 mb-6">
                <div className="flex items-center gap-2 mb-2 text-teal-400 font-black text-sm uppercase tracking-wider">
                  <Heart size={18} />
                  <span>Doctor Medical Protection</span>
                </div>
                <p className="text-xs text-stone-300 mb-4">
                  Select a citizen to protect tonight. If the Mafia strikes them, they will survive!
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {aliveTargets.map((targetId) => {
                    const name = playerNames[targetId] || "Player";
                    const isMe = targetId === currentUserId;
                    const isMyPick = gameState.doctorPick[currentUserId] === targetId;

                    return (
                      <button
                        key={targetId}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleDoctorProtect(targetId)}
                        className={`p-3 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                          isMyPick
                            ? "bg-teal-700 border-teal-300 text-white font-bold shadow-lg shadow-teal-950"
                            : "bg-stone-800 hover:bg-stone-700 border-stone-700 text-stone-200"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0"
                            style={{
                              backgroundColor: playerAvatars[targetId] || "var(--color-stormy-teal)",
                            }}
                          >
                            {name.charAt(0).toUpperCase()}
                          </div>
                          <span className="truncate text-xs font-bold">
                            {name} {isMe && "(You)"}
                          </span>
                        </div>
                        {isMyPick && <Check size={16} className="text-white shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {gameState.doctorPick[currentUserId] && (
                  <div className="mt-4 p-3 rounded-xl bg-teal-900/60 border border-teal-500 text-xs text-teal-100 font-bold flex items-center gap-2">
                    <Check size={16} />
                    <span>Protecting: {playerNames[gameState.doctorPick[currentUserId]]}</span>
                  </div>
                )}
              </div>
            )}

            {/* Innocent Citizen Sleeping View */}
            {(myRole === "innocent" || !isAlive || isSpectator) && (
              <div className="py-12 text-center text-stone-400">
                <Moon size={48} className="mx-auto mb-3 text-indigo-400 animate-pulse" />
                <h4 className="text-lg font-bold text-stone-200 mb-1">
                  You are sleeping soundly...
                </h4>
                <p className="text-xs text-stone-400 max-w-md mx-auto">
                  The innocent citizens are in bed. The night syndicates and doctors are moving in the shadows. Wait for dawn to break.
                </p>
              </div>
            )}

            {/* Host Night Controls */}
            {isHost && (
              <div className="mt-8 pt-6 border-t border-stone-800">
                <button
                  type="button"
                  onClick={handleResolveNight}
                  disabled={isSubmitting}
                  className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-amber-600 to-red-600 hover:from-amber-500 hover:to-red-500 text-white font-black text-base uppercase tracking-wider shadow-xl flex items-center justify-center gap-2 border-2 border-amber-500 cursor-pointer"
                >
                  <Sun size={20} />
                  <span>Bring The Dawn (Resolve Night) ☀️</span>
                </button>
                <p className="text-center text-xs text-stone-400 mt-2">
                  As host, click when night actions are completed to reveal what happened overnight.
                </p>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. ONLINE MODE: NIGHT RESULTS */}
      {/* ========================================================================= */}
      {!isOffline && gameState.phase === "night_results" && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="p-6 md:p-8 rounded-3xl bg-stone-900 border-2 border-stone-800 text-stone-100 shadow-2xl text-center"
        >
          <Sun size={48} className="mx-auto mb-4 text-amber-400 animate-spin" />
          <div className="text-xs font-black uppercase tracking-widest text-amber-400 mb-1">
            Day {gameState.dayNumber} Has Begun
          </div>
          <h3 className="text-2xl md:text-3xl font-black text-stone-100 mb-6">
            Morning Announcements
          </h3>

          <div className="max-w-lg mx-auto p-6 rounded-2xl border-2 mb-8 bg-stone-800/80">
            {gameState.lastNightSaved ? (
              <div className="text-teal-300 space-y-2">
                <Heart size={36} className="mx-auto text-teal-400" />
                <h4 className="text-lg font-black">Miracle! The Doctor Saved a Citizen!</h4>
                <p className="text-xs text-stone-300">
                  The Mafia carried out an attack last night, but the Doctor intervened in time. Nobody died!
                </p>
              </div>
            ) : gameState.lastNightVictim ? (
              <div className="text-red-300 space-y-2">
                <Skull size={36} className="mx-auto text-red-500" />
                <h4 className="text-lg font-black text-red-400">
                  {playerNames[gameState.lastNightVictim]} was Eliminated!
                </h4>
                <p className="text-xs text-stone-300">
                  Tragedy struck during the dark hours. The Mafia found their victim and eliminated them from the town.
                </p>
              </div>
            ) : (
              <div className="text-amber-300 space-y-2">
                <Shield size={36} className="mx-auto text-amber-400" />
                <h4 className="text-lg font-black">A Quiet Night</h4>
                <p className="text-xs text-stone-300">
                  No casualties were recorded last night. The town wakes up intact.
                </p>
              </div>
            )}
          </div>

          {isHost ? (
            <button
              type="button"
              onClick={handleStartDayDiscussion}
              disabled={isSubmitting}
              className="py-4 px-8 rounded-2xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-black text-sm uppercase tracking-wider shadow-lg border-2 border-amber-400 cursor-pointer"
            >
              Assemble Town Discussion ➔
            </button>
          ) : (
            <div className="text-xs text-amber-400 font-bold animate-pulse">
              Waiting for host to begin Town Discussion...
            </div>
          )}
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* 5. ONLINE MODE: DAY DISCUSSION */}
      {/* ========================================================================= */}
      {!isOffline && gameState.phase === "day_discussion" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 md:p-8 rounded-3xl bg-stone-900 border-2 border-stone-800 text-stone-100 shadow-2xl"
        >
          <div className="flex items-center justify-between pb-4 border-b border-stone-800 mb-6">
            <div className="flex items-center gap-2">
              <Sun size={22} className="text-amber-400" />
              <h3 className="text-xl font-black text-stone-100">
                Day {gameState.dayNumber} Discussion & Accusations
              </h3>
            </div>
            <span className="text-xs text-amber-300 bg-amber-950/80 px-3 py-1 rounded-full border border-amber-700 font-bold">
              Town Square Open ☀️
            </span>
          </div>

          <p className="text-xs text-stone-300 mb-6 leading-relaxed">
            The citizens are assembled in the public square. Discuss suspicious behavior, compare notes, and use the floating chat to question suspects before proceeding to the trial vote.
          </p>

          <div className="mb-8">
            <h4 className="text-xs font-black uppercase tracking-wider text-stone-400 mb-3 flex items-center gap-1.5">
              <Users size={14} />
              <span>Living Town Members ({gameState.alivePlayers.length})</span>
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {gameState.alivePlayers.map((pId) => {
                const name = playerNames[pId] || "Player";
                const isMe = pId === currentUserId;
                return (
                  <div
                    key={pId}
                    className="p-3 rounded-2xl bg-stone-800 border border-stone-700 flex items-center gap-2.5 truncate"
                  >
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0"
                      style={{
                        backgroundColor: playerAvatars[pId] || "var(--color-stormy-teal)",
                      }}
                    >
                      {name.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-xs font-bold truncate">
                      {name} {isMe && "(You)"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {gameState.eliminatedPlayers.length > 0 && (
            <div className="mb-8">
              <h4 className="text-xs font-black uppercase tracking-wider text-stone-500 mb-3 flex items-center gap-1.5">
                <Skull size={14} />
                <span>Town Graveyard ({gameState.eliminatedPlayers.length})</span>
              </h4>
              <div className="flex flex-wrap gap-2">
                {gameState.eliminatedPlayers.map((pId) => (
                  <span
                    key={pId}
                    className="px-3 py-1 bg-stone-800/50 border border-stone-700 text-stone-400 text-xs font-bold rounded-xl line-through flex items-center gap-1.5"
                  >
                    <Skull size={12} className="text-stone-500" />
                    {playerNames[pId] || "Player"}
                  </span>
                ))}
              </div>
            </div>
          )}

          {isHost ? (
            <div className="pt-6 border-t border-stone-800 flex justify-center">
              <button
                type="button"
                onClick={handleStartDayVoting}
                disabled={isSubmitting}
                className="w-full max-w-md py-4 px-6 rounded-2xl bg-gradient-to-r from-amber-600 to-red-600 hover:from-amber-500 hover:to-red-500 text-white font-black text-base uppercase tracking-wider shadow-xl flex items-center justify-center gap-2 border-2 border-amber-400 cursor-pointer"
              >
                <Vote size={20} />
                <span>Start Town Trial & Voting ⚖️</span>
              </button>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-stone-800/80 border border-stone-700 text-center">
              <span className="text-xs text-amber-300 font-bold">
                Host will initiate the elimination vote once discussion is complete.
              </span>
            </div>
          )}
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* 6. ONLINE MODE: DAY VOTING */}
      {/* ========================================================================= */}
      {!isOffline && gameState.phase === "day_voting" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 md:p-8 rounded-3xl bg-stone-900 border-2 border-stone-800 text-stone-100 shadow-2xl"
        >
          <div className="flex items-center justify-between pb-4 border-b border-stone-800 mb-6">
            <div className="flex items-center gap-2">
              <Vote size={22} className="text-amber-400" />
              <h3 className="text-xl font-black text-stone-100">
                Day {gameState.dayNumber} Town Trial Vote
              </h3>
            </div>
            <span className="text-xs text-amber-300 bg-amber-950/80 px-3 py-1 rounded-full border border-amber-700 font-bold">
              Votes: {Object.keys(gameState.dayVotes).length} / {gameState.alivePlayers.length}
            </span>
          </div>

          <p className="text-xs text-stone-300 mb-6">
            Cast your vote for who you believe is a Mafia member. The suspect with majority votes will be eliminated. You may also vote to skip.
          </p>

          {isAlive && !isSpectator ? (
            <div className="space-y-4 mb-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {aliveTargets.map((targetId) => {
                  const name = playerNames[targetId] || "Player";
                  const isMe = targetId === currentUserId;
                  const isMyVote = gameState.dayVotes[currentUserId] === targetId;

                  const votesReceived = Object.values(gameState.dayVotes).filter(
                    (v) => v === targetId
                  ).length;

                  return (
                    <button
                      key={targetId}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleCastVote(targetId)}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                        isMyVote
                          ? "bg-amber-600 border-amber-300 text-stone-950 font-black shadow-lg"
                          : "bg-stone-800 hover:bg-stone-700 border-stone-700 text-stone-200"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0"
                          style={{
                            backgroundColor: playerAvatars[targetId] || "var(--color-stormy-teal)",
                          }}
                        >
                          {name.charAt(0).toUpperCase()}
                        </div>
                        <span className="truncate text-xs font-bold">
                          {name} {isMe && "(You)"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {votesReceived > 0 && (
                          <span
                            className={`text-[11px] font-black px-2 py-0.5 rounded-full ${
                              isMyVote
                                ? "bg-stone-900 text-amber-300"
                                : "bg-red-950 text-red-300 border border-red-800"
                            }`}
                          >
                            {votesReceived} votes
                          </span>
                        )}
                        {isMyVote && <Check size={16} />}
                      </div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleCastVote("skip")}
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                    gameState.dayVotes[currentUserId] === "skip"
                      ? "bg-stone-700 border-stone-400 text-white font-black"
                      : "bg-stone-800/60 hover:bg-stone-800 border-dashed border-stone-700 text-stone-400"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={18} />
                    <span className="text-xs font-bold">Skip / No Execution</span>
                  </div>
                  {gameState.dayVotes[currentUserId] === "skip" && (
                    <Check size={16} className="text-stone-200" />
                  )}
                </button>
              </div>

              {gameState.dayVotes[currentUserId] && (
                <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-700 text-xs text-amber-200 font-bold flex items-center gap-2">
                  <Check size={16} />
                  <span>
                    Your vote cast:{" "}
                    {gameState.dayVotes[currentUserId] === "skip"
                      ? "Skip / Abstain"
                      : playerNames[gameState.dayVotes[currentUserId]]}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-stone-800/80 border border-stone-700 text-center mb-6 text-stone-400 text-xs">
              {isSpectator
                ? "Spectators cannot vote in the town trial."
                : "Eliminated players cannot vote in the town trial."}
            </div>
          )}

          {isHost && (
            <div className="pt-6 border-t border-stone-800">
              <button
                type="button"
                onClick={handleTallyDayVotes}
                disabled={isSubmitting}
                className="w-full py-4 px-6 rounded-2xl bg-red-700 hover:bg-red-600 text-white font-black text-base uppercase tracking-wider shadow-xl flex items-center justify-center gap-2 border-2 border-red-500 cursor-pointer"
              >
                <Vote size={20} />
                <span>Tally Votes & Execute Verdict ⚖️</span>
              </button>
            </div>
          )}
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* 7. ONLINE MODE: VOTING RESULTS */}
      {/* ========================================================================= */}
      {!isOffline && gameState.phase === "voting_results" && gameState.lastEliminated && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="p-6 md:p-8 rounded-3xl bg-stone-900 border-2 border-stone-800 text-stone-100 shadow-2xl text-center"
        >
          <Vote size={48} className="mx-auto mb-4 text-amber-400" />
          <div className="text-xs font-black uppercase tracking-widest text-amber-400 mb-1">
            Town Trial Concluded
          </div>
          <h3 className="text-2xl md:text-3xl font-black text-stone-100 mb-6">
            Execution Verdict
          </h3>

          <div className="max-w-lg mx-auto p-6 rounded-2xl border-2 mb-8 bg-stone-800/80">
            {gameState.lastEliminated.isTie ? (
              <div className="text-stone-300 space-y-2">
                <AlertTriangle size={36} className="mx-auto text-amber-400" />
                <h4 className="text-lg font-black">Tie Vote!</h4>
                <p className="text-xs">
                  The votes ended in an exact tie. By town decree, no citizen was executed today.
                </p>
              </div>
            ) : gameState.lastEliminated.isSkipped ? (
              <div className="text-stone-300 space-y-2">
                <Shield size={36} className="mx-auto text-teal-400" />
                <h4 className="text-lg font-black">Skipped Execution</h4>
                <p className="text-xs">
                  The majority of the town chose not to eliminate anyone today.
                </p>
              </div>
            ) : gameState.lastEliminated.userId ? (
              <div className="space-y-3">
                <Skull size={36} className="mx-auto text-red-500" />
                <h4 className="text-xl font-black text-red-400">
                  {playerNames[gameState.lastEliminated.userId]} was Executed!
                </h4>
                <div
                  className={`inline-block px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider border ${
                    gameState.lastEliminated.role === "mafia"
                      ? "bg-red-950 text-red-200 border-red-700"
                      : gameState.lastEliminated.role === "doctor"
                      ? "bg-teal-950 text-teal-200 border-teal-700"
                      : "bg-amber-950 text-amber-200 border-amber-700"
                  }`}
                >
                  Secret Role: {gameState.lastEliminated.role?.toUpperCase()}
                </div>
                <p className="text-xs text-stone-300 mt-2">
                  {gameState.lastEliminated.role === "mafia"
                    ? "Justice was served! A Mafia operative has been brought down."
                    : "A tragic mistake! An innocent was wrongfully condemned."}
                </p>
              </div>
            ) : null}
          </div>

          {isHost ? (
            <button
              type="button"
              onClick={handleProceedToNextNight}
              disabled={isSubmitting}
              className="py-4 px-8 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm uppercase tracking-wider shadow-lg border-2 border-indigo-400 cursor-pointer"
            >
              Advance to Night {gameState.dayNumber + 1} 🌙
            </button>
          ) : (
            <div className="text-xs text-amber-400 font-bold animate-pulse">
              Waiting for host to proceed to next night...
            </div>
          )}
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* 8. GAME OVER PHASE (Shared) */}
      {/* ========================================================================= */}
      {gameState.phase === "game_over" && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="p-6 md:p-8 rounded-3xl bg-stone-900 border-4 border-stone-800 text-stone-100 shadow-2xl text-center"
        >
          <div className="w-20 h-20 mx-auto rounded-3xl flex items-center justify-center border-4 mb-4 shadow-xl bg-stone-800 border-amber-500 text-amber-400">
            {gameState.winner === "innocents" ? (
              <Shield size={48} className="text-teal-400" />
            ) : (
              <Skull size={48} className="text-red-500" />
            )}
          </div>

          <div className="text-xs font-black uppercase tracking-widest text-amber-400 mb-1">
            Match Finished ({isOffline ? "Offline Mode" : "Online Mode"})
          </div>
          <h2 className="text-3xl md:text-4xl font-black mb-3">
            {gameState.winner === "innocents" ? (
              <span className="text-teal-400">INNOCENT CITIZENS WIN! 🏆</span>
            ) : (
              <span className="text-red-500">THE MAFIA SYNDICATE WINS! 🔪</span>
            )}
          </h2>
          <p className="text-stone-300 text-sm max-w-lg mx-auto mb-8">
            {gameState.winner === "innocents"
              ? "All Mafia operatives have been eliminated. Peace and order are restored to the town!"
              : "The Mafia syndicate has overwhelmed the town and taken complete control."}
          </p>

          {/* Full Role Reveal Roster */}
          <div className="max-w-2xl mx-auto mb-8 text-left p-6 rounded-2xl bg-stone-800/80 border border-stone-700">
            <h4 className="text-xs font-black uppercase tracking-wider text-stone-400 mb-4">
              Full Town Identity Dossier
            </h4>
            <div className="space-y-2">
              {players.map((pId) => {
                const name = playerNames[pId] || "Player";
                const role = gameState.roles[pId];
                const alive = gameState.alivePlayers.includes(pId);

                return (
                  <div
                    key={pId}
                    className="flex items-center justify-between p-3 rounded-xl bg-stone-900 border border-stone-700"
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white"
                        style={{
                          backgroundColor: playerAvatars[pId] || "var(--color-stormy-teal)",
                        }}
                      >
                        {name.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-bold text-xs text-stone-200">{name}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                          role === "mafia"
                            ? "bg-red-950 text-red-300 border-red-700"
                            : role === "doctor"
                            ? "bg-teal-950 text-teal-300 border-teal-700"
                            : "bg-amber-950 text-amber-300 border-amber-700"
                        }`}
                      >
                        {role}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          alive
                            ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                            : "bg-stone-800 text-stone-500 line-through"
                        }`}
                      >
                        {alive ? "Survived" : "Eliminated"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Return to Lobby Button */}
          {isHost ? (
            <button
              type="button"
              onClick={handleReturnToLobby}
              disabled={isSubmitting}
              className="py-4 px-8 rounded-2xl bg-gradient-to-r from-amber-600 to-red-600 hover:from-amber-500 hover:to-red-500 text-white font-black text-sm uppercase tracking-wider shadow-xl border-2 border-amber-400 flex items-center justify-center gap-2 mx-auto cursor-pointer"
            >
              <RotateCcw size={18} />
              <span>Play Again / Return to Lobby</span>
            </button>
          ) : (
            <div className="text-xs text-stone-400 font-bold">
              Waiting for host to return to lobby for a rematch...
            </div>
          )}
        </motion.div>
      )}

      {/* Game Activity Log */}
      {gameState.logs && gameState.logs.length > 0 && (
        <div className="mt-8 p-4 rounded-2xl bg-stone-900/60 border border-stone-800 text-stone-400 text-xs">
          <div className="font-bold uppercase tracking-wider text-stone-500 mb-2">
            Game Events Log
          </div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-2 custom-scrollbar">
            {gameState.logs
              .slice()
              .reverse()
              .map((log) => (
                <div key={log.id} className="flex items-start gap-2">
                  <span className="text-stone-600 font-mono">
                    [{new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}]
                  </span>
                  <span
                    className={
                      log.type === "kill"
                        ? "text-red-400 font-bold"
                        : log.type === "save"
                        ? "text-teal-400 font-bold"
                        : log.type === "vote"
                        ? "text-amber-400"
                        : "text-stone-300"
                    }
                  >
                    {log.text}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
