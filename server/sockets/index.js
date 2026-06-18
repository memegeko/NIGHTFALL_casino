const repository = require("../database/repository");
const { loadConfig } = require("../config");
const gameState = require("./gameState");
const { validateQuickChat } = require("../utils/quickChat");
const {
  registerSocket,
  unregisterSocket
} = require("./socketRegistry");
const {
  normalizeBaccaratZoneKey,
  normalizeCrapsZoneKey,
  normalizeRouletteZoneKey,
  parseBetAmount,
  sanitizeChatMessage,
  validateBetAmount,
  validateRoomCode,
  validateSeatIndex
} = require("../utils/validation");

const config = loadConfig();
const dealerTimers = new Map();
const baccaratTimers = new Map();
const rouletteTimers = new Map();
const crapsTimers = new Map();

function roomChannel(roomId) {
  return `room:${roomId}`;
}

function isPlayerSessionExpired(sessionData) {
  if (!sessionData?.userId) {
    return false;
  }

  const lastActivityAt = Number(sessionData.lastActivityAt);

  if (!Number.isInteger(lastActivityAt) || lastActivityAt <= 0) {
    return true;
  }

  return Date.now() - lastActivityAt >= config.sessionInactivityTtlMs;
}

async function emitLobby(io) {
  const rooms = await repository.listPublicRooms();
  io.to("lobby").emit("lobby:update", { rooms });
}

async function emitRoomSnapshot(io, roomId) {
  const details = await repository.getRoomDetails(roomId);

  if (!details) {
    return;
  }

  const roomState = gameState.loadRoomState(details.room);
  io.to(roomChannel(roomId)).emit("room:snapshot", {
    room: details.room,
    players: details.players,
    spectators: details.spectators,
    activity: details.activities,
    spectatorCount: details.spectatorCount,
    gameState: gameState.toClientState(details.room, roomState)
  });

  await emitLobby(io);
}

function clearBlackjackDealerTimer(roomId) {
  const timer = dealerTimers.get(roomId);

  if (timer) {
    clearTimeout(timer);
    dealerTimers.delete(roomId);
  }
}

function clearBaccaratTimer(roomId) {
  const timer = baccaratTimers.get(roomId);

  if (timer) {
    clearTimeout(timer);
    baccaratTimers.delete(roomId);
  }
}

function scheduleBlackjackDealerResolution(io, roomId) {
  clearBlackjackDealerTimer(roomId);

  const timer = setTimeout(async () => {
    try {
      const room = await repository.getRoomById(roomId);

      if (!room || room.gameType !== "blackjack") {
        return;
      }

      const state = gameState.loadRoomState(room);

      if (state.phase !== "dealerTurn") {
        return;
      }

      const result = await gameState.finishBlackjackDealerTurn(room);
      await repository.logActivity(room.id, "round", result.message);
      await emitRoomSnapshot(io, room.id);
    } finally {
      dealerTimers.delete(roomId);
    }
  }, 1400);

  dealerTimers.set(roomId, timer);
}

function scheduleCrapsRollResolution(io, roomId) {
  clearCrapsTimer(roomId);

  const timer = setTimeout(async () => {
    try {
      const room = await repository.getRoomById(roomId);

      if (!room || room.gameType !== "craps") {
        return;
      }

      const state = gameState.loadRoomState(room);

      if (!state.isRolling) {
        return;
      }

      const result = await gameState.finishCrapsRoll(room);
      await repository.logActivity(room.id, "round", result.message);

      for (const entry of result.resultSummary || []) {
        if (entry.net > 0) {
          await repository.logActivity(
            room.id,
            "win",
            `${entry.username} won ${entry.payout} fake credits on craps.`
          );
        } else if (entry.outcome === "lose") {
          await repository.logActivity(
            room.id,
            "bet",
            `${entry.username} dropped ${entry.totalBet} fake credits on the roll.`
          );
        }
      }

      await emitRoomSnapshot(io, room.id);
    } finally {
      crapsTimers.delete(roomId);
    }
  }, 1850);

  crapsTimers.set(roomId, timer);
}

