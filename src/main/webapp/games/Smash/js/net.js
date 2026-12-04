function buildSmashWsUrl(roomName) {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const encodedRoom = encodeURIComponent(roomName || "lobby");

  const parts = (location.pathname || "/").split("/").filter(Boolean);
  const contextRoot = parts.length > 0 ? `/${parts[0]}` : "";

  return `${protocol}//${location.host}${contextRoot}/smash-ws?room=${encodedRoom}`;
}

function safeWsSend(payload) {
  if (typeof ws === "undefined" || !ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(typeof payload === "string" ? payload : JSON.stringify(payload));
  } catch (_) { }
}

function sendHelloPacket() {
  if (isPracticeMode || !ws || ws.readyState !== WebSocket.OPEN) return;
  const serverRoom = getServerRoomId();
  safeWsSend({
    type: "join",
    roomId: serverRoom,
    room: currentPassphrase || "lobby",
    role: myRole,
    name: sanitizePlayerName(myName, myRole || 1)
  });
  safeWsSend({
    type: "hello",
    role: myRole,
    room: serverRoom,
    name: sanitizePlayerName(myName, myRole || 1),
    color: sanitizeColorHex(myColor, myRole || 1),
    rating: myRating,
    title: equippedTitle,
    charKey: selectedChar,
    stageKey: currentStageKey,
    mode: gameMode,
    phase,
    ready: myRole > 0 ? readyRoles.has(myRole) : false
  });
}

window.sendProfileSync = function sendProfileSync() {
  if (isPracticeMode || myRole <= 0) return;
  safeWsSend({
    type: "profile",
    role: myRole,
    name: sanitizePlayerName(myName, myRole),
    color: sanitizeColorHex(myColor, myRole),
    rating: myRating,
    title: equippedTitle
  });
};

window.sendCharChange = function sendCharChange() {
  if (isPracticeMode || myRole <= 0) return;
  safeWsSend({
    type: "char",
    role: myRole,
    charKey: selectedChar
  });
};

window.sendLoopStateSync = function sendLoopStateSync() {
  if (isPracticeMode || myRole <= 0) return;
  safeWsSend({
    type: "loop_state",
    role: myRole,
    phase,
    stageKey: currentStageKey,
    mode: gameMode,
    readyRoles: [...readyRoles],
    spectatorRoles: [...spectatorRoles]
  });
};

window.sendCloneSync = function sendCloneSync(cl) {
  if (isPracticeMode || myRole <= 0) return;
  safeWsSend({
    type: "clone_sync",
    role: myRole,
    clone: cl || null
  });
};

window.sendMyState = function sendMyState(p, force = false) {
  if (isPracticeMode || !p || myRole <= 0 || isSpectator || isRoleSpectating(myRole)) return;
  const now = performance.now();
  if (!force && now - lastStateSentAt < 33) return;
  lastStateSentAt = now;

  safeWsSend({
    type: "state",
    role: p.role || myRole,
    state: {
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      facing: p.facing,
      jumps: p.jumps,
      onGround: p.onGround,
      percent: p.percent,
      stocks: p.stocks,
      active: p.active,
      spectator: p.spectator,
      charKey: p.charKey,
      atkTimer: p.atkTimer,
      atkType: p.atkType,
      atkDir: p.atkDir,
      hasHit: p.hasHit,
      smashCharging: p.smashCharging,
      smashChargeRatio: p.smashChargeRatio,
      enhanceLevel: p.enhanceLevel,
      hammerCharge: p.hammerCharge,
      critReady: p.critReady,
      critActive: p.critActive,
      mp: p.mp,
      magicMode: p.magicMode,
      trapMode: p.trapMode,
      frozen: p.frozen,
      stun: p.stun,
      shielding: p.shielding,
      shieldHp: p.shieldHp,
      burnedOut: p.burnedOut,
      ultGauge: p.ultGauge,
      invincibleTimer: p.invincibleTimer,
      name: p.name,
      color: p.color,
      rating: p.rating,
      title: p.title
    }
  });
};

