const express = require("express");
const repository = require("../database/repository");
const { requireAuth } = require("../utils/authMiddleware");
const { getLuckyWheelState, spinLuckyWheel } = require("../utils/luckyWheel");
const { toIsoDate } = require("../utils/helpers");

const router = express.Router();

router.get("/state", requireAuth, async (req, res) => {
  const state = await getLuckyWheelState(req.session.userId, toIsoDate());
  return res.json(state);
});

router.post("/spin", requireAuth, async (req, res) => {
  try {
    const result = await spinLuckyWheel(req.session.userId, toIsoDate());

    await repository.adjustCredits(req.session.userId, result.reward.amount);
    await repository.addRewardHistory(
      req.session.userId,
      "lucky_wheel",
      result.reward.key,
      `Lucky Wheel · ${result.reward.label}`,
      result.reward.amount,
      {
        day: toIsoDate(),
        fakeCreditsOnly: true
      }
    );

    const user = await repository.getUserProfile(req.session.userId);

    return res.json({
      message: `Lucky Wheel paid ${result.reward.amount} fake credits.`,
      reward: result.reward,
      winningSegmentIndex: result.winningSegmentIndex,
      luckyWheel: result.wheelState,
      user
    });
  } catch (error) {
    return res.status(400).json({
      error: error.message || "Lucky Wheel is unavailable right now."
    });
  }
});

module.exports = router;
