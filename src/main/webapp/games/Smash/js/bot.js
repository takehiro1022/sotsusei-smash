const botAiState = {
  plan: "approach",
  planTimer: 0,
  strafeDir: 1,
  desiredSpacing: 52,
  jumpCooldown: 0
};

function resetBotAiState() {
  botAiState.plan = "approach";
  botAiState.planTimer = 18;
  botAiState.strafeDir = Math.random() < 0.5 ? -1 : 1;
  botAiState.desiredSpacing = 48;
  botAiState.jumpCooldown = 0;
}

function getBotInputForLevel(bot, target, level, nowMs) {
  const lv = Math.max(1, Math.min(10, Number(level) || 5));
  const input = {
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

  if (!target) return input;
  if (botAiState.jumpCooldown > 0) botAiState.jumpCooldown--;

  const bx = bot.x + bot.w * 0.5;
  const by = bot.y + bot.h * 0.5;
  const tx = target.x + target.w * 0.5;
  const ty = target.y + target.h * 0.5;
  const dx = tx - bx;
  const dy = ty - by;
  const distX = Math.abs(dx);
  const distY = Math.abs(dy);

  const ground = findSolidBeneath(bx, bot.y + bot.h);
  const stageCenterX = ground.x + ground.w * 0.5;
  const distFromEdge = Math.min(bx - ground.x, (ground.x + ground.w) - bx);

  const recoveryUrgent = !bot.onGround && (bot.y > 350 || distFromEdge < 18 || Math.abs(bx - stageCenterX) > ground.w * 0.44);
  if (recoveryUrgent) {
    if (bx < stageCenterX - 18) input.right = true;
    else if (bx > stageCenterX + 18) input.left = true;
    if (canJumpDuringSmashState(bot) && bot.vy > 1.2 && bot.jumps > 0 && botAiState.jumpCooldown <= 0) {
      input.jump = true;
      botAiState.jumpCooldown = 14;
    }
    return input;
  }

  if (botAiState.planTimer <= 0) {
    botAiState.strafeDir = Math.random() < 0.5 ? -1 : 1;
    if (lv <= 3) {
      botAiState.plan = Math.random() < 0.55 ? "approach" : "wander";
      botAiState.planTimer = 24 + Math.floor(Math.random() * 20);
      botAiState.desiredSpacing = 62;
    } else if (lv <= 6) {
      const r = Math.random();
      botAiState.plan = r < 0.55 ? "approach" : (r < 0.8 ? "strafe" : "retreat");
      botAiState.planTimer = 18 + Math.floor(Math.random() * 16);
      botAiState.desiredSpacing = 48;
    } else if (lv <= 9) {
      const r = Math.random();
      botAiState.plan = r < 0.58 ? "approach" : (r < 0.82 ? "strafe" : "bait");
      botAiState.planTimer = 13 + Math.floor(Math.random() * 12);
      botAiState.desiredSpacing = 42;
    } else {
      const r = Math.random();
      botAiState.plan = r < 0.52 ? "approach" : (r < 0.78 ? "strafe" : "bait");
      botAiState.planTimer = 11 + Math.floor(Math.random() * 10);
      botAiState.desiredSpacing = 38;
    }
  } else {
    botAiState.planTimer--;
  }

  if (bot.smashCharging) {
    const heldMs = nowMs - (bot.smashChargeStart || nowMs);
    const targetHoldMs = lv <= 4 ? 220 : (lv <= 7 ? 380 : (lv === 10 ? 520 : 480));
    if (distX < 95 && heldMs >= targetHoldMs) {
      input.smashRelease = true;
    } else if (heldMs >= 880) {
      input.smashRelease = true;
    }
    return input;
  }

  if (botAiState.plan === "wander") {
    if (botAiState.strafeDir < 0) input.left = true;
    else input.right = true;
  } else if (botAiState.plan === "retreat") {
    if (dx > 0) input.left = true;
    else input.right = true;
  } else if (botAiState.plan === "strafe") {
    if (distX > 135) {
      if (dx > 0) input.right = true;
      else input.left = true;
    } else {
      if (botAiState.strafeDir < 0) input.left = true;
      else input.right = true;
    }
  } else {
    if (distX > botAiState.desiredSpacing) {
      if (dx > 0) input.right = true;
      else input.left = true;
    }
  }

  const jumpChance = lv <= 3 ? 0.012 : (lv <= 6 ? 0.022 : (lv <= 9 ? 0.032 : 0.036));
  if (canJumpDuringSmashState(bot) && bot.onGround && botAiState.jumpCooldown <= 0 && (dy < -42 || Math.random() < jumpChance)) {
    input.jump = true;
    botAiState.jumpCooldown = lv <= 4 ? 26 : 16;
  }

  const enemyAttackingNear = (target.atkTimer > 0 || target.smashCharging) && distX < 92 && distY < 56;
  if (enemyAttackingNear && !bot.burnedOut && bot.shieldHp > 35) {
    const guardProb = lv <= 3 ? 0.05 : (lv <= 6 ? 0.16 : (lv <= 9 ? 0.28 : 0.30));
    if (Math.random() < guardProb) {
      input.shield = true;
      return input;
    }
  }

  if (!isUltimatesDisabled() && canUseUltimateAction(bot) && distX < 190 && distY < 95) {
    const ultProb = lv <= 4 ? 0.08 : (lv <= 7 ? 0.22 : (lv === 10 ? 0.34 : 0.45));
    if (Math.random() < ultProb) {
      input.ult = true;
      return input;
    }
  }

  if (bot.charKey === "enhancer" && canUseEnhanceAction(bot, nowMs)) {
    if (Math.random() < (lv <= 4 ? 0.02 : (lv === 10 ? 0.06 : 0.05))) input.special = true;
  } else if (bot.charKey === "summoner" && canUseSummonAction(bot, nowMs)) {
    if (Math.random() < (lv <= 4 ? 0.015 : (lv === 10 ? 0.045 : 0.04))) input.special = true;
  } else if (bot.charKey === "trapper" && canUseTrapAction(bot, nowMs) && bot.onGround) {
    if (distX < 130 && Math.random() < (lv <= 4 ? 0.02 : (lv === 10 ? 0.05 : 0.045))) input.special = true;
  } else if (bot.charKey === "elementalist" && bot.cooldown <= 0 && (bot.mp || 0) >= 20) {
    if (bot.percent >= 85 && (bot.mp || 0) >= 30 && Math.random() < 0.08) {
      if (bot.magicMode !== "heal") input.cycle = true;
      else input.special = true;
    } else if (distX < 250 && distY < 60) {
      const magicProb = lv <= 4 ? 0.02 : (lv === 10 ? 0.055 : 0.05);
      if (Math.random() < magicProb) input.special = true;
    }
  }

  if (bot.cooldown <= 0 && bot.atkTimer <= 0) {
    const lightRangeX = bot.charKey === "mage" ? 270 : 62;
    if (distX < lightRangeX && distY < 48) {
      const lightProb = lv === 1 ? 0.05 : (lv === 2 ? 0.09 : (lv === 3 ? 0.14 : (lv === 4 ? 0.19 : (lv === 5 ? 0.24 : (lv === 6 ? 0.30 : (lv === 7 ? 0.36 : (lv === 8 ? 0.42 : (lv === 9 ? 0.48 : 0.46))))))));
      if (Math.random() < lightProb) {
        input.light = true;
      }
    }

    if (canUseStandardSmash(bot) && bot.onGround && distX < 92 && distY < 46) {
      const smashProb = lv === 1 ? 0.01 : (lv === 2 ? 0.025 : (lv === 3 ? 0.04 : (lv === 4 ? 0.065 : (lv === 5 ? 0.095 : (lv === 6 ? 0.13 : (lv === 7 ? 0.17 : (lv === 8 ? 0.21 : (lv === 9 ? 0.25 : 0.22))))))));
      if (Math.random() < smashProb) {
        input.smashStart = true;
      }
    }
  }

  return input;
}

function updateBotEntity(bot, target, level, dtScale, nowMs) {
  if (!bot || !bot.active || (bot.stocks || 0) <= 0) return;
  const spec = CHAR_SPECS[bot.charKey] || CHAR_SPECS.fighter;
  const maxJumps = getMaxJumpsForPlayer(bot);
  const prevX = bot.x;
  const prevY = bot.y;

  if (bot.warpCooldownFrames > 0) bot.warpCooldownFrames = Math.max(0, bot.warpCooldownFrames - dtScale);
  if (bot.hazardCooldownFrames > 0) bot.hazardCooldownFrames = Math.max(0, bot.hazardCooldownFrames - dtScale);

  if (bot.invincibleTimer > 0) {
    bot.invincibleTimer = Math.max(0, bot.invincibleTimer - dtScale);
  }

  if (bot.charKey === "elementalist") {
    bot.mp = Math.min(MAX_MP, (bot.mp || 0) + 0.16 * dtScale);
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
        bot.shieldHp = MAX_SHIELD;
      }
    }
  }

  const inp = (bot.stun <= 0) ? getBotInputForLevel(bot, target, level, nowMs) : {
    left: false, right: false, jump: false, drop: false, light: false, smashStart: false, smashRelease: false, shield: false, special: false, cycle: false, ult: false
  };

  if (inp.ult && !isUltimatesDisabled()) {
    executeUltimateForEntity(bot);
  }

  if (inp.cycle) {
    if (bot.charKey === "elementalist") cycleElementMagic(bot);
    else if (bot.charKey === "trapper") cycleTrapMode(bot);
  }

  if (inp.special) {
    if (bot.charKey === "enhancer") tryEnhanceSelfForEntity(bot);
    else if (bot.charKey === "summoner") trySummonCloneForRole(bot.role);
    else if (bot.charKey === "trapper") tryPlaceTrapForEntity(bot, nowMs);
    else if (bot.charKey === "elementalist") castSelectedElementMagic(bot);
  }

  if (inp.light && canUseStandardLight(bot)) {
    const dirInput = inp.left ? "left" : (inp.right ? "right" : null);
    executeAttackForEntity(bot, false, 0, dirInput);
  }

  if (inp.smashStart && canUseStandardSmash(bot) && !bot.smashCharging && !bot.smashPendingStop) {
    if (canStartSmashChargeNow(bot)) {
      bot.vx = 0;
      bot.smashPendingStop = false;
      bot.smashCharging = true;
      bot.smashChargeStart = nowMs;
      bot.smashChargeRatio = 0;
    } else {
      bot.smashPendingStop = true;
      bot.vx *= getSmashLikeFriction(bot, spec);
    }
  }

  if (inp.smashRelease) {
    bot.smashPendingStop = false;
    if (bot.smashCharging) {
      const ratio = Math.min((nowMs - (bot.smashChargeStart || nowMs)) / SMASH_MAX_CHARGE_MS, 1.0);
      bot.smashCharging = false;
      bot.smashChargeRatio = ratio;
      if (canStartSmashChargeNow(bot)) {
        executeAttackForEntity(bot, true, ratio);
      }
    }
  }

  if (bot.smashPendingStop && !bot.smashCharging) {
    bot.vx *= Math.pow(getSmashLikeFriction(bot, spec), dtScale);
    if (Math.abs(bot.vx) <= 0.35) bot.vx = 0;
    if (canStartSmashChargeNow(bot)) {
      bot.vx = 0;
      bot.smashPendingStop = false;
      bot.smashCharging = true;
      bot.smashChargeStart = nowMs;
      bot.smashChargeRatio = 0;
    }
  }

  if (bot.smashCharging) {
    const elapsed = Math.max(0, nowMs - (bot.smashChargeStart || nowMs));
    bot.smashChargeRatio = Math.min(1, elapsed / SMASH_MAX_CHARGE_MS);
    applySmashChargeMovementLock(bot, dtScale);
  }

  if (inp.shield && !bot.burnedOut && bot.stun <= 0 && !bot.smashCharging && !bot.smashPendingStop) {
    bot.shielding = true;
    bot.vx *= Math.pow(getSmashLikeFriction(bot, spec), dtScale);
    bot.shieldHp -= (spec.shieldDrain || 0.4) * dtScale;
    if (bot.shieldHp <= 0) triggerBurnout(bot);
  } else {
    bot.shielding = false;
    if (!bot.burnedOut) {
      bot.shieldHp = Math.min(MAX_SHIELD, bot.shieldHp + 0.22 * dtScale);
    }
  }

  if (inp.jump && canJumpDuringSmashState(bot) && bot.stun <= 0 && !bot.frozen && !bot.burnedOut && !bot.shielding && bot.jumps > 0) {
    bot.vy = spec.jumpPower;
    bot.jumps--;
    bot.onGround = false;
  }

  const damp = getSmashLikeFriction(bot, spec);
  if (bot.stun <= 0 && !bot.shielding && !bot.smashCharging && !bot.smashPendingStop) {
    const moveAcc = getSmashLikeMoveAcc(bot, spec);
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

  const maxSpeed = getSmashLikeMaxSpeed();
  bot.vx = Math.max(-maxSpeed, Math.min(maxSpeed, bot.vx));
  bot.vy = Math.min(EFFECTIVE_MAX_FALL_SPEED, bot.vy + EFFECTIVE_GRAVITY_ACCEL * dtScale);

  bot.x += bot.vx * dtScale;
  bot.y += bot.vy * dtScale;

  resolveStageCollisions(bot, prevX, prevY, maxJumps, false, dtScale);

  if (bot.smashCharging) {
    bot.vx = 0;
  }

  if (!bot.hasHit) {
    const hb = getMeleeHitbox(bot, nowMs);
    if (hb) {
      const dmg = hb.isSmash
        ? (spec.smashDmg + Math.round((bot.smashChargeRatio || 0) * 16))
        : getEffectiveLightStats(bot, spec).dmg;
      const basePower = hb.isSmash
        ? (11.5 + (bot.smashChargeRatio || 0) * 8.5)
        : (getEffectiveLightStats(bot, spec).basePower * 1.25);
      const upMult = (!hb.isSmash && hb.atkDir === "up") ? 0.95 : (hb.isSmash ? 0.78 : 0.65);
      const hitMeta = {
        wasSmash: hb.isSmash,
        wasLight: !hb.isSmash,
        pierceGuard: hb.isSmash && bot.charKey === "hammer"
      };
      const originX = bot.x + bot.w * 0.5;
      const originY = bot.y + bot.h * 0.5;

      if (target && target.active && (target.stocks || 0) > 0 && doesMeleeHitEntity(hb, originX, originY, target)) {
        bot.hasHit = true;
        const hitDir = hb.atkDir === "up" ? (bot.vx >= 0 ? 1 : -1) : bot.facing;
        sendHitFromActorToTarget(bot.role, target.role, dmg, basePower, hitDir, null, upMult, hitMeta);
      } else if (checkHitEnemyClonesByBoxForActor(bot.role, hb, dmg, basePower, bot.facing, null, upMult, null, originX, originY, false, hitMeta)) {
        bot.hasHit = true;
      }
    }
  }

  if (isOutOfBlastZone(bot)) {
    const nextStocks = Math.max(0, (bot.stocks || 0) - 1);
    spawnHitSpark(
      Math.max(40, Math.min(canvas.width - 40, bot.x + bot.w * 0.5)),
      Math.max(40, Math.min(canvas.height - 40, bot.y + bot.h * 0.5)),
      "#fb7185",
      18
    );
    resetSinglePlayer(bot, bot.role);
    bot.stocks = nextStocks;
    if (nextStocks <= 0) {
      bot.active = false;
      bot.x = -9999;
      bot.y = -9999;
      bot.vx = 0;
      bot.vy = 0;
      checkMatchEndCondition();
    } else {
      bot.active = true;
      bot.invincibleTimer = RESPAWN_INVINCIBLE_FRAMES;
    }
  }
}