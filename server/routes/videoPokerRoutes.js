const express = require("express");
const repository = require("../database/repository");
const { ROOM_CONFIG } = require("../utils/constants");
const { requireAuth } = require("../utils/authMiddleware");
const { safeJsonParse } = require("../utils/helpers");
const {
  PAYTABLE,
  dealFreshHand,
  drawReplacementCards,
  evaluateVideoPokerHand
} = require("../utils/videoPoker");
const { parseBetAmount, validateBetAmount } = require("../utils/validation");

const router = express.Router();

function activeHandPayload(row) {
  if (!row) {
    return null;
  }

  return {
    betId: row.bet_id,
    betAmount: row.bet_amount,
    cards: safeJsonParse(row.initial_cards_json, []),
    createdAt: row.created_at
  };
}

router.get("/state", requireAuth, async (req, res) => {
  const [activeHand, history, user] = await Promise.all([
    repository.getUserVideoPokerHand(req.session.userId),
    repository.listRecentGameBets(req.session.userId, "video-poker", 8),
    repository.getUserProfile(req.session.userId)
  ]);

  return res.json({
    paytable: PAYTABLE,
    activeHand: activeHandPayload(activeHand),
    history,
    user
  });
});

router.post("/deal", requireAuth, async (req, res) => {
  const amount = parseBetAmount(req.body.amount);
  const config = ROOM_CONFIG["video-poker"];
  const existing = await repository.getUserVideoPokerHand(req.session.userId);

  if (existing) {
    return res.status(400).json({
      error: "Finish the active Video Poker hand before dealing again."
    });
  }

  if (!validateBetAmount(amount) || amount < config.minBet || amount > config.maxBet) {
    return res.status(400).json({
      error: "Choose a valid fake-credit Video Poker bet."
    });
  }

  const balanceAdjusted = await repository.adjustCredits(req.session.userId, -amount);

  if (!balanceAdjusted) {
    return res.status(400).json({
      error: "You do not have enough fake credits for that hand."
    });
  }

  const { initialCards, remainingDeck } = dealFreshHand();
  const betId = await repository.createBet({
    userId: req.session.userId,
    gameType: "video-poker",
    betType: "jacks-or-better",
    betValue: "5-card-draw",
    amount
  });

  await repository.saveUserVideoPokerHand(req.session.userId, {
    betId,
    betAmount: amount,
    initialCards,
    remainingDeck
  });

  const user = await repository.getUserProfile(req.session.userId);

  return res.json({
    message: "Cards dealt. Choose which cards to hold before the draw.",
    paytable: PAYTABLE,
    activeHand: {
      betId,
      betAmount: amount,
      cards: initialCards
    },
    user
  });
});

router.post("/draw", requireAuth, async (req, res) => {
  const row = await repository.getUserVideoPokerHand(req.session.userId);

  if (!row) {
    return res.status(400).json({
      error: "No active Video Poker hand is waiting for a draw."
    });
  }

  const heldIndexes = Array.isArray(req.body.heldIndexes)
    ? req.body.heldIndexes.map((value) => Number.parseInt(value, 10)).filter(Number.isInteger)
    : [];
  const initialCards = safeJsonParse(row.initial_cards_json, []);
  const remainingDeck = safeJsonParse(row.remaining_deck_json, []);
  const { finalCards } = drawReplacementCards(initialCards, remainingDeck, heldIndexes);
  const hand = evaluateVideoPokerHand(finalCards, row.bet_amount);

  if (hand.payout > 0) {
    await repository.adjustCredits(req.session.userId, hand.payout);
  }

  await repository.settleBetById(row.bet_id, hand.outcome, hand.payout, {
    initialCards,
    finalCards,
    heldIndexes,
    handKey: hand.handKey,
    handLabel: hand.handLabel,
    multiplier: hand.multiplier,
    net: hand.payout - row.bet_amount
  });
  await repository.clearUserVideoPokerHand(req.session.userId);

  const [history, user] = await Promise.all([
    repository.listRecentGameBets(req.session.userId, "video-poker", 8),
    repository.getUserProfile(req.session.userId)
  ]);

  return res.json({
    message: hand.payout > 0
      ? `${hand.handLabel} paid ${hand.payout} fake credits.`
      : "No qualifying hand on the draw.",
    result: hand,
    finalCards,
    history,
    user,
    activeHand: null
  });
});

module.exports = router;
