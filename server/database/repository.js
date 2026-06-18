const {
  DAILY_REWARD,
  DEFAULT_STAKE_TIER_ID,
  MAX_ACTIVITY_LOGS,
  ROOM_CONFIG,
  STARTING_CREDITS,
  buildStakeDetails
} = require("../utils/constants");
const { safeJsonParse, toIsoDate } = require("../utils/helpers");
const { avatarByKey, titleByKey } = require("../utils/playerFlair");
const { getDb } = require("./db");

let progressionService;

function getProgressionService() {
  if (!progressionService) {
    progressionService = require("../utils/progression");
  }

  return progressionService;
}

function mapRoomRow(row) {
  if (!row) {
    return null;
  }

  const roomConfig = ROOM_CONFIG[row.game_type] || {};
  const tierDetails = buildStakeDetails(row.game_type, row.stake_tier_id || DEFAULT_STAKE_TIER_ID);

  return {
    id: row.id,
    code: row.code,
    name: row.name,
    gameType: row.game_type,
    tierId: row.stake_tier_id || tierDetails.tierId,
    tierName: row.stake_tier_name || tierDetails.tierName,
    badgeClass: tierDetails.badgeClass,
    tierAccent: tierDetails.tierAccent,
    tierDescription: tierDetails.tierDescription,
    isPrivate: Boolean(row.is_private),
    ownerUserId: row.owner_user_id,
    ownerUsername: row.owner_username,
    status: row.status,
    maxSeats: row.max_seats,
    minBet: row.min_bet ?? tierDetails.minBet ?? 0,
    maxBet: row.max_bet ?? tierDetails.maxBet ?? 0,
    recommendedBalance: row.recommended_balance ?? tierDetails.recommendedBalance ?? 0,
    stakesText: row.min_bet && row.max_bet
      ? `${Number(row.min_bet).toLocaleString()} to ${Number(row.max_bet).toLocaleString()} fake credits`
      : (tierDetails.stakesText || roomConfig.stakesText || "Fake credits only"),
    dashboardSubtitle: roomConfig.dashboardSubtitle || "",
    accentText: roomConfig.accentText || "",
    chipValues: tierDetails.chipValues || [],
    currentState: safeJsonParse(row.current_state, null),
    createdAt: row.created_at,
    playerCount: row.player_count ?? 0,
    seatedCount: row.seated_count ?? 0,
    spectatorCount: row.spectator_count ?? Math.max(0, (row.player_count ?? 0) - (row.seated_count ?? 0)),
    previewPlayers: row.preview_players || [],
    presenceLabels: row.presence_labels || []
  };
}

function avatarUrlFromRow(row) {
  if (!row) {
    return null;
  }

  if (row.avatar_mode === "custom" && row.avatar_upload_path) {
    return row.avatar_upload_path;
  }

  return null;
}

function mapPlayerRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    roomId: row.room_id,
    userId: row.user_id,
    username: row.username,
    credits: row.credits,
    avatarKey: row.avatar_key || avatarByKey().key,
    avatarMode: row.avatar_mode || "preset",
    avatarUrl: avatarUrlFromRow(row),
    titleKey: row.selected_title_key || titleByKey().key,
    titleLabel: titleByKey(row.selected_title_key).label,
    themeKey: row.theme_key || "classic-nightfall",
    announcerEnabled: row.announcer_enabled !== 0,
    ambientEnabled: row.ambient_enabled !== 0,
    bigWinIntensity: row.big_win_intensity || "premium",
    currentRank: row.current_rank || "bronze",
    seatIndex: row.seat_index,
    isSpectator: Boolean(row.is_spectator),
    currentBet: row.current_bet,
    joinedAt: row.joined_at
  };
}

function mapActivityRow(row) {
  return {
    id: row.id,
    roomId: row.room_id,
    type: row.type,
    message: row.message,
    createdAt: row.created_at
  };
}

function mapProfileRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    credits: row.credits,
    lastDailyReward: row.last_daily_reward,
    avatarKey: row.avatar_key || avatarByKey().key,
    avatarMode: row.avatar_mode || "preset",
    avatarUrl: avatarUrlFromRow(row),
    titleKey: row.selected_title_key || titleByKey().key,
    titleLabel: titleByKey(row.selected_title_key).label,
    themeKey: row.theme_key || "classic-nightfall",
    announcerEnabled: row.announcer_enabled !== 0,
    ambientEnabled: row.ambient_enabled !== 0,
    bigWinIntensity: row.big_win_intensity || "premium",
    currentRank: row.current_rank || "bronze",
    createdAt: row.created_at
  };
}

function mapAdminUserRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    credits: row.credits,
    isBanned: Boolean(row.is_banned),
    banReason: row.ban_reason,
    bannedAt: row.banned_at,
    bannedBy: row.banned_by,
    lastIp: row.last_ip,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at
  };
}

function mapRewardStateRow(row) {
  if (!row) {
    return null;
  }

  return {
    userId: row.user_id,
    lastLoginDate: row.last_login_date,
    loginStreakCurrent: row.login_streak_current || 0,
    loginStreakBest: row.login_streak_best || 0,
    dailyRewardStreakCurrent: row.daily_reward_streak_current || 0,
    dailyRewardStreakBest: row.daily_reward_streak_best || 0,
    challengeClaims: safeJsonParse(row.challenge_claims, {}),
    achievementClaims: safeJsonParse(row.achievement_claims, {})
  };
}

function previousIsoDate(isoDate) {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return toIsoDate(date);
}

async function createUser(username, passwordHash) {
  const db = await getDb();
  const result = await db.run(
    "INSERT INTO users (username, password_hash) VALUES (?, ?)",
    username,
    passwordHash
  );

  await db.run(
    "INSERT INTO user_balances (user_id, credits) VALUES (?, ?)",
    result.lastID,
    STARTING_CREDITS
  );

  await db.run(
    "INSERT INTO user_reward_state (user_id) VALUES (?)",
    result.lastID
  );

  await db.run(
    "INSERT INTO user_progress (user_id) VALUES (?)",
    result.lastID
  );

  await db.run(
    "INSERT INTO user_social_profile (user_id) VALUES (?)",
    result.lastID
  );

  return findUserById(result.lastID);
}

async function findUserByUsername(username) {
  const db = await getDb();
  return db.get("SELECT * FROM users WHERE username = ?", username);
}

async function findUserById(userId) {
  const db = await getDb();
  return db.get("SELECT * FROM users WHERE id = ?", userId);
}

async function getUserProfile(userId) {
  const db = await getDb();
  const row = await db.get(
    `
      SELECT
        u.id,
        u.username,
        u.created_at,
        ub.credits,
        ub.last_daily_reward,
        usp.avatar_key,
        usp.avatar_mode,
        usp.avatar_upload_path,
        usp.selected_title_key,
        usp.theme_key,
        usp.announcer_enabled,
        usp.ambient_enabled,
        usp.big_win_intensity,
        up.current_rank
      FROM users u
      JOIN user_balances ub ON ub.user_id = u.id
      LEFT JOIN user_social_profile usp ON usp.user_id = u.id
      LEFT JOIN user_progress up ON up.user_id = u.id
      WHERE u.id = ?
    `,
    userId
  );

  return mapProfileRow(row);
}

