const repository = require("../database/repository");
const { BACCARAT_PHASE_MS, ROULETTE_PHASE_MS } = require("../utils/constants");
const { createDefaultRoomState } = require("../utils/helpers");
const {
  getBaccaratBetZone,
  createBlackjackDeck,
  resolveBaccaratBet,
  resolveBaccaratRound,
  getCrapsBetZone,
  getRouletteZone,
  resolveCrapsBet,
  resolveBlackjackOutcome,
  resolveRouletteBet,
  rollCrapsDice,
  scoreBaccaratHand,
  scoreBlackjackHand,
  spinRouletteWheel
} = require("../utils/gameLogic");

function cloneCard(card, hidden = false) {
  if (!card) {
    return null;
  }

  return {
    rank: card.rank,
    suit: card.suit,
    value: card.value,
    label: card.label,
    hidden
  };
}

function loadRoomState(room) {
  const fallback = createDefaultRoomState(room.gameType);
  const rawState = room.currentState && typeof room.currentState === "object"
    ? room.currentState
    : fallback;

  if (room.gameType === "blackjack") {
    return normalizeBlackjackState(rawState);
  }

  if (room.gameType === "roulette") {
    return normalizeRouletteState(rawState);
  }

  if (room.gameType === "craps") {
    return normalizeCrapsState(rawState);
  }

  if (room.gameType === "baccarat") {
    return normalizeBaccaratState(rawState);
  }

  return rawState;
}

function normalizeBlackjackState(rawState = {}) {
  const hands = {};

  Object.entries(rawState.hands || {}).forEach(([userId, container]) => {
    hands[userId] = normalizeBlackjackPlayerContainer(userId, container);
  });

  return {
    game: "blackjack",
    phase: rawState.phase || "waiting",
    dealer: Array.isArray(rawState.dealer) ? rawState.dealer.map((card) => cloneCard(card)) : [],
    hands,
    turnOrder: Array.isArray(rawState.turnOrder) ? [...rawState.turnOrder] : [],
    currentTurn: rawState.currentTurn || null,
    deck: Array.isArray(rawState.deck) ? rawState.deck.map((card) => cloneCard(card)) : [],
    roundId: rawState.roundId || null,
    lastResult: normalizeBlackjackLastResult(rawState.lastResult)
  };
}

function normalizeBlackjackLastResult(lastResult) {
  if (!lastResult || typeof lastResult !== "object") {
    return null;
  }

  return {
    dealerScore: Number.isInteger(lastResult.dealerScore) ? lastResult.dealerScore : 0,
    dealerCards: Array.isArray(lastResult.dealerCards)
      ? lastResult.dealerCards.map((card) => cloneCard(card))
      : [],
    outcomes: Array.isArray(lastResult.outcomes) ? lastResult.outcomes.map((entry) => ({ ...entry })) : []
  };
}

function normalizeBlackjackPlayerContainer(userId, container = {}) {
  let hands = [];

  if (Array.isArray(container.hands)) {
    hands = container.hands.map((hand) => normalizeBlackjackHand(hand));
  } else if (Array.isArray(container.cards)) {
    hands = [normalizeBlackjackHand({
      cards: container.cards,
      bet: container.bet,
      score: container.score,
      soft: container.soft,
      isBlackjack: container.isBlackjack,
      status: container.status
    })];
  }

  return {
    userId,
    currentHandIndex: Number.isInteger(container.currentHandIndex) ? container.currentHandIndex : 0,
    hands
  };
}

function normalizeBlackjackHand(hand = {}) {
  const wagerParts = Array.isArray(hand.wagerParts) && hand.wagerParts.length
    ? hand.wagerParts
        .filter((part) => Number.isInteger(part.amount) && part.amount > 0)
        .map((part) => ({
          amount: part.amount,
          betId: part.betId ?? null,
          label: part.label || "bet"
        }))
    : (Number.isInteger(hand.bet) && hand.bet > 0
      ? [{ amount: hand.bet, betId: hand.betId ?? null, label: "main" }]
      : []);

  const totalBet = sumWagerParts(wagerParts);
  const cards = Array.isArray(hand.cards) ? hand.cards.map((card) => cloneCard(card)) : [];
  const score = scoreBlackjackHand(cards);
  const isSplitHand = Boolean(hand.isSplitHand);
  const isBlackjack = !isSplitHand && cards.length === 2 && score.total === 21;
  const normalizedStatus = deriveHandStatus({
    status: hand.status,
    score: score.total,
    isBlackjack,
    isSplitHand
  });

  return {
    cards,
    wagerParts,
    bet: totalBet,
    score: score.total,
    soft: score.soft,
    isBlackjack,
    isSplitHand,
    hasDoubled: Boolean(hand.hasDoubled),
    status: normalizedStatus,
    outcome: hand.outcome || null,
    resultLabel: hand.resultLabel || null
  };
}

function normalizeRouletteState(rawState = {}) {
  const normalizedPhase = rawState.phase === "betting"
    ? "openBetting"
    : rawState.phase;

  return {
    game: "roulette",
    phase: normalizedPhase || "openBetting",
    phaseEndsAt: Number.isFinite(rawState.phaseEndsAt) ? rawState.phaseEndsAt : null,
    placements: Array.isArray(rawState.placements)
      ? rawState.placements.map((placement) => ({ ...placement }))
      : [],
    readyPlayers: Array.isArray(rawState.readyPlayers) ? [...rawState.readyPlayers] : [],
    lockedPlayers: Array.isArray(rawState.lockedPlayers) ? [...rawState.lockedPlayers] : [],
    lockedBets: Array.isArray(rawState.lockedBets)
      ? rawState.lockedBets.map((bet) => ({ ...bet }))
      : [],
    roundId: rawState.roundId || null,
    recentResults: Array.isArray(rawState.recentResults)
      ? rawState.recentResults.map((result) => ({ ...result }))
      : [],
    lastResult: rawState.lastResult ? { ...rawState.lastResult } : null,
    resultSummary: Array.isArray(rawState.resultSummary)
      ? rawState.resultSummary.map((entry) => ({ ...entry }))
      : [],
    cycleNumber: Number.isInteger(rawState.cycleNumber) ? rawState.cycleNumber : 0
  };
}

function normalizeCrapsState(rawState = {}) {
  return {
    game: "craps",
    phase: rawState.phase || "comeOut",
    point: Number.isInteger(rawState.point) ? rawState.point : null,
    dice: Array.isArray(rawState.dice) && rawState.dice.length === 2
      ? rawState.dice.map((value) => Number.parseInt(value, 10) || 1)
      : [1, 1],
    lastRoll: rawState.lastRoll ? { ...rawState.lastRoll } : null,
    recentRolls: Array.isArray(rawState.recentRolls)
      ? rawState.recentRolls.map((roll) => ({ ...roll }))
      : [],
    shooterUserId: rawState.shooterUserId || null,
    isRolling: Boolean(rawState.isRolling),
    rollEndsAt: Number.isFinite(rawState.rollEndsAt) ? rawState.rollEndsAt : null,
    pendingPlacements: Array.isArray(rawState.pendingPlacements)
      ? rawState.pendingPlacements.map((placement) => ({ ...placement }))
      : [],
    activeBets: Array.isArray(rawState.activeBets)
      ? rawState.activeBets.map((bet) => ({ ...bet }))
      : [],
    resultSummary: Array.isArray(rawState.resultSummary)
      ? rawState.resultSummary.map((entry) => ({ ...entry }))
      : [],
    rollNumber: Number.isInteger(rawState.rollNumber) ? rawState.rollNumber : 0
  };
}

function normalizeBaccaratState(rawState = {}) {
  return {
    game: "baccarat",
    phase: rawState.phase || "betting",
    phaseEndsAt: Number.isFinite(rawState.phaseEndsAt) ? rawState.phaseEndsAt : null,
    pendingBets: Array.isArray(rawState.pendingBets)
      ? rawState.pendingBets.map((bet) => ({ ...bet }))
      : [],
    confirmedBets: Array.isArray(rawState.confirmedBets)
      ? rawState.confirmedBets.map((bet) => ({ ...bet }))
      : [],
    playerHand: Array.isArray(rawState.playerHand) ? rawState.playerHand.map((card) => cloneCard(card)) : [],
    bankerHand: Array.isArray(rawState.bankerHand) ? rawState.bankerHand.map((card) => cloneCard(card)) : [],
    playerTotal: Number.isInteger(rawState.playerTotal) ? rawState.playerTotal : null,
    bankerTotal: Number.isInteger(rawState.bankerTotal) ? rawState.bankerTotal : null,
    outcome: rawState.outcome || null,
    natural: Boolean(rawState.natural),
    resultSummary: Array.isArray(rawState.resultSummary)
      ? rawState.resultSummary.map((entry) => ({ ...entry }))
      : [],
    roundId: rawState.roundId || null,
    cycleNumber: Number.isInteger(rawState.cycleNumber) ? rawState.cycleNumber : 0,
    lastResult: rawState.lastResult ? {
      ...rawState.lastResult,
      playerHand: Array.isArray(rawState.lastResult.playerHand)
        ? rawState.lastResult.playerHand.map((card) => cloneCard(card))
        : [],
      bankerHand: Array.isArray(rawState.lastResult.bankerHand)
        ? rawState.lastResult.bankerHand.map((card) => cloneCard(card))
        : []
    } : null
  };
}

