const {
  PLINKO_BET_VALUES,
  PLINKO_ROW_OPTIONS,
  ROULETTE_RED_NUMBERS,
  SLOT_SYMBOLS
} = require("./constants");

function shuffle(array) {
  const copy = [...array];

  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }

  return copy;
}

function createBlackjackDeck() {
  const suits = ["Spades", "Hearts", "Clubs", "Diamonds"];
  const ranks = [
    { rank: "A", value: 11 },
    { rank: "2", value: 2 },
    { rank: "3", value: 3 },
    { rank: "4", value: 4 },
    { rank: "5", value: 5 },
    { rank: "6", value: 6 },
    { rank: "7", value: 7 },
    { rank: "8", value: 8 },
    { rank: "9", value: 9 },
    { rank: "10", value: 10 },
    { rank: "J", value: 10 },
    { rank: "Q", value: 10 },
    { rank: "K", value: 10 }
  ];

  const deck = [];

  suits.forEach((suit) => {
    ranks.forEach((card) => {
      deck.push({
        rank: card.rank,
        suit,
        value: card.value,
        label: `${card.rank}${suit[0]}`
      });
    });
  });

  return shuffle(deck);
}

function createBaccaratDeck() {
  const suits = ["Spades", "Hearts", "Clubs", "Diamonds"];
  const ranks = [
    { rank: "A", value: 1 },
    { rank: "2", value: 2 },
    { rank: "3", value: 3 },
    { rank: "4", value: 4 },
    { rank: "5", value: 5 },
    { rank: "6", value: 6 },
    { rank: "7", value: 7 },
    { rank: "8", value: 8 },
    { rank: "9", value: 9 },
    { rank: "10", value: 0 },
    { rank: "J", value: 0 },
    { rank: "Q", value: 0 },
    { rank: "K", value: 0 }
  ];
  const deck = [];

  suits.forEach((suit) => {
    ranks.forEach((card) => {
      deck.push({
        rank: card.rank,
        suit,
        value: card.value,
        label: `${card.rank}${suit[0]}`
      });
    });
  });

  return shuffle(deck);
}

function scoreBaccaratHand(cards = []) {
  return cards.reduce((total, card) => total + (card.value || 0), 0) % 10;
}

const BACCARAT_BET_ZONES = [
  { key: "player", kind: "winner", label: "Player", payoutMultiplier: 2 },
  { key: "banker", kind: "winner", label: "Banker", payoutMultiplier: 1.95 },
  { key: "tie", kind: "winner", label: "Tie", payoutMultiplier: 9 }
];
const BACCARAT_BET_ZONES_BY_KEY = new Map(
  BACCARAT_BET_ZONES.map((zone) => [zone.key, zone])
);

function getBaccaratBetZone(zoneKey) {
  if (typeof zoneKey !== "string") {
    return null;
  }

  return BACCARAT_BET_ZONES_BY_KEY.get(zoneKey) || null;
}

function listBaccaratBetZones() {
  return BACCARAT_BET_ZONES.map((zone) => ({ ...zone }));
}

function resolveBaccaratRound() {
  const deck = createBaccaratDeck();
  const playerHand = [deck.pop(), deck.pop()];
  const bankerHand = [deck.pop(), deck.pop()];
  let playerTotal = scoreBaccaratHand(playerHand);
  let bankerTotal = scoreBaccaratHand(bankerHand);
  let natural = false;
  let playerThirdCard = null;

  if (playerTotal >= 8 || bankerTotal >= 8) {
    natural = true;
  } else {
    if (playerTotal <= 5) {
      playerThirdCard = deck.pop();
      playerHand.push(playerThirdCard);
      playerTotal = scoreBaccaratHand(playerHand);
    }

    const playerThirdValue = playerThirdCard ? playerThirdCard.value : null;
    const bankerDraws = playerThirdCard
      ? (
        bankerTotal <= 2 ||
        (bankerTotal === 3 && playerThirdValue !== 8) ||
        (bankerTotal === 4 && playerThirdValue >= 2 && playerThirdValue <= 7) ||
        (bankerTotal === 5 && playerThirdValue >= 4 && playerThirdValue <= 7) ||
        (bankerTotal === 6 && playerThirdValue >= 6 && playerThirdValue <= 7)
      )
      : bankerTotal <= 5;

    if (bankerDraws) {
      bankerHand.push(deck.pop());
      bankerTotal = scoreBaccaratHand(bankerHand);
    }
  }

  return {
    deck,
    playerHand,
    bankerHand,
    playerTotal,
    bankerTotal,
    natural,
    outcome: playerTotal === bankerTotal ? "tie" : (playerTotal > bankerTotal ? "player" : "banker")
  };
}

