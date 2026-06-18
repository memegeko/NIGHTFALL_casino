const express = require("express");
const repository = require("../database/repository");
const { ROOM_CONFIG } = require("../utils/constants");
const { requireAuth } = require("../utils/authMiddleware");
const { parseBetAmount, validateBetAmount } = require("../utils/validation");
const {
  buildRoundSnapshot,
  cancelCrashBet,
  cashoutCrashBet,
  getCrashConfig,
  placeCrashBet,
  sanitizeAutoCashout
} = require("../utils/crash");

const router = express.Router();

async function responsePayload(userId) {
  const [user, history] = await Promise.all([
    repository.getUserProfile(userId),
    repository.listRecentGameBets(userId, "crash", 12)
  ]);

  return {
    config: getCrashConfig(),
    ...buildRoundSnapshot(userId),
    history,
    user
  };
}

router.get("/state", requireAuth, async (req, res) => {
  return res.json(await responsePayload(req.session.userId));
});

router.post("/join", requireAuth, async (req, res) => {
  const config = ROOM_CONFIG.crash || {};
  const amount = parseBetAmount(req.body.amount);
  const autoCashout = sanitizeAutoCashout(req.body.autoCashout);

  if (!validateBetAmount(amount) || amount < (config.minBet || 25) || amount > (config.maxBet || 500)) {
    return res.status(400).json({
      error: "Choose a valid fake-credit wager for Crash."
    });
  }

  if (Number.isNaN(autoCashout)) {
    return res.status(400).json({
      error: "Choose a valid Crash auto cashout multiplier."
    });
  }

  try {
    const result = await placeCrashBet({
      userId: req.session.userId,
      username: req.session.username,
      amount,
      autoCashout
    });

    return res.json({
      ...(await responsePayload(req.session.userId)),
      placement: result.placement,
      message: result.placement === "current"
        ? "Crash bet locked for the next lift."
        : "Crash bet queued for the following round."
    });
  } catch (error) {
    return res.status(400).json({
      error: error.message || "Crash could not lock that bet."
    });
  }
});

router.post("/cancel", requireAuth, async (req, res) => {
  try {
    const entry = await cancelCrashBet(req.session.userId);

    return res.json({
      ...(await responsePayload(req.session.userId)),
      message: `Crash bet for ${entry.amount} fake credits was cancelled.`
    });
  } catch (error) {
    return res.status(400).json({
      error: error.message || "Crash could not cancel that bet."
    });
  }
});

router.post("/cashout", requireAuth, async (req, res) => {
  try {
    const entry = await cashoutCrashBet(req.session.userId);

    return res.json({
      ...(await responsePayload(req.session.userId)),
      message: `Cashout cleared at ${Number(entry.cashoutMultiplier || 1).toFixed(2)}x.`
    });
  } catch (error) {
    return res.status(400).json({
      error: error.message || "Crash cashout failed."
    });
  }
});

module.exports = router;
