"use client";

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Room,
  RoomSettings,
  updateRoomStatus,
  updateRoomSettings,
  GAME_LIMITS,
  updatePlayerAvatar,
  updateSequencePlayerTeam,
  addBotToRoom,
  fillRoomWithBots,
  clearBotsFromRoom,
  removeBotFromRoom,
} from "@/lib/firebase/rooms";
import {
  ALL_SEQUENCE_TEAMS,
  VALID_SEQUENCE_PLAYER_COUNTS,
  getCardsPerPlayer,
  getEffectiveTeamCount,
  getSequencesToWin,
  resolveSequenceTeams,
  SequenceDifficulty,
  SequenceTeam,
} from "@/lib/sequenceData";
import {
  Copy,
  Check,
  User,
  Crown,
  Settings,
  Play,
  Users,
  Eye,
  HelpCircle,
  Bot,
  UserPlus,
  Zap,
  Trash2,
  X,
} from "lucide-react";

interface RoomLobbyProps {
  roomId: string;
  roomData: Room;
  currentUserId: string;
}

export function RoomLobby({ roomId, roomData, currentUserId }: RoomLobbyProps) {
  const isHost = roomData.hostId === currentUserId;
  const players = roomData.players;
  const playerNames = roomData.playerNames || {};

  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [botLoading, setBotLoading] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string | null>(
    roomData.playerAvatars?.[currentUserId] || null
  );

  const defaultSettings: RoomSettings = roomData.settings || {
    allowSpectators: true,
    firstTurn: "random",
    deckEdition: "standard",
  };

  const handleAddBot = async () => {
    if (!isHost || botLoading) return;
    setBotLoading(true);
    try {
      await addBotToRoom(roomId);
    } catch (err) {
      console.error("Failed to add test subject", err);
    } finally {
      setBotLoading(false);
    }
  };

  const handleFillBots = async () => {
    if (!isHost || botLoading) return;
    setBotLoading(true);
    try {
      await fillRoomWithBots(roomId);
    } catch (err) {
      console.error("Failed to fill test subjects", err);
    } finally {
      setBotLoading(false);
    }
  };

  const handleClearBots = async () => {
    if (!isHost || botLoading) return;
    setBotLoading(true);
    try {
      await clearBotsFromRoom(roomId);
    } catch (err) {
      console.error("Failed to clear test subjects", err);
    } finally {
      setBotLoading(false);
    }
  };

  const handleRemoveBot = async (botId: string) => {
    if (!isHost || botLoading) return;
    setBotLoading(true);
    try {
      await removeBotFromRoom(roomId, botId);
    } catch (err) {
      console.error("Failed to remove test subject", err);
    } finally {
      setBotLoading(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStartGame = async () => {
    try {
      setSaving(true);
      await updateRoomStatus(roomId, "in-progress");
    } catch (err) {
      console.error("Failed to start game", err);
    } finally {
      setSaving(false);
    }
  };

  const handleSettingChange = async (key: keyof RoomSettings, value: any) => {
    if (!isHost) return;
    const updatedSettings = {
      ...defaultSettings,
      [key]: value,
    };
    try {
      await updateRoomSettings(roomId, updatedSettings, roomData.maxPlayers);
    } catch (err) {
      console.error("Failed to update settings", err);
    }
  };

  const handleMaxPlayersChange = async (val: number) => {
    if (!isHost) return;
    try {
      if (roomData.gameType === "Mafia") {
        const allowedMafias = Math.max(1, Math.floor((val - 1) / 2));
        const safeMafias = Math.min(defaultSettings.mafiaCount || 1, allowedMafias);
        const allowedDoctors = Math.max(0, val - safeMafias - 1);
        const safeDoctors = Math.min(defaultSettings.doctorCount ?? 1, allowedDoctors);

        const updatedSettings: RoomSettings = {
          ...defaultSettings,
          mafiaCount: safeMafias,
          doctorCount: safeDoctors,
        };
        await updateRoomSettings(roomId, updatedSettings, val);
      } else if (roomData.gameType === "Sequence") {
        const effectiveTeamCount = getEffectiveTeamCount(val, defaultSettings.sequenceTeamCount);
        const updatedSettings: RoomSettings = {
          ...defaultSettings,
          sequenceTeamCount: effectiveTeamCount,
        };
        await updateRoomSettings(roomId, updatedSettings, val);
      } else {
        await updateRoomSettings(roomId, defaultSettings, val);
      }
    } catch (err) {
      console.error("Failed to update max players", err);
    }
  };

  const handleMafiaCountChange = async (newMafiaCount: number) => {
    if (!isHost) return;
    const allowedMafias = Math.max(1, Math.floor((roomData.maxPlayers - 1) / 2));
    const safeMafias = Math.max(1, Math.min(newMafiaCount, allowedMafias));
    const allowedDoctors = Math.max(0, roomData.maxPlayers - safeMafias - 1);
    const safeDoctors = Math.min(defaultSettings.doctorCount ?? 1, allowedDoctors);

    const updatedSettings: RoomSettings = {
      ...defaultSettings,
      mafiaCount: safeMafias,
      doctorCount: safeDoctors,
    };
    try {
      await updateRoomSettings(roomId, updatedSettings, roomData.maxPlayers);
    } catch (err) {
      console.error("Failed to update mafia count", err);
    }
  };

  const handleDoctorCountChange = async (newDoctorCount: number) => {
    if (!isHost) return;
    const safeMafias = defaultSettings.mafiaCount || 1;
    const allowedDoctors = Math.max(0, roomData.maxPlayers - safeMafias - 1);
    const safeDoctors = Math.max(0, Math.min(newDoctorCount, allowedDoctors));

    const updatedSettings: RoomSettings = {
      ...defaultSettings,
      doctorCount: safeDoctors,
    };
    try {
      await updateRoomSettings(roomId, updatedSettings, roomData.maxPlayers);
    } catch (err) {
      console.error("Failed to update doctor count", err);
    }
  };

  const isMafia = roomData.gameType === "Mafia";
  const isSequence = roomData.gameType === "Sequence";
  const minPlayers = isMafia ? 3 : 2;
  const maxAllowedForGame = isMafia ? 16 : (GAME_LIMITS[roomData.gameType] || 2);

  const currentMafiaCount = defaultSettings.mafiaCount || 1;
  const currentDoctorCount = defaultSettings.doctorCount ?? 1;
  const maxMafias = Math.max(1, Math.floor((roomData.maxPlayers - 1) / 2));
  const maxDoctors = Math.max(0, roomData.maxPlayers - currentMafiaCount - 1);
  const innocentsCount = Math.max(1, roomData.maxPlayers - currentMafiaCount - currentDoctorCount);

  const requiredForMafia = currentMafiaCount + currentDoctorCount + 1;
  const isLobbyFull = players.length >= roomData.maxPlayers;
  const hasMinimumPlayers = players.length >= requiredForMafia;

  const isSequencePlayerCountValid = (VALID_SEQUENCE_PLAYER_COUNTS as readonly number[]).includes(players.length);
  const sequencePreviewTeamCount = getEffectiveTeamCount(
    isSequencePlayerCountValid ? players.length : roomData.maxPlayers,
    defaultSettings.sequenceTeamCount
  );
  const sequenceResolved = isSequence
    ? resolveSequenceTeams(
        players,
        sequencePreviewTeamCount,
        defaultSettings.sequencePlayerTeams
      )
    : null;
  const sequenceTeamsPreview = sequenceResolved ? sequenceResolved.playerTeams : {};

  const handleSequenceTeamPick = async (targetId: string, color: SequenceTeam) => {
    try {
      await updateSequencePlayerTeam(roomId, targetId, color);
    } catch (err) {
      console.error("Failed to update Sequence team color", err);
    }
  };

  const canStart = isMafia
    ? (isLobbyFull || hasMinimumPlayers)
    : isSequence
    ? isSequencePlayerCountValid
    : players.length >= 2;

  const AVATAR_COLORS = [
    "#3a9b8d", "#8f2a31", "#7c423b", "#d9822b",
    "#e5c453", "#5c7b39", "#2c5d82", "#7b4b70",
    "#a34343", "#4f8a8b", "#9b786f", "#342f33"
  ];

  const handleColorSelect = async (color: string) => {
    setSelectedColor(color);
    try {
      await updatePlayerAvatar(roomId, currentUserId, color);
    } catch (err) {
      console.error("Failed to update avatar", err);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 md:p-8 font-sans">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-wheat border-4 border-espresso rounded-3xl overflow-hidden shadow-[8px_8px_0px_var(--color-espresso)] relative"
      >
        {/* Glow Effects */}
        <div className="absolute -top-12 -left-12 w-48 h-48 bg-dark-cyan/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-12 -right-12 w-48 h-48 bg-fiery-terracotta/20 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="p-6 md:p-8 border-b-4 border-espresso flex flex-col md:flex-row md:items-center justify-between gap-4 bg-wheat/50">
          <div>
            <div className="text-xs text-fiery-terracotta font-black tracking-widest uppercase mb-1 drop-shadow-sm">Room Lobby</div>
            <h2 className="text-3xl font-black text-stormy-teal flex items-center gap-3">
              <span>{roomData.gameType}</span>
              <span className="text-xs px-2.5 py-1 bg-dark-cyan text-wheat border-2 border-espresso rounded-full font-bold shadow-[2px_2px_0px_var(--color-espresso)]">
                Max {roomData.maxPlayers} Players
              </span>
            </h2>
          </div>

          {/* Game Code Display */}
          <div className="flex items-center gap-2 bg-wheat border-2 border-espresso px-4 py-3 rounded-2xl shadow-[4px_4px_0px_var(--color-espresso)]">
            <div className="flex flex-col">
              <span className="text-[10px] text-espresso/70 font-bold uppercase tracking-wider">Lobby Code</span>
              <span className="text-lg font-mono font-black text-dark-cyan tracking-widest drop-shadow-sm">{roomId}</span>
            </div>
            <button
              onClick={handleCopyCode}
              className="ml-3 p-2 bg-wheat hover:bg-fiery-terracotta hover:text-wheat text-espresso rounded-xl transition-all border-2 border-espresso shadow-[2px_2px_0px_var(--color-espresso)] active:shadow-none active:translate-y-[2px] active:translate-x-[2px]"
              title="Copy Code"
            >
              {copied ? <Check size={18} className="text-dark-cyan" /> : <Copy size={18} />}
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y-4 lg:divide-y-0 lg:divide-x-4 divide-espresso">

          {/* Players Roster (Left Column) */}
          <div className="col-span-1 lg:col-span-7 p-6 md:p-8 bg-wheat">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-black text-espresso/80 uppercase tracking-widest flex items-center gap-2">
                <Users size={16} />
                <span>Players in Room ({players.length}/{roomData.maxPlayers})</span>
              </h3>
            </div>

            {/* Test Subjects (Bots) Toolbar for Host */}
            {isHost && (
              <div className="mb-6 p-4 rounded-2xl bg-wheat border-2 border-espresso shadow-[4px_4px_0px_var(--color-espresso)]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-stormy-teal flex items-center gap-1.5">
                    <Bot size={16} className="text-dark-cyan" />
                    <span>{isSequence ? "Comp Mode / AI Bots" : "Test Subjects (AI Bots for Testing)"}</span>
                  </span>
                  {players.some(p => p.startsWith("bot_")) && (
                    <button
                      type="button"
                      onClick={handleClearBots}
                      disabled={botLoading}
                      className="text-[10px] font-bold text-fiery-terracotta hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={12} /> Clear Bots
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-espresso/80 mb-3 font-medium">
                  {isSequence
                    ? "Playing solo or need more seats? Add AI opponents/teammates to test or play Comp Mode!"
                    : "Testing solo? Add automated test subjects to fill the lobby, test roles, ready confirmations, and run the game!"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={botLoading || players.length >= roomData.maxPlayers}
                    onClick={handleAddBot}
                    className="px-3.5 py-2 rounded-xl bg-wheat hover:bg-dark-cyan hover:text-wheat text-espresso font-black text-xs border-2 border-espresso shadow-[2px_2px_0px_var(--color-espresso)] active:translate-y-[1px] disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus size={14} />
                    <span>+ Add 1 Test Subject</span>
                  </button>

                  <button
                    type="button"
                    disabled={botLoading || players.length >= roomData.maxPlayers}
                    onClick={handleFillBots}
                    className="px-3.5 py-2 rounded-xl bg-dark-cyan hover:bg-fiery-terracotta text-wheat font-black text-xs border-2 border-espresso shadow-[2px_2px_0px_var(--color-espresso)] active:translate-y-[1px] disabled:opacity-40 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Zap size={14} />
                    <span>⚡ Fill Lobby to Max ({roomData.maxPlayers})</span>
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {players.map((pId, idx) => {
                const isPlayerHost = pId === roomData.hostId;
                const isBotPlayer = pId.startsWith("bot_");
                const name = playerNames[pId] || `Player ${idx + 1}`;

                return (
                  <motion.div
                    key={pId}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="flex items-center justify-between p-4 bg-wheat border-2 border-espresso rounded-2xl hover:bg-white/40 transition-colors shadow-[2px_2px_0px_var(--color-espresso)]"
                  >
                    <div className="flex items-center gap-3">
                      <div 
                        className="w-10 h-10 rounded-full flex items-center justify-center text-wheat font-bold shadow-md relative border-2 border-espresso shrink-0"
                        style={{ backgroundColor: roomData.playerAvatars?.[pId] || "var(--color-stormy-teal)" }}
                      >
                        {isBotPlayer ? (
                          <Bot size={20} className="text-wheat" />
                        ) : roomData.playerAvatars?.[pId] ? (
                          <div className="flex gap-0.5 mt-2">
                             <div className="w-2.5 h-2.5 bg-wheat rounded-full flex items-center justify-center border border-espresso"><div className="w-1 h-1 bg-espresso rounded-full" /></div>
                             <div className="w-2.5 h-2.5 bg-wheat rounded-full flex items-center justify-center border border-espresso"><div className="w-1 h-1 bg-espresso rounded-full" /></div>
                          </div>
                        ) : (
                          name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-stormy-teal flex items-center gap-2">
                          <span>{name}</span>
                          {pId === currentUserId && (
                            <span className="text-[10px] bg-dark-cyan text-wheat px-1.5 py-0.5 rounded border-2 border-espresso font-bold shadow-sm">
                              You
                            </span>
                          )}
                          {isBotPlayer && (
                            <span className="text-[10px] bg-amber-500/20 text-espresso border border-espresso/40 px-1.5 py-0.2 rounded font-bold">
                              Bot
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-espresso/70 font-bold">
                          {isBotPlayer ? "Simulated Subject" : "Joined"}
                        </span>
                      </div>
                    </div>

                      <div className="flex items-center gap-2">
                      {isSequence && sequenceTeamsPreview[pId] && (
                        <div className="flex items-center gap-1.5">
                          {(pId === currentUserId || (isHost && isBotPlayer)) && (
                            <div
                              className="flex items-center gap-1 bg-wheat px-1.5 py-1 rounded-full border border-espresso/30"
                              title="Pick chip color"
                            >
                              {ALL_SEQUENCE_TEAMS.map((color) => {
                                const isCurrent = sequenceTeamsPreview[pId] === color;
                                const bg =
                                  color === "blue"
                                    ? "bg-blue-600"
                                    : color === "green"
                                    ? "bg-emerald-600"
                                    : "bg-rose-600";
                                return (
                                  <button
                                    key={color}
                                    type="button"
                                    onClick={() => handleSequenceTeamPick(pId, color)}
                                    aria-label={`Set ${name} to ${color} team`}
                                    className={`w-4 h-4 rounded-full ${bg} transition-transform cursor-pointer ${
                                      isCurrent
                                        ? "ring-2 ring-espresso scale-110"
                                        : "opacity-45 hover:opacity-90 hover:scale-105"
                                    }`}
                                  />
                                );
                              })}
                            </div>
                          )}
                          <span
                            className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border-2 border-espresso ${
                              sequenceTeamsPreview[pId] === "blue"
                                ? "bg-blue-600 text-white"
                                : sequenceTeamsPreview[pId] === "green"
                                ? "bg-emerald-600 text-white"
                                : "bg-rose-600 text-white"
                            }`}
                          >
                            {sequenceTeamsPreview[pId]} Team
                          </span>
                        </div>
                      )}

                      {isPlayerHost && (
                        <span className="flex items-center gap-1.5 text-xs text-fiery-terracotta bg-fiery-terracotta/10 border-2 border-fiery-terracotta/50 px-2.5 py-1 rounded-full font-bold">
                          <Crown size={12} />
                          <span>Host</span>
                        </span>
                      )}

                      {isHost && isBotPlayer && (
                        <button
                          type="button"
                          onClick={() => handleRemoveBot(pId)}
                          disabled={botLoading}
                          className="p-1 rounded-lg text-espresso/50 hover:text-fiery-terracotta hover:bg-fiery-terracotta/10 transition-colors cursor-pointer"
                          title="Remove test subject"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })}

              {/* Waiting Slots */}
              {Array.from({ length: Math.max(0, roomData.maxPlayers - players.length) }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className="flex items-center justify-between p-4 border-2 border-dashed border-espresso/40 rounded-2xl bg-wheat/50 opacity-80"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-wheat border-2 border-espresso/40 flex items-center justify-center text-espresso/50 shadow-sm">
                      <User size={18} />
                    </div>
                    <div>
                      <span className="font-bold text-espresso/50 italic">Waiting for player...</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Settings & Controls (Right Column) */}
          <div className="col-span-1 lg:col-span-5 p-6 md:p-8 flex flex-col justify-between bg-wheat/50">
            <div>
              <h3 className="text-sm font-black text-espresso/80 uppercase tracking-widest mb-6 flex items-center gap-2">
                <User size={16} />
                <span>Select Appearance</span>
              </h3>

              <div className="mb-8 relative flex flex-col items-center">
                 {/* Dice Background glow as in Richup */}
                 <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-wheat blur-2xl rounded-full" />
                 
                 <div className="grid grid-cols-4 gap-4 relative z-10 p-4">
                    {AVATAR_COLORS.map(color => (
                       <button
                         key={color}
                         onClick={() => handleColorSelect(color)}
                         className="w-12 h-12 rounded-full transition-transform hover:scale-110 flex items-center justify-center relative shadow-lg"
                         style={{ 
                            backgroundColor: color,
                            boxShadow: selectedColor === color ? `0 0 20px 2px ${color}80` : 'none'
                         }}
                       >
                          {selectedColor === color && (
                             <div className="flex gap-1 mt-2">
                               <div className="w-3 h-3 bg-white rounded-full flex items-center justify-center"><div className="w-1.5 h-1.5 bg-black rounded-full" /></div>
                               <div className="w-3 h-3 bg-white rounded-full flex items-center justify-center"><div className="w-1.5 h-1.5 bg-black rounded-full" /></div>
                             </div>
                          )}
                       </button>
                    ))}
                 </div>
              </div>

              <h3 className="text-sm font-black text-espresso/80 uppercase tracking-widest mb-6 flex items-center gap-2 mt-8">
                <Settings size={16} />
                <span>Room Settings</span>
              </h3>

              <div className="space-y-6">
                {/* Max Players Limit */}
                <div>
                  <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-2">Max Players</label>
                  {isHost ? (
                    <select
                      value={roomData.maxPlayers}
                      onChange={(e) => handleMaxPlayersChange(Number(e.target.value))}
                      className="w-full bg-wheat border-2 border-espresso text-stormy-teal p-3 rounded-xl focus:outline-none focus:ring-4 focus:ring-fiery-terracotta/20 font-bold shadow-[2px_2px_0px_var(--color-espresso)]"
                    >
                      {isSequence
                        ? VALID_SEQUENCE_PLAYER_COUNTS.map((num) => (
                            <option key={num} value={num}>
                              {num} Players ({getCardsPerPlayer(num)} cards each)
                            </option>
                          ))
                        : Array.from({ length: maxAllowedForGame - minPlayers + 1 }, (_, i) => i + minPlayers).map((num) => (
                            <option key={num} value={num}>
                              {num} Players
                            </option>
                          ))}
                    </select>
                  ) : (
                    <div className="w-full bg-wheat border-2 border-espresso/40 text-espresso/70 p-3 rounded-xl font-bold italic">
                      {roomData.maxPlayers} Players (Set by Host)
                    </div>
                  )}
                </div>

                {/* Sequence specific settings */}
                {isSequence && (
                  <div className="space-y-4 p-4 bg-wheat border-2 border-espresso rounded-2xl shadow-[2px_2px_0px_var(--color-espresso)]">
                    <div className="flex items-center justify-between pb-2 border-b border-espresso/20">
                      <span className="text-xs font-black text-espresso uppercase tracking-wider flex items-center gap-1.5">
                        <span>🃏 Sequence Setup</span>
                      </span>
                      <span className="text-[10px] font-black bg-dark-cyan text-wheat px-2 py-0.5 rounded-full border border-espresso">
                        {getSequencesToWin(sequencePreviewTeamCount)} Seq to Win
                      </span>
                    </div>

                    {/* Team Split */}
                    <div>
                      <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-1.5">
                        Team Split
                      </label>
                      {(roomData.maxPlayers === 6 || roomData.maxPlayers === 12) && isHost ? (
                        <div className="grid grid-cols-2 gap-2">
                          {([2, 3] as const).map((tc) => (
                            <button
                              key={tc}
                              type="button"
                              onClick={() => handleSettingChange("sequenceTeamCount", tc)}
                              className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                                (defaultSettings.sequenceTeamCount || 2) === tc
                                  ? "bg-dark-cyan text-wheat border-espresso shadow-[2px_2px_0px_var(--color-espresso)] font-bold"
                                  : "bg-wheat hover:bg-dark-cyan/15 text-espresso border-espresso/50"
                              }`}
                            >
                              <div className="text-xs font-black">{tc} Teams</div>
                              <div className="text-[10px] opacity-80">
                                {tc === 2 ? "Blue vs Green • 2 Seq" : "Blue/Green/Red • 1 Seq"}
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="p-2.5 bg-espresso/5 border border-espresso/20 rounded-xl text-xs font-bold text-espresso flex items-center justify-between">
                          <span>
                            {sequencePreviewTeamCount === 2
                              ? "2 Teams (Blue vs Green)"
                              : "3 Teams (Blue vs Green vs Red)"}
                          </span>
                          <span className="text-[11px] text-fiery-terracotta">
                            {getSequencesToWin(sequencePreviewTeamCount)} Seq to win
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Draw Mode Toggle */}
                    <div>
                      <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-1.5">
                        Draw Rule
                      </label>
                      {isHost ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleSettingChange("sequenceDrawMode", "auto")}
                            className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                              (defaultSettings.sequenceDrawMode || "auto") === "auto"
                                ? "bg-dark-cyan text-wheat border-espresso shadow-[2px_2px_0px_var(--color-espresso)] font-bold"
                                : "bg-wheat hover:bg-dark-cyan/15 text-espresso border-espresso/50"
                            }`}
                          >
                            <div className="text-xs font-black">Auto-Draw</div>
                            <div className="text-[10px] opacity-80">Draws right after play</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSettingChange("sequenceDrawMode", "classic")}
                            className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                              defaultSettings.sequenceDrawMode === "classic"
                                ? "bg-fiery-terracotta text-wheat border-espresso shadow-[2px_2px_0px_var(--color-espresso)] font-bold"
                                : "bg-wheat hover:bg-fiery-terracotta/15 text-espresso border-espresso/50"
                            }`}
                          >
                            <div className="text-xs font-black">Classic Rule</div>
                            <div className="text-[10px] opacity-80">Forgot-to-Draw penalty</div>
                          </button>
                        </div>
                      ) : (
                        <div className="p-2.5 bg-espresso/5 border border-espresso/20 rounded-xl text-xs font-bold text-espresso">
                          {defaultSettings.sequenceDrawMode === "classic"
                            ? "Classic (Manual Draw + Forgot-to-Draw Penalty)"
                            : "Auto-Draw (Automatic Replacement)"}
                        </div>
                      )}
                    </div>

                    {/* Call Sequence Toggle */}
                    <div>
                      <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-1.5">
                        Sequence Detection
                      </label>
                      {isHost ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleSettingChange("sequenceCallMode", "auto")}
                            className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                              (defaultSettings.sequenceCallMode || "auto") === "auto"
                                ? "bg-dark-cyan text-wheat border-espresso shadow-[2px_2px_0px_var(--color-espresso)] font-bold"
                                : "bg-wheat hover:bg-dark-cyan/15 text-espresso border-espresso/50"
                            }`}
                          >
                            <div className="text-xs font-black">Auto-Detect</div>
                            <div className="text-[10px] opacity-80">Auto-locks 5 in a row</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSettingChange("sequenceCallMode", "manual")}
                            className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                              defaultSettings.sequenceCallMode === "manual"
                                ? "bg-fiery-terracotta text-wheat border-espresso shadow-[2px_2px_0px_var(--color-espresso)] font-bold"
                                : "bg-wheat hover:bg-fiery-terracotta/15 text-espresso border-espresso/50"
                            }`}
                          >
                            <div className="text-xs font-black">Call Sequence!</div>
                            <div className="text-[10px] opacity-80">Manual call button</div>
                          </button>
                        </div>
                      ) : (
                        <div className="p-2.5 bg-espresso/5 border border-espresso/20 rounded-xl text-xs font-bold text-espresso">
                          {defaultSettings.sequenceCallMode === "manual"
                            ? "Manual Call (Press 'Call Sequence!' to lock)"
                            : "Auto-Detect & Lock"}
                        </div>
                      )}
                    </div>

                    {/* Pick Your Chip Color */}
                    {players.includes(currentUserId) && (
                      <div>
                        <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-1.5">
                          Pick Your Chip Color
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {ALL_SEQUENCE_TEAMS.map((color) => {
                            const selected = sequenceTeamsPreview[currentUserId] === color;
                            const dotBg =
                              color === "blue"
                                ? "bg-blue-600"
                                : color === "green"
                                ? "bg-emerald-600"
                                : "bg-rose-600";
                            return (
                              <button
                                key={color}
                                type="button"
                                onClick={() => handleSequenceTeamPick(currentUserId, color)}
                                className={`py-2 px-2 rounded-xl border-2 text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                                  selected
                                    ? "bg-dark-cyan text-wheat border-espresso shadow-[2px_2px_0px_var(--color-espresso)]"
                                    : "bg-wheat hover:bg-dark-cyan/15 text-espresso border-espresso/50"
                                }`}
                              >
                                <span className={`w-3 h-3 rounded-full border border-white/60 ${dotBg}`} />
                                <span>{color}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* AI / Comp Mode Difficulty */}
                    <div>
                      <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-1.5">
                        Comp Mode / Bot Difficulty
                      </label>
                      {isHost ? (
                        <div className="grid grid-cols-3 gap-2">
                          {(["easy", "medium", "hard"] as SequenceDifficulty[]).map((diff) => (
                            <button
                              key={diff}
                              type="button"
                              onClick={() => handleSettingChange("sequenceAiDifficulty", diff)}
                              className={`py-2 rounded-xl border-2 text-xs font-black uppercase tracking-wider transition-all ${
                                (defaultSettings.sequenceAiDifficulty || "medium") === diff
                                  ? "bg-dark-cyan text-wheat border-espresso shadow-[2px_2px_0px_var(--color-espresso)]"
                                  : "bg-wheat hover:bg-dark-cyan/15 text-espresso border-espresso/50"
                              }`}
                            >
                              {diff}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="p-2.5 bg-espresso/5 border border-espresso/20 rounded-xl text-xs font-bold uppercase text-espresso">
                          {(defaultSettings.sequenceAiDifficulty || "medium")} AI
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Mafia specific settings: Role Distribution */}
                {roomData.gameType === "Mafia" && (
                  <div className="space-y-4 p-4 bg-wheat border-2 border-espresso rounded-2xl shadow-[2px_2px_0px_var(--color-espresso)]">
                    <div className="flex items-center justify-between pb-2 border-b border-espresso/20">
                      <span className="text-xs font-black text-espresso uppercase tracking-wider flex items-center gap-1.5">
                        <span>🎭 Mafia Mode & Role Setup</span>
                      </span>
                      <span className="text-[10px] font-black bg-fiery-terracotta text-wheat px-2 py-0.5 rounded-full border border-espresso">
                        {roomData.maxPlayers} Players Total
                      </span>
                    </div>

                    {/* Game Mode: Online vs Offline */}
                    <div className="pb-3 border-b border-espresso/20">
                      <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-2">
                        Game Play Mode
                      </label>
                      {isHost ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleSettingChange("mafiaPlayMode", "online")}
                            className={`p-3 rounded-xl border-2 text-left transition-all ${
                              (defaultSettings.mafiaPlayMode || "online") === "online"
                                ? "bg-dark-cyan text-wheat border-espresso shadow-[2px_2px_0px_var(--color-espresso)] font-bold"
                                : "bg-wheat hover:bg-dark-cyan/20 text-espresso border-espresso/50"
                            }`}
                          >
                            <div className="text-xs font-black flex items-center gap-1.5 mb-0.5">
                              <span>🌐 Online Mode</span>
                            </div>
                            <div className="text-[10px] opacity-80 leading-tight">
                              All 3 phases in-app: role reveal, night strikes, & day trial voting.
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSettingChange("mafiaPlayMode", "offline")}
                            className={`p-3 rounded-xl border-2 text-left transition-all ${
                              defaultSettings.mafiaPlayMode === "offline"
                                ? "bg-fiery-terracotta text-wheat border-espresso shadow-[2px_2px_0px_var(--color-espresso)] font-bold"
                                : "bg-wheat hover:bg-fiery-terracotta/20 text-espresso border-espresso/50"
                            }`}
                          >
                            <div className="text-xs font-black flex items-center gap-1.5 mb-0.5">
                              <span>👥 Offline Mode</span>
                            </div>
                            <div className="text-[10px] opacity-80 leading-tight">
                              Role reveal & ready in-app; game is played verbally in-person!
                            </div>
                          </button>
                        </div>
                      ) : (
                        <div className="p-3 bg-wheat/80 border-2 border-espresso/40 rounded-xl text-xs font-bold text-espresso">
                          {defaultSettings.mafiaPlayMode === "offline" ? (
                            <span className="text-fiery-terracotta font-black flex items-center gap-1.5">
                              <span>👥 Offline Mode (In-Person / IRL Play)</span>
                            </span>
                          ) : (
                            <span className="text-dark-cyan font-black flex items-center gap-1.5">
                              <span>🌐 Online Mode (Full In-App 3 Phases)</span>
                            </span>
                          )}
                          <div className="text-[10px] text-espresso/70 mt-1 font-normal">
                            {defaultSettings.mafiaPlayMode === "offline"
                              ? "Role reveal & readiness are confirmed on your phone, then the match is played verbally in person."
                              : "Full digital game: role reveal, secret night actions, and day trial voting happen in-app."}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Mafias count */}
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-fiery-terracotta flex items-center gap-1">
                          <span>🔪 Mafia Count</span>
                        </div>
                        <div className="text-[10px] text-espresso/70">Night syndicate assassins</div>
                      </div>
                      {isHost ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleMafiaCountChange(currentMafiaCount - 1)}
                            disabled={currentMafiaCount <= 1}
                            className="w-8 h-8 rounded-lg bg-wheat border-2 border-espresso font-black flex items-center justify-center hover:bg-fiery-terracotta hover:text-wheat disabled:opacity-30 disabled:pointer-events-none transition-colors shadow-sm"
                          >
                            -
                          </button>
                          <span className="w-6 text-center font-black text-base text-fiery-terracotta">
                            {currentMafiaCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleMafiaCountChange(currentMafiaCount + 1)}
                            disabled={currentMafiaCount >= maxMafias}
                            className="w-8 h-8 rounded-lg bg-wheat border-2 border-espresso font-black flex items-center justify-center hover:bg-fiery-terracotta hover:text-wheat disabled:opacity-30 disabled:pointer-events-none transition-colors shadow-sm"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono font-black text-sm text-fiery-terracotta bg-fiery-terracotta/10 px-3 py-1 rounded-lg border border-fiery-terracotta/40">
                          {currentMafiaCount} Mafia
                        </span>
                      )}
                    </div>

                    {/* Doctors count */}
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-dark-cyan flex items-center gap-1">
                          <span>💉 Doctor Count</span>
                        </div>
                        <div className="text-[10px] text-espresso/70">Night protectors & healers</div>
                      </div>
                      {isHost ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDoctorCountChange(currentDoctorCount - 1)}
                            disabled={currentDoctorCount <= 0}
                            className="w-8 h-8 rounded-lg bg-wheat border-2 border-espresso font-black flex items-center justify-center hover:bg-dark-cyan hover:text-wheat disabled:opacity-30 disabled:pointer-events-none transition-colors shadow-sm"
                          >
                            -
                          </button>
                          <span className="w-6 text-center font-black text-base text-dark-cyan">
                            {currentDoctorCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDoctorCountChange(currentDoctorCount + 1)}
                            disabled={currentDoctorCount >= maxDoctors}
                            className="w-8 h-8 rounded-lg bg-wheat border-2 border-espresso font-black flex items-center justify-center hover:bg-dark-cyan hover:text-wheat disabled:opacity-30 disabled:pointer-events-none transition-colors shadow-sm"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono font-black text-sm text-dark-cyan bg-dark-cyan/10 px-3 py-1 rounded-lg border border-dark-cyan/40">
                          {currentDoctorCount} Doctor
                        </span>
                      )}
                    </div>

                    {/* Innocents (Civilian) count */}
                    <div className="flex items-center justify-between pt-2 border-t border-espresso/20">
                      <div>
                        <div className="text-xs font-bold text-stormy-teal flex items-center gap-1">
                          <span>🛡️ Innocent Citizens</span>
                        </div>
                        <div className="text-[10px] text-espresso/70">Calculated remaining citizens</div>
                      </div>
                      <span className="font-mono font-black text-sm text-stormy-teal bg-espresso/10 px-3 py-1 rounded-lg border border-espresso/30">
                        {innocentsCount} Innocents
                      </span>
                    </div>

                    <div className="p-2.5 bg-espresso/5 rounded-xl border border-espresso/20 text-[11px] text-espresso/80 leading-relaxed">
                      💡 <strong>Roles:</strong> {currentMafiaCount} Mafia, {currentDoctorCount} Doctor, and {innocentsCount} Innocents will be secretly dealt when the game begins!
                    </div>
                  </div>
                )}

                {/* Spectator Policy */}
                <div className="flex items-center justify-between p-4 bg-wheat border-2 border-espresso shadow-[2px_2px_0px_var(--color-espresso)] rounded-2xl">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-stormy-teal flex items-center gap-1.5">
                      <Eye size={14} className="text-espresso/70" />
                      <span>Allow Spectators</span>
                    </span>
                    <span className="text-xs text-espresso/70">Allow users to view your game live</span>
                  </div>
                  {isHost ? (
                    <button
                      onClick={() => handleSettingChange("allowSpectators", !defaultSettings.allowSpectators)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors border-2 border-espresso ${defaultSettings.allowSpectators ? "bg-dark-cyan" : "bg-espresso/20"
                        }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full border border-espresso transition-transform ${defaultSettings.allowSpectators ? "translate-x-6 bg-wheat" : "translate-x-1 bg-espresso"
                          }`}
                      />
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-espresso/70">
                      {defaultSettings.allowSpectators ? "Enabled" : "Disabled"}
                    </span>
                  )}
                </div>

                {/* Turn Choice */}
                {!isMafia && !isSequence && (
                <div>
                  <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-2">First Turn</label>
                  {isHost ? (
                    <select
                      value={defaultSettings.firstTurn}
                      onChange={(e) => handleSettingChange("firstTurn", e.target.value)}
                      className="w-full bg-wheat border-2 border-espresso text-stormy-teal p-3 rounded-xl focus:outline-none focus:ring-4 focus:ring-fiery-terracotta/20 font-bold shadow-[2px_2px_0px_var(--color-espresso)]"
                    >
                      <option value="random">Random Selection</option>
                      <option value="host">Host First</option>
                      <option value="opponent">Opponent First</option>
                    </select>
                  ) : (
                    <div className="w-full bg-wheat border-2 border-espresso/40 text-espresso/70 p-3 rounded-xl font-bold uppercase text-xs tracking-wider italic">
                      {defaultSettings.firstTurn === "random"
                        ? "🎲 Random"
                        : defaultSettings.firstTurn === "host"
                          ? "👑 Host"
                          : "⚔️ Opponent"}{" "}
                      goes first
                    </div>
                  )}
                </div>
                )}

                {/* Guess Who specific setting: Deck Edition */}
                {roomData.gameType === "GuessWho" && (
                  <div>
                    <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-2">Deck Edition</label>
                    {isHost ? (
                      <select
                        value={defaultSettings.deckEdition || "standard"}
                        onChange={(e) => handleSettingChange("deckEdition", e.target.value)}
                        className="w-full bg-wheat border-2 border-espresso text-stormy-teal p-3 rounded-xl focus:outline-none focus:ring-4 focus:ring-fiery-terracotta/20 font-bold shadow-[2px_2px_0px_var(--color-espresso)]"
                      >
                        <option value="standard">Standard Edition</option>
                        <option value="youtuber">YouTuber (All)</option>
                        <option value="youtuber_uk">YouTuber (UK)</option>
                        <option value="youtuber_usa">YouTuber (USA)</option>
                        <option value="youtuber_india">YouTuber (India)</option>
                        <option value="youtuber_gaming">YouTuber (Gaming)</option>
                      </select>
                    ) : (
                      <div className="w-full bg-wheat border-2 border-espresso/40 text-espresso/70 p-3 rounded-xl font-bold uppercase text-xs tracking-wider italic">
                        {defaultSettings.deckEdition === "standard"
                          ? "👥 Standard Edition"
                          : `🎥 ${defaultSettings.deckEdition?.replace('youtuber_', '').toUpperCase()} Edition`}
                      </div>
                    )}
                  </div>
                )}

                {/* Battleship specific setting: Game Mode */}
                {roomData.gameType === "Battleship" && (
                  <div>
                    <label className="block text-xs font-black text-espresso/80 uppercase tracking-wider mb-2">Game Mode</label>
                    {isHost ? (
                      <select
                        value={defaultSettings.battleshipMode || "classic"}
                        onChange={(e) => handleSettingChange("battleshipMode", e.target.value)}
                        className="w-full bg-wheat border-2 border-espresso text-stormy-teal p-3 rounded-xl focus:outline-none focus:ring-4 focus:ring-fiery-terracotta/20 font-bold shadow-[2px_2px_0px_var(--color-espresso)]"
                      >
                        <option value="classic">Classic (10x10)</option>
                        <option value="powerups">Power Ups (15x15)</option>
                      </select>
                    ) : (
                      <div className="w-full bg-wheat border-2 border-espresso/40 text-espresso/70 p-3 rounded-xl font-bold uppercase text-xs tracking-wider italic">
                        {defaultSettings.battleshipMode === "powerups"
                          ? "⚡ Power Ups (15x15)"
                          : "⚓ Classic (10x10)"}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Launch Game controls */}
            <div className="mt-8 pt-6 border-t-4 border-espresso">
              {isHost ? (
                <button
                  onClick={handleStartGame}
                  disabled={!canStart || saving}
                  className={`w-full py-4 flex items-center justify-center gap-2 rounded-2xl font-black uppercase tracking-widest transition-all duration-300 border-2 border-espresso shadow-[4px_4px_0px_var(--color-espresso)] ${canStart
                      ? "bg-fiery-terracotta hover:bg-[#a6343c] text-wheat active:shadow-none active:translate-y-[4px] active:translate-x-[4px]"
                      : "bg-espresso/20 text-espresso/40 cursor-not-allowed shadow-[2px_2px_0px_var(--color-espresso)]"
                    }`}
                >
                  <Play size={20} fill="currentColor" />
                  <span>
                    {saving
                      ? "Deploying..."
                      : isMafia
                        ? isLobbyFull
                          ? "Launch Mafia Game (Lobby Full!)"
                          : canStart
                            ? `Launch Mafia Game (${players.length}/${roomData.maxPlayers})`
                            : `Waiting for Players (${players.length}/${roomData.maxPlayers})`
                        : "Launch Match"}
                  </span>
                </button>
              ) : (
                <div className="text-center p-4 bg-wheat border-2 border-espresso shadow-[2px_2px_0px_var(--color-espresso)] rounded-2xl">
                  <div className="text-xs font-black text-dark-cyan animate-pulse uppercase tracking-widest flex items-center justify-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-dark-cyan animate-ping border border-espresso" />
                    <span>Awaiting host deployment...</span>
                  </div>
                </div>
              )}

              {isMafia ? (
                <p className="text-xs text-center text-fiery-terracotta mt-4 font-black uppercase tracking-widest flex items-center justify-center gap-1 drop-shadow-sm">
                  <HelpCircle size={14} />
                  <span>
                    {!canStart
                      ? `Waiting for players (${players.length}/${roomData.maxPlayers}). Minimum ${requiredForMafia} needed.`
                      : isLobbyFull
                        ? `Lobby full (${players.length}/${roomData.maxPlayers}) — Host can start!`
                        : `Lobby open (${players.length}/${roomData.maxPlayers}) — Ready to launch or wait for more.`}
                  </span>
                </p>
              ) : isSequence && !canStart ? (
                <p className="text-xs text-center text-fiery-terracotta mt-4 font-black uppercase tracking-widest flex items-center justify-center gap-1 drop-shadow-sm">
                  <HelpCircle size={14} />
                  <span>Sequence requires 2, 3, 4, 6, 8, 9, 10, or 12 players (add a friend or AI bot).</span>
                </p>
              ) : !canStart && (
                <p className="text-xs text-center text-fiery-terracotta mt-4 font-black uppercase tracking-widest flex items-center justify-center gap-1 drop-shadow-sm">
                  <HelpCircle size={14} />
                  <span>Waiting for friends to join...</span>
                </p>
              )}
            </div>

          </div>
        </div>
      </motion.div>
    </div>
  );
}