function resolveBaccaratBet(outcome, bet) {
  const zoneKey = bet.zoneKey || bet.betValue || bet.bet_value;
  const zone = getBaccaratBetZone(zoneKey);

  if (!zone) {
    return { outcome: "lose", payout: 0 };
  }

  if (zone.key === outcome) {
    return {
      outcome: "win",
      payout: Math.round(bet.amount * zone.payoutMultiplier)
    };
  }

  return { outcome: "lose", payout: 0 };
}

function scoreBlackjackHand(cards) {
  let total = 0;
  let aces = 0;

  cards.forEach((card) => {
    total += card.value;

    if (card.rank === "A") {
      aces += 1;
    }
  });

  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }

  return {
    total,
    soft: aces > 0
  };
}

function buildBlackjackHand(cards, bet) {
  const score = scoreBlackjackHand(cards);
  const isBlackjack = cards.length === 2 && score.total === 21;

  return {
    cards,
    bet,
    score: score.total,
    soft: score.soft,
    isBlackjack,
    status: isBlackjack ? "blackjack" : "active"
  };
}

function resolveBlackjackOutcome(hand, dealerCards) {
  const dealerScore = scoreBlackjackHand(dealerCards).total;
  const dealerBlackjack = dealerCards.length === 2 && dealerScore === 21;

  if (hand.score > 21 || hand.status === "bust") {
    return { outcome: "lose", payout: 0 };
  }

  if (hand.isBlackjack && !dealerBlackjack) {
    return { outcome: "blackjack", payout: Math.floor(hand.bet * 2.5) };
  }

  if (dealerScore > 21) {
    return { outcome: "win", payout: hand.bet * 2 };
  }

  if (dealerBlackjack && !hand.isBlackjack) {
    return { outcome: "lose", payout: 0 };
  }

  if (hand.score > dealerScore) {
    return { outcome: "win", payout: hand.bet * 2 };
  }

  if (hand.score === dealerScore) {
    return { outcome: "push", payout: hand.bet };
  }

  return { outcome: "lose", payout: 0 };
}

function buildRouletteRows() {
  return Array.from({ length: 12 }, (_, index) => {
    const base = index * 3;
    return [base + 3, base + 2, base + 1];
  });
}

function sortNumbers(numbers) {
  return [...numbers].sort((left, right) => left - right);
}

function createRouletteZone(key, kind, label, coveredNumbers, payoutOdds) {
  return {
    key,
    kind,
    label,
    coveredNumbers: sortNumbers(coveredNumbers),
    payoutOdds
  };
}

