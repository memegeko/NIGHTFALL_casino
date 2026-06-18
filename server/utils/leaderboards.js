const { getDb } = require("../database/db");
const { avatarByKey, titleByKey } = require("./playerFlair");
const { summarizeRank } = require("./ranks");

const LEADERBOARD_DEFINITIONS = [
  {
    id: "richest_players",
    title: "Richest Players",
    description: "Highest current fake-credit balance on the floor.",
    statLabel: "Balance",
    category: "general",
    valueType: "credits",
    orderBy: "ub.credits DESC, u.username ASC",
    selectValue: "ub.credits AS metric_value",
    joins: "JOIN user_balances ub ON ub.user_id = u.id"
  },
  {
    id: "biggest_total_wins",
    title: "Biggest Total Wins",
    description: "Largest lifetime fake-credit winnings across all games.",
    statLabel: "Credits won",
    category: "general",
    valueType: "credits",
    orderBy: "up.total_credits_won DESC, u.username ASC",
    selectValue: "up.total_credits_won AS metric_value"
  },
  {
    id: "most_games_played",
    title: "Most Games Played",
    description: "Players with the deepest total round history.",
    statLabel: "Rounds",
    category: "general",
    valueType: "number",
    orderBy: "up.total_rounds_played DESC, u.username ASC",
    selectValue: "up.total_rounds_played AS metric_value"
  },
  {
    id: "best_current_streak",
    title: "Best Current Streak",
    description: "Longest active login streak on the Nightfall ledger.",
    statLabel: "Streak",
    category: "general",
    valueType: "days",
    orderBy: "urs.login_streak_current DESC, u.username ASC",
    selectValue: "urs.login_streak_current AS metric_value",
    joins: "LEFT JOIN user_reward_state urs ON urs.user_id = u.id"
  },
  {
    id: "highest_rank",
    title: "Highest Rank",
    description: "Top rank progress based on lifetime activity.",
    statLabel: "Rank points",
    category: "general",
    valueType: "rank",
    orderBy: "up.rank_points DESC, u.username ASC",
    selectValue: "up.rank_points AS metric_value"
  },
  {
    id: "most_rewards_claimed",
    title: "Most Rewards Claimed",
    description: "Players collecting the most House Rewards and milestone payouts.",
    statLabel: "Claims",
    category: "general",
    valueType: "number",
    orderBy: "metric_value DESC, u.username ASC",
    selectValue: "COUNT(rh.id) AS metric_value",
    joins: "LEFT JOIN reward_history rh ON rh.user_id = u.id"
  },
  {
    id: "biggest_blackjack_win",
    title: "Biggest Blackjack Win",
    description: "Largest single blackjack win on record.",
    statLabel: "Best win",
    category: "blackjack",
    valueType: "credits",
    gameType: "blackjack"
  },
  {
    id: "biggest_roulette_hit",
    title: "Biggest Roulette Hit",
    description: "Largest roulette payout recorded on the wheel.",
    statLabel: "Best hit",
    category: "roulette",
    valueType: "credits",
    gameType: "roulette"
  },
  {
    id: "biggest_slots_payout",
    title: "Biggest Slots Payout",
    description: "Largest solo slots payout recorded.",
    statLabel: "Best payout",
    category: "slots",
    valueType: "credits",
    gameType: "slots"
  },
  {
    id: "biggest_video_poker_payout",
    title: "Biggest Video Poker Payout",
    description: "Largest Jacks or Better payout recorded.",
    statLabel: "Best hand",
    category: "video-poker",
    valueType: "credits",
    gameType: "video-poker"
  },
  {
    id: "biggest_craps_win",
    title: "Biggest Craps Win",
    description: "Largest craps result posted on the rail.",
    statLabel: "Best win",
    category: "craps",
    valueType: "credits",
    gameType: "craps"
  },
  {
    id: "biggest_plinko_win",
    title: "Biggest Plinko Multiplier Win",
    description: "Largest Plinko win logged from the multiplier board.",
    statLabel: "Best drop",
    category: "plinko",
    valueType: "credits",
    gameType: "plinko"
  },
  {
    id: "biggest_keno_hit",
    title: "Biggest Keno Hit",
    description: "Largest Keno hit recorded on the number board.",
    statLabel: "Best draw",
    category: "keno",
    valueType: "credits",
    gameType: "keno"
  },
  {
    id: "biggest_baccarat_win",
    title: "Biggest Baccarat Win",
    description: "Largest baccarat salon result recorded.",
    statLabel: "Best salon win",
    category: "baccarat",
    valueType: "credits",
    gameType: "baccarat"
  }
];

