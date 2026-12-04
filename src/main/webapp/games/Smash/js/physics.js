globalThis.BLAST_MARGIN_X = (typeof BLAST_MARGIN_X === "number") ? BLAST_MARGIN_X : 640;
globalThis.BLAST_TOP_MARGIN = (typeof BLAST_TOP_MARGIN === "number") ? BLAST_TOP_MARGIN : 520;
globalThis.BLAST_BOTTOM_MARGIN = (typeof BLAST_BOTTOM_MARGIN === "number") ? BLAST_BOTTOM_MARGIN : 480;

globalThis.EFFECTIVE_GRAVITY_ACCEL = (typeof EFFECTIVE_GRAVITY_ACCEL === "number")
  ? EFFECTIVE_GRAVITY_ACCEL
  : ((typeof GRAVITY_ACCEL === "number") ? GRAVITY_ACCEL * 1.38 : 0.76);
globalThis.EFFECTIVE_MAX_FALL_SPEED = (typeof EFFECTIVE_MAX_FALL_SPEED === "number")
  ? EFFECTIVE_MAX_FALL_SPEED
  : ((typeof MAX_FALL_SPEED === "number") ? MAX_FALL_SPEED * 1.22 : 17.5);
globalThis.KNOCKBACK_EXTRA_MULT = (typeof KNOCKBACK_EXTRA_MULT === "number") ? KNOCKBACK_EXTRA_MULT : 0.42;
globalThis.ULTIMATE_MAX_GAUGE = (typeof ULTIMATE_MAX_GAUGE === "number") ? ULTIMATE_MAX_GAUGE : 500;
globalThis.ULTIMATE_HIT_GAIN = (typeof ULTIMATE_HIT_GAIN === "number") ? ULTIMATE_HIT_GAIN : 25;
globalThis.ULTIMATE_HURT_GAIN = (typeof ULTIMATE_HURT_GAIN === "number") ? ULTIMATE_HURT_GAIN : 18;
globalThis.MAX_MP = (typeof MAX_MP === "number") ? MAX_MP : 100;
globalThis.GUARDIAN_INVINCIBLE_HITS = (typeof GUARDIAN_INVINCIBLE_HITS === "number") ? GUARDIAN_INVINCIBLE_HITS : 5;
globalThis.GUARDIAN_INVINCIBLE_FRAMES = (typeof GUARDIAN_INVINCIBLE_FRAMES === "number") ? GUARDIAN_INVINCIBLE_FRAMES : 180;
globalThis.SUMMON_CLONE_MAX_PERCENT = (typeof SUMMON_CLONE_MAX_PERCENT === "number") ? SUMMON_CLONE_MAX_PERCENT : 100;

function getKnockbackMultiplier(percent, weight = 1.0) {
  const pct = Math.max(0, Number(percent) || 0);
  const w = Math.max(0.65, Number(weight) || 1.0);
  const pctScale = (typeof KNOCKBACK_PERCENT_SCALE === "number") ? KNOCKBACK_PERCENT_SCALE : 0.012;
  const powerScale = (typeof KNOCKBACK_POWER_SCALE === "number") ? KNOCKBACK_POWER_SCALE : 1.0;
  const curve = (1 + pct * pctScale) * (1 + Math.pow(pct / 160, 1.35) * 0.45);
  return (curve / w) * powerScale * globalThis.KNOCKBACK_EXTRA_MULT;
}

function getSmashGravityStep(entity, dtScale = 1) {
  const baseGrav = (typeof globalThis.EFFECTIVE_GRAVITY_ACCEL === "number")
    ? globalThis.EFFECTIVE_GRAVITY_ACCEL
    : ((typeof GRAVITY_ACCEL === "number" ? GRAVITY_ACCEL : 0.40) * 1.38);
  const spec = (entity && typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[entity.charKey])
    ? CHAR_SPECS[entity.charKey]
    : null;
  const weight = (spec && typeof spec.weight === "number") ? spec.weight : 1.0;

  const weightGravFactor = Math.max(0.84, Math.min(1.26, 0.82 + weight * 0.22));
  const vy = (entity && typeof entity.vy === "number") ? entity.vy : 0;

  let phaseMult = 1.0;
  if (vy < -1.8) {
    phaseMult = 0.72;
  } else if (Math.abs(vy) <= 1.8) {
    phaseMult = 0.72;
  } else {
    phaseMult = 1.18;
  }

  return baseGrav * weightGravFactor * phaseMult * dtScale;
}

