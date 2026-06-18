const repository = require("../database/repository");
const { listGlobalActivity } = require("./history");
const { getActiveEvents, getFeaturedGame } = require("./events");
const { toIsoDate } = require("./helpers");

function systemFallbackItems(events, rooms) {
  const featuredGame = getFeaturedGame(events);
  const hotRooms = rooms
    .filter((room) => (room.playerCount || 0) >= 3 || (room.spectatorCount || 0) >= 2)
    .slice(0, 2);

  const items = [
    {
      id: "system-events",
      activityType: "system",
      gameType: featuredGame,
      title: events[0]?.title || "Nightfall Spotlight",
      description: events[0]?.description || "The casino floor is rotating a featured event.",
      createdAt: `${toIsoDate()}T00:00:00.000Z`,
      user: null,
      amount: 0,
      meta: {
        fakeCreditsOnly: true
      }
    }
  ];

  hotRooms.forEach((room, index) => {
    items.push({
      id: `room-${room.id}-${index}`,
      activityType: "presence",
      gameType: room.gameType,
      title: `${room.name} is active`,
      description: `${room.seatedCount || 0} seated and ${room.spectatorCount || 0} watching at ${room.tierName}.`,
      createdAt: room.createdAt,
      user: null,
      amount: 0,
      meta: {
        roomId: room.id
      }
    });
  });

  return items;
}

async function buildCasinoActivityFeed(limit = 12) {
  const [activity, rooms] = await Promise.all([
    listGlobalActivity(limit),
    repository.listPublicRooms()
  ]);
  const events = getActiveEvents();

  if (activity.length >= Math.min(limit, 6)) {
    return activity;
  }

  const fallback = systemFallbackItems(events, rooms);
  return [...activity, ...fallback].slice(0, limit);
}

module.exports = {
  buildCasinoActivityFeed
};