async function ensureUserSocialProfile(userId) {
  const db = await getDb();
  await db.run(
    `
      INSERT INTO user_social_profile (user_id)
      VALUES (?)
      ON CONFLICT (user_id) DO NOTHING
    `,
    userId
  );
}

async function getUserSocialProfile(userId) {
  await ensureUserSocialProfile(userId);
  const db = await getDb();
  return db.get(
    `
      SELECT *
      FROM user_social_profile
      WHERE user_id = ?
    `,
    userId
  );
}

async function getUserVideoPokerHand(userId) {
  const db = await getDb();
  return db.get(
    `
      SELECT *
      FROM user_video_poker_hands
      WHERE user_id = ?
    `,
    userId
  );
}

async function saveUserVideoPokerHand(userId, { betId, betAmount, initialCards, remainingDeck }) {
  const db = await getDb();
  await db.run(
    `
      INSERT INTO user_video_poker_hands (
        user_id,
        bet_id,
        bet_amount,
        initial_cards_json,
        remaining_deck_json
      )
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (user_id)
      DO UPDATE SET
        bet_id = excluded.bet_id,
        bet_amount = excluded.bet_amount,
        initial_cards_json = excluded.initial_cards_json,
        remaining_deck_json = excluded.remaining_deck_json,
        updated_at = CURRENT_TIMESTAMP
    `,
    userId,
    betId,
    betAmount,
    JSON.stringify(initialCards || []),
    JSON.stringify(remainingDeck || [])
  );

  return getUserVideoPokerHand(userId);
}

async function clearUserVideoPokerHand(userId) {
  const db = await getDb();
  await db.run(
    `
      DELETE FROM user_video_poker_hands
      WHERE user_id = ?
    `,
    userId
  );
}

async function updateUserSocialProfile(userId, updates = {}) {
  await ensureUserSocialProfile(userId);
  const db = await getDb();
  const hasAvatarKey = Object.prototype.hasOwnProperty.call(updates, "avatarKey");
  const hasSelectedTitleKey = Object.prototype.hasOwnProperty.call(updates, "selectedTitleKey");
  const hasAvatarMode = Object.prototype.hasOwnProperty.call(updates, "avatarMode");
  const hasAvatarUploadPath = Object.prototype.hasOwnProperty.call(updates, "avatarUploadPath");
  const hasAvatarUploadOriginalUrl = Object.prototype.hasOwnProperty.call(updates, "avatarUploadOriginalUrl");
  const hasThemeKey = Object.prototype.hasOwnProperty.call(updates, "themeKey");
  const hasAnnouncerEnabled = Object.prototype.hasOwnProperty.call(updates, "announcerEnabled");
  const hasAmbientEnabled = Object.prototype.hasOwnProperty.call(updates, "ambientEnabled");
  const hasBigWinIntensity = Object.prototype.hasOwnProperty.call(updates, "bigWinIntensity");
  const avatarKey = hasAvatarKey ? (updates.avatarKey || null) : null;
  const avatarMode = hasAvatarMode ? (updates.avatarMode || null) : null;
  const avatarUploadPath = hasAvatarUploadPath
    ? (updates.avatarUploadPath || null)
    : "__keep__";
  const avatarUploadOriginalUrl = hasAvatarUploadOriginalUrl
    ? (updates.avatarUploadOriginalUrl || null)
    : "__keep__";
  const selectedTitleKey = hasSelectedTitleKey ? (updates.selectedTitleKey || null) : null;
  const themeKey = hasThemeKey ? (updates.themeKey || null) : null;
  const announcerEnabled = hasAnnouncerEnabled
    ? (updates.announcerEnabled ? 1 : 0)
    : null;
  const ambientEnabled = hasAmbientEnabled
    ? (updates.ambientEnabled ? 1 : 0)
    : null;
  const bigWinIntensity = hasBigWinIntensity ? (updates.bigWinIntensity || null) : null;

  await db.run(
    `
      UPDATE user_social_profile
      SET
        avatar_key = COALESCE(?, avatar_key),
        avatar_mode = COALESCE(?, avatar_mode),
        avatar_upload_path = CASE WHEN ? = '__keep__' THEN avatar_upload_path ELSE ? END,
        avatar_upload_original_url = CASE WHEN ? = '__keep__' THEN avatar_upload_original_url ELSE ? END,
        selected_title_key = COALESCE(?, selected_title_key),
        theme_key = COALESCE(?, theme_key),
        announcer_enabled = COALESCE(?, announcer_enabled),
        ambient_enabled = COALESCE(?, ambient_enabled),
        big_win_intensity = COALESCE(?, big_win_intensity),
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    avatarKey,
    avatarMode,
    avatarUploadPath,
    avatarUploadPath,
    avatarUploadOriginalUrl,
    avatarUploadOriginalUrl,
    selectedTitleKey,
    themeKey,
    announcerEnabled,
    ambientEnabled,
    bigWinIntensity,
    userId
  );

  return getUserSocialProfile(userId);
}

async function incrementQuickChatCount(userId) {
  await ensureUserSocialProfile(userId);
  const db = await getDb();
  await db.run(
    `
      UPDATE user_social_profile
      SET
        quick_chat_count = quick_chat_count + 1,
        last_quick_chat_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    userId
  );

  return getUserSocialProfile(userId);
}

async function getUserAdminInfo(userId) {
  const db = await getDb();
  const row = await db.get(
    `
      SELECT u.id, u.username, u.created_at, u.is_banned, u.ban_reason, u.banned_at, u.banned_by,
             u.last_ip, u.last_login_at, ub.credits
      FROM users u
      JOIN user_balances ub ON ub.user_id = u.id
      WHERE u.id = ?
    `,
    userId
  );

  return mapAdminUserRow(row);
}

async function searchUsers(query) {
  const db = await getDb();
  const trimmed = String(query || "").trim();

  if (!trimmed) {
    return [];
  }

  const results = [];
  const numericId = Number(trimmed);

  if (Number.isInteger(numericId) && numericId > 0) {
    const row = await getUserAdminInfo(numericId);
    if (row) {
      results.push(row);
    }
    return results;
  }

  const looksLikeIp = /^[0-9a-fA-F:.]+$/.test(trimmed);

  if (looksLikeIp) {
    const rows = await db.all(
      `
        SELECT u.id, u.username, u.created_at, u.is_banned, u.ban_reason, u.banned_at, u.banned_by,
               u.last_ip, u.last_login_at, ub.credits
        FROM users u
        JOIN user_balances ub ON ub.user_id = u.id
        WHERE u.last_ip = ?
        ORDER BY u.created_at DESC
        LIMIT 25
      `,
      trimmed
    );
    return rows.map(mapAdminUserRow);
  }

  const rows = await db.all(
    `
      SELECT u.id, u.username, u.created_at, u.is_banned, u.ban_reason, u.banned_at, u.banned_by,
             u.last_ip, u.last_login_at, ub.credits
      FROM users u
      JOIN user_balances ub ON ub.user_id = u.id
      WHERE u.username LIKE ?
      ORDER BY u.username ASC
      LIMIT 25
    `,
    `%${trimmed}%`
  );

  return rows.map(mapAdminUserRow);
}

async function ensureUserRewardState(userId) {
  const db = await getDb();
  await db.run(
    `
      INSERT INTO user_reward_state (user_id)
      VALUES (?)
      ON CONFLICT (user_id) DO NOTHING
    `,
    userId
  );
}