function getSmashMaxFallSpeed(entity, fastFall = false) {
  const baseMaxFall = (typeof globalThis.EFFECTIVE_MAX_FALL_SPEED === "number")
    ? globalThis.EFFECTIVE_MAX_FALL_SPEED
    : ((typeof MAX_FALL_SPEED === "number" ? MAX_FALL_SPEED : 12.5) * 1.22);
  const spec = (entity && typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[entity.charKey])
    ? CHAR_SPECS[entity.charKey]
    : null;
  const weight = (spec && typeof spec.weight === "number") ? spec.weight : 1.0;
  const weightFallFactor = Math.max(0.88, Math.min(1.22, 0.86 + weight * 0.16));

  let maxFall = baseMaxFall * weightFallFactor;
  if (fastFall && entity && !entity.onGround && entity.vy > -0.5) {
    maxFall *= 1.36;
  }
  return maxFall;
}

function applySmashGravityAndFall(entity, dtScale = 1, fastFall = false) {
  if (!entity) return;
  const gravStep = getSmashGravityStep(entity, dtScale);
  const extraFastDrop = (fastFall && !entity.onGround && entity.vy > -0.5)
    ? gravStep * 0.65
    : 0;
  const maxFall = getSmashMaxFallSpeed(entity, fastFall);
  entity.vy = Math.min(maxFall, entity.vy + gravStep + extraFastDrop);
}

function getBlastBounds() {
  const w = (typeof canvas !== "undefined" && canvas && canvas.width) ? canvas.width : 1080;
  const h = (typeof canvas !== "undefined" && canvas && canvas.height) ? canvas.height : 600;
  const left = (typeof BLAST_LEFT === "number") ? Math.min(BLAST_LEFT, -globalThis.BLAST_MARGIN_X) : -globalThis.BLAST_MARGIN_X;
  const right = (typeof BLAST_RIGHT === "number") ? Math.max(BLAST_RIGHT, w + globalThis.BLAST_MARGIN_X) : w + globalThis.BLAST_MARGIN_X;
  const top = (typeof BLAST_TOP === "number") ? Math.min(BLAST_TOP, -globalThis.BLAST_TOP_MARGIN) : -globalThis.BLAST_TOP_MARGIN;
  const bottom = (typeof BLAST_BOTTOM === "number") ? Math.max(BLAST_BOTTOM, h + globalThis.BLAST_BOTTOM_MARGIN) : h + globalThis.BLAST_BOTTOM_MARGIN;
  return { left, right, top, bottom };
}

function isOutOfBlastZone(entity) {
  if (!entity) return false;
  const b = getBlastBounds();
  const cx = entity.x + (entity.w || 0) * 0.5;
  const cy = entity.y + (entity.h || 0) * 0.5;
  return cx < b.left || cx > b.right || cy < b.top || cy > b.bottom;
}

function isImmersionActive(entity) {
  if (!entity) return false;
  return Boolean(entity.immersionActive || entity.inZone || entity.focusMode);
}

function getSmashLikeMoveAcc(entity, spec) {
  const baseAcc = (typeof getEffectiveMoveAcc === "function")
    ? getEffectiveMoveAcc(entity, spec)
    : (spec && spec.moveAcc) || 0.65;
  return baseAcc * 0.48;
}

function getSmashLikeFriction(entity, spec) {
  const baseFriction = (spec && typeof spec.friction === "number") ? spec.friction : 0.85;
  if (entity && entity.onIce) {
    return Math.min(0.82, Math.max(0.66, baseFriction * 0.85));
  }
  if (entity && entity.onGround) {
    return Math.min(0.46, Math.max(0.26, baseFriction * 0.44));
  }
  return Math.max(0.88, Math.min(0.95, baseFriction * 0.94));
}

function applyTurnaroundFriction(entity, inputDir, dtScale = 1) {
  if (!entity || !inputDir) return;
  const movingOpposite = (inputDir < 0 && entity.vx > 0.15) || (inputDir > 0 && entity.vx < -0.15);
  if (!movingOpposite) return;
  const turnBrake = entity.onGround ? 0.25 : 0.86;
  entity.vx *= Math.pow(turnBrake, dtScale);
  if (Math.abs(entity.vx) < 0.15) {
    entity.vx = 0;
  }
}

function getSmashLikeMaxSpeed() {
  const capBase = (typeof MAX_MOVE_SPEED === "number") ? MAX_MOVE_SPEED : 6.0;
  return capBase * 2.1;
}

function applySmashChargeMovementLock(entity, dtScale = 1) {
  if (!entity || !entity.smashCharging) return;
  if ((entity.knockbackLockFrames || 0) > 0) {
    entity.smashCharging = false;
    entity.smashPendingStop = false;
    return;
  }
  entity.vx = 0;
  if (entity.vy < 0) {
    entity.vy = 0;
  }
  if (isImmersionActive(entity)) {
    entity.smashChargeRatio = Math.min(1, (entity.smashChargeRatio || 0) + 0.006 * dtScale);
  }
}