function buildRouletteZones() {
  const rows = buildRouletteRows();
  const zones = [];

  zones.push(createRouletteZone("straight:0", "straight", "0", [0], 35));

  for (let number = 1; number <= 36; number += 1) {
    zones.push(
      createRouletteZone(`straight:${number}`, "straight", `${number}`, [number], 35)
    );
  }

  rows.forEach((row) => {
    const ascending = sortNumbers(row);
    zones.push(
      createRouletteZone(
        `street:${ascending.join("-")}`,
        "street",
        `${ascending[0]}-${ascending[2]}`,
        ascending,
        11
      )
    );

    for (let column = 0; column < row.length - 1; column += 1) {
      const pair = sortNumbers([row[column], row[column + 1]]);
      zones.push(
        createRouletteZone(
          `split:${pair.join("-")}`,
          "split",
          `${pair[0]}/${pair[1]}`,
          pair,
          17
        )
      );
    }
  });

  for (let rowIndex = 0; rowIndex < rows.length - 1; rowIndex += 1) {
    for (let column = 0; column < 3; column += 1) {
      const pair = sortNumbers([rows[rowIndex][column], rows[rowIndex + 1][column]]);
      zones.push(
        createRouletteZone(
          `split:${pair.join("-")}`,
          "split",
          `${pair[0]}/${pair[1]}`,
          pair,
          17
        )
      );
    }
  }

  for (let rowIndex = 0; rowIndex < rows.length - 1; rowIndex += 1) {
    for (let column = 0; column < 2; column += 1) {
      const cornerNumbers = sortNumbers([
        rows[rowIndex][column],
        rows[rowIndex][column + 1],
        rows[rowIndex + 1][column],
        rows[rowIndex + 1][column + 1]
      ]);
      zones.push(
        createRouletteZone(
          `corner:${cornerNumbers.join("-")}`,
          "corner",
          cornerNumbers.join("/"),
          cornerNumbers,
          8
        )
      );
    }
  }

  const dozens = [
    { key: "dozen:1", label: "1st 12", numbers: Array.from({ length: 12 }, (_, index) => index + 1) },
    { key: "dozen:2", label: "2nd 12", numbers: Array.from({ length: 12 }, (_, index) => index + 13) },
    { key: "dozen:3", label: "3rd 12", numbers: Array.from({ length: 12 }, (_, index) => index + 25) }
  ];

  dozens.forEach((zone) => {
    zones.push(createRouletteZone(zone.key, "dozen", zone.label, zone.numbers, 2));
  });

  const columns = [
    { key: "column:3", label: "2 to 1", numbers: rows.map((row) => row[0]) },
    { key: "column:2", label: "2 to 1", numbers: rows.map((row) => row[1]) },
    { key: "column:1", label: "2 to 1", numbers: rows.map((row) => row[2]) }
  ];

  columns.forEach((zone) => {
    zones.push(createRouletteZone(zone.key, "column", zone.label, zone.numbers, 2));
  });

  const outsideZones = [
    { key: "outside:low", label: "1 to 18", numbers: Array.from({ length: 18 }, (_, index) => index + 1) },
    { key: "outside:even", label: "Even", numbers: Array.from({ length: 18 }, (_, index) => (index + 1) * 2) },
    { key: "outside:red", label: "Red", numbers: Array.from(ROULETTE_RED_NUMBERS.values()) },
    {
      key: "outside:black",
      label: "Black",
      numbers: Array.from({ length: 36 }, (_, index) => index + 1).filter(
        (number) => !ROULETTE_RED_NUMBERS.has(number)
      )
    },
    { key: "outside:odd", label: "Odd", numbers: Array.from({ length: 18 }, (_, index) => index * 2 + 1) },
    { key: "outside:high", label: "19 to 36", numbers: Array.from({ length: 18 }, (_, index) => index + 19) }
  ];

  outsideZones.forEach((zone) => {
    zones.push(createRouletteZone(zone.key, "outside", zone.label, zone.numbers, 1));
  });

  return zones;
}

const ROULETTE_ROWS = buildRouletteRows();
const ROULETTE_ZONES = buildRouletteZones();
const ROULETTE_ZONES_BY_KEY = new Map(
  ROULETTE_ZONES.map((zone) => [zone.key, zone])
);

function getRouletteZone(zoneKey) {
  if (typeof zoneKey !== "string") {
    return null;
  }

  return ROULETTE_ZONES_BY_KEY.get(zoneKey) || null;
}

function listRouletteZones() {
  return ROULETTE_ZONES.map((zone) => ({
    ...zone,
    coveredNumbers: [...zone.coveredNumbers]
  }));
}

function spinRouletteWheel() {
  const number = Math.floor(Math.random() * 37);
  const color = number === 0 ? "green" : (ROULETTE_RED_NUMBERS.has(number) ? "red" : "black");
  const parity = number === 0 ? "none" : (number % 2 === 0 ? "even" : "odd");
  const range = number === 0 ? "none" : (number <= 18 ? "low" : "high");

  return { number, color, parity, range };
}

