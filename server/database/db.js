const path = require("path");
const sqlite3 = require("sqlite3");
const { open } = require("sqlite");
const schemaSql = require("./schema");

const databaseFile = path.join(__dirname, "nightfall.db");
let databasePromise;

async function getTableColumns(db, tableName) {
  const rows = await db.all(`PRAGMA table_info(${tableName})`);
  return new Set(rows.map((row) => row.name));
}

async function ensureRoomTierColumns(db) {
  const roomColumns = [
    { name: "stake_tier_id", definition: "TEXT NOT NULL DEFAULT 'low-stakes'" },
    { name: "stake_tier_name", definition: "TEXT NOT NULL DEFAULT 'Low Stakes'" },
    { name: "min_bet", definition: "INTEGER NOT NULL DEFAULT 50" },
    { name: "max_bet", definition: "INTEGER NOT NULL DEFAULT 1000" },
    { name: "recommended_balance", definition: "INTEGER NOT NULL DEFAULT 400" }
  ];
  const existingColumns = await getTableColumns(db, "rooms");

  for (const column of roomColumns) {
    if (existingColumns.has(column.name)) {
      continue;
    }

    await db.exec(`ALTER TABLE rooms ADD COLUMN ${column.name} ${column.definition};`);
  }
}

async function ensureUserAdminColumns(db) {
  const userColumns = [
    { name: "is_banned", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "ban_reason", definition: "TEXT" },
    { name: "banned_at", definition: "TEXT" },
    { name: "banned_by", definition: "TEXT" },
    { name: "last_ip", definition: "TEXT" },
    { name: "last_login_at", definition: "TEXT" }
  ];
  const existingColumns = await getTableColumns(db, "users");

  for (const column of userColumns) {
    if (existingColumns.has(column.name)) {
      continue;
    }

    await db.exec(`ALTER TABLE users ADD COLUMN ${column.name} ${column.definition};`);
  }
}

async function ensureUserProgressColumns(db) {
  const progressColumns = [
    { name: "rank_points", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "current_rank", definition: "TEXT NOT NULL DEFAULT 'bronze'" },
    { name: "total_rounds_played", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_bets_placed", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_wagered", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_wins", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_losses", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_pushes", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_credits_won", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_credits_lost", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "biggest_single_win", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "favorite_game", definition: "TEXT" },
    { name: "total_rewards_earned", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "public_room_joins", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "private_room_joins", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "high_tier_room_joins", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "vip_blackroom_joins", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "million_room_joins", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "distinct_games_played_count", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "last_backfilled_at", definition: "TEXT" },
    { name: "created_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    { name: "updated_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" }
  ];
  const existingColumns = await getTableColumns(db, "user_progress");

  for (const column of progressColumns) {
    if (existingColumns.has(column.name)) {
      continue;
    }

    await db.exec(`ALTER TABLE user_progress ADD COLUMN ${column.name} ${column.definition};`);
  }
}

async function ensureUserGameStatsColumns(db) {
  const statColumns = [
    { name: "rounds_played", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "wins", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "losses", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "pushes", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "bets_placed", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_wagered", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_credits_won", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "total_credits_lost", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "biggest_win", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "detail_json", definition: "TEXT NOT NULL DEFAULT '{}'" },
    { name: "created_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    { name: "updated_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" }
  ];
  const existingColumns = await getTableColumns(db, "user_game_stats");

  for (const column of statColumns) {
    if (existingColumns.has(column.name)) {
      continue;
    }

    await db.exec(`ALTER TABLE user_game_stats ADD COLUMN ${column.name} ${column.definition};`);
  }
}

async function ensureDailyChallengeStateColumns(db) {
  const stateColumns = [
    { name: "progress", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "completed_at", definition: "TEXT" },
    { name: "claimed_at", definition: "TEXT" },
    { name: "meta_json", definition: "TEXT NOT NULL DEFAULT '{}'" },
    { name: "created_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    { name: "updated_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" }
  ];
  const existingColumns = await getTableColumns(db, "user_daily_challenge_state");

  for (const column of stateColumns) {
    if (existingColumns.has(column.name)) {
      continue;
    }

    await db.exec(`ALTER TABLE user_daily_challenge_state ADD COLUMN ${column.name} ${column.definition};`);
  }
}

async function ensureAchievementColumns(db) {
  const achievementColumns = [
    { name: "progress", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "unlocked_at", definition: "TEXT" },
    { name: "claimed_at", definition: "TEXT" },
    { name: "meta_json", definition: "TEXT NOT NULL DEFAULT '{}'" },
    { name: "created_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    { name: "updated_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" }
  ];
  const existingColumns = await getTableColumns(db, "user_achievements");

  for (const column of achievementColumns) {
    if (existingColumns.has(column.name)) {
      continue;
    }

    await db.exec(`ALTER TABLE user_achievements ADD COLUMN ${column.name} ${column.definition};`);
  }
}

async function ensureUserSocialProfileColumns(db) {
  const socialColumns = [
    { name: "avatar_key", definition: "TEXT NOT NULL DEFAULT 'ember'" },
    { name: "avatar_mode", definition: "TEXT NOT NULL DEFAULT 'preset'" },
    { name: "avatar_upload_path", definition: "TEXT" },
    { name: "avatar_upload_original_url", definition: "TEXT" },
    { name: "selected_title_key", definition: "TEXT NOT NULL DEFAULT 'house_favorite'" },
    { name: "theme_key", definition: "TEXT NOT NULL DEFAULT 'classic-nightfall'" },
    { name: "announcer_enabled", definition: "INTEGER NOT NULL DEFAULT 1" },
    { name: "ambient_enabled", definition: "INTEGER NOT NULL DEFAULT 1" },
    { name: "big_win_intensity", definition: "TEXT NOT NULL DEFAULT 'premium'" },
    { name: "quick_chat_count", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "spectator_sessions_count", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "watched_tables_count", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "public_table_presence_count", definition: "INTEGER NOT NULL DEFAULT 0" },
    { name: "last_quick_chat_at", definition: "TEXT" },
    { name: "created_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" },
    { name: "updated_at", definition: "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP" }
  ];
  const existingColumns = await getTableColumns(db, "user_social_profile");

  for (const column of socialColumns) {
    if (existingColumns.has(column.name)) {
      continue;
    }

    await db.exec(`ALTER TABLE user_social_profile ADD COLUMN ${column.name} ${column.definition};`);
  }
}

async function getDb() {
  if (!databasePromise) {
    databasePromise = open({
      filename: databaseFile,
      driver: sqlite3.Database
    });
  }

  const db = await databasePromise;
  await db.exec("PRAGMA foreign_keys = ON;");
  return db;
}

async function initDatabase() {
  const db = await getDb();
  await db.exec(schemaSql);
  await ensureUserAdminColumns(db);
  await ensureRoomTierColumns(db);
  await ensureUserProgressColumns(db);
  await ensureUserGameStatsColumns(db);
  await ensureDailyChallengeStateColumns(db);
  await ensureAchievementColumns(db);
  await ensureUserSocialProfileColumns(db);
  await db.exec("CREATE INDEX IF NOT EXISTS idx_rooms_game_tier ON rooms (game_type, stake_tier_id);");

  return db;
}

module.exports = {
  getDb,
  initDatabase,
  databaseFile
};
