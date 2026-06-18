const express = require("express");
const repository = require("../database/repository");
const { ROOM_CONFIG } = require("../utils/constants");
const { requireAuth } = require("../utils/authMiddleware");
const { parseBetAmount, validateBetAmount } = require("../utils/validation");
const {
  activeRoundPayload,
  createMinesRound,
  getMinesConfig,
  revealRoundTile,
  settledRoundPayload,
  validateMineCount,
  validateTileIndex
} = require("../utils/mines");

const router = express.Router();
const SESSION_KEY = "minesRound";

function activeRound(req) {
  return req.session?.[SESSION_KEY] || null;
}

function clearRound(req) {
  if (req.session) {
    delete req.session[SESSION_KEY];
  }
}

async function responsePayload(req) {
  const [history, user] = await Promise.all([
    repository.listRecentGameBets(req.session.userId, "mines", 8),
    repository.getUserProfile(req.session.userId)
  ]);

  return {
    config: getMinesConfig(),
    activeRound: activeRound(req) ? activeRoundPayload(activeRound(req)) : null,
    history,
    user
  };
}

router.get("/state", requireAuth, async (req, res) => {
  return res.json(await responsePayload(req));
});

router.post("/start", requireAuth, async (req, res) => {
  const amount = parseBetAmount(req.body.amount);
  const mines = parseBetAmount(req.body.mines);
  const config = ROOM_CONFIG.mines;

  if (activeRound(req)) {
    return res.status(400).json({
      error: "Finish the active Mines round before starting again."
    });
  }

  if (!validateBetAmount(amount) || amount < config.minBet || amount > config.maxBet) {
    return res.status(400).json({
      error: "Choose a valid fake-credit wager for Mines."
    });
  }

  if (!validateMineCount(mines)) {
    return res.status(400).json({
      error: "Choose between 1 and 24 mines."
    });
  }

  const balanceAdjusted = await repository.adjustCredits(req.session.userId, -amount);

  if (!balanceAdjusted) {
    return res.status(400).json({
      error: "You do not have enough fake credits for that Mines round."
    });
  }

  const betId = await repository.createBet({
    userId: req.session.userId,
    gameType: "mines",
    betType: "grid-round",
    betValue: String(mines),
    amount
  });

  req.session[SESSION_KEY] = createMinesRound({
    betId,
    amount,
    mines
  });

  const payload = await responsePayload(req);

  return res.json({
    ...payload,
    message: "Mines round started. Pick a tile and press your luck."
  });
});

router.post("/reveal", requireAuth, async (req, res) => {
  const tileIndex = parseBetAmount(req.body.tileIndex);
  const round = activeRound(req);

  if (!round) {
    return res.status(400).json({
      error: "Start a Mines round before revealing tiles."
    });
  }

  if (!validateTileIndex(tileIndex)) {
    return res.status(400).json({
      error: "Choose a valid tile."
    });
  }

  try {
    const reveal = revealRoundTile(round, tileIndex);

    if (reveal.hitMine) {
      await repository.settleBetById(round.betId, "lose", 0, {
        amount: round.amount,
        mines: round.mines,
        gems: round.gems,
        revealedCount: round.revealedSafeTiles.length,
        revealedSafeTiles: round.revealedSafeTiles,
        revealedMineTile: round.revealedMineTile,
        board: settledRoundPayload(round, "lose", 0).board
      });

      const result = settledRoundPayload(round, "lose", 0);
      clearRound(req);
      const payload = await responsePayload(req);

      return res.json({
        ...payload,
        result,
        message: "Mine hit. The round is lost."
      });
    }

    if (reveal.safeCleared) {
      const payout = reveal.currentPayout;

      if (payout > 0) {
        await repository.adjustCredits(req.session.userId, payout);
      }

      await repository.settleBetById(round.betId, "win", payout, {
        amount: round.amount,
        mines: round.mines,
        gems: round.gems,
        revealedCount: round.revealedSafeTiles.length,
        multiplier: reveal.currentMultiplier,
        payout,
        net: payout - round.amount,
        revealedSafeTiles: round.revealedSafeTiles,
        board: settledRoundPayload(round, "win", payout, { clearedBoard: true }).board
      });

      const result = settledRoundPayload(round, "win", payout, {
        clearedBoard: true
      });
      clearRound(req);
      const payload = await responsePayload(req);

      return res.json({
        ...payload,
        result,
        message: `All safe tiles cleared for ${payout} fake credits.`
      });
    }

    const payload = await responsePayload(req);

    return res.json({
      ...payload,
      message: `Safe pick. ${reveal.revealedCount} gem${reveal.revealedCount === 1 ? "" : "s"} revealed.`
    });
  } catch (error) {
    return res.status(400).json({
      error: error.message
    });
  }
});

router.post("/cashout", requireAuth, async (req, res) => {
  const round = activeRound(req);

  if (!round) {
    return res.status(400).json({
      error: "No active Mines round is available for cashout."
    });
  }

  if (!round.revealedSafeTiles.length) {
    return res.status(400).json({
      error: "Reveal at least one safe tile before cashing out."
    });
  }

  const live = activeRoundPayload(round);
  const payout = live.currentPayout;

  if (payout > 0) {
    await repository.adjustCredits(req.session.userId, payout);
  }

  await repository.settleBetById(round.betId, "win", payout, {
    amount: round.amount,
    mines: round.mines,
    gems: round.gems,
    revealedCount: round.revealedSafeTiles.length,
    multiplier: live.currentMultiplier,
    payout,
    net: payout - round.amount,
    cashout: true,
    revealedSafeTiles: round.revealedSafeTiles,
    board: settledRoundPayload(round, "win", payout, { cashout: true }).board
  });

  const result = settledRoundPayload(round, "win", payout, {
    cashout: true
  });
  clearRound(req);
  const payload = await responsePayload(req);

  return res.json({
    ...payload,
    result,
    message: `Cashout locked for ${payout} fake credits.`
  });
});

module.exports = router;
