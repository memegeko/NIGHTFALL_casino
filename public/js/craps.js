document.addEventListener("DOMContentLoaded", async () => {
  const user = await Nightfall.bootPage({
    requireAuth: true,
    loadingCopy: "Joining the craps table."
  });

  if (!user) {
    return;
  }

  const roomId = Number.parseInt(Nightfall.query("roomId"), 10);
  const roomCode = Nightfall.query("code") || "";

  if (!Number.isInteger(roomId)) {
    Nightfall.showToast("Missing craps room id.", "error");
    window.location.href = "/lobby.html?gameType=craps";
    return;
  }

  const seatLayout = [
    { index: 0, key: "left", label: "Left rail" },
    { index: 1, key: "center", label: "Center rail" },
    { index: 2, key: "right", label: "Right rail" },
    { index: 3, key: "corner", label: "Corner rail" }
  ];
  const preferredSeatOrder = [1, 0, 2, 3];
  let chipValues = [50, 100, 250, 500, 1000];
  const zoneDefinitions = [
    { key: "any-seven", label: "Any Seven", subtitle: "One roll · 4:1", className: "craps-zone-any-seven" },
    { key: "hard-4", label: "Hard 4", subtitle: "Stays up · 7:1", className: "craps-zone-hard-4" },
    { key: "hard-8", label: "Hard 8", subtitle: "Stays up · 9:1", className: "craps-zone-hard-8" },
    { key: "place-6", label: "Place 6", subtitle: "Working number", className: "craps-zone-place-6" },
    { key: "field", label: "Field", subtitle: "2 / 12 pay double", className: "craps-zone-field" },
    { key: "place-8", label: "Place 8", subtitle: "Working number", className: "craps-zone-place-8" },
    { key: "dont-pass", label: "Don't Pass", subtitle: "Bar 12 on the come-out", className: "craps-zone-dont-pass" },
    { key: "pass-line", label: "Pass Line", subtitle: "7 or 11 on the come-out", className: "craps-zone-pass-line" }
  ];

  const roomName = document.querySelector("[data-room-name]");
  const roomMeta = document.querySelector("[data-room-meta]");
  const privateRoomCode = document.querySelector("[data-private-room-code]");
  const roomCodeToggle = document.querySelector("[data-room-code-toggle]");
  const roomCodeValue = document.querySelector("[data-room-code-value]");
  const statusLine = document.querySelector("[data-table-status]");
  const leaveButton = document.querySelector("[data-leave-room-button]");
  const unseatButton = document.querySelector("[data-unseat-button]");
  const boardRoot = document.querySelector("[data-craps-board]");
  const seatSlots = Array.from(document.querySelectorAll("[data-seat-slot]"));
  const activityFeed = document.querySelector("[data-activity-feed]");
  const chatForm = document.querySelector("[data-chat-form]");
  const chatInput = document.querySelector("[data-chat-input]");
  const chatPanel = document.querySelector(".craps-chat-panel");
  const chipTray = document.querySelector("[data-chip-tray]");
  const confirmButton = document.querySelector("[data-confirm-bets]");
  const clearButton = document.querySelector("[data-clear-bets]");
  const repeatButton = document.querySelector("[data-repeat-bets]");
  const rollButton = document.querySelector("[data-roll-dice]");
  const pendingTotalValue = document.querySelector("[data-pending-total]");
  const resultSummary = document.querySelector("[data-result-summary]");
  const phaseLabel = document.querySelector("[data-phase-label]");
  const phaseCopy = document.querySelector("[data-phase-copy]");
  const pointLabel = document.querySelector("[data-point-label]");
  const shooterCopy = document.querySelector("[data-shooter-copy]");
  const resultLabel = document.querySelector("[data-result-label]");
  const resultCopy = document.querySelector("[data-result-copy]");
  const pointPuck = document.querySelector("[data-point-puck]");
  const dieLeft = document.querySelector("[data-die-left]");
  const dieRight = document.querySelector("[data-die-right]");
  const diceBox = document.querySelector("[data-dice-box]");
  const lastRollTotal = document.querySelector("[data-last-roll-total]");
  const lastRollCopy = document.querySelector("[data-last-roll-copy]");
  const crapsScene = document.querySelector("[data-craps-scene]");
  const spectatorPanel = document.createElement("section");
  spectatorPanel.className = "spectator-strip-shell";
  chatPanel.insertBefore(spectatorPanel, activityFeed);

  const zoneMap = new Map();
  let snapshot = null;
  let socket = null;
  let selectedChipValue = chipValues[1];
  let pendingSeatRequest = false;
  let queuedPlacement = null;
  let roomCodeVisible = false;
  let lastConfirmedTemplate = [];
  let lastRollSignature = "";
  const quickChatBar = Nightfall.createQuickChatBar((presetKey) => {
    if (socket) {
      socket.emit("room:quick-chat", { presetKey });
    }
  });
  chatPanel.insertBefore(quickChatBar, chatForm);

  function tableState() {
    return snapshot?.gameState || {};
  }

  function memberships() {
    return snapshot?.players || [];
  }

  function membership() {
    return memberships().find((player) => player.userId === user.id) || null;
  }

  function seatedPlayers() {
    return memberships()
      .filter((player) => !player.isSpectator)
      .sort((left, right) => (left.seatIndex ?? 99) - (right.seatIndex ?? 99));
  }

  function spectators() {
    return snapshot?.spectators || memberships().filter((player) => player.isSpectator);
  }

  function occupantAt(seatIndex) {
    return seatedPlayers().find((player) => player.seatIndex === seatIndex) || null;
  }

  function mySeatIndex() {
    const me = membership();
    return me && !me.isSpectator ? me.seatIndex : null;
  }

  function isSeatedPlayer() {
    return mySeatIndex() !== null;
  }

  function phaseName() {
    return tableState().phase === "point" ? "Point" : "Come-out";
  }

  function pendingPlacements() {
    return tableState().pendingPlacements || [];
  }

  function activeBets() {
    return tableState().activeBets || [];
  }

  function yourPendingPlacements() {
    return pendingPlacements().filter((placement) => placement.userId === user.id);
  }

  function yourActiveBets() {
    return activeBets().filter((bet) => bet.userId === user.id);
  }

  function pendingTotal() {
    return yourPendingPlacements().reduce((total, placement) => total + placement.amount, 0);
  }

  function activeTotal() {
    return yourActiveBets().reduce((total, bet) => total + bet.amount, 0);
  }

  function canEditBets() {
    return !tableState().isRolling;
  }

  function canRollDice() {
    const me = membership();

    return Boolean(
      me &&
      !me.isSpectator &&
      !tableState().isRolling &&
      activeBets().length > 0 &&
      pendingPlacements().length === 0
    );
  }

  function rollSignature(lastRoll) {
    if (!lastRoll) {
      return "";
    }

    return `${lastRoll.at || 0}:${lastRoll.total}:${(lastRoll.dice || []).join("-")}`;
  }

  function initials(name) {
    return String(name || "?")
      .slice(0, 2)
      .toUpperCase();
  }

  function openSeatIndex() {
    for (const seatIndex of preferredSeatOrder) {
      if (!occupantAt(seatIndex)) {
        return seatIndex;
      }
    }

    return null;
  }

  function renderPrivateCode() {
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

  function buildBoard() {
    boardRoot.innerHTML = "";

    zoneDefinitions.forEach((zoneDefinition) => {
      const zone = document.createElement("button");
      zone.type = "button";
      zone.className = `craps-zone ${zoneDefinition.className}`;
      zone.setAttribute("data-zone-key", zoneDefinition.key);
      zone.innerHTML = `
        <div class="craps-zone-copy">
          <strong>${zoneDefinition.label}</strong>
          <span>${zoneDefinition.subtitle}</span>
        </div>
        <div class="craps-zone-total" data-zone-total>0 cr</div>
        <div class="craps-zone-chip-layer"></div>
      `;

      const chipLayer = zone.querySelector(".craps-zone-chip-layer");
      const totalNode = zone.querySelector("[data-zone-total]");

      zone.addEventListener("click", () => {
        attemptPlacement(zoneDefinition.key);
      });

      zone.addEventListener("dragover", (event) => {
        if (!canEditBets()) {
          return;
        }

        event.preventDefault();
        zone.classList.add("is-hovered");
      });

      zone.addEventListener("dragleave", () => {
        zone.classList.remove("is-hovered");
      });

      zone.addEventListener("drop", (event) => {
        zone.classList.remove("is-hovered");

        if (!canEditBets()) {
          return;
        }

        event.preventDefault();
        const raw = event.dataTransfer.getData("text/plain");

        try {
          const payload = JSON.parse(raw);

          if (payload.source === "pending-chip" && payload.placementId) {
            socket.emit("craps:move-chip", {
              placementId: payload.placementId,
              zoneKey: zoneDefinition.key
            });
            return;
          }
        } catch (error) {
          // Ignore parse failures and treat the payload as a chip value.
        }

        const chipAmount = Number(raw);

        if (Number.isInteger(chipAmount) && chipAmount > 0) {
          selectedChipValue = chipAmount;
          renderChipTray();
          attemptPlacement(zoneDefinition.key);
        }
      });

      boardRoot.append(zone);
      zoneMap.set(zoneDefinition.key, {
        zone,
        chipLayer,
        totalNode
      });
    });
  }

  function renderChipTray() {
    chipTray.innerHTML = "";

    if (!chipValues.includes(selectedChipValue)) {
      selectedChipValue = chipValues[Math.floor(chipValues.length / 2)] || chipValues[0] || 0;
    }

    chipValues.forEach((value) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `craps-chip${selectedChipValue === value ? " is-selected" : ""}`;
      chip.textContent = String(value);
      chip.draggable = canEditBets();
      chip.disabled = !canEditBets();

      chip.addEventListener("click", () => {
        selectedChipValue = value;
        renderChipTray();
      });

      chip.addEventListener("dragstart", (event) => {
        if (!canEditBets()) {
          event.preventDefault();
          return;
        }

        Nightfall.playUiCue("chip-pickup");
        event.dataTransfer.setData("text/plain", String(value));
        chip.classList.add("is-dragging");
      });

      chip.addEventListener("dragend", () => {
        chip.classList.remove("is-dragging");
      });

      chipTray.append(chip);
    });
  }

  function attemptPlacement(zoneKey) {
    if (!socket) {
      return;
    }

    if (tableState().isRolling) {
      Nightfall.showToast("Wait for the dice to finish rolling.", "error");
      return;
    }

    if (!isSeatedPlayer()) {
      const seatIndex = openSeatIndex();

      if (seatIndex === null) {
        Nightfall.showToast("No open craps seats right now.", "error");
        return;
      }

      pendingSeatRequest = true;
      queuedPlacement = {
        zoneKey,
        amount: selectedChipValue
      };
      Nightfall.showToast("Taking an open seat so you can place chips.", "info");
      socket.emit("room:seat", { seatIndex });
      return;
    }

    socket.emit("craps:place-chip", {
      zoneKey,
      amount: selectedChipValue
    });
  }

  function renderBoardChips() {
    zoneMap.forEach(({ chipLayer, totalNode, zone }) => {
      chipLayer.innerHTML = "";
      totalNode.textContent = "0 cr";
      zone.classList.remove("is-live-bet");
    });

    const allPlacements = [
      ...pendingPlacements().map((placement) => ({ ...placement, pending: true })),
      ...activeBets().map((bet) => ({ ...bet, pending: false }))
    ];
    const totalsByZone = new Map();
    const countsByZone = new Map();

    allPlacements.forEach((placement) => {
      const bucket = zoneMap.get(placement.zoneKey);

      if (!bucket) {
        return;
      }

      const stackIndex = countsByZone.get(placement.zoneKey) || 0;
      countsByZone.set(placement.zoneKey, stackIndex + 1);
      totalsByZone.set(
        placement.zoneKey,
        (totalsByZone.get(placement.zoneKey) || 0) + placement.amount
      );

      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `craps-board-chip${placement.userId === user.id ? " is-mine" : ""}${placement.pending ? " is-pending" : ""}`;
      chip.style.setProperty("--chip-x", `${(stackIndex % 3) * 11 - 11}px`);
      chip.style.setProperty("--chip-y", `${Math.floor(stackIndex / 3) * 10 - 8}px`);
      chip.textContent = String(placement.amount);
      chip.title = `${placement.username} - ${placement.zoneLabel} - ${Nightfall.formatCredits(placement.amount)}`;

      if (placement.userId === user.id && placement.pending && canEditBets()) {
        chip.draggable = true;
        chip.addEventListener("dragstart", (event) => {
          Nightfall.playUiCue("chip-pickup");
          event.dataTransfer.setData("text/plain", JSON.stringify({
            source: "pending-chip",
            placementId: placement.placementId
          }));
        });
        chip.addEventListener("click", () => {
          socket.emit("craps:remove-chip", {
            placementId: placement.placementId
          });
        });
      } else {
        chip.disabled = true;
      }

      bucket.chipLayer.append(chip);
      bucket.zone.classList.add("is-live-bet");
    });

    totalsByZone.forEach((total, zoneKey) => {
      const bucket = zoneMap.get(zoneKey);

      if (bucket) {
        bucket.totalNode.textContent = Nightfall.formatCredits(total);
      }
    });
  }

  function renderSeat(slotConfig) {
    const slotNode = seatSlots.find(
      (node) => Number(node.getAttribute("data-seat-slot")) === slotConfig.index
    );
    const occupant = occupantAt(slotConfig.index);

    if (!slotNode) {
      return;
    }

    slotNode.innerHTML = "";
    slotNode.className = `craps-seat seat-${slotConfig.key}`;

    if (!occupant) {
      slotNode.innerHTML = `
        <button class="craps-seat-card is-open" type="button">
          <span>${slotConfig.label}</span>
          <strong>Open</strong>
          <small>Take seat</small>
        </button>
      `;
      slotNode.querySelector("button").addEventListener("click", () => {
        if (!socket) {
          return;
        }

        socket.emit("room:seat", { seatIndex: slotConfig.index });
      });
      return;
    }

    const isYou = occupant.userId === user.id;
    const isShooter = tableState().shooterUserId === occupant.userId;
    const card = document.createElement("div");
    card.className = `craps-seat-card${isYou ? " is-you" : ""}${isShooter ? " is-shooter" : ""}`;
    const identity = Nightfall.createIdentityBlock({
      ...occupant,
      username: isYou ? `${occupant.username} (You)` : occupant.username
    }, {
      showTitle: true,
      showRank: true,
      subtext: `${slotConfig.label} · ${Nightfall.formatCredits(occupant.currentBet || 0)} on table`
    });
    card.appendChild(identity);

    if (isShooter) {
      const tag = document.createElement("div");
      tag.className = "craps-seat-tag";
      tag.textContent = "Shooter";
      card.appendChild(tag);
    }
    slotNode.append(card);
  }

  function renderSeats() {
    seatLayout.forEach(renderSeat);
  }

  function renderSpectators() {
    Nightfall.renderSpectatorList(spectatorPanel, spectators(), user.id);
  }

  function renderActivityFeed() {
    Nightfall.renderActivity(activityFeed, snapshot?.activity || []);
    activityFeed.scrollTop = activityFeed.scrollHeight;
  }

  function renderResultSummary() {
    resultSummary.innerHTML = "";
    const items = tableState().resultSummary || [];

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Roll results and fake-credit payouts show here.";
      resultSummary.append(empty);
      return;
    }

    items.forEach((entry) => {
      const row = document.createElement("article");
      row.className = `bet-row roulette-result-row is-${entry.outcome}${entry.userId === user.id && entry.net > 0 ? " is-win-highlight" : ""}${entry.userId === user.id && entry.net < 0 ? " is-loss-muted" : ""}`;
      row.innerHTML = `
        <div>
          <strong>${entry.userId === user.id ? `${entry.username} (You)` : entry.username}</strong>
          <p>Resolved ${Nightfall.formatCredits(entry.totalBet)} this roll</p>
        </div>
        <div class="bet-row-right">
          <strong data-craps-net="${entry.userId === user.id ? "local" : "other"}">${Nightfall.formatCredits(entry.net)}</strong>
          <p>${entry.outcome}</p>
        </div>
      `;
      resultSummary.append(row);
    });
  }

  function renderPhaseRail() {
    const state = tableState();
    const lastRoll = state.lastRoll;
    const shooter = memberships().find((player) => player.userId === state.shooterUserId);
    const isPointOn = state.phase === "point" && state.point;

    phaseLabel.textContent = phaseName();
    phaseCopy.textContent = isPointOn
      ? "Puck is ON. Pass line waits for the point or a seven-out."
      : "Puck is OFF. The next roll is a come-out roll.";
    pointLabel.textContent = isPointOn ? String(state.point) : "OFF";
    shooterCopy.textContent = shooter
      ? `${shooter.username} is the shooter.`
      : "No shooter locked yet.";
    resultLabel.textContent = lastRoll ? `${lastRoll.total}` : "Waiting";
    resultCopy.textContent = lastRoll
      ? `${lastRoll.dice[0]} + ${lastRoll.dice[1]} landed on the felt.`
      : "Next roll will resolve fake-credit bets.";
    pointPuck.textContent = isPointOn ? `ON ${state.point}` : "OFF";
    pointPuck.classList.toggle("is-on", Boolean(isPointOn));
    lastRollTotal.textContent = lastRoll ? String(lastRoll.total) : "--";
    lastRollCopy.textContent = lastRoll
      ? `${lastRoll.dice[0]} + ${lastRoll.dice[1]} on the last settled roll.`
      : "Waiting for the shooter.";
    dieLeft.textContent = String((lastRoll?.dice || state.dice || [1, 1])[0] || 1);
    dieRight.textContent = String((lastRoll?.dice || state.dice || [1, 1])[1] || 1);
    diceBox.classList.toggle("is-rolling", Boolean(state.isRolling));
    crapsScene.classList.toggle("is-rolling", Boolean(state.isRolling));
  }

  function renderStatusLine() {
    const state = tableState();
    const me = membership();

    if (!me || me.isSpectator) {
      statusLine.textContent = "Watching table. Take a seat to place fake-credit chips before the roll.";
      return;
    }

    if (state.isRolling) {
      statusLine.textContent = Nightfall.statusCopy("craps", "dice_out");
      return;
    }

    if (yourPendingPlacements().length) {
      statusLine.textContent = Nightfall.statusCopy("craps", "pending_bets");
      return;
    }

    if (yourActiveBets().length) {
      statusLine.textContent = state.phase === "point"
        ? Nightfall.statusCopy("craps", "point_on", { point: state.point })
        : Nightfall.statusCopy("craps", "place_bets");
      return;
    }

    statusLine.textContent = Nightfall.statusCopy("craps", "place_bets");
  }

  function updateControls() {
    const me = membership();

    pendingTotalValue.textContent = Nightfall.formatCredits(pendingTotal());
    unseatButton.disabled = !me || me.isSpectator || tableState().isRolling;
    confirmButton.disabled = !canEditBets() || yourPendingPlacements().length === 0;
    clearButton.disabled = !canEditBets() || yourPendingPlacements().length === 0;
    repeatButton.disabled = !canEditBets() || !lastConfirmedTemplate.length || !isSeatedPlayer();
    rollButton.disabled = !canRollDice();
    rollButton.textContent = tableState().isRolling ? "Dice Rolling..." : "Roll Dice";
  }

  function renderRoomMeta() {
    if (!snapshot) {
      return;
    }

    chipValues = snapshot.room.chipValues?.length ? snapshot.room.chipValues : chipValues;

    roomName.textContent = snapshot.room.name;
    roomMeta.textContent = `${snapshot.room.isPrivate ? "Private" : "Public"} ${snapshot.room.tierName} craps table · ${Nightfall.formatCredits(snapshot.room.minBet)} minimum chip · ${Nightfall.formatCredits(snapshot.room.maxBet)} exposure cap · ${snapshot.spectatorCount || 0} watching · Fake credits only.`;
    renderPrivateCode();
  }

  function renderTable() {
    if (!snapshot) {
      return;
    }

    renderRoomMeta();
    renderSeats();
    renderBoardChips();
    renderPhaseRail();
    renderResultSummary();
    renderActivityFeed();
    renderSpectators();
    renderChipTray();
    renderStatusLine();
    updateControls();
  }

  function playQueuedPlacement() {
    if (!queuedPlacement || !socket || !isSeatedPlayer()) {
      return;
    }

    const payload = { ...queuedPlacement };
    queuedPlacement = null;
    pendingSeatRequest = false;
    socket.emit("craps:place-chip", payload);
  }

  function handleRepeatBets() {
    if (!lastConfirmedTemplate.length) {
      return;
    }

    if (!isSeatedPlayer()) {
      Nightfall.showToast("Take a seat before repeating a craps bet.", "error");
      return;
    }

    lastConfirmedTemplate.forEach((placement) => {
      socket.emit("craps:place-chip", placement);
    });
  }

  const initial = await Nightfall.api(`/api/rooms/${roomId}?code=${encodeURIComponent(roomCode)}`).catch((error) => {
    Nightfall.showToast(error.message, "error");
    window.location.href = "/lobby.html?gameType=craps";
    return null;
  });

  if (!initial) {
    return;
  }

  buildBoard();

  snapshot = {
    room: initial.room,
    players: initial.players,
    spectators: initial.spectators || initial.players.filter((player) => player.isSpectator),
    activity: initial.activities,
    spectatorCount: initial.spectatorCount || (initial.spectators || []).length,
    gameState: initial.room.currentState || {}
  };
  lastRollSignature = rollSignature(snapshot.gameState?.lastRoll);
  renderTable();
  Nightfall.playUiCue("lobby-join");

  socket = io();

  socket.on("room:snapshot", (nextSnapshot) => {
    if (nextSnapshot.room.id !== roomId) {
      return;
    }

    const nextRollSignature = rollSignature(nextSnapshot.gameState?.lastRoll);
    const myResult = (nextSnapshot.gameState?.resultSummary || []).find((entry) => entry.userId === user.id);

    snapshot = nextSnapshot;
    Nightfall.renderCurrentUser({
      ...user,
      credits: snapshot.players.find((player) => player.userId === user.id)?.credits ?? user.credits
    });
    renderTable();
    playQueuedPlacement();

    if (nextRollSignature && nextRollSignature !== lastRollSignature && myResult?.net > 0) {
      Nightfall.playUiCue("hand-win");
      if (window.NightfallCelebrations) {
        NightfallCelebrations.celebrateWin({
          amount: myResult.net,
          anchor: diceBox,
          label: `+${Nightfall.formatCredits(myResult.net)}`,
          game: "craps"
        });
        const localNet = resultSummary.querySelector('[data-craps-net="local"]');
        if (localNet) {
          NightfallCelebrations.animateCountUp({
            target: localNet,
            from: 0,
            to: myResult.net,
            duration: 850,
            format: (value) => Nightfall.formatCredits(Math.round(value))
          });
        }
      }
      Nightfall.showToast(`You won ${Nightfall.formatCredits(myResult.net)} in fake credits.`, "success");
    } else if (nextRollSignature && nextRollSignature !== lastRollSignature && myResult?.net < 0) {
      Nightfall.playUiCue("hand-lose");
    }

    lastRollSignature = nextRollSignature;
  });

  socket.on("room:error", (payload) => {
    pendingSeatRequest = false;
    if (!isSeatedPlayer()) {
      queuedPlacement = null;
    }
    Nightfall.showToast(payload.message, "error");
  });

  socket.on("craps:placement-updated", (payload) => {
    if (payload?.cue) {
      Nightfall.playUiCue(payload.cue);
    }

    if (payload?.message) {
      Nightfall.showToast(payload.message, "success");
    }
  });

  socket.on("craps:roll-started", () => {
    diceBox.classList.add("is-rolling");
    crapsScene.classList.add("is-rolling");
    Nightfall.playUiCue("craps-roll");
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
    socket.emit("room:unseat");
  });

  confirmButton.addEventListener("click", () => {
    lastConfirmedTemplate = yourPendingPlacements().map((placement) => ({
      zoneKey: placement.zoneKey,
      amount: placement.amount
    }));
    Nightfall.playUiCue("bet-confirm");
    socket.emit("craps:confirm-bets");
  });

  clearButton.addEventListener("click", () => {
    socket.emit("craps:clear-pending");
  });

  repeatButton.addEventListener("click", handleRepeatBets);

  rollButton.addEventListener("click", () => {
    socket.emit("craps:roll");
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

  if (roomCodeToggle) {
    roomCodeToggle.addEventListener("click", () => {
      roomCodeVisible = !roomCodeVisible;
      renderPrivateCode();
    });
  }
});
