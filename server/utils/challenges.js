const DAILY_CHALLENGE_POOL = [
  {
    id: "play_blackjack_hand",
    title: "Play 1 Blackjack Hand",
    description: "Complete one blackjack hand at any table.",
    target: 1,
    reward: 100,
    gameType: "blackjack"
  },
  {
    id: "join_public_room",
    title: "Join 1 Public Room",
    description: "Join one public fake-credit room on the floor.",
    target: 1,
    reward: 90,
    gameType: "all"
  },
  {
    id: "place_total_bets",
    title: "Place 5 Total Bets",
    description: "Make five total fake-credit bets across the casino.",
    target: 5,
    reward: 120,
    gameType: "all"
  },
  {
    id: "win_any_round",
    title: "Win 1 Round",
    description: "Book one positive result in any game mode.",
    target: 1,
    reward: 140,
    gameType: "all"
  },
  {
    id: "drop_three_plinko_balls",
    title: "Drop 3 Plinko Balls",
    description: "Run three Plinko drops on the side board.",
    target: 3,
    reward: 110,
    gameType: "plinko"
  },
  {
    id: "spin_lucky_wheel",
    title: "Spin Lucky Wheel",
    description: "Use today's Lucky Wheel spin in House Rewards.",
    target: 1,
    reward: 120,
    gameType: "all"
  },
  {
    id: "play_baccarat_round",
    title: "Play 1 Baccarat Round",
    description: "Finish one Baccarat round in the salon.",
    target: 1,
    reward: 115,
    gameType: "baccarat"
  },
  {
    id: "play_video_poker_hand",
    title: "Play 1 Video Poker Hand",
    description: "Deal and draw one fake-credit Video Poker hand.",
    target: 1,
    reward: 110,
    gameType: "video-poker"
  },
  {
    id: "play_keno_draw",
    title: "Play 1 Keno Draw",
    description: "Run one Keno draw on the side board.",
    target: 1,
    reward: 110,
    gameType: "keno"
  },
  {
    id: "try_two_game_modes",
    title: "Try 2 Game Modes",
    description: "Place bets in two different game modes today.",
    target: 2,
    reward: 125,
    gameType: "all"
  },
  {
    id: "join_high_roller_room",
    title: "Join a High Roller Room",
    description: "Step into one High Roller or above room.",
    target: 1,
    reward: 170,
    gameType: "all"
  },
  {
    id: "claim_daily_reward",
    title: "Claim Your Daily Reward",
    description: "Collect today's House Reward credit.",
    target: 1,
    reward: 80,
    gameType: "all"
  },
  {
    id: "complete_three_challenges",
    title: "Complete 3 Challenge Objectives",
    description: "Complete three active daily challenges in one day.",
    target: 3,
    reward: 210,
    gameType: "all"
  },
  {
    id: "play_roulette_spin",
    title: "Play 1 Roulette Spin",
    description: "Lock one roulette spin at a live wheel.",
    target: 1,
    reward: 100,
    gameType: "roulette"
  },
  {
    id: "play_craps_round",
    title: "Play 1 Craps Round",
    description: "Finish one live craps roll with action on the rail.",
    target: 1,
    reward: 105,
    gameType: "craps"
  }
];

function dayIndex(dayIso) {
  const date = new Date(`${dayIso}T00:00:00.000Z`);
  return Math.floor(date.getTime() / 86400000);
}

function getActiveChallengesForDay(dayIso, count = 6) {
  const pool = DAILY_CHALLENGE_POOL;

  if (pool.length <= count) {
    return pool.map((challenge) => ({ ...challenge }));
  }

  const start = ((dayIndex(dayIso) % pool.length) + pool.length) % pool.length;
  const selected = [];

  for (let index = 0; index < count; index += 1) {
    selected.push({
      ...pool[(start + index) % pool.length]
    });
  }

  return selected;
}

function challengeById(challengeId) {
  return DAILY_CHALLENGE_POOL.find((challenge) => challenge.id === challengeId) || null;
}

module.exports = {
  DAILY_CHALLENGE_POOL,
  challengeById,
  getActiveChallengesForDay
};
