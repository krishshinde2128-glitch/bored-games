export type Suit = "S" | "H" | "D" | "C";
export type Rank =
  | "A"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "10"
  | "J"
  | "Q"
  | "K";

export type CardCode = `${Rank}${Suit}`;
export type BoardCellCard = CardCode | "FREE";
export type SequenceTeam = "blue" | "green" | "red";
export type SequenceDifficulty = "easy" | "medium" | "hard";
export type SequenceDrawMode = "auto" | "classic";
export type SequenceCallMode = "auto" | "manual";
export type SequenceDirection = "H" | "V" | "D1" | "D2";

export interface SequenceCompletedLine {
  id: string;
  team: SequenceTeam;
  cells: number[];
  direction: SequenceDirection;
}

export interface SequenceLastAction {
  id: string;
  playerId: string;
  team: SequenceTeam;
  type:
    | "place"
    | "wild"
    | "remove"
    | "dead_card"
    | "forgot_draw"
    | "call_sequence"
    | "reshuffle"
    | "pass";
  card: CardCode | null;
  cellIndex: number | null;
  removedTeam: SequenceTeam | null;
  timestamp: number;
}

export const SEQUENCE_BOARD: BoardCellCard[] = [
  // Row 0
  "FREE", "2S", "3S", "4S", "5S", "10D", "QD", "KD", "AD", "FREE",
  // Row 1
  "6C", "5C", "4C", "3C", "2C", "4S", "5S", "6S", "7S", "AC",
  // Row 2
  "7C", "AS", "2D", "3D", "4D", "KC", "QC", "10C", "8S", "KC",
  // Row 3
  "8C", "KS", "6C", "5C", "4C", "9H", "8H", "9C", "9S", "QC",
  // Row 4
  "9C", "QS", "7C", "6H", "5H", "2H", "7H", "8C", "10S", "10C",
  // Row 5
  "AS", "7H", "9D", "AH", "4H", "3H", "KH", "10D", "6H", "2D",
  // Row 6
  "KS", "8H", "8D", "2C", "3C", "10H", "QH", "QD", "5H", "3D",
  // Row 7
  "QS", "9H", "7D", "6D", "5D", "AC", "AD", "KD", "4H", "4D",
  // Row 8
  "10S", "10H", "QH", "KH", "AH", "3S", "2S", "2H", "3H", "5D",
  // Row 9
  "FREE", "9S", "8S", "7S", "6S", "9D", "8D", "7D", "6D", "FREE",
];

export const CORNER_INDICES = [0, 9, 90, 99] as const;
const CORNER_SET = new Set<number>(CORNER_INDICES);

export function isCorner(idx: number): boolean {
  return CORNER_SET.has(idx);
}

export const VALID_SEQUENCE_PLAYER_COUNTS = [2, 3, 4, 6, 8, 9, 10, 12] as const;

export function getCardsPerPlayer(numPlayers: number): number {
  if (numPlayers <= 2) return 7;
  if (numPlayers <= 4) return 6;
  if (numPlayers <= 6) return 5;
  if (numPlayers <= 9) return 4;
  return 3;
}

export function getEffectiveTeamCount(
  numPlayers: number,
  preferred?: 2 | 3
): 2 | 3 {
  if (numPlayers === 3 || numPlayers === 9) return 3;
  if (numPlayers === 6 || numPlayers === 12) return preferred === 3 ? 3 : 2;
  return 2;
}

export function getSequencesToWin(teamCount: 2 | 3): number {
  return teamCount === 2 ? 2 : 1;
}

export const ALL_SEQUENCE_TEAMS: SequenceTeam[] = ["blue", "green", "red"];

export function assignTeamsAlternating(
  players: string[],
  teamCount: 2 | 3
): Record<string, SequenceTeam> {
  const teamOrder: SequenceTeam[] =
    teamCount === 3 ? ["blue", "green", "red"] : ["blue", "green"];
  const assigned: Record<string, SequenceTeam> = {};
  players.forEach((pId, idx) => {
    assigned[pId] = teamOrder[idx % teamCount];
  });
  return assigned;
}