function legacyRouletteZone(normalizedType, rawBetValue) {
  if (normalizedType === "number") {
    return getRouletteZone(`straight:${rawBetValue}`);
  }

  if (normalizedType === "red" || normalizedType === "black" ||
      normalizedType === "odd" || normalizedType === "even") {
    return getRouletteZone(`outside:${normalizedType}`);
  }

  return null;
}

function resolveRouletteBet(result, bet) {
  const normalizedType = bet.betType ?? bet.bet_type ?? null;
  const rawBetValue = bet.betValue ?? bet.bet_value ?? null;
  const zoneKey = bet.zoneKey || rawBetValue;
  const zone = getRouletteZone(zoneKey) || legacyRouletteZone(normalizedType, rawBetValue);

  if (!zone) {
    return { outcome: "lose", payout: 0 };
  }

  if (zone.coveredNumbers.includes(result.number)) {
    return {
      outcome: "win",
      payout: bet.amount * (zone.payoutOdds + 1),
      zone
    };
  }

  return { outcome: "lose", payout: 0, zone };
}

function createCrapsBetZone(key, kind, label, options = {}) {
  return {
    key,
    kind,
    label,
    payoutOdds: options.payoutOdds ?? 1,
    winsOn: Array.isArray(options.winsOn) ? [...options.winsOn] : [],
    losesOn: Array.isArray(options.losesOn) ? [...options.losesOn] : []
  };
}

const CRAPS_BET_ZONES = [
  createCrapsBetZone("pass-line", "line", "Pass Line"),
  createCrapsBetZone("dont-pass", "line", "Don't Pass"),
  createCrapsBetZone("field", "one-roll", "Field", {
    winsOn: [2, 3, 4, 9, 10, 11, 12]
  }),
  createCrapsBetZone("place-6", "place", "Place 6", {
    winsOn: [6],
    losesOn: [7]
  }),
  createCrapsBetZone("place-8", "place", "Place 8", {
    winsOn: [8],
    losesOn: [7]
  }),
  createCrapsBetZone("any-seven", "one-roll", "Any Seven", {
    winsOn: [7]
  }),
  createCrapsBetZone("hard-4", "hardway", "Hard 4", {
    winsOn: [4],
    losesOn: [7]
  }),
  createCrapsBetZone("hard-8", "hardway", "Hard 8", {
    winsOn: [8],
    losesOn: [7]
  })
];

const CRAPS_BET_ZONES_BY_KEY = new Map(
  CRAPS_BET_ZONES.map((zone) => [zone.key, zone])
);

function getCrapsBetZone(zoneKey) {
  if (typeof zoneKey !== "string") {
    return null;
  }

  return CRAPS_BET_ZONES_BY_KEY.get(zoneKey) || null;
}

function listCrapsBetZones() {
  return CRAPS_BET_ZONES.map((zone) => ({
    ...zone,
    winsOn: [...zone.winsOn],
    losesOn: [...zone.losesOn]
  }));
}

function rollCrapsDice() {
  const left = Math.floor(Math.random() * 6) + 1;
  const right = Math.floor(Math.random() * 6) + 1;
  const total = left + right;

  return {
    dice: [left, right],
    total,
    isHard: left === right,
    at: Date.now()
  };
}

function evenMoneyPayout(amount) {
  return amount * 2;
}