async function scheduleBaccaratPhase(io, roomId) {
  clearBaccaratTimer(roomId);

  const room = await repository.getRoomById(roomId);

  if (!room || room.gameType !== "baccarat") {
    return;
  }

  const state = gameState.loadRoomState(room);
  let delay = 120;

  if (Number.isFinite(state.phaseEndsAt)) {
    delay = Math.max(120, state.phaseEndsAt - Date.now());
  }

  const timer = setTimeout(async () => {
    try {
      await advanceBaccaratPhase(io, roomId);
    } catch (_error) {
      baccaratTimers.delete(roomId);
    }
  }, delay);

  baccaratTimers.set(roomId, timer);
}

async function ensureBaccaratCycle(io, roomId) {
  const room = await repository.getRoomById(roomId);

  if (!room || room.gameType !== "baccarat") {
    return;
  }

  const state = gameState.loadRoomState(room);
  const knownPhases = new Set(["betting", "locked", "dealing", "result", "reset"]);

  if (!knownPhases.has(state.phase) || !Number.isFinite(state.phaseEndsAt)) {
    const opened = await gameState.openBaccaratBetting(room);
    await repository.logActivity(room.id, "round", opened.message);
  }

  await scheduleBaccaratPhase(io, roomId);
}

async function advanceBaccaratPhase(io, roomId) {
  clearBaccaratTimer(roomId);

  const room = await repository.getRoomById(roomId);

  if (!room || room.gameType !== "baccarat") {
    return;
  }

  const state = gameState.loadRoomState(room);

  if (state.phase === "betting") {
    const locked = await gameState.lockBaccaratBets(room);
    await repository.logActivity(room.id, "round", locked.message);
  } else if (state.phase === "locked") {
    const dealing = await gameState.startBaccaratDeal(room);
    await repository.logActivity(room.id, "round", dealing.message);
    io.to(roomChannel(room.id)).emit("baccarat:deal-started");
  } else if (state.phase === "dealing") {
    const settled = await gameState.finishBaccaratRound(room);
    await repository.logActivity(room.id, "round", settled.message);

    for (const entry of settled.resultSummary || []) {
      if (entry.net > 0) {
        await repository.logActivity(
          room.id,
          "win",
          `${entry.username} collected ${entry.payout} fake credits on ${entry.winningZones.join(", ")} in Baccarat.`
        );
      } else if (entry.outcome === "lose") {
        await repository.logActivity(
          room.id,
          "bet",
          `${entry.username} missed on ${entry.losingZones.join(", ")} and dropped ${entry.totalBet} fake credits in Baccarat.`
        );
      }
    }
  } else if (state.phase === "result") {
    await gameState.resetBaccaratRound(room);
  } else {
    const opened = await gameState.openBaccaratBetting(room);
    await repository.logActivity(room.id, "round", opened.message);
  }

  await emitRoomSnapshot(io, roomId);
  await scheduleBaccaratPhase(io, roomId);
}

function clearRouletteTimer(roomId) {
  const timer = rouletteTimers.get(roomId);

  if (timer) {
    clearTimeout(timer);
    rouletteTimers.delete(roomId);
  }
}

function clearCrapsTimer(roomId) {
  const timer = crapsTimers.get(roomId);

  if (timer) {
    clearTimeout(timer);
    crapsTimers.delete(roomId);
  }
}

function roomAllowsChipValue(room, amount) {
  return Array.isArray(room?.chipValues) && room.chipValues.includes(amount);
}

async function scheduleRoulettePhase(io, roomId) {
  clearRouletteTimer(roomId);

  const room = await repository.getRoomById(roomId);

  if (!room || room.gameType !== "roulette") {
    return;
  }

  const state = gameState.loadRoomState(room);
  let delay = 120;

  if (Number.isFinite(state.phaseEndsAt)) {
    delay = Math.max(120, state.phaseEndsAt - Date.now());
  }

  const timer = setTimeout(async () => {
    try {
      await advanceRoulettePhase(io, roomId);
    } catch (error) {
      rouletteTimers.delete(roomId);
    }
  }, delay);

  rouletteTimers.set(roomId, timer);
}