function isSmashStopWaiting(entity) {
  if (!entity) return false;
  return Boolean(entity.smashPendingStop && !entity.smashCharging);
}

function canJumpDuringSmashState(entity) {
  if (!entity) return true;
  return !(entity.smashCharging || entity.smashPendingStop);
}

function isSmashPrioritizedOverMove(entity, smashKeyDown = false) {
  if (!entity) return false;
  return Boolean(smashKeyDown || entity.smashPendingStop || entity.smashCharging);
}

function canStartSmashChargeNow(entity) {
  if (!entity) return false;
  if (typeof hasTraitOnKeyK === "function" && hasTraitOnKeyK(entity)) return false;
  if (entity.stocks <= 0 || entity.stun > 0 || entity.frozen || entity.burnedOut || entity.shielding) return false;
  if (entity.atkTimer > 0 || entity.cooldown > 0) return false;
  return Boolean(entity.onGround && Math.abs(entity.vx) <= 1.6);
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function segmentIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;

  const checks = [
    [-dx, x1 - rx],
    [dx, rx + rw - x1],
    [-dy, y1 - ry],
    [dy, ry + rh - y1]
  ];

  for (let i = 0; i < checks.length; i++) {
    const p = checks[i][0];
    const q = checks[i][1];
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function getAllStageObstacles() {
  const st = getCurrentStage();
  return [
    ...(st.solids || []),
    ...(st.platforms || []),
    ...(st.movingPlatforms || []),
    ...getVisibleDisappearingPlatforms(st)
  ];
}

function isBlockedByStageSegment(x1, y1, x2, y2) {
  const obstacles = getAllStageObstacles();
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    if (segmentIntersectsRect(x1, y1, x2, y2, ob.x, ob.y, ob.w, ob.h)) {
      return true;
    }
  }
  return false;
}

function doesMeleeHitEntity(hb, originX, originY, target) {
  if (!rectsOverlap(hb, target)) return false;
  const tx = target.x + target.w * 0.5;
  const ty = target.y + target.h * 0.5;
  return !isBlockedByStageSegment(originX, originY, tx, ty);
}

function getClippedBeamRect(bm) {
  const obstacles = getAllStageObstacles();
  const bx = bm.x;
  const by = bm.y;
  const bw = bm.w;
  const bh = bm.h;
  const midY = by + bh * 0.5;

  if (bm.dir === 1) {
    let endX = bx + bw;
    const startX = bx;
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (midY >= ob.y && midY <= ob.y + ob.h && ob.x + ob.w > startX && ob.x < endX) {
        endX = Math.max(startX, ob.x);
      }
    }
    return { x: startX, y: by, w: Math.max(0, endX - startX), h: bh };
  } else {
    let startX = bx;
    const endX = bx + bw;
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (midY >= ob.y && midY <= ob.y + ob.h && ob.x < endX && ob.x + ob.w > startX) {
        startX = Math.min(endX, ob.x + ob.w);
      }
    }
    return { x: startX, y: by, w: Math.max(0, endX - startX), h: bh };
  }
}

function getMeleeHitbox(p, nowMs = performance.now()) {
  if (p.atkTimer <= 0 || !p.atkType) return null;
  const atkDir = p.atkDir || "side";
  if (p.charKey === "mage" && p.atkType === "light" && atkDir === "side") return null;

  const isSmash = p.atkType === "smash";
  if (!isSmash && atkDir === "up") {
    const w = 44;
    const h = 34;
    return {
      x: p.x + p.w * 0.5 - w * 0.5,
      y: p.y - h + 4,
      w,
      h,
      isSmash: false,
      atkDir: "up"
    };
  }
  if (!isSmash && atkDir === "down") {
    const w = 44;
    const h = 30;
    return {
      x: p.x + p.w * 0.5 - w * 0.5,
      y: p.y + p.h - 4,
      w,
      h,
      isSmash: false,
      atkDir: "down"
    };
  }

  const isHammerCrit = p.charKey === "hammer" && isSmash && (typeof isHammerCritState === "function" ? isHammerCritState(p, nowMs) : false);
  const chargeBonusW = isSmash ? Math.round((p.smashChargeRatio || 0) * 14) : 0;
  let w = (isSmash ? 60 : 40) + chargeBonusW;
  let h = isSmash ? 42 : 26;
  if (p.charKey === "hammer" && isSmash) {
    w = (isHammerCrit ? 86 : 72) + chargeBonusW;
    h = isHammerCrit ? 50 : 42;
  }
  return {
    x: p.facing === 1 ? p.x + p.w - 2 : p.x - w + 2,
    y: p.y + (isHammerCrit ? -2 : (isSmash ? 1 : 9)),
    w, h, isSmash, atkDir: "side"
  };
}

