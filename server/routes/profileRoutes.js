const express = require("express");
const repository = require("../database/repository");
const { getDb } = require("../database/db");
const progression = require("../utils/progression");
const { buildCasinoActivityFeed } = require("../utils/activityFeed");
const { DAILY_REWARD } = require("../utils/constants");
const { listUserHistory } = require("../utils/history");
const {
  decorateRoomsWithEventLabels,
  getActiveEvents,
  getFeaturedGame,
  pickFeaturedRoom
} = require("../utils/events");
const { getLeaderboardPreview, getUserLeaderboardHighlights } = require("../utils/leaderboards");
const { getLuckyWheelState } = require("../utils/luckyWheel");
const { requireAuth } = require("../utils/authMiddleware");
const { toIsoDate } = require("../utils/helpers");
const { AVATAR_PRESETS, resolveSelectedTitle } = require("../utils/playerFlair");
const { downloadAvatarFromUrl, removeStoredAvatar } = require("../utils/avatarDownloader");

const router = express.Router();

const GAME_LABELS = {
  blackjack: "Blackjack",
  roulette: "Roulette",
  baccarat: "Baccarat",
  craps: "Craps",
  plinko: "Plinko",
  slots: "Slots",
  "video-poker": "Video Poker",
  keno: "Keno",
  mines: "Mines",
  dice: "Dice"
};

const SOLO_GAME_ROUTES = {
  slots: "/slots.html",
  plinko: "/plinko.html",
  "video-poker": "/video-poker.html",
  keno: "/keno.html",
  mines: "/mines.html",
  dice: "/dice.html"
};

function gameLabel(gameType = "blackjack") {
  return GAME_LABELS[gameType] || "Table";
}

function formatCreditsValue(amount = 0) {
  return `${Number(amount || 0).toLocaleString()} cr`;
}

function gameHref(gameType = "blackjack") {
  if (SOLO_GAME_ROUTES[gameType]) {
    return SOLO_GAME_ROUTES[gameType];
  }

  return `/lobby.html?gameType=${encodeURIComponent(gameType)}`;
}

function buildRoomHref(room) {
  if (!room) {
    return "/lobby.html";
  }

  const directRoute = SOLO_GAME_ROUTES[room.gameType];

  if (directRoute) {
    return directRoute;
  }

  let pathname = "/blackjack.html";

  if (room.gameType === "roulette") {
    pathname = "/roulette.html";
  } else if (room.gameType === "baccarat") {
    pathname = "/baccarat.html";
  } else if (room.gameType === "craps") {
    pathname = "/craps.html";
  } else if (room.gameType === "plinko") {
    pathname = "/plinko.html";
  } else if (room.gameType === "slots") {
    pathname = "/slots.html";
  }

  const params = new URLSearchParams();

  if (room.id !== undefined && room.id !== null) {
    params.set("roomId", String(room.id));
  }

  if (room.isPrivate && room.code) {
    params.set("code", room.code);
  }

  const queryString = params.toString();
  return queryString ? `${pathname}?${queryString}` : pathname;
}

function deriveFavoriteGame(stats, progressRow) {
  if (progressRow?.favorite_game) {
    return progressRow.favorite_game;
  }

  const entries = Object.values(stats?.byGame || {});

  if (!entries.length) {
    return null;
  }

  entries.sort((left, right) => {
    if ((right.totalBets || 0) !== (left.totalBets || 0)) {
      return (right.totalBets || 0) - (left.totalBets || 0);
    }

    return (right.wins || 0) - (left.wins || 0);
  });

  return entries[0]?.gameType || null;
}

function pickRecentPlayableHistory(history = []) {
  return history.find((entry) => entry.gameType && entry.gameType !== "all") || null;
}

function resolveLastPlayedContext({ history = [], recentBets = [], roomsById = new Map(), featuredRoom = null, favoriteGame = null, featuredGame = "blackjack" }) {
  const recentHistory = pickRecentPlayableHistory(history);

  if (recentHistory) {
    const matchedRoom = recentHistory.roomId ? roomsById.get(recentHistory.roomId) : null;
    const gameType = recentHistory.gameType;

    if (matchedRoom) {
      return {
        gameType,
        roomId: matchedRoom.id,
        room: matchedRoom,
        title: matchedRoom.name,
        meta: `${gameLabel(gameType)} · ${matchedRoom.tierName || "Public room"}`,
        href: buildRoomHref(matchedRoom)
      };
    }

    return {
      gameType,
      roomId: recentHistory.roomId || null,
      room: null,
      title: gameLabel(gameType),
      meta: recentHistory.title || `${gameLabel(gameType)} recently played`,
      href: gameHref(gameType)
    };
  }

  const recentBet = recentBets.find((entry) => entry.gameType);

  if (recentBet) {
    return {
      gameType: recentBet.gameType,
      roomId: null,
      room: null,
      title: gameLabel(recentBet.gameType),
      meta: recentBet.roomName
        ? `${recentBet.roomName} · ${recentBet.outcome || "Settled"}`
        : `${gameLabel(recentBet.gameType)} recently played`,
      href: gameHref(recentBet.gameType)
    };
  }

  if (featuredRoom) {
    return {
      gameType: featuredRoom.gameType,
      roomId: featuredRoom.id,
      room: featuredRoom,
      title: featuredRoom.name,
      meta: `${gameLabel(featuredRoom.gameType)} · Featured room`,
      href: buildRoomHref(featuredRoom)
    };
  }

  const fallbackGame = favoriteGame || featuredGame || "blackjack";
  return {
    gameType: fallbackGame,
    roomId: null,
    room: null,
    title: gameLabel(fallbackGame),
    meta: `Jump back into ${gameLabel(fallbackGame)}`,
    href: gameHref(fallbackGame)
  };
}

