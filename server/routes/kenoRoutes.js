const express = require("express");
const repository = require("../database/repository");
const { ROOM_CONFIG } = require("../utils/constants");
const { requireAuth } = require("../utils/authMiddleware");
const { getKenoConfig, normalizeKenoSelection, runKenoDraw, validateKenoSelection } = require("../utils/keno");
const { parseBetAmount, validateBetAmount } = require("../utils/validation");

const router = express.Router();

router.get("/config", requireAuth, async (req, res) => {
  const [history, user] = await Promise.all([
    repository.listRecentGameBets(req.session.userId, "keno", 8),
    repository.getUserProfile(req.session.userId)
  ]);

  return res.json({
    config: getKenoConfig(),
    history,
    user
  });
});

router.post("/draw", requireAuth, async (req, res) => {
  const amount = parseBetAmount(req.body.amount);
  const picks = normalizeKenoSelection(req.body.picks || []);
  const config = ROOM_CONFIG.keno;

  if (!validateBetAmount(amount) || amount < config.minBet || amount > config.maxBet) {
    return res.status(400).json({
      error: "Choose a valid fake-credit Keno bet."
    });
  }

  if (!validateKenoSelection(picks)) {
    return res.status(400).json({
      error: "Pick between 1 and 10 unique Keno numbers."
    });
  }

  const balanceAdjusted = await repository.adjustCredits(req.session.userId, -amount);

  if (!balanceAdjusted) {
    return res.status(400).json({
      error: "You do not have enough fake credits for that Keno draw."
    });
  }

  const result = runKenoDraw(picks, amount);

  if (result.payout > 0) {
    await repository.adjustCredits(req.session.userId, result.payout);
  }

  const betId = await repository.createBet({
    userId: req.session.userId,
    gameType: "keno",
    betType: "number-pick",
    betValue: String(picks.length),
    amount
  });

  await repository.settleBetById(betId, result.outcome, result.payout, {
    picks: result.picks,
    drawNumbers: result.drawNumbers,
    matches: result.matches,
    matchCount: result.matchCount,
    multiplier: result.multiplier,
    net: result.payout - amount
  });

  const [history, user] = await Promise.all([
    repository.listRecentGameBets(req.session.userId, "keno", 8),
    repository.getUserProfile(req.session.userId)
  ]);

  return res.json({
    message: result.payout > 0
      ? `Keno matched ${result.matchCount} numbers and paid ${result.payout} fake credits.`
      : `Keno matched ${result.matchCount} numbers. No payout on that draw.`,
    result,
    history,
    user
  });
});

module.exports = router;