async function getUserRewardState(userId) {
  await ensureUserRewardState(userId);
  const db = await getDb();
  const row = await db.get(
    "SELECT * FROM user_reward_state WHERE user_id = ?",
    userId
  );
  return mapRewardStateRow(row);
}

async function saveUserRewardState(userId, state) {
  const db = await getDb();
  await db.run(
    `
      UPDATE user_reward_state
      SET
        last_login_date = ?,
        login_streak_current = ?,
        login_streak_best = ?,
        daily_reward_streak_current = ?,
        daily_reward_streak_best = ?,
        challenge_claims = ?,
        achievement_claims = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    state.lastLoginDate || null,
    state.loginStreakCurrent || 0,
    state.loginStreakBest || 0,
    state.dailyRewardStreakCurrent || 0,
    state.dailyRewardStreakBest || 0,
    JSON.stringify(state.challengeClaims || {}),
    JSON.stringify(state.achievementClaims || {}),
    userId
  );
}

async function markUserLoginDay(userId) {
  const today = toIsoDate();
  const state = await getUserRewardState(userId);

  if (state.lastLoginDate === today) {
    return state;
  }

  const yesterday = previousIsoDate(today);
  const nextCurrent = state.lastLoginDate === yesterday
    ? state.loginStreakCurrent + 1
    : 1;

  const updated = {
    ...state,
    lastLoginDate: today,
    loginStreakCurrent: nextCurrent,
    loginStreakBest: Math.max(state.loginStreakBest, nextCurrent)
  };

  await saveUserRewardState(userId, updated);
  return updated;
}

function favoriteBaccaratBetLabel(betValue) {
  if (betValue === "player") {
    return "Player";
  }

  if (betValue === "banker") {
    return "Banker";
  }

  if (betValue === "tie") {
    return "Tie";
  }

  return "None yet";
}

async function getBaccaratStats(userId) {
  const db = await getDb();
  const roundStats = await db.get(
    `
      SELECT
        COUNT(*) AS rounds_played,
        SUM(CASE WHEN round_net > 0 THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN round_net < 0 THEN 1 ELSE 0 END) AS losses,
        COALESCE(MAX(CASE WHEN round_net > 0 THEN round_net ELSE 0 END), 0) AS biggest_win,
        COALESCE(SUM(CASE WHEN round_net > 0 THEN round_net ELSE 0 END), 0) AS total_credits_won
      FROM (
        SELECT
          COALESCE(round_id, id) AS round_key,
          SUM(payout - amount) AS round_net
        FROM bets
        WHERE user_id = ? AND game_type = 'baccarat' AND outcome IS NOT NULL
        GROUP BY COALESCE(round_id, id)
      ) round_totals
    `,
    userId
  );

  const betCounts = await db.get(
    `
      SELECT
        SUM(CASE WHEN bet_value = 'player' THEN 1 ELSE 0 END) AS player_bets,
        SUM(CASE WHEN bet_value = 'banker' THEN 1 ELSE 0 END) AS banker_bets,
        SUM(CASE WHEN bet_value = 'tie' THEN 1 ELSE 0 END) AS tie_bets
      FROM bets
      WHERE user_id = ? AND game_type = 'baccarat'
    `,
    userId
  );

  const favoriteBet = await db.get(
    `
      SELECT bet_value, COUNT(*) AS count
      FROM bets
      WHERE user_id = ? AND game_type = 'baccarat'
      GROUP BY bet_value
      ORDER BY count DESC,
        CASE bet_value
          WHEN 'banker' THEN 1
          WHEN 'player' THEN 2
          WHEN 'tie' THEN 3
          ELSE 4
        END ASC
      LIMIT 1
    `,
    userId
  );

  const roundsPlayed = roundStats?.rounds_played || 0;
  const wins = roundStats?.wins || 0;
  const losses = roundStats?.losses || 0;

  return {
    roundsPlayed,
    wins,
    losses,
    playerBetsPlaced: betCounts?.player_bets || 0,
    bankerBetsPlaced: betCounts?.banker_bets || 0,
    tieBetsPlaced: betCounts?.tie_bets || 0,
    biggestWin: roundStats?.biggest_win || 0,
    totalCreditsWon: roundStats?.total_credits_won || 0,
    favoriteBetType: favoriteBet?.bet_value || null,
    favoriteBetLabel: favoriteBaccaratBetLabel(favoriteBet?.bet_value),
    winRate: roundsPlayed ? Math.round((wins / roundsPlayed) * 100) : 0
  };
}

async function getUserStats(userId) {
  const db = await getDb();
  const stats = await db.get(
    `
      SELECT
        COUNT(*) AS total_bets,
        SUM(CASE WHEN outcome IN ('win', 'blackjack', 'jackpot') THEN 1 ELSE 0 END) AS total_wins,
        COALESCE(SUM(payout - amount), 0) AS net_result
      FROM bets
      WHERE user_id = ?
    `,
    userId
  );

  const recentBets = await db.all(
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
      LIMIT 8
    `,
    userId
  );

  const byGameRows = await db.all(
    `
      SELECT
        game_type,
        COUNT(*) AS total_bets,
        SUM(CASE WHEN payout > amount OR outcome IN ('win', 'blackjack', 'jackpot') THEN 1 ELSE 0 END) AS wins,
        COALESCE(SUM(payout - amount), 0) AS net_result
      FROM bets
      WHERE user_id = ?
      GROUP BY game_type
      ORDER BY game_type ASC
    `,
    userId
  );

  const byGame = byGameRows.reduce((accumulator, row) => {
    accumulator[row.game_type] = {
      gameType: row.game_type,
      totalBets: row.total_bets || 0,
      wins: row.wins || 0,
      netResult: row.net_result || 0
    };
    return accumulator;
  }, {});

  const baccarat = await getBaccaratStats(userId);

  return {
    totalBets: stats.total_bets ?? 0,
    totalWins: stats.total_wins ?? 0,
    netResult: stats.net_result ?? 0,
    byGame,
    baccarat,
    recentBets: recentBets.map((bet) => ({
      gameType: bet.game_type,
      betType: bet.bet_type,
      betValue: bet.bet_value,
      amount: bet.amount,
      payout: bet.payout,
      outcome: bet.outcome,
      roomName: bet.room_name,
      resolvedPayload: safeJsonParse(bet.resolved_payload, {}),
      createdAt: bet.created_at
    }))
  };
}

function buildPresenceLabels(room) {
  const labels = [];
  const ageMs = Date.now() - new Date(room.createdAt).getTime();

  if (room.seatedCount >= Math.max(1, room.maxSeats - 1)) {
    labels.push("Almost Full");
  }

  if ((room.playerCount || 0) >= 4 || (room.spectatorCount || 0) >= 2) {
    labels.push("Hot Room");
  }

  if (["high-roller", "elite-tables", "vip-blackroom", "million-room"].includes(room.tierId)) {
    labels.push("High Stakes");
  }

  if (Number.isFinite(ageMs) && ageMs <= 15 * 60 * 1000) {
    labels.push("New");
  }

  return labels.slice(0, 3);
}