function applyRemotePlayerState(roleNum, st) {
  const maxSlot = getRoomSlotLimit();
  if (!Number.isInteger(roleNum) || roleNum < 1 || roleNum > maxSlot || roleNum === myRole || !st) return;
  if (st.spectator || isRoleSpectating(roleNum)) return;
  const target = ensurePlayerSlot(roleNum);
  if (!target) return;

  if (typeof st.x === "number" && Number.isFinite(st.x)) target.x = st.x;
  if (typeof st.y === "number" && Number.isFinite(st.y)) target.y = st.y;
  if (typeof st.vx === "number" && Number.isFinite(st.vx)) target.vx = st.vx;
  if (typeof st.vy === "number" && Number.isFinite(st.vy)) target.vy = st.vy;
  if (typeof st.facing === "number") target.facing = st.facing >= 0 ? 1 : -1;
  if (typeof st.jumps === "number" && Number.isFinite(st.jumps)) target.jumps = st.jumps;
  if (typeof st.onGround === "boolean") target.onGround = st.onGround;
  if (typeof st.percent === "number" && Number.isFinite(st.percent)) target.percent = st.percent;
  if (typeof st.stocks === "number" && Number.isFinite(st.stocks)) {
    target.stocks = Math.max(0, st.stocks);
  }
  if (typeof st.active === "boolean") {
    target.active = st.active && (target.stocks > 0 || phase !== "playing");
  }
  if (phase === "playing" && target.stocks <= 0) {
    target.active = false;
  }
  target.spectator = false;
  if (typeof st.charKey === "string") target.charKey = st.charKey;
  if (typeof st.atkTimer === "number" && Number.isFinite(st.atkTimer)) target.atkTimer = st.atkTimer;
  if (typeof st.atkType === "string" || st.atkType === null) target.atkType = st.atkType;
  if (typeof st.atkDir === "string") target.atkDir = st.atkDir;
  if (typeof st.hasHit === "boolean") target.hasHit = st.hasHit;
  if (typeof st.smashCharging === "boolean") target.smashCharging = st.smashCharging;
  if (typeof st.smashChargeRatio === "number" && Number.isFinite(st.smashChargeRatio)) target.smashChargeRatio = st.smashChargeRatio;
  if (typeof st.enhanceLevel === "number" && Number.isFinite(st.enhanceLevel)) target.enhanceLevel = st.enhanceLevel;
  if (typeof st.hammerCharge === "number" && Number.isFinite(st.hammerCharge)) target.hammerCharge = st.hammerCharge;
  if (typeof st.critReady === "boolean") target.critReady = st.critReady;
  if (typeof st.critActive === "boolean") target.critActive = st.critActive;
  if (typeof st.mp === "number" && Number.isFinite(st.mp)) target.mp = st.mp;
  if (typeof st.magicMode === "string") target.magicMode = st.magicMode;
  if (typeof st.trapMode === "string") target.trapMode = st.trapMode;
  if (typeof st.frozen === "boolean") target.frozen = st.frozen;
  if (typeof st.stun === "number" && Number.isFinite(st.stun)) target.stun = st.stun;
  if (typeof st.shielding === "boolean") target.shielding = st.shielding;
  if (typeof st.shieldHp === "number" && Number.isFinite(st.shieldHp)) target.shieldHp = st.shieldHp;
  if (typeof st.burnedOut === "boolean") target.burnedOut = st.burnedOut;
  if (typeof st.ultGauge === "number" && Number.isFinite(st.ultGauge)) target.ultGauge = st.ultGauge;
  if (typeof st.invincibleTimer === "number" && Number.isFinite(st.invincibleTimer)) target.invincibleTimer = st.invincibleTimer;
  if (typeof st.name === "string") target.name = sanitizePlayerName(st.name, roleNum);
  if (typeof st.color === "string") target.color = sanitizeColorHex(st.color, roleNum);
  if (typeof st.rating === "number" && Number.isFinite(st.rating)) target.rating = st.rating;
  if (typeof st.title === "string") target.title = st.title;

  if (phase === "playing") {
    checkMatchEndCondition();
  }
}

