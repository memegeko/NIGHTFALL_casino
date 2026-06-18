const { randomInt } = require("crypto");
const repository = require("../database/repository");
const { ROOM_CONFIG } = require("./constants");

const WAITING_MS = 6500;
const RESULT_MS = 3400;
const TICK_MS = 120;
const HOUSE_EDGE = 0.99;
const GROWTH_FACTOR_MS = 3000;
const DEFAULT_AUTO_CASHOUT = 2.0;
const MIN_AUTO_CASHOUT = 1.05;
const MAX_AUTO_CASHOUT = 100;
const MAX_CRASH_MULTIPLIER = 100;
const RECENT_HISTORY_LIMIT = 18;
const SOCIAL_LIMIT = 8;
const GRAPH_WINDOW_MS = 12000;

const BOT_NAMES = [
  "Ash Rail",
  "Velvet Jane",
  "Copper Jack",
  "Ivory Line",
  "Noir Felix",
  "Jade Orbit",
  "Red Kestrel",
  "Glass Ember",
  "Slate Arrow",
  "Luna Static",
  "Brass Halo",
  "Mica Drift",
  "Roux Signal",
  "Night Vale"
];

let engineStarted = false;
let loopTimer = null;
let loopBusy = false;
let roundSequence = 1;
let currentRound = null;
let nextRoundQueue = new Map();
const recentCrashes = [];
const userLastResults = new Map();

