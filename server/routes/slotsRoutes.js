const express = require("express");
const repository = require("../database/repository");
const { requireAuth } = require("../utils/authMiddleware");
const { spinSlotReels } = require("../utils/gameLogic");
const { parseBetAmount, validateBetAmount } = require("../utils/validation");

const router = express.Router();

router.post("/spin", requireAuth, async (req, res) => {
  const lines = parseBetAmount(req.body.lines);
  const amountPerLine = parseBetAmount(req.body.amountPerLine ?? req.body.amount);
  const totalBet = Number.isInteger(lines) && Number.isInteger(amountPerLine)
    ? lines * amountPerLine
    : NaN;

  if (![1, 3, 5].includes(lines) || !validateBetAmount(amountPerLine) || !validateBetAmount(totalBet)) {
    return res.status(400).json({
      error: "Enter a valid fake-credit line setup."
    });
  }

  const balanceAdjusted = await repository.adjustCredits(req.session.userId, -totalBet);

  if (!balanceAdjusted) {
    return res.status(400).json({
      error: "You do not have enough fake credits for that spin."
    });
  }

  const result = spinSlotReels({
    amountPerLine,
    lines
  });

  if (result.payout > 0) {
    await repository.adjustCredits(req.session.userId, result.payout);
  }

  const betId = await repository.createBet({
    userId: req.session.userId,
    gameType: "slots",
    betType: "spin",
    betValue: result.reels.join("|"),
    amount: totalBet
  });
  await repository.settleBetById(betId, result.outcome, result.payout, {
    reels: result.reels,
    columns: result.columns,
    rows: result.rows,
    lines,
    amountPerLine,
    winningLines: result.winningLines
  });

  const user = await repository.getUserProfile(req.session.userId);
  const winningLineCopy = result.winningLines.length
    ? ` ${result.winningLines.length} payline${result.winningLines.length === 1 ? "" : "s"} connected.`
    : "";

  return res.json({
    result,
    user,
    message: result.payout > 0
      ? `The reels hit for ${result.payout} fake credits.${winningLineCopy}`
      : "No payout on that spin."
  });
});

module.exports = router;