function toClientState(room, state) {
  if (room.gameType === "blackjack") {
    return sanitizeBlackjackForClient(state);
  }

  if (room.gameType === "roulette") {
    return {
      ...state
    };
  }

  if (room.gameType === "craps") {
    return {
      ...state,
      pendingPlacements: (state.pendingPlacements || []).map((placement) => ({ ...placement })),
      activeBets: (state.activeBets || []).map((bet) => ({ ...bet })),
      resultSummary: (state.resultSummary || []).map((entry) => ({ ...entry })),
      recentRolls: (state.recentRolls || []).map((roll) => ({ ...roll }))
    };
  }

  if (room.gameType === "baccarat") {
    return {
      ...state,
      pendingBets: (state.pendingBets || []).map((bet) => ({ ...bet })),
      confirmedBets: (state.confirmedBets || []).map((bet) => ({ ...bet })),
      playerHand: (state.playerHand || []).map((card) => cloneCard(card)),
      bankerHand: (state.bankerHand || []).map((card) => cloneCard(card)),
      resultSummary: (state.resultSummary || []).map((entry) => ({ ...entry })),
      lastResult: state.lastResult ? {
        ...state.lastResult,
        playerHand: (state.lastResult.playerHand || []).map((card) => cloneCard(card)),
        bankerHand: (state.lastResult.bankerHand || []).map((card) => cloneCard(card))
      } : null
    };
  }

  return state;
}

function sanitizeBlackjackForClient(state) {
  const hideDealerHoleCard = state.phase === "playerTurns" && state.dealer.length > 1;
  const dealerCards = state.dealer.map((card, index) => cloneCard(card, hideDealerHoleCard && index > 0));
  const visibleDealerCards = hideDealerHoleCard ? state.dealer.slice(0, 1) : state.dealer;

  const hands = Object.fromEntries(
    Object.entries(state.hands || {}).map(([userId, container]) => [
      userId,
      {
        userId,
        currentHandIndex: container.currentHandIndex ?? 0,
        hands: (container.hands || []).map((hand) => ({
          cards: hand.cards.map((card) => cloneCard(card)),
          wagerParts: hand.wagerParts.map((part) => ({ ...part })),
          bet: hand.bet,
          score: hand.score,
          soft: hand.soft,
          isBlackjack: hand.isBlackjack,
          isSplitHand: hand.isSplitHand,
          hasDoubled: hand.hasDoubled,
          status: hand.status,
          outcome: hand.outcome,
          resultLabel: hand.resultLabel
        }))
      }
    ])
  );

  return {
    game: "blackjack",
    phase: state.phase,
    dealer: dealerCards,
    dealerVisibleScore: visibleDealerCards.length ? scoreBlackjackHand(visibleDealerCards).total : null,
    dealerFinalScore: state.dealer.length ? scoreBlackjackHand(state.dealer).total : null,
    hands,
    turnOrder: [...(state.turnOrder || [])],
    currentTurn: state.currentTurn || null,
    roundId: state.roundId || null,
    lastResult: normalizeBlackjackLastResult(state.lastResult)
  };
}

function createWagerPart(amount, betId, label = "bet") {
  return {
    amount,
    betId,
    label
  };
}

function sumWagerParts(wagerParts = []) {
  return wagerParts.reduce((total, part) => total + (part.amount || 0), 0);
}

function deriveHandStatus({ status, score, isBlackjack, isSplitHand }) {
  if (status === "win" || status === "lose" || status === "push") {
    return status;
  }

  if (status === "folded") {
    return "folded";
  }

  if (score > 21) {
    return "bust";
  }

  if (!isSplitHand && isBlackjack) {
    return "blackjack";
  }

  if (status === "stood") {
    return "stood";
  }

  return "active";
}

function createBlackjackHandState(cards, wagerParts, options = {}) {
  const score = scoreBlackjackHand(cards);
  const totalBet = sumWagerParts(wagerParts);
  const isSplitHand = Boolean(options.isSplitHand);
  const isBlackjack = !isSplitHand && cards.length === 2 && score.total === 21;
  let status = "active";

  if (score.total > 21) {
    status = "bust";
  } else if (isBlackjack) {
    status = "blackjack";
  } else if (options.forceStand || score.total === 21) {
    status = "stood";
  }

  return {
    cards,
    wagerParts,
    bet: totalBet,
    score: score.total,
    soft: score.soft,
    isBlackjack,
    isSplitHand,
    hasDoubled: Boolean(options.hasDoubled),
    status,
    outcome: options.outcome || null,
    resultLabel: options.resultLabel || null
  };
}

function refreshBlackjackHand(hand, options = {}) {
  return createBlackjackHandState(hand.cards, hand.wagerParts, {
    isSplitHand: hand.isSplitHand,
    hasDoubled: options.hasDoubled ?? hand.hasDoubled,
    forceStand: options.forceStand,
    outcome: hand.outcome,
    resultLabel: hand.resultLabel
  });
}

function roomLimits(room) {
  return {
    minBet: Number(room?.minBet) || 0,
    maxBet: Number(room?.maxBet) || 0
  };
}

function drawBlackjackCard(state) {
  if (!state.deck.length) {
    state.deck = createBlackjackDeck();
  }

  return state.deck.pop();
}

function clearBlackjackRoundArtifacts(state, options = {}) {
  state.phase = "waiting";
  state.currentTurn = null;
  state.turnOrder = [];
  state.roundId = null;
  state.deck = [];
  state.dealer = [];
  state.hands = {};

  if (!options.keepLastResult) {
    state.lastResult = null;
  }

  return state;
}

function getPlayableHandIndex(container, startIndex = 0) {
  for (let index = startIndex; index < (container?.hands || []).length; index += 1) {
    if (container.hands[index]?.status === "active") {
      return index;
    }
  }

  return -1;
}

function advanceBlackjackTurn(state) {
  const turnOrder = state.turnOrder || [];

  if (!turnOrder.length) {
    state.currentTurn = null;
    return null;
  }

  const currentOrderIndex = state.currentTurn ? turnOrder.indexOf(state.currentTurn) : -1;

  if (currentOrderIndex >= 0) {
    const currentContainer = state.hands[state.currentTurn];

    if (currentContainer) {
      const nextHandIndex = getPlayableHandIndex(
        currentContainer,
        (currentContainer.currentHandIndex ?? 0) + 1
      );

      if (nextHandIndex !== -1) {
        currentContainer.currentHandIndex = nextHandIndex;
        return state.currentTurn;
      }
    }
  }

  for (let offset = 1; offset <= turnOrder.length; offset += 1) {
    const orderIndex = currentOrderIndex === -1
      ? offset - 1
      : (currentOrderIndex + offset) % turnOrder.length;
    const userId = turnOrder[orderIndex];
    const container = state.hands[userId];

    if (!container) {
      continue;
    }

    const handIndex = getPlayableHandIndex(container, 0);

    if (handIndex !== -1) {
      container.currentHandIndex = handIndex;
      state.currentTurn = userId;
      return userId;
    }
  }

  state.currentTurn = null;
  return null;
}

function getCurrentBlackjackHand(state, userId) {
  const container = state.hands?.[userId];

  if (!container) {
    return null;
  }

  const handIndex = Number.isInteger(container.currentHandIndex) ? container.currentHandIndex : 0;
  return {
    container,
    handIndex,
    hand: container.hands[handIndex] || null
  };
}

function outcomeLabel(outcome) {
  if (outcome === "blackjack") {
    return "Blackjack";
  }

  if (outcome === "win") {
    return "Won";
  }

  if (outcome === "push") {
    return "Push";
  }

  if (outcome === "folded") {
    return "Folded";
  }

  if (outcome === "bust") {
    return "Bust";
  }

  return "Lost";
}

function statePhaseForRoom(room, state) {
  if (room.gameType === "roulette") {
    return state.phase === "openBetting" ? "betting" : "spinning";
  }

  if (room.gameType === "baccarat") {
    return state.phase === "betting" ? "betting" : "active";
  }

  if (room.gameType === "craps") {
    return state.isRolling ? "active" : "waiting";
  }

  return state.phase === "waiting" ? "waiting" : "active";
}

async function persistRoomState(room, state) {
  await repository.saveRoomState(room.id, state, statePhaseForRoom(room, state));
}