export function resolveSequenceTeams(
  players: string[],
  teamCount: 2 | 3,
  preferredTeams?: Record<string, SequenceTeam>
): {
  playerTeams: Record<string, SequenceTeam>;
  playerOrder: string[];
  activeTeams: SequenceTeam[];
} {
  if (players.length === 0) {
    return {
      playerTeams: {},
      playerOrder: [],
      activeTeams: teamCount === 3 ? ["blue", "green", "red"] : ["blue", "green"],
    };
  }

  if (players.length === 1) {
    const p0 = players[0];
    const p0Team =
      preferredTeams?.[p0] && ALL_SEQUENCE_TEAMS.includes(preferredTeams[p0])
        ? preferredTeams[p0]
        : "blue";
    const otherColors = ALL_SEQUENCE_TEAMS.filter((c) => c !== p0Team);
    return {
      playerTeams: { [p0]: p0Team },
      playerOrder: [p0],
      activeTeams:
        teamCount === 3 ? [p0Team, otherColors[0], otherColors[1]] : [p0Team, otherColors[0]],
    };
  }

  // 1v1 (2 players) or 3-player FFA (3 players): each player gets a distinct color from Blue/Green/Red
  if (players.length <= teamCount) {
    const playerTeams: Record<string, SequenceTeam> = {};
    const used = new Set<SequenceTeam>();

    for (const pId of players) {
      const pref = preferredTeams?.[pId];
      if (pref && ALL_SEQUENCE_TEAMS.includes(pref) && !used.has(pref)) {
        playerTeams[pId] = pref;
        used.add(pref);
      }
    }

    for (const pId of players) {
      if (!playerTeams[pId]) {
        const nextFree = ALL_SEQUENCE_TEAMS.find((c) => !used.has(c)) || "blue";
        playerTeams[pId] = nextFree;
        used.add(nextFree);
      }
    }

    const activeTeams = players.map((pId) => playerTeams[pId]);
    return {
      playerTeams,
      playerOrder: [...players],
      activeTeams,
    };
  }

  // Multi-player teams (4, 6, 8, 9, 10, 12): determine activeTeams (2 or 3 distinct colors)
  let activeTeams: SequenceTeam[];
  if (teamCount === 3) {
    activeTeams = ["blue", "green", "red"];
  } else {
    const picked: SequenceTeam[] = [];
    for (const pId of players) {
      const pref = preferredTeams?.[pId];
      if (pref && ALL_SEQUENCE_TEAMS.includes(pref) && !picked.includes(pref)) {
        picked.push(pref);
        if (picked.length === 2) break;
      }
    }
    for (const fallback of ALL_SEQUENCE_TEAMS) {
      if (picked.length >= 2) break;
      if (!picked.includes(fallback)) picked.push(fallback);
    }
    activeTeams = picked;
  }

  const perTeamCap = Math.ceil(players.length / teamCount);
  const counts: Record<SequenceTeam, number> = { blue: 0, green: 0, red: 0 };
  const playerTeams: Record<string, SequenceTeam> = {};

  for (const pId of players) {
    const pref = preferredTeams?.[pId];
    if (pref && activeTeams.includes(pref) && counts[pref] < perTeamCap) {
      playerTeams[pId] = pref;
      counts[pref]++;
    }
  }

  for (const pId of players) {
    if (!playerTeams[pId]) {
      const target = [...activeTeams].sort((a, b) => counts[a] - counts[b])[0];
      playerTeams[pId] = target;
      counts[target]++;
    }
  }

  // Interleave playerOrder alternately by team
  const buckets: Record<SequenceTeam, string[]> = { blue: [], green: [], red: [] };
  for (const pId of players) {
    buckets[playerTeams[pId]].push(pId);
  }
  const playerOrder: string[] = [];
  for (let i = 0; i < perTeamCap; i++) {
    for (const t of activeTeams) {
      if (buckets[t][i]) {
        playerOrder.push(buckets[t][i]);
      }
    }
  }

  return { playerTeams, playerOrder, activeTeams };
}

export function isTwoEyedJack(card: CardCode): boolean {
  return card === "JC" || card === "JD";
}

export function isOneEyedJack(card: CardCode): boolean {
  return card === "JS" || card === "JH";
}

export function isJack(card: CardCode): boolean {
  return card.startsWith("J");
}

const SUIT_SYMBOLS: Record<Suit, string> = {
  S: "♠",
  H: "♥",
  D: "♦",
  C: "♣",
};

export function parseCard(card: CardCode): {
  rank: Rank;
  suit: Suit;
  isRed: boolean;
  symbol: string;
} {
  const suit = card.slice(-1) as Suit;
  const rank = card.slice(0, -1) as Rank;
  return {
    rank,
    suit,
    isRed: suit === "H" || suit === "D",
    symbol: SUIT_SYMBOLS[suit],
  };
}

