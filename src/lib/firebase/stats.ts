import { db } from "./config";
import {
  collection,
  doc,
  DocumentReference,
  getDoc,
  getDocs,
  increment,
  writeBatch,
} from "firebase/firestore";

export interface GlobalStats {
  totalWins: number;
  totalLosses: number;
  gamesPlayed: number;
}

export interface GameSpecificStats {
  wins: number;
  losses: number;
  gamesPlayed: number;
}

export interface HeadToHeadStats {
  winsAgainst: number;
  lossesAgainst: number;
  gamesPlayed: number;
  games?: Record<string, { wins: number; losses: number; gamesPlayed: number }>;
}

export const recordMatchResult = async (gameId: string, player1Uid: string, player2Uid: string, winnerUid: string | 'draw') => {
  const batch = writeBatch(db);

  const p1GlobalRef = doc(db, "users", player1Uid, "stats", "global");
  const p1GameRef = doc(db, "users", player1Uid, "stats", `game_${gameId}`);
  const p1H2HRef = doc(db, "users", player1Uid, "stats", `vs_${player2Uid}`);

  const p2GlobalRef = doc(db, "users", player2Uid, "stats", "global");
  const p2GameRef = doc(db, "users", player2Uid, "stats", `game_${gameId}`);
  const p2H2HRef = doc(db, "users", player2Uid, "stats", `vs_${player1Uid}`);

  if (winnerUid === 'draw') {
    // Just increment games played everywhere
    batch.set(p1GlobalRef, { gamesPlayed: increment(1) }, { merge: true });
    batch.set(p1GameRef, { gamesPlayed: increment(1) }, { merge: true });
    batch.set(p1H2HRef, { 
      gamesPlayed: increment(1),
      games: {
        [gameId]: {
          gamesPlayed: increment(1)
        }
      }
    }, { merge: true });

    batch.set(p2GlobalRef, { gamesPlayed: increment(1) }, { merge: true });
    batch.set(p2GameRef, { gamesPlayed: increment(1) }, { merge: true });
    batch.set(p2H2HRef, { 
      gamesPlayed: increment(1),
      games: {
        [gameId]: {
          gamesPlayed: increment(1)
        }
      }
    }, { merge: true });
  } else {
    const isP1Winner = winnerUid === player1Uid;
    
    // P1 Updates
    batch.set(p1GlobalRef, { 
      totalWins: increment(isP1Winner ? 1 : 0), 
      totalLosses: increment(isP1Winner ? 0 : 1),
      gamesPlayed: increment(1) 
    }, { merge: true });
    batch.set(p1GameRef, { 
      wins: increment(isP1Winner ? 1 : 0),
      losses: increment(isP1Winner ? 0 : 1),
      gamesPlayed: increment(1)
    }, { merge: true });
    batch.set(p1H2HRef, { 
      winsAgainst: increment(isP1Winner ? 1 : 0),
      lossesAgainst: increment(isP1Winner ? 0 : 1),
      gamesPlayed: increment(1),
      games: {
        [gameId]: {
          wins: increment(isP1Winner ? 1 : 0),
          losses: increment(isP1Winner ? 0 : 1),
          gamesPlayed: increment(1)
        }
      }
    }, { merge: true });

    // P2 Updates
    batch.set(p2GlobalRef, { 
      totalWins: increment(!isP1Winner ? 1 : 0), 
      totalLosses: increment(!isP1Winner ? 0 : 1),
      gamesPlayed: increment(1) 
    }, { merge: true });
    batch.set(p2GameRef, { 
      wins: increment(!isP1Winner ? 1 : 0),
      losses: increment(!isP1Winner ? 0 : 1),
      gamesPlayed: increment(1)
    }, { merge: true });
    batch.set(p2H2HRef, { 
      winsAgainst: increment(!isP1Winner ? 1 : 0),
      lossesAgainst: increment(!isP1Winner ? 0 : 1),
      gamesPlayed: increment(1),
      games: {
        [gameId]: {
          wins: increment(!isP1Winner ? 1 : 0),
          losses: increment(!isP1Winner ? 0 : 1),
          gamesPlayed: increment(1)
        }
      }
    }, { merge: true });
  }

  await batch.commit();
};

