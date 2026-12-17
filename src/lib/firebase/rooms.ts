import { db } from "./config";
import {
  doc,
  setDoc,
  updateDoc,
  arrayUnion,
  getDoc,
} from "firebase/firestore";
import { recordMatchResult } from "./stats";
import {
  getEffectiveTeamCount,
  resolveSequenceTeams,
  type CardCode,
  type SequenceCallMode,
  type SequenceCompletedLine,
  type SequenceDifficulty,
  type SequenceDrawMode,
  type SequenceLastAction,
  type SequenceTeam,
} from "../sequenceData";

export type GameType = "Connect4" | "UltimateTicTacToe" | "GuessWho" | "Chess" | "Checkers" | "Othello" | "Battleship" | "Minesweeper" | "Go" | "Backgammon" | "Ludo" | "SnakesAndLadders" | "Mancala" | "DotsAndBoxes" | "Monopoly" | "Mafia" | "Sequence";

export interface Connect4GameState {
  board: number[]; // 42 elements (6 rows * 7 cols) (0: empty, 1: P1, 2: P2)
  currentTurn: string; // userId
  winner: string | 'draw' | null;
  winningCells: { row: number; col: number }[];
}

export interface UltimateTicTacToeGameState {
  board: number[]; // 81 elements (9 local boards of 9 cells). 0: empty, 1: P1, 2: P2
  globalBoard: number[]; // 9 elements. 0: in progress, 1: P1 won, 2: P2 won, 3: draw
  activeLocalBoardIndex: number | null; // 0-8, or null for "free turn"
  currentTurn: string; // userId
  winner: string | 'draw' | null;
  winningCells: { globalIndices: number[]; localIndices: number[] };
}

export interface MancalaGameState {
  board: number[]; // 14 elements. 0-5: P1, 6: P1 Store. 7-12: P2, 13: P2 Store
  currentTurn: string; // userId
  winner: string | 'draw' | null;
  lastMovePitIndex: number | null;
  extraTurnNotice?: boolean;
  captureNotice?: boolean;
}

export interface GuessWhoCharacter {
  id: string;
  name: string;
  seed: string;
  folder?: string;
}

export interface GuessWhoGameState {
  status: "selecting" | "playing" | "finished";
  mysteryCharacters: Record<string, string>; // Maps userId -> their assigned character ID
  currentTurn: string; // userId whose turn it is to ask/pass
  winner: string | null;
  boardCharacters: GuessWhoCharacter[];
}

export interface BattleshipShot {
  id: string;
  x: number;
  y: number;
  status: "pending" | "hit" | "miss";
  type?: "normal" | "uv";
  hitCount?: number;
}

export interface BattleshipSunkShip {
  id: string;
  x: number;
  y: number;
  orientation: "horizontal" | "vertical";
}

export interface BattleshipGameState {
  status: "placement" | "playing" | "finished";
  readyPlayers: string[]; // Player IDs who locked in their fleet
  currentTurn: string | null;
  winner: string | null;
  // Key = Player ID being shot AT. Value = Array of shots directed at them.
  shotsTargetingPlayer: Record<string, BattleshipShot[]>;
  // Key = Player ID. Value = Array of their ships that have been sunk.
  sunkShips?: Record<string, BattleshipSunkShip[]>;
  // Key = Player ID. Value = Array of collected powerup string IDs.
  inventories?: Record<string, string[]>;
  // Key = Player ID of the jammed player whose shots are randomized.
  jammerTarget?: string | null;
}

export interface MonopolyPlayer {
  id: string;
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  isBankrupt: boolean;
}

export interface MonopolyPropertyState {
  ownerId: string | null;
  houses: number; // 0-5 (5 = hotel)
  isMortgaged: boolean;
}

export interface MonopolyTrade {
  offererId: string;
  receiverId: string;
  offeredCash: number;
  offeredProperties: number[]; // Array of property IDs
  requestedCash: number;
  requestedProperties: number[]; // Array of property IDs
  status: "pending" | "accepted" | "declined";
}

export interface MonopolyAuction {
  propertyId: number;
  highestBidder: string | null;
  currentBid: number;
  timerEnd: number; // timestamp
}