function buildRecommendedRooms(rooms = [], { featuredRoom = null, favoriteGame = null, lastPlayedGame = null, featuredGame = "blackjack" } = {}) {
  return rooms
    .map((room) => {
      let score = 0;

      if (featuredRoom && room.id === featuredRoom.id) {
        score += 60;
      }

      if (room.gameType === lastPlayedGame) {
        score += 28;
      }

      if (room.gameType === favoriteGame) {
        score += 22;
      }

      if (room.gameType === featuredGame) {
        score += 16;
      }

      score += Math.min(room.seatedCount || 0, 6) * 4;
      score += Math.min(room.spectatorCount || 0, 6) * 2;

      if (room.presenceLabels?.includes("Hot Room")) {
        score += 10;
      }

      if (room.presenceLabels?.includes("Almost Full")) {
        score += 4;
      }

      if (!room.isPrivate) {
        score += 3;
      }

      return { room, score };
    })
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return (right.room.playerCount || 0) - (left.room.playerCount || 0);
    })
    .map((entry) => entry.room)
    .slice(0, 4);
}

function buildQuickActions({
  continueContext,
  favoriteGame,
  featuredRoom,
  dailyRewardAvailable,
  dailyRewardAmount,
  recentWin,
  roomTotals
}) {
  const actions = [];

  if (continueContext) {
    actions.push({
      id: "continue-last-game",
      kind: "continue",
      label: "Continue Last Game",
      headline: continueContext.title,
      meta: continueContext.meta,
      ctaLabel: "Continue",
      href: continueContext.href,
      gameType: continueContext.gameType,
      roomId: continueContext.roomId || null
    });
  }

  if (favoriteGame) {
    actions.push({
      id: "favorite-game",
      kind: "favorite",
      label: "Favorite Game",
      headline: gameLabel(favoriteGame),
      meta: SOLO_GAME_ROUTES[favoriteGame]
        ? "Solo room ready with instant entry"
        : "Open the live floor for your most-played game",
      ctaLabel: SOLO_GAME_ROUTES[favoriteGame] ? "Play Favorite" : "Open Lobby",
      href: gameHref(favoriteGame),
      gameType: favoriteGame,
      roomId: null
    });
  }

  if (featuredRoom) {
    actions.push({
      id: "quick-join-featured",
      kind: "featured",
      label: "Quick Join Featured Room",
      headline: featuredRoom.name,
      meta: `${featuredRoom.playerCount || 0} players · ${featuredRoom.tierName || "Public room"}`,
      ctaLabel: "Join Room",
      href: buildRoomHref(featuredRoom),
      gameType: featuredRoom.gameType,
      roomId: featuredRoom.id
    });
  }

  actions.push({
    id: "browse-public-rooms",
    kind: "browse",
    label: "Browse Public Rooms",
    headline: `${roomTotals?.total || 0} rooms live`,
    meta: "Scan the live floor and jump into any public table",
    ctaLabel: "Open Lobby",
    href: "/lobby.html"
  });

  if (dailyRewardAvailable) {
    actions.push({
      id: "daily-reward",
      kind: "reward",
      label: "Daily Reward Ready",
      headline: formatCreditsValue(dailyRewardAmount),
      meta: "Claim tonight's reward in House Rewards",
      ctaLabel: "Open Rewards",
      href: "/house-rewards.html"
    });
  }

  if (recentWin) {
    actions.push({
      id: "recent-big-win",
      kind: "win",
      label: "Recent Big Win",
      headline: `+${formatCreditsValue(recentWin.net)}`,
      meta: `${gameLabel(recentWin.gameType)} · ${recentWin.roomName || "Fresh result"}`,
      ctaLabel: "Run It Back",
      href: gameHref(recentWin.gameType),
      gameType: recentWin.gameType
    });
  }

  return actions.slice(0, 4);
}

