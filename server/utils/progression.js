const { getDb } = require("../database/db");
const { DAILY_REWARD } = require("./constants");
const { safeJsonParse, toIsoDate } = require("./helpers");
const { ACHIEVEMENT_DEFINITIONS, achievementById } = require("./achievements");
const { challengeById, getActiveChallengesForDay } = require("./challenges");
const { addGlobalActivity, addUserHistory, listUserHistory } = require("./history");
const { getLuckyWheelState } = require("./luckyWheel");
const { AVATAR_PRESETS, resolveAvailableTitles, resolveSelectedTitle } = require("./playerFlair");
const { getCurrentRank, rankPointsForTotals, summarizeRank } = require("./ranks");

const HIGH_TIER_IDS = new Set(["high-roller", "elite-tables", "vip-blackroom", "million-room"]);
const GAME_TYPES = ["blackjack", "roulette", "slots", "craps", "plinko", "baccarat", "video-poker", "keno"];

function nowIso() {
  return new Date().toISOString();
}

function tomorrowIso(dayIso = toIsoDate()) {
  const date = new Date(`${dayIso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

function parseDetail(detailJson, fallback = {}) {
  return safeJsonParse(detailJson, fallback) || fallback;
}

function defaultGameDetail(gameType) {
  if (gameType === "blackjack") {
    return {
      blackjacksHit: 0
    };
  }

  if (gameType === "roulette") {
    return {
      redBetsPlaced: 0,
      blackBetsPlaced: 0,
      straightWins: 0,
      betTypeCounts: {}
    };
  }

  if (gameType === "slots") {
    return {
      totalReelSpins: 0
    };
  }

  if (gameType === "video-poker") {
    return {
      jacksOrBetterHits: 0,
      twoPairHits: 0,
      threeKindHits: 0,
      straightHits: 0,
      flushHits: 0,
      fullHouseHits: 0,
      fourKindHits: 0,
      straightFlushHits: 0,
      royalFlushHits: 0,
      betAmountCounts: {}
    };
  }

  if (gameType === "craps") {
    return {
      passLineBetsPlaced: 0,
      fieldBetsPlaced: 0,
      pointHits: 0
    };
  }

  if (gameType === "plinko") {
    return {
      highestMultiplier: 0,
      riskCounts: {
        low: 0,
        medium: 0,
        high: 0
      }
    };
  }

  if (gameType === "keno") {
    return {
      winningDraws: 0,
      bestMatchCount: 0,
      biggestHitCount: 0,
      pickCountCounts: {},
      betAmountCounts: {}
    };
  }

  if (gameType === "baccarat") {
    return {
      roomJoins: 0,
      playerBets: 0,
      bankerBets: 0,
      tieBets: 0,
      playerWins: 0,
      bankerWins: 0,
      tieWins: 0
    };
  }

  return {};
}

function cloneDetail(gameType, detailJson) {
  return {
    ...defaultGameDetail(gameType),
    ...parseDetail(detailJson, defaultGameDetail(gameType))
  };
}

async function ensureProgressRows(db, userId) {
  await db.run(
    `
      INSERT INTO user_progress (user_id)
      VALUES (?)
      ON CONFLICT (user_id) DO NOTHING
    `,
    userId
  );
}

async function ensureGameStatRow(db, userId, gameType) {
  await db.run(
    `
      INSERT INTO user_game_stats (user_id, game_type, detail_json)
      VALUES (?, ?, ?)
      ON CONFLICT (user_id, game_type) DO NOTHING
    `,
    userId,
    gameType,
    JSON.stringify(defaultGameDetail(gameType))
  );
}

async function ensureSocialProfileRow(db, userId) {
  await db.run(
    `
      INSERT INTO user_social_profile (user_id)
      VALUES (?)
      ON CONFLICT (user_id) DO NOTHING
    `,
    userId
  );
}

async function getSocialProfileRow(db, userId) {
  await ensureSocialProfileRow(db, userId);
  return db.get(
    `
      SELECT *
      FROM user_social_profile
      WHERE user_id = ?
    `,
    userId
  );
}

async function getRewardState(db, userId) {
  const row = await db.get(
    "SELECT * FROM user_reward_state WHERE user_id = ?",
    userId
  );

  if (row) {
    return {
      userId: row.user_id,
      lastLoginDate: row.last_login_date,
      loginStreakCurrent: row.login_streak_current || 0,
      loginStreakBest: row.login_streak_best || 0,
      dailyRewardStreakCurrent: row.daily_reward_streak_current || 0,
      dailyRewardStreakBest: row.daily_reward_streak_best || 0
    };
  }

  await db.run(
    "INSERT INTO user_reward_state (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING",
    userId
  );

  return {
    userId,
    lastLoginDate: null,
    loginStreakCurrent: 0,
    loginStreakBest: 0,
    dailyRewardStreakCurrent: 0,
    dailyRewardStreakBest: 0
  };
}

async function getProfile(db, userId) {
  return db.get(
    `
      SELECT u.id, u.username, u.created_at, ub.credits, ub.last_daily_reward
      FROM users u
      JOIN user_balances ub ON ub.user_id = u.id
      WHERE u.id = ?
    `,
    userId
  );
}

async function getProgressRow(db, userId) {
  await ensureProgressRows(db, userId);
  return db.get("SELECT * FROM user_progress WHERE user_id = ?", userId);
}

async function listGameStatRows(db, userId) {
  const rows = await db.all(
    `
      SELECT *
      FROM user_game_stats
      WHERE user_id = ?
      ORDER BY game_type ASC
    `,
    userId
  );

  return rows.map((row) => ({
    gameType: row.game_type,
    roundsPlayed: row.rounds_played || 0,
    wins: row.wins || 0,
    losses: row.losses || 0,
    pushes: row.pushes || 0,
    betsPlaced: row.bets_placed || 0,
    totalWagered: row.total_wagered || 0,
    totalCreditsWon: row.total_credits_won || 0,
    totalCreditsLost: row.total_credits_lost || 0,
    biggestWin: row.biggest_win || 0,
    detail: cloneDetail(row.game_type, row.detail_json)
  }));
}

async function saveProgressSnapshot(db, userId, snapshot) {
  await ensureProgressRows(db, userId);

  await db.run(
    `
      UPDATE user_progress
      SET
        rank_points = ?,
        current_rank = ?,
        total_rounds_played = ?,
        total_bets_placed = ?,
        total_wagered = ?,
        total_wins = ?,
        total_losses = ?,
        total_pushes = ?,
        total_credits_won = ?,
        total_credits_lost = ?,
        biggest_single_win = ?,
        favorite_game = ?,
        total_rewards_earned = ?,
        public_room_joins = ?,
        private_room_joins = ?,
        high_tier_room_joins = ?,
        vip_blackroom_joins = ?,
        million_room_joins = ?,
        distinct_games_played_count = ?,
        last_backfilled_at = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    snapshot.rankPoints,
    snapshot.currentRank,
    snapshot.totalRoundsPlayed,
    snapshot.totalBetsPlaced,
    snapshot.totalWagered,
    snapshot.totalWins,
    snapshot.totalLosses,
    snapshot.totalPushes,
    snapshot.totalCreditsWon,
    snapshot.totalCreditsLost,
    snapshot.biggestSingleWin,
    snapshot.favoriteGame,
    snapshot.totalRewardsEarned,
    snapshot.publicRoomJoins,
    snapshot.privateRoomJoins,
    snapshot.highTierRoomJoins,
    snapshot.vipBlackroomJoins,
    snapshot.millionRoomJoins,
    snapshot.distinctGamesPlayedCount,
    nowIso(),
    userId
  );
}

async function saveGameStatsSnapshot(db, userId, statsByGame) {
  for (const gameType of GAME_TYPES) {
    const stat = statsByGame[gameType] || {
      roundsPlayed: 0,
      wins: 0,
      losses: 0,
      pushes: 0,
      betsPlaced: 0,
      totalWagered: 0,
      totalCreditsWon: 0,
      totalCreditsLost: 0,
      biggestWin: 0,
      detail: defaultGameDetail(gameType)
    };
    await ensureGameStatRow(db, userId, gameType);
    await db.run(
      `
        UPDATE user_game_stats
        SET
          rounds_played = ?,
          wins = ?,
          losses = ?,
          pushes = ?,
          bets_placed = ?,
          total_wagered = ?,
          total_credits_won = ?,
          total_credits_lost = ?,
          biggest_win = ?,
          detail_json = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND game_type = ?
      `,
      stat.roundsPlayed,
      stat.wins,
      stat.losses,
      stat.pushes,
      stat.betsPlaced,
      stat.totalWagered,
      stat.totalCreditsWon,
      stat.totalCreditsLost,
      stat.biggestWin,
      JSON.stringify(stat.detail || defaultGameDetail(gameType)),
      userId,
      gameType
    );
  }
}