async function listRoomPreviewPlayers(roomId, limit = 3) {
  const db = await getDb();
  const rows = await db.all(
    `
      SELECT
        rp.user_id,
        rp.is_spectator,
        u.username,
        usp.avatar_key,
        usp.avatar_mode,
        usp.avatar_upload_path,
        usp.selected_title_key,
        up.current_rank
      FROM room_players rp
      JOIN users u ON u.id = rp.user_id
      LEFT JOIN user_social_profile usp ON usp.user_id = u.id
      LEFT JOIN user_progress up ON up.user_id = u.id
      WHERE rp.room_id = ?
      ORDER BY rp.is_spectator ASC, rp.joined_at DESC
      LIMIT ?
    `,
    roomId,
    limit
  );

  return rows.map((row) => ({
    userId: row.user_id,
    username: row.username,
    avatarKey: row.avatar_key || avatarByKey().key,
    avatarMode: row.avatar_mode || "preset",
    avatarUrl: avatarUrlFromRow(row),
    titleKey: row.selected_title_key || titleByKey().key,
    titleLabel: titleByKey(row.selected_title_key).label,
    currentRank: row.current_rank || "bronze",
    isSpectator: Boolean(row.is_spectator)
  }));
}

async function updateUserLastLogin(userId, ipAddress) {
  const db = await getDb();
  await db.run(
    `
      UPDATE users
      SET last_ip = ?, last_login_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
    ipAddress || null,
    userId
  );
}

async function setUserBanStatus(userId, isBanned, reason = null, bannedBy = null) {
  const db = await getDb();
  await db.run(
    `
      UPDATE users
      SET
        is_banned = ?,
        ban_reason = ?,
        banned_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END,
        banned_by = CASE WHEN ? = 1 THEN ? ELSE NULL END
      WHERE id = ?
    `,
    isBanned ? 1 : 0,
    reason,
    isBanned ? 1 : 0,
    isBanned ? 1 : 0,
    bannedBy,
    userId
  );
}

async function adjustCreditsSafe(userId, delta) {
  const db = await getDb();
  const row = await db.get(
    "SELECT credits FROM user_balances WHERE user_id = ?",
    userId
  );

  if (!row) {
    return { ok: false, reason: "User not found." };
  }

  const current = row.credits ?? 0;
  const next = current + delta;

  if (next < 0) {
    return { ok: false, reason: "Balance cannot go below zero." };
  }

  await db.run(
    `
      UPDATE user_balances
      SET credits = ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    next,
    userId
  );

  return { ok: true, credits: next };
}

async function logAdminAction({
  actionType,
  targetUserId = null,
  targetIp = null,
  amount = null,
  reason = null,
  meta = null
}) {
  const db = await getDb();
  await db.run(
    `
      INSERT INTO admin_logs (action_type, target_user_id, target_ip, amount, reason, meta)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
    actionType,
    targetUserId,
    targetIp,
    amount,
    reason,
    meta ? JSON.stringify(meta) : null
  );
}

async function listAdminLogs(limit = 60) {
  const db = await getDb();
  const rows = await db.all(
    `
      SELECT l.id, l.action_type, l.target_user_id, l.target_ip, l.amount, l.reason, l.meta, l.created_at,
             u.username AS target_username
      FROM admin_logs l
      LEFT JOIN users u ON u.id = l.target_user_id
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT ?
    `,
    limit
  );

  return rows.map((row) => ({
    id: row.id,
    actionType: row.action_type,
    targetUserId: row.target_user_id,
    targetUsername: row.target_username,
    targetIp: row.target_ip,
    amount: row.amount,
    reason: row.reason,
    meta: safeJsonParse(row.meta, {}),
    createdAt: row.created_at
  }));
}

async function addIpBan(ipAddress, reason = null) {
  const db = await getDb();
  await db.run(
    `
      INSERT INTO ip_bans (ip_address, reason)
      VALUES (?, ?)
      ON CONFLICT (ip_address) DO UPDATE SET reason = excluded.reason
    `,
    ipAddress,
    reason
  );
}

async function removeIpBan(banId) {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM ip_bans WHERE id = ?",
    banId
  );
  return result.changes > 0;
}

async function listIpBans() {
  const db = await getDb();
  const rows = await db.all(
    `
      SELECT id, ip_address, reason, created_at
      FROM ip_bans
      ORDER BY created_at DESC, id DESC
    `
  );

  return rows.map((row) => ({
    id: row.id,
    ipAddress: row.ip_address,
    reason: row.reason,
    createdAt: row.created_at
  }));
}

async function isIpBanned(ipAddress) {
  const db = await getDb();
  const row = await db.get(
    "SELECT id FROM ip_bans WHERE ip_address = ?",
    ipAddress
  );
  return Boolean(row);
}

async function getAdminStats() {
  const db = await getDb();
  const totals = await db.get(
    `
      SELECT
        COUNT(*) AS total_users,
        SUM(CASE WHEN is_banned = 1 THEN 1 ELSE 0 END) AS total_banned
      FROM users
    `
  );
  const credits = await db.get(
    "SELECT COALESCE(SUM(credits), 0) AS total_credits FROM user_balances"
  );
  const rooms = await db.get(
    `
      SELECT
        COUNT(*) AS total_rooms,
        SUM(CASE WHEN status != 'waiting' THEN 1 ELSE 0 END) AS active_rooms
      FROM rooms
    `
  );
  const activePlayers = await db.get(
    "SELECT COUNT(DISTINCT user_id) AS active_players FROM room_players"
  );

  return {
    totalUsers: totals?.total_users || 0,
    totalBanned: totals?.total_banned || 0,
    totalCredits: credits?.total_credits || 0,
    totalRooms: rooms?.total_rooms || 0,
    activeRooms: rooms?.active_rooms || 0,
    activePlayers: activePlayers?.active_players || 0
  };
}

async function listRecentGameBets(userId, gameType, limit = 8) {
  const db = await getDb();
  const rows = await db.all(
    `
      SELECT
        game_type,
        bet_type,
        bet_value,
        amount,
        payout,
        outcome,
        resolved_payload,
        created_at
      FROM bets
      WHERE user_id = ? AND game_type = ?
      ORDER BY created_at DESC
      LIMIT ?
    `,
    userId,
    gameType,
    limit
  );

  return rows.map((bet) => ({
    gameType: bet.game_type,
    betType: bet.bet_type,
    betValue: bet.bet_value,
    amount: bet.amount,
    payout: bet.payout,
    outcome: bet.outcome,
    resolvedPayload: safeJsonParse(bet.resolved_payload, {}),
    createdAt: bet.created_at
  }));
}

async function addRewardHistory(userId, rewardType, rewardKey, title, amount, meta = {}) {
  const db = await getDb();
  await db.run(
    `
      INSERT INTO reward_history (user_id, reward_type, reward_key, title, amount, meta)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
    userId,
    rewardType,
    rewardKey,
    title,
    amount,
    JSON.stringify(meta || {})
  );

  await getProgressionService().recordRewardClaim(userId, {
    rewardType,
    rewardKey,
    title,
    amount,
    meta
  });
}

async function listRecentRewardHistory(userId, limit = 15) {
  const db = await getDb();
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
    meta: safeJsonParse(row.meta, {}),
    createdAt: row.created_at
  }));
}