function handleServerSocketMessage(data) {
  if (!data || typeof data !== "object") return;
  const maxP = getMaxBattlePlayersCount();
  const maxSlot = getRoomSlotLimit();

  switch (data.type) {
    case "role": {
      myRole = Number(data.role) || 0;
      isRoomFullBlocked = false;
      if (isRankedRoom()) {
        isSpectator = !activeRankedPair ||
          (myRole !== Number(activeRankedPair.a) && myRole !== Number(activeRankedPair.b));
      } else if (myRole > maxP) {
        spectatorRoles.add(myRole);
        isSpectator = true;
      } else {
        isSpectator = false;
      }
      if (myRole >= 1 && myRole <= maxSlot) {
        const myP = ensurePlayerSlot(myRole);
        if (myP) {
          myP.name = sanitizePlayerName(myName, myRole);
          myP.color = sanitizeColorHex(myColor, myRole);
          myP.charKey = selectedChar;
          myP.spectator = isSpectator;
          myP.rating = myRating;
          myP.title = equippedTitle;
        }
      }
      if (!activeRoles.includes(myRole) && myRole > 0) {
        activeRoles = [...activeRoles, myRole].sort((a, b) => a - b);
      }
      syncActivePlayersFromRoles();
      updatePassphraseUI();
      updateLoopUI();
      break;
    }

    case "room": {
      const incomingRoles = Array.isArray(data.roles)
        ? data.roles.map(Number).filter(r => Number.isInteger(r) && r >= 1)
        : [];
      for (const r of incomingRoles) {
        if (r !== myRole) seenPeerRoles.add(r);
        if (!isRankedRoom() && r > maxP) spectatorRoles.add(r);
      }
      activeRoles = incomingRoles.sort((a, b) => a - b);
      syncReadyRolesToActive();
      syncActivePlayersFromRoles();
      ensureNonConflictingColor();
      if (phase !== "playing") {
        positionPlayersAtSpawn();
      }
      updatePassphraseUI();
      updateLoopUI();
      break;
    }

    case "room_state": {
      if (isPracticeMode || isPublicLobbyRoom() || isRankedRoom()) break;
      if (typeof data.stageKey === "string" && data.stageKey && data.stageKey !== currentStageKey) {
        setStage(data.stageKey, false);
      }
      if (typeof data.mode === "string" && data.mode && data.mode !== gameMode) {
        setMode(data.mode, false);
      }
      if (Array.isArray(data.readyRoles)) {
        readyRoles = new Set(
          data.readyRoles
            .map(Number)
            .filter(r => Number.isInteger(r) && r >= 1 && r <= maxP && !isRoleSpectating(r))
        );
      }
      if (typeof data.phase === "string" && data.phase) {
        if (data.phase === "playing" && phase !== "playing" && !data.matchFinished) {
          beginActualMatch();
        } else if (data.phase === "countdown" && phase !== "playing" && phase !== "countdown") {
          startTenSecondCountdown();
        } else if ((data.phase === "map_select" || data.phase === "char_select") && phase !== "playing") {
          phase = data.phase;
        }
      }
      syncActivePlayersFromRoles();
      updateLoopUI();
      updatePassphraseUI();
      break;
    }

    case "leave": {
      const leftRole = Number(data.role);
      if (leftRole > 0) {
        const wasSpec = isRoleSpectating(leftRole) || (!isRankedRoom() && leftRole > maxP);
        seenPeerRoles.delete(leftRole);
        readyRoles.delete(leftRole);
        spectatorRoles.delete(leftRole);
        activeRoles = activeRoles.filter(r => r !== leftRole);
        delete rankedQueueEntries[leftRole];
        if (players[leftRole]) {
          players[leftRole].active = false;
          players[leftRole].spectator = false;
          players[leftRole].stocks = 0;
        }
        if (!wasSpec && phase === "playing" && (matchStartedAt <= 0 || performance.now() - matchStartedAt >= 1500)) {
          if (isRankedRoom() && activeRankedPair && !gameOverSent) {
            const pairRoles = [Number(activeRankedPair.a), Number(activeRankedPair.b)].filter(Boolean);
            if (pairRoles.includes(myRole) && pairRoles.includes(leftRole)) {
              broadcastGameOver({ type: "player", winnerRole: myRole, reason: "opponent_left" });
            }
          } else {
            checkMatchEndCondition();
          }
        }
      }
      syncActivePlayersFromRoles();
      if (phase !== "playing") {
        positionPlayersAtSpawn();
      }
      updatePassphraseUI();
      updateLoopUI();
      break;
    }

    case "full": {
      isRoomFullBlocked = true;
      setStatusBanner("満員のため入室できませんでした");
      syncActivePlayersFromRoles();
      updatePassphraseUI();
      updateLoopUI();
      break;
    }

    case "hello":
    case "profile": {
      const r = Number(data.role);
      if (r >= 1 && r <= maxSlot) {
        seenPeerRoles.add(r);
        const p = ensurePlayerSlot(r);
        if (p) {
          if (typeof data.name === "string") p.name = sanitizePlayerName(data.name, r);
          if (typeof data.color === "string") p.color = sanitizeColorHex(data.color, r);
          if (typeof data.rating === "number") p.rating = data.rating;
          if (typeof data.title === "string") p.title = data.title;
          if (typeof data.charKey === "string") {
            p.charKey = data.charKey;
            p.jumps = getMaxJumpsForPlayer(p);
          }
        }
      }
      if (r > 0) {
        const prev = rankedRosterProfiles[r] || {};
        rankedRosterProfiles[r] = {
          role: r,
          name: typeof data.name === "string" ? sanitizePlayerName(data.name, r) : (prev.name || `Player${r}`),
          rating: typeof data.rating === "number" ? data.rating : (prev.rating || DEFAULT_RATING),
          title: typeof data.title === "string" ? data.title : (prev.title || "rookie")
        };
      }
      if (data.type === "hello" && myRole > 0) {
        sendProfileSync();
        if (isRankedRoom() && isInRankedQueue) {
          broadcastRankedQueueState();
        }
        if (isHost()) sendLoopStateSync();
      }
      updatePassphraseUI();
      updateLoopUI();
      break;
    }

    case "char": {
      const r = Number(data.role);
      if (r >= 1 && r <= maxSlot && typeof data.charKey === "string") {
        const p = ensurePlayerSlot(r);
        if (p) {
          p.charKey = data.charKey;
          p.jumps = getMaxJumpsForPlayer(p);
        }
      }
      break;
    }

    case "mode_switch": {
      const r = Number(data.role);
      if (r > 0 && r !== myRole && typeof data.mode === "string") {
        const cKey = typeof data.charKey === "string"
          ? data.charKey
          : ((players[r] && players[r].charKey) ? players[r].charKey : "elementalist");
        if (players[r]) {
          if (cKey === "elementalist") players[r].magicMode = data.mode;
          else if (cKey === "trapper") players[r].trapMode = data.mode;
        }
        announceModeSwitch(r, cKey, data.mode, false);
      }
      break;
    }

    case "stage": {
      if (typeof data.stageKey === "string") {
        setStage(data.stageKey, false);
      }
      break;
    }

    case "mode": {
      if (typeof data.mode === "string") {
        setMode(data.mode, false);
      }
      break;
    }

    case "ready_state": {
      const r = Number(data.role);
      if (r > 0 && !isRoleSpectating(r)) {
        if (data.ready) readyRoles.add(r);
        else readyRoles.delete(r);
        checkAllReadyAndStartCountdown();
      }
      break;
    }

    case "loop_state": {
      if (typeof data.stageKey === "string" && data.stageKey !== currentStageKey) {
        setStage(data.stageKey, false);
      }
      if (typeof data.mode === "string" && data.mode !== gameMode) {
        setMode(data.mode, false);
      }
      if (Array.isArray(data.readyRoles)) {
        readyRoles = new Set(data.readyRoles.map(Number).filter(r => r > 0 && !isRoleSpectating(r)));
      }
      if (Array.isArray(data.spectatorRoles)) {
        spectatorRoles = new Set(data.spectatorRoles.map(Number).filter(Boolean));
        isSpectator = isRoleSpectating(myRole);
      }
      if (typeof data.phase === "string" && data.phase !== phase) {
        if (data.phase === "countdown" && phase !== "playing" && phase !== "countdown") {
          startTenSecondCountdown();
        } else if (data.phase === "playing" && phase !== "playing") {
          beginActualMatch();
        } else if (data.phase === "map_select" || data.phase === "char_select") {
          phase = data.phase;
          updateLoopUI();
          updatePassphraseUI();
        }
      } else {
        checkAllReadyAndStartCountdown();
      }
      break;
    }

    case "state": {
      applyRemotePlayerState(Number(data.role), data.state);
      break;
    }

    case "clone_sync": {
      const r = Number(data.role);
      if (r > 0 && !isRoleSpectating(r)) {
        if (data.clone) {
          clones[r] = data.clone;
        } else {
          delete clones[r];
          if (players[r]) players[r].hasClone = false;
        }
      }
      break;
    }

    case "clone_hit": {
      const ownerRole = Number(data.ownerRole);
      if (ownerRole > 0) {
        if (data.clone) {
          clones[ownerRole] = data.clone;
        } else {
          delete clones[ownerRole];
          if (players[ownerRole]) players[ownerRole].hasClone = false;
        }
      }
      break;
    }

    case "hit": {
      const targetRole = Number(data.targetRole);
      if (targetRole === myRole && !isSpectator && !isRoleSpectating(myRole)) {
        const me = players[myRole];
        if (me && me.active && !me.spectator && (me.stocks || 0) > 0 && (me.invincibleTimer || 0) <= 0) {
          const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[me.charKey]) ? CHAR_SPECS[me.charKey] : { weight: 1.0 };
          const hitMeta = data.meta || {};
          if (me.shielding && !me.burnedOut && !hitMeta.pierceGuard) {
            me.shieldHp = Math.max(0, (me.shieldHp || 160) - (data.dmg || 8) * 1.6);
            if (me.shieldHp <= 0 && typeof triggerBurnout === "function") triggerBurnout(me);
            sendMyState(me, true);
          } else {
            if (hitMeta.pierceGuard && me.shielding) {
              me.shielding = false;
            }
            if (me.charKey === "hammer" && typeof handleHammerIncomingHit === "function") {
              handleHammerIncomingHit(
                me,
                Boolean(hitMeta.wasSmash),
                Boolean(hitMeta.wasLight),
                performance.now()
              );
            }
            if (!hitMeta.wasUlt && typeof addUltimateGauge === "function" && !isUltimatesDisabled()) {
              addUltimateGauge(me, typeof ULTIMATE_HURT_GAIN !== "undefined" ? ULTIMATE_HURT_GAIN : 18);
            }
            me.percent = Math.min(999, (me.percent || 0) + (data.dmg || 8));
            if (data.effect === "freeze") {
              me.frozen = true;
              me.stun = Math.max(me.stun || 0, 55);
              me.smashCharging = false;
              me.smashPendingStop = false;
            } else if (data.effect === "trap_stun_2s") {
              me.stun = Math.max(me.stun || 0, 120);
              me.smashCharging = false;
              me.smashPendingStop = false;
            } else if (data.effect === "burn") {
              burnDebuffs.push({ targetRole: myRole, dmgPerTick: 4, ticksLeft: 3, tickTimer: 0 });
            } else if ((data.basePower || 0) > 0) {
              me.stun = Math.max(me.stun || 0, 14);
            }
            const dir = (data.hitDir || 1) >= 0 ? 1 : -1;
            if ((data.basePower || 0) > 0) {
              me.smashCharging = false;
              me.smashPendingStop = false;
              me.smashChargeRatio = 0;
              me.knockbackLockFrames = 10;

              const kbScale = typeof getKnockbackMultiplier === "function"
                ? getKnockbackMultiplier(me.percent, spec.weight || 1.0)
                : (1 + (me.percent || 0) / 80);
              const power = (data.basePower || 0) * kbScale;
              const isHorizontal = hitMeta.isHorizontal !== false;
              if (isHorizontal) {
                me.vx = dir * Math.max(5.5, power * (hitMeta.wasSmash ? 1.35 : 1.15));
                me.vy = -Math.max(1.8, Math.min(8.5, power * Math.min(0.35, (data.upAngleMult || 0.62) * 0.48)));
              } else {
                me.vx = dir * Math.max(2.5, power * 0.55);
                me.vy = -Math.max(4.5, power * (data.upAngleMult || 0.72));
              }
              me.onGround = false;
            }
            if (typeof spawnHitSpark === "function") {
              spawnHitSpark(me.x + me.w * 0.5, me.y + me.h * 0.5, hitMeta.wasSmash ? "#fde047" : "#fb7185", hitMeta.wasSmash ? 14 : 8);
            }
            sendMyState(me, true);
          }
        }
      }
      break;
    }

    case "projectile": {
      if (data.proj && !isRoleSpectating(data.proj.ownerRole)) projectiles.push(data.proj);
      break;
    }

    case "beam": {
      if (data.beam && !isRoleSpectating(data.beam.ownerRole)) beams.push(data.beam);
      break;
    }

    case "ring": {
      if (data.ring && !isRoleSpectating(data.ring.ownerRole)) ringEffects.push(data.ring);
      break;
    }

    case "trap_place": {
      if (data.trap && !isRoleSpectating(data.trap.ownerRole)) traps.push(data.trap);
      break;
    }

    case "trap_detonate": {
      if (data.trapId) {
        traps = traps.filter(t => t.id !== data.trapId);
      }
      if (data.effectObj && !isRoleSpectating(data.effectObj.ownerRole)) trapEffects.push(data.effectObj);
      break;
    }

    case "ult_fx": {
      if (data.fx && !isRoleSpectating(data.fx.ownerRole)) ultEffects.push(data.fx);
      break;
    }

    case "gameover": {
      const info = data.info || ((data.winnerRole || data.winnerTeam) ? data : null);
      if (info && phase === "playing" && !gameOverSent) {
        gameOverSent = true;
        finishGame(info);
      }
      break;
    }

    case "ranked_updated": {
      const curName = loggedInUsername || sanitizePlayerName(myName, myRole || 1);
      const isWinnerMe = (curName && data.winnerName === curName) || (myRole > 0 && Number(data.winnerRole) === myRole);
      const isLoserMe = !isWinnerMe && ((curName && data.loserName === curName) || (myRole > 0 && Number(data.loserRole) === myRole));

      if (isWinnerMe && typeof data.winnerRating === "number") {
        myRating = data.winnerRating;
        myPeakRating = Math.max(myPeakRating, myRating);
        if (typeof data.winnerWins === "number") myStats.wins = data.winnerWins;
        saveRatingAndTitles();
        updateRatingBadge();
      } else if (isLoserMe && typeof data.loserRating === "number") {
        myRating = data.loserRating;
        if (typeof data.loserLosses === "number") myStats.losses = data.loserLosses;
        saveRatingAndTitles();
        updateRatingBadge();
      }

      if (winnerInfo && winnerInfo.rankedResult) {
        if (isWinnerMe && typeof data.winnerDelta === "number") {
          winnerInfo.rankedResult.delta = data.winnerDelta;
          winnerInfo.rankedResult.rating = myRating;
        } else if (isLoserMe && typeof data.loserDelta === "number") {
          winnerInfo.rankedResult.delta = data.loserDelta;
          winnerInfo.rankedResult.rating = myRating;
        }
        updateLoopUI();
      }

      fetchAndRenderRanking(20, false);
      updateRankedQueueUI();
      break;
    }

    case "ranked_queue": {
      if (data.entry && data.entry.role) {
        const r = Number(data.entry.role);
        if (data.active === false) {
          delete rankedQueueEntries[r];
        } else {
          rankedQueueEntries[r] = data.entry;
          rankedRosterProfiles[r] = {
            role: r,
            name: sanitizePlayerName(data.entry.name, r),
            rating: Number(data.entry.rating) || DEFAULT_RATING,
            title: data.entry.title || "rookie"
          };
        }
        updateRankedQueueUI();
      }
      break;
    }

    case "ranked_matched": {
      if (data.pair) {
        const a = Number(data.pair.a);
        const b = Number(data.pair.b);
        if (myRole === a && b > 0) lastRankedOpponentRole = b;
        else if (myRole === b && a > 0) lastRankedOpponentRole = a;
        activeRankedMatchId = data.matchId || "";
        startRankedPairMatch(data.pair);
      }
      break;
    }

    case "chat": {
      pushChatMessage(data, true);
      break;
    }

    default:
      break;
  }
}

