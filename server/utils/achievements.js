const ACHIEVEMENT_DEFINITIONS = [
  { id: "first_login", category: "general", title: "First Login", description: "Enter Nightfall Casino for the first time.", reward: 80, gameType: "all" },
  { id: "first_win", category: "general", title: "First Win", description: "Record your first winning result.", reward: 125, gameType: "all" },
  { id: "first_reward_claimed", category: "general", title: "First Reward Claimed", description: "Claim your first House Reward.", reward: 100, gameType: "all" },
  { id: "first_public_room_joined", category: "general", title: "First Public Room Joined", description: "Join your first public room.", reward: 95, gameType: "all" },
  { id: "first_private_room_joined", category: "general", title: "First Private Room Joined", description: "Join a private room with a code.", reward: 110, gameType: "all" },
  { id: "three_day_streak", category: "general", title: "3-Day Streak", description: "Reach a 3-day login streak.", reward: 150, gameType: "all" },
  { id: "seven_day_streak", category: "general", title: "7-Day Streak", description: "Reach a 7-day login streak.", reward: 250, gameType: "all" },

  { id: "blackjack_first_hand", category: "blackjack", title: "First Blackjack Hand", description: "Play your first blackjack hand.", reward: 90, gameType: "blackjack" },
  { id: "blackjack_natural_21", category: "blackjack", title: "Natural 21", description: "Hit a natural blackjack.", reward: 180, gameType: "blackjack" },
  { id: "blackjack_regular", category: "blackjack", title: "Blackjack Regular", description: "Play 25 blackjack hands.", reward: 220, gameType: "blackjack" },

  { id: "roulette_first_spin", category: "roulette", title: "First Spin", description: "Play your first roulette spin.", reward: 90, gameType: "roulette" },
  { id: "roulette_lucky_number", category: "roulette", title: "Lucky Number", description: "Win a straight-up roulette number.", reward: 190, gameType: "roulette" },
  { id: "roulette_wheel_watcher", category: "roulette", title: "Wheel Watcher", description: "Play 25 roulette spins.", reward: 220, gameType: "roulette" },

  { id: "slots_first_spin", category: "slots", title: "First Spin", description: "Pull the slots once.", reward: 85, gameType: "slots" },
  { id: "slots_reel_runner", category: "slots", title: "Reel Runner", description: "Spin slots 25 times.", reward: 175, gameType: "slots" },
  { id: "slots_big_hit", category: "slots", title: "Big Hit", description: "Land a 500 fake-credit slots win.", reward: 220, gameType: "slots" },

  { id: "lucky_wheel_first_spin", category: "rewards", title: "Lucky Wheel First Spin", description: "Use the Lucky Wheel once.", reward: 100, gameType: "all" },
  { id: "video_poker_first_hand", category: "video-poker", title: "First Video Poker Hand", description: "Play your first Video Poker hand.", reward: 95, gameType: "video-poker" },
  { id: "video_poker_royal_flush", category: "video-poker", title: "Royal Velvet", description: "Land a royal flush in Video Poker.", reward: 400, gameType: "video-poker" },
  { id: "video_poker_regular", category: "video-poker", title: "Draw Room Regular", description: "Play 20 Video Poker hands.", reward: 210, gameType: "video-poker" },

  { id: "craps_first_roll", category: "craps", title: "First Roll", description: "Finish your first craps round.", reward: 90, gameType: "craps" },
  { id: "craps_point_hunter", category: "craps", title: "Point Hunter", description: "Hit the point in craps.", reward: 180, gameType: "craps" },
  { id: "craps_dice_learner", category: "craps", title: "Dice Learner", description: "Play 12 craps rounds.", reward: 200, gameType: "craps" },

  { id: "plinko_first_drop", category: "plinko", title: "First Drop", description: "Drop your first Plinko ball.", reward: 85, gameType: "plinko" },
  { id: "plinko_high_risk_taker", category: "plinko", title: "High Risk Taker", description: "Make 5 high-risk Plinko drops.", reward: 170, gameType: "plinko" },
  { id: "plinko_multiplier_hunter", category: "plinko", title: "Multiplier Hunter", description: "Hit an 8x or higher Plinko multiplier.", reward: 210, gameType: "plinko" },

  { id: "keno_first_draw", category: "keno", title: "First Keno Draw", description: "Run your first Keno draw.", reward: 90, gameType: "keno" },
  { id: "keno_hot_numbers", category: "keno", title: "Hot Numbers", description: "Match 6 or more numbers in Keno.", reward: 230, gameType: "keno" },

  { id: "baccarat_first_bet", category: "baccarat", title: "First Baccarat Bet", description: "Place your first Baccarat bet.", reward: 95, gameType: "baccarat" },
  { id: "baccarat_bankers_friend", category: "baccarat", title: "Banker's Friend", description: "Win 5 Banker bets in Baccarat.", reward: 190, gameType: "baccarat" },
  { id: "baccarat_players_choice", category: "baccarat", title: "Player's Choice", description: "Win 5 Player bets in Baccarat.", reward: 190, gameType: "baccarat" },
  { id: "baccarat_tie_chaser", category: "baccarat", title: "Tie Chaser", description: "Land a winning Tie bet in Baccarat.", reward: 230, gameType: "baccarat" },
  { id: "baccarat_salon_visitor", category: "baccarat", title: "Salon Visitor", description: "Join 3 Baccarat rooms.", reward: 170, gameType: "baccarat" },

  { id: "first_spectator", category: "social", title: "First Spectator", description: "Watch your first live table without taking a seat.", reward: 90, gameType: "all" },
  { id: "first_quick_chat", category: "social", title: "First Quick Chat", description: "Send your first quick chat at a live table.", reward: 80, gameType: "all" },
  { id: "first_public_table_presence", category: "social", title: "First Public Table Presence", description: "Join your first public live table.", reward: 95, gameType: "all" },
  { id: "watch_three_live_tables", category: "social", title: "Watch 3 Live Tables", description: "Watch three live tables across the floor.", reward: 130, gameType: "all" },
  { id: "table_regular", category: "social", title: "Table Regular", description: "Build up ten public table appearances.", reward: 170, gameType: "all" },
  { id: "messages_sent_ten", category: "social", title: "10 Messages Sent", description: "Send ten quick chats at live tables.", reward: 140, gameType: "all" },

  { id: "high_stakes_first_room", category: "high-stakes", title: "First High Roller Room", description: "Join one High Roller or above room.", reward: 210, gameType: "all" },
  { id: "vip_blackroom_visitor", category: "high-stakes", title: "VIP Blackroom Visitor", description: "Join one VIP Blackroom table.", reward: 260, gameType: "all" },
  { id: "million_room_entry", category: "high-stakes", title: "Million Room Entry", description: "Join one Million Room table.", reward: 320, gameType: "all" }
];

function achievementById(achievementId) {
  return ACHIEVEMENT_DEFINITIONS.find((achievement) => achievement.id === achievementId) || null;
}

module.exports = {
  ACHIEVEMENT_DEFINITIONS,
  achievementById
};
