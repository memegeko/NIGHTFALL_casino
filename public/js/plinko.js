(() => {
  const FIXED_TIMESTEP = 1 / 120;
  const MAX_FRAME_MS = 32;
  const AUTO_COUNTS = [10, 25, 50];

  const state = {
    profile: null,
    config: null,
    history: [],
    mode: "manual",
    autoCount: 10,
    autoRemaining: 0,
    autoRunning: false,
    autoStopRequested: false,
    isDropping: false,
    selectedRisk: "medium",
    selectedRows: 12,
    lastResult: null,
    activeSlot: null,
    pegLayout: [],
    metrics: null,
    resizeTimer: null,
    pegHitTimers: new Map(),
    pegSoundAt: 0
  };

  const elements = {
    leaveButton: document.querySelector("[data-leave-plinko]"),
    betInput: document.querySelector("[data-plinko-bet-input]"),
    chipRow: document.querySelector("[data-plinko-chip-row]"),
    riskPill: document.querySelector("[data-plinko-risk-pill]"),
    riskButtons: Array.from(document.querySelectorAll("[data-plinko-risk]")),
    rowButtonsWrap: document.querySelector("[data-plinko-rows-buttons]"),
    rowsPill: document.querySelector("[data-plinko-rows-pill]"),
    dropButton: document.querySelector("[data-plinko-drop]"),
    autoPill: document.querySelector("[data-plinko-auto-pill]"),
    autoRemaining: document.querySelector("[data-plinko-auto-remaining]"),
    modeLabel: document.querySelector("[data-plinko-mode-label]"),
    modeButtons: Array.from(document.querySelectorAll("[data-plinko-mode]")),
    autoPanel: document.querySelector("[data-plinko-auto-panel]"),
    autoCountLabel: document.querySelector("[data-plinko-auto-count-label]"),
    autoCountButtons: Array.from(document.querySelectorAll("[data-plinko-auto-count]")),
    betLabel: document.querySelector("[data-plinko-bet-label]"),
    history: document.querySelector("[data-plinko-history]"),
    resultPanel: document.querySelector("[data-plinko-result-panel]"),
    multiplierReadout: document.querySelector("[data-plinko-multiplier-readout]"),
    payoutReadout: document.querySelector("[data-plinko-payout-readout]"),
    lastLabel: document.querySelector("[data-plinko-last-label]"),
    lastCopy: document.querySelector("[data-plinko-last-copy]"),
    board: document.querySelector("[data-plinko-board]"),
    pegLayer: document.querySelector("[data-peg-layer]"),
    ballLayer: document.querySelector("[data-ball-layer]"),
    binRow: document.querySelector("[data-bin-row]"),
    status: document.querySelector("[data-plinko-status]"),
    boardMode: document.querySelector("[data-plinko-board-mode]"),
    boardSummary: document.querySelector("[data-plinko-board-summary]")
  };

  function clamp(value, min, max, fallback = min) {
    const numeric = Number(value);

    if (!Number.isFinite(numeric)) {
      return fallback;
    }

    return Math.min(max, Math.max(min, numeric));
  }

  function sleep(ms) {
    return new Promise((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }

  function formatMultiplierLabel(multiplier) {
    const numeric = Number(multiplier) || 0;
    const rounded = Math.round(numeric * 100) / 100;

    if (Number.isInteger(rounded)) {
      return `${rounded}x`;
    }

    return `${rounded.toFixed(2).replace(/\.?0+$/, "")}x`;
  }

  function formatSignedCredits(amount) {
    const numeric = Number(amount) || 0;
    const prefix = numeric > 0 ? "+" : "";
    return `${prefix}${Nightfall.formatCredits(numeric)}`;
  }

  function multiplierTone(multiplier) {
    const numeric = Number(multiplier) || 0;

    if (numeric >= 6) {
      return "extreme";
    }

    if (numeric >= 2) {
      return "hot";
    }

    if (numeric >= 1) {
      return "steady";
    }

    return "cold";
  }

  function currentMultipliers() {
    return state.config?.multipliers?.[state.selectedRisk]?.[state.selectedRows] || [];
  }

  function pickDefaultBet(config) {
    const options = config?.betOptions || [];

    if (options.includes(50)) {
      return 50;
    }

    return Number(config?.defaultBet) || options[0] || 10;
  }

  function pickDefaultRows(config) {
    const options = config?.rowOptions || [];

    if (options.includes(12)) {
      return 12;
    }

    return options[0] || 8;
  }

  function setStatus(copy) {
    if (elements.status) {
      elements.status.textContent = copy;
    }
  }

  function setBoardSummary(copy) {
    if (elements.boardSummary) {
      elements.boardSummary.textContent = copy;
    }
  }

  function updateHeader() {
    Nightfall.renderCurrentUser(state.profile);
  }

  function readBetAmount() {
    return Number.parseInt(elements.betInput?.value || "", 10);
  }

  function syncBetLabel() {
    if (!elements.betLabel) {
      return;
    }

    const amount = readBetAmount();
    elements.betLabel.textContent = Number.isFinite(amount) && amount > 0
      ? Nightfall.formatCredits(amount)
      : "Choose a tray amount";
  }

  function clearPegHitTimers() {
    state.pegHitTimers.forEach((timerId) => window.clearTimeout(timerId));
    state.pegHitTimers.clear();
  }

  function boardMetrics() {
    const width = elements.board?.clientWidth || 940;
    const height = elements.board?.clientHeight || 720;
    const rows = state.selectedRows;
    const sidePadding = Math.max(42, width * 0.09);
    const topPadding = Math.max(72, height * 0.1);
    const binHeight = clamp(height * 0.15, 78, 116, 92);
    const laneStep = (width - (sidePadding * 2)) / rows;
    const rowGap = (height - topPadding - binHeight - 46) / rows;
    const pegRadius = clamp(laneStep * 0.12, 5.5, 8.5, 7);
    const ballRadius = clamp(pegRadius * 1.72, 10, 14, 11.5);
    const centerX = width / 2;
    const funnelStartY = height - binHeight - 58;
    const finalSettleY = height - (binHeight * 0.66);

    return {
      width,
      height,
      rows,
      sidePadding,
      topPadding,
      binHeight,
      laneStep,
      rowGap,
      pegRadius,
      ballRadius,
      centerX,
      startY: Math.max(18, topPadding * 0.24),
      funnelStartY,
      finalSettleY,
      innerLeft: centerX - ((laneStep * rows) / 2) - laneStep * 0.5,
      innerRight: centerX + ((laneStep * rows) / 2) + laneStep * 0.5,
      gravity: 1320,
      restitution: 0.84,
      tangentDamping: 0.9,
      steerStrength: 6.8,
      steerMax: 520,
      funnelStrength: 14.5,
      funnelMax: 1080,
      finalSteerStrength: 18.5,
      finalSteerMax: 1560,
      airDrag: 0.996,
      funnelDrag: 0.991,
      wallBounce: 0.68,
      releaseVx: 92,
      releaseVy: 54,
      minHitVy: 86,
      settleBounce: 0.12,
      settleVxDamping: 0.68,
      settleDistance: 2.8,
      maxDurationMs: 5400
    };
  }

  function laneCenter(level, slotIndex, metrics = state.metrics) {
    return metrics.centerX + ((slotIndex - (level / 2)) * metrics.laneStep);
  }

  function targetLane(ballY, result, metrics) {
    const rowProgress = (ballY - metrics.topPadding + (metrics.rowGap * 0.38)) / metrics.rowGap;
    const level = clamp(Math.floor(rowProgress) + 1, 0, metrics.rows, 0);
    const guidedSlot = level <= 0
      ? 0
      : result.pathSlots[Math.min(level - 1, result.pathSlots.length - 1)] ?? result.slotIndex;
    const guidedX = laneCenter(level, guidedSlot, metrics);
    const finalX = laneCenter(metrics.rows, result.slotIndex, metrics);

    if (ballY >= metrics.funnelStartY) {
      const mix = clamp((ballY - metrics.funnelStartY) / Math.max(24, metrics.height - metrics.funnelStartY), 0, 1, 0);
      return finalX + ((guidedX - finalX) * (1 - mix));
    }

    return guidedX;
  }

  function buildPegLayout(metrics) {
    const pegs = [];

    for (let row = 0; row < metrics.rows; row += 1) {
      const y = metrics.topPadding + (row * metrics.rowGap);

      for (let col = 0; col <= row; col += 1) {
        pegs.push({
          row,
          col,
          x: laneCenter(row, col, metrics),
          y,
          radius: metrics.pegRadius,
          lastHitAt: 0,
          node: null
        });
      }
    }

    return pegs;
  }

  function renderPegs() {
    if (!elements.pegLayer) {
      return;
    }

    state.metrics = boardMetrics();
    state.pegLayout = buildPegLayout(state.metrics);
    elements.pegLayer.innerHTML = "";

    state.pegLayout.forEach((peg) => {
      const node = document.createElement("span");
      node.className = "plinko-peg";
      node.style.left = `${peg.x}px`;
      node.style.top = `${peg.y}px`;
      node.style.setProperty("--peg-size", `${state.metrics.pegRadius * 2}px`);
      peg.node = node;
      elements.pegLayer.appendChild(node);
    });
  }

  function renderBins() {
    if (!elements.binRow) {
      return;
    }

    const multipliers = currentMultipliers();
    elements.binRow.innerHTML = "";
    elements.binRow.style.gridTemplateColumns = `repeat(${multipliers.length}, minmax(0, 1fr))`;

    multipliers.forEach((multiplier, index) => {
      const bin = document.createElement("article");
      const tone = multiplierTone(multiplier);
      const active = index === state.activeSlot;
      bin.className = `plinko-bin is-${tone}${active ? " is-active" : ""}`;
      bin.dataset.slotIndex = String(index);

      const label = document.createElement("strong");
      label.textContent = formatMultiplierLabel(multiplier);

      const meta = document.createElement("span");
      meta.textContent = active ? "landed" : tone;

      bin.append(label, meta);
      elements.binRow.appendChild(bin);
    });
  }

  function historySummary(entry) {
    const resolved = entry?.resolvedPayload || {};
    const risk = resolved.risk || entry?.betType || state.selectedRisk;
    const rows = resolved.rows || Number.parseInt(entry?.betValue || "", 10) || state.selectedRows;
    return `${String(risk).toUpperCase()} risk · ${rows} rows · Bet ${Nightfall.formatCredits(entry?.amount || 0)}`;
  }

  function renderHistory() {
    if (!elements.history) {
      return;
    }

    elements.history.innerHTML = "";

    if (!state.history.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No Plinko drops yet. The board is waiting.";
      elements.history.appendChild(empty);
      return;
    }

    state.history.forEach((entry) => {
      const resolved = entry?.resolvedPayload || {};
      const row = document.createElement("article");
      const payout = Number(entry?.payout) || 0;
      const amount = Number(entry?.amount) || 0;
      const net = Number.isFinite(resolved.net) ? Number(resolved.net) : (payout - amount);
      row.className = `plinko-history-row ${net > 0 ? "is-win" : "is-loss"}`;

      const left = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = resolved.label || formatMultiplierLabel(resolved.multiplier || 0);
      const copy = document.createElement("p");
      copy.textContent = historySummary(entry);
      left.append(title, copy);

      const right = document.createElement("div");
      const payoutNode = document.createElement("strong");
      payoutNode.textContent = formatSignedCredits(net);
      const timeNode = document.createElement("span");
      timeNode.textContent = entry?.createdAt ? new Date(entry.createdAt).toLocaleTimeString() : "recent";
      right.append(payoutNode, timeNode);

      row.append(left, right);
      elements.history.appendChild(row);
    });
  }

  function updateResultPanelClass(result) {
    if (!elements.resultPanel) {
      return;
    }

    elements.resultPanel.classList.remove("is-win", "is-loss");

    if (!result) {
      return;
    }

    if ((Number(result.net) || 0) > 0) {
      elements.resultPanel.classList.add("is-win");
      return;
    }

    if ((Number(result.net) || 0) < 0) {
      elements.resultPanel.classList.add("is-loss");
    }
  }

  function animatePayoutReadout(result) {
    if (!elements.payoutReadout) {
      return;
    }

    const targetPayout = Number(result?.payout) || 0;
    const targetNet = Number(result?.net) || 0;

    if (window.NightfallCelebrations?.animateCountUp) {
      window.NightfallCelebrations.animateCountUp({
        target: elements.payoutReadout,
        from: 0,
        to: targetPayout,
        duration: 760,
        format: (value) => `Payout ${Nightfall.formatCredits(Math.round(value))} · Net ${formatSignedCredits(targetNet)}`
      });
      return;
    }

    elements.payoutReadout.textContent = `Payout ${Nightfall.formatCredits(targetPayout)} · Net ${formatSignedCredits(targetNet)}`;
  }

  function renderResult(result = state.lastResult) {
    state.lastResult = result || null;
    updateResultPanelClass(result);

    if (!result) {
      if (elements.multiplierReadout) {
        elements.multiplierReadout.textContent = "--";
      }

      if (elements.payoutReadout) {
        elements.payoutReadout.textContent = "Waiting for a drop.";
      }

      if (elements.lastLabel) {
        elements.lastLabel.textContent = "Waiting";
      }

      if (elements.lastCopy) {
        elements.lastCopy.textContent = "Fake credits only.";
      }

      setBoardSummary("Awaiting your next drop.");
      return;
    }

    if (elements.multiplierReadout) {
      elements.multiplierReadout.textContent = formatMultiplierLabel(result.multiplier);
    }

    animatePayoutReadout(result);

    if (elements.lastLabel) {
      elements.lastLabel.textContent = `Slot ${Number(result.slotIndex) + 1}`;
    }

    if (elements.lastCopy) {
      elements.lastCopy.textContent = `${String(result.risk).toUpperCase()} risk · ${result.rows} rows · ${result.net > 0 ? "Positive fake-credit return." : "Controlled fake-credit loss."}`;
    }

    setBoardSummary(`Settled on ${formatMultiplierLabel(result.multiplier)} for ${Nightfall.formatCredits(result.payout)}.`);
  }

  function buttonStateText() {
    if (state.mode === "manual") {
      return state.isDropping ? "Ball In Motion..." : "Drop Ball";
    }

    if (!state.autoRunning) {
      return `Start Auto x${state.autoCount}`;
    }

    if (state.isDropping) {
      return "Stop Auto After This Drop";
    }

    return "Stop Auto";
  }

  function updateControls() {
    const betValue = readBetAmount();
    const trayOptions = state.config?.betOptions || [];
    const betSelected = trayOptions.includes(betValue);
    const controlsLocked = state.isDropping || state.autoRunning;

    syncBetLabel();

    elements.modeButtons.forEach((button) => {
      button.classList.toggle("is-active", button.dataset.plinkoMode === state.mode);
      button.disabled = controlsLocked;
    });

    elements.autoCountButtons.forEach((button) => {
      button.classList.toggle("is-active", Number(button.dataset.plinkoAutoCount) === state.autoCount);
      button.disabled = controlsLocked;
    });

    elements.riskButtons.forEach((button) => {
      button.classList.toggle("is-active", button.dataset.plinkoRisk === state.selectedRisk);
      button.disabled = controlsLocked;
    });

    Array.from(elements.rowButtonsWrap?.querySelectorAll("button") || []).forEach((button) => {
      button.classList.toggle("is-active", Number(button.textContent) === state.selectedRows);
      button.disabled = controlsLocked;
    });

    Array.from(elements.chipRow?.querySelectorAll("button") || []).forEach((button) => {
      button.disabled = controlsLocked;
    });

    if (elements.modeLabel) {
      elements.modeLabel.textContent = state.mode === "auto" ? "Auto" : "Manual";
    }

    if (elements.autoCountLabel) {
      elements.autoCountLabel.textContent = String(state.autoCount);
    }

    if (elements.autoPanel) {
      elements.autoPanel.hidden = state.mode !== "auto";
    }

    if (elements.riskPill) {
      elements.riskPill.textContent = `${state.selectedRisk.charAt(0).toUpperCase()}${state.selectedRisk.slice(1)} risk`;
    }

    if (elements.rowsPill) {
      elements.rowsPill.textContent = `${state.selectedRows} rows`;
    }

    if (elements.autoPill) {
      if (state.mode === "manual") {
        elements.autoPill.textContent = state.isDropping ? "Ball in motion" : "Manual ready";
      } else if (state.autoRunning) {
        elements.autoPill.textContent = state.autoStopRequested ? "Auto stopping" : "Auto running";
      } else {
        elements.autoPill.textContent = `Auto x${state.autoCount} ready`;
      }
    }

    if (elements.autoRemaining) {
      const shouldShow = state.mode === "auto" && (state.autoRunning || state.autoRemaining > 0);
      elements.autoRemaining.hidden = !shouldShow;
      elements.autoRemaining.textContent = `${state.autoRemaining} left`;
    }

    if (elements.boardMode) {
      elements.boardMode.textContent = state.mode === "auto"
        ? (state.autoRunning ? "Auto queue" : "Auto flow")
        : "Manual flow";
    }

    if (elements.dropButton) {
      elements.dropButton.textContent = buttonStateText();
      elements.dropButton.disabled = Boolean(!state.config || (state.mode === "manual" && state.isDropping));
      elements.dropButton.classList.toggle("is-running", state.autoRunning);
    }

    if (elements.betInput) {
      elements.betInput.disabled = controlsLocked;
      elements.betInput.classList.toggle("is-invalid", !betSelected && Number.isFinite(betValue) && betValue > 0);
    }
  }

  function renderChipButtons() {
    if (!elements.chipRow) {
      return;
    }

    elements.chipRow.innerHTML = "";
    const activeAmount = readBetAmount();

    (state.config?.betOptions || []).forEach((amount) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `plinko-chip-button${activeAmount === amount ? " is-selected" : ""}`;
      button.textContent = amount;
      button.disabled = state.isDropping || state.autoRunning;
      button.addEventListener("click", () => {
        if (state.isDropping || state.autoRunning) {
          return;
        }

        elements.betInput.value = String(amount);
        updateControls();
        renderChipButtons();
        Nightfall.playUiCue("bet-confirm");
      });
      elements.chipRow.appendChild(button);
    });
  }

  function renderRowButtons() {
    if (!elements.rowButtonsWrap) {
      return;
    }

    elements.rowButtonsWrap.innerHTML = "";

    (state.config?.rowOptions || []).forEach((rows) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `button-secondary${rows === state.selectedRows ? " is-active" : ""}`;
      button.textContent = String(rows);
      button.disabled = state.isDropping || state.autoRunning;
      button.addEventListener("click", () => {
        if (state.isDropping || state.autoRunning) {
          return;
        }

        state.selectedRows = rows;
        state.activeSlot = null;
        renderBoard();
        Nightfall.playUiCue("ui-confirm");
      });
      elements.rowButtonsWrap.appendChild(button);
    });
  }

  function clearBallLayer() {
    if (elements.ballLayer) {
      elements.ballLayer.innerHTML = "";
    }
  }

  function ensureBallNode(metrics) {
    if (!elements.ballLayer) {
      return null;
    }

    let node = elements.ballLayer.querySelector(".plinko-ball");

    if (!node) {
      node = document.createElement("span");
      node.className = "plinko-ball";
      elements.ballLayer.appendChild(node);
    }

    node.style.setProperty("--ball-size", `${metrics.ballRadius * 2}px`);
    node.classList.add("is-visible");
    node.classList.remove("is-settled");
    return node;
  }

  function drawBall(ball, metrics) {
    if (!ball?.node) {
      return;
    }

    ball.node.style.transform = `translate3d(${ball.x - metrics.ballRadius}px, ${ball.y - metrics.ballRadius}px, 0)`;
  }

  function renderSettledBall() {
    if (!state.lastResult || state.isDropping || !state.metrics) {
      clearBallLayer();
      return;
    }

    const node = ensureBallNode(state.metrics);
    const x = laneCenter(state.metrics.rows, state.lastResult.slotIndex, state.metrics);
    const y = state.metrics.finalSettleY;
    node.classList.add("is-settled");
    node.style.transform = `translate3d(${x - state.metrics.ballRadius}px, ${y - state.metrics.ballRadius}px, 0)`;
  }

  function flashPeg(peg, now) {
    if (!peg?.node) {
      return;
    }

    if (now - peg.lastHitAt < 38) {
      return;
    }

    peg.lastHitAt = now;
    peg.node.classList.add("is-hit");

    const existingTimer = state.pegHitTimers.get(peg);

    if (existingTimer) {
      window.clearTimeout(existingTimer);
    }

    const timerId = window.setTimeout(() => {
      peg.node?.classList.remove("is-hit");
      state.pegHitTimers.delete(peg);
    }, 110);

    state.pegHitTimers.set(peg, timerId);

    if (now - state.pegSoundAt > 28) {
      Nightfall.playUiCue("plinko-peg");
      state.pegSoundAt = now;
    }
  }

  function resolvePegCollisions(ball, targetX, metrics, now) {
    for (let index = 0; index < state.pegLayout.length; index += 1) {
      const peg = state.pegLayout[index];

      if (Math.abs(peg.y - ball.y) > metrics.rowGap * 1.05) {
        continue;
      }

      const dx = ball.x - peg.x;
      const dy = ball.y - peg.y;
      const minDistance = metrics.ballRadius + peg.radius;
      const distanceSquared = (dx * dx) + (dy * dy);

      if (distanceSquared >= minDistance * minDistance) {
        continue;
      }

      const distance = Math.max(0.0001, Math.sqrt(distanceSquared));
      const nx = dx / distance;
      const ny = dy / distance;
      const overlap = minDistance - distance;

      ball.x += nx * overlap;
      ball.y += ny * overlap;

      const tangentX = -ny;
      const tangentY = nx;
      const impactSpeed = Math.hypot(ball.vx, ball.vy);
      let normalVelocity = (ball.vx * nx) + (ball.vy * ny);
      let tangentVelocity = (ball.vx * tangentX) + (ball.vy * tangentY);

      if (normalVelocity < 0) {
        normalVelocity = -normalVelocity * metrics.restitution;
      }

      tangentVelocity *= metrics.tangentDamping;
      tangentVelocity += clamp((targetX - ball.x) * 0.22, -110, 110, 0);
      tangentVelocity += clamp(nx * Math.max(impactSpeed * 0.2, 40), -120, 120, 0);
      ball.vx = (nx * normalVelocity) + (tangentX * tangentVelocity);
      ball.vy = (ny * normalVelocity) + (tangentY * tangentVelocity);
      ball.vy = Math.max(ball.vy, metrics.minHitVy);

      flashPeg(peg, now);
    }
  }

  function showDropPending() {
    if (elements.multiplierReadout) {
      elements.multiplierReadout.textContent = "...";
    }

    if (elements.payoutReadout) {
      elements.payoutReadout.textContent = "Ball in motion. Following the board.";
    }

    if (elements.lastLabel) {
      elements.lastLabel.textContent = "Tracking";
    }

    if (elements.lastCopy) {
      elements.lastCopy.textContent = "Backend outcome locked. Frontend board is selling the path.";
    }
  }

  async function animateDrop(result) {
    renderPegs();
    renderBins();
    clearBallLayer();
    showDropPending();

    const metrics = state.metrics;
    const node = ensureBallNode(metrics);
    const openingTargetX = targetLane(metrics.startY, result, metrics);
    const ball = {
      node,
      x: laneCenter(0, 0, metrics),
      y: metrics.startY,
      vx: clamp((openingTargetX - metrics.centerX) * 0.34, -metrics.releaseVx, metrics.releaseVx, 0) + ((Math.random() - 0.5) * 18),
      vy: metrics.releaseVy
    };

    Nightfall.playUiCue("ui-confirm");
    drawBall(ball, metrics);

    return new Promise((resolve) => {
      let accumulator = 0;
      let lastFrameAt = performance.now();
      const startedAt = lastFrameAt;
      let settled = false;

      const finish = () => {
        if (settled) {
          return;
        }

        settled = true;
        state.activeSlot = result.slotIndex;
        renderBins();
        node.classList.add("is-settled");
        ball.x = laneCenter(metrics.rows, result.slotIndex, metrics);
        ball.y = metrics.finalSettleY;
        drawBall(ball, metrics);
        Nightfall.playUiCue("plinko-land");
        resolve();
      };

      const step = (now) => {
        const targetX = targetLane(ball.y, result, metrics);
        const funnelStrength = ball.y >= metrics.funnelStartY ? metrics.funnelStrength : metrics.steerStrength;
        const maxSteer = ball.y >= metrics.funnelStartY ? metrics.funnelMax : metrics.steerMax;

        ball.vx += clamp((targetX - ball.x) * funnelStrength, -maxSteer, maxSteer, 0) * FIXED_TIMESTEP;
        ball.vy += metrics.gravity * FIXED_TIMESTEP;

        if (ball.y >= metrics.funnelStartY) {
          ball.vx *= metrics.funnelDrag;
          ball.vy *= 0.998;
        } else {
          ball.vx *= metrics.airDrag;
        }

        ball.x += ball.vx * FIXED_TIMESTEP;
        ball.y += ball.vy * FIXED_TIMESTEP;

        if (ball.x < metrics.innerLeft + metrics.ballRadius) {
          ball.x = metrics.innerLeft + metrics.ballRadius;
          ball.vx = Math.abs(ball.vx) * metrics.wallBounce;
        }

        if (ball.x > metrics.innerRight - metrics.ballRadius) {
          ball.x = metrics.innerRight - metrics.ballRadius;
          ball.vx = -Math.abs(ball.vx) * metrics.wallBounce;
        }

        resolvePegCollisions(ball, targetX, metrics, now);

        if (ball.y >= metrics.funnelStartY) {
          const finalX = laneCenter(metrics.rows, result.slotIndex, metrics);
          ball.vx += clamp((finalX - ball.x) * metrics.finalSteerStrength, -metrics.finalSteerMax, metrics.finalSteerMax, 0) * FIXED_TIMESTEP;
        }

        if (ball.y >= metrics.finalSettleY) {
          ball.y = metrics.finalSettleY;
          ball.vy = -Math.abs(ball.vy) * metrics.settleBounce;
          ball.vx *= metrics.settleVxDamping;

          if (Math.abs(ball.vy) < 18 && Math.abs(ball.vx) < 16 && Math.abs(ball.x - laneCenter(metrics.rows, result.slotIndex, metrics)) < metrics.settleDistance) {
            finish();
          }
        }

        if (now - startedAt > metrics.maxDurationMs) {
          finish();
        }
      };

      const frame = (now) => {
        if (settled) {
          return;
        }

        accumulator += Math.min(MAX_FRAME_MS, now - lastFrameAt);
        lastFrameAt = now;

        while (accumulator >= FIXED_TIMESTEP * 1000 && !settled) {
          step(now);
          accumulator -= FIXED_TIMESTEP * 1000;
        }

        drawBall(ball, metrics);

        if (!settled) {
          window.requestAnimationFrame(frame);
        }
      };

      window.requestAnimationFrame(frame);
    });
  }

  function resultStatusCopy(result) {
    const label = formatMultiplierLabel(result.multiplier);

    if ((Number(result.net) || 0) > 0) {
      return Nightfall.statusCopy("plinko", "multiplier_locked", { label });
    }

    return `${Nightfall.statusCopy("plinko", "drop_settled")} ${label} paid ${Nightfall.formatCredits(result.payout)}.`;
  }

  function validateDrop() {
    const amount = readBetAmount();
    const trayOptions = state.config?.betOptions || [];

    if (!Number.isFinite(amount) || amount <= 0 || !trayOptions.includes(amount)) {
      throw new Error("Choose a valid fake-credit Plinko bet from the tray.");
    }

    if ((Number(state.profile?.credits) || 0) < amount) {
      throw new Error("You do not have enough fake credits for that drop.");
    }

    return amount;
  }

  async function performDrop({ fromAuto = false } = {}) {
    let amount = 0;

    try {
      amount = validateDrop();
    } catch (error) {
      setStatus(error.message);
      Nightfall.showToast(error.message, "error");
      return false;
    }

    state.isDropping = true;
    state.activeSlot = null;
    updateControls();
    renderBins();
    setStatus(Nightfall.statusCopy("plinko", "ball_dropped"));
    setBoardSummary(`Dropping ${Nightfall.formatCredits(amount)} on ${state.selectedRisk} risk and ${state.selectedRows} rows.`);

    try {
      const payload = await Nightfall.api("/api/plinko/drop", {
        method: "POST",
        body: {
          amount,
          risk: state.selectedRisk,
          rows: state.selectedRows
        }
      });

      await animateDrop(payload.result);

      state.profile = payload.user;
      state.history = payload.history || [];
      updateHeader();
      renderHistory();
      renderResult(payload.result);
      setStatus(resultStatusCopy(payload.result));

      if ((Number(payload.result.net) || 0) > 0) {
        const activeBin = elements.binRow?.querySelector(`[data-slot-index="${payload.result.slotIndex}"]`);
        window.NightfallCelebrations?.celebrateWin?.({
          amount: payload.result.net,
          anchor: activeBin,
          label: `+${payload.result.net} cr`,
          intensity: Number(payload.result.multiplier) >= 6 ? "big" : (Number(payload.result.multiplier) >= 2 ? "medium" : "small"),
          game: "plinko"
        });
        Nightfall.playUiCue("hand-win");
      } else if ((Number(payload.result.net) || 0) < 0) {
        Nightfall.playUiCue("hand-lose");
      } else {
        Nightfall.playUiCue("bet-confirm");
      }

      Nightfall.showToast(payload.message, payload.result.net > 0 ? "success" : "info");
      return true;
    } catch (error) {
      state.activeSlot = null;
      renderBins();
      renderResult(state.lastResult);
      setStatus(error.message || Nightfall.statusCopy("plinko", "drop_rejected"));

      if (!fromAuto) {
        Nightfall.showToast(error.message || "Drop failed.", "error");
      }

      return false;
    } finally {
      state.isDropping = false;
      updateControls();
    }
  }

  async function runAutoMode() {
    try {
      validateDrop();
    } catch (error) {
      setStatus(error.message);
      Nightfall.showToast(error.message, "error");
      return;
    }

    state.autoRunning = true;
    state.autoStopRequested = false;
    state.autoRemaining = state.autoCount;
    updateControls();
    setStatus(`Auto mode armed for ${state.autoCount} guided drops.`);

    while (state.autoRunning && state.autoRemaining > 0) {
      if (state.autoStopRequested) {
        break;
      }

      const dropWorked = await performDrop({ fromAuto: true });

      if (!dropWorked) {
        state.autoStopRequested = true;
        break;
      }

      state.autoRemaining -= 1;
      updateControls();

      if (state.autoRemaining <= 0 || state.autoStopRequested) {
        break;
      }

      await sleep(260);
    }

    const stoppedEarly = state.autoStopRequested && state.autoRemaining > 0;
    const finishedAll = state.autoRemaining <= 0;
    state.autoRunning = false;
    state.autoStopRequested = false;
    state.autoRemaining = 0;
    updateControls();

    if (finishedAll) {
      setStatus(`Auto mode completed ${state.autoCount} drops cleanly.`);
      setBoardSummary("Auto run finished. The board is ready again.");
    } else if (stoppedEarly) {
      setStatus("Auto mode stopped cleanly.");
    }
  }

  function stopAutoMode() {
    state.autoStopRequested = true;
    updateControls();
    setStatus(state.isDropping ? "Auto mode will stop after this drop." : "Stopping auto mode.");
  }

  function renderBoard() {
    renderPegs();
    renderBins();
    updateControls();
    renderSettledBall();
  }

  function bindEvents() {
    elements.leaveButton?.addEventListener("click", () => {
      state.autoStopRequested = true;
      state.autoRunning = false;
      window.location.href = "/dashboard.html";
    });

    elements.betInput?.addEventListener("input", () => {
      syncBetLabel();
      renderChipButtons();
      updateControls();
    });

    elements.modeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        if (state.autoRunning || state.isDropping) {
          return;
        }

        state.mode = button.dataset.plinkoMode === "auto" ? "auto" : "manual";
        updateControls();
        renderBoard();
      });
    });

    elements.autoCountButtons.forEach((button) => {
      button.addEventListener("click", () => {
        if (state.autoRunning || state.isDropping) {
          return;
        }

        state.autoCount = Number(button.dataset.plinkoAutoCount) || AUTO_COUNTS[0];
        updateControls();
      });
    });

    elements.riskButtons.forEach((button) => {
      button.addEventListener("click", () => {
        if (state.isDropping) {
          return;
        }

        state.selectedRisk = button.dataset.plinkoRisk || "medium";
        state.activeSlot = null;
        renderBoard();
        Nightfall.playUiCue("ui-confirm");
      });
    });

    elements.dropButton?.addEventListener("click", async () => {
      if (!state.config) {
        return;
      }

      if (state.mode === "manual") {
        if (!state.isDropping) {
          await performDrop();
        }
        return;
      }

      if (state.autoRunning) {
        stopAutoMode();
        return;
      }

      await runAutoMode();
    });

    window.addEventListener("resize", () => {
      window.clearTimeout(state.resizeTimer);
      state.resizeTimer = window.setTimeout(() => {
        if (!state.isDropping) {
          renderBoard();
        }
      }, 120);
    });

    window.addEventListener("pagehide", () => {
      state.autoStopRequested = true;
      state.autoRunning = false;
    });
  }

  async function loadConfig() {
    const payload = await Nightfall.api("/api/plinko/config");
    state.config = payload.config;
    state.history = payload.history || [];
    state.selectedRisk = state.config.riskLevels.includes("medium") ? "medium" : state.config.riskLevels[0];
    state.selectedRows = pickDefaultRows(state.config);
    elements.betInput.value = String(pickDefaultBet(state.config));
  }

  async function init() {
    const profile = await Nightfall.bootPage({
      requireAuth: true,
      loadingCopy: "Preparing the premium fake-credit peg board."
    });

    if (!profile) {
      return;
    }

    Nightfall.setAudioScene("table");
    state.profile = profile;
    bindEvents();

    try {
      await loadConfig();
      setStatus(Nightfall.statusCopy("plinko", "drop_ready"));
      renderChipButtons();
      renderRowButtons();
      renderHistory();
      renderResult();
      renderBoard();
      updateControls();
    } catch (error) {
      setStatus(error.message || "Unable to load the Plinko board.");
      Nightfall.showToast(error.message || "Unable to load Plinko.", "error");

      if (elements.dropButton) {
        elements.dropButton.disabled = true;
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
  window.addEventListener("beforeunload", clearPegHitTimers);
})();