function checkHitEnemyClonesByBoxForActor(attackerRole, box, dmg, basePower, dir, effect = null, upAngleMult = 0.62, hitOwnerList = null, originX = null, originY = null, ignoreStageBlock = false, hitMeta = {}) {
  for (const ownerStr of Object.keys(clones)) {
    const ownerRole = Number(ownerStr);
    if (ownerRole === attackerRole || isSameTeam(attackerRole, ownerRole) || isRoleSpectating(ownerRole)) continue;
    if (hitOwnerList && hitOwnerList.includes(ownerRole)) continue;
    const cl = clones[ownerRole];
    if (!cl || !cl.active) continue;
    if (!rectsOverlap(box, cl)) continue;
    if (!ignoreStageBlock && originX !== null && originY !== null) {
      if (isBlockedByStageSegment(originX, originY, cl.x + cl.w * 0.5, cl.y + cl.h * 0.5)) continue;
    }
    if (hitOwnerList) hitOwnerList.push(ownerRole);
    if (typeof window.sendHitFromActorToClone === "function") {
      window.sendHitFromActorToClone(attackerRole, ownerRole, dmg, basePower, dir, effect, upAngleMult, hitMeta);
    } else if (typeof applyHitToCloneByOwner === "function") {
      applyHitToCloneByOwner(ownerRole, dmg, basePower, dir, effect, upAngleMult, hitMeta);
    }
    return true;
  }
  return false;
}

function triggerBurnout(entity) {
  if (!entity || (entity.invincibleTimer || 0) > 0) return;
  entity.shielding = false;
  entity.shieldHp = 0;
  entity.burnedOut = true;
  entity.frozen = false;
  entity.stun = 180;
  entity.vy = -5.5;
  entity.vx = 0;
}

