const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const SUITS = ["hearts", "diamonds", "clubs", "spades"];
const RANK_VALUES = Object.fromEntries(RANKS.map((rank, index) => [rank, index + 2]));

const PAYTABLE = [
  { key: "jacks_or_better", label: "Jacks or Better", multiplier: 1 },
  { key: "two_pair", label: "Two Pair", multiplier: 2 },
  { key: "three_of_a_kind", label: "Three of a Kind", multiplier: 3 },
  { key: "straight", label: "Straight", multiplier: 4 },
  { key: "flush", label: "Flush", multiplier: 6 },
  { key: "full_house", label: "Full House", multiplier: 9 },
  { key: "four_of_a_kind", label: "Four of a Kind", multiplier: 25 },
  { key: "straight_flush", label: "Straight Flush", multiplier: 50 },
  { key: "royal_flush", label: "Royal Flush", multiplier: 250 }
];

const PAYTABLE_BY_KEY = Object.fromEntries(PAYTABLE.map((entry) => [entry.key, entry]));

function createDeck() {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({
    rank,
    suit,
    value: RANK_VALUES[rank],
    code: `${rank}-${suit}`,
    label: `${rank} ${suit}`
  })));
}

function shuffleDeck(cards) {
  const deck = cards.slice();

  for (let index = deck.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [deck[index], deck[swapIndex]] = [deck[swapIndex], deck[index]];
  }

  return deck;
}

function dealFreshHand() {
  const deck = shuffleDeck(createDeck());
  return {
    initialCards: deck.slice(0, 5),
    remainingDeck: deck.slice(5)
  };
}

function sortValues(cards) {
  return cards
    .map((card) => card.value)
    .sort((left, right) => left - right);
}

function isStraight(values) {
  const unique = [...new Set(values)].sort((left, right) => left - right);

  if (unique.length !== 5) {
    return false;
  }

  const normalStraight = unique.every((value, index) => index === 0 || value === unique[index - 1] + 1);

  if (normalStraight) {
    return true;
  }

  return JSON.stringify(unique) === JSON.stringify([2, 3, 4, 5, 14]);
}

function rankCounts(cards) {
  return cards.reduce((counts, card) => {
    counts[card.rank] = (counts[card.rank] || 0) + 1;
    return counts;
  }, {});
}

function evaluateVideoPokerHand(cards, betAmount) {
  const counts = Object.values(rankCounts(cards)).sort((left, right) => right - left);
  const values = sortValues(cards);
  const flush = new Set(cards.map((card) => card.suit)).size === 1;
  const straight = isStraight(values);
  const isRoyal = flush && JSON.stringify(values) === JSON.stringify([10, 11, 12, 13, 14]);
  let handKey = "loss";
  let handLabel = "No Payout";
  let multiplier = 0;

  if (isRoyal) {
    handKey = "royal_flush";
  } else if (flush && straight) {
    handKey = "straight_flush";
  } else if (counts[0] === 4) {
    handKey = "four_of_a_kind";
  } else if (counts[0] === 3 && counts[1] === 2) {
    handKey = "full_house";
  } else if (flush) {
    handKey = "flush";
  } else if (straight) {
    handKey = "straight";
  } else if (counts[0] === 3) {
    handKey = "three_of_a_kind";
  } else if (counts[0] === 2 && counts[1] === 2) {
    handKey = "two_pair";
  } else if (counts[0] === 2) {
    const highPair = cards.some((card) => ["J", "Q", "K", "A"].includes(card.rank) && rankCounts(cards)[card.rank] === 2);
    if (highPair) {
      handKey = "jacks_or_better";
    }
  }

  if (PAYTABLE_BY_KEY[handKey]) {
    handLabel = PAYTABLE_BY_KEY[handKey].label;
    multiplier = PAYTABLE_BY_KEY[handKey].multiplier;
  }

  const payout = betAmount * multiplier;

  return {
    handKey,
    handLabel,
    multiplier,
    payout,
    outcome: payout > 0 ? "win" : "loss"
  };
}

function drawReplacementCards(initialCards, remainingDeck, heldIndexes = []) {
  const held = new Set(heldIndexes.filter((value) => Number.isInteger(value) && value >= 0 && value < 5));
  const finalCards = [];
  const deck = remainingDeck.slice();

  for (let index = 0; index < initialCards.length; index += 1) {
    if (held.has(index)) {
      finalCards.push(initialCards[index]);
      continue;
    }

    finalCards.push(deck.shift());
  }

  return {
    finalCards,
    remainingDeck: deck
  };
}

module.exports = {
  PAYTABLE,
  dealFreshHand,
  drawReplacementCards,
  evaluateVideoPokerHand
};
