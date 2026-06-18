document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Warming the crash line."
  });

  if (!user) {
    return;
  }

  const amountInput = document.querySelector("[data-crash-amount]");
  const autoCashoutInput = document.querySelector("[data-crash-auto-cashout]");
  const primaryButton = document.querySelector("[data-crash-primary]");
  const secondaryButton = document.querySelector("[data-crash-secondary]");
  const modeButtons = Array.from(document.querySelectorAll("[data-crash-view]"));
  const modifierButtons = Array.from(document.querySelectorAll("[data-crash-modifier]"));
  const autoPanel = document.querySelector("[data-crash-auto-panel]");
  const autoPlaysInput = document.querySelector("[data-crash-auto-plays]");
  const autoWinInput = document.querySelector("[data-crash-on-win]");
  const autoLossInput = document.querySelector("[data-crash-on-loss]");
  const stopProfitInput = document.querySelector("[data-crash-stop-profit]");
  const stopLossInput = document.querySelector("[data-crash-stop-loss]");
  const netWinNode = document.querySelector("[data-crash-net-win]");
  const sidebarNoteNode = document.querySelector("[data-crash-sidebar-note]");
  const sidePlayersNode = document.querySelector("[data-crash-side-players]");
  const sidePoolNode = document.querySelector("[data-crash-side-pool]");
  const phaseNode = document.querySelector("[data-crash-phase]");
  const statusNode = document.querySelector("[data-crash-status]");
  const nextRoundNode = document.querySelector("[data-crash-next-round]");
  const lastCrashNode = document.querySelector("[data-crash-last-crash]");
  const playerCountNode = document.querySelector("[data-crash-player-count]");
  const poolNode = document.querySelector("[data-crash-pool]");
  const multiplierNode = document.querySelector("[data-crash-multiplier]");
  const multiplierCopyNode = document.querySelector("[data-crash-multiplier-copy]");
  const yourWagerNode = document.querySelector("[data-crash-your-wager]");
  const yourTargetNode = document.querySelector("[data-crash-your-target]");
  const yourPayoutNode = document.querySelector("[data-crash-your-payout]");
  const crashBadgeNode = document.querySelector("[data-crash-crash-badge]");
  const surfaceCopyNode = document.querySelector("[data-crash-surface-copy]");
  const graphCardNode = document.querySelector(".crash-graph-card");
  const graphPathNode = document.querySelector("[data-crash-graph-path]");
  const graphAreaNode = document.querySelector("[data-crash-graph-area]");
  const graphDotNode = document.querySelector("[data-crash-graph-dot]");
  const userDotNode = document.querySelector("[data-crash-user-dot]");
  const cashoutsNode = document.querySelector("[data-crash-cashouts]");
  const participantsNode = document.querySelector("[data-crash-participants]");
  const historyNode = document.querySelector("[data-crash-history]");
  const feedNode = document.querySelector("[data-crash-feed]");
  const hotkeyGridNode = document.querySelector("[data-crash-hotkeys]");

  const modalSelector = "#crash-help-modal";

  let config = null;
  let state = null;
  let selectedMode = "manual";
  let isBusy = false;
  let pollTimerId = null;
  let animationFrameId = null;
  let autoState = null;
  let sessionNet = 0;
  let lastResolvedRoundId = null;

  function roundTo(value, digits = 2) {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
  }

  function clampAmount(value) {
    const min = config?.minBet || 25;
    const max = config?.maxBet || 500;
    const parsed = Number.parseInt(value, 10);
    const fallback = Number.isInteger(parsed) ? parsed : config?.defaultBet || min;
    return Math.min(max, Math.max(min, fallback));
  }

  function clampAutoCashout(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const parsed = Number.parseFloat(value);

    if (!Number.isFinite(parsed)) {
      return config?.defaultAutoCashout || 2;
    }

    return Math.min(config?.maxAutoCashout || 100, Math.max(config?.minAutoCashout || 1.05, roundTo(parsed, 2)));
  }

  function clampPercent(value) {
    const parsed = Number.parseFloat(value);

    if (!Number.isFinite(parsed)) {
      return 0;
    }

    return Math.min(1000, Math.max(-100, roundTo(parsed, 2)));
  }

  function clampWhole(value, min = 0, max = 100000) {
    const parsed = Number.parseInt(value, 10);

    if (!Number.isInteger(parsed)) {
      return min;
    }

    return Math.min(max, Math.max(min, parsed));
  }

  function currentAmount() {
    const parsed = Number.parseInt(amountInput.value, 10);

    if (!Number.isInteger(parsed)) {
      return config?.defaultBet || config?.minBet || 25;
    }

    if (parsed <= 0) {
      return 0;
    }

    return clampAmount(parsed);
  }

  function currentAutoCashout() {
    return clampAutoCashout(autoCashoutInput.value);
  }

  function autoPlayCount() {
    return clampWhole(autoPlaysInput.value, 1, 1000);
  }

  function autoWinAdjust() {
    return clampPercent(autoWinInput.value);
  }

  function autoLossAdjust() {
    return clampPercent(autoLossInput.value);
  }

  function stopProfit() {
    return clampWhole(stopProfitInput.value, 0, 1000000);
  }

  function stopLoss() {
    return clampWhole(stopLossInput.value, 0, 1000000);
  }

  function formatMultiplier(value, fallback = "--") {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric > 0 ? `${numeric.toFixed(2)}x` : fallback;
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) {
      return "0.0s";
    }

    return `${seconds.toFixed(1)}s`;
  }

  function activeBet() {
    return state?.userState?.activeBet || null;
  }

  function queuedBet() {
    return state?.userState?.queuedBet || null;
  }

  function liveMultiplier(round = state?.round) {
    if (!round) {
      return 1;
    }

    if (round.phase !== "live" || !round.liveStartedAt) {
      return Number(round.currentMultiplier || 1);
    }

    const elapsed = Math.max(0, Date.now() - Number(round.liveStartedAt));
    const multiplier = Math.exp(elapsed / (config?.growthFactorMs || 3000));
    return roundTo(Math.min(Number(round.crashPoint || 100), multiplier), 2);
  }

  function displayedMultiplier() {
    return liveMultiplier();
  }

  function estimatedPayout() {
    const active = activeBet();
    const queued = queuedBet();
    const amount = Number(active?.amount || queued?.amount || currentAmount());

    if (active?.state === "cashed") {
      return Number(active.payout || 0);
    }

    if (state?.userState?.canCashout) {
      return Math.max(0, Math.floor(amount * displayedMultiplier()));
    }

    const target = active?.autoCashout || queued?.autoCashout || currentAutoCashout() || config?.defaultAutoCashout || 2;
    return Math.max(0, Math.floor(amount * target));
  }

  function currentNetWin() {
    const amount = Number(activeBet()?.amount || queuedBet()?.amount || currentAmount());
    return estimatedPayout() - amount;
  }

  function phaseCopy(round) {
    if (!round) {
      return "Loading room state.";
    }

    if (round.phase === "waiting") {
      return "Bets are open for the next shared climb.";
    }

    if (round.phase === "live") {
      return "The line is rising now. Leave before the break point lands.";
    }

    return `The last round broke at ${formatMultiplier(round.crashPoint)}.`;
  }

  function sideNoteCopy() {
    if (state?.userState?.canCashout) {
      return "Your bet is live. Cash out before the line snaps.";
    }

    if (state?.userState?.canCancel) {
      return "Your next-round spot is locked. Cancel before lift-off if you want out.";
    }

    if (selectedMode === "auto" && autoState?.running) {
      return `Auto ride is running for ${autoState.remaining} more rounds.`;
    }

    return "Cash out before the line breaks.";
  }

  function primaryLabel() {
    if (state?.userState?.canCashout) {
      return "Cash Out Now";
    }

    if (selectedMode === "auto") {
      return autoState?.running ? "Stop Auto" : "Start Auto";
    }

    return state?.userState?.canCancel ? "Cancel Queued Bet" : "Play Next Round";
  }

  function secondaryLabel() {
    if (state?.userState?.canCancel && !state?.userState?.canCashout && selectedMode === "auto") {
      return "Cancel Queued Bet";
    }

    return "How Crash Works";
  }

  function actionDisabled() {
    if (isBusy) {
      return true;
    }

    if (state?.userState?.canCashout || state?.userState?.canCancel) {
      return false;
    }

    if (currentAmount() <= 0) {
      return true;
    }

    if (selectedMode === "auto") {
      return false;
    }

    return !state?.userState?.canJoin;
  }

  function autoStopIfNeeded() {
    if (!autoState?.running) {
      return;
    }

    if (autoState.remaining <= 0 && !state?.userState?.canCashout && !state?.userState?.canCancel) {
      stopAuto("Auto ride completed.");
      return;
    }

    if (stopProfit() > 0 && sessionNet >= stopProfit()) {
      stopAuto("Auto stopped at the selected profit target.");
      return;
    }

    if (stopLoss() > 0 && Math.abs(sessionNet) >= stopLoss() && sessionNet < 0) {
      stopAuto("Auto stopped at the selected loss limit.");
    }
  }

  function applyAutoAdjustment(outcome) {
    if (!autoState?.running) {
      return;
    }

    const adjustPercent = outcome === "win" ? autoWinAdjust() : autoLossAdjust();

    if (!adjustPercent) {
      return;
    }

    const nextAmount = Math.max(
      config?.minBet || 25,
      Math.floor(currentAmount() * (1 + (adjustPercent / 100)))
    );
    amountInput.value = String(clampAmount(nextAmount));
  }

  function syncResolvedRoundEffects() {
    const lastResult = state?.userState?.lastResult;

    if (!lastResult || !Number.isInteger(lastResult.roundId) || lastResult.roundId === lastResolvedRoundId) {
      return;
    }

    lastResolvedRoundId = lastResult.roundId;
    sessionNet += Number(lastResult.net || 0);

    if (lastResult.outcome === "win") {
      Nightfall.playUiCue("ui-confirm");
    } else {
      Nightfall.playUiCue("ui-error");
    }

    applyAutoAdjustment(lastResult.outcome);
    autoStopIfNeeded();
  }

  function syncState(payload) {
    config = payload.config || config;
    state = payload;

    if (payload.user) {
      Nightfall.renderCurrentUser(payload.user);
    }

    syncResolvedRoundEffects();
    renderAll();
    maybeQueueAutoBet();
  }

  function stopAuto(reason = "") {
    autoState = null;

    if (reason) {
      Nightfall.showToast(reason, "info");
    }
  }

  function pollDelay() {
    return state?.round?.phase === "live" ? 420 : 850;
  }

  async function fetchState() {
    try {
      const payload = await Nightfall.api("/api/crash/state");
      syncState(payload);
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    } finally {
      pollTimerId = window.setTimeout(fetchState, pollDelay());
    }
  }

  async function postAction(path, body = null, options = {}) {
    isBusy = true;
    renderAll();

    try {
      const payload = await Nightfall.api(path, {
        method: "POST",
        body: body || {}
      });
      syncState(payload);

      if (payload.message && !options.skipToast) {
        Nightfall.showToast(payload.message, "success");
      }

      return payload;
    } catch (error) {
      Nightfall.showToast(error.message, "error");
      return null;
    } finally {
      isBusy = false;
      renderAll();
    }
  }

  async function joinRound(fromAuto = false) {
    if (!state?.userState?.canJoin || isBusy) {
      return;
    }

    const payload = await postAction("/api/crash/join", {
      amount: clampAmount(amountInput.value),
      autoCashout: clampAutoCashout(autoCashoutInput.value)
    }, {
      skipToast: fromAuto
    });

    if (fromAuto && autoState?.running && payload) {
      autoState.remaining = Math.max(0, autoState.remaining - 1);
    }
  }

  async function cancelQueuedBet() {
    if (!state?.userState?.canCancel || isBusy) {
      return;
    }

    await postAction("/api/crash/cancel");
  }

  async function cashOut() {
    if (!state?.userState?.canCashout || isBusy) {
      return;
    }

    await postAction("/api/crash/cashout");
  }

  function maybeQueueAutoBet() {
    if (!autoState?.running || !state?.userState?.canJoin || state?.round?.phase !== "waiting" || isBusy) {
      return;
    }

    if (autoState.remaining <= 0) {
      autoStopIfNeeded();
      return;
    }

    if (Date.now() > Number(state.round.waitingEndsAt || 0) - 650) {
      return;
    }

    joinRound(true);
  }

  function startAuto() {
    autoState = {
      running: true,
      remaining: autoPlayCount()
    };

    renderAll();
    maybeQueueAutoBet();
  }

  function handlePrimaryAction() {
    if (state?.userState?.canCashout) {
      cashOut();
      return;
    }

    if (selectedMode === "auto") {
      if (autoState?.running) {
        stopAuto("Auto ride stopped.");
        renderAll();
        return;
      }

      startAuto();
      return;
    }

    if (state?.userState?.canCancel) {
      cancelQueuedBet();
      return;
    }

    joinRound(false);
  }

  function handleSecondaryAction() {
    if (state?.userState?.canCancel && !state?.userState?.canCashout && selectedMode === "auto") {
      cancelQueuedBet();
      return;
    }

    Nightfall.openModal(modalSelector);
  }

  function renderMode() {
    modeButtons.forEach((button) => {
      const active = button.dataset.crashView === selectedMode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    if (autoPanel) {
      autoPanel.hidden = selectedMode !== "auto";
    }
  }

  function renderHotkeys() {
    if (!hotkeyGridNode || !config?.hotkeys?.length) {
      return;
    }

    hotkeyGridNode.innerHTML = "";

    config.hotkeys.forEach((entry) => {
      const item = document.createElement("article");
      item.className = "crash-hotkey-item";
      item.innerHTML = `
        <span>${entry.action}</span>
        <strong>${entry.key}</strong>
      `;
      hotkeyGridNode.appendChild(item);
    });
  }

  function renderStats() {
    const round = state?.round;
    const active = activeBet();
    const queued = queuedBet();
    const multiplier = displayedMultiplier();
    const amount = Number(active?.amount || queued?.amount || currentAmount());
    const target = active?.cashoutMultiplier || active?.autoCashout || queued?.autoCashout || currentAutoCashout();

    netWinNode.textContent = Nightfall.formatCredits(currentNetWin());
    sidebarNoteNode.textContent = sideNoteCopy();
    sidePlayersNode.textContent = String(round?.playersCount || 0);
    sidePoolNode.textContent = Nightfall.formatCredits(round?.totalWagered || 0);

    phaseNode.textContent = round?.phaseLabel || "Accepting bets";
    statusNode.textContent = phaseCopy(round);
    lastCrashNode.textContent = formatMultiplier(round?.lastCrash);
    playerCountNode.textContent = String(round?.playersCount || 0);
    poolNode.textContent = Nightfall.formatCredits(round?.totalWagered || 0);

    if (round?.phase === "waiting") {
      nextRoundNode.textContent = formatTime((Number(round.waitingEndsAt || 0) - Date.now()) / 1000);
    } else if (round?.phase === "crashed") {
      nextRoundNode.textContent = `Reset ${formatTime((Number(round.resultEndsAt || 0) - Date.now()) / 1000)}`;
    } else {
      nextRoundNode.textContent = "Live";
    }

    multiplierNode.textContent = formatMultiplier(multiplier, "1.00x");
    multiplierCopyNode.textContent = state?.userState?.canCashout
      ? `Cash out now for ${Nightfall.formatCredits(estimatedPayout())}.`
      : (state?.userState?.lastResult
        ? `${state.userState.lastResult.outcome === "win" ? "Locked" : "Lost"} ${formatMultiplier(state.userState.lastResult.cashoutMultiplier || state.userState.lastResult.crashPoint)} last round.`
        : "Shared round. One curve. One crash.");

    yourWagerNode.textContent = Nightfall.formatCredits(amount);
    yourTargetNode.textContent = target ? formatMultiplier(target) : "Manual";
    yourPayoutNode.textContent = Nightfall.formatCredits(estimatedPayout());

    if (crashBadgeNode) {
      crashBadgeNode.hidden = round?.phase !== "crashed";
      crashBadgeNode.textContent = round?.phase === "crashed" ? `Crashed · ${formatMultiplier(round.crashPoint)}` : "Crashed";
    }

    surfaceCopyNode.textContent = round?.phase === "live"
      ? "The line is live. Leave before it snaps."
      : round?.phase === "crashed"
        ? `Round ended at ${formatMultiplier(round.crashPoint)}.`
        : "Waiting for the next climb.";

    primaryButton.textContent = primaryLabel();
    secondaryButton.textContent = secondaryLabel();
    primaryButton.disabled = actionDisabled();
    secondaryButton.disabled = isBusy && !state?.userState?.canCancel;
  }

  function renderSocialList(container, items, emptyCopy, renderer) {
    if (!container) {
      return;
    }

    container.innerHTML = "";

    if (!items?.length) {
      const item = document.createElement("article");
      item.className = "crash-social-item";
      item.innerHTML = `
        <span>Waiting</span>
        <strong>${emptyCopy}</strong>
      `;
      container.appendChild(item);
      return;
    }

    items.forEach((entry) => {
      container.appendChild(renderer(entry));
    });
  }

  function renderCashouts() {
    renderSocialList(cashoutsNode, state?.round?.cashouts, "No exits logged yet.", (entry) => {
      const item = document.createElement("article");
      item.className = "crash-social-item";
      item.innerHTML = `
        <span>${entry.isBot ? "Bot exit" : "Player exit"}</span>
        <strong>${entry.name}</strong>
        <small>${formatMultiplier(entry.multiplier)} · ${Nightfall.formatCredits(entry.payout)}</small>
      `;
      return item;
    });
  }

  function renderParticipants() {
    renderSocialList(participantsNode, state?.round?.participants, "No seats locked yet.", (entry) => {
      const item = document.createElement("article");
      item.className = "crash-social-item";
      const you = entry.name === user.username ? " • You" : "";
      item.innerHTML = `
        <span>${entry.state}${you}</span>
        <strong>${entry.name}</strong>
        <small>${Nightfall.formatCredits(entry.amount)}${entry.autoCashout ? ` · ${formatMultiplier(entry.autoCashout)}` : " · Manual"}</small>
      `;
      return item;
    });
  }

  function renderHistory() {
    if (!historyNode) {
      return;
    }

    historyNode.innerHTML = "";

    const recent = state?.round?.recentCrashes || [];

    if (!recent.length) {
      const empty = document.createElement("span");
      empty.className = "crash-history-chip";
      empty.textContent = "--";
      historyNode.appendChild(empty);
      return;
    }

    recent.slice(0, 10).forEach((value, index) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `crash-history-chip ${value >= 10 ? "is-high" : value >= 2 ? "is-mid" : "is-low"}${index === 0 ? " is-current" : ""}`;
      chip.textContent = formatMultiplier(value);
      chip.addEventListener("click", () => {
        Nightfall.showToast(`Round broke at ${formatMultiplier(value)}.`, "info");
      });
      historyNode.appendChild(chip);
    });
  }

  function renderFeed() {
    if (!feedNode) {
      return;
    }

    feedNode.innerHTML = "";

    const feed = state?.round?.feed || [];

    if (!feed.length) {
      const item = document.createElement("article");
      item.className = "crash-feed-item";
      item.innerHTML = `
        <span>Room feed</span>
        <strong>Waiting for the first update.</strong>
      `;
      feedNode.appendChild(item);
      return;
    }

    feed.slice(0, 6).forEach((entry) => {
      const item = document.createElement("article");
      item.className = "crash-feed-item";
      item.innerHTML = `
        <span>${entry.label}</span>
        <strong>${entry.copy}</strong>
        <small>${new Date(entry.createdAt).toLocaleTimeString()}</small>
      `;
      feedNode.appendChild(item);
    });
  }

  function renderGraph() {
    const round = state?.round;

    if (!graphPathNode || !graphAreaNode || !graphDotNode || !graphCardNode) {
      return;
    }

    const width = 1000;
    const height = 520;
    const multiplier = displayedMultiplier();
    const crashPoint = Number(round?.crashPoint || 100);
    const currentTime = round?.phase === "live"
      ? Math.max(0, Date.now() - Number(round.liveStartedAt || 0))
      : round?.phase === "crashed" && round.liveStartedAt && round.resultEndsAt
        ? Math.max(0, Number(round.resultEndsAt || 0) - (config?.resultMs || 3400) - Number(round.liveStartedAt || 0))
        : 0;
    const maxTime = Math.max(config?.graphWindowMs || 12000, currentTime + 800);
    const points = [];
    const steps = 28;

    for (let index = 0; index <= steps; index += 1) {
      const time = (maxTime / steps) * index;
      const pointMultiplier = round?.phase === "waiting"
        ? 1
        : Math.min(crashPoint, Math.exp(time / (config?.growthFactorMs || 3000)));
      const x = (time / maxTime) * width;
      const normalized = Math.min(1, Math.log(Math.max(1, pointMultiplier)) / Math.log(25));
      const y = height - (normalized * (height - 24)) - 12;
      points.push([x, y]);

      if (pointMultiplier >= multiplier && round?.phase !== "waiting") {
        break;
      }
    }

    const lastPoint = points[points.length - 1] || [0, height - 12];
    const path = points.length
      ? `M ${points.map((point) => `${point[0].toFixed(2)} ${point[1].toFixed(2)}`).join(" L ")}`
      : `M 0 ${height - 12} L ${width} ${height - 12}`;
    const area = `${path} L ${lastPoint[0].toFixed(2)} ${height} L 0 ${height} Z`;

    graphPathNode.setAttribute("d", path);
    graphAreaNode.setAttribute("d", area);
    graphDotNode.setAttribute("cx", lastPoint[0].toFixed(2));
    graphDotNode.setAttribute("cy", lastPoint[1].toFixed(2));

    if (userDotNode) {
      const userMultiplier = activeBet()?.cashoutMultiplier || state?.userState?.lastResult?.cashoutMultiplier || null;

      if (userMultiplier && round?.phase !== "waiting") {
        const markerRatio = Math.min(1, Math.log(Math.max(1, userMultiplier)) / Math.log(25));
        const markerY = height - (markerRatio * (height - 24)) - 12;
        const markerX = Math.min(lastPoint[0], width * 0.88);
        userDotNode.hidden = false;
        userDotNode.setAttribute("cx", markerX.toFixed(2));
        userDotNode.setAttribute("cy", markerY.toFixed(2));
      } else {
        userDotNode.hidden = true;
      }
    }

    graphCardNode.dataset.crashPhaseStyle = round?.phase || "waiting";
  }

  function renderAll() {
    renderMode();
    renderStats();
    renderCashouts();
    renderParticipants();
    renderHistory();
    renderFeed();
    renderGraph();
  }

  function animate() {
    if (state?.round?.phase === "live") {
      renderStats();
      renderGraph();
    }

    animationFrameId = window.requestAnimationFrame(animate);
  }

  function bindInputs() {
    amountInput.addEventListener("change", () => {
      amountInput.value = String(clampAmount(amountInput.value));
      renderStats();
    });

    autoCashoutInput.addEventListener("change", () => {
      const value = clampAutoCashout(autoCashoutInput.value);
      autoCashoutInput.value = value ? value.toFixed(2) : "";
      renderStats();
    });

    modeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        selectedMode = button.dataset.crashView || "manual";
        Nightfall.playUiCue("ui-click");
        renderAll();
      });
    });

    modifierButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const action = button.dataset.crashModifier;
        Nightfall.playUiCue("ui-click");

        if (action === "half") {
          amountInput.value = String(clampAmount(Math.floor(currentAmount() / 2)));
        } else if (action === "double") {
          amountInput.value = String(clampAmount(currentAmount() * 2));
        } else if (action === "max") {
          amountInput.value = String(config?.maxBet || 500);
        } else if (action === "clear") {
          amountInput.value = "0";
        } else if (action === "cashout-clear") {
          autoCashoutInput.value = "";
        } else if (action === "cashout-2x") {
          autoCashoutInput.value = "2.00";
        } else if (action === "cashout-3x") {
          autoCashoutInput.value = "3.00";
        }

        renderStats();
      });
    });

    primaryButton.addEventListener("click", handlePrimaryAction);
    secondaryButton.addEventListener("click", handleSecondaryAction);

    document.addEventListener("keydown", (event) => {
      const tag = event.target?.tagName;
      const inField = tag === "INPUT" || tag === "TEXTAREA" || event.target?.isContentEditable;

      if (event.key === " " && !inField) {
        event.preventDefault();
        handlePrimaryAction();
        return;
      }

      if (inField) {
        return;
      }

      const key = event.key.toLowerCase();

      if (key === "s") {
        amountInput.value = String(clampAmount(currentAmount() * 2));
        renderStats();
      } else if (key === "a") {
        amountInput.value = String(clampAmount(Math.floor(currentAmount() / 2)));
        renderStats();
      } else if (key === "d") {
        amountInput.value = "0";
        renderStats();
      } else if (key === "q" && state?.userState?.canCancel) {
        cancelQueuedBet();
      }
    });
  }

  bindInputs();
  Nightfall.setAudioScene("table");

  try {
    const payload = await Nightfall.api("/api/crash/state");
    syncState(payload);
    renderHotkeys();
    animationFrameId = window.requestAnimationFrame(animate);
    pollTimerId = window.setTimeout(fetchState, pollDelay());
  } catch (error) {
    Nightfall.showToast(error.message, "error");
  }

  window.addEventListener("beforeunload", () => {
    if (pollTimerId) {
      window.clearTimeout(pollTimerId);
    }

    if (animationFrameId) {
      window.cancelAnimationFrame(animationFrameId);
    }
  });
});
