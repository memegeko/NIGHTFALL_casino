const { getDb } = require("../database/db");
const { toIsoDate } = require("./helpers");

const WHEEL_SEGMENTS = [
  { key: "spark_100", label: "100 Credits", amount: 100, weight: 24, tone: "soft" },
  { key: "copper_150", label: "150 Credits", amount: 150, weight: 19, tone: "soft" },
  { key: "lounge_250", label: "250 Credits", amount: 250, weight: 16, tone: "steady" },
  { key: "salon_400", label: "400 Credits", amount: 400, weight: 13, tone: "steady" },
  { key: "night_600", label: "600 Credits", amount: 600, weight: 9, tone: "hot" },
  { key: "velvet_900", label: "900 Credits", amount: 900, weight: 7, tone: "hot" },
  { key: "house_1500", label: "1,500 Credits", amount: 1500, weight: 4, tone: "premium" },
  { key: "black_card_2500", label: "2,500 Credits", amount: 2500, weight: 2, tone: "jackpot" }
];

function tomorrowIso(dayIso = toIsoDate()) {
  const date = new Date(`${dayIso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

function cloneSegments() {
  return WHEEL_SEGMENTS.map((segment, index) => ({
    ...segment,
    index
  }));
}

async function ensureWheelRow(userId) {
  const db = await getDb();
  await db.run(
    `
      INSERT INTO user_daily_wheel_state (user_id)
      VALUES (?)
      ON CONFLICT (user_id) DO NOTHING
    `,
    userId
  );
}

async function getWheelRow(userId) {
  await ensureWheelRow(userId);
  const db = await getDb();
  return db.get(
    `
      SELECT *
      FROM user_daily_wheel_state
      WHERE user_id = ?
    `,
    userId
  );
}

function buildWheelState(row, dayIso = toIsoDate()) {
  const available = row?.last_spin_day !== dayIso;
  const nextSpinAt = available ? null : tomorrowIso(dayIso);
  const secondsUntilNextSpin = available
    ? 0
    : Math.max(0, Math.floor((new Date(nextSpinAt).getTime() - Date.now()) / 1000));
  const lastReward = row?.last_reward_key
    ? cloneSegments().find((segment) => segment.key === row.last_reward_key) || null
    : null;

  return {
    available,
    lastSpinDay: row?.last_spin_day || null,
    lastSpinAt: row?.last_spin_at || null,
    nextSpinAt,
    secondsUntilNextSpin,
    lastReward: lastReward
      ? {
          key: lastReward.key,
          label: lastReward.label,
          amount: row?.last_reward_amount || lastReward.amount,
          tone: lastReward.tone
        }
      : null,
    segmentCatalog: cloneSegments().map((segment) => ({
      key: segment.key,
      label: segment.label,
      amount: segment.amount,
      tone: segment.tone,
      index: segment.index
    }))
  };
}

function weightedSegmentPick() {
  const totalWeight = WHEEL_SEGMENTS.reduce((sum, segment) => sum + segment.weight, 0);
  let roll = Math.random() * totalWeight;

  for (let index = 0; index < WHEEL_SEGMENTS.length; index += 1) {
    roll -= WHEEL_SEGMENTS[index].weight;
    if (roll <= 0) {
      return {
        ...WHEEL_SEGMENTS[index],
        index
      };
    }
  }

  return {
    ...WHEEL_SEGMENTS[WHEEL_SEGMENTS.length - 1],
    index: WHEEL_SEGMENTS.length - 1
  };
}

async function getLuckyWheelState(userId, dayIso = toIsoDate()) {
  const row = await getWheelRow(userId);
  return buildWheelState(row, dayIso);
}

async function spinLuckyWheel(userId, dayIso = toIsoDate()) {
  const db = await getDb();
  const row = await getWheelRow(userId);

  if (row?.last_spin_day === dayIso) {
    throw new Error("Lucky Wheel already spun today. Try again after the next UTC reset.");
  }

  const segment = weightedSegmentPick();

  await db.run(
    `
      UPDATE user_daily_wheel_state
      SET
        last_spin_day = ?,
        last_reward_key = ?,
        last_reward_amount = ?,
        last_spin_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    dayIso,
    segment.key,
    segment.amount,
    userId
  );

  return {
    reward: {
      key: segment.key,
      label: segment.label,
      amount: segment.amount,
      tone: segment.tone
    },
    winningSegmentIndex: segment.index,
    wheelState: await getLuckyWheelState(userId, dayIso)
  };
}

module.exports = {
  getLuckyWheelState,
  spinLuckyWheel,
  WHEEL_SEGMENTS: cloneSegments()
};