export function shuffleCards<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createDoubleDeck(): CardCode[] {
  const suits: Suit[] = ["S", "H", "D", "C"];
  const ranks: Rank[] = [
    "A",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "10",
    "J",
    "Q",
    "K",
  ];
  const deck: CardCode[] = [];
  for (let d = 0; d < 2; d++) {
    for (const suit of suits) {
      for (const rank of ranks) {
        deck.push(`${rank}${suit}` as CardCode);
      }
    }
  }
  return shuffleCards(deck);
}

export function getMatchingBoardIndices(card: CardCode): number[] {
  if (isJack(card)) return [];
  const indices: number[] = [];
  for (let i = 0; i < SEQUENCE_BOARD.length; i++) {
    if (SEQUENCE_BOARD[i] === card) {
      indices.push(i);
    }
  }
  return indices;
}

export function isCardDead(
  card: CardCode,
  chips: Record<number, SequenceTeam>
): boolean {
  if (isJack(card)) return false;
  const matches = getMatchingBoardIndices(card);
  return matches.length > 0 && matches.every((idx) => Boolean(chips[idx]));
}

export function getLockedCells(
  completedSequences: SequenceCompletedLine[]
): Set<number> {
  const locked = new Set<number>();
  for (const seq of completedSequences) {
    for (const cell of seq.cells) {
      if (!isCorner(cell)) {
        locked.add(cell);
      }
    }
  }
  return locked;
}

export function getValidTargetsForCard(
  card: CardCode,
  team: SequenceTeam,
  chips: Record<number, SequenceTeam>,
  completedSequences: SequenceCompletedLine[]
): number[] {
  if (isTwoEyedJack(card)) {
    const open: number[] = [];
    for (let i = 0; i < 100; i++) {
      if (!isCorner(i) && !chips[i]) {
        open.push(i);
      }
    }
    return open;
  }

  if (isOneEyedJack(card)) {
    const locked = getLockedCells(completedSequences);
    const targets: number[] = [];
    for (let i = 0; i < 100; i++) {
      const owner = chips[i];
      if (owner && owner !== team && !locked.has(i)) {
        targets.push(i);
      }
    }
    return targets;
  }

  return getMatchingBoardIndices(card).filter((idx) => !chips[idx]);
}

export function hasAnyLegalMove(
  hand: CardCode[],
  team: SequenceTeam,
  chips: Record<number, SequenceTeam>,
  completedSequences: SequenceCompletedLine[],
  usedDeadCardThisTurn: boolean
): boolean {
  for (const card of hand) {
    if (!usedDeadCardThisTurn && isCardDead(card, chips)) {
      return true;
    }
    if (getValidTargetsForCard(card, team, chips, completedSequences).length > 0) {
      return true;
    }
  }
  return false;
}

export function drawCardWithReshuffle(
  drawPile: CardCode[],
  discardPiles: Record<string, CardCode[]>
): {
  card: CardCode | null;
  drawPile: CardCode[];
  discardPiles: Record<string, CardCode[]>;
  reshuffled: boolean;
} {
  let nextDraw = [...drawPile];
  const nextDiscards: Record<string, CardCode[]> = {};
  for (const key of Object.keys(discardPiles)) {
    nextDiscards[key] = [...(discardPiles[key] || [])];
  }

  let reshuffled = false;

  if (nextDraw.length === 0) {
    const collected: CardCode[] = [];
    for (const key of Object.keys(nextDiscards)) {
      collected.push(...nextDiscards[key]);
      nextDiscards[key] = [];
    }
    if (collected.length > 0) {
      nextDraw = shuffleCards(collected);
      reshuffled = true;
    }
  }

  if (nextDraw.length === 0) {
    return {
      card: null,
      drawPile: nextDraw,
      discardPiles: nextDiscards,
      reshuffled,
    };
  }

  const card = nextDraw.pop() as CardCode;
  return {
    card,
    drawPile: nextDraw,
    discardPiles: nextDiscards,
    reshuffled,
  };
}

export interface FiveWindow {
  cells: number[];
  direction: SequenceDirection;
}

