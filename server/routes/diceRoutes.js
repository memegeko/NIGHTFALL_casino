const express = require("express");
const repository = require("../database/repository");
const { ROOM_CONFIG } = require("../utils/constants");
const { requireAuth } = require("../utils/authMiddleware");
const { parseBetAmount, validateBetAmount } = require("../utils/validation");
const {
  getDiceConfig,
  resolveDiceRoll,
  sanitizeTarget,
  validateDiceMode
} = require("../utils/dice");

const router = express.Router();
const LAST_RESULT_KEY = "diceLastResult";

function parseTargetInput(value) {
  return sanitizeTarget(value);
}

function lastResult(req) {
  return req.session?.[LAST_RESULT_KEY] || null;
}

async function responsePayload(req) {
  const [history, user] = await Promise.all([
    repository.listRecentGameBets(req.session.userId, "dice", 10),
    repository.getUserProfile(req.session.userId)
  ]);

  return {
    config: getDiceConfig(),
    history,
    lastResult: lastResult(req),
    user
  };
}

router.get("/state", requireAuth, async (req, res) => {
  return res.json(await responsePayload(req));
});

router.post("/roll", requireAuth, async (req, res) => {
  const amount = parseBetAmount(req.body.amount);
  const mode = typeof req.body.mode === "string" ? req.body.mode.trim().toLowerCase() : "";
  const target = parseTargetInput(req.body.target);
  const config = ROOM_CONFIG.dice;

  if (!validateBetAmount(amount) || amount < config.minBet || amount > config.maxBet) {
    return res.status(400).json({
      error: "Choose a valid fake-credit wager for Dice."
    });
  }

  if (!validateDiceMode(mode)) {
    return res.status(400).json({
      error: "Choose Roll Over or Roll Under."
    });
  }

  if (Number.isNaN(target)) {
    return res.status(400).json({
      error: "Choose a valid dice target."
    });
  }

  const balanceAdjusted = await repository.adjustCredits(req.session.userId, -amount);

  if (!balanceAdjusted) {
    return res.status(400).json({
      error: "You do not have enough fake credits for that Dice roll."
    });
  }

  const result = resolveDiceRoll({
    amount,
    mode,
    target
  });

  if (result.payout > 0) {
    await repository.adjustCredits(req.session.userId, result.payout);
  }

  const betId = await repository.createBet({
    userId: req.session.userId,
    gameType: "dice",
    betType: mode,
    betValue: result.target.toFixed(2),
    amount
  });

  await repository.settleBetById(betId, result.outcome, result.payout, {
    amount,
    mode: result.mode,
    target: result.target,
    roll: result.roll,
    winChance: result.winChance,
    multiplier: result.multiplier,
    expectedPayout: result.expectedPayout,
    net: result.net
  });

  if (req.session) {
    req.session[LAST_RESULT_KEY] = {
      ...result,
      amount,
      createdAt: new Date().toISOString()
    };
  }

  const payload = await responsePayload(req);

  return res.json({
    ...payload,
    result: {
      ...result,
      amount,
      createdAt: new Date().toISOString()
    },
    message: result.won
      ? `Roll ${result.roll.toFixed(2)} cleared for ${result.payout} fake credits.`
      : `Roll ${result.roll.toFixed(2)} missed the target.`
  });
});

module.exports = router;