async function ensureRouletteCycle(io, roomId) {
  const room = await repository.getRoomById(roomId);

  if (!room || room.gameType !== "roulette") {
    return;
  }

  const state = gameState.loadRoomState(room);
  const knownPhases = new Set(["openBetting", "locked", "spinning", "result", "reset"]);

  if (!knownPhases.has(state.phase) || !Number.isFinite(state.phaseEndsAt)) {
    const opened = await gameState.openRouletteBetting(room);
    await repository.logActivity(room.id, "round", opened.message);
  }

  await scheduleRoulettePhase(io, roomId);
}

async function advanceRoulettePhase(io, roomId) {
  clearRouletteTimer(roomId);

  const room = await repository.getRoomById(roomId);

  if (!room || room.gameType !== "roulette") {
    return;
  }

  const state = gameState.loadRoomState(room);

  if (state.phase === "openBetting") {
    const locked = await gameState.lockRouletteBets(room);
    await repository.logActivity(room.id, "round", locked.message);

    for (const message of locked.messages || []) {
      await repository.logActivity(room.id, "system", message);
    }
  } else if (state.phase === "locked") {
    const spin = await gameState.startRouletteSpin(room);
    await repository.logActivity(room.id, "round", spin.message);
    io.to(roomChannel(room.id)).emit("roulette:spin-started");
  } else if (state.phase === "spinning") {
    const settled = await gameState.finishRouletteSpin(room);
    await repository.logActivity(room.id, "round", settled.message);

    for (const entry of settled.resultSummary || []) {
      if (entry.payout > entry.totalBet) {
        await repository.logActivity(
          room.id,
          "win",
          `${entry.username} won ${entry.payout} fake credits on roulette.`
        );
      }
    }
  } else if (state.phase === "result") {
    await gameState.resetRouletteRound(room);
  } else {
    const opened = await gameState.openRouletteBetting(room);
    await repository.logActivity(room.id, "round", opened.message);
  }

  await emitRoomSnapshot(io, roomId);
  await scheduleRoulettePhase(io, roomId);
}

async function leaveCurrentRoom(io, socket, exitMessage = "left the table.") {
  if (socket.data.leavePromise) {
    return socket.data.leavePromise;
  }

  socket.data.leavePromise = (async () => {
    const roomId = socket.data.roomId;

    if (!roomId) {
      return;
    }

    const room = await repository.getRoomById(roomId);

    if (!room) {
      socket.data.roomId = null;
      return;
    }

    const userId = socket.request.session?.userId;
    const username = socket.request.session?.username || "A player";

    if (!userId) {
      socket.data.roomId = null;
      return;
    }

    const messages = await gameState.handlePlayerDeparture(room, userId);

    await repository.removeRoomPlayer(room.id, userId);
    await repository.logActivity(room.id, "presence", `${username} ${exitMessage}`);

    for (const message of messages) {
      await repository.logActivity(room.id, "system", message);
    }

    socket.leave(roomChannel(room.id));
    socket.data.roomId = null;

    let canDeleteEmptyPrivateRooms = true;

    if (room.isPrivate && (room.gameType === "roulette" || room.gameType === "craps" || room.gameType === "baccarat")) {
      const updatedRoom = await repository.getRoomById(room.id);

      if (updatedRoom) {
        const updatedState = gameState.loadRoomState(updatedRoom);
        if (room.gameType === "roulette") {
          canDeleteEmptyPrivateRooms = updatedState.phase === "openBetting" &&
            !(updatedState.placements || []).some((placement) => placement.locked);
        } else if (room.gameType === "baccarat") {
          canDeleteEmptyPrivateRooms = updatedState.phase === "betting" &&
            !(updatedState.pendingBets || []).length &&
            !(updatedState.confirmedBets || []).length;
        } else {
          canDeleteEmptyPrivateRooms = !updatedState.isRolling &&
            !(updatedState.activeBets || []).length &&
            !(updatedState.pendingPlacements || []).length;
        }
      }
    }

    if (canDeleteEmptyPrivateRooms) {
      await repository.deleteEmptyPrivateRooms();
    }

    await emitRoomSnapshot(io, room.id);
  })();

  try {
    await socket.data.leavePromise;
  } finally {
    socket.data.leavePromise = null;
  }
}

