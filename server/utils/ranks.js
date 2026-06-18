const RANK_LADDER = [
  { key: "bronze", label: "Bronze", minPoints: 0, accent: "rank-bronze" },
  { key: "silver", label: "Silver", minPoints: 300, accent: "rank-silver" },
  { key: "gold", label: "Gold", minPoints: 900, accent: "rank-gold" },
  { key: "platinum", label: "Platinum", minPoints: 2200, accent: "rank-platinum" },
  { key: "vip", label: "VIP", minPoints: 4500, accent: "rank-vip" },
  { key: "black-card", label: "Black Card", minPoints: 8000, accent: "rank-black-card" }
];

function rankPointsForTotals({
  totalRoundsPlayed = 0,
  totalBetsPlaced = 0,
  totalWagered = 0,
  rewardClaims = 0
}) {
  return (totalRoundsPlayed * 10) +
    (totalBetsPlaced * 2) +
    Math.floor(totalWagered / 100) +
    (rewardClaims * 15);
}

function getCurrentRank(points = 0) {
  let current = RANK_LADDER[0];

  for (const rank of RANK_LADDER) {
    if (points >= rank.minPoints) {
      current = rank;
    } else {
      break;
    }
  }

  return current;
}

function getNextRank(points = 0) {
  return RANK_LADDER.find((rank) => rank.minPoints > points) || null;
}

function summarizeRank(points = 0) {
  const current = getCurrentRank(points);
  const next = getNextRank(points);
  const currentFloor = current.minPoints;
  const nextFloor = next ? next.minPoints : current.minPoints;
  const span = Math.max(1, nextFloor - currentFloor);
  const progressIntoRank = Math.max(0, points - currentFloor);
  const progressPercent = next
    ? Math.max(0, Math.min(100, Math.round((progressIntoRank / span) * 100)))
    : 100;

  return {
    points,
    currentRank: current,
    nextRank: next,
    progressIntoRank,
    progressNeeded: next ? Math.max(0, next.minPoints - points) : 0,
    progressPercent,
    ladder: RANK_LADDER
  };
}

module.exports = {
  RANK_LADDER,
  getCurrentRank,
  getNextRank,
  rankPointsForTotals,
  summarizeRank
};
