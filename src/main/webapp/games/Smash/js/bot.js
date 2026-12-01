const botAiState = {
  plan: "approach",
  planTimer: 8,
  strafeDir: 1,
  desiredSpacing: 24,
  jumpCooldown: 0,
  dropCooldown: 0,
  decisionCooldown: 0,
  cachedInput: null,
  lastLevel: null,
  comboStep: 0,
  comboWindow: 0,
  feintTriggered: false
};

const BOT_LEVEL_PROFILES = {
  1:  { decisionInterval: 10, speedMult: 0.65, lightProb: 0.08, smashProb: 0.012, guardProb: 0.00, jumpProb: 0.015, dropProb: 0.06, holdMs: 130, specialProb: 0.005, ultProb: 0.02, comboMax: 1 },
  2:  { decisionInterval: 9,  speedMult: 0.72, lightProb: 0.12, smashProb: 0.022, guardProb: 0.02, jumpProb: 0.020, dropProb: 0.08, holdMs: 170, specialProb: 0.010, ultProb: 0.04, comboMax: 1 },
  3:  { decisionInterval: 8,  speedMult: 0.80, lightProb: 0.16, smashProb: 0.038, guardProb: 0.05, jumpProb: 0.025, dropProb: 0.10, holdMs: 210, specialProb: 0.016, ultProb: 0.08, comboMax: 2 },
  4:  { decisionInterval: 7,  speedMult: 0.88, lightProb: 0.22, smashProb: 0.062, guardProb: 0.11, jumpProb: 0.030, dropProb: 0.12, holdMs: 270, specialProb: 0.024, ultProb: 0.14, comboMax: 2 },
  5:  { decisionInterval: 6,  speedMult: 0.95, lightProb: 0.30, smashProb: 0.095, guardProb: 0.18, jumpProb: 0.036, dropProb: 0.14, holdMs: 340, specialProb: 0.034, ultProb: 0.20, comboMax: 2 },
  6:  { decisionInterval: 5,  speedMult: 1.02, lightProb: 0.38, smashProb: 0.135, guardProb: 0.25, jumpProb: 0.042, dropProb: 0.16, holdMs: 400, specialProb: 0.044, ultProb: 0.28, comboMax: 3 },
  7:  { decisionInterval: 4,  speedMult: 1.08, lightProb: 0.46, smashProb: 0.180, guardProb: 0.33, jumpProb: 0.048, dropProb: 0.18, holdMs: 470, specialProb: 0.054, ultProb: 0.36, comboMax: 3 },
  8:  { decisionInterval: 3,  speedMult: 1.14, lightProb: 0.54, smashProb: 0.225, guardProb: 0.41, jumpProb: 0.054, dropProb: 0.20, holdMs: 530, specialProb: 0.064, ultProb: 0.45, comboMax: 3 },
  9:  { decisionInterval: 3,  speedMult: 1.18, lightProb: 0.62, smashProb: 0.275, guardProb: 0.50, jumpProb: 0.060, dropProb: 0.22, holdMs: 590, specialProb: 0.074, ultProb: 0.54, comboMax: 4 },
  10: { decisionInterval: 2,  speedMult: 1.24, lightProb: 0.72, smashProb: 0.350, guardProb: 0.62, jumpProb: 0.066, dropProb: 0.25, holdMs: 660, specialProb: 0.088, ultProb: 0.65, comboMax: 4 }
};

function getBotProfile(level) {
  const lv = Math.max(1, Math.min(10, Math.round(Number(level) || 5)));
  return { lv, profile: BOT_LEVEL_PROFILES[lv] || BOT_LEVEL_PROFILES[5] };
}

function resetBotAiState() {
  botAiState.plan = "approach";
  botAiState.planTimer = 8;
  botAiState.strafeDir = Math.random() < 0.5 ? -1 : 1;
  botAiState.desiredSpacing = 24;
  botAiState.jumpCooldown = 0;
  botAiState.dropCooldown = 0;
  botAiState.decisionCooldown = 0;
  botAiState.cachedInput = null;
  botAiState.lastLevel = null;
  botAiState.comboStep = 0;
  botAiState.comboWindow = 0;
  botAiState.feintTriggered = false;
}

function createEmptyBotInput() {
  return {
    left: false,
    right: false,
    jump: false,
    drop: false,
    light: false,
    smashStart: false,
    smashRelease: false,
    shield: false,
    special: false,
    cycle: false,
    ult: false
  };
}