async function getRewardMetrics(userId, dayIso = toIsoDate()) {
  const db = await getDb();
  const todayCounts = await db.get(
    `
      SELECT
        COUNT(*) AS total_bets,
        COUNT(DISTINCT game_type) AS distinct_game_modes,
        SUM(CASE WHEN game_type = 'blackjack' THEN 1 ELSE 0 END) AS blackjack_hands,
        SUM(CASE WHEN game_type = 'plinko' THEN 1 ELSE 0 END) AS plinko_drops,
        SUM(CASE WHEN payout > amount OR outcome IN ('win', 'blackjack', 'jackpot') THEN 1 ELSE 0 END) AS wins
      FROM bets
      WHERE user_id = ? AND DATE(created_at) = ?
    `,
    userId,
    dayIso
  );

  const todayBaccaratCounts = await db.get(
    `
      SELECT
        COUNT(*) AS total_bets,
        COUNT(DISTINCT CASE WHEN outcome IS NOT NULL THEN COALESCE(round_id, id) ELSE NULL END) AS rounds_played,
        COUNT(DISTINCT bet_value) AS distinct_bet_types,
        SUM(CASE WHEN bet_value = 'player' THEN 1 ELSE 0 END) AS player_bets,
        SUM(CASE WHEN bet_value = 'banker' THEN 1 ELSE 0 END) AS banker_bets,
        SUM(CASE WHEN bet_value = 'tie' THEN 1 ELSE 0 END) AS tie_bets,
        SUM(CASE WHEN bet_value = 'player' AND payout > amount THEN 1 ELSE 0 END) AS player_wins,
        SUM(CASE WHEN bet_value = 'banker' AND payout > amount THEN 1 ELSE 0 END) AS banker_wins,
        SUM(CASE WHEN bet_value = 'tie' AND payout > amount THEN 1 ELSE 0 END) AS tie_wins
      FROM bets
      WHERE user_id = ? AND game_type = 'baccarat' AND DATE(created_at) = ?
    `,
    userId,
    dayIso
  );

  const todayBaccaratRoundWins = await db.get(
    `
      SELECT COUNT(*) AS wins
      FROM (
        SELECT COALESCE(round_id, id) AS round_key, SUM(payout - amount) AS round_net
        FROM bets
        WHERE user_id = ? AND game_type = 'baccarat' AND DATE(created_at) = ?
        GROUP BY COALESCE(round_id, id)
      ) round_totals
      WHERE round_net > 0
    `,
    userId,
    dayIso
  );

  const todayPublicJoins = await db.get(
    `
      SELECT COUNT(DISTINCT rp.room_id) AS count
      FROM room_players rp
      JOIN rooms r ON r.id = rp.room_id
      WHERE rp.user_id = ? AND r.is_private = 0 AND DATE(rp.joined_at) = ?
    `,
    userId,
    dayIso
  );

  const todayHighRollerBaccaratJoins = await db.get(
    `
      SELECT COUNT(DISTINCT rp.room_id) AS count
      FROM room_players rp
      JOIN rooms r ON r.id = rp.room_id
      WHERE rp.user_id = ?
        AND r.game_type = 'baccarat'
        AND DATE(rp.joined_at) = ?
        AND (
          r.stake_tier_id IN ('high-roller', 'elite-tables', 'vip-blackroom', 'million-room')
          OR r.min_bet >= 1000
        )
    `,
    userId,
    dayIso
  );

  const lifetimeByGameRows = await db.all(
    `
      SELECT game_type, COUNT(*) AS count
      FROM bets
      WHERE user_id = ?
      GROUP BY game_type
    `,
    userId
  );

  const lifetimeByGame = lifetimeByGameRows.reduce((accumulator, row) => {
    accumulator[row.game_type] = row.count;
    return accumulator;
  }, {});

  const lifetimeTotals = await db.get(
    `
      SELECT
        COUNT(*) AS total_bets,
        SUM(CASE WHEN payout > amount OR outcome IN ('win', 'blackjack', 'jackpot') THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN payout > amount THEN payout - amount ELSE 0 END) AS credits_earned
      FROM bets
      WHERE user_id = ?
    `,
    userId
  );

  const seatedCount = await db.get(
    `
      SELECT COUNT(*) AS count
      FROM room_players
      WHERE user_id = ? AND is_spectator = 0
    `,
    userId
  );

  const privateRoomJoins = await db.get(
    `
      SELECT COUNT(DISTINCT rp.room_id) AS count
      FROM room_players rp
      JOIN rooms r ON r.id = rp.room_id
      WHERE rp.user_id = ? AND r.is_private = 1
    `,
    userId
  );

  const lifetimeBaccaratCounts = await db.get(
    `
      SELECT
        COUNT(*) AS total_bets,
        COUNT(DISTINCT CASE WHEN outcome IS NOT NULL THEN COALESCE(round_id, id) ELSE NULL END) AS rounds_played,
        SUM(CASE WHEN bet_value = 'player' THEN 1 ELSE 0 END) AS player_bets,
        SUM(CASE WHEN bet_value = 'banker' THEN 1 ELSE 0 END) AS banker_bets,
        SUM(CASE WHEN bet_value = 'tie' THEN 1 ELSE 0 END) AS tie_bets,
        SUM(CASE WHEN bet_value = 'player' AND payout > amount THEN 1 ELSE 0 END) AS player_wins,
        SUM(CASE WHEN bet_value = 'banker' AND payout > amount THEN 1 ELSE 0 END) AS banker_wins,
        SUM(CASE WHEN bet_value = 'tie' AND payout > amount THEN 1 ELSE 0 END) AS tie_wins
      FROM bets
      WHERE user_id = ? AND game_type = 'baccarat'
    `,
    userId
  );

  const lifetimeBaccaratRoundTotals = await db.get(
    `
      SELECT
        SUM(CASE WHEN round_net > 0 THEN 1 ELSE 0 END) AS wins,
        COALESCE(SUM(CASE WHEN round_net > 0 THEN round_net ELSE 0 END), 0) AS credits_won
      FROM (
        SELECT COALESCE(round_id, id) AS round_key, SUM(payout - amount) AS round_net
        FROM bets
        WHERE user_id = ? AND game_type = 'baccarat'
        GROUP BY COALESCE(round_id, id)
      ) round_totals
    `,
    userId
  );

  const lifetimeBaccaratRoomJoins = await db.get(
    `
      SELECT
        COUNT(DISTINCT rp.room_id) AS total_joins,
        COUNT(DISTINCT CASE
          WHEN r.stake_tier_id IN ('high-roller', 'elite-tables', 'vip-blackroom', 'million-room')
            OR r.min_bet >= 1000
          THEN rp.room_id
          ELSE NULL
        END) AS high_tier_joins
      FROM room_players rp
      JOIN rooms r ON r.id = rp.room_id
      WHERE rp.user_id = ? AND r.game_type = 'baccarat'
    `,
    userId
  );

  const dailyRewardClaims = await db.get(
    `
      SELECT COUNT(*) AS count
      FROM reward_history
      WHERE user_id = ? AND reward_type = 'daily_reward'
    `,
    userId
  );

  return {
    today: {
      totalBets: todayCounts?.total_bets || 0,
      distinctGameModes: todayCounts?.distinct_game_modes || 0,
      blackjackHands: todayCounts?.blackjack_hands || 0,
      plinkoDrops: todayCounts?.plinko_drops || 0,
      wins: todayCounts?.wins || 0,
      publicRoomJoins: todayPublicJoins?.count || 0,
      baccaratRounds: todayBaccaratCounts?.rounds_played || 0,
      baccaratWins: todayBaccaratRoundWins?.wins || 0,
      baccaratPlayerWins: todayBaccaratCounts?.player_wins || 0,
      baccaratBankerWins: todayBaccaratCounts?.banker_wins || 0,
      baccaratTieWins: todayBaccaratCounts?.tie_wins || 0,
      baccaratDistinctBetTypes: todayBaccaratCounts?.distinct_bet_types || 0,
      highRollerBaccaratJoins: todayHighRollerBaccaratJoins?.count || 0
    },
    lifetime: {
      byGame: lifetimeByGame,
      totalBets: lifetimeTotals?.total_bets || 0,
      wins: lifetimeTotals?.wins || 0,
      creditsEarned: lifetimeTotals?.credits_earned || 0,
      seatedCount: seatedCount?.count || 0,
      privateRoomJoins: privateRoomJoins?.count || 0,
      dailyRewardClaims: dailyRewardClaims?.count || 0,
      baccaratBetCount: lifetimeBaccaratCounts?.total_bets || 0,
      baccaratRounds: lifetimeBaccaratCounts?.rounds_played || 0,
      baccaratWins: lifetimeBaccaratRoundTotals?.wins || 0,
      baccaratPlayerBets: lifetimeBaccaratCounts?.player_bets || 0,
      baccaratBankerBets: lifetimeBaccaratCounts?.banker_bets || 0,
      baccaratTieBets: lifetimeBaccaratCounts?.tie_bets || 0,
      baccaratPlayerWins: lifetimeBaccaratCounts?.player_wins || 0,
      baccaratBankerWins: lifetimeBaccaratCounts?.banker_wins || 0,
      baccaratTieWins: lifetimeBaccaratCounts?.tie_wins || 0,
      baccaratCreditsWon: lifetimeBaccaratRoundTotals?.credits_won || 0,
      baccaratRoomJoins: lifetimeBaccaratRoomJoins?.total_joins || 0,
      highRollerBaccaratJoins: lifetimeBaccaratRoomJoins?.high_tier_joins || 0
    },
    baccarat: {
      today: {
        roundsPlayed: todayBaccaratCounts?.rounds_played || 0,
        wins: todayBaccaratRoundWins?.wins || 0,
        playerBets: todayBaccaratCounts?.player_bets || 0,
        bankerBets: todayBaccaratCounts?.banker_bets || 0,
        tieBets: todayBaccaratCounts?.tie_bets || 0,
        distinctBetTypes: todayBaccaratCounts?.distinct_bet_types || 0,
        highRollerJoins: todayHighRollerBaccaratJoins?.count || 0
      },
      lifetime: {
        roundsPlayed: lifetimeBaccaratCounts?.rounds_played || 0,
        wins: lifetimeBaccaratRoundTotals?.wins || 0,
        playerBets: lifetimeBaccaratCounts?.player_bets || 0,
        bankerBets: lifetimeBaccaratCounts?.banker_bets || 0,
        tieBets: lifetimeBaccaratCounts?.tie_bets || 0,
        playerWins: lifetimeBaccaratCounts?.player_wins || 0,
        bankerWins: lifetimeBaccaratCounts?.banker_wins || 0,
        tieWins: lifetimeBaccaratCounts?.tie_wins || 0,
        creditsWon: lifetimeBaccaratRoundTotals?.credits_won || 0,
        roomJoins: lifetimeBaccaratRoomJoins?.total_joins || 0,
        highRollerJoins: lifetimeBaccaratRoomJoins?.high_tier_joins || 0
      }
    }
  };
}