async function refundPendingBets(room, userId) {
  if (room.gameType === "baccarat") {
    const state = loadRoomState(room);
    const pendingRefund = (state.pendingBets || [])
      .filter((bet) => bet.userId === userId)
      .reduce((total, bet) => total + bet.amount, 0);
    const activeBets = await repository.listPendingBets(room.id, userId, room.gameType);
    const storedRefund = activeBets.reduce((total, bet) => total + bet.amount, 0);
    const totalRefund = pendingRefund + storedRefund;

    if (totalRefund > 0) {
      await repository.adjustCredits(userId, totalRefund);
    }

    if (activeBets.length) {
      await repository.deletePendingBets(room.id, userId, room.gameType);
    }

    state.pendingBets = (state.pendingBets || []).filter((bet) => bet.userId !== userId);
    state.confirmedBets = (state.confirmedBets || []).filter((bet) => bet.userId !== userId);
    await repository.setPlayerCurrentBet(room.id, userId, 0);
    await persistRoomState(room, state);
    return totalRefund;
  }

  if (room.gameType === "craps") {
    const state = loadRoomState(room);
    const pendingRefund = (state.pendingPlacements || [])
      .filter((placement) => placement.userId === userId)
      .reduce((total, placement) => total + placement.amount, 0);
    const activeBets = await repository.listPendingBets(room.id, userId, room.gameType);
    const activeRefund = activeBets.reduce((total, bet) => total + bet.amount, 0);
    const totalRefund = pendingRefund + activeRefund;

    if (totalRefund > 0) {
      await repository.adjustCredits(userId, totalRefund);
    }

    if (activeBets.length) {
      await repository.deletePendingBets(room.id, userId, room.gameType);
    }

    state.pendingPlacements = (state.pendingPlacements || [])
      .filter((placement) => placement.userId !== userId);
    state.activeBets = (state.activeBets || [])
      .filter((bet) => bet.userId !== userId);
    await repository.setPlayerCurrentBet(room.id, userId, 0);
    await persistRoomState(room, state);
    return totalRefund;
  }

  const pendingBets = await repository.listPendingBets(room.id, userId, room.gameType);

  if (!pendingBets.length) {
    return 0;
  }

  const totalRefund = pendingBets.reduce((total, bet) => total + bet.amount, 0);
  await repository.adjustCredits(userId, totalRefund);
  await repository.deletePendingBets(room.id, userId, room.gameType);
  await repository.setPlayerCurrentBet(room.id, userId, 0);

  if (room.gameType === "roulette") {
    const state = loadRoomState(room);
    state.bets = state.bets.filter((bet) => bet.userId !== userId);
    await persistRoomState(room, state);
  }

  return totalRefund;
}

async function handleBlackjackBet(room, user, amount) {
  const state = loadRoomState(room);

  if (state.phase !== "waiting") {
    throw new Error("Wait for the current blackjack round to end.");
  }

  const membership = await repository.getRoomMembership(room.id, user.id);

  if (!membership || membership.isSpectator) {
    throw new Error("Take a seat before placing a blackjack bet.");
  }

  const limits = roomLimits(room);

  if (amount < limits.minBet || amount > limits.maxBet) {
    throw new Error(`Blackjack bets stay between ${limits.minBet} and ${limits.maxBet} fake credits.`);
  }

  await refundPendingBets(room, user.id);

  const debited = await repository.adjustCredits(user.id, -amount);

  if (!debited) {
    throw new Error("Not enough fake credits for that blackjack bet.");
  }

  await repository.createBet({
    roomId: room.id,
    userId: user.id,
    gameType: "blackjack",
    betType: "hand",
    betValue: "main",
    amount
  });
  await repository.setPlayerCurrentBet(room.id, user.id, amount);

  return {
    message: `${user.username} locked ${amount} fake credits on blackjack.`
  };
}

async function handleBlackjackStart(room) {
  const state = loadRoomState(room);

  if (state.phase !== "waiting") {
    throw new Error("Blackjack is already underway.");
  }

  const seatedPlayers = (await repository.listRoomPlayers(room.id))
    .filter((player) => !player.isSpectator && player.currentBet > 0)
    .sort((left, right) => (left.seatIndex ?? 99) - (right.seatIndex ?? 99));

  if (!seatedPlayers.length) {
    throw new Error("At least one seated player needs a confirmed fake-credit bet.");
  }

  const roundId = await repository.createRound(room.id, "blackjack", "active", {
    playerCount: seatedPlayers.length
  });

  await repository.attachPendingBetsToRound(room.id, "blackjack", roundId);
  const roundBets = await repository.listRoundBets(roundId);
  const deck = createBlackjackDeck();
  const dealer = [deck.pop(), deck.pop()];
  const hands = {};
  const turnOrder = [];

  seatedPlayers.forEach((player) => {
    const baseBet = roundBets.find((bet) => bet.user_id === player.userId);

    if (!baseBet) {
      return;
    }

    const playerCards = [deck.pop(), deck.pop()];
    hands[player.userId] = {
      userId: player.userId,
      currentHandIndex: 0,
      hands: [
        createBlackjackHandState(playerCards, [
          createWagerPart(baseBet.amount, baseBet.id, "main")
        ])
      ]
    };
    turnOrder.push(player.userId);
  });

  const nextState = normalizeBlackjackState({
    game: "blackjack",
    phase: "playerTurns",
    dealer,
    hands,
    turnOrder,
    currentTurn: null,
    deck,
    roundId,
    lastResult: null
  });

  if (!advanceBlackjackTurn(nextState)) {
    nextState.phase = "dealerTurn";
  }

  await persistRoomState(room, nextState);

  return {
    dealerTurnStarted: nextState.phase === "dealerTurn",
    message: nextState.phase === "dealerTurn"
      ? "Blackjack dealt. Dealer is resolving the table."
      : "Blackjack dealt. First player is up."
  };
}

async function handleBlackjackHit(room, userId) {
  const state = loadRoomState(room);

  if (state.phase !== "playerTurns" || state.currentTurn !== userId) {
    throw new Error("It is not your blackjack turn.");
  }

  const current = getCurrentBlackjackHand(state, userId);

  if (!current?.hand || current.hand.status !== "active") {
    throw new Error("There is no active blackjack hand to hit.");
  }

  current.hand.cards.push(drawBlackjackCard(state));
  current.container.hands[current.handIndex] = refreshBlackjackHand(current.hand, {
    forceStand: current.hand.score === 21
  });

  const updatedHand = current.container.hands[current.handIndex];
  let message = `Hand total ${updatedHand.score}.`;
  let dealerTurnStarted = false;

  if (updatedHand.status === "bust") {
    message = `Busted on ${updatedHand.score}.`;
  } else if (updatedHand.score === 21) {
    current.container.hands[current.handIndex] = refreshBlackjackHand(updatedHand, {
      forceStand: true
    });
    message = "Twenty-one locked in.";
  }

  if (current.container.hands[current.handIndex].status !== "active" && !advanceBlackjackTurn(state)) {
    state.phase = "dealerTurn";
    dealerTurnStarted = true;
  }

  await persistRoomState(room, state);

  return {
    dealerTurnStarted,
    message
  };
}

async function handleBlackjackStand(room, userId) {
  const state = loadRoomState(room);

  if (state.phase !== "playerTurns" || state.currentTurn !== userId) {
    throw new Error("It is not your blackjack turn.");
  }

  const current = getCurrentBlackjackHand(state, userId);

  if (!current?.hand || current.hand.status !== "active") {
    throw new Error("There is no active blackjack hand to stand on.");
  }

  current.container.hands[current.handIndex] = refreshBlackjackHand(current.hand, {
    forceStand: true
  });

  let dealerTurnStarted = false;

  if (!advanceBlackjackTurn(state)) {
    state.phase = "dealerTurn";
    dealerTurnStarted = true;
  }

  await persistRoomState(room, state);

  return {
    dealerTurnStarted,
    message: "Hand locked. Waiting on the next move."
  };
}

async function handleBlackjackDouble(room, userId) {
  const state = loadRoomState(room);

  if (state.phase !== "playerTurns" || state.currentTurn !== userId) {
    throw new Error("It is not your blackjack turn.");
  }

  const current = getCurrentBlackjackHand(state, userId);

  if (!current?.hand || current.hand.status !== "active") {
    throw new Error("There is no active blackjack hand to double.");
  }

  if (current.hand.cards.length !== 2 || current.hand.hasDoubled) {
    throw new Error("Double is only available on a fresh two-card hand.");
  }

  const additionalBet = sumWagerParts(current.hand.wagerParts);
  const debited = await repository.adjustCredits(userId, -additionalBet);

  if (!debited) {
    throw new Error("Not enough fake credits to double this blackjack hand.");
  }

  const betId = await repository.createBet({
    roomId: room.id,
    userId,
    gameType: "blackjack",
    roundId: state.roundId,
    betType: "double",
    betValue: "double",
    amount: additionalBet
  });

  await repository.incrementPlayerCurrentBet(room.id, userId, additionalBet);

  current.hand.wagerParts.push(createWagerPart(additionalBet, betId, "double"));
  current.hand.cards.push(drawBlackjackCard(state));
  current.container.hands[current.handIndex] = refreshBlackjackHand(current.hand, {
    hasDoubled: true,
    forceStand: true
  });

  const updatedHand = current.container.hands[current.handIndex];
  let dealerTurnStarted = false;

  if (!advanceBlackjackTurn(state)) {
    state.phase = "dealerTurn";
    dealerTurnStarted = true;
  }

  await persistRoomState(room, state);

  return {
    dealerTurnStarted,
    message: updatedHand.status === "bust"
      ? `Double down busted on ${updatedHand.score}.`
      : `Double down locked at ${updatedHand.score}.`
  };
}