function emptyGameStat(gameType) {
  return {
    gameType,
    roundsPlayed: 0,
    wins: 0,
    losses: 0,
    pushes: 0,
    betsPlaced: 0,
    totalWagered: 0,
    totalCreditsWon: 0,
    totalCreditsLost: 0,
    biggestWin: 0,
    detail: defaultGameDetail(gameType)
  };
}

function roundKeyForBet(bet) {
  return `${bet.game_type}:${bet.round_id || bet.id}`;
}

function buildRoundBuckets(bets, gameType) {
  const buckets = new Map();

  bets
    .filter((bet) => bet.game_type === gameType)
    .forEach((bet) => {
      const key = roundKeyForBet(bet);
      const bucket = buckets.get(key) || {
        totalNet: 0
      };
      bucket.totalNet += (bet.payout || 0) - (bet.amount || 0);
      buckets.set(key, bucket);
    });

  return buckets;
}

function favoriteGameFromStats(statsByGame) {
  return Object.values(statsByGame)
    .sort((left, right) => {
      if (right.betsPlaced !== left.betsPlaced) {
        return right.betsPlaced - left.betsPlaced;
      }

      return right.roundsPlayed - left.roundsPlayed;
    })[0]?.gameType || null;
}

async function rebuildUserProgressFromHistory(userId) {
  const db = await getDb();
  await ensureProgressRows(db, userId);

  const existingProgress = await getProgressRow(db, userId);
  const existingGameRows = await listGameStatRows(db, userId);
  const existingGameStats = existingGameRows.reduce((accumulator, row) => {
    accumulator[row.gameType] = row;
    return accumulator;
  }, {});
  const bets = await db.all(
    `
      SELECT
        b.id,
        b.game_type,
        b.round_id,
        b.bet_type,
        b.bet_value,
        b.amount,
        b.payout,
        b.outcome,
        b.resolved_payload
      FROM bets b
      WHERE b.user_id = ?
      ORDER BY b.created_at ASC, b.id ASC
    `,
    userId
  );
  const rewardRows = await db.all(
    `
      SELECT reward_type, reward_key, amount
      FROM reward_history
      WHERE user_id = ?
    `,
    userId
  );

  const historicalRoomJoins = await db.get(
    `
      SELECT
        COUNT(DISTINCT CASE WHEN r.is_private = 0 THEN b.room_id END) AS public_joins,
        COUNT(DISTINCT CASE WHEN r.is_private = 1 THEN b.room_id END) AS private_joins,
        COUNT(DISTINCT CASE
          WHEN r.stake_tier_id IN ('high-roller', 'elite-tables', 'vip-blackroom', 'million-room')
          THEN b.room_id
        END) AS high_tier_joins,
        COUNT(DISTINCT CASE WHEN r.stake_tier_id = 'vip-blackroom' THEN b.room_id END) AS vip_blackroom_joins,
        COUNT(DISTINCT CASE WHEN r.stake_tier_id = 'million-room' THEN b.room_id END) AS million_room_joins
      FROM bets b
      LEFT JOIN rooms r ON r.id = b.room_id
      WHERE b.user_id = ? AND b.room_id IS NOT NULL
    `,
    userId
  );
  const baccaratRoomJoinsRow = await db.get(
    `
      SELECT COUNT(DISTINCT b.room_id) AS room_joins
      FROM bets b
      LEFT JOIN rooms r ON r.id = b.room_id
      WHERE b.user_id = ? AND r.game_type = 'baccarat' AND b.room_id IS NOT NULL
    `,
    userId
  );

  const statsByGame = GAME_TYPES.reduce((accumulator, gameType) => {
    accumulator[gameType] = emptyGameStat(gameType);
    return accumulator;
  }, {});

  let totalCreditsWon = 0;
  let totalCreditsLost = 0;
  let biggestSingleWin = 0;

  for (const bet of bets) {
    const gameType = bet.game_type;
    const stat = statsByGame[gameType] || emptyGameStat(gameType);
    const detail = stat.detail;
    const net = (bet.payout || 0) - (bet.amount || 0);
    const resolvedPayload = parseDetail(bet.resolved_payload, {});

    stat.betsPlaced += 1;
    stat.totalWagered += bet.amount || 0;
    stat.biggestWin = Math.max(stat.biggestWin, Math.max(0, net));

    if (net > 0) {
      stat.totalCreditsWon += net;
      totalCreditsWon += net;
      biggestSingleWin = Math.max(biggestSingleWin, net);
    } else if (net < 0) {
      stat.totalCreditsLost += Math.abs(net);
      totalCreditsLost += Math.abs(net);
    }

    if (gameType === "blackjack") {
      stat.roundsPlayed += 1;
      if (bet.outcome === "blackjack") {
        stat.wins += 1;
        detail.blackjacksHit += 1;
      } else if (bet.outcome === "win") {
        stat.wins += 1;
      } else if (bet.outcome === "push") {
        stat.pushes += 1;
      } else {
        stat.losses += 1;
      }
    } else if (gameType === "slots") {
      stat.roundsPlayed += 1;
      detail.totalReelSpins += 1;
      if (net > 0) {
        stat.wins += 1;
      } else {
        stat.losses += 1;
      }
    } else if (gameType === "video-poker") {
      stat.roundsPlayed += 1;
      detail.betAmountCounts[String(bet.amount || 0)] = (detail.betAmountCounts[String(bet.amount || 0)] || 0) + 1;
      if (net > 0) {
        stat.wins += 1;
      } else {
        stat.losses += 1;
      }

      if (resolvedPayload.handKey === "jacks_or_better") {
        detail.jacksOrBetterHits += 1;
      } else if (resolvedPayload.handKey === "two_pair") {
        detail.twoPairHits += 1;
      } else if (resolvedPayload.handKey === "three_of_a_kind") {
        detail.threeKindHits += 1;
      } else if (resolvedPayload.handKey === "straight") {
        detail.straightHits += 1;
      } else if (resolvedPayload.handKey === "flush") {
        detail.flushHits += 1;
      } else if (resolvedPayload.handKey === "full_house") {
        detail.fullHouseHits += 1;
      } else if (resolvedPayload.handKey === "four_of_a_kind") {
        detail.fourKindHits += 1;
      } else if (resolvedPayload.handKey === "straight_flush") {
        detail.straightFlushHits += 1;
      } else if (resolvedPayload.handKey === "royal_flush") {
        detail.royalFlushHits += 1;
      }
    } else if (gameType === "plinko") {
      stat.roundsPlayed += 1;
      if (net > 0) {
        stat.wins += 1;
      } else {
        stat.losses += 1;
      }
      detail.highestMultiplier = Math.max(detail.highestMultiplier || 0, Number(resolvedPayload.multiplier) || 0);
      if (detail.riskCounts[bet.bet_type] !== undefined) {
        detail.riskCounts[bet.bet_type] += 1;
      }
    } else if (gameType === "keno") {
      stat.roundsPlayed += 1;
      detail.betAmountCounts[String(bet.amount || 0)] = (detail.betAmountCounts[String(bet.amount || 0)] || 0) + 1;
      detail.pickCountCounts[bet.bet_value] = (detail.pickCountCounts[bet.bet_value] || 0) + 1;
      detail.bestMatchCount = Math.max(detail.bestMatchCount || 0, Number(resolvedPayload.matchCount) || 0);
      detail.biggestHitCount = Math.max(detail.biggestHitCount || 0, Number(resolvedPayload.matchCount) || 0);
      if (net > 0) {
        stat.wins += 1;
        detail.winningDraws += 1;
      } else {
        stat.losses += 1;
      }
    } else if (gameType === "roulette") {
      detail.betTypeCounts[bet.bet_type] = (detail.betTypeCounts[bet.bet_type] || 0) + 1;
      if (bet.bet_value === "outside:red") {
        detail.redBetsPlaced += 1;
      }
      if (bet.bet_value === "outside:black") {
        detail.blackBetsPlaced += 1;
      }
      if (bet.bet_type === "straight" && net > 0) {
        detail.straightWins += 1;
      }
    } else if (gameType === "craps") {
      if (bet.bet_value === "pass-line") {
        detail.passLineBetsPlaced += 1;
      }
      if (bet.bet_value === "field") {
        detail.fieldBetsPlaced += 1;
      }
      if (resolvedPayload.phaseBefore === "point" && Number(resolvedPayload.pointBefore) === Number(resolvedPayload.roll?.total) && net > 0) {
        detail.pointHits += 1;
      }
    } else if (gameType === "baccarat") {
      if (bet.bet_value === "player") {
        detail.playerBets += 1;
        if (net > 0) {
          detail.playerWins += 1;
        }
      }
      if (bet.bet_value === "banker") {
        detail.bankerBets += 1;
        if (net > 0) {
          detail.bankerWins += 1;
        }
      }
      if (bet.bet_value === "tie") {
        detail.tieBets += 1;
        if (net > 0) {
          detail.tieWins += 1;
        }
      }
    }

    statsByGame[gameType] = stat;
  }

  statsByGame.baccarat.detail.roomJoins = Math.max(
    existingGameStats.baccarat?.detail?.roomJoins || 0,
    baccaratRoomJoinsRow?.room_joins || 0
  );

  ["roulette", "craps", "baccarat"].forEach((gameType) => {
    const stat = statsByGame[gameType];
    const buckets = buildRoundBuckets(bets, gameType);

    stat.roundsPlayed = buckets.size;
    buckets.forEach((bucket) => {
      if (bucket.totalNet > 0) {
        stat.wins += 1;
      } else if (bucket.totalNet < 0) {
        stat.losses += 1;
      } else {
        stat.pushes += 1;
      }
    });
  });

  const totalRoundsPlayed = Object.values(statsByGame).reduce((sum, entry) => sum + entry.roundsPlayed, 0);
  const totalBetsPlaced = bets.length;
  const totalWagered = bets.reduce((sum, bet) => sum + (bet.amount || 0), 0);
  const totalWins = Object.values(statsByGame).reduce((sum, entry) => sum + entry.wins, 0);
  const totalLosses = Object.values(statsByGame).reduce((sum, entry) => sum + entry.losses, 0);
  const totalPushes = Object.values(statsByGame).reduce((sum, entry) => sum + entry.pushes, 0);
  const totalRewardsEarned = rewardRows.reduce((sum, row) => sum + (row.amount || 0), 0);
  const rankPoints = rankPointsForTotals({
    totalRoundsPlayed,
    totalBetsPlaced,
    totalWagered,
    rewardClaims: rewardRows.length
  });
  const currentRank = getCurrentRank(rankPoints).key;
  const favoriteGame = favoriteGameFromStats(statsByGame);
  const distinctGamesPlayedCount = Object.values(statsByGame).filter((entry) => entry.betsPlaced > 0).length;

  await saveGameStatsSnapshot(db, userId, statsByGame);
  await saveProgressSnapshot(db, userId, {
    rankPoints,
    currentRank,
    totalRoundsPlayed,
    totalBetsPlaced,
    totalWagered,
    totalWins,
    totalLosses,
    totalPushes,
    totalCreditsWon,
    totalCreditsLost,
    biggestSingleWin,
    favoriteGame,
    totalRewardsEarned,
    publicRoomJoins: Math.max(existingProgress?.public_room_joins || 0, historicalRoomJoins?.public_joins || 0),
    privateRoomJoins: Math.max(existingProgress?.private_room_joins || 0, historicalRoomJoins?.private_joins || 0),
    highTierRoomJoins: Math.max(existingProgress?.high_tier_room_joins || 0, historicalRoomJoins?.high_tier_joins || 0),
    vipBlackroomJoins: Math.max(existingProgress?.vip_blackroom_joins || 0, historicalRoomJoins?.vip_blackroom_joins || 0),
    millionRoomJoins: Math.max(existingProgress?.million_room_joins || 0, historicalRoomJoins?.million_room_joins || 0),
    distinctGamesPlayedCount
  });

  return {
    progress: await getProgressRow(db, userId),
    perGame: await listGameStatRows(db, userId)
  };
}

