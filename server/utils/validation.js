const {
  FEATURED_ROULETTE_NUMBERS,
  MULTIPLAYER_GAME_TYPES,
  PLINKO_BET_VALUES,
  PLINKO_ROW_OPTIONS,
  ROOM_CONFIG,
  SOLO_GAME_TYPES,
  STAKE_TIERS
} = require("./constants");
const { getBaccaratBetZone, getCrapsBetZone, getRouletteZone } = require("./gameLogic");

function sanitizeUsername(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().replace(/[^a-zA-Z0-9_]/g, "").slice(0, 18);
}

function sanitizeTableName(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().replace(/[^a-zA-Z0-9 !?'\-_]/g, "").slice(0, 32);
}

function validateUsername(value) {
  return /^[a-zA-Z0-9_]{3,18}$/.test(value);
}

function validatePassword(value) {
  return typeof value === "string" && value.length >= 6 && value.length <= 64;
}

function validateGameType(gameType) {
  return Object.prototype.hasOwnProperty.call(ROOM_CONFIG, gameType) ||
    MULTIPLAYER_GAME_TYPES.includes(gameType) ||
    SOLO_GAME_TYPES.includes(gameType);
}

function parseBetAmount(value) {
  const amount = Number.parseInt(value, 10);
  return Number.isInteger(amount) ? amount : NaN;
}

function validateBetAmount(value) {
  return Number.isInteger(value) && value > 0 && value <= 100000;
}

function validatePlinkoBetValue(value) {
  return Number.isInteger(value) && PLINKO_BET_VALUES.includes(value);
}

function validatePlinkoRisk(value) {
  return value === "low" || value === "medium" || value === "high";
}

function validatePlinkoRows(value) {
  return Number.isInteger(value) && PLINKO_ROW_OPTIONS.includes(value);
}

function validateSeatIndex(value, gameType) {
  return Number.isInteger(value) && value >= 0 && value < ROOM_CONFIG[gameType].maxSeats;
}

function sanitizeRoomCode(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

function sanitizeChatMessage(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .replace(/\s+/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 160);
}

function validateRoomCode(value) {
  return /^[A-Z0-9]{6}$/.test(value);
}

function validateStakeTierId(value) {
  return STAKE_TIERS.some((tier) => tier.id === value);
}

function normalizeRouletteBet(betType, betValue) {
  if (betType === "red" || betType === "black" || betType === "even" || betType === "odd") {
    return { betType, betValue: betType };
  }

  if (betType === "number") {
    const parsed = Number.parseInt(betValue, 10);

    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 36) {
      return { betType, betValue: String(parsed) };
    }
  }

  if (betType === "featured-number") {
    const parsed = Number.parseInt(betValue, 10);

    if (FEATURED_ROULETTE_NUMBERS.includes(parsed)) {
      return { betType: "number", betValue: String(parsed) };
    }
  }

  return null;
}

function normalizeRouletteZoneKey(zoneKey) {
  if (typeof zoneKey !== "string") {
    return null;
  }

  const sanitized = zoneKey.trim().toLowerCase();
  return getRouletteZone(sanitized) ? sanitized : null;
}

function normalizeCrapsZoneKey(zoneKey) {
  if (typeof zoneKey !== "string") {
    return null;
  }

  const sanitized = zoneKey.trim().toLowerCase();
  return getCrapsBetZone(sanitized) ? sanitized : null;
}

function normalizeBaccaratZoneKey(zoneKey) {
  if (typeof zoneKey !== "string") {
    return null;
  }

  const sanitized = zoneKey.trim().toLowerCase();
  return getBaccaratBetZone(sanitized) ? sanitized : null;
}

module.exports = {
  normalizeBaccaratZoneKey,
  normalizeCrapsZoneKey,
  normalizeRouletteBet,
  normalizeRouletteZoneKey,
  parseBetAmount,
  sanitizeChatMessage,
  sanitizeRoomCode,
  sanitizeTableName,
  sanitizeUsername,
  validateBetAmount,
  validateGameType,
  validatePassword,
  validatePlinkoBetValue,
  validatePlinkoRisk,
  validatePlinkoRows,
  validateRoomCode,
  validateStakeTierId,
  validateSeatIndex,
  validateUsername
};
