document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Loading House Rewards progression data."
  });

  if (!user) {
    return;
  }

  const dailyStatus = document.querySelector("[data-daily-reward-status]");
  const dailyAmount = document.querySelector("[data-daily-reward-amount]");
  const dailyCopy = document.querySelector("[data-daily-reward-copy]");
  const dailyCountdown = document.querySelector("[data-daily-reward-countdown]");
  const claimDailyButton = document.querySelector("[data-claim-daily-reward]");
  const challengeList = document.querySelector("[data-challenge-list]");
  const achievementList = document.querySelector("[data-achievement-list]");
  const streakPanel = document.querySelector("[data-streak-panel]");
  const summaryPanel = document.querySelector("[data-progression-summary]");
  const historyList = document.querySelector("[data-reward-history]");
  const challengeSetLabel = document.querySelector("[data-active-challenge-set]");
  const luckyWheelContainer = document.querySelector("[data-lucky-wheel-widget]");

  let overview = null;
  let countdownTimer = null;
  let luckyWheelWidget = null;

  function rewardAmountFromMessage(message) {
    const match = String(message || "").match(/\+?(\d+)\s+fake credits/i);
    return match ? Number.parseInt(match[1], 10) || 0 : 0;
  }

  function celebrateReward(anchor, message) {
    const amount = rewardAmountFromMessage(message);
    Nightfall.playUiCue("reward-claim");

    if (!window.NightfallCelebrations || amount <= 0) {
      return;
    }

    NightfallCelebrations.celebrateWin({
      amount,
      anchor,
      label: `+${Nightfall.formatCredits(amount)}`,
      game: "rewards"
    });
  }

  function setStatusChip(node, status, text) {
    node.className = "status-chip";
    node.classList.add(`is-${status}`);
    node.textContent = text;
  }

  function progressPercent(progress, target) {
    if (!target) {
      return 0;
    }

    return Math.max(0, Math.min(100, Math.round((progress / target) * 100)));
  }

  function formatDuration(seconds) {
    const safe = Math.max(0, Math.floor(seconds || 0));
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const remaining = safe % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  }

  function renderRank(rank) {
    document.querySelector("[data-rank-badge]").textContent = rank.currentRank.label;
    document.querySelector("[data-rank-points]").textContent = rank.points.toLocaleString();
    document.querySelector("[data-rank-copy]").textContent = rank.nextRank
      ? `${rank.progressNeeded.toLocaleString()} points until ${rank.nextRank.label}.`
      : "Top rank reached. The House notes the Black Card.";
    document.querySelector("[data-rank-next]").textContent = rank.nextRank
      ? `Next: ${rank.nextRank.label}`
      : "Top rank reached";
    document.querySelector("[data-rank-progress-copy]").textContent = rank.nextRank
      ? `${rank.progressIntoRank.toLocaleString()} / ${(rank.nextRank.minPoints - rank.currentRank.minPoints).toLocaleString()} inside ${rank.currentRank.label}`
      : "Black Card completed";
    document.querySelector("[data-rank-progress-fill]").style.width = `${rank.progressPercent}%`;
  }

  function renderDailyReward(data) {
    dailyAmount.textContent = Nightfall.formatCredits(data.amount);

    if (countdownTimer) {
      window.clearInterval(countdownTimer);
      countdownTimer = null;
    }

    if (data.available) {
      setStatusChip(dailyStatus, "ready", "Claim Ready");
      dailyCopy.textContent = "Your daily fake-credit reward is available now.";
      dailyCountdown.textContent = "Claim available now.";
      claimDailyButton.disabled = false;
      claimDailyButton.textContent = "Claim Daily Reward";
      return;
    }

    setStatusChip(dailyStatus, "claimed", "Claimed Today");
    dailyCopy.textContent = "Daily reward already claimed. The next fake-credit drop opens at the next UTC day reset.";
    claimDailyButton.disabled = true;
    claimDailyButton.textContent = "Already Claimed";

    const targetTime = data.nextClaimAt ? new Date(data.nextClaimAt).getTime() : 0;
    const renderCountdown = () => {
      const remaining = Math.max(0, Math.floor((targetTime - Date.now()) / 1000));
      dailyCountdown.textContent = remaining > 0
        ? `Next claim window in ${formatDuration(remaining)}.`
        : "Next claim window is opening.";
    };

    renderCountdown();
    countdownTimer = window.setInterval(renderCountdown, 1000);
  }

  function renderChallenges(challenges) {
    challengeList.innerHTML = "";

    if (!challenges.length) {
      challengeList.innerHTML = '<p class="rewards-empty">No daily challenges available.</p>';
      return;
    }

    challenges.forEach((challenge) => {
      const card = document.createElement("article");
      card.className = "challenge-card";

      const chipState = challenge.claimed
        ? { key: "claimed", label: "Claimed" }
        : challenge.completed
          ? { key: "completed", label: "Completed" }
          : { key: "locked", label: "In Progress" };

      card.innerHTML = `
        <div class="challenge-top">
          <div class="challenge-copy">
            <h3>${challenge.title}</h3>
            <p>${challenge.description}</p>
            ${challenge.gameType && challenge.gameType !== "all" ? `<span class="mode-chip mode-${challenge.gameType}">${Nightfall.gameLabel(challenge.gameType)}</span>` : ""}
          </div>
          <span class="status-chip is-${chipState.key}">${chipState.label}</span>
        </div>
        <div class="challenge-meta">
          <span>Reward: ${Nightfall.formatCredits(challenge.reward)}</span>
          <span>Progress: ${challenge.progress} / ${challenge.target}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width: ${progressPercent(challenge.progress, challenge.target)}%"></div>
        </div>
        <div class="challenge-foot">
          <small>Daily reset applies. Fake credits only.</small>
          <button class="button-secondary" data-claim-challenge="${challenge.id}" ${challenge.completed && !challenge.claimed ? "" : "disabled"}>
            ${challenge.claimed ? "Claimed" : challenge.completed ? "Claim Reward" : "Not Ready"}
          </button>
        </div>
      `;

      challengeList.appendChild(card);
    });
  }

  function renderAchievements(achievements) {
    achievementList.innerHTML = "";

    if (!achievements.length) {
      achievementList.innerHTML = '<p class="rewards-empty">No achievements configured.</p>';
      return;
    }

    achievements.forEach((achievement) => {
      const card = document.createElement("article");
      const stateClass = achievement.claimed
        ? "is-claimed"
        : achievement.unlocked
          ? "is-unlocked"
          : "is-locked";
      const chipState = achievement.claimed
        ? { key: "claimed", label: "Claimed" }
        : achievement.unlocked
          ? { key: "unlocked", label: "Unlocked" }
          : { key: "locked", label: "Locked" };

      card.className = `achievement-card ${stateClass}`;
      card.innerHTML = `
        <div class="achievement-top">
          <div class="achievement-copy">
            <h3>${achievement.title}</h3>
            <p>${achievement.description}</p>
            <span class="mode-chip">${achievement.category}</span>
          </div>
          <span class="status-chip is-${chipState.key}">${chipState.label}</span>
        </div>
        <div class="achievement-meta">
          <span>Reward: ${Nightfall.formatCredits(achievement.reward)}</span>
          <span>Progress: ${achievement.progress} / ${achievement.target}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width: ${progressPercent(achievement.progress, achievement.target)}%"></div>
        </div>
        <div class="achievement-foot">
          <small>${achievement.gameType !== "all" ? `${Nightfall.gameLabel(achievement.gameType)} milestone` : "Casino-wide milestone"}</small>
          <button class="button-secondary" data-claim-achievement="${achievement.id}" ${achievement.unlocked && !achievement.claimed ? "" : "disabled"}>
            ${achievement.claimed ? "Claimed" : achievement.unlocked ? "Claim Reward" : "Locked"}
          </button>
        </div>
      `;

      achievementList.appendChild(card);
    });
  }

  function renderStreak(streak) {
    streakPanel.innerHTML = `
      <div class="streak-grid">
        <article class="streak-tile">
          <span>Current Login Streak</span>
          <strong>${streak.current} day${streak.current === 1 ? "" : "s"}</strong>
        </article>
        <article class="streak-tile">
          <span>Best Login Streak</span>
          <strong>${streak.best} day${streak.best === 1 ? "" : "s"}</strong>
        </article>
        <article class="streak-tile">
          <span>Daily Reward Streak</span>
          <strong>${streak.dailyRewardCurrent} day${streak.dailyRewardCurrent === 1 ? "" : "s"}</strong>
        </article>
        <article class="streak-tile">
          <span>Best Reward Streak</span>
          <strong>${streak.dailyRewardBest} day${streak.dailyRewardBest === 1 ? "" : "s"}</strong>
        </article>
      </div>
      <div class="streak-row">
        <small>Next streak milestone at ${streak.nextRewardAt} days.</small>
        <strong>${Nightfall.formatCredits(streak.nextRewardAmount)} preview reward</strong>
      </div>
    `;
  }

  function renderSummary(summary = {}) {
    summaryPanel.innerHTML = `
      <div class="baccarat-summary-grid">
        <article class="streak-tile">
          <span>Total Rewards Earned</span>
          <strong>${Nightfall.formatCredits(summary.totalRewardsEarned || 0)}</strong>
          <small>Claimed from House Rewards and achievement rewards.</small>
        </article>
        <article class="streak-tile">
          <span>Public Room Joins</span>
          <strong>${summary.publicRoomJoins || 0}</strong>
          <small>Tracked room participation across the floor.</small>
        </article>
        <article class="streak-tile">
          <span>Private Room Joins</span>
          <strong>${summary.privateRoomJoins || 0}</strong>
          <small>Invite-only rooms joined with codes.</small>
        </article>
        <article class="streak-tile">
          <span>High Tier Rooms</span>
          <strong>${summary.highTierRoomJoins || 0}</strong>
          <small>High Roller, Elite, VIP Blackroom, and Million Room visits.</small>
        </article>
      </div>
      <p class="rewards-footnote">All rank, reward, and progression systems in Nightfall Casino are fake-credit only and built for this school project.</p>
    `;
  }

  function renderHistory(items) {
    historyList.innerHTML = "";

    if (!items.length) {
      historyList.innerHTML = '<p class="rewards-empty">No reward claims yet.</p>';
      return;
    }

    items.forEach((item) => {
      const node = document.createElement("article");
      node.className = "history-item";

      const prettyDate = new Date(item.createdAt).toLocaleString();
      node.innerHTML = `
        <div class="history-row">
          <strong>${item.title}</strong>
          <span>${Nightfall.formatCredits(item.amount)}</span>
        </div>
        <p>${item.rewardType.replace(/_/g, " ")}${item.meta?.gameType && item.meta.gameType !== "all" ? ` · ${Nightfall.gameLabel(item.meta.gameType)}` : ""} · ${prettyDate}</p>
      `;

      historyList.appendChild(node);
    });
  }

  function renderAll(payload) {
    overview = payload;
    Nightfall.renderCurrentUser(payload.user);
    renderRank(payload.rank);
    renderDailyReward(payload.dailyReward);
    renderChallenges(payload.dailyChallenges || []);
    renderAchievements(payload.achievements || []);
    renderStreak(payload.streak || {
      current: 0,
      best: 0,
      dailyRewardCurrent: 0,
      dailyRewardBest: 0,
      nextRewardAt: 3,
      nextRewardAmount: 120
    });
    renderSummary(payload.progressionSummary || {});
    renderHistory(payload.rewardHistory || []);

    if (challengeSetLabel) {
      challengeSetLabel.textContent = `Rotating set for ${payload.activeChallengeSet.day} · ${payload.activeChallengeSet.count} live objectives.`;
    }

    if (luckyWheelContainer && window.NightfallLuckyWheel) {
      if (!luckyWheelWidget) {
        luckyWheelWidget = NightfallLuckyWheel.mount(luckyWheelContainer, {
          initialState: payload.luckyWheel,
          onReward: loadOverview
        });
      }
    }
  }

  async function loadOverview() {
    const payload = await Nightfall.api("/api/rewards/overview");
    renderAll(payload);
  }

  claimDailyButton.addEventListener("click", async () => {
    try {
      claimDailyButton.disabled = true;
      const payload = await Nightfall.api("/api/rewards/daily-reward", {
        method: "POST"
      });
      celebrateReward(claimDailyButton, payload.message);
      Nightfall.showToast(payload.message, "success");
      renderAll(payload);
    } catch (error) {
      Nightfall.showToast(error.message, "error");
      claimDailyButton.disabled = false;
    }
  });

  challengeList.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-claim-challenge]");

    if (!button || button.disabled) {
      return;
    }

    try {
      button.disabled = true;
      const payload = await Nightfall.api(`/api/rewards/challenges/${encodeURIComponent(button.getAttribute("data-claim-challenge"))}/claim`, {
        method: "POST"
      });
      celebrateReward(button, payload.message);
      Nightfall.showToast(payload.message, "success");
      renderAll(payload);
    } catch (error) {
      Nightfall.showToast(error.message, "error");
      button.disabled = false;
    }
  });

  achievementList.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-claim-achievement]");

    if (!button || button.disabled) {
      return;
    }

    try {
      button.disabled = true;
      const payload = await Nightfall.api(`/api/rewards/achievements/${encodeURIComponent(button.getAttribute("data-claim-achievement"))}/claim`, {
        method: "POST"
      });
      celebrateReward(button, payload.message);
      Nightfall.showToast(payload.message, "success");
      renderAll(payload);
    } catch (error) {
      Nightfall.showToast(error.message, "error");
      button.disabled = false;
    }
  });

  try {
    await loadOverview();
  } catch (error) {
    Nightfall.showToast(error.message, "error");
  }
});
