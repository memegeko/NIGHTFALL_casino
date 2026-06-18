module.exports = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    is_banned INTEGER NOT NULL DEFAULT 0,
    ban_reason TEXT,
    banned_at TEXT,
    banned_by TEXT,
    last_ip TEXT,
    last_login_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS user_balances (
    user_id INTEGER PRIMARY KEY,
    credits INTEGER NOT NULL DEFAULT 2000,
    last_daily_reward TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_reward_state (
    user_id INTEGER PRIMARY KEY,
    last_login_date TEXT,
    login_streak_current INTEGER NOT NULL DEFAULT 0,
    login_streak_best INTEGER NOT NULL DEFAULT 0,
    daily_reward_streak_current INTEGER NOT NULL DEFAULT 0,
    daily_reward_streak_best INTEGER NOT NULL DEFAULT 0,
    challenge_claims TEXT NOT NULL DEFAULT '{}',
    achievement_claims TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reward_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    reward_type TEXT NOT NULL,
    reward_key TEXT NOT NULL,
    title TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    meta TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_progress (
    user_id INTEGER PRIMARY KEY,
    rank_points INTEGER NOT NULL DEFAULT 0,
    current_rank TEXT NOT NULL DEFAULT 'bronze',
    total_rounds_played INTEGER NOT NULL DEFAULT 0,
    total_bets_placed INTEGER NOT NULL DEFAULT 0,
    total_wagered INTEGER NOT NULL DEFAULT 0,
    total_wins INTEGER NOT NULL DEFAULT 0,
    total_losses INTEGER NOT NULL DEFAULT 0,
    total_pushes INTEGER NOT NULL DEFAULT 0,
    total_credits_won INTEGER NOT NULL DEFAULT 0,
    total_credits_lost INTEGER NOT NULL DEFAULT 0,
    biggest_single_win INTEGER NOT NULL DEFAULT 0,
    favorite_game TEXT,
    total_rewards_earned INTEGER NOT NULL DEFAULT 0,
    public_room_joins INTEGER NOT NULL DEFAULT 0,
    private_room_joins INTEGER NOT NULL DEFAULT 0,
    high_tier_room_joins INTEGER NOT NULL DEFAULT 0,
    vip_blackroom_joins INTEGER NOT NULL DEFAULT 0,
    million_room_joins INTEGER NOT NULL DEFAULT 0,
    distinct_games_played_count INTEGER NOT NULL DEFAULT 0,
    last_backfilled_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_game_stats (
    user_id INTEGER NOT NULL,
    game_type TEXT NOT NULL,
    rounds_played INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    pushes INTEGER NOT NULL DEFAULT 0,
    bets_placed INTEGER NOT NULL DEFAULT 0,
    total_wagered INTEGER NOT NULL DEFAULT 0,
    total_credits_won INTEGER NOT NULL DEFAULT 0,
    total_credits_lost INTEGER NOT NULL DEFAULT 0,
    biggest_win INTEGER NOT NULL DEFAULT 0,
    detail_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, game_type),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_daily_challenge_state (
    user_id INTEGER NOT NULL,
    challenge_day TEXT NOT NULL,
    challenge_id TEXT NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    claimed_at TEXT,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, challenge_day, challenge_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_achievements (
    user_id INTEGER NOT NULL,
    achievement_id TEXT NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0,
    unlocked_at TEXT,
    claimed_at TEXT,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, achievement_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_social_profile (
    user_id INTEGER PRIMARY KEY,
    avatar_key TEXT NOT NULL DEFAULT 'ember',
    avatar_mode TEXT NOT NULL DEFAULT 'preset',
    avatar_upload_path TEXT,
    avatar_upload_original_url TEXT,
    selected_title_key TEXT NOT NULL DEFAULT 'house_favorite',
    theme_key TEXT NOT NULL DEFAULT 'classic-nightfall',
    announcer_enabled INTEGER NOT NULL DEFAULT 1,
    ambient_enabled INTEGER NOT NULL DEFAULT 1,
    big_win_intensity TEXT NOT NULL DEFAULT 'premium',
    quick_chat_count INTEGER NOT NULL DEFAULT 0,
    spectator_sessions_count INTEGER NOT NULL DEFAULT 0,
    watched_tables_count INTEGER NOT NULL DEFAULT 0,
    public_table_presence_count INTEGER NOT NULL DEFAULT 0,
    last_quick_chat_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_daily_wheel_state (
    user_id INTEGER PRIMARY KEY,
    last_spin_day TEXT,
    last_reward_key TEXT,
    last_reward_amount INTEGER NOT NULL DEFAULT 0,
    last_spin_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_video_poker_hands (
    user_id INTEGER PRIMARY KEY,
    bet_id INTEGER NOT NULL,
    bet_amount INTEGER NOT NULL,
    initial_cards_json TEXT NOT NULL,
    remaining_deck_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (bet_id) REFERENCES bets(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    room_id INTEGER,
    game_type TEXT NOT NULL DEFAULT 'all',
    activity_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS global_activity_feed (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER,
    user_id INTEGER,
    game_type TEXT NOT NULL DEFAULT 'all',
    activity_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE,
    name TEXT NOT NULL,
    game_type TEXT NOT NULL,
    stake_tier_id TEXT NOT NULL DEFAULT 'low-stakes',
    stake_tier_name TEXT NOT NULL DEFAULT 'Low Stakes',
    min_bet INTEGER NOT NULL DEFAULT 50,
    max_bet INTEGER NOT NULL DEFAULT 1000,
    recommended_balance INTEGER NOT NULL DEFAULT 400,
    is_private INTEGER NOT NULL DEFAULT 0,
    owner_user_id INTEGER,
    status TEXT NOT NULL DEFAULT 'waiting',
    max_seats INTEGER NOT NULL DEFAULT 5,
    current_state TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS room_players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    seat_index INTEGER,
    is_spectator INTEGER NOT NULL DEFAULT 1,
    current_bet INTEGER NOT NULL DEFAULT 0,
    joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (room_id, user_id),
    UNIQUE (room_id, seat_index),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS game_rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER,
    game_type TEXT NOT NULL,
    state TEXT NOT NULL,
    payload TEXT,
    result TEXT,
    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at TEXT,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER,
    user_id INTEGER NOT NULL,
    game_type TEXT NOT NULL,
    round_id INTEGER,
    bet_type TEXT NOT NULL,
    bet_value TEXT NOT NULL,
    amount INTEGER NOT NULL,
    outcome TEXT,
    payout INTEGER NOT NULL DEFAULT 0,
    resolved_payload TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (round_id) REFERENCES game_rounds(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ip_bans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ip_address TEXT NOT NULL UNIQUE,
    reason TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS admin_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action_type TEXT NOT NULL,
    target_user_id INTEGER,
    target_ip TEXT,
    amount INTEGER,
    reason TEXT,
    meta TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_rooms_private_game ON rooms (is_private, game_type);
  CREATE INDEX IF NOT EXISTS idx_room_players_room ON room_players (room_id);
  CREATE INDEX IF NOT EXISTS idx_bets_room_round ON bets (room_id, round_id);
  CREATE INDEX IF NOT EXISTS idx_bets_user_created ON bets (user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_activity_room_created ON activity_logs (room_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_reward_history_user_created ON reward_history (user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_user_game_stats_user ON user_game_stats (user_id, game_type);
  CREATE INDEX IF NOT EXISTS idx_daily_challenge_state_user_day ON user_daily_challenge_state (user_id, challenge_day);
  CREATE INDEX IF NOT EXISTS idx_user_achievements_user ON user_achievements (user_id, achievement_id);
  CREATE INDEX IF NOT EXISTS idx_user_social_profile_user ON user_social_profile (user_id);
  CREATE INDEX IF NOT EXISTS idx_user_daily_wheel_state_user ON user_daily_wheel_state (user_id);
  CREATE INDEX IF NOT EXISTS idx_user_video_poker_hands_user ON user_video_poker_hands (user_id);
  CREATE INDEX IF NOT EXISTS idx_user_history_user_created ON user_history (user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_global_activity_created ON global_activity_feed (created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_ip_bans_ip ON ip_bans (ip_address);
  CREATE INDEX IF NOT EXISTS idx_admin_logs_created ON admin_logs (created_at DESC);
`;