async function handleBlackjackSplit(room, userId) {
  const state = loadRoomState(room);

  if (state.phase !== "playerTurns" || state.currentTurn !== userId) {
    throw new Error("It is not your blackjack turn.");
  }

  const current = getCurrentBlackjackHand(state, userId);

  if (!current?.hand || current.hand.status !== "active") {
    throw new Error("There is no active blackjack hand to split.");
  }

  if (current.hand.cards.length !== 2) {
    throw new Error("Split is only available on a two-card hand.");
  }

  if (current.container.hands.length > 1) {
    throw new Error("This simple school build only allows one split per round.");
  }

  const [firstCard, secondCard] = current.hand.cards;

  if (!firstCard || !secondCard || firstCard.rank !== secondCard.rank) {
    throw new Error("Split needs a matching pair.");
  }

  const splitBetAmount = sumWagerParts(current.hand.wagerParts);
  const debited = await repository.adjustCredits(userId, -splitBetAmount);

  if (!debited) {
    throw new Error("Not enough fake credits to split this hand.");
  }

  const splitBetId = await repository.createBet({
    roomId: room.id,
    userId,
    gameType: "blackjack",
    roundId: state.roundId,
    betType: "split",
    betValue: "split",
    amount: splitBetAmount
  });

  await repository.incrementPlayerCurrentBet(room.id, userId, splitBetAmount);

  const firstHand = createBlackjackHandState(
    [firstCard, drawBlackjackCard(state)],
    current.hand.wagerParts,
    { isSplitHand: true }
  );
  const secondHand = createBlackjackHandState(
    [secondCard, drawBlackjackCard(state)],
    [createWagerPart(splitBetAmount, splitBetId, "split")],
    { isSplitHand: true }
  );

  current.container.hands = [firstHand, secondHand];
  current.container.currentHandIndex = getPlayableHandIndex(current.container, 0);

  let dealerTurnStarted = false;

  if (current.container.currentHandIndex === -1) {
    if (!advanceBlackjackTurn(state)) {
      state.phase = "dealerTurn";
      dealerTurnStarted = true;
    }
  } else {
    state.currentTurn = userId;
  }

  await persistRoomState(room, state);

  return {
    dealerTurnStarted,
    message: "Hand split into two live blackjack hands."
  };
}

async function finishBlackjackDealerTurn(room) {
  const state = loadRoomState(room);

  if (state.phase !== "dealerTurn") {
    return {
      message: "Dealer turn already settled."
    };
  }

  while (state.dealer.length < 2 || scoreBlackjackHand(state.dealer).total < 17) {
    state.dealer.push(drawBlackjackCard(state));
  }

  const dealerScore = scoreBlackjackHand(state.dealer).total;
  const dealerCards = state.dealer.map((card) => cloneCard(card));
  const outcomes = [];

  for (const [userId, container] of Object.entries(state.hands)) {
    for (let handIndex = 0; handIndex < container.hands.length; handIndex += 1) {
      const hand = container.hands[handIndex];
      const totalBet = sumWagerParts(hand.wagerParts);

      if (totalBet <= 0) {
        continue;
      }

      const resolution = resolveBlackjackOutcome({
        bet: totalBet,
        score: hand.score,
        status: hand.status,
        isBlackjack: hand.isBlackjack
      }, state.dealer);

      if (resolution.payout > 0) {
        await repository.adjustCredits(userId, resolution.payout);
      }

      let remainingPayout = resolution.payout;

      for (let index = 0; index < hand.wagerParts.length; index += 1) {
        const part = hand.wagerParts[index];
        const partPayout = index === hand.wagerParts.length - 1
          ? remainingPayout
          : Math.floor((resolution.payout * part.amount) / totalBet);

        remainingPayout -= partPayout;

        if (part.betId) {
          await repository.settleBetById(part.betId, resolution.outcome, partPayout, {
            dealerScore,
            playerScore: hand.score,
            handIndex,
            totalBet,
            outcome: resolution.outcome
          });
        }
      }

      container.hands[handIndex] = {
        ...hand,
        status: resolution.outcome,
        outcome: resolution.outcome,
        resultLabel: outcomeLabel(resolution.outcome),
        bet: totalBet
      };

      outcomes.push({
        userId,
        handIndex,
        outcome: resolution.outcome,
        payout: resolution.payout,
        totalBet,
        playerScore: hand.score
      });
    }
  }

  if (state.roundId) {
    await repository.finishRound(state.roundId, "settled", {
      dealerScore,
      outcomes
    }, {
      dealerCards
    });
  }

  await repository.resetRoomPlayerBets(room.id);
  state.lastResult = {
    dealerScore,
    dealerCards,
    outcomes
  };
  clearBlackjackRoundArtifacts(state, { keepLastResult: true });

  await persistRoomState(room, state);

  return {
    message: `Dealer settled the round at ${dealerScore}.`
  };
}

async function forfeitBlackjackHands(room, userId) {
  const state = loadRoomState(room);
  const container = state.hands[userId];

  if (!container) {
    return [];
  }

  for (let handIndex = 0; handIndex < container.hands.length; handIndex += 1) {
    const hand = container.hands[handIndex];

    for (const part of hand.wagerParts) {
      if (part.betId) {
        await repository.settleBetById(part.betId, "lose", 0, {
          forfeit: true,
          handIndex
        });
      }
    }
  }

  delete state.hands[userId];
  state.turnOrder = state.turnOrder.filter((entry) => entry !== userId);

  if (state.phase === "playerTurns" && state.currentTurn === userId) {
    if (!advanceBlackjackTurn(state)) {
      state.phase = "dealerTurn";
      await finishBlackjackDealerTurn({
        ...room,
        currentState: state
      });
      return ["Their unfinished blackjack hand was forfeited."];
    }
  }

  if (!state.turnOrder.length) {
    if (state.roundId) {
      await repository.finishRound(state.roundId, "abandoned", {
        reason: "All blackjack hands forfeited."
      });
    }

    clearBlackjackRoundArtifacts(state, { keepLastResult: false });
  }

  await persistRoomState(room, state);
  return ["Their unfinished blackjack hand was forfeited."];
}

async function handlePlayerDeparture(room, userId) {
  if (room.gameType === "blackjack") {
    const state = loadRoomState(room);

    if (state.phase === "waiting") {
      const refunded = await refundPendingBets(room, userId);
      return refunded > 0 ? [`Pending blackjack bet refunded: ${refunded} fake credits.`] : [];
    }

    return forfeitBlackjackHands(room, userId);
  }

  if (room.gameType === "roulette") {
    return handleRouletteDeparture(room, userId);
  }

  if (room.gameType === "craps") {
    return handleCrapsDeparture(room, userId);
  }

  if (room.gameType === "baccarat") {
    return handleBaccaratDeparture(room, userId);
  }

  return [];
}

function nextBaccaratPhaseEndsAt(phase, now = Date.now()) {
  return now + (BACCARAT_PHASE_MS[phase] || 0);
}

