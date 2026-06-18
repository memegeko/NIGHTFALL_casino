document.addEventListener("DOMContentLoaded", async () => {
  const currentUser = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Preparing Keno."
  });

  if (!currentUser) {
    return;
  }

  const board = document.querySelector("[data-keno-board]");
  const chipRow = document.querySelector("[data-keno-chip-row]");
  const betInput = document.querySelector("[data-keno-bet]");
  const drawButton = document.querySelector("[data-keno-draw]");
  const clearButton = document.querySelector("[data-keno-clear]");
  const randomButton = document.querySelector("[data-keno-random]");
  const difficultySelect = document.querySelector("[data-keno-difficulty]");
  const difficultyNote = document.querySelector("[data-keno-difficulty-note]");
  const statusLine = document.querySelector("[data-keno-status]");
  const statusBadge = document.querySelector("[data-keno-status-badge]");
  const boardModePill = document.querySelector("[data-keno-board-mode-pill]");
  const headerSelectedNode = document.querySelector("[data-keno-header-selected]");
  const headerBetNode = document.querySelector("[data-keno-header-bet]");
  const headerTopLineNode = document.querySelector("[data-keno-header-top-line]");
  const currentBetNode = document.querySelector("[data-keno-current-bet]");
  const modePill = document.querySelector("[data-keno-mode-pill]");
  const difficultyPill = document.querySelector("[data-keno-difficulty-pill]");
  const estimateNode = document.querySelector("[data-keno-estimate]");
  const selectedCountNode = document.querySelector("[data-keno-selected-count]");
  const patternCountNode = document.querySelector("[data-keno-pattern-count]");
  const payoutEstimateNode = document.querySelector("[data-keno-payout-estimate]");
  const payoutFocusNode = document.querySelector("[data-keno-payout-focus]");
  const resultLabel = document.querySelector("[data-keno-result-label]");
  const resultCopy = document.querySelector("[data-keno-result-copy]");
  const infoResultLabel = document.querySelector("[data-keno-info-result-label]");
  const infoResultCopy = document.querySelector("[data-keno-info-result-copy]");
  const matchCountNode = document.querySelector("[data-keno-match-count]");
  const multiplierNode = document.querySelector("[data-keno-multiplier]");
  const payoutNode = document.querySelector("[data-keno-payout]");
  const drawnNumbersNode = document.querySelector("[data-keno-drawn-numbers]");
  const payoutPreviewNode = document.querySelector("[data-keno-payout-preview]");
  const selectedPicksNode = document.querySelector("[data-keno-selected-picks]");
  const historyContainer = document.querySelector("[data-keno-history]");
  const historyPanel = document.querySelector("[data-keno-history-panel]");
  const sessionLastFiveNode = document.querySelector("[data-keno-session-last-five]");
  const sessionBestNode = document.querySelector("[data-keno-session-best]");
  const sessionHitRateNode = document.querySelector("[data-keno-session-hit-rate]");
  const leaveButton = document.querySelector("[data-leave-mode]");
  const playHint = document.querySelector("[data-keno-play-hint]");
  const modeButtons = [...document.querySelectorAll("[data-keno-mode]")];
  const modifierButtons = [...document.querySelectorAll("[data-keno-modifier]")];
  const footerActionButtons = [...document.querySelectorAll("[data-keno-footer-action]")];

  const difficultyProfiles = {
    steady: {
      label: "Steady",
      autoPickCount: 4,
      note: "Steady uses a calmer 4-pick auto pattern with a cleaner hit-rate rhythm."
    },
    classic: {
      label: "Classic",
      autoPickCount: 6,
      note: "Classic uses a balanced 6-pick auto pattern and medium-volatility pacing."
    },
    "high-heat": {
      label: "High Heat",
      autoPickCount: 8,
      note: "High Heat leans into an 8-pick auto pattern with sharper top-end swings."
    }
  };

  let profile = { ...currentUser };
  let config = null;
  let history = [];
  let selectedBet = 25;
  let activeMode = "manual";
  let selectedNumbers = new Set();
  let drawnNumbers = [];
  let matchedNumbers = new Set();
  let isBusy = false;

  function currentDifficulty() {
    return difficultyProfiles[difficultySelect.value] || difficultyProfiles.classic;
  }

  function boardSize() {
    return Number.parseInt(config?.boardSize, 10) || 40;
  }

  function betBounds() {
    const values = config?.betValues || [25];
    return {
      min: Math.min(...values),
      max: Math.max(...values)
    };
  }

  function clampBet(value) {
    const parsed = Number.parseInt(value, 10);
    const { min, max } = betBounds();

    if (!Number.isInteger(parsed)) {
      return selectedBet;
    }

    return Math.min(max, Math.max(min, parsed));
  }

  function topMultiplierForPickCount(pickCount) {
    if (!pickCount) {
      return 0;
    }

    const payoutTable = config?.payoutTable?.[pickCount] || {};
    const values = Object.values(payoutTable).map((value) => Number.parseInt(value, 10) || 0);
    return values.length ? Math.max(...values) : 0;
  }

  function randomSelection(count) {
    const values = Array.from({ length: boardSize() }, (_value, index) => index + 1);

    for (let index = values.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
    }

    return values.slice(0, count).sort((left, right) => left - right);
  }

  function updateHeader() {
    Nightfall.renderCurrentUser(profile);
  }

  function setMode(nextMode) {
    activeMode = nextMode === "auto" ? "auto" : "manual";
    modeButtons.forEach((button) => {
      const isActive = button.dataset.kenoMode === activeMode;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });

    renderBoard();
    updateStatus();
  }

  function syncBetValue(value) {
    selectedBet = clampBet(value);
    betInput.value = String(selectedBet);
  }

  function renderChipRow() {
    chipRow.innerHTML = "";

    (config?.betValues || []).forEach((amount) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `plinko-chip-button${selectedBet === amount ? " is-selected" : ""}`;
      button.textContent = String(amount);
      button.disabled = isBusy;
      button.addEventListener("click", () => {
        syncBetValue(amount);
        Nightfall.playUiCue("chip-pickup");
        renderChipRow();
        updateStatus();
      });
      chipRow.append(button);
    });
  }

  function renderBoard() {
    board.innerHTML = "";
    board.classList.toggle("is-auto-mode", activeMode === "auto");

    for (let value = 1; value <= boardSize(); value += 1) {
      const selected = selectedNumbers.has(value);
      const drawn = drawnNumbers.includes(value);
      const matched = matchedNumbers.has(value);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `keno-number${selected ? " is-selected" : ""}${drawn ? " is-drawn" : ""}${matched ? " is-matched" : ""}`;
      button.textContent = String(value);
      button.disabled = isBusy;
      button.addEventListener("click", () => {
        if (selectedNumbers.has(value)) {
          selectedNumbers.delete(value);
        } else if (selectedNumbers.size < config.pickLimits.max) {
          selectedNumbers.add(value);
        } else {
          Nightfall.showToast(`Keno allows up to ${config.pickLimits.max} numbers.`, "error");
          return;
        }

        Nightfall.playUiCue("ui-click");
        renderBoard();
        updateStatus();
      });
      board.append(button);
    }
  }

  function renderSelectedPicks() {
    selectedPicksNode.innerHTML = "";

    if (!selectedNumbers.size) {
      selectedPicksNode.innerHTML = '<span class="muted-copy">Selected numbers will collect here as you build the board.</span>';
      return;
    }

    [...selectedNumbers]
      .sort((left, right) => left - right)
      .forEach((value) => {
        const chip = document.createElement("span");
        chip.className = "keno-pick-chip";
        chip.textContent = String(value);
        selectedPicksNode.append(chip);
      });
  }

  function renderLatestRecordedResult() {
    if (!history.length) {
      return;
    }

    const latest = history[0];
    const payload = latest?.resolvedPayload || {};
    const matchCount = Number(payload.matchCount) || 0;
    const payout = Number(latest?.payout) || 0;

    resultLabel.textContent = `${matchCount} Matches`;
    resultCopy.textContent = payout > 0
      ? `Recent draw paid ${Nightfall.formatCredits(payout)} in fake credits.`
      : "Recent draw settled without a payout.";
    infoResultLabel.textContent = resultLabel.textContent;
    infoResultCopy.textContent = resultCopy.textContent;
    matchCountNode.textContent = String(matchCount);
    multiplierNode.textContent = `${Number(payload.multiplier) || 0}x`;
    payoutNode.textContent = Nightfall.formatCredits(payout);
  }

  function renderPayoutPreview() {
    if (!config) {
      payoutPreviewNode.innerHTML = "";
      return;
    }

    const difficulty = currentDifficulty();
    const activePickCount = Math.max(config.pickLimits.min, Math.min(config.pickLimits.max, selectedNumbers.size || difficulty.autoPickCount));
    const payoutTable = config.payoutTable?.[activePickCount] || {};
    const rows = Object.entries(payoutTable)
      .map(([matchCount, multiplier]) => ({
        matchCount: Number.parseInt(matchCount, 10),
        multiplier: Number.parseInt(multiplier, 10) || 0
      }))
      .sort((left, right) => left.matchCount - right.matchCount);

    payoutFocusNode.textContent = `${difficulty.label} · ${activePickCount} picks`;
    payoutPreviewNode.innerHTML = "";

    if (!rows.length) {
      payoutPreviewNode.innerHTML = '<p class="muted-copy">No payout ladder available for the current pick count.</p>';
      return;
    }

    rows.forEach((row, index) => {
      const item = document.createElement("article");
      const isTopLine = index === rows.length - 1;
      const isLiveRow = matchedNumbers.size > 0 && row.matchCount === matchedNumbers.size;
      item.className = `keno-payout-row${isTopLine ? " is-highlighted" : ""}${isLiveRow ? " is-live-row" : ""}`;
      item.innerHTML = `
        <span class="keno-payout-row-badge">${row.matchCount}</span>
        <div>
          <span>${row.matchCount === 1 ? "match" : "matches"}</span>
          <small>${isLiveRow ? "latest result lane" : row.multiplier > 0 ? "resolved server multiplier" : "no reward"}</small>
        </div>
        <strong>${row.multiplier}x</strong>
      `;
      payoutPreviewNode.append(item);
    });
  }

  function updateStatus() {
    const difficulty = currentDifficulty();
    const selectedCount = selectedNumbers.size;
    const effectivePickCount = selectedCount || difficulty.autoPickCount;
    const topLine = topMultiplierForPickCount(effectivePickCount);
    const minPicks = config?.pickLimits?.min || 1;
    const maxPicks = config?.pickLimits?.max || 10;
    const canDraw = activeMode === "auto" || selectedCount >= minPicks;
    const modeLabel = activeMode === "auto" ? "Auto" : "Manual";

    headerSelectedNode.textContent = `${selectedCount} / ${maxPicks}`;
    headerBetNode.textContent = `${selectedBet} cr`;
    headerTopLineNode.textContent = topLine ? `${topLine}x` : "--";
    currentBetNode.textContent = `${selectedBet} cr`;
    modePill.textContent = modeLabel;
    boardModePill.textContent = modeLabel;
    difficultyPill.textContent = difficulty.label;
    difficultyNote.textContent = difficulty.note;
    selectedCountNode.textContent = `${selectedCount} / ${maxPicks}`;
    patternCountNode.textContent = `${difficulty.autoPickCount} picks`;
    payoutEstimateNode.textContent = topLine ? `Top line ${topLine}x` : "Awaiting picks";
    estimateNode.textContent = topLine
      ? `${difficulty.label} profile can reach ${topLine}x with ${effectivePickCount} active picks.`
      : "Pick 1-10 numbers to unlock the next draw.";
    renderSelectedPicks();
    renderPayoutPreview();

    drawButton.disabled = isBusy || !canDraw;
    drawButton.textContent = isBusy
      ? "Drawing..."
      : activeMode === "auto"
        ? "Play Auto Draw"
        : "Play Draw";
    betInput.disabled = isBusy;
    difficultySelect.disabled = isBusy;
    modeButtons.forEach((button) => {
      button.disabled = isBusy;
    });
    modifierButtons.forEach((button) => {
      button.disabled = isBusy;
    });
    clearButton.disabled = isBusy || (!selectedCount && !drawnNumbers.length && !matchedNumbers.size);
    randomButton.disabled = isBusy;

    if (isBusy) {
      statusBadge.textContent = "Drawing";
      statusLine.textContent = Nightfall.statusCopy("keno", "draw_in_motion");
      playHint.textContent = "The board is resolving the current draw under house lights.";
      return;
    }

    if (selectedCount >= minPicks) {
      statusBadge.textContent = "Ready";
      statusLine.textContent = `${selectedCount} numbers selected. ${modeLabel} mode is live and the board is ready to draw.`;
      playHint.textContent = topLine
        ? `Ready to draw. Top line ${topLine}x with the current pattern.`
        : "Ready to draw with the current board.";
      return;
    }

    if (activeMode === "auto") {
      statusBadge.textContent = "Auto";
      statusLine.textContent = `Auto mode active. The board will fill ${difficulty.autoPickCount} random numbers before the next draw.`;
      playHint.textContent = `Auto mode will build a ${difficulty.autoPickCount}-pick board for the next play.`;
      return;
    }

    statusBadge.textContent = "Pick 1-10";
    statusLine.textContent = Nightfall.statusCopy("keno", "select_numbers");
    playHint.textContent = "Pick 1-10 numbers to unlock the next draw.";
  }

  function renderHistory() {
    historyContainer.innerHTML = "";

    if (!history.length) {
      historyContainer.innerHTML = '<p class="empty-state">No Keno draws recorded yet.</p>';
      sessionLastFiveNode.textContent = "0W / 0L";
      sessionBestNode.textContent = "0x";
      sessionHitRateNode.textContent = "0%";
      return;
    }

    history.forEach((entry) => {
      const payload = entry.resolvedPayload || {};
      const row = document.createElement("article");
      row.className = `keno-history-row ${entry.payout > entry.amount ? "is-win" : "is-loss"}`;
      row.innerHTML = `
        <div>
          <strong>${payload.matchCount || 0} matches</strong>
          <p>${payload.picks?.length || entry.betValue || 0} picks · ${new Date(entry.createdAt).toLocaleString()}</p>
        </div>
        <div class="keno-history-row-right">
          <span>${payload.multiplier || 0}x</span>
          <strong>${Nightfall.formatCredits(entry.payout || 0)}</strong>
        </div>
      `;
      historyContainer.append(row);
    });

    const recentEntries = history.slice(0, 5);
    const wins = recentEntries.filter((entry) => Number(entry.payout) > Number(entry.amount)).length;
    const losses = recentEntries.length - wins;
    const bestMultiplier = history.reduce((highest, entry) => {
      const multiplier = Number(entry.resolvedPayload?.multiplier) || 0;
      return Math.max(highest, multiplier);
    }, 0);
    const hitEntries = history.filter((entry) => (Number(entry.resolvedPayload?.matchCount) || 0) > 0).length;
    const hitRate = history.length ? Math.round((hitEntries / history.length) * 100) : 0;

    sessionLastFiveNode.textContent = `${wins}W / ${losses}L`;
    sessionBestNode.textContent = `${bestMultiplier}x`;
    sessionHitRateNode.textContent = `${hitRate}%`;
    renderLatestRecordedResult();
  }

  function renderDrawnNumbers() {
    drawnNumbersNode.innerHTML = "";

    if (!drawnNumbers.length) {
      drawnNumbersNode.innerHTML = '<span class="muted-copy">Drawn numbers will appear here after the next reveal.</span>';
      return;
    }

    drawnNumbers.forEach((value) => {
      const chip = document.createElement("span");
      chip.className = `keno-drawn-chip${matchedNumbers.has(value) ? " is-matched" : ""}`;
      chip.textContent = String(value);
      drawnNumbersNode.append(chip);
    });
  }

  async function loadConfig() {
    const payload = await Nightfall.api("/api/keno/config");
    config = payload.config;
    history = payload.history || [];
    profile = payload.user || profile;
    drawnNumbers = history[0]?.resolvedPayload?.drawNumbers || [];
    matchedNumbers = new Set();
    syncBetValue(selectedBet);
    updateHeader();
    renderChipRow();
    renderBoard();
    renderDrawnNumbers();
    renderHistory();
    updateStatus();
  }

  async function runDraw() {
    if (isBusy) {
      return;
    }

    try {
      let picks = Array.from(selectedNumbers);

      if (activeMode === "auto" && picks.length < (config?.pickLimits?.min || 1)) {
        picks = randomSelection(currentDifficulty().autoPickCount);
        selectedNumbers = new Set(picks);
        renderBoard();
      }

      if (picks.length < (config?.pickLimits?.min || 1)) {
        Nightfall.showToast(`Pick at least ${config.pickLimits.min} number before drawing.`, "error");
        updateStatus();
        return;
      }

      isBusy = true;
      syncBetValue(betInput.value);
      renderChipRow();
      renderBoard();
      updateStatus();
      Nightfall.playUiCue("ui-confirm");

      const payload = await Nightfall.api("/api/keno/draw", {
        method: "POST",
        body: {
          amount: selectedBet,
          picks
        }
      });

      profile = payload.user || profile;
      history = payload.history || [];
      drawnNumbers = payload.result.drawNumbers || [];
      matchedNumbers = new Set(payload.result.matches || []);
      selectedNumbers = new Set(payload.result.picks || picks);
      resultLabel.textContent = `${payload.result.matchCount} Matches`;
      resultCopy.textContent = payload.message;
      infoResultLabel.textContent = `${payload.result.matchCount} Matches`;
      infoResultCopy.textContent = payload.message;
      matchCountNode.textContent = String(payload.result.matchCount || 0);
      multiplierNode.textContent = `${payload.result.multiplier || 0}x`;
      payoutNode.textContent = Nightfall.formatCredits(payload.result.payout || 0);

      renderDrawnNumbers();
      renderBoard();
      renderHistory();

      if (payload.result.payout > 0 && window.NightfallCelebrations) {
        Nightfall.playUiCue("hand-win");
        NightfallCelebrations.celebrateWin({
          amount: payload.result.payout,
          anchor: board,
          label: `+${Nightfall.formatCredits(payload.result.payout)}`,
          game: "keno",
          intensity: payload.result.payout >= 1000 ? "big" : payload.result.payout >= 250 ? "medium" : "small"
        });
      } else {
        Nightfall.playUiCue("hand-lose");
      }
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    } finally {
      isBusy = false;
      updateHeader();
      renderChipRow();
      renderBoard();
      renderHistory();
      updateStatus();
    }
  }

  function clearBoardState() {
    selectedNumbers = new Set();
    drawnNumbers = [];
    matchedNumbers = new Set();
    resultLabel.textContent = "Waiting";
    resultCopy.textContent = "Fake credits only.";
    infoResultLabel.textContent = "Waiting";
    infoResultCopy.textContent = "Fake credits only.";
    matchCountNode.textContent = "0";
    multiplierNode.textContent = "0x";
    payoutNode.textContent = "0 cr";
    renderBoard();
    renderDrawnNumbers();
    updateStatus();
  }

  drawButton.addEventListener("click", runDraw);
  randomButton.addEventListener("click", () => {
    selectedNumbers = new Set(randomSelection(currentDifficulty().autoPickCount));
    drawnNumbers = [];
    matchedNumbers = new Set();
    Nightfall.playUiCue("chip-pickup");
    renderBoard();
    renderDrawnNumbers();
    updateStatus();
  });
  clearButton.addEventListener("click", clearBoardState);

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setMode(button.dataset.kenoMode);
      Nightfall.playUiCue("ui-click");
    });
  });

  modifierButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const nextValue = button.dataset.kenoModifier === "half"
        ? Math.floor(selectedBet / 2)
        : selectedBet * 2;
      syncBetValue(nextValue);
      renderChipRow();
      updateStatus();
      Nightfall.playUiCue("ui-click");
    });
  });

  difficultySelect.addEventListener("change", () => {
    updateStatus();
    Nightfall.playUiCue("ui-click");
  });

  betInput.addEventListener("change", () => {
    syncBetValue(betInput.value);
    renderChipRow();
    updateStatus();
  });

  footerActionButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.kenoFooterAction;

      if (action === "history" && historyPanel) {
        historyPanel.scrollIntoView({ behavior: "smooth", block: "start" });
      }

      if (action === "clear") {
        clearBoardState();
      }
    });
  });

  leaveButton.addEventListener("click", () => {
    window.location.href = "/dashboard.html";
  });

  setMode("manual");
  await loadConfig();
  renderSelectedPicks();
  renderPayoutPreview();
});
