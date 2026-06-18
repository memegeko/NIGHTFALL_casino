const { randomInt } = require("crypto");

const LANE_COUNT = 8;
const MIN_BET = 25;
const MAX_BET = 500;

const DIFFICULTY_CONFIG = {
  easy: {
    id: "easy",
    label: "Easy",
    volatility: "Safer climb, slower multiplier growth.",
    baseSurvival: 0.86,
    survivalDecay: 0.03,
    minSurvival: 0.58,
    growth: 1.22,
    hazards: 2
  },
  medium: {
    id: "medium",
    label: "Medium",
    volatility: "Balanced pace with a sharper mid-road turn.",
    baseSurvival: 0.78,
    survivalDecay: 0.045,
    minSurvival: 0.42,
    growth: 1.3,
    hazards: 3
  },
  hard: {
    id: "hard",
    label: "Hard",
    volatility: "Riskier lanes with faster upside and thinner margins.",
    baseSurvival: 0.69,
    survivalDecay: 0.055,
    minSurvival: 0.28,
    growth: 1.42,
    hazards: 4
  },
  expert: {
    id: "expert",
    label: "Expert",
    volatility: "Highest volatility, strongest jumps, and brutal late-road pressure.",
    baseSurvival: 0.61,
    survivalDecay: 0.065,
    minSurvival: 0.14,
    growth: 1.56,
    hazards: 5
  }
};

function roundTo(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function difficultyConfig(difficulty = "medium") {
  return DIFFICULTY_CONFIG[difficulty] || DIFFICULTY_CONFIG.medium;
}

function validateChickenDifficulty(value) {
  return Boolean(DIFFICULTY_CONFIG[String(value || "").toLowerCase()]);
}

function laneMultiplier(config, laneIndex) {
  return roundTo(config.growth ** laneIndex, 2);
}

function laneSurvival(config, laneIndex) {
  return roundTo(
    Math.max(config.minSurvival, config.baseSurvival - (config.survivalDecay * (laneIndex - 1))),
    2
  );
}

function buildChickenLanes(difficulty = "medium") {
  const config = difficultyConfig(difficulty);

  return Array.from({ length: LANE_COUNT }, (_, offset) => {
    const laneIndex = offset + 1;
    return {
      index: laneIndex,
      multiplier: laneMultiplier(config, laneIndex),
      survivalChance: laneSurvival(config, laneIndex),
      hazardCount: Math.min(5, config.hazards + Math.floor((laneIndex - 1) / 2)),
      hazardSeed: randomInt(10, 99999),
      pace: roundTo(2.8 + (laneIndex * 0.18) + (config.hazards * 0.12), 2)
    };
  });
}

function getChickenConfig() {
  return {
    minBet: MIN_BET,
    maxBet: MAX_BET,
    defaultBet: 100,
    laneCount: LANE_COUNT,
    difficulties: Object.values(DIFFICULTY_CONFIG).map((entry) => ({
      id: entry.id,
      label: entry.label,
      volatility: entry.volatility
    })),
    autoDefaults: {
      rounds: 10,
      jumps: 3
    }
  };
}

function activeRoundPayload(round) {
  if (!round) {
    return null;
  }

  const currentLane = Number(round.currentLane || 0);
  const currentMultiplier = currentLane > 0 ? round.lanes[currentLane - 1].multiplier : 1;
  const nextLane = round.lanes[currentLane] || null;
  const payout = currentLane > 0 ? Math.floor(round.amount * currentMultiplier) : 0;

  return {
    id: round.id,
    amount: round.amount,
    difficulty: round.difficulty,
    difficultyLabel: difficultyConfig(round.difficulty).label,
    difficultyCopy: difficultyConfig(round.difficulty).volatility,
    lanes: round.lanes,
    laneCount: round.lanes.length,
    currentLane,
    currentMultiplier,
    currentPayout: payout,
    nextMultiplier: nextLane ? nextLane.multiplier : currentMultiplier,
    nextSurvivalChance: nextLane ? nextLane.survivalChance : null,
    canCashout: currentLane > 0,
    startedAt: round.startedAt
  };
}

function createChickenRound({ amount, difficulty, betId }) {
  return {
    id: `${Date.now()}-${randomInt(1000, 9999)}`,
    amount,
    difficulty,
    lanes: buildChickenLanes(difficulty),
    currentLane: 0,
    betId,
    startedAt: new Date().toISOString()
  };
}

function stepChickenRound(round) {
  if (!round) {
    throw new Error("Start a Chicken run before taking a step.");
  }

  const nextLane = round.currentLane + 1;
  const lane = round.lanes[nextLane - 1];

  if (!lane) {
    throw new Error("This run is already at the end of the road.");
  }

  const survived = (randomInt(0, 1000000) / 1000000) < lane.survivalChance;

  if (!survived) {
    return {
      survived: false,
      hitLane: nextLane,
      multiplier: round.currentLane > 0 ? round.lanes[round.currentLane - 1].multiplier : 1,
      payout: 0
    };
  }

  round.currentLane = nextLane;
  const cleared = round.currentLane >= round.lanes.length;
  const multiplier = round.lanes[round.currentLane - 1].multiplier;
  const payout = Math.floor(round.amount * multiplier);

  return {
    survived: true,
    cleared,
    lane: nextLane,
    multiplier,
    payout,
    nextMultiplier: round.lanes[round.currentLane]?.multiplier || multiplier
  };
}

function cashoutChickenRound(round) {
  if (!round) {
    throw new Error("No active Chicken run is available for collect.");
  }

  if (round.currentLane < 1) {
    throw new Error("Clear at least one lane before collecting the run.");
  }

  const multiplier = round.lanes[round.currentLane - 1].multiplier;
  const payout = Math.floor(round.amount * multiplier);

  return {
    currentLane: round.currentLane,
    multiplier,
    payout,
    net: payout - round.amount
  };
}

function settledRoundPayload(round, outcome, payout, extra = {}) {
  const currentLane = Number(extra.currentLane ?? round?.currentLane ?? 0);
  const multiplier = Number(extra.multiplier ?? (currentLane > 0 ? round.lanes[currentLane - 1]?.multiplier : 1) ?? 1);

  return {
    id: round.id,
    state: outcome,
    amount: round.amount,
    difficulty: round.difficulty,
    difficultyLabel: difficultyConfig(round.difficulty).label,
    difficultyCopy: difficultyConfig(round.difficulty).volatility,
    lanes: round.lanes,
    currentLane,
    currentMultiplier: multiplier,
    payout,
    net: payout - round.amount,
    hitLane: extra.hitLane || null,
    cashout: Boolean(extra.cashout),
    clearedRoad: Boolean(extra.clearedRoad),
    createdAt: new Date().toISOString()
  };
}

module.exports = {
  activeRoundPayload,
  cashoutChickenRound,
  createChickenRound,
  getChickenConfig,
  settledRoundPayload,
  stepChickenRound,
  validateChickenDifficulty
};