function applyIncomingHitToEntity(targetEntity, attackerRole, dmg, basePower, dir, effect = null, upAngleMult = 0.62, pierceGuard = false, hitMeta = {}) {
  if (!targetEntity) return;
  const maxShield = typeof MAX_SHIELD !== "undefined" ? MAX_SHIELD : 160;
  spawnHitSpark(targetEntity.x + targetEntity.w * 0.5, targetEntity.y + targetEntity.h * 0.5, hitMeta.wasCrit ? "#fde047" : "#f8fafc", hitMeta.wasSmash ? 14 : 6);
  const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[targetEntity.charKey]) ? CHAR_SPECS[targetEntity.charKey] : { weight: 1.0 };
  const wasSmash = !!hitMeta.wasSmash;
  const wasLight = !!hitMeta.wasLight;
  const nowMs = performance.now();

  const attacker = players[attackerRole];
  if (attacker && !hitMeta.fromClone && !hitMeta.wasUlt && typeof isUltimatesDisabled === "function" && !isUltimatesDisabled()) {
    addUltimateGauge(attacker, globalThis.ULTIMATE_HIT_GAIN);
  }
  if (targetEntity && !hitMeta.wasUlt && typeof isUltimatesDisabled === "function" && !isUltimatesDisabled()) {
    addUltimateGauge(targetEntity, globalThis.ULTIMATE_HURT_GAIN);
  }
  if (attacker && !hitMeta.fromClone) {
    if (attacker.charKey === "elementalist") {
      attacker.mp = Math.min(globalThis.MAX_MP, (attacker.mp || 0) + 5);
    }
    if (attacker.charKey === "guardian" && wasLight && (attacker.invincibleTimer || 0) <= 0) {
      attacker.guardianHits = (attacker.guardianHits || 0) + 1;
      if (attacker.guardianHits >= globalThis.GUARDIAN_INVINCIBLE_HITS) {
        attacker.guardianHits = 0;
        attacker.invincibleTimer = globalThis.GUARDIAN_INVINCIBLE_FRAMES;
      }
    }
    if (attacker.charKey === "hammer" && wasSmash && typeof handleHammerHitProgress === "function") {
      handleHammerHitProgress(attacker, !!hitMeta.wasCrit);
    }
  }

  if (targetEntity.charKey === "hammer" && typeof handleHammerIncomingHit === "function") {
    handleHammerIncomingHit(targetEntity, wasSmash, wasLight, nowMs);
  }

  if ((targetEntity.invincibleTimer || 0) > 0) return;

  if (effect === "burn") {
    if (targetEntity.shielding && !targetEntity.burnedOut && !pierceGuard) {
      targetEntity.shieldHp = Math.max(0, (targetEntity.shieldHp ?? maxShield) - (dmg || 5) * 2.0);
      if (targetEntity.shieldHp <= 0) triggerBurnout(targetEntity);
      return;
    }
    if (pierceGuard) targetEntity.shielding = false;
    burnDebuffs.push({ targetRole: targetEntity.role, attackerRole, ticksLeft: 5, tickTimer: 0, dmgPerTick: 5, dir: dir || 1 });
    return;
  }

  if (effect === "freeze") {
    if (targetEntity.shielding && !targetEntity.burnedOut && !pierceGuard) {
      targetEntity.shieldHp = Math.max(0, (targetEntity.shieldHp ?? maxShield) - 15);
      targetEntity.vx = (dir || 1) * 2.2;
      if (targetEntity.shieldHp <= 0) triggerBurnout(targetEntity);
      return;
    }
    if (pierceGuard) targetEntity.shielding = false;
    targetEntity.frozen = true;
    targetEntity.stun = Math.max(targetEntity.stun || 0, 60);
    targetEntity.vx = 0;
    targetEntity.shielding = false;
    targetEntity.smashCharging = false;
    targetEntity.smashPendingStop = false;
    return;
  }

  if (effect === "trap_stun_2s") {
    if (targetEntity.shielding && !targetEntity.burnedOut && !pierceGuard) {
      targetEntity.shieldHp = Math.max(0, (targetEntity.shieldHp ?? maxShield) - 20);
      if (targetEntity.shieldHp <= 0) triggerBurnout(targetEntity);
      return;
    }
    if (pierceGuard) targetEntity.shielding = false;
    targetEntity.percent += (dmg || 4);
    targetEntity.stun = Math.max(targetEntity.stun || 0, 120);
    targetEntity.vx = 0;
    targetEntity.vy = 0;
    targetEntity.shielding = false;
    targetEntity.smashCharging = false;
    targetEntity.smashPendingStop = false;
    return;
  }

  if (effect === "trap_wind") {
    if (targetEntity.shielding && !targetEntity.burnedOut && !pierceGuard) {
      targetEntity.shieldHp = Math.max(0, (targetEntity.shieldHp ?? maxShield) - 18);
      if (targetEntity.shieldHp <= 0) triggerBurnout(targetEntity);
      return;
    }
    if (pierceGuard) targetEntity.shielding = false;
    targetEntity.percent += (dmg || 8);
    targetEntity.smashCharging = false;
    targetEntity.smashPendingStop = false;
    targetEntity.smashChargeRatio = 0;
    targetEntity.knockbackLockFrames = 10;
    const kbScale = getKnockbackMultiplier(targetEntity.percent, spec.weight || 1.0);
    const power = basePower || 12.5;
    targetEntity.vx = (dir || 1) * power * 1.2 * kbScale;
    targetEntity.vy = -power * Math.min(0.32, (upAngleMult || 0.55) * 0.45) * kbScale;
    targetEntity.onGround = false;
    return;
  }

  if (targetEntity.shielding && !targetEntity.burnedOut && !pierceGuard) {
    targetEntity.shieldHp = Math.max(0, (targetEntity.shieldHp ?? maxShield) - dmg * 2.2);
    targetEntity.percent += Math.floor(dmg * 0.15);
    targetEntity.vx = dir * 2.2;
    if (targetEntity.shieldHp <= 0) triggerBurnout(targetEntity);
    return;
  }

  if (pierceGuard && targetEntity.shielding) {
    targetEntity.shielding = false;
  }

  targetEntity.percent += dmg;
  if (basePower > 0) {
    targetEntity.smashCharging = false;
    targetEntity.smashPendingStop = false;
    targetEntity.smashChargeRatio = 0;
    targetEntity.knockbackLockFrames = 10;
    const kbScale = getKnockbackMultiplier(targetEntity.percent, spec.weight || 1.0);
    const isHorizontal = hitMeta.isHorizontal !== false;
    if (isHorizontal) {
      targetEntity.vx = (dir || 1) * basePower * (wasSmash ? 1.35 : 1.15) * kbScale;
      targetEntity.vy = -basePower * Math.min(0.32, (upAngleMult || 0.62) * 0.45) * kbScale;
    } else {
      targetEntity.vx = (dir || 1) * basePower * 0.55 * kbScale;
      targetEntity.vy = -basePower * (upAngleMult || 0.62) * kbScale;
    }
    targetEntity.onGround = false;
  }
}

