const botAiState = {
  plan: "approach",
  planTimer: 0,
  strafeDir: 1,
  desiredSpacing: 52,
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
  1:  { decisionInterval: 28, speedMult: 0.48, lightProb: 0.04, smashProb: 0.006, guardProb: 0.00, jumpProb: 0.008, dropProb: 0.002, holdMs: 130, specialProb: 0.004, ultProb: 0.02, comboMax: 1, hesitationProb: 0.28 },
  2:  { decisionInterval: 23, speedMult: 0.56, lightProb: 0.08, smashProb: 0.015, guardProb: 0.02, jumpProb: 0.012, dropProb: 0.005, holdMs: 170, specialProb: 0.008, ultProb: 0.04, comboMax: 1, hesitationProb: 0.22 },
  3:  { decisionInterval: 19, speedMult: 0.65, lightProb: 0.13, smashProb: 0.030, guardProb: 0.05, jumpProb: 0.018, dropProb: 0.010, holdMs: 210, specialProb: 0.014, ultProb: 0.08, comboMax: 2, hesitationProb: 0.16 },
  4:  { decisionInterval: 15, speedMult: 0.75, lightProb: 0.19, smashProb: 0.055, guardProb: 0.11, jumpProb: 0.024, dropProb: 0.016, holdMs: 270, specialProb: 0.022, ultProb: 0.14, comboMax: 2, hesitationProb: 0.11 },
  5:  { decisionInterval: 12, speedMult: 0.84, lightProb: 0.26, smashProb: 0.085, guardProb: 0.18, jumpProb: 0.030, dropProb: 0.022, holdMs: 340, specialProb: 0.032, ultProb: 0.20, comboMax: 2, hesitationProb: 0.08 },
  6:  { decisionInterval: 10, speedMult: 0.92, lightProb: 0.34, smashProb: 0.125, guardProb: 0.25, jumpProb: 0.036, dropProb: 0.028, holdMs: 400, specialProb: 0.042, ultProb: 0.28, comboMax: 3, hesitationProb: 0.05 },
  7:  { decisionInterval: 8,  speedMult: 0.99, lightProb: 0.42, smashProb: 0.170, guardProb: 0.33, jumpProb: 0.042, dropProb: 0.035, holdMs: 470, specialProb: 0.052, ultProb: 0.36, comboMax: 3, hesitationProb: 0.03 },
  8:  { decisionInterval: 6,  speedMult: 1.05, lightProb: 0.50, smashProb: 0.215, guardProb: 0.41, jumpProb: 0.048, dropProb: 0.042, holdMs: 530, specialProb: 0.062, ultProb: 0.45, comboMax: 3, hesitationProb: 0.02 },
  9:  { decisionInterval: 4,  speedMult: 1.10, lightProb: 0.58, smashProb: 0.265, guardProb: 0.50, jumpProb: 0.054, dropProb: 0.050, holdMs: 590, specialProb: 0.072, ultProb: 0.54, comboMax: 4, hesitationProb: 0.01 },
  10: { decisionInterval: 2,  speedMult: 1.16, lightProb: 0.68, smashProb: 0.330, guardProb: 0.62, jumpProb: 0.060, dropProb: 0.058, holdMs: 660, specialProb: 0.085, ultProb: 0.65, comboMax: 4, hesitationProb: 0.00 }
};

function getBotProfile(level) {
  const lv = Math.max(1, Math.min(10, Math.round(Number(level) || 5)));
  return { lv, profile: BOT_LEVEL_PROFILES[lv] || BOT_LEVEL_PROFILES[5] };
}

