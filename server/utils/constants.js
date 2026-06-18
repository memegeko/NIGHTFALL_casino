const STARTING_CREDITS = 2000;
const DAILY_REWARD = 400;
const MAX_ACTIVITY_LOGS = 40;
const PLINKO_BET_VALUES = [10, 25, 50, 100, 250];
const PLINKO_ROW_OPTIONS = [8, 10, 12, 14];
const ROULETTE_PHASE_MS = {
  openBetting: 15000,
  locked: 1200,
  spinning: 5000,
  result: 2600,
  reset: 700
};
const BACCARAT_PHASE_MS = {
  betting: 16000,
  locked: 1200,
  dealing: 3600,
  result: 4200,
  reset: 700
};

const MULTIPLAYER_GAME_TYPES = ["blackjack", "roulette", "craps", "baccarat"];
const SOLO_GAME_TYPES = ["slots", "plinko", "video-poker", "keno", "mines", "dice", "crash", "chicken"];
const AUTO_MATCH_BANKROLL_MULTIPLIER = 8;

const STAKE_TIERS = [
  {
    id: "low-stakes",
    name: "Low Stakes",
    minBet: 50,
    maxBet: 1000,
    badgeClass: "tier-low-stakes",
    accent: "Muted bronze floor",
    description: "Starter tables for learning the rules and keeping swings small."
  },
  {
    id: "street-stakes",
    name: "Street Stakes",
    minBet: 500,
    maxBet: 5000,
    badgeClass: "tier-street-stakes",
    accent: "Silver-blue rail",
    description: "A faster floor for players with enough fake credits to absorb normal variance."
  },
  {
    id: "rising-stakes",
    name: "Rising Stakes",
    minBet: 1000,
    maxBet: 10000,
    badgeClass: "tier-rising-stakes",
    accent: "Deep copper ascent",
    description: "Mid-tier action for players building momentum beyond the basic room set."
  },
  {
    id: "high-roller",
    name: "High Roller",
    minBet: 5000,
    maxBet: 50000,
    badgeClass: "tier-high-roller",
    accent: "Gold rail spotlight",
    description: "Prestige rooms for players carrying a strong fake-credit bankroll."
  },
  {
    id: "elite-tables",
    name: "Elite Tables",
    minBet: 10000,
    maxBet: 100000,
    badgeClass: "tier-elite-tables",
    accent: "Red-gold private pit",
    description: "Sharper table limits for experienced players who want bigger simulated swings."
  },
  {
    id: "vip-blackroom",
    name: "VIP Blackroom",
    minBet: 50000,
    maxBet: 500000,
    badgeClass: "tier-vip-blackroom",
    accent: "Dark premium lounge",
    description: "Dark-room style fake-credit tables with aggressive stakes and quiet prestige."
  },
  {
    id: "million-room",
    name: "Million Room",
    minBet: 100000,
    maxBet: 1000000,
    badgeClass: "tier-million-room",
    accent: "Top-floor million lounge",
    description: "The highest prestige room set in the school project, built around extreme fake-credit limits."
  }
].map((tier) => ({
  ...tier,
  recommendedBalance: tier.minBet * AUTO_MATCH_BANKROLL_MULTIPLIER
}));

const STAKE_TIER_BY_ID = Object.fromEntries(STAKE_TIERS.map((tier) => [tier.id, tier]));
const DEFAULT_STAKE_TIER_ID = STAKE_TIERS[0].id;

function formatStakeRange(minBet, maxBet) {
  return `${minBet.toLocaleString()} to ${maxBet.toLocaleString()} fake credits`;
}

function createTierChipValues(minBet, maxBet) {
  const ladder = [
    minBet,
    minBet * 2,
    minBet * 5,
    minBet * 10,
    maxBet
  ];

  return [...new Set(ladder.filter((value) => Number.isInteger(value) && value > 0 && value <= maxBet))]
    .sort((left, right) => left - right);
}

function getStakeTier(tierId = DEFAULT_STAKE_TIER_ID) {
  return STAKE_TIER_BY_ID[tierId] || STAKE_TIER_BY_ID[DEFAULT_STAKE_TIER_ID];
}

function listStakeTiers() {
  return STAKE_TIERS.map((tier) => ({ ...tier }));
}

