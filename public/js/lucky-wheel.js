window.NightfallLuckyWheel = (() => {
  function formatDuration(seconds) {
    const safe = Math.max(0, Math.floor(seconds || 0));
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const remaining = safe % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  }

  function buildSegmentsMarkup(segments = []) {
    if (!segments.length) {
      return "";
    }

    const angle = 360 / segments.length;
    const colorStops = [
      "#8e5a20",
      "#c58c3c",
      "#a02d2b",
      "#165a56",
      "#1f3e63",
      "#7b6122",
      "#b97b2a",
      "#5f2030"
    ];
    const gradient = segments.map((segment, index) => {
      const start = index * angle;
      const end = start + angle;
      return `${colorStops[index % colorStops.length]} ${start}deg ${end}deg`;
    }).join(", ");

    return `
      <div class="lucky-wheel-shell">
        <div class="lucky-wheel-pointer"></div>
        <div class="lucky-wheel-face" data-wheel-face style="background: conic-gradient(${gradient});">
          ${segments.map((segment, index) => `
            <div class="lucky-wheel-segment tone-${segment.tone}" style="--segment-index:${index}; --segment-count:${segments.length};">
              <span>${segment.amount}</span>
            </div>
          `).join("")}
        </div>
      </div>
      <div class="lucky-wheel-legend">
        ${segments.map((segment) => `
          <span class="lucky-wheel-legend-chip tone-${segment.tone}">
            ${segment.label}
          </span>
        `).join("")}
      </div>
    `;
  }

  function mount(container, options = {}) {
    if (!container) {
      return null;
    }

    let state = options.initialState || null;
    let countdownTimer = null;
    let busy = false;
    let rotation = 0;

    container.classList.add("lucky-wheel-widget");
    if (options.compact) {
      container.classList.add("is-compact");
    }

    function render() {
      if (!state) {
        return;
      }

      container.innerHTML = `
        <div class="lucky-wheel-head">
          <div>
            <span class="eyebrow">${options.compact ? "Daily Spin" : "Lucky Wheel"}</span>
            <h3>${options.compact ? "Lucky Wheel" : "House Lucky Wheel"}</h3>
          </div>
          <span class="status-chip ${state.available ? "is-ready" : "is-claimed"}" data-wheel-status>
            ${state.available ? "Spin Ready" : "Spent Today"}
          </span>
        </div>
        <p class="lucky-wheel-copy" data-wheel-copy>
          ${state.available
            ? "One daily spin is ready. Fake credits only."
            : "Today's wheel spin is already recorded. The next UTC reset opens another spin."}
        </p>
        ${buildSegmentsMarkup(state.segmentCatalog || [])}
        <div class="lucky-wheel-result-card">
          <span>Last result</span>
          <strong data-wheel-result>${state.lastReward ? Nightfall.formatCredits(state.lastReward.amount) : "Waiting"}</strong>
          <small data-wheel-countdown>${state.available ? "Spin available now." : `Next spin in ${formatDuration(state.secondsUntilNextSpin)}.`}</small>
        </div>
        <div class="hero-actions lucky-wheel-actions">
          <button class="button-primary" data-wheel-spin type="button" ${state.available ? "" : "disabled"}>
            ${busy ? "Spinning..." : "Spin Lucky Wheel"}
          </button>
          ${options.compact ? '<a class="button-secondary" href="/house-rewards.html">Open House Rewards</a>' : ""}
        </div>
      `;

      const face = container.querySelector("[data-wheel-face]");
      if (face) {
        face.style.transform = `rotate(${rotation}deg)`;
      }

      const spinButton = container.querySelector("[data-wheel-spin]");
      if (spinButton) {
        spinButton.addEventListener("click", spin);
      }
    }

    function startCountdown() {
      if (countdownTimer) {
        window.clearInterval(countdownTimer);
        countdownTimer = null;
      }

      if (!state || state.available) {
        return;
      }

      countdownTimer = window.setInterval(() => {
        const countdown = container.querySelector("[data-wheel-countdown]");
        if (!countdown) {
          return;
        }

        const remaining = Math.max(0, Math.floor((new Date(state.nextSpinAt).getTime() - Date.now()) / 1000));
        countdown.textContent = remaining > 0
          ? `Next spin in ${formatDuration(remaining)}.`
          : "Next spin window is opening.";
      }, 1000);
    }

    function animateToIndex(index, segmentCount) {
      const angle = 360 / Math.max(segmentCount, 1);
      const targetOffset = (360 - ((index * angle) + (angle / 2))) % 360;
      rotation += 1800 + targetOffset;
      const face = container.querySelector("[data-wheel-face]");

      if (face) {
        face.classList.add("is-spinning");
        face.style.transform = `rotate(${rotation}deg)`;
        window.setTimeout(() => face.classList.remove("is-spinning"), 5200);
      }
    }

    async function loadState() {
      state = await Nightfall.api("/api/lucky-wheel/state");
      render();
      startCountdown();
      return state;
    }

    async function spin() {
      if (busy || !state?.available) {
        return;
      }

      busy = true;
      render();
      Nightfall.playUiCue("dashboard-swipe");

      try {
        const payload = await Nightfall.api("/api/lucky-wheel/spin", {
          method: "POST"
        });

        animateToIndex(payload.winningSegmentIndex || 0, state.segmentCatalog?.length || 8);
        Nightfall.renderCurrentUser(payload.user);
        Nightfall.playUiCue("reward-claim");

        if (window.NightfallCelebrations) {
          NightfallCelebrations.celebrateWin({
            amount: payload.reward.amount,
            anchor: container,
            label: `+${Nightfall.formatCredits(payload.reward.amount)}`,
            game: "rewards",
            intensity: payload.reward.amount >= 1500 ? "big" : payload.reward.amount >= 600 ? "medium" : "small"
          });
        }

        window.setTimeout(async () => {
          state = payload.luckyWheel;
          render();
          startCountdown();

          if (typeof options.onReward === "function") {
            options.onReward(payload);
          }
        }, 4300);
      } catch (error) {
        Nightfall.showToast(error.message, "error");
      } finally {
        window.setTimeout(() => {
          busy = false;
          render();
        }, 4300);
      }
    }

    if (state) {
      render();
      startCountdown();
    }

    loadState().catch((error) => {
      container.innerHTML = `<p class="empty-state">${error.message}</p>`;
    });

    return {
      refresh: loadState
    };
  }

  return {
    mount
  };
})();
