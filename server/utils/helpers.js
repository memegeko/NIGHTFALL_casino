const crypto = require("crypto");
const { ROOM_CONFIG } = require("./constants");

function generateRoomCode(length = 6) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length }, () => alphabet[crypto.randomInt(0, alphabet.length)]).join("");
}

function toIsoDate(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function safeJsonParse(value, fallback) {
  if (!value) {
    return fallback;
  }

  try {
    return JSON.parse(value);
  } catch (error) {
    return fallback;
  }
}

function createDefaultRoomState(gameType) {
  if (gameType === "blackjack") {
    return {
      game: "blackjack",
      phase: "waiting",
      dealer: [],
      hands: {},
      turnOrder: [],
      currentTurn: null,
      deck: [],
      roundId: null,
      lastResult: null
    };
  }

  if (gameType === "roulette") {
    return {
      game: "roulette",
      phase: "openBetting",
      phaseEndsAt: null,
      placements: [],
      readyPlayers: [],
      lockedPlayers: [],
      lockedBets: [],
      roundId: null,
      recentResults: [],
      lastResult: null,
      resultSummary: [],
      cycleNumber: 0
    };
  }

  if (gameType === "craps") {
    return {
      game: "craps",
      phase: "comeOut",
      point: null,
      dice: [1, 1],
      lastRoll: null,
      recentRolls: [],
      shooterUserId: null,
      isRolling: false,
      rollEndsAt: null,
      pendingPlacements: [],
      activeBets: [],
      resultSummary: [],
      rollNumber: 0
    };
  }

  if (gameType === "baccarat") {
    return {
      game: "baccarat",
      phase: "betting",
      phaseEndsAt: null,
      pendingBets: [],
      confirmedBets: [],
      playerHand: [],
      bankerHand: [],
      playerTotal: null,
      bankerTotal: null,
      outcome: null,
      natural: false,
      resultSummary: [],
      roundId: null,
      cycleNumber: 0,
      lastResult: null
    };
  }

  if (gameType === "plinko") {
    return {
      game: "plinko",
      roundId: null
    };
  }

  return { game: gameType };
}

function roomLabel(gameType) {
  return ROOM_CONFIG[gameType]?.label || "Table";
}

module.exports = {
  createDefaultRoomState,
  generateRoomCode,
  roomLabel,
  safeJsonParse,
  toIsoDate
};
