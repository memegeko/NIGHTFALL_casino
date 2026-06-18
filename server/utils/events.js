const { toIsoDate } = require("./helpers");

const EVENT_ROTATION = [
  {
    id: "high-roller-night",
    title: "High Roller Night",
    subtitle: "The upper floor is drawing attention.",
    description: "High-tier fake-credit tables are featured across the floor tonight.",
    badge: "High Stakes Active",
    featuredGame: "blackjack"
  },
  {
    id: "double-reward-day",
    title: "Double Reward Day",
    subtitle: "House Rewards are in the spotlight.",
    description: "Daily reward claims and challenge runs are highlighted on the main floor.",
    badge: "Reward Focus",
    featuredGame: "slots"
  },
  {
    id: "plinko-rush",
    title: "Plinko Rush",
    subtitle: "The peg board is drawing a crowd.",
    description: "Plinko runs are featured today with brighter placement in the lounge.",
    badge: "Featured Side Game",
    featuredGame: "plinko"
  },
  {
    id: "baccarat-spotlight",
    title: "Baccarat Spotlight",
    subtitle: "The velvet salon takes the lead.",
    description: "Player, Banker, and Tie tables are receiving premium placement tonight.",
    badge: "Salon Spotlight",
    featuredGame: "baccarat"
  },
  {
    id: "vip-tables-open",
    title: "VIP Tables Open",
    subtitle: "The Blackroom is active under the low lights.",
    description: "VIP and Million Room tables are being surfaced more prominently on the floor.",
    badge: "VIP Tables",
    featuredGame: "roulette"
  },
  {
    id: "lucky-wheel-live",
    title: "Lucky Wheel Live",
    subtitle: "The wheel is carrying the room energy.",
    description: "Roulette rooms are featured while the floor follows the current wheel action.",
    badge: "Wheel Live",
    featuredGame: "roulette"
  },
  {
    id: "classic-draw-lounge",
    title: "Classic Draw Lounge",
    subtitle: "The machine floor is favoring sharp card play.",
    description: "Video Poker is featured with classic-card energy and a stronger spotlight on solo draw sessions.",
    badge: "Classic Cards",
    featuredGame: "video-poker"
  },
  {
    id: "keno-spotlight",
    title: "Keno Spotlight",
    subtitle: "The numbered board is pulling the room together.",
    description: "Keno is featured today with cleaner floor placement and a stronger focus on number-board action.",
    badge: "Numbers in Motion",
    featuredGame: "keno"
  }
];

function dayIndex(dayIso = toIsoDate()) {
  const date = new Date(`${dayIso}T00:00:00.000Z`);
  return Math.floor(date.getTime() / 86400000);
}

function getActiveEvents(dayIso = toIsoDate()) {
  const primaryIndex = dayIndex(dayIso) % EVENT_ROTATION.length;
  const secondaryIndex = (primaryIndex + 2) % EVENT_ROTATION.length;

  return [
    {
      ...EVENT_ROTATION[primaryIndex],
      level: "primary",
      day: dayIso
    },
    {
      ...EVENT_ROTATION[secondaryIndex],
      level: "secondary",
      day: dayIso
    }
  ];
}

function getFeaturedGame(events = getActiveEvents()) {
  return events[0]?.featuredGame || "blackjack";
}

function pickFeaturedRoom(rooms = [], events = getActiveEvents()) {
  const featuredGame = getFeaturedGame(events);
  const primary = rooms
    .filter((room) => room.gameType === featuredGame)
    .sort((left, right) => {
      const rightPresence = (right.seatedCount || 0) + (right.spectatorCount || 0);
      const leftPresence = (left.seatedCount || 0) + (left.spectatorCount || 0);

      if (rightPresence !== leftPresence) {
        return rightPresence - leftPresence;
      }

      return (right.maxBet || 0) - (left.maxBet || 0);
    })[0];

  if (primary) {
    return primary;
  }

  return rooms
    .slice()
    .sort((left, right) => {
      const rightPresence = (right.seatedCount || 0) + (right.spectatorCount || 0);
      const leftPresence = (left.seatedCount || 0) + (left.spectatorCount || 0);
      return rightPresence - leftPresence;
    })[0] || null;
}

function decorateRoomsWithEventLabels(rooms = [], events = getActiveEvents()) {
  const featuredGame = getFeaturedGame(events);

  return rooms.map((room) => {
    const labels = new Set(room.presenceLabels || []);

    if (room.gameType === featuredGame) {
      labels.add("Featured");
    }

    if (["high-roller", "elite-tables", "vip-blackroom", "million-room"].includes(room.tierId)) {
      labels.add("Curated");
    }

    return {
      ...room,
      presenceLabels: Array.from(labels).slice(0, 3)
    };
  });
}

module.exports = {
  decorateRoomsWithEventLabels,
  getActiveEvents,
  getFeaturedGame,
  pickFeaturedRoom
};