function resolveCrapsBet(state, bet, roll) {
  const zone = getCrapsBetZone(bet.zoneKey || bet.betValue || bet.bet_value);
  const amount = bet.amount || 0;
  const phase = state.phase || "comeOut";
  const point = state.point || null;

  if (!zone || amount <= 0) {
    return {
      outcome: "lose",
      payout: 0,
      keepBet: false,
      zone: zone || null
    };
  }

  if (zone.key === "pass-line") {
    if (phase === "comeOut") {
      if (roll.total === 7 || roll.total === 11) {
        return { outcome: "win", payout: evenMoneyPayout(amount), keepBet: false, zone };
      }

      if (roll.total === 2 || roll.total === 3 || roll.total === 12) {
        return { outcome: "lose", payout: 0, keepBet: false, zone };
      }

      return { outcome: "stay", payout: 0, keepBet: true, zone };
    }

    if (roll.total === point) {
      return { outcome: "win", payout: evenMoneyPayout(amount), keepBet: false, zone };
    }

    if (roll.total === 7) {
      return { outcome: "lose", payout: 0, keepBet: false, zone };
    }

    return { outcome: "stay", payout: 0, keepBet: true, zone };
  }

  if (zone.key === "dont-pass") {
    if (phase === "comeOut") {
      if (roll.total === 2 || roll.total === 3) {
        return { outcome: "win", payout: evenMoneyPayout(amount), keepBet: false, zone };
      }

      if (roll.total === 12) {
        return { outcome: "push", payout: amount, keepBet: false, zone };
      }

      if (roll.total === 7 || roll.total === 11) {
        return { outcome: "lose", payout: 0, keepBet: false, zone };
      }

      return { outcome: "stay", payout: 0, keepBet: true, zone };
    }

    if (roll.total === 7) {
      return { outcome: "win", payout: evenMoneyPayout(amount), keepBet: false, zone };
    }

    if (roll.total === point) {
      return { outcome: "lose", payout: 0, keepBet: false, zone };
    }

    return { outcome: "stay", payout: 0, keepBet: true, zone };
  }

  if (zone.key === "field") {
    if (roll.total === 2 || roll.total === 12) {
      return { outcome: "win", payout: amount * 3, keepBet: false, zone };
    }

    if (zone.winsOn.includes(roll.total)) {
      return { outcome: "win", payout: evenMoneyPayout(amount), keepBet: false, zone };
    }

    return { outcome: "lose", payout: 0, keepBet: false, zone };
  }

  if (zone.key === "place-6" || zone.key === "place-8") {
    if (zone.winsOn.includes(roll.total)) {
      return {
        outcome: "win",
        payout: amount + Math.floor((amount * 7) / 6),
        keepBet: false,
        zone
      };
    }

    if (roll.total === 7) {
      return { outcome: "lose", payout: 0, keepBet: false, zone };
    }

    return { outcome: "stay", payout: 0, keepBet: true, zone };
  }

  if (zone.key === "any-seven") {
    return roll.total === 7
      ? { outcome: "win", payout: amount * 5, keepBet: false, zone }
      : { outcome: "lose", payout: 0, keepBet: false, zone };
  }

  if (zone.key === "hard-4") {
    if (roll.total === 4 && roll.isHard) {
      return { outcome: "win", payout: amount * 8, keepBet: false, zone };
    }

    if (roll.total === 4 || roll.total === 7) {
      return { outcome: "lose", payout: 0, keepBet: false, zone };
    }

    return { outcome: "stay", payout: 0, keepBet: true, zone };
  }

  if (zone.key === "hard-8") {
    if (roll.total === 8 && roll.isHard) {
      return { outcome: "win", payout: amount * 10, keepBet: false, zone };
    }

    if (roll.total === 8 || roll.total === 7) {
      return { outcome: "lose", payout: 0, keepBet: false, zone };
    }

    return { outcome: "stay", payout: 0, keepBet: true, zone };
  }

  return {
    outcome: "lose",
    payout: 0,
    keepBet: false,
    zone
  };
}

function pickWeightedSymbol() {
  const totalWeight = SLOT_SYMBOLS.reduce((sum, symbol) => sum + symbol.weight, 0);
  let roll = Math.random() * totalWeight;

  for (const symbol of SLOT_SYMBOLS) {
    roll -= symbol.weight;

    if (roll <= 0) {
      return symbol.id;
    }
  }

  return SLOT_SYMBOLS[SLOT_SYMBOLS.length - 1].id;
}

const SLOT_PAYLINES = [
  { id: 1, rows: [1, 1, 1, 1, 1] },
  { id: 2, rows: [0, 0, 0, 0, 0] },
  { id: 3, rows: [2, 2, 2, 2, 2] },
  { id: 4, rows: [0, 1, 2, 1, 0] },
  { id: 5, rows: [2, 1, 0, 1, 2] }
];