function buildAllFiveWindows(): FiveWindow[] {
  const windows: FiveWindow[] = [];

  // Horizontal (10 * 6 = 60)
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c <= 5; c++) {
      windows.push({
        cells: [0, 1, 2, 3, 4].map((k) => r * 10 + c + k),
        direction: "H",
      });
    }
  }

  // Vertical (6 * 10 = 60)
  for (let r = 0; r <= 5; r++) {
    for (let c = 0; c < 10; c++) {
      windows.push({
        cells: [0, 1, 2, 3, 4].map((k) => (r + k) * 10 + c),
        direction: "V",
      });
    }
  }

  // Diagonal down-right (6 * 6 = 36)
  for (let r = 0; r <= 5; r++) {
    for (let c = 0; c <= 5; c++) {
      windows.push({
        cells: [0, 1, 2, 3, 4].map((k) => (r + k) * 10 + (c + k)),
        direction: "D1",
      });
    }
  }

  // Diagonal down-left (6 * 6 = 36)
  for (let r = 0; r <= 5; r++) {
    for (let c = 4; c < 10; c++) {
      windows.push({
        cells: [0, 1, 2, 3, 4].map((k) => (r + k) * 10 + (c - k)),
        direction: "D2",
      });
    }
  }

  return windows;
}

export const ALL_FIVE_WINDOWS: FiveWindow[] = buildAllFiveWindows();

function isWindowValidNewSequence(
  win: FiveWindow,
  team: SequenceTeam,
  chips: Record<number, SequenceTeam>,
  teamSequences: SequenceCompletedLine[]
): boolean {
  for (const cell of win.cells) {
    if (!isCorner(cell) && chips[cell] !== team) {
      return false;
    }
  }

  for (const ex of teamSequences) {
    let overlapCount = 0;
    for (const c of win.cells) {
      if (ex.cells.includes(c)) {
        overlapCount++;
      }
    }
    if (overlapCount > 1) {
      return false;
    }
    // Disallow extending a 5-in-a-row into 6, 7, 8, or 9 in the same direction
    if (overlapCount === 1 && win.direction === ex.direction) {
      return false;
    }
  }

  return true;
}

export function findNewValidSequences(
  team: SequenceTeam,
  chips: Record<number, SequenceTeam>,
  existingSequences: SequenceCompletedLine[],
  preferredCellIndex?: number
): SequenceCompletedLine[] {
  const workingTeamSeqs = existingSequences.filter((s) => s.team === team);
  const discovered: SequenceCompletedLine[] = [];

  while (true) {
    const candidates = ALL_FIVE_WINDOWS.filter((win) =>
      isWindowValidNewSequence(win, team, chips, workingTeamSeqs)
    );

    if (candidates.length === 0) break;

    candidates.sort((a, b) => {
      const aHasPref =
        preferredCellIndex !== undefined && a.cells.includes(preferredCellIndex)
          ? 1
          : 0;
      const bHasPref =
        preferredCellIndex !== undefined && b.cells.includes(preferredCellIndex)
          ? 1
          : 0;
      if (aHasPref !== bHasPref) return bHasPref - aHasPref;

      const aCorner = a.cells.some((c) => isCorner(c)) ? 1 : 0;
      const bCorner = b.cells.some((c) => isCorner(c)) ? 1 : 0;
      return bCorner - aCorner;
    });

    const chosen = candidates[0];
    const newLine: SequenceCompletedLine = {
      id: `${team}_${chosen.direction}_${chosen.cells[0]}_${chosen.cells[4]}_${workingTeamSeqs.length}`,
      team,
      cells: [...chosen.cells],
      direction: chosen.direction,
    };
    workingTeamSeqs.push(newLine);
    discovered.push(newLine);
  }

  return discovered;
}

export type BotDecision =
  | { action: "dead_card"; handIndex: number }
  | { action: "play"; handIndex: number; card: CardCode; cellIndex: number }
  | { action: "pass" };

function getOpponentTeams(
  team: SequenceTeam,
  teamCount: 2 | 3,
  activeTeams?: SequenceTeam[]
): SequenceTeam[] {
  const all: SequenceTeam[] =
    activeTeams && activeTeams.length > 0
      ? activeTeams
      : teamCount === 3
      ? ["blue", "green", "red"]
      : ["blue", "green"];
  return all.filter((t) => t !== team);
}

function getWindowOwnership(
  win: FiveWindow,
  team: SequenceTeam,
  chips: Record<number, SequenceTeam>,
  completedSequences: SequenceCompletedLine[]
): { ownCount: number; blocked: boolean; overlapInvalid: boolean } {
  let ownCount = 0;
  let blocked = false;
  for (const c of win.cells) {
    if (isCorner(c)) {
      ownCount++;
    } else if (chips[c] === team) {
      ownCount++;
    } else if (chips[c]) {
      blocked = true;
    }
  }

  let overlapInvalid = false;
  const teamSeqs = completedSequences.filter((s) => s.team === team);
  for (const ex of teamSeqs) {
    let overlap = 0;
    for (const c of win.cells) {
      if (ex.cells.includes(c)) overlap++;
    }
    if (overlap > 1 || (overlap === 1 && win.direction === ex.direction)) {
      overlapInvalid = true;
      break;
    }
  }

  return { ownCount, blocked, overlapInvalid };
}