function applyDamageToMe(me, spec, dmg, basePower, dir, upAngleMult = 0.62, pierceGuard = false, hitMeta = {}) {
  if (!me || isSpectator) return;
  const maxShield = typeof MAX_SHIELD !== "undefined" ? MAX_SHIELD : 160;
  const wasSmash = !!hitMeta.wasSmash;
  spawnHitSpark(me.x + me.w * 0.5, me.y + me.h * 0.5, wasSmash ? "#fde047" : "#fb7185", wasSmash ? 14 : 6);
  if (!hitMeta.wasUlt && typeof isUltimatesDisabled === "function" && !isUltimatesDisabled()) {
    addUltimateGauge(me, globalThis.ULTIMATE_HURT_GAIN);
  }

  const nowMs = performance.now();
  let hammerChanged = false;
  if (me.charKey === "hammer" && typeof handleHammerIncomingHit === "function") {
    const res = handleHammerIncomingHit(me, wasSmash, !!hitMeta.wasLight, nowMs);
    hammerChanged = res.changed;
  }

  if ((me.invincibleTimer || 0) > 0) {
    if (hammerChanged && typeof sendMyState === "function") sendMyState(me, true);
    return;
  }

  if (me.shielding && !me.burnedOut && !pierceGuard) {
    me.shieldHp = Math.max(0, (me.shieldHp ?? maxShield) - dmg * 2.2);
    me.percent += Math.floor(dmg * 0.15);
    me.vx = dir * 2.2;
    if (me.shieldHp <= 0) {
      triggerBurnout(me);
    }
    if (typeof sendMyState === "function") sendMyState(me, true);
    return;
  }

  if (pierceGuard && me.shielding) {
    me.shielding = false;
  }

  me.percent += dmg;
  if (basePower > 0) {
    me.smashCharging = false;
    me.smashPendingStop = false;
    me.smashChargeRatio = 0;
    me.knockbackLockFrames = 10;
    const kbScale = getKnockbackMultiplier(me.percent, spec.weight || 1.0);
    const isHorizontal = hitMeta.isHorizontal !== false;
    if (isHorizontal) {
      me.vx = (dir || 1) * basePower * (wasSmash ? 1.35 : 1.15) * kbScale;
      me.vy = -basePower * Math.min(0.32, (upAngleMult || 0.62) * 0.45) * kbScale;
    } else {
      me.vx = (dir || 1) * basePower * 0.55 * kbScale;
      me.vy = -basePower * (upAngleMult || 0.62) * kbScale;
    }
    me.onGround = false;
  }
  if (typeof sendMyState === "function") sendMyState(me, true);
}

function applyHitToCloneByOwner(ownerRole, dmg, basePower, dir, effect = null, upAngleMult = 0.62, hitMeta = {}) {
  const cl = clones[ownerRole];
  const owner = players[ownerRole];
  if (!cl || !cl.active) return;
  spawnHitSpark(cl.x + cl.w * 0.5, cl.y + cl.h * 0.5, "#99f6e4", 6);

  let cloneHammerChanged = false;
  if (cl.charKey === "hammer" && typeof handleHammerIncomingHit === "function") {
    const res = handleHammerIncomingHit(cl, !!hitMeta.wasSmash, !!hitMeta.wasLight, performance.now());
    cloneHammerChanged = res.changed;
  }

  if (effect === "freeze") {
    cl.stun = Math.max(cl.stun || 0, 45);
    cl.percent += 4;
  } else if (effect === "trap_stun_2s") {
    cl.stun = Math.max(cl.stun || 0, 120);
    cl.vx = 0;
    cl.vy = 0;
    cl.percent += (dmg || 4);
  } else if (effect === "trap_wind") {
    const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[cl.charKey]) ? CHAR_SPECS[cl.charKey] : { weight: 1.0 };
    const kbScale = getKnockbackMultiplier(cl.percent, spec.weight || 1.0);
    const power = basePower || 12.5;
    cl.percent += (dmg || 8);
    cl.vx = (dir || 1) * power * 1.2 * kbScale;
    cl.vy = -power * Math.min(0.32, (upAngleMult || 0.55) * 0.45) * kbScale;
  } else if (effect === "burn") {
    cl.percent += 15;
  } else {
    cl.percent += dmg;
    if (basePower > 0) {
      const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[cl.charKey]) ? CHAR_SPECS[cl.charKey] : { weight: 1.0 };
      const kbScale = getKnockbackMultiplier(cl.percent, spec.weight || 1.0);
      cl.vx = dir * basePower * 1.15 * kbScale;
      cl.vy = -basePower * Math.min(0.32, (upAngleMult || 0.62) * 0.45) * kbScale;
    }
  }

  if (cl.percent >= globalThis.SUMMON_CLONE_MAX_PERCENT) {
    delete clones[ownerRole];
    if (owner) {
      owner.hasClone = false;
      if (ownerRole === myRole && typeof sendMyState === "function") sendMyState(owner, true);
    }
    if (ownerRole === myRole && typeof sendCloneSync === "function") sendCloneSync(null);
  } else if (ownerRole === myRole && (cloneHammerChanged || dmg > 0 || effect) && typeof sendCloneSync === "function") {
    sendCloneSync(cl);
  }
}