const SLOT_LINE_PAYOUTS = {
  SEVEN: { 3: 6, 4: 12, 5: 24 },
  SKULL: { 3: 5, 4: 10, 5: 20 },
  MOON: { 3: 4, 4: 8, 5: 16 },
  BELL: { 3: 4, 4: 7, 5: 14 },
  BAR: { 3: 3, 4: 6, 5: 12 },
  CHIP: { 3: 2, 4: 5, 5: 10 }
};

function buildSlotColumns(reelCount = 5, rowCount = 3) {
  return Array.from({ length: reelCount }, () => (
    Array.from({ length: rowCount }, () => pickWeightedSymbol())
  ));
}

function slotRowsFromColumns(columns) {
  return Array.from({ length: columns[0]?.length || 0 }, (_, rowIndex) => (
    columns.map((column) => column[rowIndex])
  ));
}

function evaluateSlotLine(columns, payline, amountPerLine) {
  const symbols = payline.rows.map((rowIndex, reelIndex) => columns[reelIndex][rowIndex]);
  const leadSymbol = symbols[0];
  let count = 1;

  for (let index = 1; index < symbols.length; index += 1) {
    if (symbols[index] !== leadSymbol) {
      break;
    }

    count += 1;
  }

  const multiplier = SLOT_LINE_PAYOUTS[leadSymbol]?.[count] || 0;

  if (!multiplier) {
    return null;
  }

  return {
    id: payline.id,
    rows: [...payline.rows],
    symbols,
    symbol: leadSymbol,
    count,
    multiplier,
    payout: amountPerLine * multiplier,
    positions: Array.from({ length: count }, (_, reelIndex) => ({
      reelIndex,
      rowIndex: payline.rows[reelIndex]
    }))
  };
}

function spinSlotReels({ amountPerLine, lines }) {
  const columns = buildSlotColumns();
  const rows = slotRowsFromColumns(columns);
  const activePaylines = SLOT_PAYLINES.slice(0, lines);
  const winningLines = activePaylines
    .map((payline) => evaluateSlotLine(columns, payline, amountPerLine))
    .filter(Boolean);
  const payout = winningLines.reduce((sum, line) => sum + line.payout, 0);
  const outcome = winningLines.some((line) => line.symbol === "SEVEN" && line.count === 5)
    ? "jackpot"
    : (payout > 0 ? "win" : "lose");

  return {
    reels: columns.map((column) => column[1]),
    columns,
    rows,
    payout,
    outcome,
    totalBet: amountPerLine * lines,
    amountPerLine,
    lines,
    activePaylines,
    winningLines
  };
}

const PLINKO_MULTIPLIERS = {
  low: {
    8: [0.7, 0.9, 1.1, 1.3, 1.6, 1.3, 1.1, 0.9, 0.7],
    10: [0.6, 0.8, 1, 1.2, 1.4, 1.6, 1.4, 1.2, 1, 0.8, 0.6],
    12: [0.5, 0.7, 0.9, 1.05, 1.2, 1.4, 1.6, 1.4, 1.2, 1.05, 0.9, 0.7, 0.5],
    14: [0.5, 0.65, 0.8, 0.95, 1.1, 1.25, 1.45, 1.6, 1.45, 1.25, 1.1, 0.95, 0.8, 0.65, 0.5]
  },
  medium: {
    8: [0.2, 0.4, 0.7, 1.1, 2.4, 1.1, 0.7, 0.4, 0.2],
    10: [0.2, 0.3, 0.5, 0.8, 1.3, 3.2, 1.3, 0.8, 0.5, 0.3, 0.2],
    12: [0.1, 0.2, 0.4, 0.7, 1, 1.6, 4.2, 1.6, 1, 0.7, 0.4, 0.2, 0.1],
    14: [0.1, 0.15, 0.25, 0.45, 0.7, 1, 1.5, 5, 1.5, 1, 0.7, 0.45, 0.25, 0.15, 0.1]
  },
  high: {
    8: [8, 3.5, 1.5, 0.5, 0.2, 0.5, 1.5, 3.5, 8],
    10: [12, 5, 2, 0.9, 0.3, 0.2, 0.3, 0.9, 2, 5, 12],
    12: [16, 7, 3, 1.4, 0.6, 0.3, 0.2, 0.3, 0.6, 1.4, 3, 7, 16],
    14: [20, 9, 4, 1.8, 0.8, 0.4, 0.2, 0.1, 0.2, 0.4, 0.8, 1.8, 4, 9, 20]
  }
};