function getStageSupportBounds(bx, footY) {
  const st = typeof getCurrentStage === "function" ? getCurrentStage() : null;
  const surfaces = [];
  if (st) {
    for (const s of (st.solids || [])) surfaces.push(Object.assign({}, s, { kind: "solid" }));
    for (const p of (st.platforms || [])) surfaces.push(Object.assign({}, p, { kind: "platform" }));
    for (const m of (st.movingPlatforms || [])) surfaces.push(Object.assign({}, m, { kind: "moving" }));
  }

  let underSurface = null;
  let widestSurface = null;
  for (const sf of surfaces) {
    if (!sf || typeof sf.x !== "number" || typeof sf.w !== "number") continue;
    if (!widestSurface || sf.w > widestSurface.w) {
      widestSurface = sf;
    }
    const withinX = bx >= sf.x - 16 && bx <= sf.x + sf.w + 16;
    const belowFeet = (sf.y ?? 9999) >= footY - 12;
    if (withinX && belowFeet) {
      if (!underSurface || sf.y < underSurface.y) {
        underSurface = sf;
      }
    }
  }

  const ref = underSurface || widestSurface;
  if (ref) {
    return {
      hasSupportBelow: Boolean(underSurface),
      supportKind: underSurface ? underSurface.kind : null,
      left: ref.x,
      right: ref.x + ref.w,
      centerX: ref.x + ref.w * 0.5,
      topY: ref.y ?? 440
    };
  }

  const cw = (typeof canvas !== "undefined" && canvas && canvas.width) ? canvas.width : 1080;
  const ch = (typeof canvas !== "undefined" && canvas && canvas.height) ? canvas.height : 600;
  return {
    hasSupportBelow: false,
    supportKind: null,
    left: cw * 0.2,
    right: cw * 0.8,
    centerX: cw * 0.5,
    topY: ch * 0.72
  };
}

function chooseDirectionalLight(dx, dy, distX, distY, lv) {
  if (dy < -28 && distX < 88) return "up";
  if (dy > 26 && distX < 88) return "down";
  if (lv >= 6 && distX > 42) {
    return dx >= 0 ? "right" : "left";
  }
  return dx >= 0 ? "right" : "left";
}