export interface MonopolyGameState {
  status: "playing" | "finished";
  currentTurn: string;
  turnPhase: "ROLL" | "ACTION" | "MANAGEMENT" | "AUCTION";
  players: Record<string, MonopolyPlayer>;
  properties: Record<number, MonopolyPropertyState>; // 0 to 39
  dice: [number, number];
  isRolling?: boolean;
  doublesCount: number;
  activeTrade: MonopolyTrade | null;
  activeAuction: MonopolyAuction | null;
  drawnCard: { type: "chance" | "chest"; id: number } | null;
  winner: string | null;
}

export type MafiaRole = "mafia" | "doctor" | "innocent";
export type MafiaPlayMode = "online" | "offline";
export type MafiaPhase =
  | "role_reveal"
  | "offline_play"
  | "night"
  | "night_results"
  | "day_discussion"
  | "day_voting"
  | "voting_results"
  | "game_over";

export interface MafiaLogEntry {
  id: string;
  text: string;
  type: "info" | "kill" | "save" | "vote" | "reveal";
  timestamp: number;
}

export interface MafiaGameState {
  playMode: MafiaPlayMode;
  phase: MafiaPhase;
  roles: Record<string, MafiaRole>; // userId -> role
  readyPlayers: string[]; // userIds who have clicked "Ready / Understood Role"
  alivePlayers: string[]; // userIds of living players
  eliminatedPlayers: string[]; // userIds of eliminated players
  dayNumber: number; // 1, 2, ...
  mafiaVotes: Record<string, string>; // mafiaUserId -> targetUserId
  doctorPick: Record<string, string>; // doctorUserId -> targetUserId
  lastNightVictim: string | null; // target killed by mafia (or null if saved or none)
  lastNightSaved: boolean; // true if doctor successfully saved the victim
  dayVotes: Record<string, string>; // voterUserId -> targetUserId (or "skip")
  lastEliminated: {
    userId: string | null;
    role: MafiaRole | null;
    isTie?: boolean;
    isSkipped?: boolean;
  } | null;
  logs: MafiaLogEntry[];
  winner: "mafia" | "innocents" | null;
}

export interface SequenceGameState {
  phase: "playing" | "finished";
  playerOrder: string[];
  playerTeams: Record<string, SequenceTeam>;
  activeTeams?: SequenceTeam[];
  teamCount: 2 | 3;
  sequencesToWin: number;
  drawMode: SequenceDrawMode;
  callMode: SequenceCallMode;
  aiDifficulty: SequenceDifficulty;
  currentTurnIndex: number;
  pendingDrawPlayerId: string | null;
  usedDeadCardThisTurn: boolean;
  chips: Record<number, SequenceTeam>;
  completedSequences: SequenceCompletedLine[];
  hands: Record<string, CardCode[]>;
  drawPile: CardCode[];
  discardPiles: Record<string, CardCode[]>;
  lastAction: SequenceLastAction | null;
  logs: { id: string; text: string; team: SequenceTeam | null; timestamp: number }[];
  winner: SequenceTeam | "draw" | null;
}

export interface RoomSettings {
  allowSpectators: boolean;
  firstTurn: "host" | "random" | "opponent";
  deckEdition?: "standard" | "youtuber" | "youtuber_uk" | "youtuber_usa" | "youtuber_india" | "youtuber_gaming";
  battleshipMode?: "classic" | "powerups";
  mafiaCount?: number;
  doctorCount?: number;
  mafiaPlayMode?: MafiaPlayMode;
  sequenceTeamCount?: 2 | 3;
  sequenceDrawMode?: SequenceDrawMode;
  sequenceCallMode?: SequenceCallMode;
  sequenceAiDifficulty?: SequenceDifficulty;
  sequencePlayerTeams?: Record<string, SequenceTeam>;
}

