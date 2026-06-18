const PICK_LIMITS = {
  min: 1,
  max: 10
};

const BOARD_SIZE = 40;
const DRAW_COUNT = 10;
const KENO_BET_VALUES = [25, 50, 100, 200, 300, 500];

const PAYOUT_TABLE = {
  1: { 1: 2 },
  2: { 2: 5 },
  3: { 2: 1, 3: 12 },
  4: { 2: 1, 3: 4, 4: 20 },
  5: { 3: 2, 4: 10, 5: 50 },
  6: { 3: 1, 4: 5, 5: 20, 6: 100 },
  7: { 3: 1, 4: 4, 5: 15, 6: 50, 7: 200 },
  8: { 4: 5, 5: 15, 6: 40, 7: 100, 8: 500 },
  9: { 4: 2, 5: 10, 6: 25, 7: 80, 8: 250, 9: 1000 },
  10: { 5: 5, 6: 20, 7: 80, 8: 250, 9: 1000, 10: 2500 }
};

function shuffle(values) {
  const next = values.slice();

  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
  }

  return next;
}

function normalizeKenoSelection(selection = []) {
  const values = selection
    .map((value) => Number.parseInt(value, 10))
    .filter((value) => Number.isInteger(value) && value >= 1 && value <= BOARD_SIZE);

  return [...new Set(values)].sort((left, right) => left - right);
}

function validateKenoSelection(selection = []) {
  const normalized = normalizeKenoSelection(selection);
  return normalized.length >= PICK_LIMITS.min && normalized.length <= PICK_LIMITS.max;
}

function getKenoConfig() {
  return {
    boardSize: BOARD_SIZE,
    pickLimits: PICK_LIMITS,
    drawCount: DRAW_COUNT,
    betValues: KENO_BET_VALUES,
    payoutTable: PAYOUT_TABLE
  };
}

function runKenoDraw(selection, betAmount) {
  const picks = normalizeKenoSelection(selection);

  if (!validateKenoSelection(picks)) {
    throw new Error("Choose between 1 and 10 unique Keno numbers.");
  }

  const drawNumbers = shuffle(Array.from({ length: BOARD_SIZE }, (_value, index) => index + 1))
    .slice(0, DRAW_COUNT)
    .sort((left, right) => left - right);
  const matches = picks.filter((value) => drawNumbers.includes(value));
  const multiplier = PAYOUT_TABLE[picks.length]?.[matches.length] || 0;
  const payout = betAmount * multiplier;

  return {
    picks,
    drawNumbers,
    matches,
    matchCount: matches.length,
    multiplier,
    payout,
    outcome: payout > 0 ? "win" : "loss"
  };
}

module.exports = {
  getKenoConfig,
  normalizeKenoSelection,
  runKenoDraw,
  validateKenoSelection
};
