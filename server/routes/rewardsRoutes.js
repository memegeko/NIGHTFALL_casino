const express = require("express");
const repository = require("../database/repository");
const progression = require("../utils/progression");
const { requireAuth } = require("../utils/authMiddleware");
const { toIsoDate } = require("../utils/helpers");

const router = express.Router();

async function fetchRewardsOverview(userId) {
  await repository.markUserLoginDay(userId);
  return progression.buildRewardsOverview(userId);
}

router.get("/overview", requireAuth, async (req, res) => {
  const payload = await fetchRewardsOverview(req.session.userId);
  res.json(payload);
});

router.post("/daily-reward", requireAuth, async (req, res) => {
  const result = await repository.claimDailyReward(req.session.userId);

  if (!result.claimed) {
    return res.status(400).json({
      error: result.reason
    });
  }

  const payload = await fetchRewardsOverview(req.session.userId);

  return res.json({
    message: `You claimed ${result.amount} fake credits from House Rewards.`,
    ...payload
  });
});

router.post("/challenges/:challengeId/claim", requireAuth, async (req, res) => {
  try {
    const challenge = await progression.claimDailyChallenge(
      req.session.userId,
      req.params.challengeId,
      toIsoDate()
    );
    const credited = await repository.adjustCredits(req.session.userId, challenge.reward);

    if (!credited) {
      return res.status(400).json({
        error: "Could not apply the fake-credit challenge reward."
      });
    }

    await repository.addRewardHistory(
      req.session.userId,
      "daily_challenge",
      challenge.id,
      challenge.title,
      challenge.reward,
      {
        day: toIsoDate(),
        gameType: challenge.gameType || "all",
        fakeCreditsOnly: true
      }
    );

    const payload = await fetchRewardsOverview(req.session.userId);

    return res.json({
      message: `${challenge.title} reward claimed: +${challenge.reward} fake credits.`,
      ...payload
    });
  } catch (error) {
    return res.status(400).json({
      error: error.message || "Challenge reward could not be claimed."
    });
  }
});

router.post("/achievements/:achievementId/claim", requireAuth, async (req, res) => {
  try {
    const achievement = await progression.claimAchievement(
      req.session.userId,
      req.params.achievementId
    );
    const credited = await repository.adjustCredits(req.session.userId, achievement.reward);

    if (!credited) {
      return res.status(400).json({
        error: "Could not apply the fake-credit achievement reward."
      });
    }

    await repository.addRewardHistory(
      req.session.userId,
      "achievement",
      achievement.id,
      achievement.title,
      achievement.reward,
      {
        category: achievement.category,
        gameType: achievement.gameType || "all",
        fakeCreditsOnly: true
      }
    );

    const payload = await fetchRewardsOverview(req.session.userId);

    return res.json({
      message: `${achievement.title} unlocked: +${achievement.reward} fake credits.`,
      ...payload
    });
  } catch (error) {
    return res.status(400).json({
      error: error.message || "Achievement reward could not be claimed."
    });
  }
});

module.exports = router;
