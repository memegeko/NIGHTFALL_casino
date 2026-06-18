document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Preparing the Mines board."
  });

  if (!user) {
    return;
  }

  const totalTiles = 25;
  const boardNode = document.querySelector("[data-mines-board]");
  const amountInput = document.querySelector("[data-mines-amount]");
  const minesInput = document.querySelector("[data-mines-count]");
  const gemsCountNode = document.querySelector("[data-mines-gems-count]");
  const autoPanel = document.querySelector("[data-mines-auto-panel]");
  const autoPicksInput = document.querySelector("[data-mines-auto-picks]");
  const playButton = document.querySelector("[data-mines-play]");
  const randomButton = document.querySelector("[data-mines-random]");
  const modeButtons = Array.from(document.querySelectorAll("[data-mines-mode]"));
  const modifierButtons = Array.from(document.querySelectorAll("[data-mines-modifier]"));
  const statusNode = document.querySelector("[data-mines-status]");
  const progressNode = document.querySelector("[data-mines-progress]");
  const currentMultiplierNode = document.querySelector("[data-mines-current-multiplier]");
  const nextMultiplierNode = document.querySelector("[data-mines-next-multiplier]");
  const currentWinNode = document.querySelector("[data-mines-current-win]");
  const nextWinNode = document.querySelector("[data-mines-next-win]");
  const roundFeedNode = document.querySelector("[data-mines-round-feed]");
  const headerStateNode = document.querySelector("[data-mines-header-state]");
  const headerCopyNode = document.querySelector("[data-mines-header-copy]");
  const headerLimitsNode = document.querySelector("[data-mines-header-limits]");
  let config = null;
  let selectedMode = "manual";
  let activeRound = null;
  let resolvedRound = null;
  let lastSettledRound = null;
  let isBusy = false;
  let autoTimerId = null;
  let resolvedTimerId = null;

  function clearAutoTimer() {
    if (autoTimerId) {
      window.clearTimeout(autoTimerId);
      autoTimerId = null;
    }
  }

  function clearResolvedTimer() {
    if (resolvedTimerId) {
      window.clearTimeout(resolvedTimerId);
      resolvedTimerId = null;
    }
  }

  function currentAmount() {
    const parsed = Number.parseInt(amountInput.value, 10);
    const min = config?.minBet || 25;
    const max = config?.maxBet || 500;
    const safe = Number.isInteger(parsed) ? parsed : min;
    return Math.min(max, Math.max(min, safe));
  }

  function currentMineCount() {
    const parsed = Number.parseInt(minesInput.value, 10);
    const min = config?.minMines || 1;
    const max = config?.maxMines || 24;
    const safe = Number.isInteger(parsed) ? parsed : 5;
    return Math.min(max, Math.max(min, safe));
  }

  function currentGemCount() {
    return totalTiles - currentMineCount();
  }

  function currentAutoTarget() {
    const parsed = Number.parseInt(autoPicksInput.value, 10);
    const cap = activeRound ? activeRound.gems : currentGemCount();
    const safe = Number.isInteger(parsed) ? parsed : 3;
    return Math.min(cap, Math.max(1, safe));
  }

  function multiplierForRevealCount(mineCount, revealCount) {
    if (!config || revealCount <= 0) {
      return 1;
    }

    const safeTiles = totalTiles - mineCount;
    let multiplier = config.houseEdge || 0.97;

    for (let step = 0; step < revealCount; step += 1) {
      multiplier *= (totalTiles - step) / (safeTiles - step);
    }

    return Math.round(multiplier * 10000) / 10000;
  }

  function payoutForRevealCount(amount, mineCount, revealCount) {
    if (revealCount <= 0) {
      return 0;
    }

    return Math.max(0, Math.floor(amount * multiplierForRevealCount(mineCount, revealCount)));
  }

  function emptyBoard() {
    return Array.from({ length: totalTiles }, (_, index) => ({
      index,
      kind: "hidden",
      revealed: false
    }));
  }

  function displayRound() {
    return activeRound || resolvedRound;
  }

  function boardTiles() {
    return displayRound()?.board || emptyBoard();
  }

  function safeHiddenIndexes() {
    if (!activeRound) {
      return [];
    }

    return activeRound.board
      .filter((tile) => !tile.revealed)
      .map((tile) => tile.index);
  }

  function randomHiddenIndex() {
    const hidden = safeHiddenIndexes();

    if (!hidden.length) {
      return null;
    }

    return hidden[Math.floor(Math.random() * hidden.length)];
  }

  function formatMultiplier(value) {
    return `${Number(value || 1).toFixed(2)}x`;
  }

  function scheduleResolvedReset() {
    clearResolvedTimer();

    if (!resolvedRound) {
      return;
    }

    resolvedTimerId = window.setTimeout(() => {
      resolvedRound = null;
      renderAll();
    }, 3200);
  }

  function syncPayload(payload, options = {}) {
    config = payload.config || config;
    activeRound = payload.activeRound || null;

    if (payload.user) {
      Nightfall.renderCurrentUser(payload.user);
    }

    if (payload.result) {
      resolvedRound = payload.result;
      lastSettledRound = payload.result;
      scheduleResolvedReset();
    } else if (!activeRound && options.clearResolved) {
      resolvedRound = null;
    }
  }

  function boardStatusCopy() {
    if (isBusy && activeRound) {
      return "Working the board under low light...";
    }

    if (activeRound) {
      if (activeRound.revealedCount <= 0) {
        return Nightfall.statusCopy("mines", "round_live");
      }

      if (activeRound.canCashout) {
        return `${Nightfall.statusCopy("mines", "cashout_ready")} ${formatMultiplier(activeRound.currentMultiplier)} live.`;
      }
    }

    if (resolvedRound) {
      if (resolvedRound.state === "lose") {
        return Nightfall.statusCopy("mines", "mine_hit");
      }

      return Nightfall.statusCopy("mines", resolvedRound.cashout ? "cashout_locked" : "safe_pick");
    }

    if (lastSettledRound) {
      if (lastSettledRound.state === "lose") {
        return "Previous board burned. Reset the wager and try again.";
      }

      return `Previous cashout locked at ${Nightfall.formatCredits(lastSettledRound.payout || 0)}.`;
    }

    return Nightfall.statusCopy("mines", "round_ready");
  }

  function handleTileClick(tileIndex) {
    console.log("[Mines] tile clicked:", tileIndex);

    if (!Number.isInteger(tileIndex) || !activeRound || isBusy) {
      return;
    }

    const tile = activeRound.board?.[tileIndex];

    if (!tile || tile.revealed) {
      return;
    }

    revealTile(tileIndex);
  }

  function renderBoard() {
    if (!boardNode) {
      return;
    }

    const liveTiles = boardTiles();
    const round = displayRound();
    const roundActive = Boolean(activeRound);

    boardNode.innerHTML = "";

    liveTiles.forEach((tile) => {
      const button = document.createElement("button");
      const isGem = tile.kind === "gem";
      const isMine = tile.kind === "mine";
      const tileLocked = !roundActive || isBusy || tile.revealed;
      const label = tile.revealed
        ? (isMine ? "Mine" : "Gem")
        : "Pick";
      const mark = tile.revealed
        ? (isMine ? "M" : "G")
        : "";

      button.type = "button";
      button.className = [
        "mines-tile",
        tile.revealed ? "is-revealed" : "is-hidden",
        isGem ? "is-gem" : "",
        isMine ? "is-mine" : "",
        tile.hit ? "is-hit-mine" : "",
        tileLocked ? "is-locked" : "",
        !roundActive && round ? "is-settled" : ""
      ].filter(Boolean).join(" ");
      button.setAttribute("data-tile-index", String(tile.index));
      button.setAttribute("aria-disabled", String(tileLocked));
      button.disabled = tileLocked;
      button.innerHTML = `
        <span class="mines-tile-core">
          <span class="mines-tile-mark">${mark}</span>
          <span class="mines-tile-label">${label}</span>
        </span>
      `;
      button.addEventListener("click", () => {
        handleTileClick(tile.index);
      });

      boardNode.append(button);
    });
  }

  function renderReadout() {
    const previewAmount = currentAmount();
    const previewMines = currentMineCount();
    const previewNextMultiplier = multiplierForRevealCount(previewMines, 1);
    const previewNextPayout = payoutForRevealCount(previewAmount, previewMines, 1);
    const live = activeRound;
    const settled = resolvedRound || lastSettledRound;

    if (gemsCountNode) {
      gemsCountNode.textContent = String(live ? live.gems : currentGemCount());
    }
    if (progressNode) {
      progressNode.textContent = live
        ? `${live.revealedCount} / ${live.gems} safe tiles`
        : `0 / ${currentGemCount()} safe tiles`;
    }
    if (live) {
      if (currentMultiplierNode) {
        currentMultiplierNode.textContent = formatMultiplier(live.currentMultiplier);
      }
      if (nextMultiplierNode) {
        nextMultiplierNode.textContent = formatMultiplier(live.nextMultiplier);
      }
      if (currentWinNode) {
        currentWinNode.textContent = Nightfall.formatCredits(live.currentPayout || 0);
      }
      if (nextWinNode) {
        nextWinNode.textContent = Nightfall.formatCredits(live.nextPayout || 0);
      }
      if (roundFeedNode) {
        roundFeedNode.textContent = live.revealedCount > 0
          ? `${live.revealedCount} gem${live.revealedCount === 1 ? "" : "s"} locked. Cashout is live.`
          : "Round opened. Pick a tile to reveal the first gem.";
      }
    } else if (settled) {
      if (currentMultiplierNode) {
        currentMultiplierNode.textContent = formatMultiplier(settled.multiplier || 1);
      }
      if (nextMultiplierNode) {
        nextMultiplierNode.textContent = formatMultiplier(previewNextMultiplier);
      }
      if (currentWinNode) {
        currentWinNode.textContent = Nightfall.formatCredits(settled.payout || 0);
      }
      if (nextWinNode) {
        nextWinNode.textContent = Nightfall.formatCredits(previewNextPayout);
      }
      if (roundFeedNode) {
        roundFeedNode.textContent = settled.state === "lose"
          ? "Mine hit. The field is resetting for the next round."
          : `Round settled for ${Nightfall.formatCredits(settled.payout || 0)}.`;
      }
    } else {
      if (currentMultiplierNode) {
        currentMultiplierNode.textContent = formatMultiplier(1);
      }
      if (nextMultiplierNode) {
        nextMultiplierNode.textContent = formatMultiplier(previewNextMultiplier);
      }
      if (currentWinNode) {
        currentWinNode.textContent = Nightfall.formatCredits(0);
      }
      if (nextWinNode) {
        nextWinNode.textContent = Nightfall.formatCredits(previewNextPayout);
      }
      if (roundFeedNode) {
        roundFeedNode.textContent = `First safe tile would move the board to ${formatMultiplier(previewNextMultiplier)}.`;
      }
    }
  }

  function renderHeader() {
    if (!headerStateNode || !headerCopyNode || !headerLimitsNode) {
      return;
    }

    if (activeRound) {
      headerStateNode.textContent = activeRound.canCashout ? "Cashout Live" : "Round Live";
      headerCopyNode.textContent = activeRound.canCashout
        ? `${activeRound.revealedCount} safe revealed. ${Nightfall.formatCredits(activeRound.currentPayout)} is ready to lock.`
        : "The minefield is armed. Pick the first tile to start the climb.";
      headerLimitsNode.textContent = `${activeRound.mines} mines · ${activeRound.gems} gems`;
      return;
    }

    if (lastSettledRound) {
      headerStateNode.textContent = lastSettledRound.state === "lose" ? "Mine Hit" : "Round Settled";
      headerCopyNode.textContent = lastSettledRound.state === "lose"
        ? `The last board ended on a mine after ${lastSettledRound.revealedCount} safe picks.`
        : `The last board locked ${Nightfall.formatCredits(lastSettledRound.payout || 0)} at ${formatMultiplier(lastSettledRound.multiplier || 1)}.`;
      headerLimitsNode.textContent = `${currentMineCount()} mines available · ${currentGemCount()} gems ready`;
      return;
    }

    headerStateNode.textContent = "Ready";
    headerCopyNode.textContent = "Set your wager and mine count before opening the board.";
    headerLimitsNode.textContent = `${currentMineCount()} mines armed · ${currentGemCount()} gems open`;
  }

  function renderControls() {
    const roundLocked = Boolean(activeRound);
    const autoMode = selectedMode === "auto";

    autoPanel.hidden = !autoMode;
    amountInput.value = String(currentAmount());
    minesInput.value = String(currentMineCount());
    autoPicksInput.value = String(currentAutoTarget());

    amountInput.disabled = roundLocked || isBusy;
    minesInput.disabled = roundLocked || isBusy;
    autoPicksInput.disabled = roundLocked || isBusy;

    modeButtons.forEach((button) => {
      const isActive = button.dataset.minesMode === selectedMode;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
      button.disabled = roundLocked || isBusy;
    });

    modifierButtons.forEach((button) => {
      button.disabled = roundLocked || isBusy;
    });

    if (isBusy) {
      playButton.textContent = "Working...";
      playButton.disabled = true;
    } else if (activeRound) {
      if (selectedMode === "auto") {
        playButton.textContent = activeRound.canCashout ? "Auto Running" : "Opening Board";
        playButton.disabled = true;
      } else if (activeRound.canCashout) {
        playButton.textContent = "Cash Out";
        playButton.disabled = false;
      } else {
        playButton.textContent = "Round Live";
        playButton.disabled = true;
      }
    } else {
      playButton.textContent = selectedMode === "auto" ? "Start Auto" : "Play Round";
      playButton.disabled = false;
    }

    randomButton.textContent = activeRound ? "Reveal Random Tile" : "Random Pick";
    randomButton.disabled = isBusy;
  }

  function renderStatus() {
    statusNode.textContent = boardStatusCopy();
  }

  function renderAll() {
    renderControls();
    renderHeader();
    renderStatus();
    renderReadout();
    renderBoard();
  }

  async function fetchState() {
    const payload = await Nightfall.api("/api/mines/state");
    syncPayload(payload, { clearResolved: true });
    renderAll();
  }

  async function startRound() {
    if (isBusy || activeRound) {
      return false;
    }

    isBusy = true;
    clearAutoTimer();
    clearResolvedTimer();
    resolvedRound = null;
    renderAll();

    try {
      const payload = await Nightfall.api("/api/mines/start", {
        method: "POST",
        body: {
          amount: currentAmount(),
          mines: currentMineCount()
        }
      });

      syncPayload(payload, { clearResolved: true });
      Nightfall.playUiCue("ui-confirm");
      Nightfall.announceStatus("mines", "round_live", {}, {
        title: "Board armed",
        label: "Mines Announcer"
      });
      renderAll();
      return true;
    } catch (error) {
      Nightfall.showToast(error.message, "error");
      renderAll();
      return false;
    } finally {
      isBusy = false;
      renderAll();
    }
  }

  async function revealTile(tileIndex) {
    if (isBusy || !activeRound) {
      return;
    }

    let shouldContinueAuto = false;
    isBusy = true;
    clearAutoTimer();
    renderAll();

    try {
      const payload = await Nightfall.api("/api/mines/reveal", {
        method: "POST",
        body: {
          tileIndex
        }
      });

      syncPayload(payload);
      roundFeedNode.textContent = payload.message;

      if (payload.result) {
        if (payload.result.state === "lose") {
          Nightfall.playUiCue("hand-lose");
          Nightfall.announceStatus("mines", "mine_hit", {}, {
            title: "Mine hit",
            label: "Mines Announcer"
          });
          Nightfall.showToast(payload.message, "error");
        } else {
          Nightfall.playUiCue("hand-win");
          Nightfall.announceStatus("mines", "cashout_locked", {}, {
            title: "Board cleared",
            label: "Mines Announcer"
          });
          if (window.NightfallCelebrations) {
            NightfallCelebrations.celebrateWin({
              amount: payload.result.net || payload.result.payout || 0,
              anchor: boardNode,
              label: `+${Nightfall.formatCredits(payload.result.payout || 0)}`,
              game: "mines"
            });
          }
          Nightfall.showToast(payload.message, "success");
        }
      } else {
        Nightfall.playUiCue("ui-click");
        Nightfall.announceStatus("mines", activeRound?.canCashout ? "cashout_ready" : "safe_pick", {}, {
          title: "Safe reveal",
          label: "Mines Announcer",
          stinger: false
        });
        shouldContinueAuto = selectedMode === "auto";
      }

      renderAll();
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    } finally {
      isBusy = false;
      renderAll();

      if (shouldContinueAuto && activeRound) {
        queueAutoTurn();
      }
    }
  }

  async function revealRandomTile() {
    const tileIndex = randomHiddenIndex();

    if (!activeRound || tileIndex === null) {
      return;
    }

    await revealTile(tileIndex);
  }

  async function cashoutRound() {
    if (isBusy || !activeRound || !activeRound.canCashout) {
      return;
    }

    isBusy = true;
    clearAutoTimer();
    renderAll();

    try {
      const payload = await Nightfall.api("/api/mines/cashout", {
        method: "POST"
      });

      syncPayload(payload);
      Nightfall.playUiCue("hand-win");
      Nightfall.announceStatus("mines", "cashout_locked", {}, {
        title: "Cashout locked",
        label: "Mines Announcer"
      });
      Nightfall.showToast(payload.message, "success");

      if (payload.result && window.NightfallCelebrations) {
        NightfallCelebrations.celebrateWin({
          amount: payload.result.net || payload.result.payout || 0,
          anchor: boardNode,
          label: `+${Nightfall.formatCredits(payload.result.payout || 0)}`,
          game: "mines"
        });
      }

      renderAll();
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    } finally {
      isBusy = false;
      renderAll();
    }
  }

  function queueAutoTurn() {
    clearAutoTimer();

    if (selectedMode !== "auto" || !activeRound || isBusy) {
      return;
    }

    autoTimerId = window.setTimeout(async () => {
      autoTimerId = null;

      if (!activeRound || isBusy || selectedMode !== "auto") {
        return;
      }

      if (activeRound.canCashout && activeRound.revealedCount >= currentAutoTarget()) {
        await cashoutRound();
        return;
      }

      await revealRandomTile();
    }, activeRound.revealedCount > 0 ? 720 : 480);
  }

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (isBusy || activeRound) {
        return;
      }

      selectedMode = button.dataset.minesMode === "auto" ? "auto" : "manual";
      clearAutoTimer();
      renderAll();
      Nightfall.playUiCue("ui-click");
    });
  });

  modifierButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (isBusy || activeRound) {
        return;
      }

      const min = config?.minBet || 25;
      const max = config?.maxBet || 500;
      const current = currentAmount();
      let next = current;

      if (button.dataset.minesModifier === "half") {
        next = Math.max(min, Math.floor(current / 2));
      } else if (button.dataset.minesModifier === "double") {
        next = Math.min(max, current * 2);
      } else if (button.dataset.minesModifier === "max") {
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

  minesInput.addEventListener("change", () => {
    minesInput.value = String(currentMineCount());
    if (currentAutoTarget() > currentGemCount()) {
      autoPicksInput.value = String(currentGemCount());
    }
    renderAll();
  });

  autoPicksInput.addEventListener("change", () => {
    autoPicksInput.value = String(currentAutoTarget());
    renderAll();
  });

  playButton.addEventListener("click", async () => {
    if (activeRound?.canCashout) {
      await cashoutRound();
      return;
    }

    const started = await startRound();

    if (started && selectedMode === "auto") {
      queueAutoTurn();
    }
  });

  randomButton.addEventListener("click", async () => {
    if (activeRound) {
      await revealRandomTile();
      return;
    }

    const started = await startRound();

    if (!started) {
      return;
    }

    if (selectedMode === "auto") {
      queueAutoTurn();
      return;
    }

    await revealRandomTile();
  });

  renderAll();

  try {
    await fetchState();
  } catch (error) {
    Nightfall.showToast(error.message, "error");
  }
});
