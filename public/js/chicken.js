document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Lighting the crossing."
  });

  if (!user) {
    return;
  }

  const amountInput = document.querySelector("[data-chicken-amount]");
  const primaryButton = document.querySelector("[data-chicken-primary]");
  const secondaryButton = document.querySelector("[data-chicken-secondary]");
  const modeButtons = Array.from(document.querySelectorAll("[data-chicken-view]"));
  const modifierButtons = Array.from(document.querySelectorAll("[data-chicken-modifier]"));
  const difficultyButtons = Array.from(document.querySelectorAll("[data-chicken-difficulty]"));
  const difficultyCopyNode = document.querySelector("[data-chicken-difficulty-copy]");
  const autoPanel = document.querySelector("[data-chicken-auto-panel]");
  const autoRoundsInput = document.querySelector("[data-chicken-auto-rounds]");
  const autoJumpsInput = document.querySelector("[data-chicken-auto-jumps]");
  const onWinInput = document.querySelector("[data-chicken-on-win]");
  const onLossInput = document.querySelector("[data-chicken-on-loss]");
  const stopProfitInput = document.querySelector("[data-chicken-stop-profit]");
  const stopLossInput = document.querySelector("[data-chicken-stop-loss]");
  const resetWinInput = document.querySelector("[data-chicken-reset-win]");
  const resetLossInput = document.querySelector("[data-chicken-reset-loss]");
  const netWinNode = document.querySelector("[data-chicken-net-win]");
  const sidebarNoteNode = document.querySelector("[data-chicken-sidebar-note]");
  const livePlayersNode = document.querySelector("[data-chicken-live-players]");
  const totalInPlayNode = document.querySelector("[data-chicken-total-in-play]");
  const recentBestNode = document.querySelector("[data-chicken-recent-best]");
  const runsTodayNode = document.querySelector("[data-chicken-runs-today]");
  const phaseNode = document.querySelector("[data-chicken-phase]");
  const statusNode = document.querySelector("[data-chicken-status]");
  const currentMultiplierNode = document.querySelector("[data-chicken-current-multiplier]");
  const nextMultiplierNode = document.querySelector("[data-chicken-next-multiplier]");
  const currentPayoutNode = document.querySelector("[data-chicken-current-payout]");
  const progressNode = document.querySelector("[data-chicken-progress]");
  const runTitleNode = document.querySelector("[data-chicken-run-title]");
  const runCopyNode = document.querySelector("[data-chicken-run-copy]");
  const yourWagerNode = document.querySelector("[data-chicken-your-wager]");
  const yourDifficultyNode = document.querySelector("[data-chicken-your-difficulty]");
  const yourCollectNode = document.querySelector("[data-chicken-your-collect]");
  const boardNode = document.querySelector("[data-chicken-board]");
  const historyNode = document.querySelector("[data-chicken-history]");
  const feedNode = document.querySelector("[data-chicken-feed]");
  const sessionCopyNode = document.querySelector("[data-chicken-session-copy]");
  const sessionChipsNode = document.querySelector("[data-chicken-session-chips]");
  const stageCardNode = document.querySelector(".chicken-playfield-card");

  const modalSelector = "#chicken-help-modal";

  const previewDifficultyProfiles = {
    easy: {
      label: "Easy",
      volatility: "Safer climb, slower multiplier growth.",
      baseSurvival: 0.86,
      survivalDecay: 0.03,
      minSurvival: 0.58,
      growth: 1.22,
      hazards: 2
    },
    medium: {
      label: "Medium",
      volatility: "Balanced pace with a sharper mid-road turn.",
      baseSurvival: 0.78,
      survivalDecay: 0.045,
      minSurvival: 0.42,
      growth: 1.3,
      hazards: 3
    },
    hard: {
      label: "Hard",
      volatility: "Riskier lanes with faster upside and thinner margins.",
      baseSurvival: 0.69,
      survivalDecay: 0.055,
      minSurvival: 0.28,
      growth: 1.42,
      hazards: 4
    },
    expert: {
      label: "Expert",
      volatility: "Highest volatility, strongest jumps, and brutal late-road pressure.",
      baseSurvival: 0.61,
      survivalDecay: 0.065,
      minSurvival: 0.14,
      growth: 1.56,
      hazards: 5
    }
  };

  let config = null;
  let state = null;
  let selectedMode = "manual";
  let selectedDifficulty = "medium";
  let isBusy = false;
  let autoTimerId = null;
  let autoState = null;
  let sessionNet = 0;
  let lastResolvedRoundId = null;

  function roundTo(value, digits = 2) {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
  }

  function clearAutoTimer() {
    if (autoTimerId) {
      window.clearTimeout(autoTimerId);
      autoTimerId = null;
    }
  }

  function queueAutoTick(delay = 600) {
    clearAutoTimer();

    if (!autoState?.running) {
      return;
    }

    autoTimerId = window.setTimeout(runAutoCycle, delay);
  }

  function formatMultiplier(value, fallback = "--") {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric > 0 ? `${numeric.toFixed(2)}x` : fallback;
  }

  function formatPercent(value, fallback = "--") {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric > 0 ? `${Math.round(numeric * 100)}%` : fallback;
  }

  function previewAmount() {
    const parsed = Number.parseInt(amountInput?.value || "", 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
  }

  function currentAmountForStart() {
    const parsed = Number.parseInt(amountInput?.value || "", 10);
    const min = config?.minBet || 25;
    const max = config?.maxBet || 500;

    if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
      throw new Error(`Choose a fake-credit wager between ${min} and ${max}.`);
    }

    return parsed;
  }

  function clampPlayableAmount(value) {
    const min = config?.minBet || 25;
    const max = config?.maxBet || 500;
    const numeric = Number(value);

    if (!Number.isFinite(numeric) || numeric <= 0) {
      return min;
    }

    return Math.min(max, Math.max(min, Math.round(numeric)));
  }

  function currentDifficultyProfile() {
    return previewDifficultyProfiles[selectedDifficulty] || previewDifficultyProfiles.medium;
  }

  function currentDifficultyLabel() {
    return currentDifficultyProfile().label;
  }

  function activeRound() {
    return state?.activeRound || null;
  }

  function floorStats() {
    return state?.floorStats || {
      activePlayers: 0,
      totalInPlay: 0,
      runsToday: 0,
      recentBest: null,
      recentRuns: []
    };
  }

  function buildPreviewLanes(difficulty = selectedDifficulty) {
    const profile = previewDifficultyProfiles[difficulty] || previewDifficultyProfiles.medium;
    const laneCount = config?.laneCount || 8;

    return Array.from({ length: laneCount }, (_, index) => {
      const laneNumber = index + 1;
      const survivalChance = roundTo(
        Math.max(profile.minSurvival, profile.baseSurvival - (profile.survivalDecay * index)),
        2
      );

      return {
        index: laneNumber,
        multiplier: roundTo(profile.growth ** laneNumber, 2),
        survivalChance,
        hazardCount: Math.min(5, profile.hazards + Math.floor(index / 2)),
        hazardSeed: 1300 + (laneNumber * 911),
        pace: roundTo(2.8 + (laneNumber * 0.18) + (profile.hazards * 0.12), 2)
      };
    });
  }

  function displayedRun() {
    return activeRound() || state?.lastResult || null;
  }

  function displayedLanes() {
    return displayedRun()?.lanes || buildPreviewLanes();
  }

  function displayedCurrentLane() {
    if (activeRound()) {
      return Number(activeRound().currentLane || 0);
    }

    return Number(state?.lastResult?.currentLane || 0);
  }

  function displayedCurrentMultiplier() {
    const round = activeRound();

    if (round) {
      return Number(round.currentMultiplier || 1);
    }

    if (state?.lastResult) {
      return Number(state.lastResult.currentMultiplier || 1);
    }

    return 1;
  }

  function displayedNextMultiplier() {
    const round = activeRound();

    if (round) {
      return Number(round.nextMultiplier || round.currentMultiplier || 1);
    }

    const lanes = displayedLanes();
    const currentLane = displayedCurrentLane();
    return Number(lanes[currentLane]?.multiplier || 0);
  }

  function displayedProjectedPayout() {
    const amount = Number(activeRound()?.amount || previewAmount() || config?.defaultBet || 100);
    const multiplier = displayedCurrentMultiplier();

    if (!activeRound() && !state?.lastResult && amount <= 0) {
      return 0;
    }

    if (activeRound()) {
      return Number(activeRound().currentPayout || 0);
    }

    if (state?.lastResult) {
      return Number(state.lastResult.payout || 0);
    }

    return Math.floor(amount * multiplier);
  }

  function netGainPreview() {
    const active = activeRound();
    const amount = Number(active?.amount || previewAmount() || 0);

    if (!amount) {
      return 0;
    }

    return displayedProjectedPayout() - amount;
  }

  function currentTargetJumps() {
    const parsed = Number.parseInt(autoJumpsInput?.value || "", 10);
    const max = config?.laneCount || 8;

    if (!Number.isInteger(parsed)) {
      return Math.min(3, max);
    }

    return Math.min(max, Math.max(1, parsed));
  }

  function currentAutoRounds() {
    const parsed = Number.parseInt(autoRoundsInput?.value || "", 10);
    return Number.isInteger(parsed) ? Math.min(999, Math.max(1, parsed)) : 10;
  }

  function percentInputValue(input) {
    const parsed = Number.parseFloat(input?.value || "");
    return Number.isFinite(parsed) ? Math.min(1000, Math.max(-100, parsed)) : 0;
  }

  function stopThresholdValue(input) {
    const parsed = Number.parseInt(input?.value || "", 10);
    return Number.isInteger(parsed) ? Math.max(0, parsed) : 0;
  }

  function autoProgressLabel() {
    if (!autoState?.running) {
      return "Auto room stands by when you want repeated crossings.";
    }

    return `${autoState.remaining} auto runs left · target ${autoState.targetJumps} lanes`;
  }

  function phaseCopy() {
    const result = state?.lastResult;

    if (activeRound()) {
      return activeRound().canCashout
        ? "Run live"
        : "Crossing now";
    }

    if (result?.state === "lose") {
      return "Road locked";
    }

    if (result?.cashout) {
      return "Collect locked";
    }

    if (result?.clearedRoad) {
      return "Road cleared";
    }

    if (autoState?.running) {
      return "Auto crossing";
    }

    return "Ready to run";
  }

  function statusCopy() {
    const round = activeRound();
    const result = state?.lastResult;

    if (round) {
      if (round.canCashout) {
        return `Safe lane cleared. ${formatMultiplier(round.currentMultiplier)} is live, and lane ${round.currentLane + 1} is waiting under ${formatPercent(round.nextSurvivalChance)} cover.`;
      }

      return "The first lane is dark and open. Take the first step when you trust the floor.";
    }

    if (result?.state === "lose") {
      return `The road turned at lane ${result.hitLane}. Reset the wager and pace the next run with more room to breathe.`;
    }

    if (result?.cashout) {
      return `Collect locked at ${formatMultiplier(result.currentMultiplier)}. The floor settles with ${Nightfall.formatCredits(result.payout || 0)} in hand.`;
    }

    if (result?.clearedRoad) {
      return `All lanes cleared at ${formatMultiplier(result.currentMultiplier)}. The crossing paid ${Nightfall.formatCredits(result.payout || 0)}.`;
    }

    if (autoState?.running) {
      return "Manual or Auto. Same risk. Different rhythm.";
    }

    return "Set your wager, pick the lane pressure, and guide the runner across the floor.";
  }

  function runTitleCopy() {
    const round = activeRound();
    const result = state?.lastResult;

    if (round) {
      if (round.canCashout) {
        return `Lane ${round.currentLane} cleared at ${formatMultiplier(round.currentMultiplier)}.`;
      }

      return "Guide the runner across the floor.";
    }

    if (result?.state === "lose") {
      return "The road closed before the collect.";
    }

    if (result?.cashout) {
      return "Collect landed before the lane turned.";
    }

    if (result?.clearedRoad) {
      return "Full crossing complete.";
    }

    return "Guide the runner across the floor.";
  }

  function runBodyCopy() {
    const round = activeRound();
    const result = state?.lastResult;

    if (round) {
      if (round.canCashout) {
        return `Collect now for ${Nightfall.formatCredits(round.currentPayout || 0)} or take the next lane for ${formatMultiplier(round.nextMultiplier)} if the road stays open.`;
      }

      return "Start pad is hot. Once the first lane clears, collect becomes live.";
    }

    if (result?.state === "lose") {
      return "The run ended with no payout. The board resets immediately if you want another try under the same difficulty.";
    }

    if (result?.cashout) {
      return "You locked the payout before the next lane could turn. The board is ready for a fresh run.";
    }

    if (result?.clearedRoad) {
      return "Every lane paid clean. The road is reset and ready for the next high-pressure crossing.";
    }

    return "Collect after any safe lane or keep pressing into the darker part of the road.";
  }

  function boardStateName() {
    const round = activeRound();
    const result = state?.lastResult;

    if (round) {
      return "live";
    }

    if (result?.state === "lose") {
      return "lose";
    }

    if (result?.state === "win" && result?.cashout) {
      return "cashout";
    }

    if (result?.state === "win") {
      return "win";
    }

    return "idle";
  }

  function syncPayload(payload) {
    config = payload.config || config;
    state = payload;

    if (payload.user) {
      Nightfall.renderCurrentUser(payload.user);
    }

    if (payload.result && payload.result.id !== lastResolvedRoundId) {
      consumeResolvedResult(payload.result);
      lastResolvedRoundId = payload.result.id;
    }
  }

  function adjustAmountWithPercent(amount, percent) {
    const next = amount + Math.round(amount * (percent / 100));
    return clampPlayableAmount(next);
  }

  function stopAuto(message, type = "info") {
    clearAutoTimer();

    if (!autoState?.running) {
      return;
    }

    autoState.running = false;

    if (message) {
      Nightfall.showToast(message, type);
    }

    renderAll();
  }

  function consumeResolvedResult(result) {
    sessionNet += Number(result.net || 0);

    if (result.state === "win") {
      Nightfall.playUiCue("ui-confirm");

      if (stageCardNode && typeof window.NightfallCelebrations?.celebrateWin === "function" && Number(result.payout || 0) > 0) {
        window.NightfallCelebrations.celebrateWin({
          amount: result.payout,
          anchor: stageCardNode,
          label: `+${Number(result.payout || 0).toLocaleString()} cr`,
          game: "table"
        });
      }
    } else {
      Nightfall.playUiCue("ui-error");
    }

    if (!autoState?.running) {
      return;
    }

    autoState.remaining = Math.max(0, autoState.remaining - 1);

    if (result.state === "win") {
      autoState.currentAmount = autoState.resetOnWin
        ? autoState.baseAmount
        : adjustAmountWithPercent(autoState.currentAmount, autoState.onWin);
    } else {
      autoState.currentAmount = autoState.resetOnLoss
        ? autoState.baseAmount
        : adjustAmountWithPercent(autoState.currentAmount, autoState.onLoss);
    }

    const profitDelta = sessionNet - autoState.startedNet;
    const lossDelta = autoState.startedNet - sessionNet;

    if (autoState.stopProfit > 0 && profitDelta >= autoState.stopProfit) {
      stopAuto("Auto run stopped on profit target.");
      return;
    }

    if (autoState.stopLoss > 0 && lossDelta >= autoState.stopLoss) {
      stopAuto("Auto run stopped on loss limit.", "error");
      return;
    }

    if (autoState.remaining <= 0) {
      stopAuto("Auto run finished.");
      return;
    }
  }

  async function request(path, options = {}) {
    isBusy = true;
    renderControls();

    try {
      const payload = await Nightfall.api(path, options);
      syncPayload(payload);

      if (payload.message) {
        Nightfall.showToast(payload.message, "info");
      }

      return payload;
    } catch (error) {
      Nightfall.showToast(error.message || "Chicken room request failed.", "error");
      throw error;
    } finally {
      isBusy = false;
      renderAll();
    }
  }

  async function fetchState() {
    const payload = await Nightfall.api("/api/chicken/state");
    syncPayload(payload);
  }

  async function startRun(options = {}) {
    const amount = options.amount ?? currentAmountForStart();
    const difficulty = options.difficulty || selectedDifficulty;
    return request("/api/chicken/start", {
      method: "POST",
      body: {
        amount,
        difficulty
      }
    });
  }

  async function stepRun() {
    return request("/api/chicken/step", {
      method: "POST"
    });
  }

  async function cashoutRun() {
    return request("/api/chicken/cashout", {
      method: "POST"
    });
  }

  function primaryLabel() {
    if (selectedMode === "auto") {
      return autoState?.running ? "Stop Auto" : "Start Auto";
    }

    return activeRound() ? "Next Step" : "Start Run";
  }

  function secondaryLabel() {
    if (activeRound()?.canCashout) {
      return "Collect";
    }

    return "How Chicken Works";
  }

  function renderControls() {
    const round = activeRound();
    const autoRunning = Boolean(autoState?.running);
    const lockSetup = Boolean(round) || autoRunning || isBusy;

    modeButtons.forEach((button) => {
      const isActive = button.getAttribute("data-chicken-view") === selectedMode;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
      button.disabled = Boolean(round) || isBusy;
    });

    difficultyButtons.forEach((button) => {
      const isActive = button.getAttribute("data-chicken-difficulty") === selectedDifficulty;
      button.classList.toggle("is-active", isActive);
      button.disabled = lockSetup;
    });

    modifierButtons.forEach((button) => {
      button.disabled = lockSetup;
    });

    if (amountInput) {
      amountInput.disabled = lockSetup;
    }

    if (autoPanel) {
      autoPanel.hidden = selectedMode !== "auto";
    }

    [
      autoRoundsInput,
      autoJumpsInput,
      onWinInput,
      onLossInput,
      stopProfitInput,
      stopLossInput,
      resetWinInput,
      resetLossInput
    ].forEach((node) => {
      if (node) {
        node.disabled = autoRunning || isBusy;
      }
    });

    if (primaryButton) {
      primaryButton.textContent = primaryLabel();
      primaryButton.disabled = isBusy;
    }

    if (secondaryButton) {
      secondaryButton.textContent = secondaryLabel();
      secondaryButton.disabled = isBusy || (!activeRound()?.canCashout && secondaryLabel() !== "How Chicken Works");
    }
  }

  function renderStats() {
    const round = activeRound();
    const stats = floorStats();
    const currentMultiplier = displayedCurrentMultiplier();
    const nextMultiplier = displayedNextMultiplier();
    const payout = displayedProjectedPayout();
    const difficultyLabel = round?.difficultyLabel || state?.lastResult?.difficultyLabel || currentDifficultyLabel();
    const progressLabel = round
      ? (round.currentLane > 0 ? `Lane ${round.currentLane} of ${round.laneCount}` : "Start pad")
      : state?.lastResult
        ? state.lastResult.state === "lose"
          ? `Hit at lane ${state.lastResult.hitLane || state.lastResult.currentLane || 1}`
          : `${state.lastResult.currentLane || 0} safe lanes`
        : "Start pad";

    phaseNode.textContent = phaseCopy();
    statusNode.textContent = statusCopy();
    currentMultiplierNode.textContent = formatMultiplier(currentMultiplier);
    nextMultiplierNode.textContent = formatMultiplier(nextMultiplier, round || state?.lastResult ? "--" : formatMultiplier(displayedLanes()[0]?.multiplier || 1));
    currentPayoutNode.textContent = payout > 0 ? Nightfall.formatCredits(payout) : "0 cr";
    progressNode.textContent = progressLabel;
    runTitleNode.textContent = runTitleCopy();
    runCopyNode.textContent = runBodyCopy();
    yourWagerNode.textContent = Nightfall.formatCredits(Number(round?.amount || state?.lastResult?.amount || previewAmount() || 0));
    yourDifficultyNode.textContent = difficultyLabel;
    yourCollectNode.textContent = payout > 0 ? Nightfall.formatCredits(payout) : "0 cr";
    netWinNode.textContent = Nightfall.formatCredits(Math.max(0, netGainPreview()));
    sidebarNoteNode.textContent = activeRound()?.canCashout
      ? "Collect is live. One more lane pays more, but the road is thinner now."
      : autoProgressLabel();
    livePlayersNode.textContent = String(stats.activePlayers || 0);
    totalInPlayNode.textContent = Nightfall.formatCredits(stats.totalInPlay || 0);
    recentBestNode.textContent = stats.recentBest ? formatMultiplier(stats.recentBest) : "--";
    runsTodayNode.textContent = String(stats.runsToday || 0);
    difficultyCopyNode.textContent = currentDifficultyProfile().volatility;

    if (stageCardNode) {
      stageCardNode.setAttribute("data-chicken-state", boardStateName());
    }
  }

  function createHazards(lane) {
    const track = document.createElement("div");
    track.className = "chicken-hazard-track";

    for (let index = 0; index < (lane.hazardCount || 0); index += 1) {
      const hazard = document.createElement("span");
      const offset = ((lane.hazardSeed || 0) + (index * 131)) % 1000;
      hazard.className = "chicken-hazard";
      hazard.style.left = `${16 + ((offset % 26))}%`;
      hazard.style.right = `${18 + ((offset % 18))}%`;
      hazard.style.top = `${6 + ((offset % 74))}%`;
      hazard.style.setProperty("--hazard-duration", `${Math.max(2.2, Number(lane.pace || 3.2) + (index * 0.18))}s`);
      hazard.style.setProperty("--hazard-delay", `-${roundTo((offset % 20) / 5, 2)}s`);
      track.append(hazard);
    }

    return track;
  }

  function renderBoard() {
    if (!boardNode) {
      return;
    }

    const lanes = displayedLanes();
    const round = activeRound();
    const result = state?.lastResult;
    const currentLane = displayedCurrentLane();
    const runnerLane = round
      ? currentLane
      : result?.state === "lose"
        ? Number(result.hitLane || currentLane)
        : currentLane;

    boardNode.innerHTML = "";

    const startTile = document.createElement("article");
    startTile.className = [
      "chicken-board-tile",
      "is-start",
      runnerLane === 0 ? "is-next" : "",
      currentLane > 0 ? "is-cleared" : ""
    ].filter(Boolean).join(" ");
    startTile.innerHTML = `
      <div class="chicken-board-tile-head">
        <span>Start pad</span>
        <strong>1.00x</strong>
        <small>Queue the run and cross when the floor looks clean.</small>
      </div>
      <div class="chicken-road-surface">
        <div class="chicken-road-divider"></div>
      </div>
      <div class="chicken-board-tile-foot">
        <small>Room mood</small>
        <strong>${currentDifficultyLabel()}</strong>
      </div>
    `;

    if (runnerLane === 0) {
      const runner = document.createElement("div");
      runner.className = "chicken-runner";
      startTile.querySelector(".chicken-road-surface")?.append(runner);
    }

    boardNode.append(startTile);

    lanes.forEach((lane) => {
      const isCleared = lane.index <= currentLane;
      const isNext = round ? lane.index === (currentLane + 1) : !result && lane.index === 1;
      const isHit = result?.state === "lose" && lane.index === Number(result.hitLane || 0);
      const isCollected = result?.state === "win" && lane.index === Number(result.currentLane || 0);
      const tile = document.createElement("article");
      tile.className = [
        "chicken-board-tile",
        isCleared ? "is-cleared" : "",
        isNext ? "is-next" : "",
        isHit ? "is-hit" : "",
        isCollected ? "is-collected" : ""
      ].filter(Boolean).join(" ");

      tile.innerHTML = `
        <div class="chicken-board-tile-head">
          <span>${lane.index === 1 ? "Lane one" : `Lane ${lane.index}`}</span>
          <strong>${formatMultiplier(lane.multiplier)}</strong>
          <small>${isHit ? "This lane closed the run." : `${formatPercent(lane.survivalChance)} cover · ${lane.hazardCount} hazards`}</small>
        </div>
        <div class="chicken-road-surface">
          <div class="chicken-road-divider"></div>
        </div>
        <div class="chicken-board-tile-foot">
          <small>${isCleared ? "Collected value" : "If cleared"}</small>
          <strong>${Nightfall.formatCredits(Math.floor((Number(round?.amount || result?.amount || previewAmount() || config?.defaultBet || 100)) * Number(lane.multiplier || 1)))}</strong>
        </div>
      `;

      const surface = tile.querySelector(".chicken-road-surface");

      if (surface) {
        surface.append(createHazards(lane));

        if (runnerLane === lane.index) {
          const runner = document.createElement("div");
          runner.className = `chicken-runner${isHit ? " is-hit" : isCollected ? " is-collected" : ""}`;
          surface.append(runner);
        }
      }

      boardNode.append(tile);
    });
  }

  function renderHistory() {
    if (!historyNode) {
      return;
    }

    historyNode.innerHTML = "";

    const recentRuns = floorStats().recentRuns || [];

    if (!recentRuns.length) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chicken-history-chip is-current";
      chip.textContent = "--";
      historyNode.append(chip);
      return;
    }

    recentRuns.slice(0, 8).forEach((entry, index) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `chicken-history-chip${index === 0 ? " is-current" : ""}`;
      chip.textContent = formatMultiplier(entry.multiplier);
      chip.addEventListener("click", () => {
        Nightfall.showToast(
          entry.outcome === "lose"
            ? `A run burned at ${formatMultiplier(entry.multiplier)}.`
            : `A run collected at ${formatMultiplier(entry.multiplier)}.`,
          "info"
        );
      });
      historyNode.append(chip);
    });
  }

  function renderFeed() {
    if (!feedNode) {
      return;
    }

    feedNode.innerHTML = "";

    const recent = Array.isArray(state?.history) ? state.history.slice(0, 6) : [];

    if (!recent.length) {
      const item = document.createElement("article");
      item.className = "chicken-feed-item";
      item.innerHTML = `
        <span>Floor feed</span>
        <strong>No settled runs yet.</strong>
      `;
      feedNode.append(item);
      return;
    }

    recent.forEach((entry) => {
      const resultLabel = entry.outcome === "win" ? "Collected" : "Burned";
      const multiplier = Number(
        entry.multiplier
        || entry.currentMultiplier
        || entry.resolvedPayload?.multiplier
        || entry.resolvedPayload?.currentMultiplier
        || 1
      );
      const item = document.createElement("article");
      item.className = "chicken-feed-item";
      item.innerHTML = `
        <span>${resultLabel}</span>
        <strong>${Nightfall.formatCredits(entry.amount || 0)} · ${formatMultiplier(multiplier)}</strong>
        <small>${new Date(entry.createdAt || Date.now()).toLocaleTimeString()}</small>
      `;
      feedNode.append(item);
    });
  }

  function renderSession() {
    if (!sessionCopyNode || !sessionChipsNode) {
      return;
    }

    sessionCopyNode.textContent = selectedMode === "auto"
      ? "Manual or Auto. Same risk. Different rhythm."
      : "Pick your risk, pace your run, and collect before the lane turns.";

    sessionChipsNode.innerHTML = "";

    const chips = [
      `Session ${sessionNet >= 0 ? "+" : ""}${Nightfall.formatCredits(Math.abs(sessionNet)).replace(" cr", "")} cr`,
      `Difficulty · ${currentDifficultyLabel()}`,
      activeRound()
        ? `Live · ${formatMultiplier(displayedCurrentMultiplier())}`
        : `Next lane · ${formatMultiplier(displayedLanes()[0]?.multiplier || 1)}`,
      `Hotkeys · S 2x · A 1/2 · D clear · Space ${activeRound() ? "step" : "start"} · Q ${activeRound()?.canCashout ? "collect" : "help"}`
    ];

    if (autoState?.running) {
      chips.push(`Auto · ${autoState.remaining} left`);
    }

    chips.slice(0, 5).forEach((text) => {
      const chip = document.createElement("span");
      chip.className = "chicken-session-chip";
      chip.textContent = text;
      sessionChipsNode.append(chip);
    });
  }

  function renderAll() {
    renderControls();
    renderStats();
    renderBoard();
    renderHistory();
    renderFeed();
    renderSession();
  }

  function setSelectedMode(mode) {
    if (mode !== "manual" && mode !== "auto") {
      return;
    }

    if (activeRound() || isBusy) {
      return;
    }

    selectedMode = mode;
    renderAll();
  }

  function setSelectedDifficulty(difficulty) {
    if (!previewDifficultyProfiles[difficulty] || activeRound() || autoState?.running || isBusy) {
      return;
    }

    selectedDifficulty = difficulty;
    renderAll();
  }

  function applyModifier(modifier) {
    if (!amountInput || activeRound() || autoState?.running || isBusy) {
      return;
    }

    const current = previewAmount();
    const min = config?.minBet || 25;
    const max = config?.maxBet || 500;

    if (modifier === "clear") {
      amountInput.value = "0";
      renderAll();
      return;
    }

    if (modifier === "max") {
      amountInput.value = String(max);
      renderAll();
      return;
    }

    if (modifier === "half") {
      amountInput.value = String(current > 0 ? clampPlayableAmount(Math.max(min, Math.floor(current / 2))) : min);
      renderAll();
      return;
    }

    if (modifier === "double") {
      amountInput.value = String(current > 0 ? clampPlayableAmount(current * 2) : min);
      renderAll();
    }
  }

  async function handlePrimaryAction() {
    if (isBusy) {
      return;
    }

    if (selectedMode === "auto") {
      if (autoState?.running) {
        stopAuto("Auto run stopped.");
        return;
      }

      try {
        const baseAmount = currentAmountForStart();
        autoState = {
          running: true,
          remaining: currentAutoRounds(),
          targetJumps: currentTargetJumps(),
          currentAmount: baseAmount,
          baseAmount,
          onWin: percentInputValue(onWinInput),
          onLoss: percentInputValue(onLossInput),
          stopProfit: stopThresholdValue(stopProfitInput),
          stopLoss: stopThresholdValue(stopLossInput),
          resetOnWin: Boolean(resetWinInput?.checked),
          resetOnLoss: Boolean(resetLossInput?.checked),
          startedNet: sessionNet
        };
        renderAll();
        queueAutoTick(80);
      } catch (error) {
        Nightfall.showToast(error.message, "error");
      }
      return;
    }

    if (activeRound()) {
      await stepRun();
      return;
    }

    await startRun();
  }

  async function handleSecondaryAction() {
    if (isBusy) {
      return;
    }

    if (activeRound()?.canCashout) {
      await cashoutRun();
      return;
    }

    Nightfall.openModal(modalSelector);
  }

  async function runAutoCycle() {
    clearAutoTimer();

    if (!autoState?.running || isBusy) {
      if (autoState?.running) {
        queueAutoTick(180);
      }
      return;
    }

    try {
      if (!activeRound()) {
        if (autoState.remaining <= 0) {
          stopAuto("Auto run finished.");
          return;
        }

        amountInput.value = String(clampPlayableAmount(autoState.currentAmount));
        await startRun({
          amount: autoState.currentAmount,
          difficulty: selectedDifficulty
        });
      } else if (activeRound().canCashout && activeRound().currentLane >= autoState.targetJumps) {
        await cashoutRun();
      } else {
        await stepRun();
      }
    } catch (_error) {
      stopAuto("Auto run stopped after a room error.", "error");
      return;
    }

    if (!autoState?.running) {
      return;
    }

    queueAutoTick(activeRound() ? 720 : 980);
  }

  function bindEvents() {
    modeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        setSelectedMode(button.getAttribute("data-chicken-view"));
      });
    });

    difficultyButtons.forEach((button) => {
      button.addEventListener("click", () => {
        setSelectedDifficulty(button.getAttribute("data-chicken-difficulty"));
      });
    });

    modifierButtons.forEach((button) => {
      button.addEventListener("click", () => {
        applyModifier(button.getAttribute("data-chicken-modifier"));
      });
    });

    amountInput?.addEventListener("input", () => {
      renderAll();
    });

    [
      autoRoundsInput,
      autoJumpsInput,
      onWinInput,
      onLossInput,
      stopProfitInput,
      stopLossInput,
      resetWinInput,
      resetLossInput
    ].forEach((node) => {
      node?.addEventListener("input", renderAll);
      node?.addEventListener("change", renderAll);
    });

    primaryButton?.addEventListener("click", handlePrimaryAction);
    secondaryButton?.addEventListener("click", handleSecondaryAction);

    document.addEventListener("keydown", async (event) => {
      const target = event.target;
      const isTyping = target instanceof HTMLElement && (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
      );

      if (isTyping) {
        return;
      }

      if (event.key === "s" || event.key === "S") {
        event.preventDefault();
        applyModifier("double");
        return;
      }

      if (event.key === "a" || event.key === "A") {
        event.preventDefault();
        applyModifier("half");
        return;
      }

      if (event.key === "d" || event.key === "D") {
        event.preventDefault();
        applyModifier("clear");
        return;
      }

      if (event.key === "q" || event.key === "Q") {
        event.preventDefault();

        if (activeRound()?.canCashout) {
          await handleSecondaryAction();
          return;
        }

        if (autoState?.running) {
          stopAuto("Auto run stopped.");
          return;
        }

        Nightfall.openModal(modalSelector);
        return;
      }

      if (event.code === "Space") {
        event.preventDefault();
        await handlePrimaryAction();
      }
    });
  }

  try {
    Nightfall.setAudioScene("table");
    await fetchState();

    if (previewDifficultyProfiles[activeRound()?.difficulty]) {
      selectedDifficulty = activeRound().difficulty;
    } else if (previewDifficultyProfiles[state?.lastResult?.difficulty]) {
      selectedDifficulty = state.lastResult.difficulty;
    } else if (config?.difficulties?.some((entry) => entry.id === "easy")) {
      selectedDifficulty = "easy";
    }

    bindEvents();
    renderAll();
  } catch (error) {
    Nightfall.showToast(error.message || "Unable to open the Chicken room.", "error");
  }
});
