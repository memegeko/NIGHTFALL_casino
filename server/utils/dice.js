const { randomInt } = require("crypto");
const { ROOM_CONFIG } = require("./constants");

const HOUSE_EDGE = 0.99;
const MIN_TARGET = 1;
const MAX_TARGET = 98.99;
const DEFAULT_TARGET = 50.5;
const ROLL_MAX = 10000;

function roundTo(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function getDiceConfig() {
  const config = ROOM_CONFIG.dice || {};

  return {
    minBet: config.minBet || 25,
    maxBet: config.maxBet || 500,
    houseEdge: HOUSE_EDGE,
    minTarget: MIN_TARGET,
    maxTarget: MAX_TARGET,
    defaultTarget: DEFAULT_TARGET,
    modes: ["over", "under"]
  };
}

function validateDiceMode(value) {
  return value === "over" || value === "under";
}

function sanitizeTarget(rawTarget) {
  const parsed = Number.parseFloat(rawTarget);

  if (!Number.isFinite(parsed)) {
    return Number.NaN;
  }

  return Math.min(MAX_TARGET, Math.max(MIN_TARGET, roundTo(parsed, 2)));
}

function winChanceFor(mode, target) {
  const safeTarget = sanitizeTarget(target);

  if (!validateDiceMode(mode) || Number.isNaN(safeTarget)) {
    return 0;
  }

  return roundTo(mode === "over" ? 100 - safeTarget : safeTarget, 2);
}

function multiplierFor(mode, target) {
  const chance = winChanceFor(mode, target);

  if (chance <= 0) {
    return 0;
  }

  return roundTo(HOUSE_EDGE / (chance / 100), 4);
}

function payoutFor(amount, mode, target) {
  if (!Number.isInteger(amount) || amount <= 0) {
    return 0;
  }

  return Math.max(0, Math.floor(amount * multiplierFor(mode, target)));
}

function randomRoll() {
  return roundTo(randomInt(0, ROLL_MAX) / 100, 2);
}

function didWin({ roll, mode, target }) {
  if (!validateDiceMode(mode)) {
    return false;
  }

  return mode === "over" ? roll > target : roll < target;
}

function resolveDiceRoll({ amount, mode, target, roll = randomRoll() }) {
  const safeTarget = sanitizeTarget(target);
  const chance = winChanceFor(mode, safeTarget);
  const multiplier = multiplierFor(mode, safeTarget);
  const payout = payoutFor(amount, mode, safeTarget);
  const won = didWin({ roll, mode, target: safeTarget });
  const settledPayout = won ? payout : 0;

  return {
    roll: roundTo(roll, 2),
    mode,
    target: safeTarget,
    winChance: chance,
    multiplier,
    payout: settledPayout,
    expectedPayout: payout,
    net: settledPayout - amount,
    outcome: won ? "win" : "lose",
    won
  };
}

module.exports = {
  DEFAULT_TARGET,
  HOUSE_EDGE,
  MAX_TARGET,
  MIN_TARGET,
  getDiceConfig,
  multiplierFor,
  payoutFor,
  resolveDiceRoll,
  sanitizeTarget,
  validateDiceMode,
  winChanceFor
};