function resetBotAiState() {
  botAiState.plan = "approach";
  botAiState.planTimer = 12;
  botAiState.strafeDir = Math.random() < 0.5 ? -1 : 1;
  botAiState.desiredSpacing = 48;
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
    for (const s of (st.solids || [])) surfaces.push(s);
    for (const p of (st.platforms || [])) surfaces.push(p);
    for (const m of (st.movingPlatforms || [])) surfaces.push(m);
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
  const outsideSupportX = bx < support.left + 12 || bx > support.right - 12;
  const tooLowY = bot.y > Math.min(ch - 120, support.topY + 45);
  const nearScreenEdge = bx < 120 || bx > cw - 120;

  const canJumpNow = typeof canJumpDuringSmashState === "function"
    ? canJumpDuringSmashState(bot)
    : !bot.smashCharging;

  const recoveryUrgent = (!bot.onGround && (!support.hasSupportBelow || outsideSupportX || tooLowY)) || nearScreenEdge;
  if (recoveryUrgent) {
    const rec = createEmptyBotInput();
    if (bx < safeCenterX - 10) rec.right = true;
    else if (bx > safeCenterX + 10) rec.left = true;

    if (canJumpNow && bot.jumps > 0 && botAiState.jumpCooldown <= 0 && (bot.vy > -1.0 || tooLowY || !support.hasSupportBelow)) {
      rec.jump = true;
      botAiState.jumpCooldown = lv <= 3 ? 16 : 9;
    }
    return rec;
  }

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

  if (botAiState.planTimer <= 0) {
    botAiState.strafeDir = dx >= 0 ? -1 : 1;
    botAiState.feintTriggered = false;
    const r = Math.random();

    if (lv <= 3) {
      botAiState.plan = r < 0.55 ? "approach" : (r < 0.82 ? "wander" : "hesitate");
      botAiState.planTimer = 20 + Math.floor(Math.random() * 16);
      botAiState.desiredSpacing = 60;
    } else if (lv <= 6) {
      if (r < 0.48) botAiState.plan = "approach";
      else if (r < 0.70) botAiState.plan = "strafe";
      else if (r < 0.86) botAiState.plan = "retreat";
      else botAiState.plan = "bait";
      botAiState.planTimer = 14 + Math.floor(Math.random() * 12);
      botAiState.desiredSpacing = 46;
    } else {
      if (r < 0.46) botAiState.plan = "approach";
      else if (r < 0.66) botAiState.plan = "feint_dash";
      else if (r < 0.84) botAiState.plan = "strafe";
      else botAiState.plan = "bait";
      botAiState.planTimer = 9 + Math.floor(Math.random() * 9);
      botAiState.desiredSpacing = 36;
    }
  } else {
    botAiState.planTimer--;
  }

  if (botAiState.plan === "feint_dash" && !botAiState.feintTriggered && distX < 130) {
    botAiState.feintTriggered = true;
    botAiState.plan = "retreat";
    botAiState.planTimer = 7;
  }

  const wantMoveLeft = () => bx > support.left + 26;
  const wantMoveRight = () => bx < support.right - 26;

  if (botAiState.plan === "wander") {
    if (botAiState.strafeDir < 0 && wantMoveLeft()) input.left = true;
    else if (botAiState.strafeDir > 0 && wantMoveRight()) input.right = true;
  } else if (botAiState.plan === "retreat") {
    if (dx > 0 && wantMoveLeft()) input.left = true;
    else if (dx < 0 && wantMoveRight()) input.right = true;
  } else if (botAiState.plan === "strafe") {
    if (distX > 145) {
      if (dx > 0 && wantMoveRight()) input.right = true;
      else if (dx < 0 && wantMoveLeft()) input.left = true;
    } else if (distX < 34 && lv >= 5) {
      if (dx > 0 && wantMoveLeft()) input.left = true;
      else if (dx < 0 && wantMoveRight()) input.right = true;
    } else {
      if (botAiState.strafeDir < 0 && wantMoveLeft()) input.left = true;
      else if (botAiState.strafeDir > 0 && wantMoveRight()) input.right = true;
    }
  } else if (botAiState.plan === "bait") {
    if (distX > 85) {
      if (dx > 0 && wantMoveRight()) input.right = true;
      else if (dx < 0 && wantMoveLeft()) input.left = true;
    }
  } else if (botAiState.plan === "approach") {
    if (distX > botAiState.desiredSpacing) {
      if (dx > 0 && wantMoveRight()) input.right = true;
      else if (dx < 0 && wantMoveLeft()) input.left = true;
    }
  }

  if (canJumpNow && bot.onGround && botAiState.jumpCooldown <= 0) {
    if (dy < -36 && distX < 220) {
      input.jump = true;
      botAiState.jumpCooldown = lv <= 3 ? 26 : 13;
    } else if (Math.random() < profile.jumpProb) {
      input.jump = true;
      botAiState.jumpCooldown = lv <= 3 ? 28 : 15;
    }
  } else if (canJumpNow && !bot.onGround && bot.jumps > 0 && botAiState.jumpCooldown <= 0) {
    if (dy < -55 && bot.vy > -1 && Math.random() < profile.jumpProb * 1.4) {
      input.jump = true;
      botAiState.jumpCooldown = 16;
    }
  }

  if (bot.onGround && dy > 44 && distX < 150 && botAiState.dropCooldown <= 0 && Math.random() < profile.dropProb * 3.5) {
    input.drop = true;
    botAiState.dropCooldown = 22;
  }

  const enemyAttackingNear = (target.atkTimer > 0 || target.smashCharging) && distX < 105 && distY < 64;
  if (enemyAttackingNear && !bot.burnedOut && bot.shieldHp > 20) {
    if (Math.random() < profile.guardProb) {
      input.shield = true;
      botAiState.cachedInput = input;
      return input;
    }
  }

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

  if (bot.cooldown <= 0 && bot.atkTimer <= 0) {
    const inCombo = botAiState.comboStep > 0 && botAiState.comboStep < profile.comboMax;
    const lightRangeX = bot.charKey === "mage" ? 280 : 74;
    const lightMult = inCombo ? 1.65 : 1.0;

    if (distX < lightRangeX && distY < 62) {
      if (Math.random() < Math.min(0.92, profile.lightProb * lightMult)) {
        input.light = true;
        input.dir = chooseDirectionalLight(dx, dy, distX, distY, lv);
        botAiState.comboStep = inCombo ? botAiState.comboStep + 1 : 1;
        botAiState.comboWindow = 28;
      }
    }

    const canSmash = typeof canUseStandardSmash === "function" ? canUseStandardSmash(bot) : true;
    if (!input.light && canSmash && bot.onGround && distX < 104 && distY < 56) {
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
  const fallbackSpec = { maxJumps: 2, lightDmg: 8, lightPower: 6, smashDmg: 16, jumpPower: -11, shieldDrain: 0.45 };
  const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS && (CHAR_SPECS[bot.charKey] || CHAR_SPECS.fighter))
    ? (CHAR_SPECS[bot.charKey] || CHAR_SPECS.fighter)
    : fallbackSpec;
  const maxJumps = typeof getMaxJumpsForPlayer === "function" ? getMaxJumpsForPlayer(bot) : (spec.maxJumps || 2);
  const maxMp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
  const maxShield = typeof MAX_SHIELD !== "undefined" ? MAX_SHIELD : 160;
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
  const damp = typeof getSmashLikeFriction === "function" ? getSmashLikeFriction(bot, spec) : 0.85;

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

  const shieldDrainRate = (spec && typeof spec.shieldDrain === "number" && spec.shieldDrain > 0)
    ? spec.shieldDrain
    : 0.45;

  if (inp.shield && !bot.burnedOut && bot.stun <= 0 && !bot.smashCharging && !bot.smashPendingStop) {
    bot.shielding = true;
    bot.vx *= Math.pow(damp, dtScale);
    bot.shieldHp = Math.max(0, (bot.shieldHp ?? maxShield) - shieldDrainRate * dtScale);
    if (bot.shieldHp <= 0 && typeof triggerBurnout === "function") {
      triggerBurnout(bot);
    }
  } else {
    bot.shielding = false;
    if (!bot.burnedOut) {
      bot.shieldHp = Math.min(maxShield, (bot.shieldHp ?? maxShield) + 0.16 * dtScale);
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
    const moveAcc = baseAcc * profile.speedMult;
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
      const upMult = (!hb.isSmash && hb.atkDir === "up") ? 0.95 : (hb.isSmash ? 0.78 : 0.65);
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

  const outBlast = typeof isOutOfBlastZone === "function"
    ? isOutOfBlastZone(bot)
    : (bot.x < -140 || bot.x > ((typeof canvas !== "undefined" && canvas) ? canvas.width + 140 : 1220) || bot.y > ((typeof canvas !== "undefined" && canvas) ? canvas.height + 140 : 660));

  if (outBlast) {
    const nextStocks = Math.max(0, (bot.stocks || 0) - 1);
    if (typeof spawnHitSpark === "function" && typeof canvas !== "undefined" && canvas) {
      spawnHitSpark(
        Math.max(40, Math.min(canvas.width - 40, bot.x + bot.w * 0.5)),
        Math.max(40, Math.min(canvas.height - 40, bot.y + bot.h * 0.5)),
        "#fb7185",
        18
      );
    }
    if (typeof resetSinglePlayer === "function") {
      resetSinglePlayer(bot, bot.role);
    }
    bot.stocks = nextStocks;
    if (nextStocks <= 0) {
      bot.active = false;
      bot.x = -9999;
      bot.y = -9999;
      bot.vx = 0;
      bot.vy = 0;
      if (typeof checkMatchEndCondition === "function") checkMatchEndCondition();
    } else {
      bot.active = true;
      bot.invincibleTimer = respawnInvFrames;
    }
  }
}