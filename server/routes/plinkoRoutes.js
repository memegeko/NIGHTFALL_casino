const express = require("express");
const repository = require("../database/repository");
const { requireAuth } = require("../utils/authMiddleware");
const { dropPlinkoBall, getPlinkoConfig } = require("../utils/gameLogic");
const {
  parseBetAmount,
  validateBetAmount,
  validatePlinkoBetValue,
  validatePlinkoRisk,
  validatePlinkoRows
} = require("../utils/validation");

const router = express.Router();

router.get("/config", requireAuth, async (req, res) => {
  const history = await repository.listRecentGameBets(req.session.userId, "plinko", 8);

  return res.json({
    config: getPlinkoConfig(),
    history
  });
});

router.post("/drop", requireAuth, async (req, res) => {
  const amount = parseBetAmount(req.body.amount);
  const rows = parseBetAmount(req.body.rows);
  const risk = String(req.body.risk || "").toLowerCase();

  if (!validateBetAmount(amount) || !validatePlinkoBetValue(amount)) {
    return res.status(400).json({
      error: "Choose a valid fake-credit Plinko bet from the tray."
    });
  }

  if (!validatePlinkoRisk(risk)) {
    return res.status(400).json({
      error: "Pick a valid Plinko risk level."
    });
  }

  if (!validatePlinkoRows(rows)) {
    return res.status(400).json({
      error: "Pick a supported Plinko row count."
    });
  }

  const balanceAdjusted = await repository.adjustCredits(req.session.userId, -amount);

  if (!balanceAdjusted) {
    return res.status(400).json({
      error: "You do not have enough fake credits for that drop."
    });
  }

  const result = dropPlinkoBall(amount, risk, rows);

  if (result.payout > 0) {
    await repository.adjustCredits(req.session.userId, result.payout);
  }

  const betId = await repository.createBet({
    userId: req.session.userId,
    gameType: "plinko",
    betType: risk,
    betValue: `${rows}-rows`,
    amount
  });

  await repository.settleBetById(betId, result.outcome, result.payout, {
    rows: result.rows,
    risk: result.risk,
    slotIndex: result.slotIndex,
    multiplier: result.multiplier,
    net: result.net,
    path: result.path,
    pathSlots: result.pathSlots
  });

  const user = await repository.getUserProfile(req.session.userId);
  const history = await repository.listRecentGameBets(req.session.userId, "plinko", 8);

  return res.json({
    result,
    user,
    history,
    message: result.net > 0
      ? `Plinko landed on ${result.label}. You won ${result.payout} fake credits.`
      : `Plinko landed on ${result.label}. Fake-credit payout: ${result.payout}.`
  });
});

module.exports = router;