async function getPlayerProgressSnapshot(userId) {
  const db = await getDb();
  return db.get(
    `
      SELECT
        favorite_game,
        biggest_single_win
      FROM user_progress
      WHERE user_id = ?
    `,
    userId
  );
}

router.get("/dashboard", requireAuth, async (req, res) => {
  const profile = await repository.getUserProfile(req.session.userId);
  const stats = await repository.getUserStats(req.session.userId);
  const rooms = await repository.listPublicRooms();
  const today = toIsoDate();
  const [activityFeed, leaderboardPreview, luckyWheelSummary, recentHistory, progressRow] = await Promise.all([
    buildCasinoActivityFeed(8),
    getLeaderboardPreview(req.session.userId),
    getLuckyWheelState(req.session.userId, today),
    listUserHistory(req.session.userId, 12),
    getPlayerProgressSnapshot(req.session.userId)
  ]);
  const events = getActiveEvents();
  const decoratedRooms = decorateRoomsWithEventLabels(rooms, events);
  const featuredGame = getFeaturedGame(events);
  const featuredRoom = pickFeaturedRoom(decoratedRooms, events);
  const roomsById = new Map(decoratedRooms.map((room) => [room.id, room]));
  const favoriteGame = deriveFavoriteGame(stats, progressRow);
  const continueContext = resolveLastPlayedContext({
    history: recentHistory,
    recentBets: stats.recentBets,
    roomsById,
    featuredRoom,
    favoriteGame,
    featuredGame
  });
  const lastPlayedGame = continueContext?.gameType || null;
  const recentWin = (stats.recentBets || [])
    .map((bet) => ({
      ...bet,
      net: (bet.payout || 0) - (bet.amount || 0)
    }))
    .find((bet) => bet.net > 0) || null;
  const recommendedRooms = buildRecommendedRooms(decoratedRooms, {
    featuredRoom,
    favoriteGame,
    lastPlayedGame,
    featuredGame
  });
  const heroRoom = recommendedRooms[0] || featuredRoom || null;
  const heroGame = heroRoom?.gameType || lastPlayedGame || favoriteGame || featuredGame || "blackjack";
  const heroPrimaryAction = heroRoom
    ? {
      label: heroRoom.isPrivate ? "Continue" : "Play Now",
      href: buildRoomHref(heroRoom),
      roomId: heroRoom.id,
      gameType: heroRoom.gameType
    }
    : {
      label: "Play Now",
      href: gameHref(heroGame),
      roomId: null,
      gameType: heroGame
    };
  const heroSecondaryAction = {
    label: heroRoom ? "Browse Tables" : "Open Lobby",
    href: heroRoom
      ? `/lobby.html?gameType=${encodeURIComponent(heroRoom.gameType)}`
      : "/lobby.html"
  };
  const quickActions = buildQuickActions({
    continueContext,
    favoriteGame,
    featuredRoom,
    dailyRewardAvailable: profile.lastDailyReward !== today,
    dailyRewardAmount: DAILY_REWARD,
    recentWin,
    roomTotals: rooms.reduce((accumulator, room) => {
      accumulator.total += 1;
      return accumulator;
    }, { total: 0 })
  });

  const roomTotals = rooms.reduce((accumulator, room) => {
    accumulator.total += 1;
    accumulator[room.gameType] = (accumulator[room.gameType] || 0) + 1;
    return accumulator;
  }, { total: 0, blackjack: 0, roulette: 0, craps: 0, baccarat: 0, plinko: 0, slots: 0 });

  res.json({
    user: profile,
    stats,
    roomTotals,
    publicRooms: decoratedRooms,
    featuredRooms: decoratedRooms.slice(0, 4),
    featuredGame,
    featuredRoom,
    recommendedRooms,
    events,
    activityFeed,
    luckyWheelSummary,
    leaderboardPreview,
    dailyRewardAvailable: profile.lastDailyReward !== today,
    dailyRewardAmount: DAILY_REWARD,
    playerSnapshot: {
      favoriteGame,
      lastPlayedGame,
      biggestSingleWin: progressRow?.biggest_single_win || 0,
      dailyRewardAvailable: profile.lastDailyReward !== today,
      dailyRewardAmount: DAILY_REWARD,
      currentBalance: profile.credits
    },
    lobbyHero: {
      headline: `${profile.username}, pick your next table`,
      subcopy: heroRoom
        ? `${heroRoom.name} is the clearest seat on the floor tonight. Jump straight in, or branch into ${gameLabel(lastPlayedGame || favoriteGame || featuredGame)} next.`
        : `The floor is ready. Jump into ${gameLabel(heroGame)} now or browse live public rooms across Nightfall.`,
      primaryAction: heroPrimaryAction,
      secondaryAction: heroSecondaryAction,
      featuredRoomId: heroRoom?.id || null
    },
    quickActions,
    continueContext
  });
});