const ROOM_CONFIG = {
  blackjack: {
    label: "Blackjack",
    maxSeats: 3,
    dashboardSubtitle: "Three-seat felt tables with live dealer turns and fake-credit betting.",
    accentText: "Three seats only. Blue felt. Fake credits only."
  },
  roulette: {
    label: "Roulette",
    maxSeats: 8,
    dashboardSubtitle: "Crowded wheel tables with public bets and realtime spins.",
    accentText: "Outside bets stay sharp. Featured numbers stay dangerous."
  },
  craps: {
    label: "Craps",
    maxSeats: 4,
    dashboardSubtitle: "Blue-felt dice tables with point markers, live bets, and shared rolls.",
    accentText: "Pass line, field, place bets, hardways, and fake-credit dice only."
  },
  baccarat: {
    label: "Baccarat",
    maxSeats: 6,
    dashboardSubtitle: "Elegant shared tables with Player, Banker, and Tie betting under house-controlled dealing.",
    accentText: "Premium lounge pacing, fake-credit wagering, and server-resolved card flow only."
  },
  plinko: {
    label: "Plinko",
    maxSeats: 1,
    minBet: 10,
    maxBet: 1000,
    stakesText: "10 to 1,000 fake credits",
    dashboardSubtitle: "Solo peg-board drops with selectable risk, rows, and fake-credit multipliers.",
    accentText: "Deterministic ball paths, glowing pegs, and fake credits only.",
    chipValues: PLINKO_BET_VALUES
  },
  slots: {
    label: "Slots",
    maxSeats: 1,
    minBet: 25,
    maxBet: 500,
    stakesText: "25 to 500 fake credits",
    dashboardSubtitle: "Solo machine reels with quick spins and fake-credit payouts.",
    accentText: "Direct play only. School project fake credits only."
  },
  "video-poker": {
    label: "Video Poker",
    maxSeats: 1,
    minBet: 25,
    maxBet: 500,
    stakesText: "25 to 500 fake credits",
    dashboardSubtitle: "Solo Jacks or Better draw poker with hold-and-draw fake-credit play.",
    accentText: "Classic machine pacing, five-card draws, and fake credits only."
  },
  keno: {
    label: "Keno",
    maxSeats: 1,
    minBet: 25,
    maxBet: 500,
    stakesText: "25 to 500 fake credits",
    dashboardSubtitle: "Solo number-pick side game with clean fake-credit draw payouts.",
    accentText: "Pick numbers, watch the board, and settle the draw in fake credits only."
  },
  mines: {
    label: "Mines",
    maxSeats: 1,
    minBet: 25,
    maxBet: 500,
    stakesText: "25 to 500 fake credits",
    dashboardSubtitle: "Solo 5x5 minefield play with click-to-reveal gems and live fake-credit cashout pressure.",
    accentText: "Pick safe tiles, dodge mines, and cash out before the board turns."
  },
  dice: {
    label: "Dice",
    maxSeats: 1,
    minBet: 25,
    maxBet: 500,
    stakesText: "25 to 500 fake credits",
    dashboardSubtitle: "Solo target-roll play with slider-based odds, live multipliers, and fast fake-credit resolution.",
    accentText: "Roll over or under, tune the target, and chase a cleaner risk ladder."
  },
  crash: {
    label: "Crash",
    maxSeats: 1,
    minBet: 25,
    maxBet: 500,
    stakesText: "25 to 500 fake credits",
    dashboardSubtitle: "Shared round crash climbs with live cashout timing, queued bets, and fake-credit social tension.",
    accentText: "One curve, one crash point, and one shot to leave before the line snaps."
  },
  chicken: {
    label: "Chicken",
    maxSeats: 1,
    minBet: 25,
    maxBet: 500,
    stakesText: "25 to 500 fake credits",
    dashboardSubtitle: "Solo crossing runs with row-by-row multiplier growth, clean collect timing, and rising fake-credit pressure.",
    accentText: "Every step pays more. Every lane hits harder. Collect before the road closes the run."
  }
};

function getGameRoomConfig(gameType) {
  return ROOM_CONFIG[gameType] || {};
}