export const getUserGlobalStats = async (uid: string): Promise<GlobalStats> => {
  const snap = await getDoc(doc(db, "users", uid, "stats", "global"));
  if (!snap.exists()) return { totalWins: 0, totalLosses: 0, gamesPlayed: 0 };
  return snap.data() as GlobalStats;
};

export const getHeadToHeadStats = async (uid1: string, uid2: string): Promise<HeadToHeadStats> => {
  const snap = await getDoc(doc(db, "users", uid1, "stats", `vs_${uid2}`));
  if (!snap.exists()) return { winsAgainst: 0, lossesAgainst: 0, gamesPlayed: 0 };

  const raw = snap.data() as Record<string, unknown>;
  const mergedGames: Record<string, { wins: number; losses: number; gamesPlayed: number }> = {};

  if (raw.games && typeof raw.games === "object") {
    for (const [gameId, entry] of Object.entries(raw.games as Record<string, Record<string, unknown>>)) {
      if (entry && typeof entry === "object") {
        mergedGames[gameId] = {
          wins: Number(entry.wins || 0),
          losses: Number(entry.losses || 0),
          gamesPlayed: Number(entry.gamesPlayed || 0),
        };
      }
    }
  }

  for (const [key, value] of Object.entries(raw)) {
    const match = key.match(/^games\.([^.]+)\.(wins|losses|gamesPlayed)$/);
    if (match) {
      const [, gameId, metric] = match;
      if (!mergedGames[gameId]) {
        mergedGames[gameId] = { wins: 0, losses: 0, gamesPlayed: 0 };
      }
      mergedGames[gameId][metric as "wins" | "losses" | "gamesPlayed"] += Number(value || 0);
    }
  }

  return {
    winsAgainst: Number(raw.winsAgainst || 0),
    lossesAgainst: Number(raw.lossesAgainst || 0),
    gamesPlayed: Number(raw.gamesPlayed || 0),
    games: mergedGames,
  };
};

export const resetAllWinLossStats = async (
  currentUid: string
): Promise<{ clearedDocs: number; usersCleared: number }> => {
  const userIds = new Set<string>([currentUid]);

  try {
    const usersSnap = await getDocs(collection(db, "users"));
    usersSnap.forEach((userDoc) => {
      userIds.add(userDoc.id);
    });
  } catch (err) {
    console.warn("Could not list all users; resetting current user's stats:", err);
  }

  const statDocs: { ref: DocumentReference; id: string; uid: string }[] = [];
  for (const uid of userIds) {
    try {
      const statsSnap = await getDocs(collection(db, "users", uid, "stats"));
      statsSnap.forEach((statDoc) => {
        statDocs.push({ ref: statDoc.ref, id: statDoc.id, uid });
      });
    } catch (err) {
      console.warn(`Could not read stats for user ${uid}:`, err);
    }
  }

  if (statDocs.length === 0) {
    return { clearedDocs: 0, usersCleared: userIds.size };
  }

  let clearedDocs = 0;
  const clearedUsers = new Set<string>();

  for (let i = 0; i < statDocs.length; i += 400) {
    const chunk = statDocs.slice(i, i + 400);
    try {
      const deleteBatch = writeBatch(db);
      for (const item of chunk) {
        deleteBatch.delete(item.ref);
      }
      await deleteBatch.commit();
      clearedDocs += chunk.length;
      chunk.forEach((item) => clearedUsers.add(item.uid));
    } catch (err) {
      // Fallback: overwrite stat docs with 0s if rules forbid delete
      try {
        const zeroBatch = writeBatch(db);
        for (const item of chunk) {
          if (item.id === "global") {
            zeroBatch.set(item.ref, { totalWins: 0, totalLosses: 0, gamesPlayed: 0 });
          } else if (item.id.startsWith("vs_")) {
            zeroBatch.set(item.ref, { winsAgainst: 0, lossesAgainst: 0, gamesPlayed: 0, games: {} });
          } else {
            zeroBatch.set(item.ref, { wins: 0, losses: 0, gamesPlayed: 0 });
          }
        }
        await zeroBatch.commit();
        clearedDocs += chunk.length;
        chunk.forEach((item) => clearedUsers.add(item.uid));
      } catch (innerErr) {
        console.warn("Batch reset fallback failed:", innerErr);
        throw err;
      }
    }
  }

  return {
    clearedDocs,
    usersCleared: clearedUsers.size || userIds.size,
  };
};
