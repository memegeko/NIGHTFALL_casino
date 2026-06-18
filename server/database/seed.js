const bcrypt = require("bcryptjs");
const repository = require("./repository");
const { DEFAULT_STAKE_TIER_ID, PUBLIC_ROOMS, ROOM_CONFIG } = require("../utils/constants");
const { createDefaultRoomState } = require("../utils/helpers");
const { getDb } = require("./db");

async function ensureDemoUsers() {
  const demoUsers = [
    { username: "houseguest", password: "nightfall123" },
    { username: "pitboss", password: "nightfall123" }
  ];

  for (const user of demoUsers) {
    const existing = await repository.findUserByUsername(user.username);

    if (!existing) {
      const passwordHash = await bcrypt.hash(user.password, 10);
      await repository.createUser(user.username, passwordHash);
    }
  }
}

async function ensurePublicRooms() {
  const existing = await repository.listPublicRooms();
  const existingNames = new Set(existing.map((room) => room.name));

  for (const roomTemplate of PUBLIC_ROOMS) {
    if (!existingNames.has(roomTemplate.name)) {
      const room = await repository.createRoom({
        name: roomTemplate.name,
        gameType: roomTemplate.gameType,
        isPrivate: false,
        stakeTierId: roomTemplate.tierId
      });

      const status = roomTemplate.gameType === "roulette" ? "betting" : "waiting";
      const state = createDefaultRoomState(roomTemplate.gameType);
      await repository.saveRoomState(room.id, state, status);
      await repository.logActivity(
        room.id,
        "system",
        `${roomTemplate.name} is open. Fake credits only. No real gambling.`
      );
    }
  }
}

async function syncRoomConfigurations() {
  const db = await getDb();

  for (const [gameType, config] of Object.entries(ROOM_CONFIG)) {
    await db.run(
      `
        UPDATE rooms
        SET max_seats = ?
        WHERE game_type = ?
      `,
      config.maxSeats,
      gameType
    );
  }

  for (const [gameType, config] of Object.entries(ROOM_CONFIG)) {
    await db.run(
      `
        UPDATE room_players
        SET seat_index = NULL, is_spectator = 1
        WHERE room_id IN (
          SELECT id
          FROM rooms
          WHERE game_type = ?
        )
        AND seat_index >= ?
      `,
      gameType,
      config.maxSeats
    );
  }

  await repository.syncAllRoomStakeDetails();

  await db.run(
    `
      UPDATE rooms
      SET stake_tier_id = ?
      WHERE stake_tier_id IS NULL OR stake_tier_id = ''
    `,
    DEFAULT_STAKE_TIER_ID
  );
}

async function seedDatabase() {
  await ensureDemoUsers();
  await ensurePublicRooms();
  await syncRoomConfigurations();
}

module.exports = {
  seedDatabase
};
