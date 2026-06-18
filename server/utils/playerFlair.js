const AVATAR_PRESETS = [
  { key: "ember", label: "Ember", monogram: "EM", accent: "ember" },
  { key: "ivory", label: "Ivory", monogram: "IV", accent: "ivory" },
  { key: "copper", label: "Copper", monogram: "CP", accent: "copper" },
  { key: "midnight", label: "Midnight", monogram: "MN", accent: "midnight" },
  { key: "jade", label: "Jade", monogram: "JD", accent: "jade" },
  { key: "crimson", label: "Crimson", monogram: "CR", accent: "crimson" },
  { key: "royal", label: "Royal", monogram: "RY", accent: "royal" },
  { key: "obsidian", label: "Obsidian", monogram: "OB", accent: "obsidian" }
];

const TITLE_DEFINITIONS = [
  { key: "house_favorite", label: "House Favorite", unlock: { type: "default" } },
  { key: "card_shark", label: "Card Shark", unlock: { type: "achievement", achievementId: "blackjack_regular" } },
  { key: "wheel_watcher", label: "Wheel Watcher", unlock: { type: "achievement", achievementId: "roulette_wheel_watcher" } },
  { key: "tie_chaser", label: "Tie Chaser", unlock: { type: "achievement", achievementId: "baccarat_tie_chaser" } },
  { key: "dice_learner", label: "Dice Learner", unlock: { type: "achievement", achievementId: "craps_dice_learner" } },
  { key: "high_roller", label: "High Roller", unlock: { type: "achievement", achievementId: "high_stakes_first_room" } }
];

function avatarByKey(avatarKey) {
  return AVATAR_PRESETS.find((avatar) => avatar.key === avatarKey) || AVATAR_PRESETS[0];
}

function titleByKey(titleKey) {
  return TITLE_DEFINITIONS.find((title) => title.key === titleKey) || TITLE_DEFINITIONS[0];
}

function isTitleUnlocked(title, unlockedAchievementIds) {
  if (title.unlock.type === "default") {
    return true;
  }

  if (title.unlock.type === "achievement") {
    return unlockedAchievementIds.has(title.unlock.achievementId);
  }

  return false;
}

function resolveAvailableTitles(unlockedAchievements = []) {
  const unlockedAchievementIds = new Set(unlockedAchievements.map((achievement) => achievement.id || achievement));

  return TITLE_DEFINITIONS.map((title) => ({
    ...title,
    unlocked: isTitleUnlocked(title, unlockedAchievementIds)
  }));
}

function resolveSelectedTitle(selectedTitleKey, availableTitles) {
  const unlocked = availableTitles.filter((title) => title.unlocked);
  const selected = unlocked.find((title) => title.key === selectedTitleKey);
  return selected || unlocked[0] || TITLE_DEFINITIONS[0];
}

module.exports = {
  AVATAR_PRESETS,
  TITLE_DEFINITIONS,
  avatarByKey,
  resolveAvailableTitles,
  resolveSelectedTitle,
  titleByKey
};