function buildStakeDetails(gameType, tierId = DEFAULT_STAKE_TIER_ID) {
  const gameConfig = getGameRoomConfig(gameType);
  const tier = getStakeTier(tierId);
  const chipValues = createTierChipValues(tier.minBet, tier.maxBet);

  return {
    tierId: tier.id,
    tierName: tier.name,
    minBet: tier.minBet,
    maxBet: tier.maxBet,
    recommendedBalance: tier.recommendedBalance,
    badgeClass: tier.badgeClass,
    tierAccent: tier.accent,
    tierDescription: tier.description,
    stakesText: formatStakeRange(tier.minBet, tier.maxBet),
    chipValues,
    maxSeats: gameConfig.maxSeats ?? 1,
    label: gameConfig.label || "Table",
    dashboardSubtitle: gameConfig.dashboardSubtitle || "",
    accentText: gameConfig.accentText || ""
  };
}

function getRoomStakeDetails(room) {
  if (!room) {
    return buildStakeDetails("blackjack", DEFAULT_STAKE_TIER_ID);
  }

  if (SOLO_GAME_TYPES.includes(room.gameType)) {
    const config = getGameRoomConfig(room.gameType);
    return {
      tierId: room.tierId || "solo-direct",
      tierName: room.tierName || "Direct Play",
      minBet: room.minBet ?? config.minBet ?? 0,
      maxBet: room.maxBet ?? config.maxBet ?? 0,
      recommendedBalance: room.recommendedBalance ?? config.minBet ?? 0,
      badgeClass: room.badgeClass || "tier-direct-play",
      tierAccent: room.tierAccent || "Solo fake-credit mode",
      tierDescription: room.tierDescription || "Direct solo mode in the school project build.",
      stakesText: room.stakesText || config.stakesText || "Fake credits only",
      chipValues: room.chipValues || config.chipValues || [],
      maxSeats: config.maxSeats ?? 1,
      label: config.label || "Mode",
      dashboardSubtitle: config.dashboardSubtitle || "",
      accentText: config.accentText || ""
    };
  }

  return buildStakeDetails(room.gameType, room.tierId || room.stakeTierId || DEFAULT_STAKE_TIER_ID);
}

function listEligibleStakeTiers(balance) {
  return STAKE_TIERS
    .filter((tier) => balance >= tier.minBet)
    .filter((tier) => balance >= tier.recommendedBalance)
    .sort((left, right) => right.minBet - left.minBet);
}

function pickStakeTierForBalance(balance) {
  const eligible = listEligibleStakeTiers(balance);
  return eligible[0] || getStakeTier(DEFAULT_STAKE_TIER_ID);
}

function createPublicRoomTemplates() {
  return MULTIPLAYER_GAME_TYPES.flatMap((gameType) => {
    const label = ROOM_CONFIG[gameType].label;

    return STAKE_TIERS.map((tier) => ({
      gameType,
      tierId: tier.id,
      name: `${tier.name} ${label} Room`
    }));
  });
}

const PUBLIC_ROOMS = createPublicRoomTemplates();

const FEATURED_ROULETTE_NUMBERS = [7, 13, 17, 21, 32];

const ROULETTE_RED_NUMBERS = new Set([
  1, 3, 5, 7, 9,
  12, 14, 16, 18,
  19, 21, 23, 25, 27,
  30, 32, 34, 36
]);

const SLOT_SYMBOLS = [
  { id: "SKULL", label: "Skull", weight: 2 },
  { id: "SEVEN", label: "Seven", weight: 3 },
  { id: "BELL", label: "Bell", weight: 4 },
  { id: "BAR", label: "Bar", weight: 5 },
  { id: "MOON", label: "Moon", weight: 4 },
  { id: "CHIP", label: "Chip", weight: 6 }
];

module.exports = {
  AUTO_MATCH_BANKROLL_MULTIPLIER,
  BACCARAT_PHASE_MS,
  DAILY_REWARD,
  DEFAULT_STAKE_TIER_ID,
  FEATURED_ROULETTE_NUMBERS,
  MAX_ACTIVITY_LOGS,
  MULTIPLAYER_GAME_TYPES,
  PLINKO_BET_VALUES,
  PLINKO_ROW_OPTIONS,
  PUBLIC_ROOMS,
  ROOM_CONFIG,
  ROULETTE_PHASE_MS,
  ROULETTE_RED_NUMBERS,
  SLOT_SYMBOLS,
  SOLO_GAME_TYPES,
  STAKE_TIERS,
  STARTING_CREDITS,
  buildStakeDetails,
  formatStakeRange,
  getGameRoomConfig,
  getRoomStakeDetails,
  getStakeTier,
  listEligibleStakeTiers,
  listStakeTiers,
  pickStakeTierForBalance
};