function definitionById(categoryId) {
  return LEADERBOARD_DEFINITIONS.find((entry) => entry.id === categoryId) || LEADERBOARD_DEFINITIONS[0];
}

function baseIdentitySelect() {
  return `
    u.id,
    u.username,
    usp.avatar_key,
    usp.selected_title_key,
    up.current_rank,
    up.rank_points
  `;
}

function mapEntry(row, definition, index, currentUserId) {
  return {
    position: index + 1,
    userId: row.id,
    username: row.username,
    avatarKey: row.avatar_key || avatarByKey().key,
    titleKey: row.selected_title_key || titleByKey().key,
    titleLabel: titleByKey(row.selected_title_key).label,
    currentRank: row.current_rank || "bronze",
    rank: summarizeRank(row.rank_points || 0).currentRank,
    value: row.metric_value || 0,
    valueType: definition.valueType,
    statLabel: definition.statLabel,
    isCurrentUser: row.id === currentUserId
  };
}

async function queryGeneralLeaderboard(definition, limit, currentUserId) {
  const db = await getDb();
  const joins = [
    definition.joins || "",
    "LEFT JOIN user_social_profile usp ON usp.user_id = u.id",
    "LEFT JOIN user_progress up ON up.user_id = u.id"
  ].filter(Boolean).join("\n");

  const rows = await db.all(
    `
      SELECT
        ${baseIdentitySelect()},
        ${definition.selectValue}
      FROM users u
      ${joins}
      GROUP BY u.id
      ORDER BY ${definition.orderBy}
      LIMIT ?
    `,
    limit
  );

  return rows.map((row, index) => mapEntry(row, definition, index, currentUserId));
}

async function queryGameLeaderboard(definition, limit, currentUserId) {
  const db = await getDb();
  const rows = await db.all(
    `
      SELECT
        u.id,
        u.username,
        usp.avatar_key,
        usp.selected_title_key,
        up.current_rank,
        up.rank_points,
        ugs.biggest_win AS metric_value
      FROM user_game_stats ugs
      JOIN users u ON u.id = ugs.user_id
      LEFT JOIN user_social_profile usp ON usp.user_id = u.id
      LEFT JOIN user_progress up ON up.user_id = u.id
      WHERE ugs.game_type = ?
      ORDER BY ugs.biggest_win DESC, u.username ASC
      LIMIT ?
    `,
    definition.gameType,
    limit
  );

  return rows.map((row, index) => mapEntry(row, definition, index, currentUserId));
}

async function getLeaderboard(categoryId, currentUserId = null, limit = 25) {
  const definition = definitionById(categoryId);
  const entries = definition.gameType
    ? await queryGameLeaderboard(definition, limit, currentUserId)
    : await queryGeneralLeaderboard(definition, limit, currentUserId);

  return {
    category: definition,
    entries
  };
}

async function getLeaderboardPreview(currentUserId = null) {
  const previewIds = [
    "richest_players",
    "highest_rank",
    "biggest_baccarat_win"
  ];
  const sections = [];

  for (const categoryId of previewIds) {
    const result = await getLeaderboard(categoryId, currentUserId, 5);
    sections.push(result);
  }

  return sections;
}

async function getUserLeaderboardHighlights(currentUserId) {
  if (!currentUserId) {
    return [];
  }

  const highlightIds = [
    "highest_rank",
    "biggest_total_wins",
    "biggest_baccarat_win"
  ];
  const highlights = [];

  for (const categoryId of highlightIds) {
    const result = await getLeaderboard(categoryId, currentUserId, 2500);
    const found = result.entries.find((entry) => entry.userId === currentUserId);

    if (found) {
      highlights.push({
        categoryId,
        title: result.category.title,
        statLabel: result.category.statLabel,
        position: found.position,
        value: found.value,
        valueType: found.valueType
      });
    }
  }

  return highlights.sort((left, right) => left.position - right.position);
}

module.exports = {
  LEADERBOARD_DEFINITIONS,
  definitionById,
  getLeaderboard,
  getLeaderboardPreview,
  getUserLeaderboardHighlights
};
