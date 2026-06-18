document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Checking your fake-credit ledger."
  });

  if (!user) {
    return;
  }

  const elements = {
    avatarMain: document.querySelector("[data-profile-avatar-main]"),
    avatarPreview: document.querySelector("[data-avatar-editor-preview]"),
    nameNodes: Array.from(document.querySelectorAll("[data-profile-name]")),
    signatureNodes: Array.from(document.querySelectorAll("[data-profile-signature]")),
    avatarPicker: document.querySelector("[data-avatar-picker]"),
    titleSelect: document.querySelector("[data-title-select]"),
    saveFlairButton: document.querySelector("[data-save-flair]"),
    avatarUrlInput: document.querySelector("[data-avatar-url-input]"),
    avatarUrlButton: document.querySelector("[data-save-avatar-url]"),
    avatarStatus: document.querySelector("[data-avatar-status]"),
    avatarPreviewImage: document.querySelector("[data-avatar-link-preview-image]"),
    avatarPreviewEmpty: document.querySelector("[data-avatar-link-preview-empty]"),
    themeSelect: document.querySelector("[data-theme-select]"),
    bigWinIntensity: document.querySelector("[data-big-win-intensity]"),
    announcerToggle: document.querySelector("[data-announcer-toggle]"),
    ambientToggle: document.querySelector("[data-ambient-toggle]"),
    savePresentationButton: document.querySelector("[data-save-presentation]"),
    presentationStatus: document.querySelector("[data-presentation-status]"),
    themePreviewLabel: document.querySelector("[data-theme-preview-label]"),
    themePreviewDescription: document.querySelector("[data-theme-preview-description]"),
    themePreviewStage: document.querySelector("[data-theme-preview-stage]"),
    historyContainer: document.querySelector("[data-profile-history]"),
    rewardHistoryContainer: document.querySelector("[data-profile-reward-history]"),
    gameStatsContainer: document.querySelector("[data-profile-game-stats]"),
    leaderboardContainer: document.querySelector("[data-profile-leaderboard-highlights]"),
    credits: document.querySelector("[data-profile-credits]"),
    rankLabel: document.querySelector("[data-rank-label]"),
    totalRounds: document.querySelector("[data-total-rounds]"),
    biggestWin: document.querySelector("[data-biggest-win]"),
    rankBadge: document.querySelector("[data-rank-badge]"),
    rankCopy: document.querySelector("[data-rank-copy]"),
    rankPoints: document.querySelector("[data-rank-points]"),
    rankProgressFill: document.querySelector("[data-rank-progress-fill]"),
    rankProgressCopy: document.querySelector("[data-rank-progress-copy]"),
    rankNext: document.querySelector("[data-rank-next]"),
    loginStreak: document.querySelector("[data-login-streak]"),
    bestStreak: document.querySelector("[data-best-streak]"),
    dailyStreak: document.querySelector("[data-daily-streak]"),
    favoriteGame: document.querySelector("[data-favorite-game]"),
    totalBets: document.querySelector("[data-total-bets]"),
    totalWins: document.querySelector("[data-total-wins]"),
    totalLosses: document.querySelector("[data-total-losses]"),
    totalCreditsWon: document.querySelector("[data-total-credits-won]"),
    totalCreditsLost: document.querySelector("[data-total-credits-lost]"),
    achievementCount: document.querySelector("[data-achievement-count]"),
    achievementClaimed: document.querySelector("[data-achievement-claimed]"),
    nextAchievement: document.querySelector("[data-next-achievement]")
  };

  const DEFAULT_STATUS =
    "Supports png, jpg, jpeg, and webp images over http or https. Nightfall stores downloaded avatars locally.";

  const state = {
    payload: null,
    selectedAvatarKey: user.avatarKey || "ember",
    selectedAvatarMode: user.avatarMode || "preset",
    selectedTitleKey: user.titleKey || "",
    selectedThemeKey: user.themeKey || "classic-nightfall",
    selectedBigWinIntensity: user.bigWinIntensity || "premium",
    selectedAnnouncerEnabled: user.announcerEnabled !== false,
    selectedAmbientEnabled: user.ambientEnabled !== false,
    pendingStatus: null
  };

  function setText(nodes, value) {
    nodes.forEach((node) => {
      if (node) {
        node.textContent = value;
      }
    });
  }

  function dayLabel(value) {
    const total = Number(value) || 0;
    return `${total} day${total === 1 ? "" : "s"}`;
  }

  function progressBar(fillNode, percent) {
    if (!fillNode) {
      return;
    }

    fillNode.style.width = `${Math.max(0, Math.min(100, percent || 0))}%`;
  }

  function baccaratHistoryLine(entry) {
    const payload = entry.resolvedPayload || {};
    const outcomeLabel = payload.outcome
      ? payload.outcome.charAt(0).toUpperCase() + payload.outcome.slice(1)
      : "Waiting";
    const playerTotal = Number.isInteger(payload.playerTotal) ? payload.playerTotal : "--";
    const bankerTotal = Number.isInteger(payload.bankerTotal) ? payload.bankerTotal : "--";
    const naturalCopy = payload.natural ? " · Natural" : "";
    return `${entry.roomName || "Baccarat salon"} · ${entry.betValue} bet · ${outcomeLabel} ${playerTotal}-${bankerTotal}${naturalCopy}`;
  }

  function defaultHistoryLine(entry) {
    const fallbackRoomName = entry.gameType === "plinko" ? "Plinko board" : "Floor result";
    return `${entry.roomName || fallbackRoomName} · ${entry.betType} ${entry.betValue}`;
  }

  function setAvatarStatus(message, tone = "neutral") {
    if (!elements.avatarStatus) {
      return;
    }

    elements.avatarStatus.textContent = message || DEFAULT_STATUS;
    elements.avatarStatus.classList.remove("is-success", "is-error");

    if (tone === "success") {
      elements.avatarStatus.classList.add("is-success");
    }

    if (tone === "error") {
      elements.avatarStatus.classList.add("is-error");
    }
  }

  function setPresentationStatus(message, tone = "neutral") {
    if (!elements.presentationStatus) {
      return;
    }

    elements.presentationStatus.textContent = message || "Select a theme and presentation mix, then save it to your profile.";
    elements.presentationStatus.classList.remove("is-success", "is-error");

    if (tone === "success") {
      elements.presentationStatus.classList.add("is-success");
    }

    if (tone === "error") {
      elements.presentationStatus.classList.add("is-error");
    }
  }

  function renderLinkPreview(value) {
    if (!elements.avatarPreviewImage || !elements.avatarPreviewEmpty) {
      return;
    }

    const trimmed = String(value || "").trim();

    if (!trimmed) {
      elements.avatarPreviewImage.hidden = true;
      elements.avatarPreviewImage.removeAttribute("src");
      elements.avatarPreviewEmpty.hidden = false;
      elements.avatarPreviewEmpty.textContent = "Paste an image URL to preview it here before saving.";
      return;
    }

    elements.avatarPreviewImage.hidden = false;
    elements.avatarPreviewImage.src = trimmed;
    elements.avatarPreviewEmpty.hidden = true;
  }

  function activeTitle() {
    const payload = state.payload;

    return (payload?.availableTitles || []).find((title) => title.key === state.selectedTitleKey && title.unlocked)
      || payload?.selectedTitle
      || null;
  }

  function activeIdentity() {
    const payload = state.payload;
    const title = activeTitle();

    return {
      username: payload?.user?.username || user.username,
      avatarKey: state.selectedAvatarKey,
      avatarMode: state.selectedAvatarMode,
      avatarUrl: state.selectedAvatarMode === "custom"
        ? payload?.socialProfile?.avatarUrl || payload?.user?.avatarUrl || null
        : null,
      titleLabel: title?.label || payload?.user?.titleLabel || "",
      currentRank: payload?.rank?.currentRank?.key || payload?.user?.currentRank || "bronze"
    };
  }

  function renderAvatarDisplay(target, sizeClass = "is-hero") {
    if (!target) {
      return;
    }

    const identity = activeIdentity();
    const wrapper = document.createElement("div");
    wrapper.className = "profile-avatar-render";

    const avatarNode = Nightfall.createAvatarNode(identity, { sizeClass });
    const meta = document.createElement("div");
    meta.className = "profile-avatar-render-meta";
    meta.innerHTML = `
      <span class="eyebrow">Avatar</span>
      <strong>${sizeClass === "is-hero" ? "Current profile picture" : "Editor preview"}</strong>
      <div class="profile-avatar-tags"></div>
      <p>The same stored avatar appears here and in the top navigation identity block.</p>
    `;

    const tags = meta.querySelector(".profile-avatar-tags");
    const title = activeTitle();
    const rankLabel = state.payload?.rank?.currentRank?.label;

    if (title?.label) {
      const titleChip = document.createElement("span");
      titleChip.className = "title-chip";
      titleChip.textContent = title.label;
      tags.appendChild(titleChip);
    }

    if (rankLabel) {
      const rankChip = document.createElement("span");
      rankChip.className = `rank-chip rank-chip-${identity.currentRank || "bronze"}`;
      rankChip.textContent = rankLabel;
      tags.appendChild(rankChip);
    }

    tags.hidden = !tags.children.length;
    wrapper.append(avatarNode, meta);
    target.innerHTML = "";
    target.appendChild(wrapper);
  }

  function refreshAvatarDisplays() {
    renderAvatarDisplay(elements.avatarMain, "is-hero");
    renderAvatarDisplay(elements.avatarPreview, "is-large");
  }

  function renderThemeOptions() {
    if (!elements.themeSelect) {
      return;
    }

    elements.themeSelect.innerHTML = "";

    (Nightfall.getThemeCatalog?.() || []).forEach((theme) => {
      const option = document.createElement("option");
      option.value = theme.key;
      option.textContent = theme.label;
      option.selected = theme.key === state.selectedThemeKey;
      elements.themeSelect.appendChild(option);
    });
  }

  function renderPresentationPreview() {
    const theme = (Nightfall.getThemeCatalog?.() || []).find((entry) => entry.key === state.selectedThemeKey);

    if (elements.themePreviewLabel) {
      elements.themePreviewLabel.textContent = theme?.label || "Classic Nightfall";
    }

    if (elements.themePreviewDescription) {
      elements.themePreviewDescription.textContent = theme?.description || "Warm brass, smoked glass, and the original moody floor.";
    }

    if (elements.themePreviewStage) {
      elements.themePreviewStage.setAttribute("data-theme-preview", state.selectedThemeKey);
    }
  }

  function renderPresentationSettings() {
    renderThemeOptions();

    if (elements.bigWinIntensity) {
      elements.bigWinIntensity.value = state.selectedBigWinIntensity;
    }

    if (elements.announcerToggle) {
      elements.announcerToggle.checked = state.selectedAnnouncerEnabled;
    }

    if (elements.ambientToggle) {
      elements.ambientToggle.checked = state.selectedAmbientEnabled;
    }

    Nightfall.applyPresentationSettings?.({
      themeKey: state.selectedThemeKey,
      bigWinIntensity: state.selectedBigWinIntensity,
      announcerEnabled: state.selectedAnnouncerEnabled,
      ambientEnabled: state.selectedAmbientEnabled
    });
    renderPresentationPreview();
  }

  function renderGameStats(perGameStats = {}) {
    if (!elements.gameStatsContainer) {
      return;
    }

    elements.gameStatsContainer.innerHTML = "";

    const sections = [
      {
        key: "blackjack",
        title: "Blackjack",
        rows: [
          ["Hands", perGameStats.blackjack?.handsPlayed || 0],
          ["Wins", perGameStats.blackjack?.wins || 0],
          ["Losses", perGameStats.blackjack?.losses || 0],
          ["Pushes", perGameStats.blackjack?.pushes || 0],
          ["Blackjacks", perGameStats.blackjack?.blackjacksHit || 0],
          ["Best Win", Nightfall.formatCredits(perGameStats.blackjack?.biggestWin || 0)]
        ]
      },
      {
        key: "roulette",
        title: "Roulette",
        rows: [
          ["Spins", perGameStats.roulette?.spinsPlayed || 0],
          ["Winning Spins", perGameStats.roulette?.winningSpins || 0],
          ["Best Payout", Nightfall.formatCredits(perGameStats.roulette?.biggestPayout || 0)],
          ["Red/Black Bets", perGameStats.roulette?.redBlackBetsPlaced || 0],
          ["Favorite Bet", perGameStats.roulette?.favoriteBetType || "None yet"]
        ]
      },
      {
        key: "slots",
        title: "Slots",
        rows: [
          ["Spins", perGameStats.slots?.spinsPlayed || 0],
          ["Wins", perGameStats.slots?.wins || 0],
          ["Best Payout", Nightfall.formatCredits(perGameStats.slots?.biggestPayout || 0)],
          ["Reel Spins", perGameStats.slots?.totalReelSpins || 0]
        ]
      },
      {
        key: "video-poker",
        title: "Video Poker",
        rows: [
          ["Hands", perGameStats["video-poker"]?.handsPlayed || 0],
          ["Wins", perGameStats["video-poker"]?.wins || 0],
          ["Losses", perGameStats["video-poker"]?.losses || 0],
          ["Best Payout", Nightfall.formatCredits(perGameStats["video-poker"]?.biggestPayout || 0)],
          ["Favorite Bet", Nightfall.formatCredits(perGameStats["video-poker"]?.favoriteBetAmount || 0)],
          ["Royal Flushes", perGameStats["video-poker"]?.royalFlushes || 0]
        ]
      },
      {
        key: "craps",
        title: "Craps",
        rows: [
          ["Rounds", perGameStats.craps?.roundsPlayed || 0],
          ["Wins", perGameStats.craps?.wins || 0],
          ["Losses", perGameStats.craps?.losses || 0],
          ["Pass Line Bets", perGameStats.craps?.passLineBetsPlaced || 0],
          ["Field Bets", perGameStats.craps?.fieldBetsPlaced || 0],
          ["Best Win", Nightfall.formatCredits(perGameStats.craps?.biggestWin || 0)]
        ]
      },
      {
        key: "plinko",
        title: "Plinko",
        rows: [
          ["Drops", perGameStats.plinko?.dropsMade || 0],
          ["Highest Multiplier", `${perGameStats.plinko?.highestMultiplierHit || 0}x`],
          ["Best Win", Nightfall.formatCredits(perGameStats.plinko?.biggestWin || 0)],
          ["Favorite Risk", perGameStats.plinko?.favoriteRiskLevel || "None yet"]
        ]
      },
      {
        key: "keno",
        title: "Keno",
        rows: [
          ["Draws", perGameStats.keno?.drawsPlayed || 0],
          ["Wins", perGameStats.keno?.wins || 0],
          ["Losses", perGameStats.keno?.losses || 0],
          ["Best Hit", Nightfall.formatCredits(perGameStats.keno?.biggestHit || 0)],
          ["Favorite Pick Count", perGameStats.keno?.favoriteNumberCount || 0],
          ["Best Match", perGameStats.keno?.bestMatchCount || 0]
        ]
      },
      {
        key: "baccarat",
        title: "Baccarat",
        rows: [
          ["Rounds", perGameStats.baccarat?.roundsPlayed || 0],
          ["Wins", perGameStats.baccarat?.wins || 0],
          ["Losses", perGameStats.baccarat?.losses || 0],
          ["Player/Banker/Tie", `${perGameStats.baccarat?.playerBets || 0} / ${perGameStats.baccarat?.bankerBets || 0} / ${perGameStats.baccarat?.tieBets || 0}`],
          ["Favorite Bet", perGameStats.baccarat?.favoriteBetType || "None yet"],
          ["Best Win", Nightfall.formatCredits(perGameStats.baccarat?.biggestWin || 0)]
        ]
      }
    ];

    sections.forEach((section) => {
      const card = document.createElement("article");
      card.className = `breakdown-card game-stat-card game-${section.key}`;
      card.innerHTML = `
        <div class="game-stat-header">
          <strong>${section.title}</strong>
          <span>${Nightfall.gameLabel(section.key)}</span>
        </div>
        <div class="game-stat-rows"></div>
      `;

      const rows = card.querySelector(".game-stat-rows");
      section.rows.forEach(([label, value]) => {
        const row = document.createElement("div");
        row.className = "game-stat-row";
        row.innerHTML = `<span>${label}</span><strong>${value}</strong>`;
        rows.appendChild(row);
      });

      elements.gameStatsContainer.appendChild(card);
    });
  }

  function renderRewardHistory(items = []) {
    if (!elements.rewardHistoryContainer) {
      return;
    }

    elements.rewardHistoryContainer.innerHTML = "";

    if (!items.length) {
      elements.rewardHistoryContainer.innerHTML = '<p class="empty-state">No reward claims yet.</p>';
      return;
    }

    items.forEach((item) => {
      const node = document.createElement("article");
      node.className = "breakdown-card reward-history-card";
      node.innerHTML = `
        <div>
          <strong>${item.title}</strong>
          <p>${item.rewardType.replace(/_/g, " ")} · ${new Date(item.createdAt).toLocaleString()}</p>
        </div>
        <strong>${Nightfall.formatCredits(item.amount)}</strong>
      `;
      elements.rewardHistoryContainer.appendChild(node);
    });
  }

  function renderSessionHistory(items = []) {
    if (!elements.historyContainer) {
      return;
    }

    elements.historyContainer.innerHTML = "";

    if (!items.length) {
      elements.historyContainer.innerHTML = '<p class="empty-state">No session history recorded yet.</p>';
      return;
    }

    items.forEach((entry) => {
      const row = document.createElement("article");
      row.className = "bet-row";
      row.innerHTML = `
        <div>
          <strong>${entry.title}</strong>
          <p>${entry.description}</p>
        </div>
        <div class="bet-row-right">
          <span>${new Date(entry.createdAt).toLocaleString()}</span>
          <strong>${entry.amount ? Nightfall.formatCredits(entry.amount) : String(entry.activityType || "").replace(/_/g, " ")}</strong>
        </div>
      `;
      elements.historyContainer.appendChild(row);
    });
  }

  function renderRecentActivity(items = []) {
    if (!elements.historyContainer) {
      return;
    }

    elements.historyContainer.innerHTML = "";

    if (!items.length) {
      elements.historyContainer.innerHTML = '<p class="empty-state">No fake-credit results recorded yet.</p>';
      return;
    }

    items.forEach((entry) => {
      const row = document.createElement("article");
      row.className = "bet-row";
      row.innerHTML = `
        <div>
          <strong>${Nightfall.gameLabel(entry.gameType)}</strong>
          <p>${entry.gameType === "baccarat" ? baccaratHistoryLine(entry) : defaultHistoryLine(entry)}</p>
        </div>
        <div class="bet-row-right">
          <span>${Nightfall.formatCredits(entry.amount)} wagered</span>
          <strong>${Nightfall.formatCredits(entry.payout)} payout</strong>
        </div>
      `;
      elements.historyContainer.appendChild(row);
    });
  }

  function renderLeaderboardHighlights(items = []) {
    if (!elements.leaderboardContainer) {
      return;
    }

    elements.leaderboardContainer.innerHTML = "";

    if (!items.length) {
      elements.leaderboardContainer.innerHTML = '<p class="empty-state">No leaderboard placement recorded yet.</p>';
      return;
    }

    items.forEach((item) => {
      const card = document.createElement("article");
      card.className = "leaderboard-preview-card";
      card.innerHTML = `
        <div class="leaderboard-preview-head">
          <strong>${item.title}</strong>
          <span>${item.statLabel}</span>
        </div>
        <div class="leaderboard-row compact-row is-current-user">
          <div class="leaderboard-row-left">
            <span class="leaderboard-position">#${item.position}</span>
            <div class="leaderboard-highlight-copy">
              <strong>Your standing</strong>
              <p>${item.title}</p>
            </div>
          </div>
          <strong class="leaderboard-value">
            ${item.valueType === "credits"
              ? Nightfall.formatCredits(item.value)
              : item.valueType === "days"
                ? `${item.value}d`
                : item.value.toLocaleString()}
          </strong>
        </div>
      `;
      elements.leaderboardContainer.appendChild(card);
    });
  }

  function renderAvatarPicker() {
    if (!elements.avatarPicker || !state.payload) {
      return;
    }

    elements.avatarPicker.innerHTML = "";

    (state.payload.avatarCatalog || []).forEach((avatar) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `avatar-picker-button${state.selectedAvatarMode === "preset" && state.selectedAvatarKey === avatar.key ? " is-selected" : ""}`;
      button.innerHTML = `<span class="player-avatar avatar-${avatar.accent} is-compact">${avatar.monogram}</span><strong>${avatar.label}</strong>`;
      button.addEventListener("click", () => {
        state.selectedAvatarMode = "preset";
        state.selectedAvatarKey = avatar.key;
        refreshAvatarDisplays();
        renderAvatarPicker();
      });
      elements.avatarPicker.appendChild(button);
    });
  }

  function renderTitleSelect() {
    if (!elements.titleSelect || !state.payload) {
      return;
    }

    elements.titleSelect.innerHTML = "";

    (state.payload.availableTitles || []).forEach((title) => {
      const option = document.createElement("option");
      option.value = title.key;
      option.textContent = `${title.label}${title.unlocked ? "" : " · Locked"}`;
      option.disabled = !title.unlocked;
      option.selected = state.selectedTitleKey === title.key;
      elements.titleSelect.appendChild(option);
    });
  }

  function renderProfile(payload) {
    state.payload = payload;
    state.selectedAvatarKey = payload.socialProfile?.avatarKey || payload.user.avatarKey;
    state.selectedAvatarMode = payload.socialProfile?.avatarMode || payload.user.avatarMode || "preset";
    state.selectedTitleKey = payload.selectedTitle?.key || payload.user.titleKey;
    state.selectedThemeKey = payload.socialProfile?.themeKey || payload.user.themeKey || "classic-nightfall";
    state.selectedBigWinIntensity = payload.socialProfile?.bigWinIntensity || payload.user.bigWinIntensity || "premium";
    state.selectedAnnouncerEnabled = payload.socialProfile?.announcerEnabled ?? payload.user.announcerEnabled ?? true;
    state.selectedAmbientEnabled = payload.socialProfile?.ambientEnabled ?? payload.user.ambientEnabled ?? true;

    if (elements.avatarUrlInput) {
      elements.avatarUrlInput.value = payload.socialProfile?.avatarUploadOriginalUrl || "";
      renderLinkPreview(elements.avatarUrlInput.value);
    }

    if (state.pendingStatus) {
      setAvatarStatus(state.pendingStatus.message, state.pendingStatus.tone);
      state.pendingStatus = null;
    } else {
      setAvatarStatus(
        payload.socialProfile?.avatarMode === "custom" && payload.socialProfile?.avatarUrl
          ? "Custom avatar stored locally and active across your Nightfall profile."
          : DEFAULT_STATUS
      );
    }

    const identity = activeIdentity();

    Nightfall.renderCurrentUser({
      ...payload.user,
      ...identity,
      titleKey: state.selectedTitleKey
    });

    setText(elements.nameNodes, payload.user.username);
    setText(elements.signatureNodes, payload.signatureStat);
    refreshAvatarDisplays();
    renderAvatarPicker();
    renderTitleSelect();
    renderPresentationSettings();

    if (elements.credits) {
      elements.credits.textContent = Nightfall.formatCredits(payload.user.credits);
    }

    if (elements.rankLabel) {
      elements.rankLabel.textContent = payload.rank.currentRank.label;
    }

    if (elements.rankBadge) {
      elements.rankBadge.textContent = payload.rank.currentRank.label;
    }

    if (elements.rankPoints) {
      elements.rankPoints.textContent = payload.rank.points.toLocaleString();
    }

    if (elements.rankCopy) {
      elements.rankCopy.textContent = payload.rank.nextRank
        ? `${payload.rank.progressNeeded.toLocaleString()} points until ${payload.rank.nextRank.label}.`
        : "Top rank reached. The Black Card stays with you.";
    }

    if (elements.rankNext) {
      elements.rankNext.textContent = payload.rank.nextRank
        ? `Next: ${payload.rank.nextRank.label}`
        : "Top rank reached";
    }

    if (elements.rankProgressCopy) {
      elements.rankProgressCopy.textContent = payload.rank.nextRank
        ? `${payload.rank.progressIntoRank.toLocaleString()} / ${(payload.rank.nextRank.minPoints - payload.rank.currentRank.minPoints).toLocaleString()} inside ${payload.rank.currentRank.label}`
        : "Black Card completed";
    }

    progressBar(elements.rankProgressFill, payload.rank.progressPercent);

    if (elements.totalRounds) {
      elements.totalRounds.textContent = payload.overviewStats.totalRoundsPlayed;
    }

    if (elements.biggestWin) {
      elements.biggestWin.textContent = Nightfall.formatCredits(payload.overviewStats.biggestSingleWin);
    }

    if (elements.loginStreak) {
      elements.loginStreak.textContent = dayLabel(payload.streakSummary.current);
    }

    if (elements.bestStreak) {
      elements.bestStreak.textContent = dayLabel(payload.streakSummary.best);
    }

    if (elements.dailyStreak) {
      elements.dailyStreak.textContent = dayLabel(payload.streakSummary.dailyRewardCurrent);
    }

    if (elements.favoriteGame) {
      elements.favoriteGame.textContent = payload.overviewStats.favoriteGame
        ? Nightfall.gameLabel(payload.overviewStats.favoriteGame)
        : "None yet";
    }

    if (elements.totalBets) {
      elements.totalBets.textContent = payload.overviewStats.totalBetsPlaced;
    }

    if (elements.totalWins) {
      elements.totalWins.textContent = payload.overviewStats.totalWins;
    }

    if (elements.totalLosses) {
      elements.totalLosses.textContent = payload.overviewStats.totalLosses;
    }

    if (elements.totalCreditsWon) {
      elements.totalCreditsWon.textContent = Nightfall.formatCredits(payload.overviewStats.totalCreditsWon);
    }

    if (elements.totalCreditsLost) {
      elements.totalCreditsLost.textContent = Nightfall.formatCredits(payload.overviewStats.totalCreditsLost);
    }

    if (elements.achievementCount) {
      elements.achievementCount.textContent = payload.achievementSummary.unlockedCount;
    }

    if (elements.achievementClaimed) {
      elements.achievementClaimed.textContent = payload.achievementSummary.claimedCount;
    }

    if (elements.nextAchievement) {
      elements.nextAchievement.textContent = payload.achievementSummary.nextUnlock
        ? `${payload.achievementSummary.nextUnlock.title} · ${payload.achievementSummary.nextUnlock.progress}/${payload.achievementSummary.nextUnlock.target}`
        : "All visible achievements unlocked";
    }

    renderGameStats(payload.perGameStats || {});
    renderRewardHistory(payload.rewardHistory || []);
    renderSessionHistory(payload.sessionHistory || []);
    renderLeaderboardHighlights(payload.leaderboardHighlights || []);
  }

  async function loadProfile() {
    const payload = await Nightfall.api("/api/profile");
    renderProfile(payload);
  }

  elements.titleSelect?.addEventListener("change", () => {
    state.selectedTitleKey = elements.titleSelect.value;
    refreshAvatarDisplays();
  });

  elements.saveFlairButton?.addEventListener("click", async () => {
    try {
      elements.saveFlairButton.disabled = true;
      const payload = await Nightfall.api("/api/profile/flair", {
        method: "POST",
        body: {
          avatarKey: state.selectedAvatarMode === "preset" ? state.selectedAvatarKey : null,
          selectedTitleKey: state.selectedTitleKey
        }
      });

      state.pendingStatus = {
        message: payload.message,
        tone: "success"
      };

      Nightfall.showToast(payload.message, "success");
      renderProfile(payload);
    } catch (error) {
      setAvatarStatus(error.message, "error");
      Nightfall.showToast(error.message, "error");
    } finally {
      elements.saveFlairButton.disabled = false;
    }
  });

  elements.avatarUrlInput?.addEventListener("input", () => {
    renderLinkPreview(elements.avatarUrlInput.value);
  });

  elements.avatarPreviewImage?.addEventListener("error", () => {
    elements.avatarPreviewImage.hidden = true;
    elements.avatarPreviewEmpty.hidden = false;
    elements.avatarPreviewEmpty.textContent =
      "This link could not be previewed. You can still try saving if the server can download it.";
  });

  elements.avatarPreviewImage?.addEventListener("load", () => {
    elements.avatarPreviewEmpty.hidden = true;
  });

  elements.avatarUrlButton?.addEventListener("click", async () => {
    const customAvatarUrl = elements.avatarUrlInput?.value.trim() || "";

    if (!customAvatarUrl) {
      setAvatarStatus("Paste an image URL first.", "error");
      Nightfall.showToast("Paste an image URL first.", "error");
      return;
    }

    try {
      elements.avatarUrlButton.disabled = true;
      setAvatarStatus("Downloading avatar and storing it locally...", "neutral");

      const payload = await Nightfall.api("/api/profile/avatar-url", {
        method: "POST",
        body: {
          avatarUrl: customAvatarUrl
        }
      });

      state.pendingStatus = {
        message: payload.message,
        tone: "success"
      };

      Nightfall.showToast(payload.message, "success");
      renderProfile(payload);
    } catch (error) {
      setAvatarStatus(error.message, "error");
      Nightfall.showToast(error.message, "error");
    } finally {
      elements.avatarUrlButton.disabled = false;
    }
  });

  elements.themeSelect?.addEventListener("change", () => {
    state.selectedThemeKey = elements.themeSelect.value;
    renderPresentationSettings();
  });

  elements.bigWinIntensity?.addEventListener("change", () => {
    state.selectedBigWinIntensity = elements.bigWinIntensity.value;
    renderPresentationSettings();
  });

  elements.announcerToggle?.addEventListener("change", () => {
    state.selectedAnnouncerEnabled = elements.announcerToggle.checked;
    renderPresentationSettings();
  });

  elements.ambientToggle?.addEventListener("change", () => {
    state.selectedAmbientEnabled = elements.ambientToggle.checked;
    renderPresentationSettings();
  });

  elements.savePresentationButton?.addEventListener("click", async () => {
    try {
      elements.savePresentationButton.disabled = true;
      setPresentationStatus("Saving your Nightfall presentation profile...", "neutral");

      const payload = await Nightfall.api("/api/profile/presentation", {
        method: "POST",
        body: {
          themeKey: state.selectedThemeKey,
          bigWinIntensity: state.selectedBigWinIntensity,
          announcerEnabled: state.selectedAnnouncerEnabled,
          ambientEnabled: state.selectedAmbientEnabled
        }
      });

      setPresentationStatus(payload.message, "success");
      Nightfall.showToast(payload.message, "success");
      renderProfile(payload);
    } catch (error) {
      setPresentationStatus(error.message, "error");
      Nightfall.showToast(error.message, "error");
    } finally {
      elements.savePresentationButton.disabled = false;
    }
  });

  try {
    await loadProfile();
  } catch (error) {
    setAvatarStatus(error.message || "Unable to load profile.", "error");
    Nightfall.showToast(error.message || "Unable to load profile.", "error");

    if (elements.historyContainer && !elements.historyContainer.childElementCount) {
      renderRecentActivity([]);
    }
  }
});
