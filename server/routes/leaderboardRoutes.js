const express = require("express");
const { requireAuth } = require("../utils/authMiddleware");
const { buildCasinoActivityFeed } = require("../utils/activityFeed");
const { getActiveEvents } = require("../utils/events");
const {
  LEADERBOARD_DEFINITIONS,
  getLeaderboard,
  getLeaderboardPreview
} = require("../utils/leaderboards");

const router = express.Router();

router.get("/", requireAuth, async (req, res) => {
  const categoryId = String(req.query.category || "richest_players");
  const payload = await getLeaderboard(categoryId, req.session.userId, 25);

  res.json({
    categories: LEADERBOARD_DEFINITIONS,
    activeCategory: payload.category.id,
    leaderboard: payload,
    events: getActiveEvents()
  });
});

router.get("/overview", requireAuth, async (req, res) => {
  const [sections, activity] = await Promise.all([
    getLeaderboardPreview(req.session.userId),
    buildCasinoActivityFeed(8)
  ]);

  res.json({
    categories: LEADERBOARD_DEFINITIONS,
    sections,
    activity,
    events: getActiveEvents()
  });
});

module.exports = router;
