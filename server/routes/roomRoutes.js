const express = require("express");
const repository = require("../database/repository");
const progression = require("../utils/progression");
const { buildCasinoActivityFeed } = require("../utils/activityFeed");
const { addGlobalActivity } = require("../utils/history");
const gameState = require("../sockets/gameState");
const {
  AUTO_MATCH_BANKROLL_MULTIPLIER,
  DEFAULT_STAKE_TIER_ID,
  MULTIPLAYER_GAME_TYPES,
  PUBLIC_ROOMS,
  SOLO_GAME_TYPES,
  getStakeTier,
  listEligibleStakeTiers,
  listStakeTiers
} = require("../utils/constants");
const {
  decorateRoomsWithEventLabels,
  getActiveEvents,
  pickFeaturedRoom
} = require("../utils/events");
const { requireAuth } = require("../utils/authMiddleware");
const { createDefaultRoomState, generateRoomCode, roomLabel } = require("../utils/helpers");
const {
  sanitizeRoomCode,
  sanitizeTableName,
  validateGameType,
  validateRoomCode,
  validateStakeTierId
} = require("../utils/validation");

const router = express.Router();
const directSoloRouteMap = {
  plinko: "/plinko.html",
  slots: "/slots.html",
  "video-poker": "/video-poker.html",
  keno: "/keno.html",
  mines: "/mines.html",
  dice: "/dice.html",
  crash: "/crash.html",
  chicken: "/chicken.html"
};

function roomStatusForGame(gameType) {
  return gameType === "roulette" || gameType === "baccarat" ? "betting" : "waiting";
}

async function lobbyPayload(rooms) {
  const events = getActiveEvents();
  const decoratedRooms = decorateRoomsWithEventLabels(rooms, events);

  return {
    rooms: decoratedRooms,
    stakeTiers: listStakeTiers(),
    events,
    featuredRoom: pickFeaturedRoom(decoratedRooms, events),
    activityFeed: await buildCasinoActivityFeed(8),
    matchmakingRule: {
      multiplier: AUTO_MATCH_BANKROLL_MULTIPLIER,
      summary: `Play Now selects the highest room tier where you hold at least ${AUTO_MATCH_BANKROLL_MULTIPLIER}x the tier minimum bet, then falls back lower if needed.`
    }
  };
}

async function createUniqueRoomCode() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateRoomCode();
    const existing = await repository.getRoomByCode(code);

    if (!existing) {
      return code;
    }
  }

  throw new Error("Could not generate a unique room code.");
}

async function createConfiguredRoom({
  name,
  gameType,
  stakeTierId = DEFAULT_STAKE_TIER_ID,
  isPrivate,
  ownerUserId = null,
  code = null
}) {
  const room = await repository.createRoom({
    code,
    name,
    gameType,
    stakeTierId,
    isPrivate,
    ownerUserId
  });

  const roomState = createDefaultRoomState(gameType);
  await repository.saveRoomState(room.id, roomState, roomStatusForGame(gameType));
  return room;
}

async function createPublicRoom(gameType, stakeTierId) {
  const existingRooms = await repository.listPublicRooms(gameType, stakeTierId);
  const reservedNames = PUBLIC_ROOMS
    .filter((roomTemplate) => roomTemplate.gameType === gameType && roomTemplate.tierId === stakeTierId)
    .map((roomTemplate) => roomTemplate.name);
  const tier = getStakeTier(stakeTierId);
  const usedNames = new Set(existingRooms.map((room) => room.name));
  const fallbackName = reservedNames.find((roomName) => !usedNames.has(roomName))
    || `${tier.name} ${roomLabel(gameType)} Floor ${existingRooms.length + 1}`;

  const room = await createConfiguredRoom({
    name: fallbackName,
    gameType,
    stakeTierId,
    isPrivate: false
  });

  await repository.logActivity(
    room.id,
    "system",
    `${room.name} is open at ${room.tierName}. Fake credits only. No real gambling.`
  );

  await addGlobalActivity({
    roomId: room.id,
    gameType,
    activityType: "room_open",
    title: `${room.name} opened`,
    description: `${room.tierName} ${roomLabel(gameType)} room is now active on the Nightfall floor.`,
    meta: {
      roomName: room.name,
      tierName: room.tierName,
      fakeCreditsOnly: true
    }
  });

  return room;
}

function pickPublicRoom(rooms) {
  return rooms
    .filter((room) => room.playerCount < room.maxSeats)
    .sort((left, right) => {
      if (right.playerCount !== left.playerCount) {
        return right.playerCount - left.playerCount;
      }

      return left.createdAt.localeCompare(right.createdAt);
    })[0] || null;
}

async function findOrCreateMatchedRoom(gameType, balance) {
  const eligibleTiers = listEligibleStakeTiers(balance);

  for (const tier of eligibleTiers) {
    const rooms = await repository.listPublicRooms(gameType, tier.id);
    const openRoom = pickPublicRoom(rooms);

    if (openRoom) {
      return {
        room: openRoom,
        matchedTier: tier,
        created: false
      };
    }

    const createdRoom = await createPublicRoom(gameType, tier.id);
    return {
      room: createdRoom,
      matchedTier: tier,
      created: true
    };
  }

  const fallbackTier = getStakeTier(DEFAULT_STAKE_TIER_ID);
  const fallbackRooms = await repository.listPublicRooms(gameType, fallbackTier.id);
  const fallbackRoom = pickPublicRoom(fallbackRooms) || await createPublicRoom(gameType, fallbackTier.id);

  return {
    room: fallbackRoom,
    matchedTier: fallbackTier,
    created: !pickPublicRoom(fallbackRooms)
  };
}