function createBaccaratPlacementId() {
  return `bp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cloneBaccaratZone(zone) {
  return {
    zoneKey: zone.key,
    zoneType: zone.kind,
    zoneLabel: zone.label
  };
}

function createBaccaratPlacement(user, zone, amount) {
  return {
    placementId: createBaccaratPlacementId(),
    userId: user.id,
    username: user.username,
    amount,
    ...cloneBaccaratZone(zone),
    createdAt: Date.now()
  };
}

function baccaratPendingPlacements(state, userId) {
  return (state.pendingBets || []).filter((bet) => bet.userId === userId);
}

function baccaratConfirmedPlacements(state, userId) {
  return (state.confirmedBets || []).filter((bet) => bet.userId === userId);
}

function baccaratPendingTotal(state, userId) {
  return baccaratPendingPlacements(state, userId)
    .reduce((total, bet) => total + bet.amount, 0);
}

function baccaratConfirmedTotal(state, userId) {
  return baccaratConfirmedPlacements(state, userId)
    .reduce((total, bet) => total + bet.amount, 0);
}

function baccaratExposureTotal(state, userId) {
  return baccaratPendingTotal(state, userId) + baccaratConfirmedTotal(state, userId);
}

async function syncBaccaratPlayerDisplayBet(roomId, userId, state) {
  await repository.setPlayerCurrentBet(roomId, userId, baccaratExposureTotal(state, userId));
}

async function syncAllBaccaratPlayerDisplayBets(roomId, state) {
  const players = await repository.listRoomPlayers(roomId);

  for (const player of players) {
    await repository.setPlayerCurrentBet(roomId, player.userId, baccaratExposureTotal(state, player.userId));
  }
}

function aggregateBaccaratSummary(summaryByUser, bet, resolution, usernameFallback = "Player") {
  const entry = summaryByUser.get(bet.userId) || {
    userId: bet.userId,
    username: bet.username || usernameFallback,
    totalBet: 0,
    payout: 0,
    winningZones: [],
    losingZones: [],
    pushZones: []
  };

  entry.totalBet += bet.amount;
  entry.payout += resolution.payout;

  const zoneKey = bet.zoneKey || bet.betValue || bet.bet_value;
  const bucket = resolution.outcome === "win"
    ? entry.winningZones
    : resolution.outcome === "push"
      ? entry.pushZones
      : entry.losingZones;

  if (zoneKey && !bucket.includes(zoneKey)) {
    bucket.push(zoneKey);
  }

  summaryByUser.set(bet.userId, entry);
}

async function openBaccaratBetting(room) {
  const state = loadRoomState(room);
  state.phase = "betting";
  state.phaseEndsAt = nextBaccaratPhaseEndsAt("betting");
  state.pendingBets = [];
  state.confirmedBets = [];
  state.playerHand = [];
  state.bankerHand = [];
  state.playerTotal = null;
  state.bankerTotal = null;
  state.outcome = null;
  state.natural = false;
  state.resultSummary = [];
  state.roundId = null;
  state.cycleNumber = (state.cycleNumber || 0) + 1;
  await repository.resetRoomPlayerBets(room.id);
  await persistRoomState(room, state);

  return {
    message: "The baccarat salon opens for wagers. Place chips on Player, Banker, or Tie."
  };
}

async function handleBaccaratPlaceChip(room, user, zoneKey, amount) {
  const state = loadRoomState(room);

  if (state.phase !== "betting") {
    throw new Error("Baccarat betting is closed for this round.");
  }

  const membership = await repository.getRoomMembership(room.id, user.id);

  if (!membership || membership.isSpectator) {
    throw new Error("Take a seat before placing a baccarat bet.");
  }

  const zone = getBaccaratBetZone(zoneKey);

  if (!zone) {
    throw new Error("That baccarat betting area is not valid.");
  }

  const limits = roomLimits(room);

  if (amount < limits.minBet || amount > limits.maxBet) {
    throw new Error(`Baccarat chips stay between ${limits.minBet} and ${limits.maxBet} fake credits.`);
  }

  const pendingTotal = baccaratPendingTotal(state, user.id);
  const totalExposure = baccaratExposureTotal(state, user.id);
  const availableCredits = membership.credits - pendingTotal;

  if (availableCredits < amount) {
    throw new Error("Not enough fake credits left for that chip.");
  }

  if (totalExposure + amount > limits.maxBet) {
    throw new Error(`Keep your baccarat total at ${limits.maxBet} fake credits or less for the round.`);
  }

  state.pendingBets.push(createBaccaratPlacement(user, zone, amount));
  await syncBaccaratPlayerDisplayBet(room.id, user.id, state);
  await persistRoomState(room, state);

  return {
    message: `${user.username} staged ${amount} fake credits on ${zone.label}.`
  };
}

async function handleBaccaratMoveChip(room, userId, placementId, zoneKey) {
  const state = loadRoomState(room);

  if (state.phase !== "betting") {
    throw new Error("Baccarat betting is closed for this round.");
  }

  const placement = (state.pendingBets || []).find(
    (entry) => entry.placementId === placementId && entry.userId === userId
  );

  if (!placement) {
    throw new Error("That chip is already confirmed or gone.");
  }

  const zone = getBaccaratBetZone(zoneKey);

  if (!zone) {
    throw new Error("That baccarat betting area is not valid.");
  }

  Object.assign(placement, cloneBaccaratZone(zone));
  await persistRoomState(room, state);

  return {
    message: "Chip moved to a new baccarat betting area."
  };
}

async function handleBaccaratRemoveChip(room, userId, placementId) {
  const state = loadRoomState(room);

  if (state.phase !== "betting") {
    throw new Error("Baccarat betting is closed for this round.");
  }

  const index = (state.pendingBets || []).findIndex(
    (entry) => entry.placementId === placementId && entry.userId === userId
  );

  if (index === -1) {
    throw new Error("That chip is already confirmed or gone.");
  }

  state.pendingBets.splice(index, 1);
  await syncBaccaratPlayerDisplayBet(room.id, userId, state);
  await persistRoomState(room, state);

  return {
    message: "Removed a staged baccarat chip."
  };
}

async function handleBaccaratClearPending(room, userId) {
  const state = loadRoomState(room);

  if (state.phase !== "betting") {
    throw new Error("Baccarat betting is closed for this round.");
  }

  state.pendingBets = (state.pendingBets || []).filter((bet) => bet.userId !== userId);
  await syncBaccaratPlayerDisplayBet(room.id, userId, state);
  await persistRoomState(room, state);

  return {
    message: "Cleared your staged baccarat chips."
  };
}

async function handleBaccaratConfirmBets(room, user) {
  const state = loadRoomState(room);

  if (state.phase !== "betting") {
    throw new Error("Baccarat betting is closed for this round.");
  }

  const membership = await repository.getRoomMembership(room.id, user.id);

  if (!membership || membership.isSpectator) {
    throw new Error("Take a seat before confirming baccarat bets.");
  }

  const placements = baccaratPendingPlacements(state, user.id);

  if (!placements.length) {
    throw new Error("Place at least one baccarat chip before confirming.");
  }

  const total = placements.reduce((sum, placement) => sum + placement.amount, 0);
  const debited = await repository.adjustCredits(user.id, -total);

  if (!debited) {
    throw new Error("Not enough fake credits to lock those baccarat bets.");
  }

  for (const placement of placements) {
    const betId = await repository.createBet({
      roomId: room.id,
      userId: user.id,
      gameType: "baccarat",
      betType: placement.zoneType,
      betValue: placement.zoneKey,
      amount: placement.amount
    });

    state.confirmedBets.push({
      ...placement,
      betId,
      confirmedAt: Date.now()
    });
  }

  state.pendingBets = (state.pendingBets || []).filter((bet) => bet.userId !== user.id);
  await syncBaccaratPlayerDisplayBet(room.id, user.id, state);
  await persistRoomState(room, state);

  return {
    message: `${user.username} locked ${total} fake credits into the baccarat salon.`
  };
}

async function lockBaccaratBets(room) {
  const state = loadRoomState(room);

  if (state.phase !== "betting") {
    throw new Error("Baccarat betting is already closed.");
  }

  const roundId = await repository.createRound(room.id, "baccarat", "locked", {
    betCount: state.confirmedBets.length,
    cycleNumber: state.cycleNumber
  });

  await repository.attachPendingBetsToRound(room.id, "baccarat", roundId);
  state.phase = "locked";
  state.phaseEndsAt = nextBaccaratPhaseEndsAt("locked");
  state.roundId = roundId;
  state.pendingBets = [];
  await syncAllBaccaratPlayerDisplayBets(room.id, state);
  await persistRoomState(room, state);

  return {
    message: state.confirmedBets.length
      ? `No more bets. The salon closed with ${state.confirmedBets.length} locked Baccarat wagers.`
      : "No more bets. The Baccarat table closed with no confirmed action."
  };
}

async function startBaccaratDeal(room) {
  const state = loadRoomState(room);

  if (state.phase !== "locked") {
    throw new Error("Baccarat is not ready to deal yet.");
  }

  const result = resolveBaccaratRound();
  state.phase = "dealing";
  state.phaseEndsAt = nextBaccaratPhaseEndsAt("dealing");
  state.playerHand = result.playerHand.map((card) => cloneCard(card));
  state.bankerHand = result.bankerHand.map((card) => cloneCard(card));
  state.playerTotal = result.playerTotal;
  state.bankerTotal = result.bankerTotal;
  state.outcome = result.outcome;
  state.natural = result.natural;
  state.resultSummary = [];
  await persistRoomState(room, state);

  return {
    message: result.natural
      ? "Natural on the table. The opening Baccarat cards decide the hand immediately."
      : "Cards are on the felt. The Baccarat draw rules are resolving."
  };
}

async function finishBaccaratRound(room) {
  const state = loadRoomState(room);

  if (state.phase !== "dealing") {
    return {
      message: "Baccarat round already settled.",
      resultSummary: []
    };
  }

  const bets = state.roundId ? await repository.listRoundBets(state.roundId) : [];
  const summaryByUser = new Map();

  for (const bet of bets) {
    const resolution = resolveBaccaratBet(state.outcome, bet);

    await repository.settleBetById(bet.id, resolution.outcome, resolution.payout, {
      outcome: state.outcome,
      playerTotal: state.playerTotal,
      bankerTotal: state.bankerTotal,
      playerHand: state.playerHand,
      bankerHand: state.bankerHand,
      natural: state.natural
    });

    if (resolution.payout > 0) {
      await repository.adjustCredits(bet.user_id, resolution.payout);
    }

    const sample = state.confirmedBets.find((entry) => entry.userId === bet.user_id);
    aggregateBaccaratSummary(summaryByUser, {
      userId: bet.user_id,
      username: sample?.username || "Player",
      amount: bet.amount
    }, resolution, sample?.username || "Player");
  }

  const resultSummary = Array.from(summaryByUser.values()).map((entry) => ({
    ...entry,
    net: entry.payout - entry.totalBet,
    outcome: entry.payout > entry.totalBet ? "win" : (entry.payout === entry.totalBet ? "push" : "lose")
  }));

  if (state.roundId) {
    await repository.finishRound(state.roundId, "settled", {
      outcome: state.outcome,
      playerTotal: state.playerTotal,
      bankerTotal: state.bankerTotal
    }, {
      playerHand: state.playerHand,
      bankerHand: state.bankerHand,
      natural: state.natural,
      resultSummary
    });
  }

  state.phase = "result";
  state.phaseEndsAt = nextBaccaratPhaseEndsAt("result");
  state.resultSummary = resultSummary;
  state.lastResult = {
    outcome: state.outcome,
    playerTotal: state.playerTotal,
    bankerTotal: state.bankerTotal,
    playerHand: state.playerHand.map((card) => cloneCard(card)),
    bankerHand: state.bankerHand.map((card) => cloneCard(card)),
    natural: state.natural
  };
  state.confirmedBets = [];
  await syncAllBaccaratPlayerDisplayBets(room.id, state);
  await persistRoomState(room, state);

  return {
    message: state.outcome === "tie"
      ? `Tie on the table. Baccarat settles ${state.playerTotal}-${state.bankerTotal}.`
      : `${state.outcome === "player" ? "Player" : "Banker"} wins ${state.playerTotal}-${state.bankerTotal} on the Baccarat felt.`,
    resultSummary
  };
}

async function resetBaccaratRound(room) {
  const state = loadRoomState(room);
  state.phase = "reset";
  state.phaseEndsAt = nextBaccaratPhaseEndsAt("reset");
  state.pendingBets = [];
  state.confirmedBets = [];
  state.resultSummary = [];
  state.roundId = null;
  await repository.resetRoomPlayerBets(room.id);
  await persistRoomState(room, state);

  return {
    message: "The salon resets for the next Baccarat round."
  };
}

async function handleBaccaratDeparture(room, userId) {
  const state = loadRoomState(room);
  const pendingCount = baccaratPendingPlacements(state, userId).length;
  const confirmedCount = baccaratConfirmedPlacements(state, userId).length;

  if (!pendingCount && !confirmedCount) {
    return [];
  }

  if (state.phase === "betting") {
    const refunded = await refundPendingBets(room, userId);
    const messages = [];

    if (pendingCount) {
      messages.push("Staged baccarat chips were cleared.");
    }

    if (confirmedCount) {
      messages.push(`Confirmed baccarat bets were refunded: ${refunded} fake credits.`);
    }

    return messages;
  }

  state.pendingBets = (state.pendingBets || []).filter((bet) => bet.userId !== userId);
  await persistRoomState(room, state);
  return confirmedCount
    ? ["Locked baccarat bets will settle with the current round."]
    : ["Staged baccarat chips were cleared."];
}

function nextRoulettePhaseEndsAt(phase, now = Date.now()) {
  return now + (ROULETTE_PHASE_MS[phase] || 0);
}

function createRoulettePlacementId() {
  return `rp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cloneRouletteZone(zone) {
  return {
    zoneKey: zone.key,
    zoneType: zone.kind,
    zoneLabel: zone.label,
    coveredNumbers: [...zone.coveredNumbers],
    payoutOdds: zone.payoutOdds
  };
}

function rouletteUserPlacements(state, userId, locked = null) {
  return (state.placements || []).filter((placement) => {
    if (placement.userId !== userId) {
      return false;
    }

    if (locked === null) {
      return true;
    }

    return Boolean(placement.locked) === locked;
  });
}

function rouletteUserPlacementTotal(state, userId, locked = null) {
  return rouletteUserPlacements(state, userId, locked)
    .reduce((total, placement) => total + placement.amount, 0);
}

function syncRouletteLockedBets(state) {
  state.lockedBets = (state.placements || [])
    .filter((placement) => placement.locked)
    .map((placement) => ({ ...placement }));
}

async function syncRoulettePlayerDisplayBet(roomId, userId, state) {
  await repository.setPlayerCurrentBet(roomId, userId, rouletteUserPlacementTotal(state, userId));
}

function createRoulettePlacement(user, zone, amount) {
  return {
    placementId: createRoulettePlacementId(),
    userId: user.id,
    username: user.username,
    amount,
    ...cloneRouletteZone(zone),
    locked: false,
    betId: null,
    placedAt: Date.now()
  };
}

async function commitRoulettePlacementsForUser(room, user, state) {
  const unlockedPlacements = rouletteUserPlacements(state, user.id, false);

  if (!unlockedPlacements.length) {
    return {
      lockedCount: 0,
      total: 0,
      failed: false
    };
  }

  const membership = await repository.getRoomMembership(room.id, user.id);

  if (!membership || membership.isSpectator) {
    state.placements = state.placements.filter((placement) => placement.userId !== user.id || placement.locked);
    syncRouletteLockedBets(state);
    return {
      lockedCount: 0,
      total: 0,
      failed: true,
      message: `${user.username} is no longer seated. Unready roulette chips were cleared.`
    };
  }

  const total = unlockedPlacements.reduce((sum, placement) => sum + placement.amount, 0);
  const debited = await repository.adjustCredits(user.id, -total);

  if (!debited) {
    state.placements = state.placements.filter((placement) => placement.userId !== user.id || placement.locked);
    syncRouletteLockedBets(state);
    await repository.setPlayerCurrentBet(room.id, user.id, rouletteUserPlacementTotal(state, user.id));
    return {
      lockedCount: 0,
      total,
      failed: true,
      message: `${user.username} ran short on fake credits. Their unconfirmed roulette chips were cleared.`
    };
  }

  for (const placement of unlockedPlacements) {
    const betId = await repository.createBet({
      roomId: room.id,
      userId: user.id,
      gameType: "roulette",
      betType: placement.zoneType,
      betValue: placement.zoneKey,
      amount: placement.amount
    });

    placement.betId = betId;
    placement.locked = true;
  }

  state.lockedPlayers = Array.from(new Set([...(state.lockedPlayers || []), user.id]));
  syncRouletteLockedBets(state);
  await syncRoulettePlayerDisplayBet(room.id, user.id, state);

  return {
    lockedCount: unlockedPlacements.length,
    total,
    failed: false
  };
}

async function openRouletteBetting(room) {
  const state = loadRoomState(room);
  state.phase = "openBetting";
  state.phaseEndsAt = nextRoulettePhaseEndsAt("openBetting");
  state.placements = [];
  state.readyPlayers = [];
  state.lockedPlayers = [];
  state.lockedBets = [];
  state.roundId = null;
  state.resultSummary = [];
  state.cycleNumber = (state.cycleNumber || 0) + 1;

  await repository.resetRoomPlayerBets(room.id);
  await persistRoomState(room, state);

  return {
    message: "Roulette betting is open. Drag chips onto the felt and press READY to lock them."
  };
}

async function handleRoulettePlaceChip(room, user, zoneKey, amount) {
  const state = loadRoomState(room);

  if (state.phase !== "openBetting") {
    throw new Error("Roulette betting is closed for this spin.");
  }

  const membership = await repository.getRoomMembership(room.id, user.id);

  if (!membership || membership.isSpectator) {
    throw new Error("Take a seat before placing a roulette bet.");
  }

  const limits = roomLimits(room);

  if ((state.readyPlayers || []).includes(user.id)) {
    throw new Error("Your roulette bets are already locked for this round.");
  }

  const zone = getRouletteZone(zoneKey);

  if (!zone) {
    throw new Error("That roulette spot is not valid.");
  }

  if (amount < limits.minBet || amount > limits.maxBet) {
    throw new Error(`Roulette chips stay between ${limits.minBet} and ${limits.maxBet} fake credits.`);
  }

  const currentTotal = rouletteUserPlacementTotal(state, user.id);
  const availableCredits = membership.credits - currentTotal;

  if (availableCredits < amount) {
    throw new Error("Not enough fake credits left for that chip.");
  }

  if (currentTotal + amount > limits.maxBet) {
    throw new Error(`Keep your roulette total at ${limits.maxBet} fake credits or less per round.`);
  }

  state.placements.push(createRoulettePlacement(user, zone, amount));
  syncRouletteLockedBets(state);

  await syncRoulettePlayerDisplayBet(room.id, user.id, state);
  await persistRoomState(room, state);

  return {
    message: `${user.username} staged ${amount} fake credits on ${zone.label}.`
  };
}

async function handleRouletteMoveChip(room, userId, placementId, zoneKey) {
  const state = loadRoomState(room);

  if (state.phase !== "openBetting") {
    throw new Error("Roulette betting is closed for this spin.");
  }

  if ((state.readyPlayers || []).includes(userId)) {
    throw new Error("Your roulette bets are already locked for this round.");
  }

  const placement = (state.placements || []).find(
    (entry) => entry.placementId === placementId && entry.userId === userId
  );

  if (!placement || placement.locked) {
    throw new Error("That chip can no longer be moved.");
  }

  const zone = getRouletteZone(zoneKey);

  if (!zone) {
    throw new Error("That roulette spot is not valid.");
  }

  Object.assign(placement, cloneRouletteZone(zone));
  await persistRoomState(room, state);

  return {
    message: "Chip moved to a new roulette spot."
  };
}

async function handleRouletteRemoveChip(room, userId, placementId) {
  const state = loadRoomState(room);

  if (state.phase !== "openBetting") {
    throw new Error("Roulette betting is closed for this spin.");
  }

  if ((state.readyPlayers || []).includes(userId)) {
    throw new Error("Your roulette bets are already locked for this round.");
  }

  const index = (state.placements || []).findIndex(
    (entry) => entry.placementId === placementId && entry.userId === userId && !entry.locked
  );

  if (index === -1) {
    throw new Error("That chip is already locked or gone.");
  }

  state.placements.splice(index, 1);
  syncRouletteLockedBets(state);
  await syncRoulettePlayerDisplayBet(room.id, userId, state);
  await persistRoomState(room, state);

  return {
    message: "Removed a roulette chip from the felt."
  };
}

async function handleRouletteClearChips(room, userId) {
  const state = loadRoomState(room);

  if (state.phase !== "openBetting") {
    throw new Error("Roulette betting is closed for this spin.");
  }

  if ((state.readyPlayers || []).includes(userId)) {
    throw new Error("Your roulette bets are already locked for this round.");
  }

  state.placements = state.placements.filter(
    (placement) => placement.userId !== userId || placement.locked
  );
  syncRouletteLockedBets(state);
  await repository.setPlayerCurrentBet(room.id, userId, rouletteUserPlacementTotal(state, userId));
  await persistRoomState(room, state);

  return {
    message: "Cleared your open roulette chips."
  };
}

async function handleRouletteReady(room, user) {
  const state = loadRoomState(room);

  if (state.phase !== "openBetting") {
    throw new Error("Roulette betting is already closed for this round.");
  }

  if ((state.readyPlayers || []).includes(user.id)) {
    throw new Error("You are already ready for the next spin.");
  }

  const placements = rouletteUserPlacements(state, user.id, false);

  if (!placements.length) {
    throw new Error("Place at least one roulette chip before pressing READY.");
  }

  const commit = await commitRoulettePlacementsForUser(room, user, state);

  if (commit.failed) {
    await persistRoomState(room, state);
    throw new Error(commit.message || "Could not lock your roulette bets.");
  }

  state.readyPlayers = Array.from(new Set([...(state.readyPlayers || []), user.id]));
  syncRouletteLockedBets(state);
  await persistRoomState(room, state);

  return {
    message: `${user.username} is ready with ${commit.total} fake credits locked on the wheel.`
  };
}

async function lockRouletteBets(room) {
  const state = loadRoomState(room);

  if (state.phase !== "openBetting") {
    throw new Error("Roulette betting is already closed.");
  }

  const remainingUsers = Array.from(new Set(
    (state.placements || [])
      .filter((placement) => !placement.locked)
      .map((placement) => placement.userId)
  ));
  const messages = [];

  for (const userId of remainingUsers) {
    const sample = state.placements.find((placement) => placement.userId === userId);

    if (!sample) {
      continue;
    }

    const commit = await commitRoulettePlacementsForUser(room, {
      id: userId,
      username: sample.username
    }, state);

    if (commit.message) {
      messages.push(commit.message);
    }
  }

  const roundId = await repository.createRound(room.id, "roulette", "locked", {
    betCount: state.lockedBets.length,
    cycleNumber: state.cycleNumber
  });

  await repository.attachPendingBetsToRound(room.id, "roulette", roundId);

  state.phase = "locked";
  state.phaseEndsAt = nextRoulettePhaseEndsAt("locked");
  state.roundId = roundId;
  state.lockedPlayers = Array.from(new Set(state.lockedBets.map((bet) => bet.userId)));
  await persistRoomState(room, state);

  return {
    message: state.lockedBets.length
      ? `Betting closed with ${state.lockedBets.length} locked roulette chips.`
      : "Betting closed. No chips were locked this round.",
    messages
  };
}

async function startRouletteSpin(room) {
  const state = loadRoomState(room);

  if (state.phase !== "locked") {
    throw new Error("Roulette is not ready to spin yet.");
  }

  state.phase = "spinning";
  state.phaseEndsAt = nextRoulettePhaseEndsAt("spinning");
  await persistRoomState(room, state);

  return {
    message: state.lockedBets.length
      ? "The roulette wheel is spinning with locked bets."
      : "The roulette wheel is spinning."
  };
}

async function finishRouletteSpin(room) {
  const state = loadRoomState(room);

  if (state.phase !== "spinning") {
    return {
      message: "Roulette spin already settled."
    };
  }

  const result = spinRouletteWheel();
  const bets = state.roundId ? await repository.listRoundBets(state.roundId) : [];
  const summaryByUser = new Map();

  for (const bet of bets) {
    const resolution = resolveRouletteBet(result, bet);

    await repository.settleBetById(bet.id, resolution.outcome, resolution.payout, {
      result,
      zoneKey: bet.bet_value
    });

    if (resolution.payout > 0) {
      await repository.adjustCredits(bet.user_id, resolution.payout);
    }

    const entry = summaryByUser.get(bet.user_id) || {
      userId: bet.user_id,
      username: (state.lockedBets.find((placement) => placement.userId === bet.user_id) || {}).username || "Player",
      totalBet: 0,
      payout: 0
    };
    entry.totalBet += bet.amount;
    entry.payout += resolution.payout;
    summaryByUser.set(bet.user_id, entry);
  }

  const resultSummary = Array.from(summaryByUser.values()).map((entry) => ({
    ...entry,
    net: entry.payout - entry.totalBet,
    outcome: entry.payout > entry.totalBet ? "win" : (entry.payout === entry.totalBet ? "push" : "lose")
  }));

  if (state.roundId) {
    await repository.finishRound(state.roundId, "settled", result, {
      result,
      resultSummary
    });
  }

  state.phase = "result";
  state.phaseEndsAt = nextRoulettePhaseEndsAt("result");
  state.lastResult = result;
  state.recentResults = [result, ...(state.recentResults || [])].slice(0, 10);
  state.resultSummary = resultSummary;
  await persistRoomState(room, state);

  return {
    message: `Roulette landed on ${result.number} ${result.color}.`,
    resultSummary
  };
}

async function resetRouletteRound(room) {
  const state = loadRoomState(room);
  state.phase = "reset";
  state.phaseEndsAt = nextRoulettePhaseEndsAt("reset");
  state.placements = [];
  state.readyPlayers = [];
  state.lockedPlayers = [];
  state.lockedBets = [];
  state.roundId = null;
  state.resultSummary = [];
  await repository.resetRoomPlayerBets(room.id);
  await persistRoomState(room, state);

  return {
    message: "Clearing the roulette felt for the next betting window."
  };
}

async function handleRouletteDeparture(room, userId) {
  const state = loadRoomState(room);
  const unlockedCount = rouletteUserPlacements(state, userId, false).length;
  const lockedCount = rouletteUserPlacements(state, userId, true).length;

  if (!unlockedCount && !lockedCount) {
    return [];
  }

  if (unlockedCount) {
    state.placements = state.placements.filter(
      (placement) => placement.userId !== userId || placement.locked
    );
  }

  if (!lockedCount) {
    state.readyPlayers = (state.readyPlayers || []).filter((entry) => entry !== userId);
  }

  syncRouletteLockedBets(state);
  await persistRoomState(room, state);

  const messages = [];

  if (unlockedCount) {
    messages.push("Unconfirmed roulette chips were cleared off the felt.");
  }

  if (lockedCount) {
    messages.push("Locked roulette bets will stay on the board for the next spin.");
  }

  return messages;
}

function createCrapsPlacementId() {
  return `cp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cloneCrapsZone(zone) {
  return {
    zoneKey: zone.key,
    zoneType: zone.kind,
    zoneLabel: zone.label
  };
}

function createCrapsPlacement(user, zone, amount) {
  return {
    placementId: createCrapsPlacementId(),
    userId: user.id,
    username: user.username,
    amount,
    ...cloneCrapsZone(zone),
    createdAt: Date.now()
  };
}

function crapsPendingPlacements(state, userId) {
  return (state.pendingPlacements || []).filter((placement) => placement.userId === userId);
}

function crapsActiveBets(state, userId) {
  return (state.activeBets || []).filter((bet) => bet.userId === userId);
}

function crapsPendingTotal(state, userId) {
  return crapsPendingPlacements(state, userId)
    .reduce((total, placement) => total + placement.amount, 0);
}

function crapsActiveTotal(state, userId) {
  return crapsActiveBets(state, userId)
    .reduce((total, bet) => total + bet.amount, 0);
}

function crapsExposureTotal(state, userId) {
  return crapsPendingTotal(state, userId) + crapsActiveTotal(state, userId);
}

async function syncCrapsPlayerDisplayBet(roomId, userId, state) {
  await repository.setPlayerCurrentBet(roomId, userId, crapsExposureTotal(state, userId));
}

async function syncAllCrapsPlayerDisplayBets(roomId, state) {
  const players = await repository.listRoomPlayers(roomId);

  for (const player of players) {
    await repository.setPlayerCurrentBet(roomId, player.userId, crapsExposureTotal(state, player.userId));
  }
}

function aggregateCrapsSummary(summaryByUser, bet, resolution, usernameFallback = "Player") {
  const entry = summaryByUser.get(bet.userId) || {
    userId: bet.userId,
    username: bet.username || usernameFallback,
    totalBet: 0,
    payout: 0
  };

  entry.totalBet += bet.amount;
  entry.payout += resolution.payout;
  summaryByUser.set(bet.userId, entry);
}

function pointCopy(total) {
  return total ? `Point ${total}` : "Off";
}

async function handleCrapsPlaceChip(room, user, zoneKey, amount) {
  const state = loadRoomState(room);

  if (state.isRolling) {
    throw new Error("Wait for the live dice roll to finish.");
  }

  const membership = await repository.getRoomMembership(room.id, user.id);

  if (!membership || membership.isSpectator) {
    throw new Error("Take a seat before placing a craps bet.");
  }

  const zone = getCrapsBetZone(zoneKey);

  if (!zone) {
    throw new Error("That craps betting spot is not available.");
  }

  const limits = roomLimits(room);

  if (amount < limits.minBet || amount > limits.maxBet) {
    throw new Error(`Craps chips stay between ${limits.minBet} and ${limits.maxBet} fake credits.`);
  }

  const pendingTotal = crapsPendingTotal(state, user.id);
  const totalExposure = crapsExposureTotal(state, user.id);
  const availableCredits = membership.credits - pendingTotal;

  if (availableCredits < amount) {
    throw new Error("Not enough fake credits left for that chip.");
  }

  if (totalExposure + amount > limits.maxBet) {
    throw new Error(`Keep your total craps exposure at ${limits.maxBet} fake credits or less.`);
  }

  state.pendingPlacements.push(createCrapsPlacement(user, zone, amount));
  await syncCrapsPlayerDisplayBet(room.id, user.id, state);
  await persistRoomState(room, state);

  return {
    message: `${user.username} staged ${amount} fake credits on ${zone.label}.`
  };
}

async function handleCrapsMoveChip(room, userId, placementId, zoneKey) {
  const state = loadRoomState(room);

  if (state.isRolling) {
    throw new Error("Wait for the live dice roll to finish.");
  }

  const placement = (state.pendingPlacements || []).find(
    (entry) => entry.placementId === placementId && entry.userId === userId
  );

  if (!placement) {
    throw new Error("That chip is gone or already confirmed.");
  }

  const zone = getCrapsBetZone(zoneKey);

  if (!zone) {
    throw new Error("That craps betting spot is not available.");
  }

  Object.assign(placement, cloneCrapsZone(zone));
  await persistRoomState(room, state);

  return {
    message: "Chip moved to a new craps bet."
  };
}

async function handleCrapsRemoveChip(room, userId, placementId) {
  const state = loadRoomState(room);

  if (state.isRolling) {
    throw new Error("Wait for the live dice roll to finish.");
  }

  const index = (state.pendingPlacements || []).findIndex(
    (entry) => entry.placementId === placementId && entry.userId === userId
  );

  if (index === -1) {
    throw new Error("That chip is already locked or gone.");
  }

  state.pendingPlacements.splice(index, 1);
  await syncCrapsPlayerDisplayBet(room.id, userId, state);
  await persistRoomState(room, state);

  return {
    message: "Removed a staged craps chip."
  };
}

async function handleCrapsClearPending(room, userId) {
  const state = loadRoomState(room);

  if (state.isRolling) {
    throw new Error("Wait for the live dice roll to finish.");
  }

  state.pendingPlacements = (state.pendingPlacements || []).filter(
    (placement) => placement.userId !== userId
  );
  await syncCrapsPlayerDisplayBet(room.id, userId, state);
  await persistRoomState(room, state);

  return {
    message: "Cleared your staged craps chips."
  };
}

async function handleCrapsConfirmBets(room, user) {
  const state = loadRoomState(room);

  if (state.isRolling) {
    throw new Error("Wait for the live dice roll to finish.");
  }

  const membership = await repository.getRoomMembership(room.id, user.id);

  if (!membership || membership.isSpectator) {
    throw new Error("Take a seat before confirming craps bets.");
  }

  const placements = crapsPendingPlacements(state, user.id);

  if (!placements.length) {
    throw new Error("Drag at least one chip onto the craps felt first.");
  }

  const total = placements.reduce((sum, placement) => sum + placement.amount, 0);
  const debited = await repository.adjustCredits(user.id, -total);

  if (!debited) {
    throw new Error("Not enough fake credits to lock those bets.");
  }

  for (const placement of placements) {
    const betId = await repository.createBet({
      roomId: room.id,
      userId: user.id,
      gameType: "craps",
      betType: placement.zoneType,
      betValue: placement.zoneKey,
      amount: placement.amount
    });

    state.activeBets.push({
      ...placement,
      betId,
      confirmedAt: Date.now()
    });
  }

  state.pendingPlacements = (state.pendingPlacements || []).filter(
    (placement) => placement.userId !== user.id
  );
  await syncCrapsPlayerDisplayBet(room.id, user.id, state);
  await persistRoomState(room, state);

  return {
    message: `${user.username} locked ${total} fake credits on the craps felt.`
  };
}

async function startCrapsRoll(room, user) {
  const state = loadRoomState(room);

  if (state.isRolling) {
    throw new Error("The dice are already in the air.");
  }

  const membership = await repository.getRoomMembership(room.id, user.id);

  if (!membership || membership.isSpectator) {
    throw new Error("Take a seat before rolling the dice.");
  }

  if ((state.pendingPlacements || []).length > 0) {
    throw new Error("Confirm or clear staged chips before rolling.");
  }

  if (!(state.activeBets || []).length) {
    throw new Error("Lock at least one fake-credit bet before rolling.");
  }

  state.isRolling = true;
  state.rollEndsAt = Date.now() + 1800;
  state.shooterUserId = user.id;
  state.resultSummary = [];
  await persistRoomState(room, state);

  return {
    message: `${user.username} sent the dice down the table.`
  };
}

async function finishCrapsRoll(room) {
  const state = loadRoomState(room);

  if (!state.isRolling) {
    return {
      message: "Craps roll already settled.",
      resultSummary: []
    };
  }

  const roll = rollCrapsDice();
  const summaryByUser = new Map();
  const nextActiveBets = [];
  const phaseBefore = state.phase;
  const pointBefore = state.point;

  for (const bet of state.activeBets || []) {
    const resolution = resolveCrapsBet(state, bet, roll);

    if (resolution.keepBet) {
      nextActiveBets.push({ ...bet });
      continue;
    }

    if (bet.betId) {
      await repository.settleBetById(bet.betId, resolution.outcome, resolution.payout, {
        roll,
        phaseBefore,
        pointBefore,
        zoneKey: bet.zoneKey
      });
    }

    if (resolution.payout > 0) {
      await repository.adjustCredits(bet.userId, resolution.payout);
    }

    aggregateCrapsSummary(summaryByUser, bet, resolution, bet.username);
  }

  if (phaseBefore === "comeOut") {
    if ([4, 5, 6, 8, 9, 10].includes(roll.total)) {
      state.phase = "point";
      state.point = roll.total;
    } else {
      state.phase = "comeOut";
      state.point = null;
    }
  } else if (phaseBefore === "point") {
    if (roll.total === pointBefore || roll.total === 7) {
      state.phase = "comeOut";
      state.point = null;
    }
  }

  const remainingPlayers = await repository.listRoomPlayers(room.id);
  const connectedUserIds = new Set(remainingPlayers.map((player) => player.userId));
  const detachedBets = nextActiveBets.filter((bet) => !connectedUserIds.has(bet.userId));

  for (const bet of detachedBets) {
    if (bet.betId) {
      await repository.settleBetById(bet.betId, "push", bet.amount, {
        detached: true,
        reason: "player-left",
        roll
      });
    }

    await repository.adjustCredits(bet.userId, bet.amount);
    aggregateCrapsSummary(summaryByUser, bet, {
      payout: bet.amount,
      outcome: "push"
    }, bet.username);
  }

  state.activeBets = nextActiveBets.filter((bet) => connectedUserIds.has(bet.userId));
  state.isRolling = false;
  state.rollEndsAt = null;
  state.dice = [...roll.dice];
  state.lastRoll = roll;
  state.recentRolls = [roll, ...(state.recentRolls || [])].slice(0, 8);
  state.rollNumber = (state.rollNumber || 0) + 1;
  state.resultSummary = Array.from(summaryByUser.values()).map((entry) => ({
    ...entry,
    net: entry.payout - entry.totalBet,
    outcome: entry.payout > entry.totalBet ? "win" : (entry.payout === entry.totalBet ? "push" : "lose")
  }));

  const roundId = await repository.createRound(room.id, "craps", "settled", {
    shooterUserId: state.shooterUserId,
    phaseBefore,
    pointBefore,
    rollNumber: state.rollNumber
  });

  await repository.finishRound(roundId, "settled", roll, {
    resultSummary: state.resultSummary,
    pointAfter: state.point,
    phaseAfter: state.phase
  });

  await syncAllCrapsPlayerDisplayBets(room.id, state);
  await persistRoomState(room, state);

  let message = `Dice rolled ${roll.dice[0]} + ${roll.dice[1]} = ${roll.total}.`;

  if (phaseBefore === "comeOut" && state.phase === "point" && state.point) {
    message += ` Point ${state.point} is on.`;
  } else if (phaseBefore === "point" && roll.total === pointBefore) {
    message += ` Point ${pointBefore} was made.`;
  } else if (phaseBefore === "point" && roll.total === 7) {
    message += " Seven out. Puck moves OFF.";
  }

  return {
    message,
    roll,
    resultSummary: state.resultSummary,
    point: state.point,
    phase: state.phase
  };
}

async function handleCrapsDeparture(room, userId) {
  const state = loadRoomState(room);
  const pendingCount = crapsPendingPlacements(state, userId).length;
  const activeCount = crapsActiveBets(state, userId).length;

  if (!pendingCount && !activeCount) {
    return [];
  }

  if (state.isRolling) {
    state.pendingPlacements = (state.pendingPlacements || []).filter(
      (placement) => placement.userId !== userId
    );
    await persistRoomState(room, state);
    return activeCount
      ? ["Their live craps bets will settle after the current roll."]
      : ["Their staged craps chips were cleared."];
  }

  const refunded = await refundPendingBets(room, userId);
  const messages = [];

  if (pendingCount) {
    messages.push("Staged craps chips were cleared off the felt.");
  }

  if (activeCount) {
    messages.push(`Open craps bets were refunded: ${refunded} fake credits.`);
  }

  return messages;
}

module.exports = {
  finishBlackjackDealerTurn,
  finishBaccaratRound,
  finishCrapsRoll,
  finishRouletteSpin,
  handleBaccaratClearPending,
  handleBaccaratConfirmBets,
  handleBaccaratMoveChip,
  handleBaccaratPlaceChip,
  handleBaccaratRemoveChip,
  handleCrapsClearPending,
  handleCrapsConfirmBets,
  handleCrapsMoveChip,
  handleCrapsPlaceChip,
  handleCrapsRemoveChip,
  handleRouletteClearChips,
  handleBlackjackBet,
  handleBlackjackDouble,
  handleBlackjackHit,
  handleBlackjackSplit,
  handleBlackjackStand,
  handleBlackjackStart,
  handlePlayerDeparture,
  handleRouletteMoveChip,
  handleRoulettePlaceChip,
  handleRouletteReady,
  handleRouletteRemoveChip,
  lockBaccaratBets,
  lockRouletteBets,
  loadRoomState,
  openBaccaratBetting,
  openRouletteBetting,
  refundPendingBets,
  resetBaccaratRound,
  resetRouletteRound,
  startBaccaratDeal,
  startCrapsRoll,
  startRouletteSpin,
  toClientState
};
