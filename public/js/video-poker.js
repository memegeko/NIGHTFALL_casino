document.addEventListener("DOMContentLoaded", async () => {
  const currentUser = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Preparing Video Poker."
  });

  if (!currentUser) {
    return;
  }

  const cardsContainer = document.querySelector("[data-video-poker-cards]");
  const betInput = document.querySelector("[data-video-poker-bet]");
  const chipRow = document.querySelector("[data-video-poker-chip-row]");
  const actionButtons = Array.from(document.querySelectorAll("[data-video-poker-action]"));
  const clearButtons = Array.from(document.querySelectorAll("[data-video-poker-clear]"));
  const paytableContainer = document.querySelector("[data-video-poker-paytable]");
  const historyContainer = document.querySelector("[data-video-poker-history]");
  const statusLine = document.querySelector("[data-video-poker-status]");
  const resultLabel = document.querySelector("[data-video-poker-result-label]");
  const resultCopy = document.querySelector("[data-video-poker-result-copy]");
  const actionNote = document.querySelector("[data-video-poker-action-note]");
  const holdHint = document.querySelector("[data-video-poker-hold-hint]");
  const currentBetNode = document.querySelector("[data-video-poker-current-bet]");
  const handNameNode = document.querySelector("[data-video-poker-hand-name]");
  const payoutNode = document.querySelector("[data-video-poker-payout]");
  const modifierButtons = Array.from(document.querySelectorAll("[data-video-poker-modifier]"));
  const utilityButtons = Array.from(document.querySelectorAll("[data-video-poker-utility]"));
  const leaveButton = document.querySelector("[data-leave-mode]");

  let profile = { ...currentUser };
  let paytable = [];
  let history = [];
  let activeHand = null;
  let selectedBet = 50;
  let heldIndexes = new Set();
  let isBusy = false;
  let lastResolvedResult = null;

  function suitSymbol(suit) {
    if (suit === "hearts") {
      return "♥";
    }
    if (suit === "diamonds") {
      return "♦";
    }
    if (suit === "clubs") {
      return "♣";
    }
    return "♠";
  }

  function currentCards() {
    return activeHand?.cards || [];
  }

  function updateHeader() {
    Nightfall.renderCurrentUser(profile);
  }

  function setStatus(copy) {
    statusLine.textContent = copy;
  }

  function renderChipRow() {
    const options = [25, 50, 100, 200, 300, 500];
    chipRow.innerHTML = "";

    options.forEach((amount) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `plinko-chip-button${selectedBet === amount ? " is-selected" : ""}`;
      button.textContent = String(amount);
      button.disabled = Boolean(activeHand) || isBusy;
      button.addEventListener("click", () => {
        selectedBet = amount;
        betInput.value = String(amount);
        Nightfall.playUiCue("chip-pickup");
        renderChipRow();
        renderSummary();
      });
      chipRow.append(button);
    });
  }

  function renderPaytable(resultKey = null) {
    paytableContainer.innerHTML = "";
    const currentAmount = activeHand?.betAmount || selectedBet || 0;
    const head = document.createElement("div");
    head.className = "video-poker-paytable-head";
    head.innerHTML = `
      <span>Hand</span>
      <span>Pay</span>
      <span>Current</span>
    `;
    paytableContainer.append(head);

    paytable.forEach((entry) => {
      const row = document.createElement("div");
      row.className = `video-poker-paytable-row${resultKey === entry.key ? " is-winning-row" : ""}`;
      row.innerHTML = `
        <small>${entry.label}</small>
        <strong>${entry.multiplier}x</strong>
        <em>${Nightfall.formatCredits(entry.multiplier * currentAmount)}</em>
      `;
      paytableContainer.append(row);
    });
  }

  function renderCards() {
    const cards = currentCards();
    cardsContainer.innerHTML = "";

    if (!cards.length) {
      for (let index = 0; index < 5; index += 1) {
        const placeholder = document.createElement("article");
        placeholder.className = "video-poker-card is-placeholder";
        placeholder.innerHTML = `
          <div class="video-poker-card-back-copy">
            <span class="video-poker-card-badge">Idle</span>
            <strong>Nightfall</strong>
            <span>Video Poker</span>
          </div>
        `;
        cardsContainer.append(placeholder);
      }
      return;
    }

    cards.forEach((card, index) => {
      const node = document.createElement("button");
      node.type = "button";
      const isHeld = heldIndexes.has(index);
      const isRed = card.suit === "hearts" || card.suit === "diamonds";
      node.className = `video-poker-card${isHeld ? " is-held" : ""}${isRed ? " is-red" : ""}`;
      node.disabled = !activeHand || isBusy;
      node.innerHTML = `
        <span class="video-poker-card-badge">${isHeld ? "Hold" : "Ready"}</span>
        <span class="video-poker-card-suit">${suitSymbol(card.suit)}</span>
        <strong>${card.rank}</strong>
        <small>${card.suit}</small>
        <em>${isHeld ? "Locked for draw" : "Tap to hold"}</em>
      `;
      node.addEventListener("click", () => {
        if (!activeHand || isBusy) {
          return;
        }

        if (heldIndexes.has(index)) {
          heldIndexes.delete(index);
        } else {
          heldIndexes.add(index);
        }

        Nightfall.playUiCue("ui-click");
        renderCards();
        renderSummary(lastResolvedResult);
      });
      cardsContainer.append(node);
    });
  }

  function renderSummary(result = null) {
    currentBetNode.textContent = Nightfall.formatCredits(activeHand?.betAmount || selectedBet || 0);
    handNameNode.textContent = result?.handLabel || (activeHand ? "Waiting on draw" : "Waiting");
    payoutNode.textContent = Nightfall.formatCredits(result?.payout || 0);

    if (actionNote) {
      if (isBusy) {
        actionNote.textContent = "Resolving your fake-credit hand.";
      } else if (activeHand) {
        actionNote.textContent = heldIndexes.size
          ? `${heldIndexes.size} card${heldIndexes.size === 1 ? "" : "s"} held. Draw once to finish the hand.`
          : "Select any cards you want to keep, then draw once.";
      } else if (result?.payout > 0) {
        actionNote.textContent = `${result.handLabel} paid ${Nightfall.formatCredits(result.payout)} in fake credits.`;
      } else if (lastResolvedResult) {
        actionNote.textContent = `${lastResolvedResult.handLabel} resolved. Adjust the bet and deal again.`;
      } else {
        actionNote.textContent = "Deal five cards, hold what matters, and draw once.";
      }
    }

    if (holdHint) {
      if (activeHand) {
        holdHint.textContent = heldIndexes.size
          ? `${heldIndexes.size} held. Tap a held card again to release it before the draw.`
          : "Tap any dealt card to mark it HOLD before drawing.";
      } else if (result?.payout > 0) {
        holdHint.textContent = `${result.handLabel} connected on the draw.`;
      } else {
        holdHint.textContent = "Cards can be held after the deal and before the draw.";
      }
    }
  }

  function renderHistory() {
    if (!historyContainer) {
      return;
    }

    historyContainer.innerHTML = "";

    if (!history.length) {
      historyContainer.innerHTML = '<p class="empty-state">No Video Poker hands recorded yet.</p>';
      return;
    }

    history.slice(0, 8).forEach((entry) => {
      const payload = entry.resolvedPayload || {};
      const row = document.createElement("article");
      row.className = `video-poker-history-item ${entry.payout > entry.amount ? "is-win" : "is-loss"}`;
      row.innerHTML = `
        <div>
          <strong>${payload.handLabel || "No Payout"}</strong>
          <p>${Nightfall.formatCredits(entry.amount)} bet</p>
        </div>
        <span>${payload.multiplier || 0}x · ${Nightfall.formatCredits(entry.payout || 0)}</span>
      `;
      historyContainer.append(row);
    });
  }

  function updateControls() {
    const betAmount = Number.parseInt(betInput.value, 10);
    selectedBet = Number.isInteger(betAmount) ? betAmount : selectedBet;
    actionButtons.forEach((button) => {
      button.disabled = isBusy;
      button.textContent = activeHand ? "Draw Cards" : (isBusy ? "Working..." : "Deal Cards");
    });
    clearButtons.forEach((button) => {
      button.disabled = !activeHand || isBusy;
    });
    betInput.disabled = Boolean(activeHand) || isBusy;
    modifierButtons.forEach((button) => {
      button.disabled = Boolean(activeHand) || isBusy;
    });

    if (activeHand) {
      setStatus(Nightfall.statusCopy("video-poker", "hold_cards"));
    } else {
      setStatus(Nightfall.statusCopy("video-poker", "deal_ready"));
    }
  }

  async function loadState() {
    const payload = await Nightfall.api("/api/video-poker/state");
    paytable = payload.paytable || [];
    history = payload.history || [];
    activeHand = payload.activeHand;
    profile = payload.user || profile;
    heldIndexes = new Set();
    lastResolvedResult = history[0]?.resolvedPayload || null;
    updateHeader();
    if (!activeHand && lastResolvedResult) {
      resultLabel.textContent = lastResolvedResult.handLabel || "Resolved";
      resultCopy.textContent = `Latest payout: ${Nightfall.formatCredits(lastResolvedResult.payout || 0)} in fake credits.`;
    }
    renderChipRow();
    renderPaytable();
    renderCards();
    renderHistory();
    renderSummary();
    updateControls();
  }

  async function deal() {
    const amount = Number.parseInt(betInput.value, 10);

    try {
      isBusy = true;
      updateControls();
      Nightfall.playUiCue("card-deal");
      const payload = await Nightfall.api("/api/video-poker/deal", {
        method: "POST",
        body: { amount }
      });
      activeHand = payload.activeHand;
      profile = payload.user;
      heldIndexes = new Set();
      lastResolvedResult = null;
      resultLabel.textContent = "Cards Dealt";
      resultCopy.textContent = "Choose cards to hold, then draw once.";
      handNameNode.textContent = "Waiting on draw";
      payoutNode.textContent = Nightfall.formatCredits(0);
      renderPaytable();
      renderCards();
      renderSummary();
    } catch (error) {
      Nightfall.showToast(error.message, "error");
    } finally {
      isBusy = false;
      updateHeader();
      renderChipRow();
      updateControls();
    }
  }

  async function draw() {
    try {
      isBusy = true;
      updateControls();
      Nightfall.playUiCue("card-flip");
      const payload = await Nightfall.api("/api/video-poker/draw", {
        method: "POST",
        body: {
          heldIndexes: Array.from(heldIndexes)
        }
      });
      activeHand = null;
      history = payload.history || [];
      profile = payload.user;
      heldIndexes = new Set();
      lastResolvedResult = payload.result;
      resultLabel.textContent = payload.result.handLabel;
      resultCopy.textContent = payload.message;
      renderCardsFromResult(payload.finalCards, payload.result);
      renderPaytable(payload.result.handKey);
      renderSummary(payload.result);
      renderHistory();

      if (payload.result.payout > 0 && window.NightfallCelebrations) {
        Nightfall.playUiCue("hand-win");
        NightfallCelebrations.celebrateWin({
          amount: payload.result.payout,
          anchor: cardsContainer,
          label: `+${Nightfall.formatCredits(payload.result.payout)}`,
          game: "video-poker",
          intensity: payload.result.payout >= 1000 ? "big" : payload.result.payout >= 300 ? "medium" : "small"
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
      updateControls();
    }
  }

  function renderCardsFromResult(cards, result = null) {
    cardsContainer.innerHTML = "";
    cards.forEach((card) => {
      const node = document.createElement("article");
      const isRed = card.suit === "hearts" || card.suit === "diamonds";
      const isWinning = Boolean(result?.payout);
      node.className = `video-poker-card is-final${isWinning ? " is-winning" : ""}${isRed ? " is-red" : ""}`;
      node.innerHTML = `
        <span class="video-poker-card-badge">${isWinning ? "Win" : "Drawn"}</span>
        <span class="video-poker-card-suit">${suitSymbol(card.suit)}</span>
        <strong>${card.rank}</strong>
        <small>${card.suit}</small>
        <em>${isWinning ? result.handLabel : "Hand settled"}</em>
      `;
      cardsContainer.append(node);
    });
  }

  actionButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (activeHand) {
        draw();
        return;
      }

      deal();
    });
  });

  clearButtons.forEach((button) => {
    button.addEventListener("click", () => {
      heldIndexes = new Set();
      renderCards();
      renderSummary();
    });
  });

  betInput.addEventListener("change", () => {
    selectedBet = Number.parseInt(betInput.value, 10) || selectedBet;
    renderChipRow();
    renderSummary();
    renderPaytable();
  });

  modifierButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const current = Number.parseInt(betInput.value, 10) || selectedBet;
      const min = Number.parseInt(betInput.min, 10) || 25;
      const max = Number.parseInt(betInput.max, 10) || 500;
      let next = current;

      if (button.dataset.videoPokerModifier === "half") {
        next = Math.max(min, Math.floor(current / 2));
      } else if (button.dataset.videoPokerModifier === "double") {
        next = Math.min(max, current * 2);
      } else if (button.dataset.videoPokerModifier === "max") {
        next = max;
      }

      selectedBet = next;
      betInput.value = String(next);
      Nightfall.playUiCue("ui-click");
      renderChipRow();
      renderSummary(lastResolvedResult);
      renderPaytable();
    });
  });

  async function toggleFullscreen() {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
      return;
    }

    await document.exitFullscreen?.();
  }

  utilityButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      const action = button.dataset.videoPokerUtility;

      if (action === "paytable") {
        paytableContainer?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      if (action === "history") {
        if (historyContainer) {
          historyContainer.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
          return;
        }

        const latest = history[0]?.resolvedPayload;

        if (latest) {
          Nightfall.showToast(`Latest hand: ${latest.handLabel} for ${Nightfall.formatCredits(latest.payout || 0)}.`, "info");
        } else {
          Nightfall.showToast("No recent Video Poker hands yet.", "info");
        }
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

  leaveButton.addEventListener("click", () => {
    window.location.href = "/dashboard.html";
  });

  await loadState();
});