export interface Room {
  roomId: string;
  hostId: string;
  gameType: GameType;
  status: "waiting" | "in-progress" | "finished" | "private_waiting";
  players: string[];
  playerNames: Record<string, string>;
  playerAvatars?: Record<string, string>;
  spectators: string[];
  maxPlayers: number;
  createdAt: number;
  settings?: RoomSettings;
  gameState?: Connect4GameState | UltimateTicTacToeGameState | MancalaGameState | GuessWhoGameState | BattleshipGameState | MonopolyGameState | MafiaGameState | SequenceGameState;
}

export const GAME_LIMITS: Record<GameType, number> = {
  Connect4: 2,
  UltimateTicTacToe: 2,
  GuessWho: 2,
  Battleship: 2,
  Chess: 2,
  Checkers: 2,
  Othello: 2,
  Minesweeper: 1,
  Go: 2,
  Backgammon: 2,
  Ludo: 4,
  SnakesAndLadders: 4,
  Mancala: 2,
  DotsAndBoxes: 2,
  Monopoly: 4,
  Mafia: 16,
  Sequence: 12,
};

export const createRoom = async (hostId: string, hostName: string, gameType: GameType, isPrivate: boolean = false): Promise<string> => {
  const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
  const roomRef = doc(db, "rooms", roomId);

  const defaultMaxPlayers =
    gameType === "Mafia" ? 6 : gameType === "Sequence" ? 2 : GAME_LIMITS[gameType];

  const newRoom: Room = {
    roomId,
    hostId,
    gameType,
    status: isPrivate ? "private_waiting" : "waiting",
    players: [hostId],
    playerNames: { [hostId]: hostName },
    spectators: [],
    maxPlayers: defaultMaxPlayers,
    createdAt: Date.now(),
    settings: {
      allowSpectators: true,
      firstTurn: "random",
      deckEdition: "standard",
      mafiaCount: 1,
      doctorCount: 1,
      mafiaPlayMode: "online",
      sequenceTeamCount: 2,
      sequenceDrawMode: "auto",
      sequenceCallMode: "auto",
      sequenceAiDifficulty: "medium",
    }
  };

  await setDoc(roomRef, newRoom);
  return roomId;
};

export const createSoloSequenceRoom = async (
  hostId: string,
  hostName: string,
  difficulty: SequenceDifficulty = "medium",
  maxPlayers: number = 2
): Promise<string> => {
  const roomId = await createRoom(hostId, hostName, "Sequence", true);
  const roomRef = doc(db, "rooms", roomId);
  const teamCount: 2 | 3 = maxPlayers === 3 || maxPlayers === 9 ? 3 : 2;
  await updateDoc(roomRef, {
    maxPlayers,
    settings: {
      allowSpectators: true,
      firstTurn: "random",
      deckEdition: "standard",
      sequenceTeamCount: teamCount,
      sequenceDrawMode: "auto",
      sequenceCallMode: "auto",
      sequenceAiDifficulty: difficulty,
    },
  });
  await fillRoomWithBots(roomId);
  return roomId;
};

export const joinRoom = async (roomId: string, userId: string, userName: string, avatarUrl?: string | null): Promise<boolean> => {
  const roomRef = doc(db, "rooms", roomId);
  const roomSnap = await getDoc(roomRef);

  if (!roomSnap.exists()) {
    throw new Error("Room not found");
  }

  const roomData = roomSnap.data() as Room;

  if (roomData.players.includes(userId) || roomData.spectators.includes(userId)) {
    // If they already joined, let's update their name/avatar just in case it changed
    await updateDoc(roomRef, {
      [`playerNames.${userId}`]: userName,
      ...(avatarUrl && { [`playerAvatars.${userId}`]: avatarUrl })
    });
    return true; // Already in room
  }

  if (roomData.players.length < roomData.maxPlayers && (roomData.status === "waiting" || roomData.status === "private_waiting")) {
    // Join as player
    await updateDoc(roomRef, {
      players: arrayUnion(userId),
      [`playerNames.${userId}`]: userName,
      ...(avatarUrl && { [`playerAvatars.${userId}`]: avatarUrl })
    });
  } else {
    // Join as spectator
    await updateDoc(roomRef, {
      spectators: arrayUnion(userId),
      [`playerNames.${userId}`]: userName,
      ...(avatarUrl && { [`playerAvatars.${userId}`]: avatarUrl })
    });
  }

  return true;
};