async function incrementProgressCounter(db, userId, column, amount = 1) {
  await ensureProgressRows(db, userId);
  await db.run(
    `
      UPDATE user_progress
      SET ${column} = ${column} + ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    amount,
    userId
  );
}

async function upsertChallengeRow(db, userId, dayIso, challengeId, patch = {}) {
  await db.run(
    `
      INSERT INTO user_daily_challenge_state (
        user_id, challenge_day, challenge_id, progress, completed_at, claimed_at, meta_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, challenge_day, challenge_id)
      DO UPDATE SET
        progress = excluded.progress,
        completed_at = COALESCE(user_daily_challenge_state.completed_at, excluded.completed_at),
        claimed_at = COALESCE(user_daily_challenge_state.claimed_at, excluded.claimed_at),
        meta_json = excluded.meta_json,
        updated_at = CURRENT_TIMESTAMP
    `,
    userId,
    dayIso,
    challengeId,
    patch.progress || 0,
    patch.completedAt || null,
    patch.claimedAt || null,
    JSON.stringify(patch.meta || {})
  );
}

async function incrementDailyChallengeProgress(db, userId, dayIso, challengeId, amount = 1) {
  const existingRows = await getDailyChallengeRows(db, userId, dayIso);
  const existing = existingRows[challengeId] || {};

  await upsertChallengeRow(db, userId, dayIso, challengeId, {
    progress: Math.max(0, (existing.progress || 0) + amount),
    completedAt: existing.completedAt || null,
    claimedAt: existing.claimedAt || null,
    meta: existing.meta || {}
  });
}

async function getDailyChallengeRows(db, userId, dayIso) {
  const rows = await db.all(
    `
      SELECT *
      FROM user_daily_challenge_state
      WHERE user_id = ? AND challenge_day = ?
    `,
    userId,
    dayIso
  );

  return rows.reduce((accumulator, row) => {
    accumulator[row.challenge_id] = {
      progress: row.progress || 0,
      completedAt: row.completed_at,
      claimedAt: row.claimed_at,
      meta: parseDetail(row.meta_json, {})
    };
    return accumulator;
  }, {});
}

async function deriveTodayMetrics(db, userId, dayIso) {
  const todayBetSummary = await db.get(
    `
      SELECT
        COUNT(*) AS total_bets,
        COUNT(DISTINCT game_type) AS distinct_game_modes,
        SUM(CASE WHEN game_type = 'blackjack' THEN 1 ELSE 0 END) AS blackjack_hands,
        SUM(CASE WHEN game_type = 'video-poker' THEN 1 ELSE 0 END) AS video_poker_hands,
        SUM(CASE WHEN game_type = 'plinko' THEN 1 ELSE 0 END) AS plinko_drops,
        SUM(CASE WHEN game_type = 'keno' THEN 1 ELSE 0 END) AS keno_draws,
        SUM(CASE WHEN payout > amount OR outcome IN ('win', 'blackjack', 'jackpot') THEN 1 ELSE 0 END) AS wins
      FROM bets
      WHERE user_id = ? AND DATE(created_at) = ?
    `,
    userId,
    dayIso
  );

  const todayRoundSummary = await db.get(
    `
      SELECT
        COUNT(DISTINCT CASE WHEN game_type = 'roulette' THEN COALESCE(round_id, id) END) AS roulette_rounds,
        COUNT(DISTINCT CASE WHEN game_type = 'craps' THEN COALESCE(round_id, id) END) AS craps_rounds,
        COUNT(DISTINCT CASE WHEN game_type = 'baccarat' THEN COALESCE(round_id, id) END) AS baccarat_rounds
      FROM bets
      WHERE user_id = ? AND DATE(created_at) = ?
    `,
    userId,
    dayIso
  );

  const todayRewardSummary = await db.get(
    `
      SELECT
        SUM(CASE WHEN reward_type = 'daily_reward' THEN 1 ELSE 0 END) AS daily_reward_claims,
        SUM(CASE WHEN reward_type = 'lucky_wheel' THEN 1 ELSE 0 END) AS lucky_wheel_spins
      FROM reward_history
      WHERE user_id = ? AND DATE(created_at) = ?
    `,
    userId,
    dayIso
  );

  const todayRoomSummary = await db.get(
    `
      SELECT
        COUNT(DISTINCT CASE WHEN r.is_private = 0 THEN b.room_id END) AS public_rooms,
        COUNT(DISTINCT CASE
          WHEN r.stake_tier_id IN ('high-roller', 'elite-tables', 'vip-blackroom', 'million-room')
          THEN b.room_id
        END) AS high_tier_rooms
      FROM bets b
      LEFT JOIN rooms r ON r.id = b.room_id
      WHERE b.user_id = ? AND DATE(b.created_at) = ?
    `,
    userId,
    dayIso
  );

  return {
    totalBets: todayBetSummary?.total_bets || 0,
    distinctGameModes: todayBetSummary?.distinct_game_modes || 0,
    blackjackHands: todayBetSummary?.blackjack_hands || 0,
    videoPokerHands: todayBetSummary?.video_poker_hands || 0,
    plinkoDrops: todayBetSummary?.plinko_drops || 0,
    kenoDraws: todayBetSummary?.keno_draws || 0,
    wins: todayBetSummary?.wins || 0,
    rouletteRounds: todayRoundSummary?.roulette_rounds || 0,
    crapsRounds: todayRoundSummary?.craps_rounds || 0,
    baccaratRounds: todayRoundSummary?.baccarat_rounds || 0,
    dailyRewardClaims: todayRewardSummary?.daily_reward_claims || 0,
    luckyWheelSpins: todayRewardSummary?.lucky_wheel_spins || 0,
    publicRoomJoins: todayRoomSummary?.public_rooms || 0,
    highTierRoomJoins: todayRoomSummary?.high_tier_rooms || 0
  };
}

function challengeProgressFromMetrics(challengeId, metrics, existingRow, completedCount = 0) {
  if (challengeId === "play_blackjack_hand") {
    return metrics.blackjackHands;
  }
  if (challengeId === "join_public_room") {
    return Math.max(existingRow?.progress || 0, metrics.publicRoomJoins);
  }
  if (challengeId === "place_total_bets") {
    return metrics.totalBets;
  }
  if (challengeId === "win_any_round") {
    return metrics.wins;
  }
  if (challengeId === "drop_three_plinko_balls") {
    return metrics.plinkoDrops;
  }
  if (challengeId === "spin_lucky_wheel") {
    return metrics.luckyWheelSpins;
  }
  if (challengeId === "play_baccarat_round") {
    return metrics.baccaratRounds;
  }
  if (challengeId === "play_video_poker_hand") {
    return metrics.videoPokerHands;
  }
  if (challengeId === "play_keno_draw") {
    return metrics.kenoDraws;
  }
  if (challengeId === "try_two_game_modes") {
    return metrics.distinctGameModes;
  }
  if (challengeId === "join_high_roller_room") {
    return Math.max(existingRow?.progress || 0, metrics.highTierRoomJoins);
  }
  if (challengeId === "claim_daily_reward") {
    return metrics.dailyRewardClaims;
  }
  if (challengeId === "complete_three_challenges") {
    return completedCount;
  }
  if (challengeId === "play_roulette_spin") {
    return metrics.rouletteRounds;
  }
  if (challengeId === "play_craps_round") {
    return metrics.crapsRounds;
  }

  return existingRow?.progress || 0;
}

async function syncDailyChallengeStates(userId, dayIso = toIsoDate()) {
  const db = await getDb();
  const activeChallenges = getActiveChallengesForDay(dayIso);
  const existingRows = await getDailyChallengeRows(db, userId, dayIso);
  const metrics = await deriveTodayMetrics(db, userId, dayIso);
  const progressMap = {};

  activeChallenges.forEach((challenge) => {
    progressMap[challenge.id] = challengeProgressFromMetrics(challenge.id, metrics, existingRows[challenge.id], 0);
  });

  const completedCount = activeChallenges.filter((challenge) => {
    if (challenge.id === "complete_three_challenges") {
      return false;
    }
    return progressMap[challenge.id] >= challenge.target;
  }).length;

  if (progressMap.complete_three_challenges !== undefined) {
    progressMap.complete_three_challenges = challengeProgressFromMetrics(
      "complete_three_challenges",
      metrics,
      existingRows.complete_three_challenges,
      completedCount
    );
  }

  const results = [];

  for (const challenge of activeChallenges) {
    const existing = existingRows[challenge.id] || {};
    const progress = Math.min(progressMap[challenge.id] || 0, challenge.target);
    const completed = progress >= challenge.target;
    const claimed = Boolean(existing.claimedAt);

    await upsertChallengeRow(db, userId, dayIso, challenge.id, {
      progress,
      completedAt: completed ? (existing.completedAt || nowIso()) : null,
      claimedAt: existing.claimedAt || null,
      meta: existing.meta || {}
    });

    results.push({
      ...challenge,
      progress,
      completed,
      claimed,
      status: claimed ? "claimed" : completed ? "completed" : "in_progress"
    });
  }

  return results;
}

function rewardClaimsByType(historyMap, rewardType) {
  return historyMap[rewardType] || 0;
}

function getAchievementProgress(definition, context) {
  const general = context.progress;
  const rewardState = context.rewardState;
  const rewardClaims = context.rewardClaims;
  const rewardHistoryByType = context.rewardHistoryByType || {};
  const stats = context.statsByGame;
  const social = context.social;

  switch (definition.id) {
    case "first_login":
      return rewardState.loginStreakBest > 0 ? 1 : 0;
    case "first_win":
      return general.totalWins;
    case "first_reward_claimed":
      return rewardClaims;
    case "first_public_room_joined":
      return general.publicRoomJoins;
    case "first_private_room_joined":
      return general.privateRoomJoins;
    case "three_day_streak":
      return rewardState.loginStreakBest;
    case "seven_day_streak":
      return rewardState.loginStreakBest;
    case "blackjack_first_hand":
      return stats.blackjack.roundsPlayed;
    case "blackjack_natural_21":
      return stats.blackjack.detail.blackjacksHit || 0;
    case "blackjack_regular":
      return stats.blackjack.roundsPlayed;
    case "roulette_first_spin":
      return stats.roulette.roundsPlayed;
    case "roulette_lucky_number":
      return stats.roulette.detail.straightWins || 0;
    case "roulette_wheel_watcher":
      return stats.roulette.roundsPlayed;
    case "slots_first_spin":
      return stats.slots.roundsPlayed;
    case "slots_reel_runner":
      return stats.slots.roundsPlayed;
    case "slots_big_hit":
      return stats.slots.biggestWin;
    case "lucky_wheel_first_spin":
      return rewardClaimsByType(rewardHistoryByType, "lucky_wheel");
    case "video_poker_first_hand":
      return stats["video-poker"].roundsPlayed;
    case "video_poker_royal_flush":
      return stats["video-poker"].detail.royalFlushHits || 0;
    case "video_poker_regular":
      return stats["video-poker"].roundsPlayed;
    case "craps_first_roll":
      return stats.craps.roundsPlayed;
    case "craps_point_hunter":
      return stats.craps.detail.pointHits || 0;
    case "craps_dice_learner":
      return stats.craps.roundsPlayed;
    case "plinko_first_drop":
      return stats.plinko.roundsPlayed;
    case "plinko_high_risk_taker":
      return stats.plinko.detail.riskCounts?.high || 0;
    case "plinko_multiplier_hunter":
      return stats.plinko.detail.highestMultiplier || 0;
    case "keno_first_draw":
      return stats.keno.roundsPlayed;
    case "keno_hot_numbers":
      return stats.keno.detail.bestMatchCount || 0;
    case "baccarat_first_bet":
      return stats.baccarat.betsPlaced;
    case "baccarat_bankers_friend":
      return stats.baccarat.detail.bankerWins || 0;
    case "baccarat_players_choice":
      return stats.baccarat.detail.playerWins || 0;
    case "baccarat_tie_chaser":
      return stats.baccarat.detail.tieWins || 0;
    case "baccarat_salon_visitor":
      return stats.baccarat.detail.roomJoins || 0;
    case "first_spectator":
      return social.spectatorSessionsCount;
    case "first_quick_chat":
      return social.quickChatCount;
    case "first_public_table_presence":
      return social.publicTablePresenceCount;
    case "watch_three_live_tables":
      return social.watchedTablesCount;
    case "table_regular":
      return social.publicTablePresenceCount;
    case "messages_sent_ten":
      return social.quickChatCount;
    case "high_stakes_first_room":
      return general.highTierRoomJoins;
    case "vip_blackroom_visitor":
      return general.vipBlackroomJoins;
    case "million_room_entry":
      return general.millionRoomJoins;
    default:
      return 0;
  }
}

async function syncAchievementsForUser(userId) {
  const db = await getDb();
  await rebuildUserProgressFromHistory(userId);
  const progressRow = await getProgressRow(db, userId);
  const rewardState = await getRewardState(db, userId);
  const rewardClaimRow = await db.get(
    "SELECT COUNT(*) AS count FROM reward_history WHERE user_id = ?",
    userId
  );
  const rewardHistoryByTypeRows = await db.all(
    `
      SELECT reward_type, COUNT(*) AS count
      FROM reward_history
      WHERE user_id = ?
      GROUP BY reward_type
    `,
    userId
  );
  const socialProfile = await getSocialProfileRow(db, userId);
  const gameStatsList = await listGameStatRows(db, userId);
  const statsByGame = GAME_TYPES.reduce((accumulator, gameType) => {
    accumulator[gameType] = gameStatsList.find((entry) => entry.gameType === gameType) || emptyGameStat(gameType);
    return accumulator;
  }, {});
  const existingRows = await db.all(
    "SELECT * FROM user_achievements WHERE user_id = ?",
    userId
  );
  const existingById = existingRows.reduce((accumulator, row) => {
    accumulator[row.achievement_id] = row;
    return accumulator;
  }, {});

  const general = {
    totalWins: progressRow.total_wins || 0,
    publicRoomJoins: progressRow.public_room_joins || 0,
    privateRoomJoins: progressRow.private_room_joins || 0,
    highTierRoomJoins: progressRow.high_tier_room_joins || 0,
    vipBlackroomJoins: progressRow.vip_blackroom_joins || 0,
    millionRoomJoins: progressRow.million_room_joins || 0
  };
  const context = {
    progress: general,
    rewardState,
    rewardClaims: rewardClaimRow?.count || 0,
    rewardHistoryByType: rewardHistoryByTypeRows.reduce((accumulator, row) => {
      accumulator[row.reward_type] = row.count || 0;
      return accumulator;
    }, {}),
    statsByGame,
    social: {
      quickChatCount: socialProfile?.quick_chat_count || 0,
      spectatorSessionsCount: socialProfile?.spectator_sessions_count || 0,
      watchedTablesCount: socialProfile?.watched_tables_count || 0,
      publicTablePresenceCount: socialProfile?.public_table_presence_count || 0
    }
  };
  const results = [];

  for (const definition of ACHIEVEMENT_DEFINITIONS) {
    const existing = existingById[definition.id];
    const rawProgress = getAchievementProgress(definition, context);
    const progress = Math.min(rawProgress, definition.id === "slots_big_hit" || definition.id === "plinko_multiplier_hunter"
      ? rawProgress
      : Math.max(rawProgress, 0));
    const unlocked = rawProgress >= 1 && [
      "first_login",
      "first_win",
      "first_reward_claimed",
      "first_public_room_joined",
      "first_private_room_joined",
      "blackjack_first_hand",
      "blackjack_natural_21",
      "roulette_first_spin",
      "roulette_lucky_number",
      "slots_first_spin",
      "lucky_wheel_first_spin",
      "video_poker_first_hand",
      "video_poker_royal_flush",
      "craps_first_roll",
      "craps_point_hunter",
      "plinko_first_drop",
      "keno_first_draw",
      "baccarat_first_bet",
      "baccarat_tie_chaser",
      "first_spectator",
      "first_quick_chat",
      "first_public_table_presence",
      "high_stakes_first_room",
      "vip_blackroom_visitor",
      "million_room_entry"
    ].includes(definition.id)
      ? true
      : rawProgress >= (
        definition.id === "three_day_streak" ? 3 :
        definition.id === "seven_day_streak" ? 7 :
        definition.id === "blackjack_regular" ? 25 :
        definition.id === "roulette_wheel_watcher" ? 25 :
        definition.id === "slots_reel_runner" ? 25 :
        definition.id === "slots_big_hit" ? 500 :
        definition.id === "video_poker_regular" ? 20 :
        definition.id === "craps_dice_learner" ? 12 :
        definition.id === "plinko_high_risk_taker" ? 5 :
        definition.id === "plinko_multiplier_hunter" ? 8 :
        definition.id === "keno_hot_numbers" ? 6 :
        definition.id === "baccarat_bankers_friend" ? 5 :
        definition.id === "baccarat_players_choice" ? 5 :
        definition.id === "baccarat_salon_visitor" ? 3 :
        definition.id === "watch_three_live_tables" ? 3 :
        definition.id === "table_regular" ? 10 :
        definition.id === "messages_sent_ten" ? 10 :
        1
      );
    const claimedAt = existing?.claimed_at || null;
    const unlockedAt = unlocked ? (existing?.unlocked_at || nowIso()) : null;
    const isNewUnlock = unlocked && !existing?.unlocked_at;
    const target = (
      definition.id === "three_day_streak" ? 3 :
      definition.id === "seven_day_streak" ? 7 :
      definition.id === "blackjack_regular" ? 25 :
      definition.id === "roulette_wheel_watcher" ? 25 :
      definition.id === "slots_reel_runner" ? 25 :
      definition.id === "slots_big_hit" ? 500 :
      definition.id === "video_poker_regular" ? 20 :
      definition.id === "craps_dice_learner" ? 12 :
      definition.id === "plinko_high_risk_taker" ? 5 :
      definition.id === "plinko_multiplier_hunter" ? 8 :
      definition.id === "keno_hot_numbers" ? 6 :
      definition.id === "baccarat_bankers_friend" ? 5 :
      definition.id === "baccarat_players_choice" ? 5 :
      definition.id === "baccarat_salon_visitor" ? 3 :
      definition.id === "watch_three_live_tables" ? 3 :
      definition.id === "table_regular" ? 10 :
      definition.id === "messages_sent_ten" ? 10 :
      1
    );

    await db.run(
      `
        INSERT INTO user_achievements (
          user_id, achievement_id, progress, unlocked_at, claimed_at, meta_json
        )
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (user_id, achievement_id)
        DO UPDATE SET
          progress = excluded.progress,
          unlocked_at = COALESCE(user_achievements.unlocked_at, excluded.unlocked_at),
          claimed_at = COALESCE(user_achievements.claimed_at, excluded.claimed_at),
          updated_at = CURRENT_TIMESTAMP
      `,
      userId,
      definition.id,
      rawProgress,
      unlockedAt,
      claimedAt,
      JSON.stringify({
        category: definition.category,
        gameType: definition.gameType
      })
    );

    results.push({
      ...definition,
      target,
      progress: Math.min(rawProgress, target),
      unlocked,
      claimed: Boolean(claimedAt),
      status: claimedAt ? "claimed" : unlocked ? "unlocked" : "locked"
    });

    if (isNewUnlock) {
      await addUserHistory({
        userId,
        gameType: definition.gameType || "all",
        activityType: "achievement_unlock",
        title: `Unlocked ${definition.title}`,
        description: `${definition.description} Achievement reward is now ready in House Rewards.`,
        amount: definition.reward || 0,
        meta: {
          achievementId: definition.id,
          category: definition.category,
          fakeCreditsOnly: true
        }
      });

      if ((definition.reward || 0) >= 150) {
        await addGlobalActivity({
          userId,
          gameType: definition.gameType || "all",
          activityType: "achievement",
          title: `${definition.title} unlocked`,
          description: `${definition.description} has been added to the Nightfall ledger.`,
          amount: definition.reward || 0,
          meta: {
            achievementId: definition.id,
            fakeCreditsOnly: true
          }
        });
      }
    }
  }

  return results;
}

async function claimAchievement(userId, achievementId) {
  const db = await getDb();
  const definition = achievementById(achievementId);

  if (!definition) {
    throw new Error("Achievement not found.");
  }

  const achievements = await syncAchievementsForUser(userId);
  const target = achievements.find((entry) => entry.id === achievementId);

  if (!target || !target.unlocked) {
    throw new Error("Achievement is still locked.");
  }

  if (target.claimed) {
    throw new Error("Achievement reward already claimed.");
  }

  await db.run(
    `
      UPDATE user_achievements
      SET claimed_at = ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND achievement_id = ?
    `,
    nowIso(),
    userId,
    achievementId
  );

  return target;
}

async function claimDailyChallenge(userId, challengeId, dayIso = toIsoDate()) {
  const db = await getDb();
  const definition = challengeById(challengeId);

  if (!definition) {
    throw new Error("Challenge not found.");
  }

  const active = await syncDailyChallengeStates(userId, dayIso);
  const target = active.find((entry) => entry.id === challengeId);

  if (!target) {
    throw new Error("Challenge is not active today.");
  }

  if (!target.completed) {
    throw new Error("Challenge is not complete yet.");
  }

  if (target.claimed) {
    throw new Error("Challenge reward already claimed today.");
  }

  await db.run(
    `
      UPDATE user_daily_challenge_state
      SET claimed_at = ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND challenge_day = ? AND challenge_id = ?
    `,
    nowIso(),
    userId,
    dayIso,
    challengeId
  );

  return target;
}

async function recordRoomJoin(userId, room) {
  const db = await getDb();
  const dayIso = toIsoDate();
  await ensureProgressRows(db, userId);
  await ensureGameStatRow(db, userId, room.gameType);
  await ensureSocialProfileRow(db, userId);

  if (room.isPrivate) {
    await incrementProgressCounter(db, userId, "private_room_joins");
  } else {
    await incrementProgressCounter(db, userId, "public_room_joins");
  }

  if (HIGH_TIER_IDS.has(room.stakeTierId)) {
    await incrementProgressCounter(db, userId, "high_tier_room_joins");
  }

  if (room.stakeTierId === "vip-blackroom") {
    await incrementProgressCounter(db, userId, "vip_blackroom_joins");
  }

  if (room.stakeTierId === "million-room") {
    await incrementProgressCounter(db, userId, "million_room_joins");
  }

  await db.run(
    `
      UPDATE user_social_profile
      SET
        spectator_sessions_count = spectator_sessions_count + 1,
        watched_tables_count = watched_tables_count + 1,
        public_table_presence_count = public_table_presence_count + ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    room.isPrivate ? 0 : 1,
    userId
  );

  const row = await db.get(
    "SELECT detail_json FROM user_game_stats WHERE user_id = ? AND game_type = ?",
    userId,
    room.gameType
  );
  const detail = cloneDetail(room.gameType, row?.detail_json);

  if (typeof detail.roomJoins === "number") {
    detail.roomJoins += 1;
    await db.run(
      `
        UPDATE user_game_stats
        SET detail_json = ?, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND game_type = ?
      `,
      JSON.stringify(detail),
      userId,
      room.gameType
    );
  }

  const activeChallengeIds = new Set(getActiveChallengesForDay(dayIso).map((challenge) => challenge.id));

  if (!room.isPrivate && activeChallengeIds.has("join_public_room")) {
    await incrementDailyChallengeProgress(db, userId, dayIso, "join_public_room", 1);
  }

  if (HIGH_TIER_IDS.has(room.stakeTierId) && activeChallengeIds.has("join_high_roller_room")) {
    await incrementDailyChallengeProgress(db, userId, dayIso, "join_high_roller_room", 1);
  }

  await addUserHistory({
    userId,
    roomId: room.id,
    gameType: room.gameType,
    activityType: "room_join",
    title: `Joined ${activityGameLabel(room.gameType)} ${room.tierName}`,
    description: `${room.name} opened in ${room.isPrivate ? "private" : "public"} watch mode. Fake credits only.`,
    amount: 0,
    meta: {
      roomName: room.name,
      tierName: room.tierName,
      isPrivate: room.isPrivate,
      fakeCreditsOnly: true
    }
  });

  if (!room.isPrivate && HIGH_TIER_IDS.has(room.stakeTierId)) {
    const profile = await getProfile(db, userId);
    await addGlobalActivity({
      userId,
      roomId: room.id,
      gameType: room.gameType,
      activityType: "presence",
      title: `${profile?.username || "A player"} entered ${room.tierName}`,
      description: `${room.name} is seeing fresh action on the ${activityGameLabel(room.gameType).toLowerCase()} floor.`,
      meta: {
        roomName: room.name,
        tierName: room.tierName,
        fakeCreditsOnly: true
      }
    });
  }

  await syncDailyChallengeStates(userId, dayIso);
  await syncAchievementsForUser(userId);
}

