const { getDb } = require("../database/db");
const { avatarByKey, titleByKey } = require("./playerFlair");
const { safeJsonParse } = require("./helpers");

const MAX_USER_HISTORY_ITEMS = 120;
const MAX_GLOBAL_ACTIVITY_ITEMS = 180;

async function trimUserHistory(db, userId) {
  await db.run(
    `
      DELETE FROM user_history
      WHERE user_id = ?
        AND id NOT IN (
          SELECT id
          FROM user_history
          WHERE user_id = ?
          ORDER BY created_at DESC, id DESC
          LIMIT ?
        )
    `,
    userId,
    userId,
    MAX_USER_HISTORY_ITEMS
  );
}

async function trimGlobalActivity(db) {
  await db.run(
    `
      DELETE FROM global_activity_feed
      WHERE id NOT IN (
        SELECT id
        FROM global_activity_feed
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      )
    `,
    MAX_GLOBAL_ACTIVITY_ITEMS
  );
}

async function addUserHistory({
  userId,
  roomId = null,
  gameType = "all",
  activityType,
  title,
  description,
  amount = 0,
  meta = {}
}) {
  if (!userId || !activityType || !title || !description) {
    return null;
  }

  const db = await getDb();
  const result = await db.run(
    `
      INSERT INTO user_history (
        user_id,
        room_id,
        game_type,
        activity_type,
        title,
        description,
        amount,
        meta_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    userId,
    roomId,
    gameType,
    activityType,
    title,
    description,
    amount,
    JSON.stringify(meta || {})
  );

  await trimUserHistory(db, userId);
  return result.lastID;
}

async function addGlobalActivity({
  roomId = null,
  userId = null,
  gameType = "all",
  activityType,
  title,
  description,
  amount = 0,
  meta = {}
}) {
  if (!activityType || !title || !description) {
    return null;
  }

  const db = await getDb();
  const result = await db.run(
    `
      INSERT INTO global_activity_feed (
        room_id,
        user_id,
        game_type,
        activity_type,
        title,
        description,
        amount,
        meta_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    roomId,
    userId,
    gameType,
    activityType,
    title,
    description,
    amount,
    JSON.stringify(meta || {})
  );

  await trimGlobalActivity(db);
  return result.lastID;
}

function mapUserHistoryRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    roomId: row.room_id,
    gameType: row.game_type,
    activityType: row.activity_type,
    title: row.title,
    description: row.description,
    amount: row.amount || 0,
    meta: safeJsonParse(row.meta_json, {}),
    createdAt: row.created_at
  };
}

function mapGlobalActivityRow(row) {
  return {
    id: row.id,
    roomId: row.room_id,
    userId: row.user_id,
    gameType: row.game_type,
    activityType: row.activity_type,
    title: row.title,
    description: row.description,
    amount: row.amount || 0,
    meta: safeJsonParse(row.meta_json, {}),
    createdAt: row.created_at,
    user: row.user_id ? {
      id: row.user_id,
      username: row.username,
      avatarKey: row.avatar_key || avatarByKey().key,
      titleKey: row.selected_title_key || titleByKey().key,
      titleLabel: titleByKey(row.selected_title_key).label,
      currentRank: row.current_rank || "bronze"
    } : null
  };
}

async function listUserHistory(userId, limit = 24) {
  const db = await getDb();
  const rows = await db.all(
    `
      SELECT *
      FROM user_history
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ?
    `,
    userId,
    limit
  );

  return rows.map(mapUserHistoryRow);
}

async function listGlobalActivity(limit = 18) {
  const db = await getDb();
  const rows = await db.all(
    `
      SELECT
        g.*,
        u.username,
        usp.avatar_key,
        usp.selected_title_key,
        up.current_rank
      FROM global_activity_feed g
      LEFT JOIN users u ON u.id = g.user_id
      LEFT JOIN user_social_profile usp ON usp.user_id = g.user_id
      LEFT JOIN user_progress up ON up.user_id = g.user_id
      ORDER BY g.created_at DESC, g.id DESC
      LIMIT ?
    `,
    limit
  );

  return rows.map(mapGlobalActivityRow);
}

module.exports = {
  addGlobalActivity,
  addUserHistory,
  listGlobalActivity,
  listUserHistory
};