router.get("/profile", requireAuth, async (req, res) => {
  const [payload, leaderboardHighlights, activityFeed] = await Promise.all([
    progression.buildProfileProgression(req.session.userId),
    getUserLeaderboardHighlights(req.session.userId),
    buildCasinoActivityFeed(6)
  ]);
  res.json({
    ...payload,
    leaderboardHighlights,
    casinoActivityFeed: activityFeed
  });
});

router.post("/profile/flair", requireAuth, async (req, res) => {
  const avatarKey = String(req.body.avatarKey || "").trim();
  const selectedTitleKey = String(req.body.selectedTitleKey || "").trim();
  const validAvatar = avatarKey
    ? AVATAR_PRESETS.find((avatar) => avatar.key === avatarKey)
    : null;

  const profilePayload = await progression.buildProfileProgression(req.session.userId);
  const availableTitles = profilePayload.availableTitles || [];
  const resolvedTitle = resolveSelectedTitle(selectedTitleKey, availableTitles);

  if (resolvedTitle.key !== selectedTitleKey) {
    return res.status(400).json({
      error: "That title is not unlocked yet."
    });
  }

  if (avatarKey && !validAvatar) {
    return res.status(400).json({
      error: "Pick one of the available preset avatars."
    });
  }

  if (avatarKey && profilePayload.socialProfile?.avatarMode === "custom" && profilePayload.socialProfile?.avatarUrl) {
    await removeStoredAvatar(profilePayload.socialProfile.avatarUrl);
  }

  await repository.updateUserSocialProfile(req.session.userId, {
    ...(avatarKey ? {
      avatarKey,
      avatarMode: "preset",
      avatarUploadPath: null,
      avatarUploadOriginalUrl: null
    } : {}),
    selectedTitleKey
  });

  const payload = await progression.buildProfileProgression(req.session.userId);

  return res.json({
    message: "Profile flair updated.",
    ...payload
  });
});

router.post("/profile/avatar-url", requireAuth, async (req, res) => {
  const avatarUrl = String(req.body.avatarUrl || "").trim();

  if (!avatarUrl) {
    return res.status(400).json({
      error: "Paste an image URL first."
    });
  }

  const currentPayload = await progression.buildProfileProgression(req.session.userId);

  let downloadedAvatar;

  try {
    downloadedAvatar = await downloadAvatarFromUrl(req.session.userId, avatarUrl);
  } catch (error) {
    return res.status(400).json({
      error: error.message || "The avatar image could not be downloaded."
    });
  }

  if (currentPayload.socialProfile?.avatarMode === "custom" && currentPayload.socialProfile?.avatarUrl) {
    await removeStoredAvatar(currentPayload.socialProfile.avatarUrl);
  }

  await repository.updateUserSocialProfile(req.session.userId, {
    avatarMode: downloadedAvatar.avatarMode,
    avatarUploadPath: downloadedAvatar.avatarUploadPath,
    avatarUploadOriginalUrl: downloadedAvatar.avatarUploadOriginalUrl
  });

  const payload = await progression.buildProfileProgression(req.session.userId);

  return res.json({
    message: "Custom avatar downloaded and applied.",
    ...payload
  });
});

router.post("/profile/presentation", requireAuth, async (req, res) => {
  const allowedThemes = new Set([
    "classic-nightfall",
    "vip-noir",
    "crimson-room",
    "blue-lounge",
    "emerald-salon"
  ]);
  const allowedIntensities = new Set(["subtle", "premium", "dramatic"]);
  const themeKey = String(req.body.themeKey || "").trim();
  const bigWinIntensity = String(req.body.bigWinIntensity || "").trim();
  const announcerEnabled = Boolean(req.body.announcerEnabled);
  const ambientEnabled = Boolean(req.body.ambientEnabled);

  if (!allowedThemes.has(themeKey)) {
    return res.status(400).json({
      error: "Choose one of the available Nightfall themes."
    });
  }

  if (!allowedIntensities.has(bigWinIntensity)) {
    return res.status(400).json({
      error: "Choose one of the available big-win presentation levels."
    });
  }

  await repository.updateUserSocialProfile(req.session.userId, {
    themeKey,
    announcerEnabled,
    ambientEnabled,
    bigWinIntensity
  });

  const payload = await progression.buildProfileProgression(req.session.userId);

  return res.json({
    message: "Presentation settings updated.",
    ...payload
  });
});

router.post("/profile/daily-reward", requireAuth, async (req, res) => {
  const result = await repository.claimDailyReward(req.session.userId);

  if (!result.claimed) {
    return res.status(400).json({
      error: result.reason
    });
  }

  return res.json({
    message: `You collected ${result.amount} fake credits.`,
    user: result.profile
  });
});

module.exports = router;
