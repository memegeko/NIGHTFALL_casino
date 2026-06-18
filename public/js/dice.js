document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Preparing Dice."
  });

  if (!user) {
    return;
  }

  const amountInput = document.querySelector("[data-dice-amount]");
  const targetRange = document.querySelector("[data-dice-target-range]");
  const targetNumberInput = document.querySelector("[data-dice-target-number]");
  const playButton = document.querySelector("[data-dice-play]");
  const randomTargetButton = document.querySelector("[data-dice-random-target]");
  const viewButtons = Array.from(document.querySelectorAll("[data-dice-view]"));
  const rollModeButtons = Array.from(document.querySelectorAll("[data-dice-roll-mode]"));
  const modifierButtons = Array.from(document.querySelectorAll("[data-dice-modifier]"));
  const autoPanel = document.querySelector("[data-dice-auto-panel]");
  const autoRoundsInput = document.querySelector("[data-dice-auto-rounds]");
  const autoWinAdjustInput = document.querySelector("[data-dice-auto-win-adjust]");
  const autoLossAdjustInput = document.querySelector("[data-dice-auto-loss-adjust]");
  const stopProfitInput = document.querySelector("[data-dice-stop-profit]");
  const stopLossInput = document.querySelector("[data-dice-stop-loss]");
  const netWinNode = document.querySelector("[data-dice-net-win]");
  const sidebarNoteNode = document.querySelector("[data-dice-sidebar-note]");
  const headerStateNode = document.querySelector("[data-dice-header-state]");
  const headerCopyNode = document.querySelector("[data-dice-header-copy]");
  const statusNode = document.querySelector("[data-dice-status]");
  const lastRollNode = document.querySelector("[data-dice-last-roll]");
  const lastOutcomeNode = document.querySelector("[data-dice-last-outcome]");
  const modeCopyNode = document.querySelector("[data-dice-mode-copy]");
  const payoutNode = document.querySelector("[data-dice-current-payout]");
  const autoStateNode = document.querySelector("[data-dice-auto-state]");
  const targetBadgeNode = document.querySelector("[data-dice-target-badge]");
  const targetCopyNode = document.querySelector("[data-dice-target-copy]");
  const winChanceNode = document.querySelector("[data-dice-win-chance]");
  const multiplierNode = document.querySelector("[data-dice-multiplier]");
  const sessionNetNode = document.querySelector("[data-dice-session-net]");
  const historyTitleNode = document.querySelector("[data-dice-history-title]");
  const historyRow = document.querySelector("[data-dice-history]");
  const thresholdCallNode = document.querySelector("[data-dice-threshold-call]");
  const oddsCallNode = document.querySelector("[data-dice-odds-call]");
  const resultDisplay = document.querySelector(".dice-result-display");
  const gameCardNode = document.querySelector(".dice-game-card");
  const sliderShell = document.querySelector(".dice-slider-shell");
  const winZoneNode = document.querySelector("[data-dice-win-zone]");
  const lossZoneNode = document.querySelector("[data-dice-loss-zone]");
  const targetHandleNode = document.querySelector("[data-dice-target-handle]");
  const rollIndicatorNode = document.querySelector("[data-dice-roll-indicator]");
  const rollIndicatorCopyNode = document.querySelector("[data-dice-roll-indicator-copy]");
  const historyButton = document.querySelector('[data-dice-utility="history"]');
  const fullscreenButton = document.querySelector('[data-dice-utility="fullscreen"]');

  let config = null;
  let historyItems = [];
  let lastResult = null;
  let selectedView = "manual";
  let rollMode = "over";
  let target = 50.5;
  let isBusy = false;
  let sessionNet = 0;
  let autoState = null;
  let autoTimerId = null;

  function roundTo(value, digits = 2) {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
  }

  function clampAmount(value) {
    const min = config?.minBet || 25;
    const max = config?.maxBet || 500;
    const parsed = Number.parseInt(value, 10);
    const fallback = Number.isInteger(parsed) ? parsed : min;
    return Math.min(max, Math.max(min, fallback));
  }

  function clampTarget(value) {
    const min = config?.minTarget || 1;
    const max = config?.maxTarget || 98.99;
    const parsed = Number.parseFloat(value);

    if (!Number.isFinite(parsed)) {
      return roundTo(config?.defaultTarget || 50.5, 2);
    }

    return Math.min(max, Math.max(min, roundTo(parsed, 2)));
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
    return clampAmount(amountInput.value);
  }

  function currentChance() {
    const chance = rollMode === "over" ? 100 - target : target;
    return roundTo(chance, 2);
  }

  function currentMultiplier() {
    const chance = currentChance();

    if (chance <= 0) {
      return 0;
    }

    return roundTo((config?.houseEdge || 0.99) / (chance / 100), 4);
  }

  function currentExpectedPayout() {
    return Math.max(0, Math.floor(currentAmount() * currentMultiplier()));
  }

  function currentNetWin() {
    return currentExpectedPayout() - currentAmount();
  }

  function autoRounds() {
    return clampWhole(autoRoundsInput.value, 1, 1000);
  }

  function stopProfit() {
    return clampWhole(stopProfitInput.value, 0, 1000000);
  }

  function stopLoss() {
    return clampWhole(stopLossInput.value, 0, 1000000);
  }

  function syncTargetInputs() {
    target = clampTarget(target);
    targetRange.value = String(Math.round(target * 100));
    targetNumberInput.value = target.toFixed(2);
  }

  function targetCopy() {
    return `${rollMode === "over" ? "Over" : "Under"} ${target.toFixed(2)}`;
  }

  function targetBadgeCopy() {
    return `${rollMode === "over" ? ">" : "<"} ${target.toFixed(2)}`;
  }

  function showHistoryToast() {
    if (!historyItems.length) {
      Nightfall.showToast("No recent Dice rolls are recorded yet.", "info");
      return;
    }

    const preview = historyItems
      .slice(0, 5)
      .map((entry) => {
        const payload = entry.resolvedPayload || {};
        const modeCopy = payload.mode === "under" ? "Under" : "Over";
        return `${modeCopy} ${Number(payload.target || 0).toFixed(2)} -> ${Number(payload.roll || 0).toFixed(2)} ${entry.outcome === "win" ? "win" : "miss"}`;
      })
      .join(" | ");

    Nightfall.showToast(preview, "info");
  }

  async function toggleFullscreen() {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
      return;
    }

    await document.exitFullscreen?.();
  }

  function stopAutoRolling(reason = "") {
    if (autoTimerId) {
      window.clearTimeout(autoTimerId);
      autoTimerId = null;
    }

    if (!autoState) {
      return;
    }

    autoState = null;
    if (reason) {
      Nightfall.showToast(reason, "info");
    }
  }

  function applyResultMarker(result) {
    if (!rollIndicatorNode || !rollIndicatorCopyNode) {
      return;
    }

    if (!result) {
      rollIndicatorNode.hidden = true;
      return;
    }

    rollIndicatorNode.hidden = false;
    rollIndicatorCopyNode.textContent = Number(result.roll).toFixed(2);
    rollIndicatorNode.style.left = `${Math.min(100, Math.max(0, Number(result.roll)))}%`;
    resultDisplay?.setAttribute("data-dice-result-state", result.won ? "win" : "lose");
  }

  function renderHistory() {
    if (!historyRow) {
      return;
    }

    historyRow.innerHTML = "";

    const recent = historyItems.slice(0, 8);

    if (!recent.length) {
      historyRow.innerHTML = '<span class="dice-history-empty">No throws settled yet.</span>';
      return;
    }

    recent.forEach((entry) => {
      const chip = document.createElement("button");
      const payload = entry.resolvedPayload || {};
      chip.type = "button";
      chip.className = `dice-history-chip is-${entry.outcome === "win" ? "win" : "lose"}`;
      chip.textContent = Number(payload.roll || 0).toFixed(2);
      chip.title = `${payload.mode === "under" ? "Under" : "Over"} ${Number(payload.target || 0).toFixed(2)} · ${entry.outcome}`;
      chip.addEventListener("click", () => {
        Nightfall.showToast(chip.title, entry.outcome === "win" ? "success" : "error");
      });
      historyRow.append(chip);
    });
  }

  function renderSlider() {
    if (!sliderShell || !targetHandleNode || !targetBadgeNode || !winZoneNode || !lossZoneNode) {
      return;
    }

    const targetPercent = Math.min(100, Math.max(0, target));
    sliderShell.dataset.diceModeStyle = rollMode;
    targetHandleNode.style.left = `${targetPercent}%`;
    targetBadgeNode.textContent = targetBadgeCopy();

    if (rollMode === "over") {
      lossZoneNode.style.left = "0%";
      lossZoneNode.style.width = `${targetPercent}%`;
      winZoneNode.style.left = `${targetPercent}%`;
      winZoneNode.style.width = `${100 - targetPercent}%`;
    } else {
      winZoneNode.style.left = "0%";
      winZoneNode.style.width = `${targetPercent}%`;
      lossZoneNode.style.left = `${targetPercent}%`;
      lossZoneNode.style.width = `${100 - targetPercent}%`;
    }
  }

  function renderReadouts() {
    const expectedPayout = currentExpectedPayout();
    const netWin = currentNetWin();
    const liveChance = currentChance();
    const liveMultiplier = currentMultiplier();

    syncTargetInputs();
    renderSlider();
    applyResultMarker(lastResult);

    netWinNode.textContent = Nightfall.formatCredits(netWin);
    sidebarNoteNode.textContent = selectedView === "auto"
      ? "Autoplay will loop the current setup, then stop on your configured profit or loss limits."
      : "Set the target line, choose over or under, and roll against the house threshold.";
    modeCopyNode.textContent = rollMode === "over" ? "Roll Over" : "Roll Under";
    payoutNode.textContent = Nightfall.formatCredits(expectedPayout);
    targetCopyNode.textContent = targetCopy();
    winChanceNode.textContent = `${liveChance.toFixed(2)}%`;
    multiplierNode.textContent = `${liveMultiplier.toFixed(4)}x`;
    sessionNetNode.textContent = Nightfall.formatCredits(sessionNet);
    historyTitleNode.textContent = lastResult
      ? `${lastResult.won ? "Win" : "Miss"} at ${Number(lastResult.roll).toFixed(2)}`
      : "Fresh table state";
    if (thresholdCallNode) {
      thresholdCallNode.textContent = targetCopy();
    }
    if (oddsCallNode) {
      oddsCallNode.textContent = `${liveChance.toFixed(2)}% chance for ${liveMultiplier.toFixed(4)}x`;
    }
  }

  function renderHeader() {
    if (!headerStateNode || !headerCopyNode || !statusNode || !lastRollNode || !lastOutcomeNode || !autoStateNode) {
      return;
    }

    const autoRunning = Boolean(autoState);
    autoStateNode.textContent = autoRunning ? `${autoState.remaining} left` : "Idle";
    gameCardNode?.classList.toggle("is-rolling", isBusy);

    if (lastResult) {
      lastRollNode.textContent = Number(lastResult.roll).toFixed(2);
      lastOutcomeNode.textContent = lastResult.won
        ? `Win locked at ${Nightfall.formatCredits(lastResult.payout || 0)}.`
        : `Target missed on ${Number(lastResult.roll).toFixed(2)}.`;
      headerStateNode.textContent = lastResult.won ? "Roll cleared" : "Roll missed";
      headerCopyNode.textContent = lastResult.won
        ? `${targetCopy()} connected at ${lastRollNode.textContent} and paid ${Nightfall.formatCredits(lastResult.payout || 0)}.`
        : `${targetCopy()} failed on the last throw. Reset the line and try again.`;
    } else {
      lastRollNode.textContent = "--.--";
      lastOutcomeNode.textContent = "Waiting for the first throw.";
      headerStateNode.textContent = autoRunning ? "Auto rolling" : "Ready to roll";
      headerCopyNode.textContent = autoRunning
        ? "Autoplay is working the current target line with your stop rules."
        : "Drag the target line or type a threshold, then roll into the active side.";
    }

    if (isBusy) {
      resultDisplay?.setAttribute("data-dice-result-state", "rolling");
      lastOutcomeNode.textContent = "Rolling through the threshold...";
      statusNode.textContent = "Rolling under the house lights...";
    } else if (autoRunning) {
      statusNode.textContent = `Autoplay active. ${autoState.remaining} roll${autoState.remaining === 1 ? "" : "s"} remain in the current sequence.`;
    } else if (lastResult) {
      statusNode.textContent = lastResult.won
        ? `Win on ${lastResult.roll.toFixed(2)}. ${Nightfall.formatCredits(lastResult.payout || 0)} settled back to your fake-credit stack.`
        : `Loss on ${lastResult.roll.toFixed(2)}. Adjust the target or flip the direction for the next shot.`;
    } else {
      resultDisplay?.setAttribute("data-dice-result-state", "idle");
      statusNode.textContent = `Current setup: ${targetCopy()} at ${currentChance().toFixed(2)}% for ${currentMultiplier().toFixed(4)}x.`;
    }
  }

  function renderControls() {
    const locked = isBusy || Boolean(autoState);

    autoPanel.hidden = selectedView !== "auto";
    document.querySelector(".dice-sidebar")?.setAttribute("data-dice-view", selectedView);
    amountInput.value = String(currentAmount());

    viewButtons.forEach((button) => {
      const isActive = button.dataset.diceView === selectedView;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
      button.disabled = isBusy || Boolean(autoState);
    });

    rollModeButtons.forEach((button) => {
      const isActive = button.dataset.diceRollMode === rollMode;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
      button.disabled = locked;
    });

    modifierButtons.forEach((button) => {
      button.disabled = locked;
    });

    amountInput.disabled = locked;
    targetRange.disabled = locked;
    targetNumberInput.disabled = locked;
    randomTargetButton.disabled = locked;
    autoRoundsInput.disabled = locked && !autoState;
    autoWinAdjustInput.disabled = locked && !autoState;
    autoLossAdjustInput.disabled = locked && !autoState;
    stopProfitInput.disabled = locked && !autoState;
    stopLossInput.disabled = locked && !autoState;

    if (selectedView === "auto") {
      playButton.textContent = autoState ? "Stop Auto" : "Start Auto";
    } else {
      playButton.textContent = isBusy ? "Rolling..." : "Roll Dice";
    }

    playButton.disabled = isBusy && !autoState;
    playButton.classList.toggle("is-auto-mode", selectedView === "auto");
  }

  function renderAll() {
    renderControls();
    renderReadouts();
    renderHeader();
    renderHistory();
  }

  function syncPayload(payload) {
    config = payload.config || config;
    historyItems = payload.history || historyItems;
    lastResult = payload.result || payload.lastResult || lastResult;

    if (payload.user) {
      Nightfall.renderCurrentUser(payload.user);
    }
  }

  async function fetchState() {
    const payload = await Nightfall.api("/api/dice/state");
    syncPayload(payload);
    renderAll();
  }

  async function performRoll() {
    if (isBusy) {
      return null;
    }

    isBusy = true;
    Nightfall.playUiCue("dice-roll");
    renderAll();

    try {
      const payload = await Nightfall.api("/api/dice/roll", {
        method: "POST",
        body: {
          amount: currentAmount(),
          mode: rollMode,
          target
        }
      });

      syncPayload(payload);
      sessionNet += payload.result?.net || 0;
      lastResult = payload.result || lastResult;

      Nightfall.playUiCue(lastResult?.won ? "hand-win" : "hand-lose");
      Nightfall.announceStatus("dice", lastResult?.won ? "round_settled" : "bets_locked", {}, {
        title: lastResult?.won ? "Dice win" : "Dice miss",
        label: "Dice Announcer",
        stinger: false
      });

      if (lastResult?.won && window.NightfallCelebrations) {
        NightfallCelebrations.celebrateWin({
          amount: lastResult.net || lastResult.payout || 0,
          anchor: document.querySelector(".dice-game-card"),
          label: `+${Nightfall.formatCredits(lastResult.payout || 0)}`,
          game: "dice"
        });
      }

      Nightfall.showToast(payload.message, lastResult?.won ? "success" : "error");
      renderAll();
      return lastResult;
    } catch (error) {
      Nightfall.showToast(error.message, "error");
      return null;
    } finally {
      isBusy = false;
      renderAll();
    }
  }

  function queueAutoRoll() {
    if (!autoState) {
      return;
    }

    autoTimerId = window.setTimeout(async () => {
      autoTimerId = null;

      if (!autoState) {
        return;
      }

      const result = await performRoll();

      if (!autoState || !result) {
        return;
      }

      autoState.remaining -= 1;
      autoState.profit += result.net || 0;

      const winAdjust = clampPercent(autoWinAdjustInput.value);
      const lossAdjust = clampPercent(autoLossAdjustInput.value);
      const activeAdjust = result.won ? winAdjust : lossAdjust;

      if (activeAdjust !== 0) {
        const nextAmount = Math.max(config.minBet, Math.floor(currentAmount() * (1 + (activeAdjust / 100))));
        amountInput.value = String(clampAmount(nextAmount));
      }

      if (stopProfit() > 0 && autoState.profit >= stopProfit()) {
        stopAutoRolling(`Autoplay stopped after reaching ${Nightfall.formatCredits(autoState.profit)} in profit.`);
        renderAll();
        return;
      }

      if (stopLoss() > 0 && autoState.profit <= stopLoss() * -1) {
        stopAutoRolling(`Autoplay stopped after reaching ${Nightfall.formatCredits(Math.abs(autoState.profit))} in losses.`);
        renderAll();
        return;
      }

      if (autoState.remaining <= 0) {
        stopAutoRolling("Autoplay sequence completed.");
        renderAll();
        return;
      }

      renderAll();
      queueAutoRoll();
    }, 600);
  }

  function startAutoRolling() {
    if (autoState || isBusy) {
      return;
    }

    autoState = {
      remaining: autoRounds(),
      profit: 0
    };

    renderAll();
    queueAutoRoll();
  }

  function randomizeTarget() {
    target = roundTo((Math.random() * ((config?.maxTarget || 98.99) - (config?.minTarget || 1))) + (config?.minTarget || 1), 2);
    renderAll();
  }

  function setRollMode(nextMode) {
    if (nextMode !== "over" && nextMode !== "under") {
      return;
    }

    if (rollMode === nextMode) {
      return;
    }

    target = clampTarget(100 - target);
    rollMode = nextMode;
    renderAll();
  }

  viewButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (isBusy || autoState) {
        return;
      }

      selectedView = button.dataset.diceView === "auto" ? "auto" : "manual";
      Nightfall.playUiCue("ui-click");
      renderAll();
    });
  });

  rollModeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (isBusy || autoState) {
        return;
      }

      setRollMode(button.dataset.diceRollMode);
      Nightfall.playUiCue("ui-click");
    });
  });

  modifierButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (isBusy || autoState) {
        return;
      }

      const min = config?.minBet || 25;
      const max = config?.maxBet || 500;
      const current = currentAmount();
      let next = current;

      if (button.dataset.diceModifier === "half") {
        next = Math.max(min, Math.floor(current / 2));
      } else if (button.dataset.diceModifier === "double") {
        next = Math.min(max, current * 2);
      } else if (button.dataset.diceModifier === "max") {
        next = max;
      }

      amountInput.value = String(next);
      renderAll();
      Nightfall.playUiCue("ui-click");
    });
  });

  amountInput.addEventListener("change", () => {
    amountInput.value = String(currentAmount());
    renderAll();
  });

  targetRange.addEventListener("input", () => {
    target = clampTarget(Number(targetRange.value) / 100);
    renderAll();
  });

  targetNumberInput.addEventListener("change", () => {
    target = clampTarget(targetNumberInput.value);
    renderAll();
  });

  randomTargetButton.addEventListener("click", () => {
    if (isBusy || autoState) {
      return;
    }

    randomizeTarget();
    Nightfall.playUiCue("ui-click");
  });

  playButton.addEventListener("click", async () => {
    if (selectedView === "auto") {
      if (autoState) {
        stopAutoRolling("Autoplay stopped.");
        renderAll();
        return;
      }

      startAutoRolling();
      Nightfall.playUiCue("ui-confirm");
      return;
    }

    await performRoll();
  });

  historyButton?.addEventListener("click", () => {
    showHistoryToast();
  });

  fullscreenButton?.addEventListener("click", async () => {
    try {
      await toggleFullscreen();
    } catch (_error) {
      Nightfall.showToast("Fullscreen is not available in this browser.", "error");
    }
  });

  renderAll();

  try {
    await fetchState();
  } catch (error) {
    Nightfall.showToast(error.message, "error");
  }
});