async function recordBetPlaced({ userId, gameType, amount }) {
  const db = await getDb();
  await ensureProgressRows(db, userId);
  await ensureGameStatRow(db, userId, gameType);

  await db.run(
    `
      UPDATE user_progress
      SET
        total_bets_placed = total_bets_placed + 1,
        total_wagered = total_wagered + ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    amount,
    userId
  );

  await db.run(
    `
      UPDATE user_game_stats
      SET
        bets_placed = bets_placed + 1,
        total_wagered = total_wagered + ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND game_type = ?
    `,
    amount,
    userId,
    gameType
  );
}

async function recordSoloSettlement(userId, gameType, settlement = {}) {
  if (!["slots", "plinko", "video-poker", "keno"].includes(gameType)) {
    return;
  }

  const db = await getDb();
  await recordSoloHistoryEntry(db, userId, gameType, settlement);
  await rebuildUserProgressFromHistory(userId);
  await syncAchievementsForUser(userId);
}

async function recordRoundSettlement({ roundId, gameType }) {
  if (!roundId || !["blackjack", "roulette", "craps", "baccarat"].includes(gameType)) {
    return;
  }

  const db = await getDb();
  await recordRoundHistoryEntries(db, roundId, gameType);
  const userRows = await db.all(
    `
      SELECT DISTINCT user_id
      FROM bets
      WHERE round_id = ?
    `,
    roundId
  );

  for (const row of userRows) {
    await rebuildUserProgressFromHistory(row.user_id);
    await syncAchievementsForUser(row.user_id);
  }
}

async function recordRewardClaim(userId, rewardInfo = {}) {
  await addUserHistory({
    userId,
    gameType: rewardInfo.meta?.gameType || "all",
    activityType: "reward_claim",
    title: rewardLabel(rewardInfo.rewardType),
    description: `${rewardInfo.title || "House reward"} added ${rewardInfo.amount || 0} fake credits to the ledger.`,
    amount: rewardInfo.amount || 0,
    meta: {
      rewardType: rewardInfo.rewardType,
      rewardKey: rewardInfo.rewardKey,
      fakeCreditsOnly: true
    }
  });

  if ((rewardInfo.amount || 0) >= 150) {
    await addGlobalActivity({
      userId,
      gameType: rewardInfo.meta?.gameType || "all",
      activityType: "reward",
      title: rewardInfo.title || "House reward claimed",
      description: `${rewardInfo.amount || 0} fake credits were claimed through House Rewards.`,
      amount: rewardInfo.amount || 0,
      meta: {
        rewardType: rewardInfo.rewardType,
        fakeCreditsOnly: true
      }
    });
  }

  await rebuildUserProgressFromHistory(userId);
  await syncAchievementsForUser(userId);
}

async function recordQuickChat(userId) {
  const db = await getDb();
  await ensureSocialProfileRow(db, userId);
  await db.run(
    `
      UPDATE user_social_profile
      SET
        quick_chat_count = quick_chat_count + 1,
        last_quick_chat_at = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    nowIso(),
    userId
  );

  await syncAchievementsForUser(userId);
}

