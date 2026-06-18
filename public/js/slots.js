document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Preparing the slot machine."
  });

  if (!user) {
    return;
  }

  const symbolMeta = {
    SEVEN: { short: "7", label: "Seven", accent: "blood" },
    SKULL: { short: "SKL", label: "Skull", accent: "ivory" },
    BELL: { short: "BEL", label: "Bell", accent: "gold" },
    BAR: { short: "BAR", label: "Bar", accent: "brass" },
    MOON: { short: "MON", label: "Moon", accent: "forest" },
    CHIP: { short: "CHP", label: "Chip", accent: "ember" }
  };
  const paylinePatterns = [
    { id: 1, rows: [1, 1, 1, 1, 1] },
    { id: 2, rows: [0, 0, 0, 0, 0] },
    { id: 3, rows: [2, 2, 2, 2, 2] },
    { id: 4, rows: [0, 1, 2, 1, 0] },
    { id: 5, rows: [2, 1, 0, 1, 2] }
  ];
  const paytableNotes = [
    "5x Seven pays 24x per line",
    "5x Skull pays 20x per line",
    "5x Moon pays 16x per line",
    "5x Bell pays 14x per line",
    "5x Bar pays 12x per line",
    "5x Chip pays 10x per line"
  ];
  const reelWindow = document.querySelector("[data-slots-reel-window]");
  const reels = Array.from(document.querySelectorAll("[data-slot-reel]"));
  const statusLine = document.querySelector("[data-slots-status]");
  const resultLabel = document.querySelector("[data-slots-result-label]");
  const resultCopy = document.querySelector("[data-slots-result-copy]");
  const machineState = document.querySelector("[data-slots-machine-state]");
  const machineCopy = document.querySelector("[data-slots-machine-copy]");
  const payoutDisplay = document.querySelector("[data-slots-total-payout]");
  const payoutNote = document.querySelector("[data-slots-win-note]");
  const totalBetInput = document.querySelector("[data-slots-total-bet]");
  const amountPerLineInput = document.querySelector("[data-slots-amount-line]");
  const linesSelect = document.querySelector("[data-slots-lines]");
  const linesDisplay = document.querySelector("[data-slots-lines-display]");
  const lineBetDisplay = document.querySelector("[data-slots-line-bet-display]");
  const lastWinDisplay = document.querySelector("[data-slots-last-win]");
  const actionNote = document.querySelector("[data-slots-action-note]");
  const spinButton = document.querySelector("[data-slots-spin]");
  const modeButtons = Array.from(document.querySelectorAll("[data-slots-mode]"));
  const modifierButtons = Array.from(document.querySelectorAll("[data-slots-modifier]"));
  const utilityButtons = Array.from(document.querySelectorAll("[data-slots-utility]"));
  const activeLinesPill = document.querySelector("[data-slots-active-lines-pill]");
  const modeLabel = document.querySelector("[data-slots-mode-label]");
  const winningLineNode = document.querySelector("[data-slots-winning-line]");
  const summaryNode = document.querySelector("[data-slots-summary]");
  const allPaylineMarkers = Array.from(document.querySelectorAll("[data-payline-marker]"));

  let selectedMode = "manual";
  let isBusy = false;
  let autoRemaining = 0;
  let lastResult = null;
  let lastMessage = "Set your fake-credit bet and spin the machine.";
  const historyItems = [];
  const symbolCycle = Object.keys(symbolMeta);

  function currentLines() {
    const parsed = Number.parseInt(linesSelect.value, 10);
    return [1, 3, 5].includes(parsed) ? parsed : 3;
  }

  function currentAmountPerLine() {
    const parsed = Number.parseInt(amountPerLineInput.value, 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 100;
  }

  function totalBet() {
    return currentLines() * currentAmountPerLine();
  }

  function currentPaylines() {
    return paylinePatterns.slice(0, currentLines());
  }

  function symbolInfo(symbolId) {
    return symbolMeta[symbolId] || { short: symbolId, label: Nightfall.symbolLabel(symbolId), accent: "gold" };
  }

  function buildPlaceholderColumns() {
    return Array.from({ length: 5 }, (_, reelIndex) => (
      Array.from({ length: 3 }, (_, rowIndex) => symbolCycle[(reelIndex + rowIndex) % symbolCycle.length])
    ));
  }

  function winningPositionSet(result) {
    const positions = new Set();

    (result?.winningLines || []).forEach((line) => {
      (line.positions || []).forEach((position) => {
        positions.add(`${position.reelIndex}:${position.rowIndex}`);
      });
    });

    return positions;
  }

  function winningLineSet(result) {
    return new Set((result?.winningLines || []).map((line) => String(line.id)));
  }

  function renderPaylineMarkers(result = lastResult) {
    const active = new Set(currentPaylines().map((line) => String(line.id)));
    const winning = winningLineSet(result);

    allPaylineMarkers.forEach((marker) => {
      const lineId = marker.dataset.paylineMarker;
      marker.classList.toggle("is-active", active.has(lineId));
      marker.classList.toggle("is-winning", winning.has(lineId));
    });
  }

  function renderReels(columns, options = {}) {
    const winningPositions = options.winningPositions || winningPositionSet(lastResult);
    const isSpinning = Boolean(options.isSpinning);

    reels.forEach((reelNode, reelIndex) => {
      const column = columns[reelIndex] || [];
      reelNode.innerHTML = "";
      reelNode.classList.toggle("is-spinning", isSpinning);

      column.forEach((symbolId, rowIndex) => {
        const info = symbolInfo(symbolId);
        const cell = document.createElement("article");
        cell.className = `slots-cell is-accent-${info.accent}${isSpinning ? " is-reel-spinning" : ""}${winningPositions.has(`${reelIndex}:${rowIndex}`) ? " is-winning" : ""}`;
        cell.innerHTML = `
          <strong class="slots-cell-symbol">${info.short}</strong>
          <span class="slots-cell-label">${info.label}</span>
        `;
        reelNode.append(cell);
      });
    });
  }

  function updateReadout() {
    const lines = currentLines();
    const amountPerLine = currentAmountPerLine();
    const total = totalBet();

    totalBetInput.value = String(total);
    linesDisplay.textContent = String(lines);
    lineBetDisplay.textContent = Nightfall.formatCredits(amountPerLine);
    lastWinDisplay.textContent = Nightfall.formatCredits(lastResult?.payout || 0);
    activeLinesPill.textContent = `${lines} Line${lines === 1 ? "" : "s"} Active`;
    modeLabel.textContent = selectedMode === "auto" ? "Auto" : "Manual";

    if (!lastResult) {
      payoutDisplay.textContent = Nightfall.formatCredits(0);
      payoutNote.textContent = "No winning paylines yet.";
      winningLineNode.textContent = "None";
      summaryNode.textContent = "Ready for the next pull.";
      return;
    }

    payoutDisplay.textContent = Nightfall.formatCredits(lastResult.payout || 0);
    payoutNote.textContent = lastResult.winningLines?.length
      ? `${lastResult.winningLines.length} payline${lastResult.winningLines.length === 1 ? "" : "s"} connected.`
      : "No winning paylines on the last spin.";
    winningLineNode.textContent = lastResult.winningLines?.length
      ? `Line ${lastResult.winningLines.map((line) => line.id).join(", ")}`
      : "None";
    summaryNode.textContent = lastMessage;
  }

  function updateMachineHeader() {
    if (isBusy) {
      machineState.textContent = selectedMode === "auto" ? "Auto Spinning" : "Spinning";
      machineCopy.textContent = "Reels are cycling through the premium Nightfall machine frame.";
      return;
    }

    machineState.textContent = selectedMode === "auto" ? "Auto Ready" : "Idle";
    machineCopy.textContent = selectedMode === "auto"
      ? `Auto mode queued for ${autoRemaining || 5} spins at the current line setup.`
      : "Five reels. Three rows. Premium fake-credit paylines.";
  }

  function updateActionState() {
    const total = totalBet();
    const canSpin = !isBusy && total > 0;

    spinButton.disabled = !canSpin;

    if (isBusy && selectedMode === "auto" && autoRemaining > 0) {
      spinButton.textContent = `Stop Auto (${autoRemaining})`;
    } else if (selectedMode === "auto") {
      spinButton.textContent = "Start Auto";
    } else {
      spinButton.textContent = "Spin Reels";
    }

    actionNote.textContent = selectedMode === "auto"
      ? "Auto mode runs a short burst of spins with the current line setup."
      : "Manual mode spins one premium five-reel result at a time.";
  }

  function renderAll(columns = null) {
    renderReels(columns || lastResult?.columns || buildPlaceholderColumns());
    renderPaylineMarkers();
    updateReadout();
    updateMachineHeader();
    updateActionState();
  }

  function randomColumns() {
    return Array.from({ length: 5 }, (_, reelIndex) => (
      Array.from({ length: 3 }, (_, rowIndex) => symbolCycle[(reelIndex + rowIndex + Math.floor(Math.random() * symbolCycle.length)) % symbolCycle.length])
    ));
  }

  async function animateReels(resultColumns) {
    Nightfall.playUiCue("slots-spin");
    reelWindow?.classList.remove("is-win-highlight", "is-loss-muted");

    return new Promise((resolve) => {
      const settled = new Set();
      const interval = window.setInterval(() => {
        const liveColumns = resultColumns.map((column, reelIndex) => (
          settled.has(reelIndex)
            ? column
            : Array.from({ length: 3 }, (_, rowIndex) => symbolCycle[(reelIndex + rowIndex + Math.floor(Math.random() * symbolCycle.length)) % symbolCycle.length])
        ));
        renderReels(liveColumns, { isSpinning: true, winningPositions: new Set() });
      }, 90);

      resultColumns.forEach((column, reelIndex) => {
        window.setTimeout(() => {
          settled.add(reelIndex);
          Nightfall.playUiCue("reel-stop");

          if (settled.size === resultColumns.length) {
            window.clearInterval(interval);
            resolve();
          }
        }, 980 + (reelIndex * 160));
      });
    });
  }

  function addHistoryEntry(result, total, amountPerLine, lines) {
    const summary = `${result.rows[1].map((symbol) => Nightfall.symbolLabel(symbol)).join(" / ")} · ${Nightfall.formatCredits(total)} total · ${Nightfall.formatCredits(result.payout)} payout`;
    historyItems.unshift({
      summary,
      result,
      amountPerLine,
      lines,
      total
    });
    historyItems.splice(8);
  }

  async function toggleFullscreen() {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
      return;
    }

    await document.exitFullscreen?.();
  }

  async function performSpin() {
    const amountPerLine = currentAmountPerLine();
    const lines = currentLines();
    const total = totalBet();

    if (!amountPerLine || amountPerLine < 1) {
      Nightfall.showToast("Enter a valid fake-credit amount per line.", "error");
      return false;
    }

    isBusy = true;
    statusLine.textContent = Nightfall.statusCopy("slots", "spin_start");
    updateMachineHeader();
    updateActionState();

    try {
      const payload = await Nightfall.api("/api/slots/spin", {
        method: "POST",
        body: {
          amountPerLine,
          lines
        }
      });

      await animateReels(payload.result.columns);
      lastResult = payload.result;
      lastMessage = payload.message;
      addHistoryEntry(payload.result, total, amountPerLine, lines);
      Nightfall.renderCurrentUser(payload.user);

      renderReels(payload.result.columns, {
        winningPositions: winningPositionSet(payload.result)
      });

      statusLine.textContent = payload.message;
      resultLabel.textContent = payload.result.outcome === "jackpot"
        ? "Jackpot"
        : (payload.result.payout > 0 ? "Line Win" : "No Payout");
      resultCopy.textContent = payload.message;

      if (payload.result.payout > 0) {
        Nightfall.playUiCue("hand-win");

        if (window.NightfallCelebrations) {
          const net = Math.max(0, (payload.result.payout || 0) - total);
          NightfallCelebrations.celebrateWin({
            amount: net,
            anchor: reelWindow,
            label: `+${Nightfall.formatCredits(net)}`,
            game: "slots"
          });
        }

        reelWindow?.classList.add("is-win-highlight");
        window.setTimeout(() => reelWindow?.classList.remove("is-win-highlight"), 1800);
        Nightfall.showToast(payload.message, "success");
      } else {
        Nightfall.playUiCue("hand-lose");
        reelWindow?.classList.add("is-loss-muted");
        window.setTimeout(() => reelWindow?.classList.remove("is-loss-muted"), 1000);
        Nightfall.showToast(payload.message, "info");
      }

      renderAll(payload.result.columns);
      return true;
    } catch (error) {
      Nightfall.showToast(error.message, "error");
      statusLine.textContent = Nightfall.statusCopy("slots", "spin_rejected");
      return false;
    } finally {
      isBusy = false;
      updateMachineHeader();
      updateActionState();
    }
  }

  async function startAutoSpin() {
    autoRemaining = 5;
    updateActionState();

    while (selectedMode === "auto" && autoRemaining > 0) {
      const completed = await performSpin();

      if (!completed) {
        break;
      }

      autoRemaining -= 1;
      updateActionState();

      if (autoRemaining > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 220));
      }
    }

    autoRemaining = 0;
    updateActionState();
    updateMachineHeader();
  }

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (isBusy) {
        return;
      }

      selectedMode = button.dataset.slotsMode === "auto" ? "auto" : "manual";
      modeButtons.forEach((node) => {
        const isActive = node.dataset.slotsMode === selectedMode;
        node.classList.toggle("is-active", isActive);
        node.setAttribute("aria-pressed", String(isActive));
      });
      renderAll();
      Nightfall.playUiCue("ui-click");
    });
  });

  modifierButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (isBusy) {
        return;
      }

      const min = Number.parseInt(amountPerLineInput.min, 10) || 25;
      const max = 5000;
      const current = currentAmountPerLine();
      let next = current;

      if (button.dataset.slotsModifier === "half") {
        next = Math.max(min, Math.floor(current / 2));
      } else if (button.dataset.slotsModifier === "double") {
        next = Math.min(max, current * 2);
      } else if (button.dataset.slotsModifier === "max") {
        next = max;
      }

      amountPerLineInput.value = String(next);
      renderAll();
      Nightfall.playUiCue("ui-click");
    });
  });

  linesSelect.addEventListener("change", () => {
    renderAll();
  });

  amountPerLineInput.addEventListener("change", () => {
    amountPerLineInput.value = String(currentAmountPerLine());
    renderAll();
  });

  spinButton.addEventListener("click", async () => {
    if (isBusy && selectedMode === "auto") {
      autoRemaining = 0;
      updateActionState();
      return;
    }

    if (selectedMode === "auto") {
      await startAutoSpin();
      return;
    }

    await performSpin();
  });

  utilityButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      const action = button.dataset.slotsUtility;

      if (action === "paytable") {
        Nightfall.showToast(paytableNotes.join(" · "), "info");
        return;
      }

      if (action === "history") {
        const latest = historyItems[0];
        Nightfall.showToast(latest ? latest.summary : "No slot history yet.", "info");
        return;
      }

      if (action === "fullscreen") {
        try {
          await toggleFullscreen();
        } catch (error) {
          Nightfall.showToast("Fullscreen is not available here.", "error");
        }
      }
    });
  });

  resultLabel.textContent = "Ready";
  resultCopy.textContent = "Choose lines and amount per line, then spin the machine.";
  renderAll();
});
