const QUICK_CHAT_PRESETS = [
  { key: "good_luck", label: "Good luck" },
  { key: "gg", label: "GG" },
  { key: "nice_hand", label: "Nice hand" },
  { key: "crazy_roll", label: "Crazy roll" },
  { key: "unreal", label: "Unreal" },
  { key: "close_one", label: "Close one" },
  { key: "risky", label: "Risky" },
  { key: "big_win", label: "Big win" },
  { key: "house_always_wins", label: "The House always wins" },
  { key: "again", label: "Again" }
];

const quickChatState = new Map();
const QUICK_CHAT_COOLDOWN_MS = 4000;
const QUICK_CHAT_REPEAT_WINDOW_MS = 12000;

function presetByKey(presetKey) {
  return QUICK_CHAT_PRESETS.find((preset) => preset.key === presetKey) || null;
}

function validateQuickChat(userId, presetKey) {
  const preset = presetByKey(presetKey);

  if (!preset) {
    return {
      allowed: false,
      error: "That quick chat is not available."
    };
  }

  const now = Date.now();
  const state = quickChatState.get(userId) || {
    lastSentAt: 0,
    lastPresetKey: null,
    duplicatePresetAt: 0,
    violations: 0
  };

  if (now - state.lastSentAt < QUICK_CHAT_COOLDOWN_MS) {
    state.violations += 1;
    quickChatState.set(userId, state);
    return {
      allowed: false,
      error: "Quick chat is cooling down for a moment.",
      violations: state.violations
    };
  }

  if (state.lastPresetKey === preset.key && now - state.duplicatePresetAt < QUICK_CHAT_REPEAT_WINDOW_MS) {
    state.violations += 1;
    quickChatState.set(userId, state);
    return {
      allowed: false,
      error: "Pick a different quick chat before sending that again.",
      violations: state.violations
    };
  }

  quickChatState.set(userId, {
    lastSentAt: now,
    lastPresetKey: preset.key,
    duplicatePresetAt: now,
    violations: 0
  });

  return {
    allowed: true,
    preset
  };
}

module.exports = {
  QUICK_CHAT_PRESETS,
  presetByKey,
  validateQuickChat
};
