const socketsByUserId = new Map();

function normalizeUserId(userId) {
  const parsed = Number(userId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function registerSocket(userId, socket) {
  const normalizedUserId = normalizeUserId(userId);

  if (!normalizedUserId || !socket) {
    return;
  }

  if (!socketsByUserId.has(normalizedUserId)) {
    socketsByUserId.set(normalizedUserId, new Set());
  }

  socketsByUserId.get(normalizedUserId).add(socket);
}

function unregisterSocket(userId, socket) {
  const normalizedUserId = normalizeUserId(userId);
  const bucket = socketsByUserId.get(normalizedUserId);

  if (!bucket) {
    return;
  }

  bucket.delete(socket);

  if (!bucket.size) {
    socketsByUserId.delete(normalizedUserId);
  }
}

async function disconnectUserSockets(userId, reason = "session-ended", skipSocket = null) {
  const normalizedUserId = normalizeUserId(userId);
  const bucket = socketsByUserId.get(normalizedUserId);

  if (!bucket || !bucket.size) {
    return 0;
  }

  const sockets = Array.from(bucket);
  let disconnected = 0;

  for (const socket of sockets) {
    if (!socket || socket === skipSocket) {
      continue;
    }

    try {
      socket.emit("session:closing", { reason });
    } catch (_error) {
      // Ignore emit failures on sockets that are already closing.
    }

    if (socket.connected) {
      socket.disconnect(true);
      disconnected += 1;
    }
  }

  return disconnected;
}

module.exports = {
  disconnectUserSockets,
  registerSocket,
  unregisterSocket
};