function getMaxOpponentThreatOnCell(
  cellIndex: number,
  opponents: SequenceTeam[],
  chips: Record<number, SequenceTeam>,
  completedSequences: SequenceCompletedLine[]
): { maxCount: number; threat3Count: number; threat4Count: number } {
  let maxCount = 0;
  let threat3Count = 0;
  let threat4Count = 0;

  for (const win of ALL_FIVE_WINDOWS) {
    if (!win.cells.includes(cellIndex)) continue;
    for (const opp of opponents) {
      const info = getWindowOwnership(win, opp, chips, completedSequences);
      if (!info.blocked && !info.overlapInvalid) {
        if (info.ownCount > maxCount) maxCount = info.ownCount;
        if (info.ownCount === 3) threat3Count++;
        if (info.ownCount === 4) threat4Count++;
      }
    }
  }

  return { maxCount, threat3Count, threat4Count };
}

export function chooseBestBotMove({
  hand,
  team,
  teamCount,
  activeTeams,
  chips,
  completedSequences,
  usedDeadCardThisTurn,
  difficulty,
}: {
  hand: CardCode[];
  team: SequenceTeam;
  teamCount: 2 | 3;
  activeTeams?: SequenceTeam[];
  chips: Record<number, SequenceTeam>;
  completedSequences: SequenceCompletedLine[];
  usedDeadCardThisTurn: boolean;
  difficulty: SequenceDifficulty;
}): BotDecision {
  // 1. Check dead card swap first
  if (!usedDeadCardThisTurn) {
    const deadIdx = hand.findIndex((card) => isCardDead(card, chips));
    if (deadIdx !== -1) {
      if (difficulty !== "easy" || Math.random() < 0.75) {
        return { action: "dead_card", handIndex: deadIdx };
      }
    }
  }

  // 2. Enumerate all legal plays
  const legalPlays: {
    handIndex: number;
    card: CardCode;
    cellIndex: number;
  }[] = [];

  hand.forEach((card, handIndex) => {
    const targets = getValidTargetsForCard(
      card,
      team,
      chips,
      completedSequences
    );
    for (const cellIndex of targets) {
      legalPlays.push({ handIndex, card, cellIndex });
    }
  });

  if (legalPlays.length === 0) {
    return { action: "pass" };
  }

  const opponents = getOpponentTeams(team, teamCount, activeTeams);
  const sequencesToWin = getSequencesToWin(teamCount);
  const currentTeamSeqCount = completedSequences.filter(
    (s) => s.team === team
  ).length;

  // Easy Difficulty
  if (difficulty === "easy") {
    if (Math.random() < 0.7) {
      for (const play of legalPlays) {
        if (!isOneEyedJack(play.card)) {
          const nextChips = { ...chips, [play.cellIndex]: team };
          if (
            findNewValidSequences(
              team,
              nextChips,
              completedSequences,
              play.cellIndex
            ).length > 0
          ) {
            return { action: "play", ...play };
          }
        }
      }
    }

    const normalPlays = legalPlays.filter((p) => !isJack(p.card));
    const pool = normalPlays.length > 0 ? normalPlays : legalPlays;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return { action: "play", ...picked };
  }

  // Medium & Hard Heuristic Scoring
  let bestScore = -Infinity;
  let bestPlay = legalPlays[0];

  for (const play of legalPlays) {
    let score = 0;
    const isOneEyed = isOneEyedJack(play.card);
    const isTwoEyed = isTwoEyedJack(play.card);

    if (isOneEyed) {
      const targetTeam = chips[play.cellIndex];
      const nextChips = { ...chips };
      delete nextChips[play.cellIndex];

      // Measure opponent threat BEFORE removal on this cell
      let opp4 = 0;
      let opp3 = 0;
      let opp2 = 0;
      if (targetTeam) {
        for (const win of ALL_FIVE_WINDOWS) {
          if (!win.cells.includes(play.cellIndex)) continue;
          const info = getWindowOwnership(
            win,
            targetTeam,
            chips,
            completedSequences
          );
          if (!info.blocked && !info.overlapInvalid) {
            if (info.ownCount === 4) opp4++;
            else if (info.ownCount === 3) opp3++;
            else if (info.ownCount === 2) opp2++;
          }
        }
      }

      // Check if removing opens up our own 4-in-a-row
      let unblockedOwn4 = 0;
      let unblockedOwn3 = 0;
      for (const win of ALL_FIVE_WINDOWS) {
        if (!win.cells.includes(play.cellIndex)) continue;
        const before = getWindowOwnership(win, team, chips, completedSequences);
        const after = getWindowOwnership(
          win,
          team,
          nextChips,
          completedSequences
        );
        if (before.blocked && !after.blocked && !after.overlapInvalid) {
          if (after.ownCount === 4) unblockedOwn4++;
          else if (after.ownCount === 3) unblockedOwn3++;
        }
      }

      if (difficulty === "medium") {
        score += opp4 * 2500 + opp3 * 350 + opp2 * 50;
        score += unblockedOwn4 * 450 + unblockedOwn3 * 110;
        score -= 260;
      } else {
        // Hard
        score += opp4 * 12000 + opp3 * 700 + opp2 * 90;
        score += unblockedOwn4 * 1600 + unblockedOwn3 * 240;
        if (opp4 === 0 && opp3 === 0 && unblockedOwn4 === 0) {
          score -= 550; // Save 1-eyed Jack for real threats
        } else {
          score -= 120;
        }
      }
    } else {
      const nextChips = { ...chips, [play.cellIndex]: team };
      const newSeqs = findNewValidSequences(
        team,
        nextChips,
        completedSequences,
        play.cellIndex
      );

      const completesSequence = newSeqs.length > 0;
      const winsGame =
        currentTeamSeqCount + newSeqs.length >= sequencesToWin;

      // Evaluate own lines containing this cell
      let own4 = 0;
      let own3 = 0;
      let own2 = 0;
      let cornerBonus = 0;

      for (const win of ALL_FIVE_WINDOWS) {
        if (!win.cells.includes(play.cellIndex)) continue;
        const info = getWindowOwnership(
          win,
          team,
          nextChips,
          completedSequences
        );
        if (!info.blocked && !info.overlapInvalid) {
          if (info.ownCount === 4) own4++;
          else if (info.ownCount === 3) own3++;
          else if (info.ownCount === 2) own2++;
          if (win.cells.some((c) => isCorner(c))) {
            cornerBonus += 1;
          }
        }
      }

      const oppThreat = getMaxOpponentThreatOnCell(
        play.cellIndex,
        opponents,
        chips,
        completedSequences
      );

      if (difficulty === "medium") {
        if (completesSequence) score += 10000;
        score += oppThreat.threat4Count * 2500 + oppThreat.threat3Count * 250;
        score += own4 * 500 + own3 * 130 + own2 * 30;
        score += cornerBonus * 25;
        if (isTwoEyed) score -= 220;
      } else {
        // Hard
        if (winsGame) score += 100000;
        else if (completesSequence) score += 16000;

        score += oppThreat.threat4Count * 12000 + oppThreat.threat3Count * 700;
        score += own4 * 900 + own3 * 220 + own2 * 45;

        // Fork bonus: creating 2+ unblocked 3+ or 4-in-a-row threats simultaneously
        if (own4 + own3 >= 2) {
          score += own4 >= 2 ? 4000 : 2000;
        }

        // Corner adjacency bonus
        const row = Math.floor(play.cellIndex / 10);
        const col = play.cellIndex % 10;
        const adjacentToCorner =
          (row <= 1 || row >= 8) && (col <= 1 || col >= 8);
        if (adjacentToCorner) score += 120;
        score += cornerBonus * 35;

        // Subtle center control bonus
        const distCenter = Math.abs(row - 4.5) + Math.abs(col - 4.5);
        score += Math.max(0, Math.round((9 - distCenter) * 3));

        if (isTwoEyed) {
          if (winsGame || completesSequence || oppThreat.threat4Count > 0) {
            score -= 60;
          } else {
            score -= 480;
          }
        }
      }
    }

    if (difficulty === "medium") {
      score += (Math.random() - 0.5) * 70;
    } else {
      // Tiny tie-breaker jitter for hard mode only among equivalent moves
      score += Math.random() * 0.5;
    }

    if (score > bestScore) {
      bestScore = score;
      bestPlay = play;
    }
  }

  return { action: "play", ...bestPlay };
}