async function adjustCredits(userId, delta) {
  const db = await getDb();
  const result = await db.run(
    `
      UPDATE user_balances
      SET credits = credits + ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND credits + ? >= 0
    `,
    delta,
    userId,
    delta
  );

  return result.changes > 0;
}

async function claimDailyReward(userId) {
  const today = toIsoDate();
  const profile = await getUserProfile(userId);

  if (!profile) {
    return { claimed: false, reason: "User not found." };
  }

  if (profile.lastDailyReward === today) {
    return { claimed: false, reason: "Daily fake reward already claimed today." };
  }

  const db = await getDb();
  await db.run(
    `
      UPDATE user_balances
      SET credits = credits + ?, last_daily_reward = ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    DAILY_REWARD,
    today,
    userId
  );

  const rewardState = await getUserRewardState(userId);
  const previousClaimDay = profile.lastDailyReward;
  const nextRewardStreak = previousClaimDay === previousIsoDate(today)
    ? rewardState.dailyRewardStreakCurrent + 1
    : 1;
  const updatedState = {
    ...rewardState,
    dailyRewardStreakCurrent: nextRewardStreak,
    dailyRewardStreakBest: Math.max(rewardState.dailyRewardStreakBest, nextRewardStreak)
  };

  await saveUserRewardState(userId, updatedState);
  await addRewardHistory(
    userId,
    "daily_reward",
    "daily_reward",
    "Daily Reward Claimed",
    DAILY_REWARD,
    {
      day: today,
      streak: nextRewardStreak,
      fakeCreditsOnly: true
    }
  );

  return {
    claimed: true,
    amount: DAILY_REWARD,
    profile: await getUserProfile(userId),
    dailyRewardStreakCurrent: nextRewardStreak,
    dailyRewardStreakBest: Math.max(rewardState.dailyRewardStreakBest, nextRewardStreak)
  };
}

async function syncRoomStakeDetails(roomId, gameType, stakeTierId = DEFAULT_STAKE_TIER_ID) {
  const db = await getDb();
  const tierDetails = buildStakeDetails(gameType, stakeTierId);

  await db.run(
    `
      UPDATE rooms
      SET
        stake_tier_id = ?,
        stake_tier_name = ?,
        min_bet = ?,
        max_bet = ?,
        recommended_balance = ?,
        max_seats = ?
      WHERE id = ?
    `,
    tierDetails.tierId,
    tierDetails.tierName,
    tierDetails.minBet,
    tierDetails.maxBet,
    tierDetails.recommendedBalance,
    tierDetails.maxSeats,
    roomId
  );
}

async function syncAllRoomStakeDetails() {
  const db = await getDb();
  const rows = await db.all("SELECT id, game_type, stake_tier_id FROM rooms");

  for (const row of rows) {
    await syncRoomStakeDetails(
      row.id,
      row.game_type,
      row.stake_tier_id || DEFAULT_STAKE_TIER_ID
    );
  }
}

async function createRoom({
  code = null,
  name,
  gameType,
  isPrivate,
  ownerUserId = null,
  stakeTierId = DEFAULT_STAKE_TIER_ID
}) {
  const db = await getDb();
  const tierDetails = buildStakeDetails(gameType, stakeTierId);
  const result = await db.run(
    `
      INSERT INTO rooms (
        code,
        name,
        game_type,
        stake_tier_id,
        stake_tier_name,
        min_bet,
        max_bet,
        recommended_balance,
        is_private,
        owner_user_id,
        status,
        max_seats,
        current_state
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting', ?, ?)
    `,
    code,
    name,
    gameType,
    tierDetails.tierId,
    tierDetails.tierName,
    tierDetails.minBet,
    tierDetails.maxBet,
    tierDetails.recommendedBalance,
    isPrivate ? 1 : 0,
    ownerUserId,
    tierDetails.maxSeats,
    "{}"
  );

  return getRoomById(result.lastID);
}

async function listPublicRooms(gameType = null, stakeTierId = null) {
  const db = await getDb();
  const params = [];
  let whereClause = "WHERE r.is_private = 0";

  if (gameType) {
    whereClause += " AND r.game_type = ?";
    params.push(gameType);
  }

  if (stakeTierId) {
    whereClause += " AND r.stake_tier_id = ?";
    params.push(stakeTierId);
  }

  const rows = await db.all(
    `
      SELECT
        r.*,
        u.username AS owner_username,
        COUNT(rp.user_id) AS player_count,
        COALESCE(SUM(CASE WHEN rp.is_spectator = 0 THEN 1 ELSE 0 END), 0) AS seated_count,
        COALESCE(SUM(CASE WHEN rp.is_spectator = 1 THEN 1 ELSE 0 END), 0) AS spectator_count
      FROM rooms r
      LEFT JOIN users u ON u.id = r.owner_user_id
      LEFT JOIN room_players rp ON rp.room_id = r.id
      ${whereClause}
      GROUP BY r.id
      ORDER BY r.game_type, r.min_bet, r.created_at
    `,
    ...params
  );
  const mappedRooms = [];

  for (const row of rows) {
    const room = mapRoomRow(row);
    room.previewPlayers = await listRoomPreviewPlayers(room.id, 3);
    room.presenceLabels = buildPresenceLabels(room);
    mappedRooms.push(room);
  }

  return mappedRooms;
}

async function getRoomById(roomId) {
  const db = await getDb();
  const row = await db.get(
    `
      SELECT
        r.*,
        u.username AS owner_username,
        (
          SELECT COUNT(*)
          FROM room_players rp_count
          WHERE rp_count.room_id = r.id
        ) AS player_count,
        (
          SELECT COUNT(*)
          FROM room_players rp_count
          WHERE rp_count.room_id = r.id AND rp_count.is_spectator = 0
        ) AS seated_count,
        (
          SELECT COUNT(*)
          FROM room_players rp_count
          WHERE rp_count.room_id = r.id AND rp_count.is_spectator = 1
        ) AS spectator_count
      FROM rooms r
      LEFT JOIN users u ON u.id = r.owner_user_id
      WHERE r.id = ?
    `,
    roomId
  );

  const room = mapRoomRow(row);

  if (!room) {
    return null;
  }

  room.previewPlayers = await listRoomPreviewPlayers(room.id, 3);
  room.presenceLabels = buildPresenceLabels(room);
  return room;
}

async function getRoomByCode(code) {
  const db = await getDb();
  const row = await db.get(
    `
      SELECT
        r.*,
        u.username AS owner_username,
        (
          SELECT COUNT(*)
          FROM room_players rp_count
          WHERE rp_count.room_id = r.id
        ) AS player_count,
        (
          SELECT COUNT(*)
          FROM room_players rp_count
          WHERE rp_count.room_id = r.id AND rp_count.is_spectator = 0
        ) AS seated_count,
        (
          SELECT COUNT(*)
          FROM room_players rp_count
          WHERE rp_count.room_id = r.id AND rp_count.is_spectator = 1
        ) AS spectator_count
      FROM rooms r
      LEFT JOIN users u ON u.id = r.owner_user_id
      WHERE r.code = ?
    `,
    code
  );

  const room = mapRoomRow(row);

  if (!room) {
    return null;
  }

  room.previewPlayers = await listRoomPreviewPlayers(room.id, 3);
  room.presenceLabels = buildPresenceLabels(room);
  return room;
}

async function upsertRoomPlayer(roomId, userId) {
  const db = await getDb();
  await db.run(
    `
      INSERT INTO room_players (room_id, user_id, is_spectator, current_bet)
      VALUES (?, ?, 1, 0)
      ON CONFLICT (room_id, user_id)
      DO UPDATE SET joined_at = CURRENT_TIMESTAMP
    `,
    roomId,
    userId
  );

  return getRoomMembership(roomId, userId);
}

async function getRoomMembership(roomId, userId) {
  const db = await getDb();
  const row = await db.get(
    `
      SELECT
        rp.*,
        u.username,
        ub.credits,
        usp.avatar_key,
        usp.avatar_mode,
        usp.avatar_upload_path,
        usp.selected_title_key,
        up.current_rank
      FROM room_players rp
      JOIN users u ON u.id = rp.user_id
      JOIN user_balances ub ON ub.user_id = u.id
      LEFT JOIN user_social_profile usp ON usp.user_id = u.id
      LEFT JOIN user_progress up ON up.user_id = u.id
      WHERE rp.room_id = ? AND rp.user_id = ?
    `,
    roomId,
    userId
  );

  return mapPlayerRow(row);
}

async function listRoomPlayers(roomId) {
  const db = await getDb();
  const rows = await db.all(
    `
      SELECT
        rp.*,
        u.username,
        ub.credits,
        usp.avatar_key,
        usp.avatar_mode,
        usp.avatar_upload_path,
        usp.selected_title_key,
        up.current_rank
      FROM room_players rp
      JOIN users u ON u.id = rp.user_id
      JOIN user_balances ub ON ub.user_id = u.id
      LEFT JOIN user_social_profile usp ON usp.user_id = u.id
      LEFT JOIN user_progress up ON up.user_id = u.id
      WHERE rp.room_id = ?
      ORDER BY rp.is_spectator ASC, rp.seat_index ASC, rp.joined_at ASC
    `,
    roomId
  );

  return rows.map(mapPlayerRow);
}

async function seatPlayer(roomId, userId, seatIndex) {
  const db = await getDb();
  const seatTaken = await db.get(
    `
      SELECT id
      FROM room_players
      WHERE room_id = ? AND seat_index = ? AND user_id <> ?
    `,
    roomId,
    seatIndex,
    userId
  );

  if (seatTaken) {
    throw new Error("That seat is already taken.");
  }

  await db.run(
    `
      UPDATE room_players
      SET seat_index = ?, is_spectator = 0
      WHERE room_id = ? AND user_id = ?
    `,
    seatIndex,
    roomId,
    userId
  );

  return getRoomMembership(roomId, userId);
}

async function unseatPlayer(roomId, userId) {
  const db = await getDb();
  await db.run(
    `
      UPDATE room_players
      SET seat_index = NULL, is_spectator = 1
      WHERE room_id = ? AND user_id = ?
    `,
    roomId,
    userId
  );

  return getRoomMembership(roomId, userId);
}

async function setPlayerCurrentBet(roomId, userId, amount) {
  const db = await getDb();
  await db.run(
    `
      UPDATE room_players
      SET current_bet = ?
      WHERE room_id = ? AND user_id = ?
    `,
    amount,
    roomId,
    userId
  );
}

async function incrementPlayerCurrentBet(roomId, userId, amount) {
  const db = await getDb();
  await db.run(
    `
      UPDATE room_players
      SET current_bet = current_bet + ?
      WHERE room_id = ? AND user_id = ?
    `,
    amount,
    roomId,
    userId
  );
}

async function resetRoomPlayerBets(roomId) {
  const db = await getDb();
  await db.run(
    "UPDATE room_players SET current_bet = 0 WHERE room_id = ?",
    roomId
  );
}

async function removeRoomPlayer(roomId, userId) {
  const db = await getDb();
  await db.run(
    "DELETE FROM room_players WHERE room_id = ? AND user_id = ?",
    roomId,
    userId
  );
}

async function getRoomDetails(roomId) {
  const room = await getRoomById(roomId);

  if (!room) {
    return null;
  }

  const players = await listRoomPlayers(roomId);

  return {
    room,
    players,
    spectators: players.filter((player) => player.isSpectator),
    spectatorCount: players.filter((player) => player.isSpectator).length,
    activities: await getRoomActivities(roomId, 30)
  };
}

async function saveRoomState(roomId, state, status = "waiting") {
  const db = await getDb();
  await db.run(
    `
      UPDATE rooms
      SET current_state = ?, status = ?
      WHERE id = ?
    `,
    JSON.stringify(state),
    status,
    roomId
  );
}

async function createRound(roomId, gameType, state, payload = {}) {
  const db = await getDb();
  const result = await db.run(
    `
      INSERT INTO game_rounds (room_id, game_type, state, payload)
      VALUES (?, ?, ?, ?)
    `,
    roomId,
    gameType,
    state,
    JSON.stringify(payload)
  );

  return result.lastID;
}

async function finishRound(roundId, state, result = null, payload = {}) {
  const db = await getDb();
  const round = await db.get(
    "SELECT id, room_id, game_type FROM game_rounds WHERE id = ?",
    roundId
  );
  await db.run(
    `
      UPDATE game_rounds
      SET state = ?, result = ?, payload = ?, ended_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
    state,
    result ? JSON.stringify(result) : null,
    JSON.stringify(payload),
    roundId
  );

  if (round) {
    await getProgressionService().recordRoundSettlement({
      roundId: round.id,
      roomId: round.room_id,
      gameType: round.game_type,
      state,
      result,
      payload
    });
  }
}

async function createBet({
  roomId = null,
  userId,
  gameType,
  roundId = null,
  betType,
  betValue,
  amount
}) {
  const db = await getDb();
  const result = await db.run(
    `
      INSERT INTO bets (room_id, user_id, game_type, round_id, bet_type, bet_value, amount)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    roomId,
    userId,
    gameType,
    roundId,
    betType,
    betValue,
    amount
  );

  await getProgressionService().recordBetPlaced({
    userId,
    gameType,
    roomId,
    betType,
    betValue,
    amount
  });

  return result.lastID;
}

async function attachPendingBetsToRound(roomId, gameType, roundId) {
  const db = await getDb();
  await db.run(
    `
      UPDATE bets
      SET round_id = ?
      WHERE room_id = ? AND game_type = ? AND round_id IS NULL AND outcome IS NULL
    `,
    roundId,
    roomId,
    gameType
  );
}

async function listRoundBets(roundId) {
  const db = await getDb();
  return db.all(
    `
      SELECT *
      FROM bets
      WHERE round_id = ?
      ORDER BY created_at ASC
    `,
    roundId
  );
}

async function settleBetById(betId, outcome, payout, resolvedPayload = {}) {
  const db = await getDb();
  const bet = await db.get(
    "SELECT user_id, game_type FROM bets WHERE id = ?",
    betId
  );
  await db.run(
    `
      UPDATE bets
      SET outcome = ?, payout = ?, resolved_payload = ?
      WHERE id = ?
    `,
    outcome,
    payout,
    JSON.stringify(resolvedPayload),
    betId
  );

  if (bet) {
    await getProgressionService().recordSoloSettlement(bet.user_id, bet.game_type, {
      betId,
      outcome,
      payout,
      resolvedPayload
    });
  }
}

async function listPendingBets(roomId, userId, gameType) {
  const db = await getDb();
  return db.all(
    `
      SELECT *
      FROM bets
      WHERE room_id = ? AND user_id = ? AND game_type = ? AND round_id IS NULL AND outcome IS NULL
      ORDER BY created_at ASC
    `,
    roomId,
    userId,
    gameType
  );
}

async function deletePendingBets(roomId, userId, gameType) {
  const db = await getDb();
  await db.run(
    `
      DELETE FROM bets
      WHERE room_id = ? AND user_id = ? AND game_type = ? AND round_id IS NULL AND outcome IS NULL
    `,
    roomId,
    userId,
    gameType
  );
}

async function logActivity(roomId, type, message) {
  const db = await getDb();
  const result = await db.run(
    `
      INSERT INTO activity_logs (room_id, type, message)
      VALUES (?, ?, ?)
    `,
    roomId,
    type,
    message
  );

  await db.run(
    `
      DELETE FROM activity_logs
      WHERE room_id = ? AND id NOT IN (
        SELECT id
        FROM activity_logs
        WHERE room_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      )
    `,
    roomId,
    roomId,
    MAX_ACTIVITY_LOGS
  );

  const activity = await db.get("SELECT * FROM activity_logs WHERE id = ?", result.lastID);
  return mapActivityRow(activity);
}

async function getRoomActivities(roomId, limit = 20) {
  const db = await getDb();
  const rows = await db.all(
    `
      SELECT *
      FROM activity_logs
      WHERE room_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ?
    `,
    roomId,
    limit
  );

  return rows.map(mapActivityRow).reverse();
}

async function deleteEmptyPrivateRooms() {
  const db = await getDb();
  await db.run(
    `
      DELETE FROM rooms
      WHERE is_private = 1
        AND id NOT IN (SELECT DISTINCT room_id FROM room_players)
    `
  );
}

module.exports = {
  addRewardHistory,
  adjustCredits,
  attachPendingBetsToRound,
  claimDailyReward,
  createBet,
  createRoom,
  createRound,
  createUser,
  clearUserVideoPokerHand,
  deleteEmptyPrivateRooms,
  deletePendingBets,
  findUserById,
  findUserByUsername,
  finishRound,
  getAdminStats,
  getUserAdminInfo,
  getRoomActivities,
  getRoomByCode,
  getRoomById,
  getRoomDetails,
  getRoomMembership,
  getUserProfile,
  getUserSocialProfile,
  getUserVideoPokerHand,
  getUserRewardState,
  getRewardMetrics,
  listRecentGameBets,
  listRecentRewardHistory,
  markUserLoginDay,
  getUserStats,
  incrementPlayerCurrentBet,
  incrementQuickChatCount,
  listPendingBets,
  listAdminLogs,
  listIpBans,
  listPublicRooms,
  listRoomPlayers,
  listRoundBets,
  logAdminAction,
  logActivity,
  addIpBan,
  adjustCreditsSafe,
  isIpBanned,
  removeRoomPlayer,
  removeIpBan,
  resetRoomPlayerBets,
  searchUsers,
  setUserBanStatus,
  saveRoomState,
  saveUserVideoPokerHand,
  syncAllRoomStakeDetails,
  syncRoomStakeDetails,
  seatPlayer,
  setPlayerCurrentBet,
  settleBetById,
  saveUserRewardState,
  updateUserLastLogin,
  updateUserSocialProfile,
  upsertRoomPlayer,
  unseatPlayer
};
