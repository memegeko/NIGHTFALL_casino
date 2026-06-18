const express = require("express");
const repository = require("../database/repository");
const { ROOM_CONFIG } = require("../utils/constants");
const { requireAuth } = require("../utils/authMiddleware");
const { parseBetAmount, validateBetAmount } = require("../utils/validation");
const {
  activeRoundPayload,
  cashoutChickenRound,
  createChickenRound,
  getChickenConfig,
  settledRoundPayload,
  stepChickenRound,
  validateChickenDifficulty
} = require("../utils/chicken");

const router = express.Router();
const ROUND_KEY = "chickenRound";
const LAST_RESULT_KEY = "chickenLastResult";

function activeRound(req) {
  return req.session?.[ROUND_KEY] || null;
}

function clearRound(req) {
  if (req.session) {
    delete req.session[ROUND_KEY];
  }
}

function lastResult(req) {
  return req.session?.[LAST_RESULT_KEY] || null;
}

function storeLastResult(req, result) {
  if (req.session) {
    req.session[LAST_RESULT_KEY] = result;
  }
}

function buildFloorStats(history, active, last) {
  const recent = [];
  const pushResult = (entry) => {
    if (!entry) {
      return;
    }
    const multiplier = Number(
      entry.currentMultiplier
      || entry.cashoutMultiplier
      || entry.resolvedPayload?.multiplier
      || entry.resolvedPayload?.currentMultiplier
      || 0
    );

    if (multiplier > 0) {
      recent.push({
        multiplier,
        outcome: entry.state || entry.outcome || entry.resolvedPayload?.outcome || "win"
      });
    }
  };

  pushResult(last);
  history.forEach(pushResult);

  const minuteSeed = Math.floor(Date.now() / 60000);
  const activePlayers = 12 + (minuteSeed % 9) + (active ? 1 : 0);
  const totalInPlay = (activePlayers * (2200 + ((minuteSeed % 7) * 180))) + (active?.amount || 0);
  const best = recent.reduce((max, entry) => Math.max(max, entry.multiplier), 1);

  return {
    activePlayers,
    totalInPlay,
    runsToday: history.length + (last ? 1 : 0),
    recentBest: best > 1 ? best : null,
    recentRuns: recent.slice(0, 8)
  };
}

async function responsePayload(req) {
  const [history, user] = await Promise.all([
    repository.listRecentGameBets(req.session.userId, "chicken", 10),
    repository.getUserProfile(req.session.userId)
  ]);

  const round = activeRound(req);
  const latest = lastResult(req);

  return {
    config: getChickenConfig(),
    activeRound: round ? activeRoundPayload(round) : null,
    lastResult: latest,
    floorStats: buildFloorStats(history, round, latest),
    history,
    user
  };
}

router.get("/state", requireAuth, async (req, res) => {
  return res.json(await responsePayload(req));
});

router.post("/start", requireAuth, async (req, res) => {
  const amount = parseBetAmount(req.body.amount);
  const difficulty = typeof req.body.difficulty === "string" ? req.body.difficulty.trim().toLowerCase() : "";
  const config = ROOM_CONFIG.chicken;

  if (activeRound(req)) {
    return res.status(400).json({
      error: "Finish the active Chicken run before starting again."
    });
  }

  if (!validateBetAmount(amount) || amount < config.minBet || amount > config.maxBet) {
    return res.status(400).json({
      error: "Choose a valid fake-credit wager for Chicken."
    });
  }

  if (!validateChickenDifficulty(difficulty)) {
    return res.status(400).json({
      error: "Choose a valid Chicken difficulty."
    });
  }

  const debited = await repository.adjustCredits(req.session.userId, -amount);

  if (!debited) {
    return res.status(400).json({
      error: "You do not have enough fake credits for that Chicken run."
    });
  }

  const betId = await repository.createBet({
    userId: req.session.userId,
    gameType: "chicken",
    betType: "crossing-run",
    betValue: difficulty,
    amount
  });

  req.session[ROUND_KEY] = createChickenRound({
    amount,
    difficulty,
    betId
  });

  return res.json({
    ...(await responsePayload(req)),
    message: "Chicken run started. Guide the runner across the floor."
  });
});

router.post("/step", requireAuth, async (req, res) => {
  const round = activeRound(req);

  if (!round) {
    return res.status(400).json({
      error: "Start a Chicken run before taking the next step."
    });
  }

  try {
    const result = stepChickenRound(round);

    if (!result.survived) {
      const settled = settledRoundPayload(round, "lose", 0, {
        hitLane: result.hitLane,
        currentLane: Math.max(0, result.hitLane - 1),
        multiplier: result.multiplier
      });

      await repository.settleBetById(round.betId, "lose", 0, {
        amount: round.amount,
        difficulty: round.difficulty,
        currentLane: settled.currentLane,
        hitLane: settled.hitLane,
        multiplier: settled.currentMultiplier,
        outcome: "lose",
        payout: 0,
        lanes: round.lanes
      });

      clearRound(req);
      storeLastResult(req, settled);

      return res.json({
        ...(await responsePayload(req)),
        result: settled,
        message: `The lane locked at row ${result.hitLane}. The run is lost.`
      });
    }

    if (result.cleared) {
      await repository.adjustCredits(req.session.userId, result.payout);

      const settled = settledRoundPayload(round, "win", result.payout, {
        currentLane: round.currentLane,
        multiplier: result.multiplier,
        clearedRoad: true
      });

      await repository.settleBetById(round.betId, "win", result.payout, {
        amount: round.amount,
        difficulty: round.difficulty,
        currentLane: settled.currentLane,
        multiplier: settled.currentMultiplier,
        outcome: "win",
        payout: result.payout,
        net: result.payout - round.amount,
        clearedRoad: true,
        lanes: round.lanes
      });

      clearRound(req);
      storeLastResult(req, settled);

      return res.json({
        ...(await responsePayload(req)),
        result: settled,
        message: `Road cleared for ${result.payout.toLocaleString()} fake credits.`
      });
    }

    return res.json({
      ...(await responsePayload(req)),
      message: `Safe crossing. Lane ${result.lane} cleared at ${result.multiplier.toFixed(2)}x.`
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
      error: "No active Chicken run is available for collect."
    });
  }

  try {
    const cashout = cashoutChickenRound(round);

    await repository.adjustCredits(req.session.userId, cashout.payout);

    const settled = settledRoundPayload(round, "win", cashout.payout, {
      currentLane: cashout.currentLane,
      multiplier: cashout.multiplier,
      cashout: true
    });

    await repository.settleBetById(round.betId, "win", cashout.payout, {
      amount: round.amount,
      difficulty: round.difficulty,
      currentLane: settled.currentLane,
      multiplier: settled.currentMultiplier,
      payout: cashout.payout,
      net: cashout.net,
      cashout: true,
      lanes: round.lanes
    });

    clearRound(req);
    storeLastResult(req, settled);

    return res.json({
      ...(await responsePayload(req)),
      result: settled,
      message: `Collect locked at ${cashout.multiplier.toFixed(2)}x for ${cashout.payout.toLocaleString()} fake credits.`
    });
  } catch (error) {
    return res.status(400).json({
      error: error.message
    });
  }
});

module.exports = router;