export const updateGameState = async (roomId: string, gameState: Connect4GameState | UltimateTicTacToeGameState | MancalaGameState | GuessWhoGameState | BattleshipGameState | MonopolyGameState | MafiaGameState | SequenceGameState) => {
  const roomRef = doc(db, "rooms", roomId);
  
  if (gameState.winner) {
    const roomSnap = await getDoc(roomRef);
    if (roomSnap.exists()) {
      const roomData = roomSnap.data() as Room;
      const hasBots = roomData.players.some((p) => p.startsWith("bot_"));
      if (!roomData.gameState?.winner && !hasBots && roomData.players.length >= 2) {
        if (roomData.gameType === "Sequence") {
          const seqState = gameState as SequenceGameState;
          if (roomData.players.length === 2) {
            const winnerUid =
              seqState.winner === "draw"
                ? "draw"
                : roomData.players.find((p) => seqState.playerTeams[p] === seqState.winner) || null;
            if (winnerUid) {
              await recordMatchResult(roomData.gameType, roomData.players[0], roomData.players[1], winnerUid);
            }
          }
        } else if (roomData.gameType !== "Mafia") {
          await recordMatchResult(roomData.gameType, roomData.players[0], roomData.players[1], gameState.winner);
        }
      }
    }
  }

  await updateDoc(roomRef, {
    gameState
  });
};

export const resetRoomToLobby = async (roomId: string) => {
  const roomRef = doc(db, "rooms", roomId);
  await updateDoc(roomRef, {
    status: "waiting",
    gameState: null
  });
};

export const updateRoomStatus = async (roomId: string, status: "waiting" | "in-progress" | "finished" | "private_waiting") => {
  const roomRef = doc(db, "rooms", roomId);
  await updateDoc(roomRef, { status });
};

export const updateRoomSettings = async (roomId: string, settings: RoomSettings, maxPlayers: number) => {
  const roomRef = doc(db, "rooms", roomId);
  await updateDoc(roomRef, { settings, maxPlayers });
};

export const updatePlayerAvatar = async (roomId: string, userId: string, colorHex: string) => {
  const roomRef = doc(db, "rooms", roomId);
  await updateDoc(roomRef, {
    [`playerAvatars.${userId}`]: colorHex
  });
};

export const updateSequencePlayerTeam = async (
  roomId: string,
  targetUserId: string,
  color: SequenceTeam
): Promise<void> => {
  const roomRef = doc(db, "rooms", roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) return;

  const roomData = roomSnap.data() as Room;
  const players = roomData.players || [];
  if (!players.includes(targetUserId)) return;

  const teamCount = getEffectiveTeamCount(
    players.length || roomData.maxPlayers,
    roomData.settings?.sequenceTeamCount
  );
  const { playerTeams: currentResolved, activeTeams } = resolveSequenceTeams(
    players,
    teamCount,
    roomData.settings?.sequencePlayerTeams
  );

  const nextPreferred: Record<string, SequenceTeam> = { ...currentResolved };
  const prevColor = nextPreferred[targetUserId];
  if (prevColor === color) return;

  if (players.length <= teamCount) {
    // 1v1 or 3-player FFA: swap if another player holds the chosen color
    const otherPlayer = players.find((p) => p !== targetUserId && nextPreferred[p] === color);
    if (otherPlayer && prevColor) {
      nextPreferred[otherPlayer] = prevColor;
    }
    nextPreferred[targetUserId] = color;
  } else if (activeTeams.includes(color)) {
    // Multi-player teams: swap with a player on the target team so sizes stay balanced
    const swapPartner = players.find((p) => p !== targetUserId && nextPreferred[p] === color);
    if (swapPartner && prevColor) {
      nextPreferred[swapPartner] = prevColor;
    }
    nextPreferred[targetUserId] = color;
  } else {
    // Switching one of the 2 team colors to the unused 3rd color (re-colors that whole team)
    for (const p of players) {
      if (nextPreferred[p] === prevColor) {
        nextPreferred[p] = color;
      }
    }
  }

  await updateDoc(roomRef, {
    "settings.sequencePlayerTeams": nextPreferred,
  });
};