function getBotInputForLevel(bot, target, level, nowMs) {
  const { lv, profile } = getBotProfile(level);
  if (botAiState.lastLevel !== lv) {
    botAiState.lastLevel = lv;
    botAiState.decisionCooldown = 0;
    botAiState.cachedInput = null;
  }

  if (!target) return createEmptyBotInput();
  if (botAiState.jumpCooldown > 0) botAiState.jumpCooldown--;
  if (botAiState.dropCooldown > 0) botAiState.dropCooldown--;
  if (botAiState.comboWindow > 0) {
    botAiState.comboWindow--;
    if (botAiState.comboWindow === 0) botAiState.comboStep = 0;
  }

  const bx = bot.x + bot.w * 0.5;
  const by = bot.y + bot.h * 0.5;
  const tx = target.x + target.w * 0.5;
  const ty = target.y + target.h * 0.5;
  const dx = tx - bx;
  const dy = ty - by;
  const distX = Math.abs(dx);
  const distY = Math.abs(dy);

  const support = getStageSupportBounds(bx, bot.y + bot.h);
  const cw = (typeof canvas !== "undefined" && canvas && canvas.width) ? canvas.width : 1080;
  const ch = (typeof canvas !== "undefined" && canvas && canvas.height) ? canvas.height : 600;
  const safeCenterX = support.centerX || (cw * 0.5);
  const outsideSupportX = bx < support.left + 8 || bx > support.right - 8;
  const tooLowY = bot.y > Math.min(ch - 110, support.topY + 40);
  const nearScreenEdge = bx < 140 || bx > cw - 140;

  const canJumpNow = typeof canJumpDuringSmashState === "function"
    ? canJumpDuringSmashState(bot)
    : !bot.smashCharging;

  // ステージ端や落下時の復帰処理
  const recoveryUrgent = (!bot.onGround && (!support.hasSupportBelow || outsideSupportX || tooLowY)) || nearScreenEdge;
  if (recoveryUrgent) {
    const rec = createEmptyBotInput();
    if (bx < safeCenterX - 12) rec.right = true;
    else if (bx > safeCenterX + 12) rec.left = true;

    if (canJumpNow && bot.jumps > 0 && botAiState.jumpCooldown <= 0 && (bot.vy > -1.5 || tooLowY || !support.hasSupportBelow)) {
      rec.jump = true;
      botAiState.jumpCooldown = lv <= 3 ? 14 : 8;
    }
    return rec;
  }

  // スマッシュ溜め中の解放判定
  if (bot.smashCharging) {
    const rel = createEmptyBotInput();
    const heldMs = nowMs - (bot.smashChargeStart || nowMs);
    if ((distX < 112 && distY < 65 && heldMs >= profile.holdMs) || heldMs >= 900) {
      rel.smashRelease = true;
    } else if (lv >= 7 && distX > 220 && heldMs > 220) {
      rel.smashRelease = true;
    }
    return rel;
  }

  if (botAiState.decisionCooldown > 0 && botAiState.cachedInput) {
    botAiState.decisionCooldown--;
    const keep = Object.assign({}, botAiState.cachedInput);
    keep.jump = false;
    keep.drop = false;
    keep.light = false;
    keep.smashStart = false;
    keep.smashRelease = false;
    keep.special = false;
    keep.cycle = false;
    keep.ult = false;
    return keep;
  }

  botAiState.decisionCooldown = Math.max(0, profile.decisionInterval - 1);
  const input = createEmptyBotInput();

  // 相手が自分より低い台にいる場合：すり抜け床なら降りる、または端から向かう
  const targetBelow = dy > 24;
  const targetAbove = dy < -28;
  const onDropablePlatform = bot.onGround && (support.supportKind === "platform" || support.supportKind === "moving");

  if (targetBelow && bot.onGround && botAiState.dropCooldown <= 0) {
    if (onDropablePlatform) {
      input.drop = true;
      botAiState.dropCooldown = 14;
    } else if (distX > 28) {
      if (dx > 0) input.right = true;
      else input.left = true;
    }
  } else {
    // 通常の接近・追尾移動
    if (distX > botAiState.desiredSpacing || targetBelow) {
      if (dx > 0) input.right = true;
      else if (dx < 0) input.left = true;
    }
  }

  // 相手が上にいる場合や、横移動で詰まっている場合のジャンプ
  if (canJumpNow && bot.onGround && botAiState.jumpCooldown <= 0) {
    if (targetAbove && distX < 280) {
      input.jump = true;
      botAiState.jumpCooldown = lv <= 3 ? 20 : 11;
    } else if (Math.random() < profile.jumpProb) {
      input.jump = true;
      botAiState.jumpCooldown = lv <= 3 ? 24 : 14;
    }
  } else if (canJumpNow && !bot.onGround && bot.jumps > 0 && botAiState.jumpCooldown <= 0) {
    if (targetAbove && bot.vy > -1.0) {
      input.jump = true;
      botAiState.jumpCooldown = 14;
    }
  }

  // ガード判断
  const enemyAttackingNear = (target.atkTimer > 0 || target.smashCharging) && distX < 105 && distY < 64;
  if (enemyAttackingNear && !bot.burnedOut && bot.shieldHp > 20) {
    if (Math.random() < profile.guardProb) {
      input.shield = true;
      botAiState.cachedInput = input;
      return input;
    }
  }

  // 必殺技・キャラ固有技判断
  const ultDisabled = typeof isUltimatesDisabled === "function" ? isUltimatesDisabled() : false;
  if (!ultDisabled && typeof canUseUltimateAction === "function" && canUseUltimateAction(bot) && distX < 220 && distY < 110) {
    if (Math.random() < profile.ultProb) {
      input.ult = true;
      botAiState.cachedInput = input;
      return input;
    }
  }

  if (bot.charKey === "enhancer" && typeof canUseEnhanceAction === "function" && canUseEnhanceAction(bot, nowMs)) {
    if (Math.random() < profile.specialProb) input.special = true;
  } else if (bot.charKey === "summoner" && typeof canUseSummonAction === "function" && canUseSummonAction(bot, nowMs)) {
    if (Math.random() < profile.specialProb) input.special = true;
  } else if (bot.charKey === "trapper" && typeof canUseTrapAction === "function" && canUseTrapAction(bot, nowMs) && bot.onGround) {
    if (distX < 150 && Math.random() < profile.specialProb) input.special = true;
  } else if (bot.charKey === "elementalist" && bot.cooldown <= 0 && (bot.mp || 0) >= 20) {
    if (bot.percent >= 75 && (bot.mp || 0) >= 30 && Math.random() < profile.specialProb * 1.8) {
      if (bot.magicMode !== "heal") input.cycle = true;
      else input.special = true;
    } else if (distX < 270 && distY < 75) {
      if (Math.random() < profile.specialProb) input.special = true;
    }
  }

  // 弱攻撃・スマッシュ判断
  if (bot.cooldown <= 0 && bot.atkTimer <= 0) {
    const inCombo = botAiState.comboStep > 0 && botAiState.comboStep < profile.comboMax;
    const lightRangeX = bot.charKey === "mage" ? 280 : 82;
    const lightMult = inCombo ? 1.65 : 1.0;

    if (distX < lightRangeX && distY < 66) {
      if (Math.random() < Math.min(0.92, profile.lightProb * lightMult)) {
        input.light = true;
        input.dir = chooseDirectionalLight(dx, dy, distX, distY, lv);
        botAiState.comboStep = inCombo ? botAiState.comboStep + 1 : 1;
        botAiState.comboWindow = 28;
      }
    }

    const canSmash = typeof canUseStandardSmash === "function" ? canUseStandardSmash(bot) : true;
    if (!input.light && canSmash && bot.onGround && distX < 108 && distY < 60) {
      if (Math.random() < profile.smashProb) {
        input.smashStart = true;
        botAiState.comboStep = 0;
      }
    }
  }

  botAiState.cachedInput = input;
  return input;
}

