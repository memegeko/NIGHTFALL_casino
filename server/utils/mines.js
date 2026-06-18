const { randomInt } = require("crypto");
const { ROOM_CONFIG } = require("./constants");

const BOARD_SIDE = 5;
const TOTAL_TILES = BOARD_SIDE * BOARD_SIDE;
const MIN_MINES = 1;
const MAX_MINES = TOTAL_TILES - 1;
const HOUSE_EDGE = 0.97;

function getMinesConfig() {
  const config = ROOM_CONFIG.mines || {};

  return {
    boardSide: BOARD_SIDE,
    totalTiles: TOTAL_TILES,
    minMines: MIN_MINES,
    maxMines: MAX_MINES,
    minBet: config.minBet || 25,
    maxBet: config.maxBet || 500,
    houseEdge: HOUSE_EDGE
  };
}

function validateMineCount(value) {
  return Number.isInteger(value) && value >= MIN_MINES && value <= MAX_MINES;
}

function validateTileIndex(value) {
  return Number.isInteger(value) && value >= 0 && value < TOTAL_TILES;
}

function shuffledIndexes(total = TOTAL_TILES) {
  const values = Array.from({ length: total }, (_, index) => index);

  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    const current = values[index];
    values[index] = values[swapIndex];
    values[swapIndex] = current;
  }

  return values;
}

function roundMultiplier(value) {
  return Math.round(value * 10000) / 10000;
}

function multiplierForReveals(mineCount, safeRevealCount) {
  if (!validateMineCount(mineCount)) {
    return 1;
  }

  if (!Number.isInteger(safeRevealCount) || safeRevealCount <= 0) {
    return 1;
  }

  const safeTiles = TOTAL_TILES - mineCount;

  if (safeRevealCount > safeTiles) {
    return 1;
  }

  let multiplier = HOUSE_EDGE;

  for (let step = 0; step < safeRevealCount; step += 1) {
    multiplier *= (TOTAL_TILES - step) / (safeTiles - step);
  }

  return roundMultiplier(multiplier);
}

function payoutForState(amount, mineCount, safeRevealCount) {
  if (!Number.isInteger(amount) || amount <= 0 || safeRevealCount <= 0) {
    return 0;
  }

  return Math.max(0, Math.floor(amount * multiplierForReveals(mineCount, safeRevealCount)));
}

function buildTileSnapshot(round, revealAll = false) {
  const revealedSafe = new Set(round.revealedSafeTiles || []);
  const minePositions = new Set(round.minePositions || []);

  return Array.from({ length: TOTAL_TILES }, (_, index) => {
    const isMine = minePositions.has(index);
    const isRevealedSafe = revealedSafe.has(index);
    const shouldReveal = revealAll || isRevealedSafe || round.revealedMineTile === index;

    if (!shouldReveal) {
      return {
        index,
        revealed: false,
        kind: "hidden"
      };
    }

    return {
      index,
      revealed: true,
      kind: isMine ? "mine" : "gem",
      hit: round.revealedMineTile === index
    };
  });
}

function buildMetrics(round) {
  const revealedCount = round.revealedSafeTiles.length;
  const currentMultiplier = revealedCount > 0 ? multiplierForReveals(round.mines, revealedCount) : 1;
  const currentPayout = payoutForState(round.amount, round.mines, revealedCount);
  const nextRevealCount = Math.min(round.gems, revealedCount + 1);
  const nextMultiplier = nextRevealCount > revealedCount
    ? multiplierForReveals(round.mines, nextRevealCount)
    : currentMultiplier;
  const nextPayout = nextRevealCount > revealedCount
    ? payoutForState(round.amount, round.mines, nextRevealCount)
    : currentPayout;

  return {
    revealedCount,
    currentMultiplier,
    currentPayout,
    nextMultiplier,
    nextPayout,
    canCashout: revealedCount > 0
  };
}

function createMinesRound({ betId, amount, mines }) {
  const gems = TOTAL_TILES - mines;
  const shuffled = shuffledIndexes();

  return {
    betId,
    amount,
    mines,
    gems,
    minePositions: shuffled.slice(0, mines).sort((left, right) => left - right),
    revealedSafeTiles: [],
    revealedMineTile: null,
    createdAt: new Date().toISOString()
  };
}

function activeRoundPayload(round) {
  return {
    state: "active",
    betId: round.betId,
    amount: round.amount,
    mines: round.mines,
    gems: round.gems,
    createdAt: round.createdAt,
    board: buildTileSnapshot(round, false),
    ...buildMetrics(round)
  };
}

function settledRoundPayload(round, outcome, payout, extra = {}) {
  const metrics = buildMetrics(round);

  return {
    state: outcome,
    betId: round.betId,
    amount: round.amount,
    mines: round.mines,
    gems: round.gems,
    board: buildTileSnapshot(round, true),
    revealedCount: metrics.revealedCount,
    multiplier: metrics.currentMultiplier,
    payout,
    net: payout - round.amount,
    minePositions: [...round.minePositions],
    revealedSafeTiles: [...round.revealedSafeTiles],
    revealedMineTile: round.revealedMineTile,
    ...extra
  };
}

function revealRoundTile(round, tileIndex) {
  if (!validateTileIndex(tileIndex)) {
    throw new Error("Choose a valid tile.");
  }

  if (round.revealedSafeTiles.includes(tileIndex) || round.revealedMineTile === tileIndex) {
    throw new Error("That tile has already been revealed.");
  }

  if (round.minePositions.includes(tileIndex)) {
    round.revealedMineTile = tileIndex;

    return {
      hitMine: true,
      tileIndex
    };
  }

  round.revealedSafeTiles.push(tileIndex);
  round.revealedSafeTiles.sort((left, right) => left - right);

  const metrics = buildMetrics(round);

  return {
    hitMine: false,
    tileIndex,
    safeCleared: metrics.revealedCount >= round.gems,
    ...metrics
  };
}

module.exports = {
  activeRoundPayload,
  createMinesRound,
  getMinesConfig,
  multiplierForReveals,
  payoutForState,
  revealRoundTile,
  settledRoundPayload,
  validateMineCount,
  validateTileIndex
};