const BOT_NAMES = [
  "Subject Alpha",
  "Subject Beta",
  "Subject Gamma",
  "Subject Delta",
  "Subject Echo",
  "Subject Foxtrot",
  "Subject Romeo",
  "Subject Sierra",
  "Subject Tango",
  "Subject Victor",
  "Subject Zulu",
];

const BOT_COLORS = [
  "#3a9b8d", "#8f2a31", "#7c423b", "#d9822b",
  "#e5c453", "#5c7b39", "#2c5d82", "#7b4b70",
  "#a34343", "#4f8a8b", "#9b786f"
];

export const addBotToRoom = async (roomId: string): Promise<string> => {
  const roomRef = doc(db, "rooms", roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) throw new Error("Room not found");
  const roomData = roomSnap.data() as Room;

  if (roomData.players.length >= roomData.maxPlayers) {
    throw new Error("Lobby is full");
  }

  const existingBots = roomData.players.filter(p => p.startsWith("bot_")).length;
  const botName = `🤖 ${BOT_NAMES[existingBots % BOT_NAMES.length] || `Subject ${existingBots + 1}`}`;
  const botColor = BOT_COLORS[existingBots % BOT_COLORS.length];
  const botId = `bot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

  await updateDoc(roomRef, {
    players: arrayUnion(botId),
    [`playerNames.${botId}`]: botName,
    [`playerAvatars.${botId}`]: botColor,
  });

  return botId;
};

export const fillRoomWithBots = async (roomId: string): Promise<void> => {
  const roomRef = doc(db, "rooms", roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) throw new Error("Room not found");
  const roomData = roomSnap.data() as Room;

  const needed = roomData.maxPlayers - roomData.players.length;
  if (needed <= 0) return;

  const newPlayers = [...roomData.players];
  const newNames = { ...roomData.playerNames };
  const newAvatars = { ...(roomData.playerAvatars || {}) };

  let botIndex = roomData.players.filter(p => p.startsWith("bot_")).length;
  for (let i = 0; i < needed; i++) {
    const botId = `bot_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 5)}`;
    const botName = `🤖 ${BOT_NAMES[botIndex % BOT_NAMES.length] || `Subject ${botIndex + 1}`}`;
    const botColor = BOT_COLORS[botIndex % BOT_COLORS.length];

    newPlayers.push(botId);
    newNames[botId] = botName;
    newAvatars[botId] = botColor;
    botIndex++;
  }

  await updateDoc(roomRef, {
    players: newPlayers,
    playerNames: newNames,
    playerAvatars: newAvatars,
  });
};

export const clearBotsFromRoom = async (roomId: string): Promise<void> => {
  const roomRef = doc(db, "rooms", roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) return;
  const roomData = roomSnap.data() as Room;

  const updatedPlayers = roomData.players.filter(p => !p.startsWith("bot_"));
  const updatedPlayerNames = { ...roomData.playerNames };
  const updatedPlayerAvatars = { ...(roomData.playerAvatars || {}) };

  roomData.players.forEach(p => {
    if (p.startsWith("bot_")) {
      delete updatedPlayerNames[p];
      delete updatedPlayerAvatars[p];
    }
  });

  await updateDoc(roomRef, {
    players: updatedPlayers,
    playerNames: updatedPlayerNames,
    playerAvatars: updatedPlayerAvatars,
  });
};

export const removeBotFromRoom = async (roomId: string, botId: string): Promise<void> => {
  const roomRef = doc(db, "rooms", roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) return;
  const roomData = roomSnap.data() as Room;

  const updatedPlayers = roomData.players.filter(p => p !== botId);
  const updatedPlayerNames = { ...roomData.playerNames };
  delete updatedPlayerNames[botId];
  const updatedPlayerAvatars = { ...(roomData.playerAvatars || {}) };
  delete updatedPlayerAvatars[botId];

  await updateDoc(roomRef, {
    players: updatedPlayers,
    playerNames: updatedPlayerNames,
    playerAvatars: updatedPlayerAvatars,
  });
};