function configureSockets(io, sessionMiddleware) {
  io.use((socket, next) => {
    sessionMiddleware(socket.request, {}, next);
  });

  io.use((socket, next) => {
    if (!socket.request.session?.userId) {
      return next(new Error("Unauthorized"));
    }

    if (isPlayerSessionExpired(socket.request.session)) {
      return next(new Error("Session expired."));
    }

    socket.request.session.lastActivityAt = Date.now();
    socket.request.session.save(() => next());
  });

  io.use((socket, next) => {
    if (!socket.request.session?.userId) {
      return next(new Error("Unauthorized"));
    }

    return next();
  });

  io.on("connection", (socket) => {
    socket.data.roomId = null;
    socket.data.leavePromise = null;
    registerSocket(socket.request.session.userId, socket);

    socket.use((_packet, next) => {
      if (socket.request.session) {
        socket.request.session.lastActivityAt = Date.now();
        socket.request.session.save(() => next());
        return;
      }

      next();
    });

    socket.on("lobby:watch", async () => {
      socket.join("lobby");
      socket.emit("lobby:update", {
        rooms: await repository.listPublicRooms()
      });
    });

    socket.on("room:join", async (payload = {}) => {
      try {
        const roomId = Number.parseInt(payload.roomId, 10);

        if (!Number.isInteger(roomId)) {
          throw new Error("Invalid room.");
        }

        const room = await repository.getRoomById(roomId);

        if (!room) {
          throw new Error("Room not found.");
        }

        if (room.isPrivate) {
          const providedCode = String(payload.roomCode || "").toUpperCase();
          const membership = await repository.getRoomMembership(room.id, socket.request.session.userId);

          if (!membership && (!validateRoomCode(providedCode) || providedCode !== room.code)) {
            throw new Error("That private room needs a valid room code.");
          }
        }

        const existingMembership = await repository.getRoomMembership(room.id, socket.request.session.userId);

        if (socket.data.roomId && socket.data.roomId !== room.id) {
          await leaveCurrentRoom(io, socket);
        }

        await repository.upsertRoomPlayer(room.id, socket.request.session.userId);
        socket.join(roomChannel(room.id));
        socket.data.roomId = room.id;

        await repository.logActivity(
          room.id,
          "presence",
          `${socket.request.session.username} joined the table.`
        );

        if (!existingMembership) {
          await require("../utils/progression").recordRoomJoin(
            socket.request.session.userId,
            room
          );
        }

        if (room.gameType === "roulette") {
          await ensureRouletteCycle(io, room.id);
        } else if (room.gameType === "baccarat") {
          await ensureBaccaratCycle(io, room.id);
        }

        await emitRoomSnapshot(io, room.id);
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not join the room." });
      }
    });

    socket.on("room:chat", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room) {
          throw new Error("Join a table before sending chat.");
        }

        const message = sanitizeChatMessage(payload.message);

        if (!message) {
          throw new Error("Enter a short chat message first.");
        }

        await repository.logActivity(
          room.id,
          "chat",
          `${socket.request.session.username}: ${message}`
        );
        await emitRoomSnapshot(io, room.id);
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Chat message failed." });
      }
    });

    socket.on("room:quick-chat", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room) {
          throw new Error("Join a table before sending quick chat.");
        }

        const membership = await repository.getRoomMembership(room.id, socket.request.session.userId);

        if (!membership) {
          throw new Error("Join the table before using quick chat.");
        }

        const quickChat = validateQuickChat(
          socket.request.session.userId,
          String(payload.presetKey || "").trim()
        );

        if (!quickChat.allowed) {
          if ((quickChat.violations || 0) >= 5) {
            await repository.logAdminAction({
              actionType: "quick_chat_rate_limit",
              targetUserId: socket.request.session.userId,
              reason: quickChat.error,
              meta: {
                roomId: room.id,
                presetKey: payload.presetKey || null
              }
            });
          }

          throw new Error(quickChat.error);
        }

        await require("../utils/progression").recordQuickChat(socket.request.session.userId);
        await repository.logActivity(
          room.id,
          "quick-chat",
          `${socket.request.session.username}: ${quickChat.preset.label}`
        );
        await emitRoomSnapshot(io, room.id);
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Quick chat failed." });
      }
    });

    socket.on("room:leave", async () => {
      await leaveCurrentRoom(io, socket);
    });

    socket.on("room:seat", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room) {
          throw new Error("Join a room first.");
        }

        const seatIndex = Number.parseInt(payload.seatIndex, 10);

        if (!validateSeatIndex(seatIndex, room.gameType)) {
          throw new Error("Invalid seat.");
        }

        await repository.seatPlayer(room.id, socket.request.session.userId, seatIndex);
        await repository.logActivity(
          room.id,
          "seat",
          `${socket.request.session.username} took seat ${seatIndex + 1}.`
        );
        await emitRoomSnapshot(io, room.id);
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not take that seat." });
      }
    });

    socket.on("room:unseat", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room) {
          throw new Error("Join a room first.");
        }

        const state = gameState.loadRoomState(room);

        if ((room.gameType === "blackjack" && state.phase !== "waiting") ||
            (room.gameType === "roulette" && state.phase !== "openBetting") ||
            (room.gameType === "baccarat" && state.phase !== "betting") ||
            (room.gameType === "craps" && state.isRolling)) {
          throw new Error("Wait for the round to calm down before leaving your seat.");
        }

        if (room.gameType === "roulette" &&
            (state.readyPlayers || []).includes(socket.request.session.userId)) {
          throw new Error("Your roulette bets are already locked. Wait for the spin to finish.");
        }

        const refunded = await gameState.refundPendingBets(room, socket.request.session.userId);
        await repository.unseatPlayer(room.id, socket.request.session.userId);
        await repository.logActivity(
          room.id,
          "seat",
          `${socket.request.session.username} stood up.${refunded > 0 ? ` Refunded ${refunded} credits.` : ""}`
        );
        await emitRoomSnapshot(io, room.id);
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not leave the seat." });
      }
    });

    socket.on("blackjack:bet", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);
        const amount = parseBetAmount(payload.amount);

        if (!room || room.gameType !== "blackjack") {
          throw new Error("Join a blackjack table first.");
        }

        if (!validateBetAmount(amount)) {
          throw new Error("Enter a valid blackjack bet.");
        }

        const result = await gameState.handleBlackjackBet(room, {
          id: socket.request.session.userId,
          username: socket.request.session.username
        }, amount);

        await repository.logActivity(room.id, "bet", result.message);
        const players = await repository.listRoomPlayers(room.id);
        const seatedPlayers = players.filter((player) => !player.isSpectator);
        const everyoneReady = seatedPlayers.length > 0 &&
          seatedPlayers.every((player) => player.currentBet > 0);
        let autoStartResult = null;

        if (everyoneReady) {
          const refreshedRoom = await repository.getRoomById(room.id);
          const refreshedState = gameState.loadRoomState(refreshedRoom);

          if (refreshedState.phase === "waiting") {
            autoStartResult = await gameState.handleBlackjackStart(refreshedRoom);
            await repository.logActivity(room.id, "round", autoStartResult.message);
          }
        }

        await emitRoomSnapshot(io, room.id);

        if (autoStartResult?.dealerTurnStarted) {
          scheduleBlackjackDealerResolution(io, room.id);
        }
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Blackjack bet failed." });
      }
    });

    socket.on("blackjack:start", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "blackjack") {
          throw new Error("Join a blackjack table first.");
        }

        const result = await gameState.handleBlackjackStart(room);
        await repository.logActivity(room.id, "round", result.message);
        await emitRoomSnapshot(io, room.id);

        if (result.dealerTurnStarted) {
          scheduleBlackjackDealerResolution(io, room.id);
        }
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not start blackjack." });
      }
    });

    socket.on("blackjack:hit", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "blackjack") {
          throw new Error("Join a blackjack table first.");
        }

        const result = await gameState.handleBlackjackHit(room, socket.request.session.userId);
        await repository.logActivity(
          room.id,
          "round",
          `${socket.request.session.username} hit. ${result.message}`
        );
        await emitRoomSnapshot(io, room.id);

        if (result.dealerTurnStarted) {
          scheduleBlackjackDealerResolution(io, room.id);
        }
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Hit failed." });
      }
    });

    socket.on("blackjack:stand", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "blackjack") {
          throw new Error("Join a blackjack table first.");
        }

        const result = await gameState.handleBlackjackStand(room, socket.request.session.userId);
        await repository.logActivity(
          room.id,
          "round",
          `${socket.request.session.username} stood. ${result.message}`
        );
        await emitRoomSnapshot(io, room.id);

        if (result.dealerTurnStarted) {
          scheduleBlackjackDealerResolution(io, room.id);
        }
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Stand failed." });
      }
    });

    socket.on("blackjack:double", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "blackjack") {
          throw new Error("Join a blackjack table first.");
        }

        const result = await gameState.handleBlackjackDouble(room, socket.request.session.userId);
        await repository.logActivity(
          room.id,
          "round",
          `${socket.request.session.username} doubled. ${result.message}`
        );
        await emitRoomSnapshot(io, room.id);

        if (result.dealerTurnStarted) {
          scheduleBlackjackDealerResolution(io, room.id);
        }
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Double failed." });
      }
    });

    socket.on("blackjack:split", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "blackjack") {
          throw new Error("Join a blackjack table first.");
        }

        const result = await gameState.handleBlackjackSplit(room, socket.request.session.userId);
        await repository.logActivity(
          room.id,
          "round",
          `${socket.request.session.username} split. ${result.message}`
        );
        await emitRoomSnapshot(io, room.id);

        if (result.dealerTurnStarted) {
          scheduleBlackjackDealerResolution(io, room.id);
        }
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Split failed." });
      }
    });

    socket.on("roulette:place-chip", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);
        const amount = parseBetAmount(payload.amount);
        const zoneKey = normalizeRouletteZoneKey(payload.zoneKey);

        if (!room || room.gameType !== "roulette") {
          throw new Error("Join a roulette table first.");
        }

        if (!zoneKey) {
          throw new Error("Pick a valid roulette zone.");
        }

        if (!validateBetAmount(amount) || !roomAllowsChipValue(room, amount)) {
          throw new Error("Use one of the roulette chip values on the tray.");
        }

        const result = await gameState.handleRoulettePlaceChip(room, {
          id: socket.request.session.userId,
          username: socket.request.session.username
        }, zoneKey, amount);

        await repository.logActivity(room.id, "bet", result.message);
        await emitRoomSnapshot(io, room.id);
        socket.emit("roulette:placement-updated", {
          message: result.message,
          cue: "chip-drop"
        });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Roulette chip placement failed." });
      }
    });

    socket.on("roulette:move-chip", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);
        const zoneKey = normalizeRouletteZoneKey(payload.zoneKey);

        if (!room || room.gameType !== "roulette") {
          throw new Error("Join a roulette table first.");
        }

        if (!zoneKey) {
          throw new Error("Pick a valid roulette zone.");
        }

        await gameState.handleRouletteMoveChip(
          room,
          socket.request.session.userId,
          String(payload.placementId || ""),
          zoneKey
        );
        await emitRoomSnapshot(io, room.id);
        socket.emit("roulette:placement-updated", {
          message: "Chip moved on the roulette layout.",
          cue: "chip-drop"
        });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not move that roulette chip." });
      }
    });

    socket.on("roulette:remove-chip", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "roulette") {
          throw new Error("Join a roulette table first.");
        }

        const result = await gameState.handleRouletteRemoveChip(
          room,
          socket.request.session.userId,
          String(payload.placementId || "")
        );

        await repository.logActivity(room.id, "bet", `${socket.request.session.username} adjusted a roulette chip.`);
        await emitRoomSnapshot(io, room.id);
        socket.emit("roulette:placement-updated", { message: result.message });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not remove that roulette chip." });
      }
    });

    socket.on("roulette:clear-chips", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "roulette") {
          throw new Error("Join a roulette table first.");
        }

        const result = await gameState.handleRouletteClearChips(
          room,
          socket.request.session.userId
        );

        await repository.logActivity(room.id, "bet", `${socket.request.session.username} cleared open roulette chips.`);
        await emitRoomSnapshot(io, room.id);
        socket.emit("roulette:placement-updated", { message: result.message });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not clear roulette chips." });
      }
    });

    socket.on("roulette:ready", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "roulette") {
          throw new Error("Join a roulette table first.");
        }

        const result = await gameState.handleRouletteReady(room, {
          id: socket.request.session.userId,
          username: socket.request.session.username
        });

        await repository.logActivity(room.id, "round", result.message);
        await emitRoomSnapshot(io, room.id);
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not lock roulette bets." });
      }
    });

    socket.on("craps:place-chip", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);
        const amount = parseBetAmount(payload.amount);
        const zoneKey = normalizeCrapsZoneKey(payload.zoneKey);

        if (!room || room.gameType !== "craps") {
          throw new Error("Join a craps table first.");
        }

        if (!zoneKey) {
          throw new Error("Pick a valid craps betting spot.");
        }

        if (!validateBetAmount(amount) || !roomAllowsChipValue(room, amount)) {
          throw new Error("Use one of the craps chip values on the tray.");
        }

        const result = await gameState.handleCrapsPlaceChip(room, {
          id: socket.request.session.userId,
          username: socket.request.session.username
        }, zoneKey, amount);

        await repository.logActivity(room.id, "bet", result.message);
        await emitRoomSnapshot(io, room.id);
        socket.emit("craps:placement-updated", {
          message: result.message,
          cue: "chip-drop"
        });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not place that craps chip." });
      }
    });

    socket.on("craps:move-chip", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);
        const zoneKey = normalizeCrapsZoneKey(payload.zoneKey);

        if (!room || room.gameType !== "craps") {
          throw new Error("Join a craps table first.");
        }

        if (!zoneKey) {
          throw new Error("Pick a valid craps betting spot.");
        }

        const result = await gameState.handleCrapsMoveChip(
          room,
          socket.request.session.userId,
          String(payload.placementId || ""),
          zoneKey
        );

        await emitRoomSnapshot(io, room.id);
        socket.emit("craps:placement-updated", {
          message: result.message,
          cue: "chip-drop"
        });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not move that craps chip." });
      }
    });

    socket.on("craps:remove-chip", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "craps") {
          throw new Error("Join a craps table first.");
        }

        const result = await gameState.handleCrapsRemoveChip(
          room,
          socket.request.session.userId,
          String(payload.placementId || "")
        );

        await repository.logActivity(room.id, "bet", `${socket.request.session.username} adjusted a craps chip.`);
        await emitRoomSnapshot(io, room.id);
        socket.emit("craps:placement-updated", { message: result.message });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not remove that craps chip." });
      }
    });

    socket.on("craps:clear-pending", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "craps") {
          throw new Error("Join a craps table first.");
        }

        const result = await gameState.handleCrapsClearPending(
          room,
          socket.request.session.userId
        );

        await repository.logActivity(room.id, "bet", `${socket.request.session.username} cleared staged craps chips.`);
        await emitRoomSnapshot(io, room.id);
        socket.emit("craps:placement-updated", { message: result.message });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not clear staged craps chips." });
      }
    });

    socket.on("craps:confirm-bets", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "craps") {
          throw new Error("Join a craps table first.");
        }

        const result = await gameState.handleCrapsConfirmBets(room, {
          id: socket.request.session.userId,
          username: socket.request.session.username
        });

        await repository.logActivity(room.id, "bet", result.message);
        await emitRoomSnapshot(io, room.id);
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not confirm those craps bets." });
      }
    });

    socket.on("craps:roll", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "craps") {
          throw new Error("Join a craps table first.");
        }

        const result = await gameState.startCrapsRoll(room, {
          id: socket.request.session.userId,
          username: socket.request.session.username
        });

        await repository.logActivity(room.id, "round", result.message);
        io.to(roomChannel(room.id)).emit("craps:roll-started");
        await emitRoomSnapshot(io, room.id);
        scheduleCrapsRollResolution(io, room.id);
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not roll the dice." });
      }
    });

    socket.on("baccarat:place-chip", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);
        const amount = parseBetAmount(payload.amount);
        const zoneKey = normalizeBaccaratZoneKey(payload.zoneKey);

        if (!room || room.gameType !== "baccarat") {
          throw new Error("Join a baccarat table first.");
        }

        if (!zoneKey) {
          throw new Error("Pick a valid baccarat betting area.");
        }

        if (!validateBetAmount(amount) || !roomAllowsChipValue(room, amount)) {
          throw new Error("Use one of the baccarat chip values on the tray.");
        }

        const result = await gameState.handleBaccaratPlaceChip(room, {
          id: socket.request.session.userId,
          username: socket.request.session.username
        }, zoneKey, amount);

        await repository.logActivity(room.id, "bet", result.message);
        await emitRoomSnapshot(io, room.id);
        socket.emit("baccarat:placement-updated", {
          message: result.message,
          cue: "chip-drop"
        });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not place that baccarat chip." });
      }
    });

    socket.on("baccarat:move-chip", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);
        const zoneKey = normalizeBaccaratZoneKey(payload.zoneKey);

        if (!room || room.gameType !== "baccarat") {
          throw new Error("Join a baccarat table first.");
        }

        if (!zoneKey) {
          throw new Error("Pick a valid baccarat betting area.");
        }

        const result = await gameState.handleBaccaratMoveChip(
          room,
          socket.request.session.userId,
          String(payload.placementId || ""),
          zoneKey
        );

        await emitRoomSnapshot(io, room.id);
        socket.emit("baccarat:placement-updated", {
          message: result.message,
          cue: "chip-drop"
        });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not move that baccarat chip." });
      }
    });

    socket.on("baccarat:remove-chip", async (payload = {}) => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "baccarat") {
          throw new Error("Join a baccarat table first.");
        }

        const result = await gameState.handleBaccaratRemoveChip(
          room,
          socket.request.session.userId,
          String(payload.placementId || "")
        );

        await repository.logActivity(room.id, "bet", `${socket.request.session.username} adjusted a baccarat chip.`);
        await emitRoomSnapshot(io, room.id);
        socket.emit("baccarat:placement-updated", { message: result.message });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not remove that baccarat chip." });
      }
    });

    socket.on("baccarat:clear-pending", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "baccarat") {
          throw new Error("Join a baccarat table first.");
        }

        const result = await gameState.handleBaccaratClearPending(
          room,
          socket.request.session.userId
        );

        await repository.logActivity(room.id, "bet", `${socket.request.session.username} cleared staged baccarat chips.`);
        await emitRoomSnapshot(io, room.id);
        socket.emit("baccarat:placement-updated", { message: result.message });
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not clear staged baccarat chips." });
      }
    });

    socket.on("baccarat:confirm-bets", async () => {
      try {
        const room = await repository.getRoomById(socket.data.roomId);

        if (!room || room.gameType !== "baccarat") {
          throw new Error("Join a baccarat table first.");
        }

        const result = await gameState.handleBaccaratConfirmBets(room, {
          id: socket.request.session.userId,
          username: socket.request.session.username
        });

        await repository.logActivity(room.id, "bet", result.message);
        await emitRoomSnapshot(io, room.id);
      } catch (error) {
        socket.emit("room:error", { message: error.message || "Could not confirm those baccarat bets." });
      }
    });

    socket.on("disconnect", async () => {
      unregisterSocket(socket.request.session?.userId, socket);
      await leaveCurrentRoom(io, socket, "slipped out of the room.");
    });
  });
}

module.exports = {
  configureSockets
};