router.get("/public", requireAuth, async (req, res) => {
  const gameType = req.query.gameType;
  const stakeTierId = req.query.stakeTierId || null;

  if (gameType && !validateGameType(gameType)) {
    return res.status(400).json({
      error: "Unknown game type."
    });
  }

  if (stakeTierId && !validateStakeTierId(stakeTierId)) {
    return res.status(400).json({
      error: "Unknown stake tier."
    });
  }

  const rooms = await repository.listPublicRooms(gameType || null, stakeTierId);
  return res.json(await lobbyPayload(rooms));
});

router.post("/play-now", requireAuth, async (req, res) => {
  try {
    const gameType = req.body.gameType;

    if (SOLO_GAME_TYPES.includes(gameType)) {
      return res.json({
        redirectUrl: directSoloRouteMap[gameType] || "/slots.html",
        mode: "solo"
      });
    }

    if (!validateGameType(gameType) || !MULTIPLAYER_GAME_TYPES.includes(gameType)) {
      return res.status(400).json({
        error: "Pick a valid game before using Play Now."
      });
    }

    const profile = await repository.getUserProfile(req.session.userId);
    const matched = await findOrCreateMatchedRoom(gameType, profile.credits);
    const existingMembership = await repository.getRoomMembership(matched.room.id, req.session.userId);
    await repository.upsertRoomPlayer(matched.room.id, req.session.userId);
    if (!existingMembership) {
      await progression.recordRoomJoin(req.session.userId, matched.room);
    }
    await repository.logActivity(
      matched.room.id,
      "presence",
      `${req.session.username} entered through quick play at ${matched.room.tierName}.`
    );

    return res.json({
      room: await repository.getRoomById(matched.room.id),
      matchmaking: {
        balance: profile.credits,
        tierId: matched.matchedTier.id,
        tierName: matched.matchedTier.name,
        createdRoom: matched.created,
        rule: `highest tier with at least ${AUTO_MATCH_BANKROLL_MULTIPLIER}x the minimum bet, then fall back lower`
      }
    });
  } catch (error) {
    return res.status(500).json({
      error: "Quick play could not find a table."
    });
  }
});

router.post("/private", requireAuth, async (req, res) => {
  try {
    const gameType = req.body.gameType;
    const stakeTierId = String(req.body.stakeTierId || DEFAULT_STAKE_TIER_ID);
    const sanitizedName = sanitizeTableName(req.body.name);

    if (!validateGameType(gameType) || !MULTIPLAYER_GAME_TYPES.includes(gameType)) {
      return res.status(400).json({
        error: "Pick a valid multiplayer game to create a private room."
      });
    }

    if (!validateStakeTierId(stakeTierId)) {
      return res.status(400).json({
        error: "Pick a valid stake tier for the private table."
      });
    }

    const code = await createUniqueRoomCode();
    const tier = getStakeTier(stakeTierId);
    const name = sanitizedName || `${req.session.username}'s ${tier.name} ${roomLabel(gameType)} Table`;
    const room = await createConfiguredRoom({
      code,
      name,
      gameType,
      stakeTierId,
      isPrivate: true,
      ownerUserId: req.session.userId
    });
    const existingMembership = await repository.getRoomMembership(room.id, req.session.userId);
    await repository.upsertRoomPlayer(room.id, req.session.userId);
    if (!existingMembership) {
      await progression.recordRoomJoin(req.session.userId, room);
    }
    await repository.logActivity(
      room.id,
      "system",
      `${req.session.username} opened a private ${room.tierName} ${roomLabel(gameType).toLowerCase()} room. Fake credits only.`
    );

    return res.status(201).json({
      room: {
        ...room,
        code
      }
    });
  } catch (error) {
    return res.status(500).json({
      error: "Could not create the private table."
    });
  }
});

router.post("/join-private", requireAuth, async (req, res) => {
  const code = sanitizeRoomCode(req.body.code);

  if (!validateRoomCode(code)) {
    return res.status(400).json({
      error: "Room codes use 6 letters or numbers."
    });
  }

  const room = await repository.getRoomByCode(code);

  if (!room || !room.isPrivate) {
    return res.status(404).json({
      error: "Private room not found."
    });
  }

  const existingMembership = await repository.getRoomMembership(room.id, req.session.userId);
  await repository.upsertRoomPlayer(room.id, req.session.userId);
  if (!existingMembership) {
    await progression.recordRoomJoin(req.session.userId, room);
  }
  await repository.logActivity(
    room.id,
    "presence",
    `${req.session.username} joined with a private room code into ${room.tierName}.`
  );

  return res.json({
    room
  });
});

router.get("/:roomId", requireAuth, async (req, res) => {
  const roomId = Number.parseInt(req.params.roomId, 10);

  if (!Number.isInteger(roomId)) {
    return res.status(400).json({
      error: "Invalid room id."
    });
  }

  const details = await repository.getRoomDetails(roomId);

  if (!details) {
    return res.status(404).json({
      error: "Room not found."
    });
  }

  if (details.room.isPrivate) {
    const roomCode = sanitizeRoomCode(req.query.code || "");
    const membership = await repository.getRoomMembership(roomId, req.session.userId);

    if (!membership && roomCode !== details.room.code) {
      return res.status(403).json({
        error: "That private room needs a valid invite code."
      });
    }
  }

  return res.json({
    ...details,
    room: {
      ...details.room,
      currentState: gameState.toClientState(
        details.room,
        gameState.loadRoomState(details.room)
      )
    }
  });
});

module.exports = router;