function streakRewardFor(currentStreak) {
  const rewards = [
    { target: 3, reward: 120 },
    { target: 5, reward: 200 },
    { target: 7, reward: 320 },
    { target: 10, reward: 500 }
  ];

  for (const reward of rewards) {
    if (currentStreak < reward.target) {
      return reward;
    }
  }

  return rewards[rewards.length - 1];
}

function favoriteRouletteBet(detail) {
  const counts = detail.betTypeCounts || {};
  return Object.entries(counts).sort((left, right) => right[1] - left[1])[0]?.[0] || "None yet";
}

function favoriteRisk(detail) {
  const counts = detail.riskCounts || {};
  return Object.entries(counts).sort((left, right) => right[1] - left[1])[0]?.[0] || "None yet";
}

function favoriteBetAmount(detail) {
  const counts = detail.betAmountCounts || {};
  const top = Object.entries(counts).sort((left, right) => right[1] - left[1])[0]?.[0];
  return top ? Number.parseInt(top, 10) || 0 : 0;
}

function favoritePickCount(detail) {
  const counts = detail.pickCountCounts || {};
  const top = Object.entries(counts).sort((left, right) => right[1] - left[1])[0]?.[0];
  return top ? Number.parseInt(top, 10) || 0 : 0;
}

function favoriteBaccaratBet(detail) {
  const mapping = {
    playerBets: "Player",
    bankerBets: "Banker",
    tieBets: "Tie"
  };
  return Object.entries(mapping)
    .sort((left, right) => (detail[right[0]] || 0) - (detail[left[0]] || 0))[0]?.[1] || "None yet";
}

