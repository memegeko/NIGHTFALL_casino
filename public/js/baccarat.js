document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Joining the baccarat salon."
  });

  if (!user) {
    return;
  }

  const roomId = Number.parseInt(Nightfall.query("roomId"), 10);
  const roomCode = Nightfall.query("code") || "";

  if (!Number.isInteger(roomId)) {
    Nightfall.showToast("Missing baccarat room id.", "error");
    window.location.href = "/lobby.html?gameType=baccarat";
    return;
  }

  const zoneDefinitions = [
    { key: "player", label: "Player", copy: "Player hand to finish closer to 9." },
    { key: "tie", label: "Tie", copy: "Both hands finish on the same total." },
    { key: "banker", label: "Banker", copy: "Banker hand to finish closer to 9." }
  ];
  const roomName = document.querySelector("[data-room-name]");
  const roomMeta = document.querySelector("[data-room-meta]");
  const privateRoomCode = document.querySelector("[data-private-room-code]");
  const roomCodeToggle = document.querySelector("[data-room-code-toggle]");
  const roomCodeValue = document.querySelector("[data-room-code-value]");
  const tableBlock = document.querySelector(".baccarat-table-block");
  const mainStage = document.querySelector(".baccarat-main-stage");
  const statusLine = document.querySelector("[data-table-status]");
  const phaseLabel = document.querySelector("[data-phase-label]");
  const phaseCopy = document.querySelector("[data-phase-copy]");
  const outcomeLabel = document.querySelector("[data-outcome-label]");
  const outcomeCopy = document.querySelector("[data-outcome-copy]");
  const naturalLabel = document.querySelector("[data-natural-label]");
  const naturalCopy = document.querySelector("[data-natural-copy]");
  const tablePhase = document.querySelector("[data-table-phase]");
  const tableOutcome = document.querySelector("[data-table-outcome]");
  const tableOutcomeCopy = document.querySelector("[data-table-outcome-copy]");
  const outcomeLabelSecondary = document.querySelector("[data-outcome-label-secondary]");
  const playerTotal = document.querySelector("[data-player-total]");
  const bankerTotal = document.querySelector("[data-banker-total]");
  const playerCards = document.querySelector("[data-player-cards]");
  const bankerCards = document.querySelector("[data-banker-cards]");
  const feed = document.querySelector("[data-activity-feed]");
  const chatForm = document.querySelector("[data-chat-form]");
  const chatInput = document.querySelector("[data-chat-input]");
  const feedPanel = document.querySelector(".baccarat-feed-panel");
  const chipTray = document.querySelector("[data-chip-tray]");
  const pendingTotal = document.querySelector("[data-pending-total]");
  const confirmedTotal = document.querySelector("[data-confirmed-total]");
  const committedTotal = document.querySelector("[data-committed-total]");
  const selectionLabel = document.querySelector("[data-selection-label]");
  const selectionCopy = document.querySelector("[data-selection-copy]");
  const resultNet = document.querySelector("[data-result-net]");
  const resultSummary = document.querySelector("[data-result-summary]");
  const limits = document.querySelector("[data-table-limits] strong");
  const leaveButton = document.querySelector("[data-leave-room-button]");
  const unseatButton = document.querySelector("[data-unseat-button]");
  const confirmButton = document.querySelector("[data-confirm-bets]");
  const clearButton = document.querySelector("[data-clear-bets]");
  const undoButton = document.querySelector("[data-undo-bets]");
  const repeatButton = document.querySelector("[data-repeat-bets]");
  const chipAmountInput = document.querySelector("[data-chip-amount]");
  const chipPrevButton = document.querySelector("[data-chip-prev]");
  const chipNextButton = document.querySelector("[data-chip-next]");
  const chipModifierButtons = Array.from(document.querySelectorAll("[data-chip-modifier]"));
  const modeButtons = Array.from(document.querySelectorAll("[data-baccarat-mode]"));
  const utilityButtons = Array.from(document.querySelectorAll("[data-baccarat-utility]"));
  const playHint = document.querySelector("[data-baccarat-play-hint]");
  const chipConsole = document.querySelector(".baccarat-chip-console");
  const actionConsole = document.querySelector(".baccarat-action-console");
  const seatNodes = Array.from(document.querySelectorAll("[data-seat-slot]"));
  const zones = Array.from(document.querySelectorAll("[data-zone-key]"));
  const zoneTotals = Object.fromEntries(
    zoneDefinitions.map((zone) => [zone.key, document.querySelector(`[data-zone-total="${zone.key}"]`)])
  );

  let socket = null;
  let snapshot = null;
  let selectedChipValue = null;
  let selectedZoneKey = null;
  let selectedMode = "manual";
  let roomCodeVisible = false;
  let chipValues = [50, 100, 250, 500, 1000];
  let chipCarouselStart = 0;
  let lastConfirmedPattern = [];
  let lastResultSignature = "";
  let lastAutoCycle = null;
  let dealCueTimers = [];
  let resultAnimationTimer = null;
  const spectatorPanel = feedPanel ? document.createElement("section") : null;

  if (spectatorPanel && feed) {
    spectatorPanel.className = "spectator-strip-shell";
    feedPanel.insertBefore(spectatorPanel, feed);
  }

  if (feedPanel && chatForm) {
    const quickChatBar = Nightfall.createQuickChatBar((presetKey) => {
      if (socket) {
        socket.emit("room:quick-chat", { presetKey });
      }
    });
    feedPanel.insertBefore(quickChatBar, chatForm);
  }

  zones.forEach((zone) => {
    if (zone.querySelector(".baccarat-zone-stack")) {
      return;
    }

    const stack = document.createElement("div");
    stack.className = "baccarat-zone-stack";

    const state = document.createElement("div");
    state.className = "baccarat-zone-state";

    zone.append(stack, state);
  });

  function initials(value) {
    return String(value || "P")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");
  }

  function handSignature(cards = []) {
    return cards.map((card) => card.label || `${card.rank}-${card.suit}`).join("|") || "empty";
  }

  function clearDealCueTimers() {
    dealCueTimers.forEach((timer) => window.clearTimeout(timer));
    dealCueTimers = [];
  }

  function clearResultAnimationTimer() {
    if (resultAnimationTimer) {
      window.cancelAnimationFrame(resultAnimationTimer);
      resultAnimationTimer = null;
    }
  }

  function scheduleDealAudio(state) {
    clearDealCueTimers();

    const totalCards = (state.playerHand?.length || 0) + (state.bankerHand?.length || 0);

    if (!totalCards) {
      return;
    }

    for (let index = 0; index < totalCards; index += 1) {
      const delay = index < 4 ? index * 120 : 520 + ((index - 4) * 180);
      dealCueTimers.push(window.setTimeout(() => {
        Nightfall.playUiCue("baccarat-deal");
      }, delay));
    }
  }

  function currentPlayerRow() {
    return (snapshot?.players || []).find((player) => player.userId === user.id) || null;
  }

  function isSeatedPlayer() {
    return Boolean(currentPlayerRow() && !currentPlayerRow().isSpectator);
  }

  function spectators() {
    return snapshot?.spectators || (snapshot?.players || []).filter((player) => player.isSpectator);
  }

  function canEdit() {
    return Boolean(
      snapshot &&
      snapshot.room.gameType === "baccarat" &&
      snapshot.gameState.phase === "betting" &&
      isSeatedPlayer()
    );
  }

  function chipBounds() {
    return {
      min: snapshot?.room?.minBet || Math.min(...chipValues),
      max: snapshot?.room?.maxBet || Math.max(...chipValues)
    };
  }

  function clampChipValue(value) {
    const parsed = Number.parseInt(value, 10);
    const { min, max } = chipBounds();

    if (!Number.isInteger(parsed)) {
      return selectedChipValue || min;
    }

    return Math.min(max, Math.max(min, parsed));
  }

  function visibleChipCount() {
    return window.innerWidth <= 760 ? 2 : 3;
  }

  function ensureChipVisible() {
    const count = visibleChipCount();
    const selectedIndex = chipValues.indexOf(selectedChipValue);

    if (selectedIndex === -1) {
      chipCarouselStart = Math.min(chipCarouselStart, Math.max(0, chipValues.length - count));
      return;
    }

    if (selectedIndex < chipCarouselStart) {
      chipCarouselStart = selectedIndex;
    }

    if (selectedIndex >= chipCarouselStart + count) {
      chipCarouselStart = selectedIndex - count + 1;
    }
  }

  function pendingMine() {
    return (snapshot?.gameState?.pendingBets || []).filter((bet) => bet.userId === user.id);
  }

  function confirmedMine() {
    return (snapshot?.gameState?.confirmedBets || []).filter((bet) => bet.userId === user.id);
  }

  function totalFor(list) {
    return list.reduce((sum, entry) => sum + entry.amount, 0);
  }

  function formatShortTime(iso) {
    if (!iso) {
      return "";
    }

    const date = new Date(iso);
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function updatePrivateRoomCode() {
    if (!snapshot || !privateRoomCode || !roomCodeToggle || !roomCodeValue) {
      return;
    }

    privateRoomCode.hidden = !snapshot.room.isPrivate;

    if (!snapshot.room.isPrivate) {
      roomCodeVisible = false;
      roomCodeValue.hidden = true;
      roomCodeToggle.textContent = "Show Room Code";
      return;
    }

    roomCodeValue.textContent = `Code ${snapshot.room.code}`;
    roomCodeValue.hidden = !roomCodeVisible;
    roomCodeToggle.textContent = roomCodeVisible ? "Hide Room Code" : "Show Room Code";
  }

  function renderChipTray() {
    chipTray.innerHTML = "";
    ensureChipVisible();
    const count = visibleChipCount();
    const visibleValues = chipValues.slice(chipCarouselStart, chipCarouselStart + count);

    visibleValues.forEach((value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `baccarat-chip${selectedChipValue === value ? " is-selected" : ""}`;
      button.textContent = Nightfall.formatCredits(value);
      button.addEventListener("click", () => {
        selectedChipValue = value;
        Nightfall.playUiCue("chip-pickup");
        button.classList.add("is-pulse");
        window.setTimeout(() => button.classList.remove("is-pulse"), 320);
        if (chipAmountInput) {
          chipAmountInput.value = String(value);
        }
        renderChipTray();
        updateSelectionCopy();
      });
      chipTray.append(button);
    });

    if (chipPrevButton) {
      chipPrevButton.disabled = chipCarouselStart <= 0;
    }

    if (chipNextButton) {
      chipNextButton.disabled = chipCarouselStart + count >= chipValues.length;
    }
  }

  function updateSelectionCopy() {
    const zone = zoneDefinitions.find((entry) => entry.key === selectedZoneKey);
    const state = snapshot?.gameState;
    const phase = state?.phase || "betting";

    if (!zone) {
      selectionLabel.textContent = "No zone selected";
      selectionCopy.textContent = selectedChipValue
        ? `Selected chip: ${Nightfall.formatCredits(selectedChipValue)}. Choose Player, Banker, or Tie.`
        : "Select a chip, then click Player, Banker, or Tie to stage a fake-credit bet.";
      if (playHint) {
        playHint.textContent = selectedMode === "auto"
          ? "Auto mode will repeat your last confirmed pattern when betting reopens."
          : "Select a chip, choose a side, then press Play Bets to lock the round.";
      }
      return;
    }

    selectionLabel.textContent = `${zone.label}${selectedChipValue ? ` · ${Nightfall.formatCredits(selectedChipValue)}` : ""}`;

    if (phase !== "betting") {
      selectionCopy.textContent = "Betting is closed for the current round. Watch the cards and result presentation.";
      if (playHint) {
        playHint.textContent = "Betting is locked while the salon resolves the current round.";
      }
      return;
    }

    const pendingForZone = pendingMine()
      .filter((bet) => bet.zoneKey === zone.key)
      .reduce((sum, bet) => sum + bet.amount, 0);
    const confirmedForZone = confirmedMine()
      .filter((bet) => bet.zoneKey === zone.key)
      .reduce((sum, bet) => sum + bet.amount, 0);

    if (pendingForZone > 0) {
      selectionCopy.textContent = `${zone.copy} Pending on this side: ${Nightfall.formatCredits(pendingForZone)}.`;
    } else if (confirmedForZone > 0) {
      selectionCopy.textContent = `${zone.copy} Locked on this side: ${Nightfall.formatCredits(confirmedForZone)}.`;
    } else {
      selectionCopy.textContent = zone.copy;
    }

    if (playHint) {
      playHint.textContent = selectedMode === "auto"
        ? "Auto mode keeps your last confirmed pattern ready for the next betting window."
        : "Press Play Bets to confirm your staged chips before the table locks.";
    }
  }

  function formatZoneLabel(zoneKey) {
    const zone = zoneDefinitions.find((entry) => entry.key === zoneKey);
    return zone ? zone.label : "Baccarat";
  }

  function animateResultValue(net) {
    clearResultAnimationTimer();

    if (!net) {
      return;
    }

    const durationMs = 420;
    const startedAt = performance.now();
    const absoluteNet = Math.abs(net);

    const tick = (now) => {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(absoluteNet * eased);

      if (net > 0) {
        resultNet.textContent = `Won ${Nightfall.formatCredits(current)}`;
      } else {
        resultNet.textContent = `Lost ${Nightfall.formatCredits(current)}`;
      }

      if (progress < 1) {
        resultAnimationTimer = window.requestAnimationFrame(tick);
      }
    };

    resultAnimationTimer = window.requestAnimationFrame(tick);
  }

  function localBaccaratResultCopy(myResult, state) {
    const outcomeLabel = formatZoneLabel(state.outcome);
    const winningZone = myResult.winningZones?.[0];
    const losingZone = myResult.losingZones?.[0];
    const scoreLine = `${state.playerTotal ?? "--"} for Player and ${state.bankerTotal ?? "--"} for Banker`;

    if (myResult.net > 0 && winningZone) {
      return `${outcomeLabel} wins with ${scoreLine}. Your ${formatZoneLabel(winningZone)} bet connected for ${Nightfall.formatCredits(myResult.net)} in fake-credit profit.`;
    }

    if (myResult.net < 0 && losingZone) {
      return `${outcomeLabel} settles the table with ${scoreLine}. Your ${formatZoneLabel(losingZone)} bet missed, so ${Nightfall.formatCredits(Math.abs(myResult.net))} in fake credits stayed with the house.`;
    }

    return `${outcomeLabel} settles the table with ${scoreLine}. Your Baccarat action pushed with no fake-credit change.`;
  }

  function renderCards(root, cards, laneKey) {
    const signature = handSignature(cards);

    if (root.dataset.signature === signature) {
      return;
    }

    root.dataset.signature = signature;
    root.dataset.lane = laneKey;
    root.innerHTML = "";

    if (!cards.length) {
      const placeholder = document.createElement("div");
      placeholder.className = "baccarat-card baccarat-card-placeholder";
      placeholder.textContent = laneKey === "player" ? "P" : "B";
      root.append(placeholder);
      return;
    }

    cards.forEach((card, index) => {
      const node = document.createElement("article");
      const classes = ["baccarat-card", "is-fresh"];

      if (index >= 2) {
        classes.push("is-third-card");
      }

      node.className = classes.join(" ");
      node.style.setProperty("--card-index", String(index));
      node.innerHTML = `
        <span>${card.rank}</span>
        <strong>${card.suit.charAt(0)}</strong>
        <small>${card.value}</small>
      `;
      root.append(node);
    });
  }

  function renderSeats() {
    const players = snapshot?.players || [];

    seatNodes.forEach((node, index) => {
      const occupant = players.find((player) => player.seatIndex === index && !player.isSpectator);
      node.innerHTML = "";
      node.className = "baccarat-seat";

      if (!occupant) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "baccarat-seat-card is-open";
        button.innerHTML = `
          <span class="baccarat-seat-avatar">+</span>
          <div class="baccarat-seat-copy">
            <strong>Seat ${index + 1}</strong>
            <small>Tap to join</small>
          </div>
        `;
        button.addEventListener("click", () => {
          if (!socket) {
            return;
          }

          socket.emit("room:seat", { seatIndex: index });
        });
        node.append(button);
        return;
      }

      const isYou = occupant.userId === user.id;
      const card = document.createElement("div");
      card.className = `baccarat-seat-card${isYou ? " is-you" : ""}`;
      card.appendChild(Nightfall.createIdentityBlock({
        ...occupant,
        username: isYou ? `${occupant.username} (You)` : occupant.username
      }, {
        showTitle: true,
        showRank: true,
        subtext: `${isYou ? "Seated with live control access" : "Seated player"} · ${Nightfall.formatCredits(occupant.currentBet || 0)}`
      }));
      node.append(card);
    });
  }

  function renderSpectators() {
    if (!spectatorPanel) {
      return;
    }

    Nightfall.renderSpectatorList(spectatorPanel, spectators(), user.id);
  }

  function renderZoneStack(zoneNode, pendingAmount, confirmedAmount) {
    const stack = zoneNode.querySelector(".baccarat-zone-stack");

    if (!stack) {
      return;
    }

    stack.innerHTML = "";
    const chips = [];

    if (pendingAmount > 0) {
      chips.push({ type: "pending" });
    }

    if (confirmedAmount > 0) {
      chips.push({ type: "confirmed" });
    }

    while (chips.length < Math.min(4, Math.ceil((pendingAmount + confirmedAmount) / Math.max(snapshot.room.minBet || 1, 1)))) {
      chips.push({ type: confirmedAmount > 0 ? "confirmed" : "pending" });
    }

    chips.slice(0, 4).forEach((chip) => {
      const chipNode = document.createElement("span");
      chipNode.className = `baccarat-zone-chip is-${chip.type}`;
      stack.append(chipNode);
    });
  }

  function zoneStateText(zoneKey, pendingAmount, confirmedAmount, isWinning, isLosing) {
    if (isWinning) {
      return { text: "Winning side", className: "is-winning" };
    }

    if (isLosing) {
      return { text: "Resolved", className: "" };
    }

    if (pendingAmount > 0) {
      return { text: `Pending ${Nightfall.formatCredits(pendingAmount)}`, className: "is-pending" };
    }

    if (confirmedAmount > 0) {
      return { text: `Locked ${Nightfall.formatCredits(confirmedAmount)}`, className: "is-locked" };
    }

    if (selectedZoneKey === zoneKey && selectedChipValue) {
      return { text: `Ready ${Nightfall.formatCredits(selectedChipValue)}`, className: "" };
    }

    return { text: "Open", className: "" };
  }

  function renderBetZones() {
    const state = snapshot?.gameState || {};
    const allBets = [...(state.pendingBets || []), ...(state.confirmedBets || [])];

    zoneDefinitions.forEach((zone) => {
      const total = allBets
        .filter((bet) => bet.zoneKey === zone.key)
        .reduce((sum, bet) => sum + bet.amount, 0);
      const pendingAmount = pendingMine()
        .filter((bet) => bet.zoneKey === zone.key)
        .reduce((sum, bet) => sum + bet.amount, 0);
      const confirmedAmount = confirmedMine()
        .filter((bet) => bet.zoneKey === zone.key)
        .reduce((sum, bet) => sum + bet.amount, 0);
      const zoneNode = zones.find((node) => node.getAttribute("data-zone-key") === zone.key);
      const isWinning = state.phase === "result" && state.outcome === zone.key;
      const isLosing = state.phase === "result" && state.outcome && state.outcome !== zone.key;
      const stateBadge = zoneNode?.querySelector(".baccarat-zone-state");
      const nextState = zoneStateText(zone.key, pendingAmount, confirmedAmount, isWinning, isLosing);

      if (zoneTotals[zone.key]) {
        zoneTotals[zone.key].textContent = Nightfall.formatCredits(total);
      }

      if (zoneNode) {
        zoneNode.classList.toggle("is-selected", zone.key === selectedZoneKey);
        zoneNode.classList.toggle("is-locked", state.phase !== "betting");
        zoneNode.classList.toggle("has-pending", pendingAmount > 0);
        zoneNode.classList.toggle("has-confirmed", confirmedAmount > 0);
        zoneNode.classList.toggle("is-winning", isWinning);
        zoneNode.classList.toggle("is-losing", isLosing);
        renderZoneStack(zoneNode, pendingAmount, confirmedAmount);
      }

      if (stateBadge) {
        stateBadge.textContent = nextState.text;
        stateBadge.className = `baccarat-zone-state${nextState.className ? ` ${nextState.className}` : ""}`;
      }
    });
  }

  function renderActivityFeed() {
    if (!feed) {
      return;
    }

    const items = snapshot?.activity || [];
    feed.innerHTML = "";

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No table activity yet.";
      feed.append(empty);
      return;
    }

    items.slice(-24).forEach((item) => {
      const row = document.createElement("article");
      const important = item.type === "round" || item.type === "win";
      row.className = `activity-row${important ? " is-important" : ""}${item.type === "win" ? " is-win" : ""}`;

      const meta = document.createElement("div");
      meta.className = "activity-meta";

      const type = document.createElement("span");
      type.className = `activity-type type-${item.type || "system"}`;
      type.textContent = item.type || "system";

      const time = document.createElement("span");
      time.className = "activity-time";
      time.textContent = formatShortTime(item.createdAt);
      meta.append(type, time);

      const message = document.createElement("p");
      message.className = "activity-message";
      message.textContent = item.message;

      row.append(meta, message);
      feed.append(row);
    });

    feed.scrollLeft = feed.scrollWidth;
  }

  function setResultPanelState(outcome, net) {
    if (!actionConsole) {
      return;
    }

    actionConsole.classList.remove("is-win", "is-lose", "is-push", "is-resulting");

    if (!outcome) {
      return;
    }

    actionConsole.classList.add("is-resulting");

    if (outcome === "win" || net > 0) {
      actionConsole.classList.add("is-win");
      return;
    }

    if (outcome === "push" || net === 0) {
      actionConsole.classList.add("is-push");
      return;
    }

    actionConsole.classList.add("is-lose");
  }

  function renderSummary() {
    const pending = pendingMine();
    const confirmed = confirmedMine();
    const pendingValue = totalFor(pending);
    const confirmedValue = totalFor(confirmed);
    const myResult = (snapshot?.gameState?.resultSummary || []).find((entry) => entry.userId === user.id) || null;

    pendingTotal.textContent = Nightfall.formatCredits(pendingValue);
    confirmedTotal.textContent = Nightfall.formatCredits(confirmedValue);
    committedTotal.textContent = Nightfall.formatCredits(pendingValue + confirmedValue);

    resultNet.className = "";
    setResultPanelState(null, 0);

    if (myResult) {
      if (myResult.net > 0) {
        resultNet.className = "is-positive";
        animateResultValue(myResult.net);
      } else if (myResult.net < 0) {
        resultNet.className = "is-negative";
        animateResultValue(myResult.net);
      } else {
        clearResultAnimationTimer();
        resultNet.textContent = "Push · 0 cr";
        resultNet.className = "is-push";
      }

      setResultPanelState(myResult.outcome, myResult.net);
    } else {
      clearResultAnimationTimer();
      resultNet.textContent = "Waiting";
    }

    if (outcomeLabelSecondary) {
      outcomeLabelSecondary.textContent = snapshot?.gameState?.outcome
        ? formatZoneLabel(snapshot.gameState.outcome)
        : "Waiting";
    }

    const resultSignature = myResult ? `${snapshot.gameState.cycleNumber}:${myResult.net}:${myResult.totalBet}:${snapshot.gameState.outcome}` : "";

    if (resultSignature && resultSignature !== lastResultSignature) {
      if (myResult.net > 0) {
        Nightfall.playUiCue("hand-win");
        if (window.NightfallCelebrations) {
          NightfallCelebrations.celebrateWin({
            amount: myResult.net,
            anchor: actionConsole,
            label: `+${Nightfall.formatCredits(myResult.net)}`,
            game: "baccarat"
          });
        }
        Nightfall.showToast(`Baccarat settled. You won ${Nightfall.formatCredits(myResult.net)} in fake credits.`, "success");
      } else if (myResult.net < 0) {
        Nightfall.playUiCue("hand-lose");
        Nightfall.showToast(`Baccarat settled. You lost ${Nightfall.formatCredits(Math.abs(myResult.net))} in fake credits.`, "error");
      } else {
        Nightfall.playUiCue("ui-confirm");
        Nightfall.showToast("Baccarat settled as a push for your fake-credit bets.", "info");
      }

      if (snapshot.gameState.outcome === "tie") {
        Nightfall.playUiCue("baccarat-tie");
      }
    }

    lastResultSignature = resultSignature;
    if (!resultSummary) {
      return;
    }

    resultSummary.innerHTML = "";

    if (!snapshot?.gameState?.resultSummary?.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Round results appear here after the deal settles.";
      resultSummary.append(empty);
      return;
    }

    snapshot.gameState.resultSummary.forEach((entry) => {
      const row = document.createElement("article");
      row.className = `baccarat-result-row outcome-${entry.outcome}${entry.userId === user.id ? " is-local" : ""}`;
      row.innerHTML = `
        <strong>${entry.username}</strong>
        <span>${Nightfall.formatCredits(entry.totalBet)} bet</span>
        <em>${entry.net >= 0 ? "+" : ""}${Nightfall.formatCredits(entry.net)}</em>
      `;
      resultSummary.append(row);
    });

    resultSummary.scrollLeft = resultSummary.scrollWidth;
  }

  function applyPhaseClasses(state) {
    const classes = [
      "is-phase-betting",
      "is-phase-locked",
      "is-phase-dealing",
      "is-phase-result",
      "is-player-drawing",
      "is-banker-drawing",
      "is-natural"
    ];
    tableBlock.classList.remove(...classes, "outcome-player", "outcome-banker", "outcome-tie");
    mainStage.classList.remove(...classes, "outcome-player", "outcome-banker", "outcome-tie");

    tableBlock.classList.add(`is-phase-${state.phase}`);
    mainStage.classList.add(`is-phase-${state.phase}`);

    if (state.phase === "dealing" && (state.playerHand?.length || 0) > 2) {
      tableBlock.classList.add("is-player-drawing");
    }

    if (state.phase === "dealing" && (state.bankerHand?.length || 0) > 2) {
      tableBlock.classList.add("is-banker-drawing");
    }

    if (state.natural) {
      tableBlock.classList.add("is-natural");
      mainStage.classList.add("is-natural");
    }

    if (state.outcome) {
      tableBlock.classList.add(`outcome-${state.outcome}`);
      mainStage.classList.add(`outcome-${state.outcome}`);
    }
  }

  function updateStatus() {
    const state = snapshot.gameState;
    const outcomeText = state.outcome ? state.outcome.charAt(0).toUpperCase() + state.outcome.slice(1) : "Waiting";
    const playerCardCount = state.playerHand?.length || 0;
    const bankerCardCount = state.bankerHand?.length || 0;
    const me = currentPlayerRow();

    applyPhaseClasses(state);
    playerTotal.textContent = Number.isInteger(state.playerTotal) ? String(state.playerTotal) : "--";
    bankerTotal.textContent = Number.isInteger(state.bankerTotal) ? String(state.bankerTotal) : "--";
    renderCards(playerCards, state.playerHand || [], "player");
    renderCards(bankerCards, state.bankerHand || [], "banker");

    if (!me || me.isSpectator) {
      statusLine.textContent = "Watching table. Take a seat to back Player, Banker, or Tie.";
    }

    if (!me || me.isSpectator) {
      phaseLabel.textContent = "Watching";
      phaseCopy.textContent = "Seats are open when betting returns.";
      outcomeLabel.textContent = outcomeText;
      outcomeCopy.textContent = `${state.playerTotal ?? "--"} for Player and ${state.bankerTotal ?? "--"} for Banker.`;
    } else if (state.phase === "betting") {
      statusLine.textContent = Nightfall.statusCopy("baccarat", "place_bets");
      phaseLabel.textContent = "Place your bets";
      phaseCopy.textContent = "Only confirmed bets carry into the round.";
      outcomeLabel.textContent = "Waiting";
      outcomeCopy.textContent = "Player, Banker, or Tie will settle after the deal.";
    } else if (state.phase === "locked") {
      statusLine.textContent = Nightfall.statusCopy("baccarat", "bets_closed");
      phaseLabel.textContent = "No more bets";
      phaseCopy.textContent = "Confirmed fake-credit bets are locked in.";
      outcomeLabel.textContent = "Pending";
      outcomeCopy.textContent = "Opening cards are about to land.";
    } else if (state.phase === "dealing") {
      if (state.natural) {
        statusLine.textContent = Nightfall.statusCopy("baccarat", "cards_on_felt");
        phaseLabel.textContent = "Natural";
        phaseCopy.textContent = "A natural 8 or 9 ended the draw immediately.";
      } else if (playerCardCount > 2 && bankerCardCount > 2) {
        statusLine.textContent = Nightfall.statusCopy("baccarat", "banker_draws");
        phaseLabel.textContent = "Player draws / Banker draws";
        phaseCopy.textContent = "Third-card rules resolved for both sides.";
      } else if (playerCardCount > 2) {
        statusLine.textContent = Nightfall.statusCopy("baccarat", "player_draws");
        phaseLabel.textContent = "Player draws";
        phaseCopy.textContent = "Watch the Player lane for the extra card.";
      } else if (bankerCardCount > 2) {
        statusLine.textContent = Nightfall.statusCopy("baccarat", "banker_draws");
        phaseLabel.textContent = "Banker draws";
        phaseCopy.textContent = "Watch the Banker lane for the extra card.";
      } else {
        statusLine.textContent = Nightfall.statusCopy("baccarat", "cards_on_felt");
        phaseLabel.textContent = "Dealing cards";
        phaseCopy.textContent = "Opening cards are settling into the Player and Banker lanes.";
      }

      outcomeLabel.textContent = outcomeText;
      outcomeCopy.textContent = `${state.playerTotal ?? "--"} for Player and ${state.bankerTotal ?? "--"} for Banker.`;
    } else if (state.phase === "result") {
      if (state.outcome === "player") {
        statusLine.textContent = "Player wins. The salon pays winning Player tickets and clears the losing side.";
        phaseLabel.textContent = "Player wins";
      } else if (state.outcome === "banker") {
        statusLine.textContent = "Banker wins. Banker-side wagers are paid and the felt settles.";
        phaseLabel.textContent = "Banker wins";
      } else {
        statusLine.textContent = Nightfall.statusCopy("baccarat", "tie_on_table");
        phaseLabel.textContent = "Tie";
      }

      phaseCopy.textContent = "New round starting shortly.";
      outcomeLabel.textContent = state.outcome === "tie" ? "Tie" : `${outcomeText} wins`;
      outcomeCopy.textContent = `${state.playerTotal ?? "--"} for Player and ${state.bankerTotal ?? "--"} for Banker.`;

      const myResult = (state.resultSummary || []).find((entry) => entry.userId === user.id);
      if (myResult) {
        selectionCopy.textContent = localBaccaratResultCopy(myResult, state);
      }
    } else {
      statusLine.textContent = Nightfall.statusCopy("baccarat", "salon_resets");
      phaseLabel.textContent = "New round starting";
      phaseCopy.textContent = "Fresh betting window incoming.";
      outcomeLabel.textContent = outcomeText;
      outcomeCopy.textContent = "Hold while the salon resets.";
    }

    naturalLabel.textContent = state.natural ? "Natural" : "None";
    naturalCopy.textContent = state.natural
      ? "A natural 8 or 9 ended the draw immediately."
      : "No natural end triggered on the opening deal.";

    if (tablePhase) {
      tablePhase.textContent = phaseLabel.textContent;
    }

    if (tableOutcome) {
      tableOutcome.textContent = outcomeLabel.textContent;
    }

    if (tableOutcomeCopy) {
      tableOutcomeCopy.textContent = outcomeCopy.textContent;
    }
  }

  function updateRoomMeta() {
    const me = currentPlayerRow();

    if (me) {
      Nightfall.renderCurrentUser({
        ...user,
        credits: me.credits
      });
    }

    chipValues = snapshot.room.chipValues?.length ? snapshot.room.chipValues : chipValues;
    roomName.textContent = snapshot.room.name;
    roomMeta.textContent = `${snapshot.room.isPrivate ? "Private" : "Public"} ${snapshot.room.tierName} baccarat table · ${Nightfall.formatCredits(snapshot.room.minBet)} minimum chip · ${Nightfall.formatCredits(snapshot.room.maxBet)} round max · ${snapshot.spectatorCount || 0} watching · Fake credits only`;
    limits.textContent = `${Nightfall.formatCredits(snapshot.room.minBet)} / ${Nightfall.formatCredits(snapshot.room.maxBet)}`;
    if (!selectedChipValue) {
      selectedChipValue = chipValues[0] || snapshot.room.minBet;
    }

    if (chipAmountInput) {
      chipAmountInput.min = String(snapshot.room.minBet || 1);
      chipAmountInput.max = String(snapshot.room.maxBet || 100000);
      chipAmountInput.value = String(selectedChipValue);
    }

    updatePrivateRoomCode();
    renderChipTray();
  }

  function rememberRepeatPattern() {
    const mine = confirmedMine();

    if (!mine.length) {
      return;
    }

    lastConfirmedPattern = mine.map((bet) => ({
      zoneKey: bet.zoneKey,
      amount: bet.amount
    }));
  }

  function renderAll() {
    if (!snapshot) {
      return;
    }

    updateRoomMeta();
    renderActivityFeed();
    renderSpectators();
    renderSeats();
    renderBetZones();
    renderSummary();
    updateStatus();
    updateSelectionCopy();
    rememberRepeatPattern();
  }

  async function repeatLastBet() {
    if (!socket || !canEdit()) {
      return;
    }

    if (!lastConfirmedPattern.length) {
      Nightfall.showToast("No last baccarat bet to repeat.", "error");
      return;
    }

    lastConfirmedPattern.forEach((entry, index) => {
      window.setTimeout(() => {
        socket.emit("baccarat:place-chip", entry);
      }, index * 90);
    });
  }

  function undoLastPendingBet() {
    if (!socket || !canEdit()) {
      return;
    }

    const pending = pendingMine();

    if (!pending.length) {
      Nightfall.showToast("No pending baccarat chip to undo.", "error");
      return;
    }

    const replay = pending.slice(0, -1).map((bet) => ({
      zoneKey: bet.zoneKey,
      amount: bet.amount
    }));

    socket.emit("baccarat:clear-pending");

    if (!replay.length) {
      return;
    }

    window.setTimeout(() => {
      replay.forEach((entry, index) => {
        window.setTimeout(() => {
          socket.emit("baccarat:place-chip", entry);
        }, index * 90);
      });
    }, 140);
  }

  function setMode(nextMode) {
    selectedMode = nextMode === "auto" ? "auto" : "manual";
    modeButtons.forEach((button) => {
      const isActive = button.dataset.baccaratMode === selectedMode;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
    updateSelectionCopy();
  }

  function syncChipAmount(value) {
    selectedChipValue = clampChipValue(value);

    if (chipAmountInput) {
      chipAmountInput.value = String(selectedChipValue);
    }

    renderChipTray();
    updateSelectionCopy();
  }

  async function toggleFullscreen() {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
      return;
    }

    await document.exitFullscreen?.();
  }

  zones.forEach((zone) => {
    zone.addEventListener("click", () => {
      selectedZoneKey = zone.getAttribute("data-zone-key");
      updateSelectionCopy();
      renderBetZones();

      if (!selectedChipValue) {
        return;
      }

      if (!canEdit()) {
        Nightfall.showToast("Take a seat and wait for betting open before staging baccarat chips.", "error");
        return;
      }

      socket.emit("baccarat:place-chip", {
        zoneKey: selectedZoneKey,
        amount: selectedChipValue
      });
    });
  });

  const initial = await Nightfall.api(`/api/rooms/${roomId}?code=${encodeURIComponent(roomCode)}`).catch((error) => {
    Nightfall.showToast(error.message, "error");
    window.location.href = "/lobby.html?gameType=baccarat";
    return null;
  });

  if (!initial) {
    return;
  }

  snapshot = {
    room: initial.room,
    players: initial.players,
    spectators: initial.spectators || initial.players.filter((player) => player.isSpectator),
    activity: initial.activities,
    spectatorCount: initial.spectatorCount || (initial.spectators || []).length,
    gameState: initial.room.currentState || {}
  };
  renderAll();

  socket = io();

  socket.on("room:snapshot", (nextSnapshot) => {
    if (nextSnapshot.room.id !== roomId) {
      return;
    }

    const previousPhase = snapshot?.gameState?.phase;
    const previousCycle = snapshot?.gameState?.cycleNumber;
    snapshot = nextSnapshot;
    renderAll();

    if (previousPhase !== "dealing" && nextSnapshot.gameState.phase === "dealing") {
      scheduleDealAudio(nextSnapshot.gameState);
    }

    if (previousCycle !== undefined &&
        nextSnapshot.gameState.cycleNumber !== previousCycle &&
        nextSnapshot.gameState.phase === "betting") {
      selectedZoneKey = null;
      updateSelectionCopy();

      if (selectedMode === "auto" &&
          lastConfirmedPattern.length &&
          isSeatedPlayer() &&
          lastAutoCycle !== nextSnapshot.gameState.cycleNumber) {
        lastAutoCycle = nextSnapshot.gameState.cycleNumber;
        window.setTimeout(() => {
          repeatLastBet();
        }, 180);
      }
    }
  });

  socket.on("room:error", (payload) => {
    Nightfall.showToast(payload.message || "Baccarat action failed.", "error");
  });

  socket.on("baccarat:placement-updated", (payload) => {
    if (payload?.cue) {
      Nightfall.playUiCue(payload.cue);
    }
  });

  socket.on("baccarat:deal-started", () => {
    if (snapshot?.gameState) {
      scheduleDealAudio(snapshot.gameState);
    } else {
      Nightfall.playUiCue("baccarat-deal");
    }
  });

  socket.emit("room:join", {
    roomId,
    roomCode
  });

  leaveButton.addEventListener("click", () => {
    clearDealCueTimers();
    socket.emit("room:leave");
    socket.disconnect();
    window.location.href = "/lobby.html?gameType=baccarat";
  });

  unseatButton.addEventListener("click", () => {
    socket.emit("room:unseat");
  });

  clearButton.addEventListener("click", () => {
    socket.emit("baccarat:clear-pending");
  });

  undoButton?.addEventListener("click", undoLastPendingBet);

  confirmButton.addEventListener("click", () => {
    if (!isSeatedPlayer()) {
      Nightfall.showToast("Take a seat before confirming baccarat bets.", "error");
      return;
    }

    chipConsole.classList.add("is-confirming");
    window.setTimeout(() => chipConsole.classList.remove("is-confirming"), 380);
    socket.emit("baccarat:confirm-bets");
    Nightfall.playUiCue("bet-confirm");
  });

  repeatButton.addEventListener("click", repeatLastBet);

  chipPrevButton?.addEventListener("click", () => {
    chipCarouselStart = Math.max(0, chipCarouselStart - 1);
    renderChipTray();
  });

  chipNextButton?.addEventListener("click", () => {
    chipCarouselStart = Math.min(Math.max(0, chipValues.length - visibleChipCount()), chipCarouselStart + 1);
    renderChipTray();
  });

  chipAmountInput?.addEventListener("change", () => {
    syncChipAmount(chipAmountInput.value);
  });

  chipModifierButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const nextValue = button.dataset.chipModifier === "half"
        ? Math.floor((selectedChipValue || chipBounds().min) / 2)
        : (selectedChipValue || chipBounds().min) * 2;
      syncChipAmount(nextValue);
      Nightfall.playUiCue("ui-click");
    });
  });

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setMode(button.dataset.baccaratMode);
      Nightfall.playUiCue("ui-click");
    });
  });

  utilityButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      const action = button.dataset.baccaratUtility;

        if (action === "feed" && feedPanel) {
          feedPanel.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }

        if (action === "results") {
          (resultSummary || actionConsole)?.scrollIntoView({ behavior: "smooth", block: "start" });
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

  chatForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const message = chatInput?.value.trim();

    if (!message) {
      return;
    }

    socket.emit("room:chat", { message });
    chatInput.value = "";
  });

  if (roomCodeToggle) {
    roomCodeToggle.addEventListener("click", () => {
      roomCodeVisible = !roomCodeVisible;
      updatePrivateRoomCode();
    });
  }

  window.addEventListener("resize", () => {
    renderChipTray();
  });

  setMode("manual");
});