const PLINKO_RISK_SPREAD = {
  low: 3.4,
  medium: 6.2,
  high: 9.6
};

function weightedPick(weights) {
  const total = weights.reduce((sum, value) => sum + value, 0);
  let cursor = Math.random() * total;

  for (let index = 0; index < weights.length; index += 1) {
    cursor -= weights[index];

    if (cursor <= 0) {
      return index;
    }
  }

  return weights.length - 1;
}

function pickPlinkoSlot(risk, rows) {
  const multipliers = PLINKO_MULTIPLIERS[risk]?.[rows];

  if (!multipliers) {
    throw new Error("Unknown Plinko layout.");
  }

  const center = (multipliers.length - 1) / 2;
  const spread = PLINKO_RISK_SPREAD[risk] || 5;
  const weights = multipliers.map((_multiplier, index) => {
    const distance = Math.abs(index - center);
    const baseWeight = Math.exp(-(distance * distance) / spread);
    const jitter = 0.88 + Math.random() * 0.24;
    return baseWeight * jitter;
  });

  return weightedPick(weights);
}

function buildPlinkoPath(rows, slotIndex) {
  const steps = [];
  const slots = [];
  let rightsRemaining = slotIndex;
  let rightsTaken = 0;

  for (let stepIndex = 0; stepIndex < rows; stepIndex += 1) {
    const remainingSteps = rows - stepIndex;
    let moveRight = false;

    if (rightsRemaining === remainingSteps) {
      moveRight = true;
    } else if (rightsRemaining > 0) {
      const baseChance = rightsRemaining / remainingSteps;
      const jitteredChance = Math.min(0.92, Math.max(0.08, baseChance + (Math.random() - 0.5) * 0.18));
      moveRight = Math.random() < jitteredChance;
    }

    if (moveRight) {
      rightsRemaining -= 1;
      rightsTaken += 1;
    }

    steps.push(moveRight ? "R" : "L");
    slots.push(rightsTaken);
  }

  return {
    steps,
    slots
  };
}

function getPlinkoConfig() {
  return {
    defaultBet: PLINKO_BET_VALUES[2],
    betOptions: [...PLINKO_BET_VALUES],
    rowOptions: [...PLINKO_ROW_OPTIONS],
    riskLevels: ["low", "medium", "high"],
    multipliers: JSON.parse(JSON.stringify(PLINKO_MULTIPLIERS))
  };
}

function dropPlinkoBall(amount, risk, rows) {
  const multipliers = PLINKO_MULTIPLIERS[risk]?.[rows];

  if (!multipliers) {
    throw new Error("Invalid fake-credit Plinko layout.");
  }

  const slotIndex = pickPlinkoSlot(risk, rows);
  const multiplier = multipliers[slotIndex];
  const payout = Math.max(0, Math.round(amount * multiplier));
  const net = payout - amount;
  const path = buildPlinkoPath(rows, slotIndex);
  const outcome = net > 0 ? "win" : (net === 0 ? "push" : "lose");

  return {
    risk,
    rows,
    slotIndex,
    multiplier,
    payout,
    net,
    outcome,
    path: path.steps,
    pathSlots: path.slots,
    label: `${multiplier}x`
  };
}

module.exports = {
  buildBlackjackHand,
  buildPlinkoPath,
  createBaccaratDeck,
  createBlackjackDeck,
  dropPlinkoBall,
  getBaccaratBetZone,
  getCrapsBetZone,
  getPlinkoConfig,
  getRouletteZone,
  listBaccaratBetZones,
  listCrapsBetZones,
  listRouletteZones,
  resolveBaccaratBet,
  resolveBaccaratRound,
  resolveCrapsBet,
  resolveBlackjackOutcome,
  resolveRouletteBet,
  rollCrapsDice,
  scoreBaccaratHand,
  scoreBlackjackHand,
  spinRouletteWheel,
  spinSlotReels,
  ROULETTE_ROWS
};