function activityGameLabel(gameType) {
  const labels = {
    blackjack: "Blackjack",
    roulette: "Roulette",
    slots: "Slots",
    "video-poker": "Video Poker",
    craps: "Craps",
    plinko: "Plinko",
    keno: "Keno",
    baccarat: "Baccarat",
    all: "Casino"
  };

  return labels[gameType] || "Nightfall";
}

function rewardLabel(rewardType) {
  const labels = {
    daily_reward: "Claimed Daily Reward",
    daily_challenge: "Claimed Daily Challenge",
    achievement: "Claimed Achievement Reward",
    lucky_wheel: "Spun Lucky Wheel"
  };

  return labels[rewardType] || "Claimed House Reward";
}

function shouldPublishGlobalWin(net, gameType, meta = {}) {
  if (net <= 0) {
    return false;
  }

  if (gameType === "plinko" && (meta.multiplier || 0) >= 5) {
    return true;
  }

  return net >= 250;
}

async function recordRoundHistoryEntries(db, roundId, gameType) {
  const rows = await db.all(
    `
      SELECT
        b.user_id,
        u.username,
        r.name AS room_name,
        SUM(b.amount) AS total_bet,
        SUM(b.payout) AS total_payout,
        SUM(b.payout - b.amount) AS net_result
      FROM bets b
      JOIN users u ON u.id = b.user_id
      LEFT JOIN rooms r ON r.id = b.room_id
      WHERE b.round_id = ?
      GROUP BY b.user_id, u.username, r.name
    `,
    roundId
  );

  for (const row of rows) {
    const net = row.net_result || 0;
    const totalBet = row.total_bet || 0;
    const roomName = row.room_name || `${activityGameLabel(gameType)} floor`;
    const title = net > 0
      ? `Won ${net.toLocaleString()} credits in ${activityGameLabel(gameType)}`
      : net < 0
        ? `Lost ${Math.abs(net).toLocaleString()} credits in ${activityGameLabel(gameType)}`
        : `${activityGameLabel(gameType)} round settled`;
    const description = net > 0
      ? `${roomName} paid out after ${totalBet.toLocaleString()} fake credits were committed.`
      : net < 0
        ? `${roomName} closed with ${totalBet.toLocaleString()} fake credits committed.`
        : `${roomName} settled as a push or flat result.`;

    await addUserHistory({
      userId: row.user_id,
      gameType,
      activityType: "round_result",
      title,
      description,
      amount: net,
      meta: {
        roomName,
        totalBet,
        fakeCreditsOnly: true
      }
    });

    if (shouldPublishGlobalWin(net, gameType)) {
      await addGlobalActivity({
        userId: row.user_id,
        gameType,
        activityType: "win",
        title: `${row.username} won ${net.toLocaleString()} credits in ${activityGameLabel(gameType)}`,
        description: `${roomName} posted a fresh ${activityGameLabel(gameType).toLowerCase()} win on the floor.`,
        amount: net,
        meta: {
          roomName,
          totalBet,
          fakeCreditsOnly: true
        }
      });
    }
  }
}

