document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Joining the blackjack room."
  });

  if (!user) {
    return;
  }

  const roomId = Number.parseInt(Nightfall.query("roomId"), 10);
  const roomCode = Nightfall.query("code") || "";

  if (!Number.isInteger(roomId)) {
    Nightfall.showToast("Missing blackjack room id.", "error");
    window.location.href = "/lobby.html";
    return;
  }

  const seatLayout = [
    { index: 0, key: "left", label: "Left seat" },
    { index: 1, key: "center", label: "Center seat" },
    { index: 2, key: "right", label: "Right seat" }
  ];
  let chipValues = [50, 100, 250, 500, 1000];
  let tableLimits = {
    min: 50,
    max: 1000
  };

  const roomName = document.querySelector("[data-room-name]");
  const roomMeta = document.querySelector("[data-room-meta]");
  const privateRoomCode = document.querySelector("[data-private-room-code]");
  const roomCodeToggle = document.querySelector("[data-room-code-toggle]");
  const roomCodeValue = document.querySelector("[data-room-code-value]");
  const dealerScore = document.querySelector("[data-dealer-score]");
  const dealerCards = document.querySelector("[data-dealer-cards]");
  const seatSlots = Array.from(document.querySelectorAll("[data-seat-slot]"));
  const activityFeed = document.querySelector("[data-activity-feed]");
  const statusLine = document.querySelector("[data-table-status]");
  const leaveButton = document.querySelector("[data-leave-room-button]");
  const unseatButton = document.querySelector("[data-unseat-button]");
  const hitButton = document.querySelector("[data-blackjack-hit]");
  const standButton = document.querySelector("[data-blackjack-stand]");
  const doubleButton = document.querySelector("[data-blackjack-double]");
  const splitButton = document.querySelector("[data-blackjack-split]");
  const confirmBetButton = document.querySelector("[data-confirm-bet]");
  const clearBetButton = document.querySelector("[data-clear-bet]");
  const repeatBetButton = document.querySelector("[data-repeat-bet]");
  const pendingBetValue = document.querySelector("[data-pending-bet]");
  const chipTray = document.querySelector("[data-chip-tray]");
  const turnIndicator = document.querySelector("[data-turn-indicator]");
  const dealerStation = document.querySelector("[data-dealer-station]");
  const dealerPointer = document.querySelector("[data-dealer-pointer]");
  const blackjackScene = document.querySelector("[data-blackjack-scene]");
  const chatForm = document.querySelector("[data-chat-form]");
  const chatInput = document.querySelector("[data-chat-input]");
  const chatDrawer = document.querySelector("[data-chat-drawer]");
  const chatToggleButtons = Array.from(document.querySelectorAll("[data-chat-toggle]"));
  const chatCard = document.querySelector(".blackjack-chat-card");
  const spectatorPanel = document.createElement("section");
  spectatorPanel.className = "spectator-strip-shell";
  chatCard.insertBefore(spectatorPanel, activityFeed);
  const quickChatBar = Nightfall.createQuickChatBar((presetKey) => {
    if (socket) {
      socket.emit("room:quick-chat", { presetKey });
    }
  });
  chatCard.insertBefore(quickChatBar, chatForm);

  let snapshot = null;
  let pendingBet = 0;
  let lastConfirmedBet = 0;
  let chatExpanded = false;
  let dealerAnimationTimer = null;
  let winAnimationTimer = null;
  let activeWinUserIds = new Set();
  let lastResultSignature = "";
  let roomCodeVisible = false;
  let socket = null;

  function currentState() {
    return snapshot?.gameState || {};
  }

  function membership() {
    return snapshot?.players?.find((player) => player.userId === user.id) || null;
  }

  function seatedPlayers() {
    return (snapshot?.players || [])
      .filter((player) => !player.isSpectator)
      .sort((left, right) => (left.seatIndex ?? 99) - (right.seatIndex ?? 99));
  }

  function spectators() {
    return snapshot?.spectators || (snapshot?.players || []).filter((player) => player.isSpectator);
  }

  function occupantAt(seatIndex) {
    return seatedPlayers().find((player) => player.seatIndex === seatIndex) || null;
  }

  function mySeatIndex() {
    const me = membership();

    if (!me || me.isSpectator) {
      return null;
    }

    return me.seatIndex;
  }

  function myContainer() {
    return currentState().hands?.[user.id] || null;
  }

  function myCurrentHand() {
    const container = myContainer();

    if (!container) {
      return null;
    }

    return container.hands?.[container.currentHandIndex] || null;
  }

  function isMyTurn() {
    return currentState().phase === "playerTurns" && currentState().currentTurn === user.id;
  }

  function canManagePendingBet() {
    const me = membership();

    return Boolean(
      me &&
      !me.isSpectator &&
      currentState().phase === "waiting" &&
      (me.currentBet || 0) === 0
    );
  }

  function canAddChip(amount) {
    const me = membership();

    if (!canManagePendingBet() || !me) {
      return false;
    }

    const nextValue = pendingBet + amount;
    return nextValue <= me.credits && nextValue <= tableLimits.max;
  }

  function canDouble() {
    const me = membership();
    const hand = myCurrentHand();

    return Boolean(
      me &&
      hand &&
      isMyTurn() &&
      hand.status === "active" &&
      hand.cards.length === 2 &&
      !hand.hasDoubled &&
      me.credits >= hand.bet
    );
  }

  function canSplit() {
    const me = membership();
    const container = myContainer();
    const hand = myCurrentHand();

    if (!me || !container || !hand || !isMyTurn() || hand.status !== "active") {
      return false;
    }

    if (container.hands.length !== 1 || hand.cards.length !== 2 || me.credits < hand.bet) {
      return false;
    }

    return hand.cards[0]?.rank === hand.cards[1]?.rank;
  }

  function formatStatus(status) {
    if (status === "blackjack") {
      return "Blackjack";
    }

    if (status === "stood") {
      return "Standing";
    }

    if (status === "bust") {
      return "Bust";
    }

    if (status === "win") {
      return "Won";
    }

    if (status === "push") {
      return "Push";
    }

    if (status === "folded") {
      return "Folded";
    }

    if (status === "lose") {
      return "Lost";
    }

    return "Live";
  }

  function cardSuitSymbol(suit) {
    if (suit === "Hearts") {
      return "H";
    }

    if (suit === "Diamonds") {
      return "D";
    }

    if (suit === "Clubs") {
      return "C";
    }

    return "S";
  }

  function initialsFor(name) {
    return String(name || "?")
      .slice(0, 2)
      .toUpperCase();
  }

  function resultSignature(lastResult) {
    if (!lastResult) {
      return "";
    }

    const outcomes = Array.isArray(lastResult.outcomes) ? lastResult.outcomes : [];
    const outcomeKey = outcomes
      .map((entry) => `${entry.userId}:${entry.handIndex}:${entry.outcome}:${entry.payout}`)
      .join("|");

    return `${lastResult.dealerScore ?? "?"}:${outcomeKey}`;
  }

  function isWinningOutcome(outcome) {
    return outcome === "win" || outcome === "blackjack";
  }

  function triggerDealerAnimation() {
    if (!dealerStation) {
      return;
    }

    Nightfall.playUiCue("card-deal");
    dealerStation.classList.remove("is-animating");
    void dealerStation.offsetWidth;
    dealerStation.classList.add("is-animating");

    window.clearTimeout(dealerAnimationTimer);
    dealerAnimationTimer = window.setTimeout(() => {
      dealerStation.classList.remove("is-animating");
    }, 760);
  }

  function clearWinAnimation() {
    window.clearTimeout(winAnimationTimer);

    if (!activeWinUserIds.size) {
      return;
    }

    activeWinUserIds = new Set();
    renderTable();
  }

  function triggerWinAnimation(outcomes = []) {
    const winners = outcomes.filter((entry) => isWinningOutcome(entry.outcome));
    const winnerIds = winners.map((entry) => String(entry.userId));
    const myOutcomes = outcomes.filter((entry) => String(entry.userId) === String(user.id));

    if (!winnerIds.length) {
      clearWinAnimation();
    } else {
      activeWinUserIds = new Set(winnerIds);
      renderTable();
    }

    const myWins = winners.filter((entry) => String(entry.userId) === String(user.id));

    if (myWins.length) {
      const payout = myWins.reduce((total, entry) => total + (entry.payout || 0), 0);
      Nightfall.playUiCue("hand-win");
      if (window.NightfallCelebrations) {
        NightfallCelebrations.celebrateWin({
          amount: payout,
          anchor: seatSlots[mySeatIndex() ?? 1] || blackjackScene,
          label: `+${Nightfall.formatCredits(payout)}`,
          game: "blackjack"
        });
      }
      Nightfall.showToast(
        payout > 0
          ? `You won ${Nightfall.formatCredits(payout)} in fake credits.`
          : "You won the hand.",
        "success"
      );
    } else if (myOutcomes.some((entry) => entry.outcome !== "push")) {
      Nightfall.playUiCue("hand-lose");
    }

    window.clearTimeout(winAnimationTimer);
    winAnimationTimer = window.setTimeout(() => {
      activeWinUserIds = new Set();
      renderTable();
    }, 2400);
  }

  function setChatExpanded(nextState) {
    chatExpanded = Boolean(nextState);

    if (chatDrawer) {
      chatDrawer.classList.toggle("is-open", chatExpanded);
      chatDrawer.classList.toggle("is-collapsed", !chatExpanded);
      chatDrawer.setAttribute("aria-hidden", String(!chatExpanded));
    }

    chatToggleButtons.forEach((button) => {
      button.setAttribute("aria-expanded", String(chatExpanded));

      if (button.dataset.chatToggleMode === "topbar") {
        button.textContent = chatExpanded ? "Hide Feed" : "Open Feed";
        return;
      }

      if (button.dataset.chatToggleMode === "drawer") {
        button.textContent = chatExpanded ? "Hide" : "Feed";
        return;
      }

      button.textContent = "Hide";
    });
  }

  function renderCards(target, cards, compact = false) {
    target.innerHTML = "";

    if (!cards || !cards.length) {
      const empty = document.createElement("div");
      empty.className = `card-placeholder${compact ? " is-compact" : ""}`;
      empty.textContent = "Waiting";
      target.appendChild(empty);
      return;
    }

    cards.forEach((card) => {
      const node = document.createElement("div");
      const isRed = card.suit === "Hearts" || card.suit === "Diamonds";

      node.className = `playing-card${card.hidden ? " is-hidden" : ""}${compact ? " is-compact" : ""}${isRed ? " is-red" : ""}`;
      node.textContent = card.hidden ? "??" : `${card.rank}${cardSuitSymbol(card.suit)}`;
      target.appendChild(node);
    });
  }

  function addChip(amount) {
    if (!canAddChip(amount)) {
      Nightfall.showToast("That chip would exceed your fake credits or the table max.", "error");
      return;
    }

    pendingBet += amount;
    Nightfall.playUiCue("chip-drop");
    renderTable();
  }

  function syncLocalBetState() {
    const me = membership();

    if (!me || me.isSpectator) {
      pendingBet = 0;
      return;
    }

    if (currentState().phase !== "waiting") {
      pendingBet = 0;
      return;
    }

    if ((me.currentBet || 0) > 0) {
      lastConfirmedBet = me.currentBet;
      pendingBet = 0;
    }
  }

  function renderChipTray() {
    chipTray.innerHTML = "";

    chipValues.forEach((amount) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "bet-chip";
      chip.draggable = canManagePendingBet();
      chip.textContent = String(amount);

      if (!canManagePendingBet()) {
        chip.disabled = true;
      }

      chip.addEventListener("click", () => {
        addChip(amount);
      });

      chip.addEventListener("dragstart", (event) => {
        if (!canManagePendingBet()) {
          event.preventDefault();
          return;
        }

        Nightfall.playUiCue("chip-pickup");
        event.dataTransfer.setData("text/plain", String(amount));
        chip.classList.add("is-dragging");
      });

      chip.addEventListener("dragend", () => {
        chip.classList.remove("is-dragging");
      });

      chipTray.appendChild(chip);
    });
  }

  function bindDropzone(dropzone, seatIndex) {
    dropzone.addEventListener("dragover", (event) => {
      if (mySeatIndex() !== seatIndex || !canManagePendingBet()) {
        return;
      }

      event.preventDefault();
      dropzone.classList.add("is-hovered");
    });

    dropzone.addEventListener("dragleave", () => {
      dropzone.classList.remove("is-hovered");
    });

    dropzone.addEventListener("drop", (event) => {
      dropzone.classList.remove("is-hovered");

      if (mySeatIndex() !== seatIndex || !canManagePendingBet()) {
        return;
      }

      event.preventDefault();
      const amount = Number(event.dataTransfer.getData("text/plain"));

      if (Number.isInteger(amount) && amount > 0) {
        addChip(amount);
      }
    });
  }

  function createSeatButton(label, helperText, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "seat-join-button";
    button.innerHTML = `
      <strong>${label}</strong>
      <span>${helperText}</span>
    `;
    button.addEventListener("click", action);
    return button;
  }

  function createChipStack(amount, isPending = false) {
    if (!amount || amount <= 0) {
      return null;
    }

    const chipCount = Math.min(5, Math.max(1, Math.ceil(amount / 250)));
    const stack = document.createElement("div");
    stack.className = `seat-chip-stack${isPending ? " is-pending" : ""}`;

    for (let index = 0; index < chipCount; index += 1) {
      const chip = document.createElement("span");
      chip.className = `seat-bet-chip stack-${(index % 4) + 1}`;
      stack.appendChild(chip);
    }

    return stack;
  }

  function renderPlayerHands(containerNode, player, isCenterSeat) {
    const handLane = document.createElement("div");
    handLane.className = `seat-hand-lane${isCenterSeat ? " is-center-lane" : ""}`;
    const roundActive = currentState().phase === "playerTurns" || currentState().phase === "dealerTurn";
    const handState = currentState().hands?.[player.userId];

    if (!roundActive || !handState || !handState.hands?.length) {
      const waiting = document.createElement("article");
      waiting.className = "seat-hand-card is-empty";
      waiting.textContent = player.currentBet > 0 ? "Bet locked. Waiting for cards." : "No live hand.";
      handLane.appendChild(waiting);
      containerNode.appendChild(handLane);
      return;
    }

    handState.hands.forEach((hand, handIndex) => {
      const handCard = document.createElement("article");
      handCard.className = "seat-hand-card";

      if (currentState().currentTurn === player.userId && handIndex === handState.currentHandIndex) {
        handCard.classList.add("is-current-hand");
      }

      if (hand.status === "win" || hand.status === "push" || hand.status === "lose") {
        handCard.classList.add("is-resolved");
      }

      const status = document.createElement("div");
      status.className = "seat-hand-status";

      const label = document.createElement("span");
      label.className = "seat-hand-label";
      label.textContent = handState.hands.length > 1 ? `Hand ${handIndex + 1}` : "Main hand";

      const total = document.createElement("strong");
      total.className = "hand-total-badge";
      total.textContent = String(hand.score);

      status.append(label, total);

      const cards = document.createElement("div");
      cards.className = "seat-card-fan";
      renderCards(cards, hand.cards, true);

      const caption = document.createElement("div");
      caption.className = "seat-hand-caption";

      const stateCopy = document.createElement("span");
      stateCopy.textContent = formatStatus(hand.status);

      const amount = document.createElement("strong");
      amount.textContent = Nightfall.formatCredits(hand.bet);

      caption.append(stateCopy, amount);
      handCard.append(status, cards, caption);
      handLane.appendChild(handCard);
    });

    containerNode.appendChild(handLane);
  }

  function renderSeatSlot(seatConfig) {
    const slot = seatSlots.find((node) => Number(node.getAttribute("data-seat-slot")) === seatConfig.index);
    const occupant = occupantAt(seatConfig.index);
    const me = membership();
    const isCenterSeat = seatConfig.index === 1;

    if (!slot) {
      return;
    }

    slot.innerHTML = "";
    slot.className = `blackjack-seat seat-${seatConfig.key}`;

    const seatShell = document.createElement("div");
    seatShell.className = "seat-shell";
    const seatLayoutNode = document.createElement("div");
    seatLayoutNode.className = "seat-layout";
    const turnRow = document.createElement("div");
    turnRow.className = "seat-turn-row";
    const handZone = document.createElement("div");
    handZone.className = "seat-hand-zone";
    const betZone = document.createElement("div");
    betZone.className = "seat-bet-zone";
    const footerZone = document.createElement("div");
    footerZone.className = "seat-footer";

    if (!occupant) {
      seatShell.classList.add("is-open");
      seatLayoutNode.classList.add("is-open-layout");

      const openBadge = document.createElement("div");
      openBadge.className = "seat-open-ring";
      openBadge.textContent = "Open";

      const helperText = me && !me.isSpectator
        ? `Move to the ${seatConfig.label.toLowerCase()}.`
        : `Take the ${seatConfig.label.toLowerCase()}.`;

      betZone.appendChild(openBadge);
      footerZone.classList.add("open-seat-footer");
      footerZone.appendChild(
        createSeatButton(
          seatConfig.label,
          helperText,
          () => socket.emit("room:seat", { seatIndex: seatConfig.index })
        )
      );
      seatLayoutNode.append(turnRow, handZone, betZone, footerZone);
      seatShell.appendChild(seatLayoutNode);
      slot.appendChild(seatShell);
      return;
    }

    const isYou = occupant.userId === user.id;
    const isCurrentSeat = currentState().phase === "playerTurns" && currentState().currentTurn === occupant.userId;
    const isWinningSeat = activeWinUserIds.has(String(occupant.userId));
    const confirmedBet = occupant.currentBet || 0;
    const isPendingSpot = isYou && pendingBet > 0 && canManagePendingBet();
    const betDisplayValue = isPendingSpot ? pendingBet : confirmedBet;

    if (isYou) {
      seatShell.classList.add("is-you");
    }

    if (isCurrentSeat) {
      seatShell.classList.add("is-active-turn");
    }

    if (isCenterSeat) {
      seatShell.classList.add("is-center-seat");
    }

    if (isWinningSeat) {
      seatShell.classList.add("is-win-flash");
    }

    if (isCurrentSeat) {
      const turnTag = document.createElement("div");
      turnTag.className = `seat-turn-tag${isYou ? " is-you" : ""}`;
      turnTag.textContent = isYou ? "Your turn" : "Active";
      turnRow.appendChild(turnTag);
    } else if (isWinningSeat) {
      const resultTag = document.createElement("div");
      resultTag.className = "seat-turn-tag is-win";
      resultTag.textContent = "Winner";
      turnRow.appendChild(resultTag);
    }

    renderPlayerHands(handZone, occupant, isCenterSeat);

    const betSpot = document.createElement("div");
    betSpot.className = "seat-bet-spot";

    if (isYou && canManagePendingBet()) {
      betSpot.classList.add("is-droppable");
      bindDropzone(betSpot, seatConfig.index);
    }

    const chipStack = createChipStack(betDisplayValue, isPendingSpot);

    if (chipStack) {
      betSpot.appendChild(chipStack);
    }

    const betLabel = document.createElement("span");
    betLabel.className = "seat-bet-label";
    betLabel.textContent = isPendingSpot ? "Pending bet" : "Bet spot";

    const betValue = document.createElement("strong");
    betValue.className = "seat-bet-value";
    betValue.textContent = betDisplayValue > 0 ? Nightfall.formatCredits(betDisplayValue) : "Drop chips";

    const betHint = document.createElement("small");
    betHint.textContent = confirmedBet > 0
      ? "Locked on felt"
      : (isYou ? "Drag chips here" : "No confirmed bet");

    betSpot.append(betLabel, betValue, betHint);
    betZone.appendChild(betSpot);

    const profile = Nightfall.createIdentityBlock({
      ...occupant,
      username: isYou ? `${occupant.username} (You)` : occupant.username
    }, {
      className: "seat-profile",
      showTitle: true,
      showRank: true,
      subtext: `${seatConfig.label} · ${Nightfall.formatCredits(occupant.credits)}`
    });
    footerZone.appendChild(profile);

    seatLayoutNode.append(turnRow, handZone, betZone, footerZone);
    seatShell.appendChild(seatLayoutNode);
    slot.appendChild(seatShell);
  }

  function renderDealerArea() {
    const state = currentState();
    const activePlayer = seatedPlayers().find((player) => player.userId === state.currentTurn) || null;
    const activeSeat = activePlayer?.seatIndex ?? null;
    const roundActive = state.phase === "playerTurns" || state.phase === "dealerTurn";

    if (!roundActive) {
      dealerScore.textContent = "?";
      renderCards(dealerCards, []);
    } else {
      dealerScore.textContent = state.phase === "playerTurns"
        ? String(state.dealerVisibleScore ?? "?")
        : String(state.dealerFinalScore ?? state.dealerVisibleScore ?? "?");
      renderCards(dealerCards, state.dealer || []);
    }

    dealerStation.classList.toggle("is-dealer-turn", state.phase === "dealerTurn");
    dealerStation.classList.toggle("is-live-turn", roundActive);
    blackjackScene.classList.toggle(
      "is-active-round",
      state.phase === "playerTurns" || state.phase === "dealerTurn"
    );

    if (state.phase === "dealerTurn") {
      turnIndicator.textContent = "Dealer turn";
      dealerPointer.className = "dealer-pointer points-dealer";
      return;
    }

    if (state.phase === "playerTurns") {
      if (activeSeat === 0) {
        dealerPointer.className = "dealer-pointer points-left";
      } else if (activeSeat === 1) {
        dealerPointer.className = "dealer-pointer points-center";
      } else if (activeSeat === 2) {
        dealerPointer.className = "dealer-pointer points-right";
      } else {
        dealerPointer.className = "dealer-pointer";
      }

      turnIndicator.textContent = state.currentTurn === user.id
        ? "Your turn"
        : `${activePlayer?.username || "Player"} turn`;
      return;
    }

    turnIndicator.textContent = "Waiting";
    dealerPointer.className = "dealer-pointer";
  }

  function renderStatus() {
    const state = currentState();
    const me = membership();

    if (!snapshot) {
      statusLine.textContent = Nightfall.statusCopy("blackjack", "connecting");
      return;
    }

    if (!me || me.isSpectator) {
      statusLine.textContent = "Watching table. Take a seat to place fake-credit bets.";
      return;
    }

    if (state.phase === "waiting" && pendingBet > 0 && me.currentBet === 0) {
      statusLine.textContent = Nightfall.statusCopy("blackjack", "place_bets");
      return;
    }

    if (state.phase === "waiting" && me.currentBet > 0) {
      statusLine.textContent = Nightfall.statusCopy("blackjack", "bets_locked");
      return;
    }

    if (state.phase === "playerTurns") {
      if (state.currentTurn === user.id) {
        statusLine.textContent = Nightfall.statusCopy("blackjack", "your_turn");
      } else {
        const activePlayer = snapshot.players.find((player) => player.userId === state.currentTurn);
        statusLine.textContent = Nightfall.statusCopy("blackjack", "player_turn", {
          player: activePlayer?.username || "Another player"
        });
      }
      return;
    }

    if (state.phase === "dealerTurn") {
      statusLine.textContent = Nightfall.statusCopy("blackjack", "dealer_turn");
      return;
    }

    if (state.lastResult?.dealerScore !== undefined) {
      statusLine.textContent = Nightfall.statusCopy("blackjack", "round_settled", {
        score: state.lastResult.dealerScore
      });
      return;
    }

    statusLine.textContent = Nightfall.statusCopy("blackjack", "new_round");
  }

  function updateControls() {
    const me = membership();
    const state = currentState();

    pendingBetValue.textContent = Nightfall.formatCredits(pendingBet);
    unseatButton.disabled = !me || me.isSpectator;
    confirmBetButton.disabled = !canManagePendingBet() || pendingBet < tableLimits.min;
    clearBetButton.disabled = pendingBet <= 0;
    repeatBetButton.disabled = !canManagePendingBet() || !lastConfirmedBet || lastConfirmedBet > (me?.credits || 0);

    hitButton.disabled = !isMyTurn() || !myCurrentHand() || myCurrentHand().status !== "active";
    standButton.disabled = hitButton.disabled;
    doubleButton.disabled = !canDouble();
    splitButton.disabled = !canSplit();
  }

  function renderActivityFeed() {
    Nightfall.renderActivity(activityFeed, snapshot?.activity || []);
    activityFeed.scrollTop = activityFeed.scrollHeight;
  }

  function renderRoomMeta() {
    if (!snapshot) {
      return;
    }

    chipValues = snapshot.room.chipValues?.length ? snapshot.room.chipValues : chipValues;
    tableLimits = {
      min: snapshot.room.minBet || tableLimits.min,
      max: snapshot.room.maxBet || tableLimits.max
    };

    roomName.textContent = snapshot.room.name;
    roomMeta.textContent = `${snapshot.room.isPrivate ? "Private" : "Public"} ${snapshot.room.tierName} blackjack table · ${Nightfall.formatCredits(snapshot.room.minBet)} minimum · ${Nightfall.formatCredits(snapshot.room.maxBet)} maximum · ${snapshot.spectatorCount || 0} watching · Fake credits only.`;

    if (!privateRoomCode || !roomCodeToggle || !roomCodeValue) {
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

  function renderSpectators() {
    Nightfall.renderSpectatorList(spectatorPanel, spectators(), user.id);
  }

  function renderTable() {
    if (!snapshot) {
      return;
    }

    renderRoomMeta();
    renderDealerArea();
    seatLayout.forEach(renderSeatSlot);
    renderChipTray();
    renderActivityFeed();
    renderSpectators();
    renderStatus();
    updateControls();
  }

  const initial = await Nightfall.api(`/api/rooms/${roomId}?code=${encodeURIComponent(roomCode)}`).catch((error) => {
    Nightfall.showToast(error.message, "error");
    window.location.href = "/lobby.html";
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
  lastResultSignature = resultSignature(snapshot.gameState.lastResult);
  syncLocalBetState();
  renderTable();
  Nightfall.playUiCue("lobby-join");
  setChatExpanded(false);

  socket = io();

  socket.on("room:snapshot", (nextSnapshot) => {
    if (nextSnapshot.room.id !== roomId) {
      return;
    }

    const previousPhase = snapshot?.gameState?.phase || null;
    const previousTurn = snapshot?.gameState?.currentTurn || null;
    const nextPhase = nextSnapshot.gameState?.phase || null;
    const nextTurn = nextSnapshot.gameState?.currentTurn || null;
    const nextResultSig = resultSignature(nextSnapshot.gameState?.lastResult);
    const shouldAnimateDealer = previousPhase !== nextPhase &&
      (nextPhase === "playerTurns" || nextPhase === "dealerTurn");
    const shouldAnimateWin = Boolean(nextResultSig) && nextResultSig !== lastResultSignature;
    const becameYourTurn = nextPhase === "playerTurns" &&
      String(nextTurn) === String(user.id) &&
      (previousPhase !== "playerTurns" || String(previousTurn) !== String(user.id));

    snapshot = nextSnapshot;
    syncLocalBetState();
    Nightfall.renderCurrentUser({
      ...user,
      credits: snapshot.players.find((player) => player.userId === user.id)?.credits ?? user.credits
    });
    renderTable();

    if (shouldAnimateDealer) {
      triggerDealerAnimation();
    }

    if (becameYourTurn) {
      Nightfall.playUiCue("turn-indicator");
    }

    if (shouldAnimateWin) {
      triggerWinAnimation(nextSnapshot.gameState?.lastResult?.outcomes || []);
    } else if (nextPhase === "playerTurns") {
      clearWinAnimation();
    }

    lastResultSignature = nextResultSig;
  });

  socket.on("room:error", (payload) => {
    Nightfall.showToast(payload.message, "error");
  });

  socket.emit("room:join", {
    roomId,
    roomCode
  });

  leaveButton.addEventListener("click", () => {
    socket.emit("room:leave");
    socket.disconnect();
    window.location.href = "/dashboard.html";
  });

  unseatButton.addEventListener("click", () => {
    pendingBet = 0;
    socket.emit("room:unseat");
  });

  confirmBetButton.addEventListener("click", () => {
    if (!canManagePendingBet()) {
      Nightfall.showToast("Take a seat before confirming a blackjack bet.", "error");
      return;
    }

    if (pendingBet < tableLimits.min) {
      Nightfall.showToast(`Blackjack table minimum is ${tableLimits.min} fake credits.`, "error");
      return;
    }

    Nightfall.playUiCue("bet-confirm");
    socket.emit("blackjack:bet", {
      amount: pendingBet
    });
  });

  clearBetButton.addEventListener("click", () => {
    pendingBet = 0;
    renderTable();
  });

  repeatBetButton.addEventListener("click", () => {
    if (!lastConfirmedBet) {
      return;
    }

    if (!canAddChip(lastConfirmedBet)) {
      Nightfall.showToast("Not enough fake credits to repeat the last bet.", "error");
      return;
    }

    pendingBet = lastConfirmedBet;
    renderTable();
  });

  hitButton.addEventListener("click", () => {
    socket.emit("blackjack:hit");
  });

  standButton.addEventListener("click", () => {
    socket.emit("blackjack:stand");
  });

  doubleButton.addEventListener("click", () => {
    socket.emit("blackjack:double");
  });

  splitButton.addEventListener("click", () => {
    socket.emit("blackjack:split");
  });

  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const message = chatInput.value.trim();

    if (!message) {
      return;
    }

    socket.emit("room:chat", { message });
    chatInput.value = "";
  });

  chatToggleButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.chatToggleMode === "close") {
        setChatExpanded(false);
        return;
      }

      setChatExpanded(!chatExpanded);
    });
  });

  if (roomCodeToggle) {
    roomCodeToggle.addEventListener("click", () => {
      roomCodeVisible = !roomCodeVisible;
      renderRoomMeta();
    });
  }
});