window.connectToPassphrase = function connectToPassphrase(phrase, resetState = true) {
  if (!loggedInUsername) {
    showAuthGateIfRequired();
    return;
  }
  const cleanPhrase = sanitizePassphrase(phrase);
  currentPassphrase = cleanPhrase;
  isPracticeMode = false;
  isPracticeStopped = false;
  isPracticeReady = false;
  entryBlockedByHost = false;
  isRoomFullBlocked = false;
  isSpectator = false;
  seenPeerRoles.clear();

  if (resetState) {
    clearTimers();
    phase = "map_select";
    readyRoles.clear();
    spectatorRoles.clear();
    resetPlayersForNewMatch();
  }

  if (isRankedRoom()) {
    isInRankedQueue = false;
    activeRankedPair = null;
    activeRankedMatchId = "";
    isSpectator = true;
  }

  restoreChatHistoryForCurrentRoom();
  syncActivePlayersFromRoles();
  if (phase !== "playing") {
    positionPlayersAtSpawn();
  }

  try {
    const wsUrl = buildSmashWsUrl(getServerRoomId());
    if (ws && ws.readyState <= WebSocket.OPEN) {
      try { ws.close(); } catch (_) { }
    }
    const nextWs = new WebSocket(wsUrl);
    nextWs.addEventListener("open", () => {
      sendHelloPacket();
    });
    nextWs.addEventListener("message", (ev) => {
      try {
        const data = JSON.parse(ev.data);
        handleServerSocketMessage(data);
      } catch (_) { }
    });
    nextWs.addEventListener("close", () => {
      if (ws === nextWs) {
        myRole = 0;
        activeRoles = [];
        syncActivePlayersFromRoles();
        updatePassphraseUI();
        updateLoopUI();
      }
    });
    nextWs.addEventListener("error", () => {
      // WebSocketサーバー未起動・未接続でもローカル画面遷移は維持する
    });
    ws = nextWs;
  } catch (_) {
    // WebSocket生成失敗時もUI切替は継続
  }

  updatePassphraseUI();
  updateLoopUI();
};