function roundTo(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function now() {
  return Date.now();
}

function getCrashConfig() {
  const config = ROOM_CONFIG.crash || {};

  return {
    minBet: config.minBet || 25,
    maxBet: config.maxBet || 500,
    defaultBet: 100,
    defaultAutoCashout: DEFAULT_AUTO_CASHOUT,
    minAutoCashout: MIN_AUTO_CASHOUT,
    maxAutoCashout: MAX_AUTO_CASHOUT,
    waitingMs: WAITING_MS,
    resultMs: RESULT_MS,
    houseEdge: HOUSE_EDGE,
    growthFactorMs: GROWTH_FACTOR_MS,
    graphWindowMs: GRAPH_WINDOW_MS,
    hotkeys: [
      { key: "S", action: "Double amount" },
      { key: "A", action: "Halve amount" },
      { key: "D", action: "Clear amount" },
      { key: "Space", action: "Place bet" },
      { key: "Q", action: "Cancel queued bet" }
    ]
  };
}

function sanitizeAutoCashout(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number.parseFloat(value);

  if (!Number.isFinite(parsed)) {
    return Number.NaN;
  }

  return Math.min(MAX_AUTO_CASHOUT, Math.max(MIN_AUTO_CASHOUT, roundTo(parsed, 2)));
}

function multiplierAt(elapsedMs) {
  return Math.max(1, roundTo(Math.exp(Math.max(0, elapsedMs) / GROWTH_FACTOR_MS), 2));
}

function sampleCrashPoint() {
  const draw = randomInt(1, 1_000_000) / 1_000_000;
  const denominator = Math.max(0.000001, 1 - draw);
  const raw = HOUSE_EDGE / denominator;
  const crash = Math.floor(Math.min(MAX_CRASH_MULTIPLIER, raw) * 100) / 100;
  return Math.max(1, crash);
}

function randomChoice(items) {
  return items[randomInt(0, items.length)];
}

function randomBotAmount() {
  return randomChoice([50, 100, 150, 200, 250, 500, 750, 1000, 1250, 2500, 5000]);
}

function randomBotTarget() {
  const draw = randomInt(0, 100);

  if (draw < 50) {
    return roundTo(1.15 + randomInt(0, 120) / 100, 2);
  }

  if (draw < 82) {
    return roundTo(2 + randomInt(0, 300) / 100, 2);
  }

  if (draw < 96) {
    return roundTo(5 + randomInt(0, 800) / 100, 2);
  }

  return roundTo(12 + randomInt(0, 1800) / 100, 2);
}

function createBots(roundId) {
  const count = randomInt(8, 17);
  const bots = [];

  for (let index = 0; index < count; index += 1) {
    const name = `${BOT_NAMES[(roundId + index) % BOT_NAMES.length]}`;
    bots.push({
      id: `bot-${roundId}-${index + 1}`,
      username: name,
      amount: randomBotAmount(),
      autoCashout: randomBotTarget(),
      state: "queued",
      isBot: true
    });
  }

  return bots;
}

function totalForUserEntries(entries) {
  return Array.from(entries.values()).reduce((sum, entry) => sum + (entry.amount || 0), 0);
}

function totalForBotEntries(entries) {
  return entries.reduce((sum, entry) => sum + (entry.amount || 0), 0);
}

function socialEntry(entry, extra = {}) {
  return {
    name: entry.username,
    amount: entry.amount,
    isBot: Boolean(entry.isBot),
    ...extra
  };
}

function pushFeed(round, event) {
  round.feed.unshift({
    id: `${round.id}-${event.kind}-${round.feed.length + 1}-${now()}`,
    createdAt: new Date().toISOString(),
    ...event
  });

  if (round.feed.length > 10) {
    round.feed.length = 10;
  }
}

function createWaitingRound() {
  const createdAt = now();
  const queuedUsers = new Map();

  nextRoundQueue.forEach((entry, userId) => {
    queuedUsers.set(userId, {
      ...entry,
      state: "queued",
      roundId: roundSequence
    });
  });
  nextRoundQueue = new Map();

  const round = {
    id: roundSequence,
    phase: "waiting",
    createdAt,
    waitingEndsAt: createdAt + WAITING_MS,
    liveStartedAt: null,
    resultEndsAt: null,
    crashPoint: sampleCrashPoint(),
    currentMultiplier: 1,
    users: queuedUsers,
    bots: createBots(roundSequence),
    cashouts: [],
    feed: [],
    resultAnnounced: false
  };

  roundSequence += 1;

  pushFeed(round, {
    kind: "waiting",
    label: "Next round open",
    copy: "Shared round. One curve. One crash. Bets are now open."
  });

  return round;
}

function ensureEngineStarted() {
  if (engineStarted) {
    return;
  }

  engineStarted = true;
  currentRound = createWaitingRound();
  scheduleNextTick();
}

function scheduleNextTick() {
  if (loopTimer) {
    clearTimeout(loopTimer);
  }

  loopTimer = setTimeout(runLoop, TICK_MS);
}

function userEntryFor(userId) {
  return currentRound?.users.get(userId) || null;
}

function queuedEntryFor(userId) {
  return nextRoundQueue.get(userId) || null;
}

function hasOpenCrashCommitment(userId) {
  const currentEntry = userEntryFor(userId);
  const queuedEntry = queuedEntryFor(userId);

  if (queuedEntry) {
    return true;
  }

  return Boolean(currentEntry && (currentEntry.state === "queued" || currentEntry.state === "active"));
}

async function startLiveRound(round) {
  round.phase = "live";
  round.liveStartedAt = now();
  round.currentMultiplier = 1;

  pushFeed(round, {
    kind: "live",
    label: "Curve live",
    copy: "The line is climbing. Cash out before it breaks."
  });

  const entries = Array.from(round.users.values());
  await Promise.all(entries.map(async (entry) => {
    entry.state = "active";

    try {
      entry.betId = await repository.createBet({
        userId: entry.userId,
        gameType: "crash",
        roundId: round.id,
        betType: entry.autoCashout ? "auto-cashout" : "manual",
        betValue: entry.autoCashout ? entry.autoCashout.toFixed(2) : "manual",
        amount: entry.amount
      });
    } catch (_error) {
      entry.betId = null;
    }
  }));

  round.bots.forEach((entry) => {
    entry.state = "active";
  });
}

async function settleUserCashout(round, entry, multiplier, mode = "manual") {
  if (!entry || entry.state !== "active") {
    return;
  }

  const cashoutMultiplier = roundTo(Math.min(round.crashPoint, Math.max(1, multiplier)), 2);
  const payout = Math.max(0, Math.floor(entry.amount * cashoutMultiplier));

  entry.state = "cashed";
  entry.cashoutMultiplier = cashoutMultiplier;
  entry.payout = payout;
  entry.net = payout - entry.amount;
  entry.cashedOutAt = now();
  entry.cashoutMode = mode;

  await repository.adjustCredits(entry.userId, payout);

  if (entry.betId) {
    await repository.settleBetById(entry.betId, "win", payout, {
      amount: entry.amount,
      autoCashout: entry.autoCashout,
      crashPoint: round.crashPoint,
      cashoutMultiplier,
      outcome: "win",
      payout,
      roundId: round.id
    });
  }

  round.cashouts.unshift({
    name: entry.username,
    isBot: false,
    multiplier: cashoutMultiplier,
    payout,
    createdAt: new Date().toISOString()
  });
  round.cashouts = round.cashouts.slice(0, SOCIAL_LIMIT);

  pushFeed(round, {
    kind: "cashout",
    label: `${entry.username} escaped at ${cashoutMultiplier.toFixed(2)}x`,
    copy: `${entry.username} locked ${payout.toLocaleString()} fake credits before the break.`
  });

  userLastResults.set(entry.userId, {
    outcome: "win",
    amount: entry.amount,
    payout,
    net: payout - entry.amount,
    crashPoint: round.crashPoint,
    cashoutMultiplier,
    createdAt: new Date().toISOString(),
    roundId: round.id
  });
}

function settleBotCashout(round, entry, multiplier) {
  if (!entry || entry.state !== "active") {
    return;
  }

  const cashoutMultiplier = roundTo(Math.min(round.crashPoint, Math.max(1, multiplier)), 2);
  const payout = Math.max(0, Math.floor(entry.amount * cashoutMultiplier));

  entry.state = "cashed";
  entry.cashoutMultiplier = cashoutMultiplier;
  entry.payout = payout;
  entry.net = payout - entry.amount;
  entry.cashedOutAt = now();

  round.cashouts.unshift({
    name: entry.username,
    isBot: true,
    multiplier: cashoutMultiplier,
    payout,
    createdAt: new Date().toISOString()
  });
  round.cashouts = round.cashouts.slice(0, SOCIAL_LIMIT);

  pushFeed(round, {
    kind: "cashout",
    label: `${entry.username} left at ${cashoutMultiplier.toFixed(2)}x`,
    copy: `${entry.username} cleared the curve with a clean early cashout.`
  });
}

async function crashRound(round) {
  round.phase = "crashed";
  round.currentMultiplier = round.crashPoint;
  round.resultEndsAt = now() + RESULT_MS;

  await Promise.all(Array.from(round.users.values()).map(async (entry) => {
    if (entry.state !== "active") {
      return;
    }

    entry.state = "crashed";
    entry.payout = 0;
    entry.net = -entry.amount;
    entry.crashedAt = now();

    if (entry.betId) {
      await repository.settleBetById(entry.betId, "lose", 0, {
        amount: entry.amount,
        autoCashout: entry.autoCashout,
        crashPoint: round.crashPoint,
        outcome: "lose",
        payout: 0,
        roundId: round.id
      });
    }

    userLastResults.set(entry.userId, {
      outcome: "lose",
      amount: entry.amount,
      payout: 0,
      net: -entry.amount,
      crashPoint: round.crashPoint,
      createdAt: new Date().toISOString(),
      roundId: round.id
    });
  }));

  round.bots.forEach((entry) => {
    if (entry.state === "active") {
      entry.state = "crashed";
      entry.payout = 0;
      entry.net = -entry.amount;
    }
  });

  recentCrashes.unshift({
    multiplier: round.crashPoint,
    roundId: round.id,
    createdAt: new Date().toISOString()
  });

  if (recentCrashes.length > RECENT_HISTORY_LIMIT) {
    recentCrashes.length = RECENT_HISTORY_LIMIT;
  }

  pushFeed(round, {
    kind: "crash",
    label: `Round crashed at ${round.crashPoint.toFixed(2)}x`,
    copy: "The line broke. Any active bets still on the climb were lost."
  });
}

function currentMultiplierForState(round) {
  if (!round) {
    return 1;
  }

  if (round.phase === "live" && round.liveStartedAt) {
    return Math.min(round.crashPoint, multiplierAt(now() - round.liveStartedAt));
  }

  if (round.phase === "crashed") {
    return round.crashPoint;
  }

  return 1;
}

async function advanceRound() {
  ensureEngineStarted();

  if (!currentRound) {
    currentRound = createWaitingRound();
    return;
  }

  const liveMultiplier = currentMultiplierForState(currentRound);
  currentRound.currentMultiplier = liveMultiplier;

  if (currentRound.phase === "waiting" && now() >= currentRound.waitingEndsAt) {
    await startLiveRound(currentRound);
    return;
  }

  if (currentRound.phase === "live") {
    const activeEntries = Array.from(currentRound.users.values()).filter((entry) => entry.state === "active");
    const autoCashoutEntries = activeEntries
      .filter((entry) => Number.isFinite(entry.autoCashout) && entry.autoCashout !== null && liveMultiplier >= entry.autoCashout)
      .sort((left, right) => left.autoCashout - right.autoCashout);

    for (const entry of autoCashoutEntries) {
      await settleUserCashout(currentRound, entry, entry.autoCashout, "auto");
    }

    currentRound.bots
      .filter((entry) => entry.state === "active" && liveMultiplier >= entry.autoCashout)
      .sort((left, right) => left.autoCashout - right.autoCashout)
      .forEach((entry) => settleBotCashout(currentRound, entry, entry.autoCashout));

    if (liveMultiplier >= currentRound.crashPoint) {
      await crashRound(currentRound);
      return;
    }
  }

  if (currentRound.phase === "crashed" && currentRound.resultEndsAt && now() >= currentRound.resultEndsAt) {
    currentRound = createWaitingRound();
  }
}

async function runLoop() {
  if (loopBusy) {
    scheduleNextTick();
    return;
  }

  loopBusy = true;

  try {
    await advanceRound();
  } finally {
    loopBusy = false;
    scheduleNextTick();
  }
}

function serializeParticipant(entry) {
  return {
    name: entry.username,
    amount: entry.amount,
    autoCashout: entry.autoCashout,
    state: entry.state,
    isBot: Boolean(entry.isBot),
    payout: entry.payout || 0
  };
}

function serializeCashout(entry) {
  return {
    name: entry.name,
    multiplier: entry.multiplier,
    payout: entry.payout,
    isBot: Boolean(entry.isBot),
    createdAt: entry.createdAt
  };
}

function serializeQueuedBet(entry, roundId, placement) {
  if (!entry) {
    return null;
  }

  return {
    roundId,
    placement,
    amount: entry.amount,
    autoCashout: entry.autoCashout,
    state: entry.state
  };
}

function serializeActiveBet(entry) {
  if (!entry || entry.state === "queued") {
    return null;
  }

  return {
    roundId: entry.roundId,
    amount: entry.amount,
    autoCashout: entry.autoCashout,
    state: entry.state,
    cashoutMultiplier: entry.cashoutMultiplier || null,
    payout: entry.payout || 0,
    net: entry.net || 0,
    cashedOutAt: entry.cashedOutAt || null
  };
}

function buildRoundSnapshot(userId) {
  ensureEngineStarted();

  const serverTime = now();
  const userEntry = userEntryFor(userId);
  const nextEntry = queuedEntryFor(userId);
  const playersCount = currentRound.users.size + currentRound.bots.length;
  const totalWagered = totalForUserEntries(currentRound.users) + totalForBotEntries(currentRound.bots);
  const liveParticipants = [
    ...Array.from(currentRound.users.values()).map(serializeParticipant),
    ...currentRound.bots.map(serializeParticipant)
  ].slice(0, 10);

  const queuedBet = currentRound.phase === "waiting" && userEntry?.state === "queued"
    ? serializeQueuedBet(userEntry, currentRound.id, "current")
    : nextEntry
      ? serializeQueuedBet(nextEntry, currentRound.id + 1, "next")
      : null;

  return {
    round: {
      id: currentRound.id,
      phase: currentRound.phase,
      phaseLabel: currentRound.phase === "waiting"
        ? "Accepting bets"
        : currentRound.phase === "live"
          ? "Curve live"
          : "Crashed",
      serverTime,
      waitingEndsAt: currentRound.waitingEndsAt,
      liveStartedAt: currentRound.liveStartedAt,
      resultEndsAt: currentRound.resultEndsAt,
      currentMultiplier: currentMultiplierForState(currentRound),
      crashPoint: currentRound.phase === "crashed" ? currentRound.crashPoint : null,
      lastCrash: recentCrashes[0]?.multiplier || null,
      recentCrashes: recentCrashes.map((entry) => entry.multiplier),
      playersCount,
      totalWagered,
      participants: liveParticipants,
      cashouts: currentRound.cashouts.slice(0, SOCIAL_LIMIT).map(serializeCashout),
      feed: currentRound.feed.slice(0, 8),
      queuedForNext: nextRoundQueue.size
    },
    userState: {
      queuedBet,
      activeBet: serializeActiveBet(userEntry),
      lastResult: userLastResults.get(userId) || null,
      canJoin: !hasOpenCrashCommitment(userId),
      canCancel: Boolean(queuedBet),
      canCashout: Boolean(currentRound.phase === "live" && userEntry && userEntry.state === "active")
    }
  };
}

async function placeCrashBet({ userId, username, amount, autoCashout = null }) {
  ensureEngineStarted();

  if (hasOpenCrashCommitment(userId)) {
    throw new Error("You already have a Crash bet queued or live.");
  }

  const credited = await repository.adjustCredits(userId, -amount);

  if (!credited) {
    throw new Error("You do not have enough fake credits for that Crash wager.");
  }

  const entry = {
    userId,
    username,
    amount,
    autoCashout,
    placedAt: now(),
    state: "queued",
    isBot: false,
    betId: null
  };

  if (currentRound.phase === "waiting") {
    entry.roundId = currentRound.id;
    currentRound.users.set(userId, entry);
    return {
      placement: "current",
      queuedBet: serializeQueuedBet(entry, currentRound.id, "current")
    };
  }

  entry.roundId = currentRound.id + 1;
  nextRoundQueue.set(userId, entry);
  return {
    placement: "next",
    queuedBet: serializeQueuedBet(entry, currentRound.id + 1, "next")
  };
}

async function cancelCrashBet(userId) {
  ensureEngineStarted();

  let entry = null;

  if (currentRound.phase === "waiting") {
    entry = currentRound.users.get(userId);

    if (entry && entry.state === "queued") {
      currentRound.users.delete(userId);
    } else {
      entry = null;
    }
  }

  if (!entry && nextRoundQueue.has(userId)) {
    entry = nextRoundQueue.get(userId);
    nextRoundQueue.delete(userId);
  }

  if (!entry) {
    throw new Error("No queued Crash bet is available to cancel.");
  }

  await repository.adjustCredits(userId, entry.amount);
  return entry;
}

async function cashoutCrashBet(userId) {
  ensureEngineStarted();

  if (currentRound.phase !== "live") {
    throw new Error("Crash cashout is only available while the round is live.");
  }

  const entry = currentRound.users.get(userId);

  if (!entry || entry.state !== "active") {
    throw new Error("You do not have an active Crash bet to cash out.");
  }

  await settleUserCashout(currentRound, entry, currentMultiplierForState(currentRound), "manual");
  return entry;
}

ensureEngineStarted();

module.exports = {
  buildRoundSnapshot,
  cancelCrashBet,
  cashoutCrashBet,
  getCrashConfig,
  multiplierAt,
  placeCrashBet,
  sanitizeAutoCashout
};