async function recordSoloHistoryEntry(db, userId, gameType, settlement = {}) {
  if (!settlement.betId) {
    return;
  }

  const row = await db.get(
    `
      SELECT
        b.id,
        b.amount,
        b.payout,
        b.bet_value,
        b.resolved_payload,
        u.username
      FROM bets b
      JOIN users u ON u.id = b.user_id
      WHERE b.id = ?
    `,
    settlement.betId
  );

  if (!row) {
    return;
  }

  const payload = parseDetail(row.resolved_payload, {});
  const net = (row.payout || 0) - (row.amount || 0);
  const multiplier = payload.multiplier || payload.multiplierHit || 0;
  const title = net > 0
    ? `Won ${net.toLocaleString()} credits in ${activityGameLabel(gameType)}`
    : net < 0
      ? `Lost ${Math.abs(net).toLocaleString()} credits in ${activityGameLabel(gameType)}`
      : `${activityGameLabel(gameType)} result settled`;
  let description = `${activityGameLabel(gameType)} fake-credit session resolved on the board.`;

  if (gameType === "plinko" && multiplier) {
    description = `Plinko landed at ${multiplier}x after a ${row.amount.toLocaleString()} fake-credit drop.`;
  } else if (gameType === "slots") {
    description = `Slots settled after a ${row.amount.toLocaleString()} fake-credit spin.`;
  } else if (gameType === "video-poker") {
    description = `${payload.handLabel || "Video Poker"} settled after a ${row.amount.toLocaleString()} fake-credit hand.`;
  } else if (gameType === "keno") {
    description = `Keno matched ${payload.matchCount || 0} numbers after a ${row.amount.toLocaleString()} fake-credit draw.`;
  }

  await addUserHistory({
    userId,
    gameType,
    activityType: "round_result",
    title,
    description,
    amount: net,
    meta: {
      betValue: row.bet_value,
      multiplier,
      fakeCreditsOnly: true
    }
  });

  if (shouldPublishGlobalWin(net, gameType, { multiplier })) {
    const descriptor = gameType === "plinko" && multiplier
      ? `${row.username} hit ${multiplier}x in Plinko`
      : `${row.username} won ${net.toLocaleString()} credits in ${activityGameLabel(gameType)}`;

    await addGlobalActivity({
      userId,
      gameType,
      activityType: "win",
      title: descriptor,
      description,
      amount: net,
      meta: {
        multiplier,
        fakeCreditsOnly: true
      }
    });
  }
}

function toPerGameProfileStats(gameStats) {
  const stats = GAME_TYPES.reduce((accumulator, gameType) => {
    accumulator[gameType] = emptyGameStat(gameType);
    return accumulator;
  }, {});

  gameStats.forEach((entry) => {
    stats[entry.gameType] = entry;
  });

  return {
    blackjack: {
      handsPlayed: stats.blackjack.roundsPlayed,
      wins: stats.blackjack.wins,
      losses: stats.blackjack.losses,
      pushes: stats.blackjack.pushes,
      blackjacksHit: stats.blackjack.detail.blackjacksHit || 0,
      biggestWin: stats.blackjack.biggestWin
    },
    roulette: {
      spinsPlayed: stats.roulette.roundsPlayed,
      winningSpins: stats.roulette.wins,
      biggestPayout: stats.roulette.biggestWin,
      redBlackBetsPlaced: (stats.roulette.detail.redBetsPlaced || 0) + (stats.roulette.detail.blackBetsPlaced || 0),
      favoriteBetType: favoriteRouletteBet(stats.roulette.detail)
    },
    slots: {
      spinsPlayed: stats.slots.roundsPlayed,
      wins: stats.slots.wins,
      biggestPayout: stats.slots.biggestWin,
      totalReelSpins: stats.slots.detail.totalReelSpins || 0
    },
    "video-poker": {
      handsPlayed: stats["video-poker"].roundsPlayed,
      wins: stats["video-poker"].wins,
      losses: stats["video-poker"].losses,
      biggestPayout: stats["video-poker"].biggestWin,
      favoriteBetAmount: favoriteBetAmount(stats["video-poker"].detail),
      royalFlushes: stats["video-poker"].detail.royalFlushHits || 0
    },
    craps: {
      roundsPlayed: stats.craps.roundsPlayed,
      wins: stats.craps.wins,
      losses: stats.craps.losses,
      passLineBetsPlaced: stats.craps.detail.passLineBetsPlaced || 0,
      fieldBetsPlaced: stats.craps.detail.fieldBetsPlaced || 0,
      biggestWin: stats.craps.biggestWin
    },
    plinko: {
      dropsMade: stats.plinko.roundsPlayed,
      highestMultiplierHit: stats.plinko.detail.highestMultiplier || 0,
      biggestWin: stats.plinko.biggestWin,
      favoriteRiskLevel: favoriteRisk(stats.plinko.detail)
    },
    keno: {
      drawsPlayed: stats.keno.roundsPlayed,
      wins: stats.keno.wins,
      losses: stats.keno.losses,
      biggestHit: stats.keno.biggestWin,
      favoriteNumberCount: favoritePickCount(stats.keno.detail),
      bestMatchCount: stats.keno.detail.bestMatchCount || 0
    },
    baccarat: {
      roundsPlayed: stats.baccarat.roundsPlayed,
      wins: stats.baccarat.wins,
      losses: stats.baccarat.losses,
      bankerBets: stats.baccarat.detail.bankerBets || 0,
      playerBets: stats.baccarat.detail.playerBets || 0,
      tieBets: stats.baccarat.detail.tieBets || 0,
      favoriteBetType: favoriteBaccaratBet(stats.baccarat.detail),
      biggestWin: stats.baccarat.biggestWin
    }
  };
}

async function listRewardHistory(db, userId, limit = 20) {
  const rows = await db.all(
    `
      SELECT id, reward_type, reward_key, title, amount, meta, created_at
      FROM reward_history
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ?
    `,
    userId,
    limit
  );

  return rows.map((row) => ({
    id: row.id,
    rewardType: row.reward_type,
    rewardKey: row.reward_key,
    title: row.title,
    amount: row.amount,
    meta: parseDetail(row.meta, {}),
    createdAt: row.created_at
  }));
}