function applyHitToMyClone(dmg, basePower, dir, effect = null, upAngleMult = 0.62, hitMeta = {}) {
  if (entryBlockedByHost || isRoomFullBlocked || isSpectator || myRole === 0) return;
  applyHitToCloneByOwner(myRole, dmg, basePower, dir, effect, upAngleMult, hitMeta);
}

if (typeof window.sendHitFromActorToClone !== "function") {
  window.sendHitFromActorToClone = function sendHitFromActorToClone(
    attackerRole,
    ownerRole,
    dmg,
    basePower,
    hitDir,
    effect = null,
    upAngleMult = 0.62,
    hitMeta = {}
  ) {
    const cl = clones[ownerRole];
    if (!cl || !cl.active) return;

    const attacker = players[attackerRole];
    if (attacker && !hitMeta.fromClone && !hitMeta.wasUlt && typeof addUltimateGauge === "function" && typeof isUltimatesDisabled === "function" && !isUltimatesDisabled()) {
      addUltimateGauge(attacker, globalThis.ULTIMATE_HIT_GAIN || 25);
    }
    if (attacker && !hitMeta.fromClone) {
      if (attacker.charKey === "elementalist") {
        attacker.mp = Math.min(globalThis.MAX_MP || 100, (attacker.mp || 0) + 5);
      }
      if (attacker.charKey === "guardian" && hitMeta.wasLight && (attacker.invincibleTimer || 0) <= 0) {
        const reqHits = typeof GUARDIAN_INVINCIBLE_HITS !== "undefined" ? GUARDIAN_INVINCIBLE_HITS : 5;
        const invFrames = typeof GUARDIAN_INVINCIBLE_FRAMES !== "undefined" ? GUARDIAN_INVINCIBLE_FRAMES : 180;
        attacker.guardianHits = (attacker.guardianHits || 0) + 1;
        if (attacker.guardianHits >= reqHits) {
          attacker.guardianHits = 0;
          attacker.invincibleTimer = Math.max(attacker.invincibleTimer || 0, invFrames);
          if (typeof spawnHitSpark === "function") {
            spawnHitSpark(attacker.x + attacker.w * 0.5, attacker.y + attacker.h * 0.5, "#38bdf8", 14);
          }
          if (attacker.role === myRole && !isPracticeMode && typeof sendMyState === "function") {
            sendMyState(attacker, true);
          }
        }
      }
      if (attacker.charKey === "hammer" && hitMeta.wasSmash && typeof handleHammerHitProgress === "function") {
        handleHammerHitProgress(attacker, !!hitMeta.wasCrit);
        if (attacker.role === myRole && !isPracticeMode && typeof sendMyState === "function") {
          sendMyState(attacker, true);
        }
      }
    }

    applyHitToCloneByOwner(ownerRole, dmg, basePower, hitDir, effect, upAngleMult, hitMeta);

    if (!isPracticeMode && typeof ws !== "undefined" && ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({
          type: "clone_hit",
          attackerRole,
          ownerRole,
          dmg,
          basePower,
          hitDir,
          effect,
          upAngleMult,
          hitMeta,
          clone: clones[ownerRole] || null
        }));
      } catch (_) {}
    }
  };
}