function updateBotEntity(bot, target, level, dtScale, nowMs) {
  if (!bot || !bot.active || (bot.stocks || 0) <= 0) return;

  const { profile } = getBotProfile(level);
  const fallbackSpec = { maxJumps: 2, lightDmg: 8, lightPower: 6, smashDmg: 16, jumpPower: -11, shieldDrain: 0.4 };
  const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS && (CHAR_SPECS[bot.charKey] || CHAR_SPECS.fighter))
    ? (CHAR_SPECS[bot.charKey] || CHAR_SPECS.fighter)
    : fallbackSpec;
  const maxJumps = typeof getMaxJumpsForPlayer === "function" ? getMaxJumpsForPlayer(bot) : (spec.maxJumps || 2);
  const maxMp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
  const maxShield = typeof MAX_SHIELD !== "undefined" ? MAX_SHIELD : 100;
  const smashMaxChargeMs = typeof SMASH_MAX_CHARGE_MS !== "undefined" ? SMASH_MAX_CHARGE_MS : 1000;
  const maxFallSpeed = typeof EFFECTIVE_MAX_FALL_SPEED !== "undefined" ? EFFECTIVE_MAX_FALL_SPEED : 18;
  const gravityAccel = typeof EFFECTIVE_GRAVITY_ACCEL !== "undefined" ? EFFECTIVE_GRAVITY_ACCEL : 0.6;
  const respawnInvFrames = typeof RESPAWN_INVINCIBLE_FRAMES !== "undefined" ? RESPAWN_INVINCIBLE_FRAMES : 120;

  const prevX = bot.x;
  const prevY = bot.y;

  if (bot.warpCooldownFrames > 0) bot.warpCooldownFrames = Math.max(0, bot.warpCooldownFrames - dtScale);
  if (bot.hazardCooldownFrames > 0) bot.hazardCooldownFrames = Math.max(0, bot.hazardCooldownFrames - dtScale);

  if (bot.invincibleTimer > 0) {
    bot.invincibleTimer = Math.max(0, bot.invincibleTimer - dtScale);
  }

  if (bot.charKey === "elementalist") {
    bot.mp = Math.min(maxMp, (bot.mp || 0) + 0.16 * dtScale);
  }

  if (bot.cooldown > 0) bot.cooldown = Math.max(0, bot.cooldown - dtScale);
  if (bot.atkTimer > 0) {
    bot.atkTimer = Math.max(0, bot.atkTimer - dtScale);
    if (bot.atkTimer === 0) {
      bot.atkType = null;
      bot.atkDir = "side";
      bot.critActive = false;
    }
  }

  if (bot.stun > 0) {
    bot.stun = Math.max(0, bot.stun - dtScale);
    if (bot.stun === 0) {
      bot.frozen = false;
      if (bot.burnedOut) {
        bot.burnedOut = false;
        bot.shieldHp = maxShield;
      }
    }
  }

  const inp = (bot.stun <= 0) ? getBotInputForLevel(bot, target, level, nowMs) : createEmptyBotInput();

  const ultDisabled = typeof isUltimatesDisabled === "function" ? isUltimatesDisabled() : false;
  if (inp.ult && !ultDisabled && typeof executeUltimateForEntity === "function") {
    executeUltimateForEntity(bot);
  }

  if (inp.cycle) {
    if (bot.charKey === "elementalist" && typeof cycleElementMagic === "function") cycleElementMagic(bot);
    else if (bot.charKey === "trapper" && typeof cycleTrapMode === "function") cycleTrapMode(bot);
  }

  if (inp.special) {
    if (bot.charKey === "enhancer" && typeof tryEnhanceSelfForEntity === "function") tryEnhanceSelfForEntity(bot);
    else if (bot.charKey === "summoner" && typeof trySummonCloneForRole === "function") trySummonCloneForRole(bot.role);
    else if (bot.charKey === "trapper" && typeof tryPlaceTrapForEntity === "function") tryPlaceTrapForEntity(bot, nowMs);
    else if (bot.charKey === "elementalist" && typeof castSelectedElementMagic === "function") castSelectedElementMagic(bot);
  }

  const canLight = typeof canUseStandardLight === "function" ? canUseStandardLight(bot) : (bot.cooldown <= 0 && bot.atkTimer <= 0);
  if (inp.light && canLight && typeof executeAttackForEntity === "function") {
    const dirInput = inp.dir || (inp.left ? "left" : (inp.right ? "right" : null));
    executeAttackForEntity(bot, false, 0, dirInput, nowMs);
  }

  const canSmash = typeof canUseStandardSmash === "function" ? canUseStandardSmash(bot) : (bot.cooldown <= 0 && bot.atkTimer <= 0);
  const canStartSmash = typeof canStartSmashChargeNow === "function" ? canStartSmashChargeNow(bot) : true;
  const damp = typeof getSmashLikeFriction === "function" ? getSmashLikeFriction(bot, spec) : 0.93;

  if (inp.smashStart && canSmash && !bot.smashCharging && !bot.smashPendingStop) {
    if (canStartSmash) {
      bot.vx = 0;
      bot.smashPendingStop = false;
      bot.smashCharging = true;
      bot.smashChargeStart = nowMs;
      bot.smashChargeRatio = 0;
    } else {
      bot.smashPendingStop = true;
      bot.vx *= damp;
    }
  }

  if (inp.smashRelease) {
    bot.smashPendingStop = false;
    if (bot.smashCharging) {
      const ratio = Math.min((nowMs - (bot.smashChargeStart || nowMs)) / smashMaxChargeMs, 1.0);
      bot.smashCharging = false;
      bot.smashChargeRatio = ratio;
      if (canStartSmash && typeof executeAttackForEntity === "function") {
        executeAttackForEntity(bot, true, ratio, null, nowMs);
      }
    }
  }

  if (bot.smashPendingStop && !bot.smashCharging) {
    bot.vx *= Math.pow(damp, dtScale);
    if (Math.abs(bot.vx) <= 0.35) bot.vx = 0;
    if (canStartSmash) {
      bot.vx = 0;
      bot.smashPendingStop = false;
      bot.smashCharging = true;
      bot.smashChargeStart = nowMs;
      bot.smashChargeRatio = 0;
    }
  }

  if (bot.smashCharging) {
    const elapsed = Math.max(0, nowMs - (bot.smashChargeStart || nowMs));
    bot.smashChargeRatio = Math.min(1, elapsed / smashMaxChargeMs);
    if (typeof applySmashChargeMovementLock === "function") applySmashChargeMovementLock(bot, dtScale);
  }

  if (inp.shield && !bot.burnedOut && bot.stun <= 0 && !bot.smashCharging && !bot.smashPendingStop) {
    bot.shielding = true;
    bot.vx *= Math.pow(damp, dtScale);
    bot.shieldHp -= (spec.shieldDrain || 0.4) * dtScale;
    if (bot.shieldHp <= 0 && typeof triggerBurnout === "function") triggerBurnout(bot);
  } else {
    bot.shielding = false;
    if (!bot.burnedOut) {
      bot.shieldHp = Math.min(maxShield, bot.shieldHp + 0.22 * dtScale);
    }
  }

  const canJumpNow = typeof canJumpDuringSmashState === "function"
    ? canJumpDuringSmashState(bot)
    : !bot.smashCharging;

  if (inp.jump && canJumpNow && bot.stun <= 0 && !bot.frozen && !bot.burnedOut && !bot.shielding && bot.jumps > 0) {
    bot.vy = spec.jumpPower || -11;
    bot.jumps--;
    bot.onGround = false;
  }

  if (bot.stun <= 0 && !bot.shielding && !bot.smashCharging && !bot.smashPendingStop) {
    const baseAcc = typeof getSmashLikeMoveAcc === "function" ? getSmashLikeMoveAcc(bot, spec) : 1.1;
    const moveAcc = baseAcc * Math.max(0.8, profile.speedMult * 1.2);
    if (inp.left && !inp.right) {
      bot.vx -= moveAcc * dtScale;
      bot.facing = -1;
    } else if (inp.right && !inp.left) {
      bot.vx += moveAcc * dtScale;
      bot.facing = 1;
    } else {
      bot.vx *= Math.pow(damp, dtScale);
      if (Math.abs(bot.vx) < 0.15) bot.vx = 0;
    }
  } else if (!bot.smashCharging) {
    bot.vx *= Math.pow(damp, dtScale);
  }

  if (bot.smashCharging) {
    bot.vx = 0;
  }

  const baseMaxSpeed = typeof getSmashLikeMaxSpeed === "function" ? getSmashLikeMaxSpeed() : 8;
  const maxSpeed = baseMaxSpeed * profile.speedMult;
  bot.vx = Math.max(-maxSpeed, Math.min(maxSpeed, bot.vx));
  if (typeof applySmashGravityAndFall === "function") {
    applySmashGravityAndFall(bot, dtScale, Boolean(inp.drop));
  } else {
    bot.vy = Math.min(maxFallSpeed, bot.vy + gravityAccel * dtScale);
  }

  bot.x += bot.vx * dtScale;
  bot.y += bot.vy * dtScale;

  if (typeof resolveStageCollisions === "function") {
    resolveStageCollisions(bot, prevX, prevY, maxJumps, Boolean(inp.drop), dtScale);
  }

  if (bot.smashCharging) {
    bot.vx = 0;
  }

  if (!bot.hasHit && typeof getMeleeHitbox === "function") {
    const hb = getMeleeHitbox(bot, nowMs);
    if (hb) {
      const effLight = typeof getEffectiveLightStats === "function"
        ? getEffectiveLightStats(bot, spec)
        : { dmg: spec.lightDmg || 8, basePower: spec.lightPower || 6 };
      const dmg = hb.isSmash
        ? ((spec.smashDmg || 16) + Math.round((bot.smashChargeRatio || 0) * 16))
        : effLight.dmg;
      const basePower = hb.isSmash
        ? (11.5 + (bot.smashChargeRatio || 0) * 8.5)
        : (effLight.basePower * 1.25);
      const upMult = (!hb.isSmash && hb.atkDir === "up") ? 0.95 : (hb.isSmash ? 0.38 : 0.65);
      const hitMeta = {
        wasSmash: hb.isSmash,
        wasLight: !hb.isSmash,
        pierceGuard: hb.isSmash && bot.charKey === "hammer"
      };
      const originX = bot.x + bot.w * 0.5;
      const originY = bot.y + bot.h * 0.5;

      if (
        target &&
        target.active &&
        (target.stocks || 0) > 0 &&
        typeof doesMeleeHitEntity === "function" &&
        doesMeleeHitEntity(hb, originX, originY, target) &&
        typeof sendHitFromActorToTarget === "function"
      ) {
        bot.hasHit = true;
        const hitDir = hb.atkDir === "up" ? (bot.vx >= 0 ? 1 : -1) : bot.facing;
        sendHitFromActorToTarget(bot.role, target.role, dmg, basePower, hitDir, null, upMult, hitMeta);
      } else if (
        typeof checkHitEnemyClonesByBoxForActor === "function" &&
        checkHitEnemyClonesByBoxForActor(bot.role, hb, dmg, basePower, bot.facing, null, upMult, null, originX, originY, false, hitMeta)
      ) {
        bot.hasHit = true;
      }
    }
  }

  if (typeof handleEntityBlastKo === "function") {
    handleEntityBlastKo(bot);
  }
}