async function listRecentBets(db, userId, limit = 12) {
  const rows = await db.all(
    `
      SELECT
        b.game_type,
        b.bet_type,
        b.bet_value,
        b.amount,
        b.payout,
        b.outcome,
        b.resolved_payload,
        b.created_at,
        r.name AS room_name
      FROM bets b
      LEFT JOIN rooms r ON r.id = b.room_id
      WHERE b.user_id = ?
      ORDER BY b.created_at DESC
      LIMIT ?
    `,
    userId,
    limit
  );

  return rows.map((bet) => ({
    gameType: bet.game_type,
    betType: bet.bet_type,
    betValue: bet.bet_value,
    amount: bet.amount,
    payout: bet.payout,
    outcome: bet.outcome,
    roomName: bet.room_name,
    resolvedPayload: parseDetail(bet.resolved_payload, {}),
    createdAt: bet.created_at
  }));
}

async function buildRewardsOverview(userId) {
  const db = await getDb();
  await rebuildUserProgressFromHistory(userId);
  const profile = await getProfile(db, userId);
  const rewardState = await getRewardState(db, userId);
  const progress = await getProgressRow(db, userId);
  const dailyChallenges = await syncDailyChallengeStates(userId, toIsoDate());
  const achievements = await syncAchievementsForUser(userId);
  const rewardHistory = await listRewardHistory(db, userId, 20);
  const rank = summarizeRank(progress.rank_points || 0);
  const today = toIsoDate();
  const dailyRewardAvailable = profile.last_daily_reward !== today;
  const nextStreakReward = streakRewardFor(rewardState.loginStreakCurrent || 0);
  const luckyWheel = await getLuckyWheelState(userId, today);

  return {
    user: {
      id: profile.id,
      username: profile.username,
      credits: profile.credits,
      createdAt: profile.created_at
    },
    fakeCreditsOnly: true,
    rank,
    dailyReward: {
      amount: DAILY_REWARD,
      available: dailyRewardAvailable,
      lastClaimDate: profile.last_daily_reward,
      nextClaimAt: dailyRewardAvailable ? null : tomorrowIso(today),
      secondsUntilNextClaim: dailyRewardAvailable
        ? 0
        : Math.max(0, Math.floor((new Date(tomorrowIso(today)).getTime() - Date.now()) / 1000)),
      label: dailyRewardAvailable
        ? "Daily fake-credit reward is ready."
        : "Daily fake-credit reward already claimed today."
    },
    luckyWheel,
    activeChallengeSet: {
      day: today,
      count: dailyChallenges.length
    },
    dailyChallenges,
    achievements,
    streak: {
      current: rewardState.loginStreakCurrent || 0,
      best: rewardState.loginStreakBest || 0,
      dailyRewardCurrent: rewardState.dailyRewardStreakCurrent || 0,
      dailyRewardBest: rewardState.dailyRewardStreakBest || 0,
      nextRewardAt: nextStreakReward.target,
      nextRewardAmount: nextStreakReward.reward
    },
    rewardHistory,
    progressionSummary: {
      totalRewardsEarned: progress.total_rewards_earned || 0,
      publicRoomJoins: progress.public_room_joins || 0,
      privateRoomJoins: progress.private_room_joins || 0,
      highTierRoomJoins: progress.high_tier_room_joins || 0
    }
  };
}

async function buildProfileProgression(userId) {
  const db = await getDb();
  await rebuildUserProgressFromHistory(userId);
  const profile = await getProfile(db, userId);
  const socialProfile = await getSocialProfileRow(db, userId);
  const rewardState = await getRewardState(db, userId);
  const progress = await getProgressRow(db, userId);
  const gameStats = await listGameStatRows(db, userId);
  const achievements = await syncAchievementsForUser(userId);
  const rewardHistory = await listRewardHistory(db, userId, 8);
  const recentBets = await listRecentBets(db, userId, 12);
  const sessionHistory = await listUserHistory(userId, 18);
  const rank = summarizeRank(progress.rank_points || 0);
  const unlockedAchievements = achievements.filter((entry) => entry.unlocked);
  const claimedAchievements = achievements.filter((entry) => entry.claimed);
  const nextAchievement = achievements.find((entry) => !entry.unlocked) || null;
  const availableTitles = resolveAvailableTitles(unlockedAchievements);
  const selectedTitle = resolveSelectedTitle(socialProfile?.selected_title_key, availableTitles);
  const signatureStat = progress.favorite_game
    ? `${progress.favorite_game} · ${progress.total_wins || 0} wins`
    : `Best win · ${progress.biggest_single_win || 0} fake credits`;

  return {
    user: {
      id: profile.id,
      username: profile.username,
      credits: profile.credits,
      avatarKey: socialProfile?.avatar_key || AVATAR_PRESETS[0].key,
      avatarMode: socialProfile?.avatar_mode || "preset",
      avatarUrl: socialProfile?.avatar_mode === "custom" ? socialProfile?.avatar_upload_path || null : null,
      titleKey: selectedTitle.key,
      titleLabel: selectedTitle.label,
      themeKey: socialProfile?.theme_key || "classic-nightfall",
      announcerEnabled: socialProfile?.announcer_enabled !== 0,
      ambientEnabled: socialProfile?.ambient_enabled !== 0,
      bigWinIntensity: socialProfile?.big_win_intensity || "premium",
      currentRank: rank.currentRank.key,
      createdAt: profile.created_at
    },
    fakeCreditsOnly: true,
    rank,
    socialProfile: {
      avatarKey: socialProfile?.avatar_key || AVATAR_PRESETS[0].key,
      avatarMode: socialProfile?.avatar_mode || "preset",
      avatarUrl: socialProfile?.avatar_mode === "custom" ? socialProfile?.avatar_upload_path || null : null,
      avatarUploadOriginalUrl: socialProfile?.avatar_upload_original_url || "",
      selectedTitleKey: selectedTitle.key,
      themeKey: socialProfile?.theme_key || "classic-nightfall",
      announcerEnabled: socialProfile?.announcer_enabled !== 0,
      ambientEnabled: socialProfile?.ambient_enabled !== 0,
      bigWinIntensity: socialProfile?.big_win_intensity || "premium",
      quickChatCount: socialProfile?.quick_chat_count || 0,
      spectatorSessionsCount: socialProfile?.spectator_sessions_count || 0,
      watchedTablesCount: socialProfile?.watched_tables_count || 0,
      publicTablePresenceCount: socialProfile?.public_table_presence_count || 0
    },
    avatarCatalog: AVATAR_PRESETS,
    availableTitles,
    selectedTitle,
    signatureStat,
    overviewStats: {
      totalRoundsPlayed: progress.total_rounds_played || 0,
      totalBetsPlaced: progress.total_bets_placed || 0,
      totalWins: progress.total_wins || 0,
      totalLosses: progress.total_losses || 0,
      totalCreditsWon: progress.total_credits_won || 0,
      totalCreditsLost: progress.total_credits_lost || 0,
      biggestSingleWin: progress.biggest_single_win || 0,
      favoriteGame: progress.favorite_game || null
    },
    perGameStats: toPerGameProfileStats(gameStats),
    achievementSummary: {
      unlockedCount: unlockedAchievements.length,
      claimedCount: claimedAchievements.length,
      totalCount: achievements.length,
      nextUnlock: nextAchievement ? {
        id: nextAchievement.id,
        title: nextAchievement.title,
        progress: nextAchievement.progress,
        target: nextAchievement.target,
        gameType: nextAchievement.gameType
      } : null
    },
    achievements: achievements.slice(0, 8),
    streakSummary: {
      current: rewardState.loginStreakCurrent || 0,
      best: rewardState.loginStreakBest || 0,
      dailyRewardCurrent: rewardState.dailyRewardStreakCurrent || 0,
      dailyRewardBest: rewardState.dailyRewardStreakBest || 0
    },
    rewardHistory,
    recentActivity: recentBets,
    sessionHistory
  };
}

module.exports = {
  buildProfileProgression,
  buildRewardsOverview,
  claimAchievement,
  claimDailyChallenge,
  recordBetPlaced,
  recordQuickChat,
  recordRewardClaim,
  recordRoomJoin,
  recordRoundSettlement,
  recordSoloSettlement,
  rebuildUserProgressFromHistory,
  syncAchievementsForUser,
  syncDailyChallengeStates
};