function resolveStageCollisions(entity, prevX, prevY, maxJumps, canDropPlatforms, dtScale = 1) {
  const st = getCurrentStage();
  const prevBottom = prevY + entity.h;
  const prevTop = prevY;
  const nextBottom = entity.y + entity.h;
  const visibleDisappearing = getVisibleDisappearingPlatforms(st);

  entity.onGround = false;

  if (!canDropPlatforms && entity.vy >= 0) {
    for (const plat of (st.platforms || [])) {
      if (prevBottom <= plat.y + 10 && nextBottom >= plat.y && entity.x + entity.w > plat.x && entity.x < plat.x + plat.w) {
        entity.y = plat.y - entity.h; entity.vy = 0; entity.jumps = maxJumps;
        entity.onGround = true;
        break;
      }
    }
    for (const dp of visibleDisappearing) {
      if (prevBottom <= dp.y + 10 && nextBottom >= dp.y && entity.x + entity.w > dp.x && entity.x < dp.x + dp.w) {
        entity.y = dp.y - entity.h; entity.vy = 0; entity.jumps = maxJumps;
        entity.onGround = true;
        break;
      }
    }
  }

  for (const mp of (st.movingPlatforms || [])) {
    const mpPrevTop = mp.y - (mp.dy || 0);
    const mpPrevLeft = mp.x - (mp.dx || 0);
    const mpPrevRight = mpPrevLeft + mp.w;
    if (entity.vy >= 0 && prevBottom <= mpPrevTop + 12 && nextBottom >= mp.y && entity.x + entity.w > Math.min(mp.x, mpPrevLeft) && entity.x < Math.max(mp.x + mp.w, mpPrevRight)) {
      entity.y = mp.y - entity.h;
      entity.vy = 0;
      entity.jumps = maxJumps;
      entity.onGround = true;
      if (!canDropPlatforms && !entity.smashCharging) {
        entity.x += (mp.dx || 0) * dtScale;
      }
      break;
    }
  }

  for (const s of (st.solids || [])) {
    const overlapX = entity.x + entity.w > s.x && entity.x < s.x + s.w;
    const overlapY = entity.y + entity.h > s.y && entity.y < s.y + s.h;
    if (overlapX && overlapY) {
      if (entity.vy >= 0 && prevBottom <= s.y + 14) {
        entity.y = s.y - entity.h; entity.vy = 0; entity.jumps = maxJumps; entity.onGround = true;
      } else if (entity.vy < 0 && prevTop >= s.y + s.h - 14) {
        entity.y = s.y + s.h; entity.vy = 0;
      } else if (prevX + entity.w <= s.x + 12) {
        entity.x = s.x - entity.w; entity.vx = 0;
      } else if (prevX >= s.x + s.w - 12) {
        entity.x = s.x + s.w; entity.vx = 0;
      }
    }
  }

  entity.onIce = false;
  if (entity.onGround && Array.isArray(st.iceFloors)) {
    const footY = entity.y + entity.h;
    const cx = entity.x + entity.w * 0.5;
    for (const ice of st.iceFloors) {
      if (cx >= ice.x - 4 && cx <= ice.x + ice.w + 4 && Math.abs(footY - ice.y) <= 8) {
        entity.onIce = true;
        break;
      }
    }
  }

  if (entity.onGround && Array.isArray(st.springs)) {
    const footY = entity.y + entity.h;
    const cx = entity.x + entity.w * 0.5;
    for (const sp of st.springs) {
      if (cx >= sp.x - 6 && cx <= sp.x + sp.w + 6 && Math.abs(footY - sp.y) <= 10) {
        entity.vy = sp.bounceVy || -13.0;
        entity.onGround = false;
        entity.jumps = Math.max(entity.jumps, Math.max(1, maxJumps - 1));
        spawnHitSpark(cx, sp.y, "#4ade80", 8);
        break;
      }
    }
  }

  if ((entity.warpCooldownFrames || 0) <= 0 && Array.isArray(st.warps)) {
    for (const wp of st.warps) {
      if (rectsOverlap(entity, wp)) {
        const dest = st.warps.find(w => w.id === wp.pairId);
        if (dest) {
          entity.x = dest.x + dest.w * 0.5 - entity.w * 0.5;
          entity.y = dest.y + dest.h - entity.h - 2;
          entity.vy = Math.min(entity.vy, -2.5);
          entity.warpCooldownFrames = 36;
          spawnHitSpark(entity.x + entity.w * 0.5, entity.y + entity.h * 0.5, wp.color || "#c084fc", 12);
          break;
        }
      }
    }
  }

  if ((entity.hazardCooldownFrames || 0) <= 0 && Array.isArray(st.hazardZones)) {
    for (const hz of st.hazardZones) {
      if (rectsOverlap(entity, hz)) {
        entity.hazardCooldownFrames = 26;
        const hzDir = (entity.x + entity.w * 0.5) < (hz.x + hz.w * 0.5) ? -1 : 1;
        if (entity.stocks !== undefined && entity.role !== undefined) {
          if (entity.role === myRole && !entity.isBot) {
            const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[entity.charKey]) ? CHAR_SPECS[entity.charKey] : { weight: 1.0 };
            applyDamageToMe(entity, spec, hz.dmg || 6, hz.kbX || 5.5, hzDir, 0.72, false, { wasSmash: false, wasLight: false });
          } else if (isPracticeMode && entity.isBot) {
            applyIncomingHitToEntity(entity, 1, hz.dmg || 6, hz.kbX || 5.5, hzDir, null, 0.72, false, {});
          }
        } else {
          entity.percent = (entity.percent || 0) + (hz.dmg || 6);
          entity.vy = hz.kbY || -8.5;
        }
        break;
      }
    }
  }
}
