const MAGIC_MODES = ["fire", "ice", "heal", "magic"];
const MAGIC_INFO = {
  fire: { label: "炎", cost: 20, minCost: 20, color: "#f97316", beamColor: "rgba(249, 115, 22, 0.75)" },
  ice: { label: "氷", cost: 10, minCost: 10, color: "#38bdf8", beamColor: "rgba(56, 189, 248, 0.75)" },
  heal: { label: "回復", cost: 30, minCost: 30, color: "#4ade80", beamColor: "rgba(74, 222, 128, 0.68)" },
  magic: { label: "マダンテ", cost: "全MP", minCost: 10, color: "#fde047", beamColor: "rgba(253, 224, 71, 0.78)" }
};

const TRAP_MODES = ["explosion", "stun", "wind"];
const TRAP_INFO = {
  explosion: {
    label: "爆発",
    shortLabel: "爆発(20/%吹飛)",
    color: "#ef4444",
    waveColor: "rgba(239, 68, 68, 0.48)",
    cooldownMs: 1200,
    lifeFrames: 720,
    radius: 46
  },
  stun: {
    label: "スタン",
    shortLabel: "スタン(2秒)",
    color: "#facc15",
    waveColor: "rgba(250, 204, 21, 0.42)",
    cooldownMs: 1200,
    lifeFrames: 720,
    radius: 44
  },
  wind: {
    label: "吹き飛ばし",
    shortLabel: "風(%吹飛)",
    color: "#38bdf8",
    waveColor: "rgba(56, 189, 248, 0.45)",
    cooldownMs: 1000,
    lifeFrames: 720,
    radius: 54
  }
};
const MAX_TRAPS_PER_OWNER = 2;

const CHAR_ORDER = ["fighter", "guardian", "mage", "enhancer", "jumper", "elementalist", "hammer", "summoner", "trapper"];
const CHAR_SPECS = {
  fighter: {
    name: "🥊 格闘タイプ",
    shortName: "格闘",
    desc: "安定移動＆連撃L攻撃",
    color: "#ff5c5c",
    moveAcc: 0.78,
    friction: 0.74,
    jumpPower: -10.2,
    maxJumps: 2,
    weight: 0.96,
    lightDmg: 6,
    lightCooldown: 9,
    smashDmg: 13,
    smashCooldown: 24,
    shieldDrain: 0.42
  },
  guardian: {
    name: "🛡️ 防御タイプ",
    shortName: "防御",
    desc: "高耐性＆L5回で3秒無敵",
    color: "#38bdf8",
    moveAcc: 0.54,
    friction: 0.76,
    jumpPower: -9.4,
    maxJumps: 2,
    weight: 1.45,
    lightDmg: 10,
    lightCooldown: 17,
    smashDmg: 15,
    smashCooldown: 26,
    shieldDrain: 0.28
  },
  mage: {
    name: "🔮 魔法タイプ",
    shortName: "魔法",
    desc: "左右Lレーザー＆魔法スマッシュ",
    color: "#c084fc",
    moveAcc: 0.66,
    friction: 0.75,
    jumpPower: -10.0,
    maxJumps: 2,
    weight: 1.00,
    lightDmg: 8,
    lightCooldown: 32,
    smashDmg: 14,
    smashCooldown: 24,
    shieldDrain: 0.45
  },
  enhancer: {
    name: "⚡ 強化タイプ",
    shortName: "強化",
    desc: "Kで5段階強化(10秒CT)",
    color: "#34d399",
    moveAcc: 0.64,
    friction: 0.75,
    jumpPower: -9.8,
    maxJumps: 2,
    weight: 1.00,
    lightDmg: 7,
    lightCooldown: 15,
    smashDmg: 13,
    smashCooldown: 26,
    shieldDrain: 0.38
  },
  jumper: {
    name: "🦘 ジャンプタイプ",
    shortName: "ジャンプ",
    desc: "5段ジャンプ",
    color: "#f59e0b",
    moveAcc: 0.74,
    friction: 0.75,
    jumpPower: -10.1,
    maxJumps: 5,
    weight: 0.94,
    lightDmg: 7,
    lightCooldown: 14,
    smashDmg: 13,
    smashCooldown: 24,
    shieldDrain: 0.40
  },
  elementalist: {
    name: "🔥❄️💥 精霊魔法タイプ",
    shortName: "精霊魔法",
    desc: "I切替(炎/氷/回復/マダンテ)・K発動",
    color: "#f472b6",
    moveAcc: 0.66,
    friction: 0.75,
    jumpPower: -9.8,
    maxJumps: 2,
    weight: 1.00,
    lightDmg: 7,
    lightCooldown: 14,
    smashDmg: 13,
    smashCooldown: 24,
    shieldDrain: 0.40
  },
  hammer: {
    name: "🔨 ハンマータイプ",
    shortName: "ハンマー",
    desc: "120で会心5秒絶対・+40貫通",
    color: "#fb923c",
    moveAcc: 0.58,
    friction: 0.76,
    jumpPower: -9.6,
    maxJumps: 2,
    weight: 1.16,
    lightDmg: 8,
    lightCooldown: 16,
    smashDmg: 16,
    smashCooldown: 26,
    shieldDrain: 0.34
  },
  summoner: {
    name: "👥 召喚タイプ",
    shortName: "召喚",
    desc: "Kで分身召喚(30秒CT・1体まで)",
    color: "#2dd4bf",
    moveAcc: 0.68,
    friction: 0.75,
    jumpPower: -9.9,
    maxJumps: 2,
    weight: 0.98,
    lightDmg: 7,
    lightCooldown: 15,
    smashDmg: 13,
    smashCooldown: 24,
    shieldDrain: 0.40
  },
  trapper: {
    name: "💣 トラッパータイプ",
    shortName: "トラッパー",
    desc: "I切替・K設置(2個まで)",
    color: "#f97316",
    moveAcc: 0.66,
    friction: 0.75,
    jumpPower: -9.9,
    maxJumps: 2,
    weight: 0.96,
    lightDmg: 6,
    lightCooldown: 14,
    smashDmg: 13,
    smashCooldown: 24,
    shieldDrain: 0.40
  }
};

const CHAR_ULTIMATES = {
  fighter: { name: "百烈乱舞フィニッシュ", shortName: "百烈乱舞", dmg: 65, basePower: 14.5, upAngleMult: 0.68, rangeW: 135, rangeH: 64, color: "#ff5c5c" },
  guardian: { name: "イージス・カタストロフ", shortName: "イージス衝撃", dmg: 70, basePower: 15.0, upAngleMult: 0.72, radius: 135, color: "#38bdf8" },
  mage: { name: "アポカリプス・レイ", shortName: "滅魔レーザー", dmg: 65, basePower: 14.0, upAngleMult: 0.65, beamLen: 720, beamH: 48, color: "#c084fc" },
  enhancer: { name: "オーバードライブ・バースト", shortName: "限界突破撃", dmg: 68, basePower: 14.8, upAngleMult: 0.70, rangeW: 150, rangeH: 72, color: "#34d399" },
  jumper: { name: "メテオ・ダイブインパクト", shortName: "流星ダイブ", dmg: 70, basePower: 14.8, upAngleMult: 0.74, radius: 140, color: "#f59e0b" },
  elementalist: { name: "四精霊大調和（クアドラ・ノヴァ）", shortName: "四精霊ノヴァ", dmg: 72, basePower: 15.5, upAngleMult: 0.70, radius: 165, color: "#f472b6" },
  hammer: { name: "ギガント・クラッシャー", shortName: "ギガント破砕", dmg: 75, basePower: 16.0, upAngleMult: 0.72, rangeW: 155, rangeH: 76, color: "#fb923c" },
  summoner: { name: "ファントム・ブリッツ軍団", shortName: "分身一斉突撃", dmg: 62, basePower: 13.8, upAngleMult: 0.66, radius: 150, color: "#2dd4bf" },
  trapper: { name: "クラスター・マインズ", shortName: "一斉地雷爆破", dmg: 68, basePower: 14.5, upAngleMult: 0.70, radius: 155, color: "#f97316" }
};

function getMaxJumpsForPlayer(p) {
  const spec = CHAR_SPECS[p.charKey] || CHAR_SPECS.fighter;
  return spec.maxJumps || 2;
}

function getEffectiveMoveAcc(p, spec) {
  const iceMult = p.onIce ? 0.45 : 1.0;
  if (p.charKey === "enhancer") {
    return spec.moveAcc * (1 + (p.enhanceLevel || 0) * 0.10) * iceMult;
  }
  return spec.moveAcc * iceMult;
}

function getEffectiveLightStats(p, spec) {
  if (p.charKey === "enhancer") {
    const lv = p.enhanceLevel || 0;
    return {
      dmg: Math.round(spec.lightDmg + lv * 2.5),
      basePower: 4.8 * (1 + lv * 0.18)
    };
  }
  return { dmg: spec.lightDmg, basePower: 4.8 };
}

function calcMagicPowerFromMp(spentMp) {
  const clamped = Math.max(10, Math.min(MAX_MP, spentMp));
  const ratio = (clamped - 10) / (MAX_MP - 10);
  return {
    dmg: Math.round(3 + ratio * 77),
    basePower: 2.0 + ratio * 7.8,
    maxRadius: 125 + ratio * 125
  };
}

function ensureHammerCritState(entity, nowMs = performance.now()) {
  if (!entity || entity.charKey !== "hammer") return;
  if (typeof entity.critLightHitsAfterExpiry !== "number") {
    entity.critLightHitsAfterExpiry = 0;
  }
  if ((entity.hammerCharge || 0) >= HAMMER_CRIT_THRESHOLD) {
    if (!entity.critReady) {
      entity.critReady = true;
      entity.critStartedAt = nowMs;
      entity.critLightHitsAfterExpiry = 0;
    } else if (!entity.critStartedAt) {
      entity.critStartedAt = nowMs;
    }
  }
}

function isHammerCritState(entity, nowMs = performance.now()) {
  if (!entity || entity.charKey !== "hammer") return false;
  ensureHammerCritState(entity, nowMs);
  return !!(entity.critActive || entity.critReady || (entity.hammerCharge || 0) >= HAMMER_CRIT_THRESHOLD);
}

function isHammerAbsoluteCritMode(entity, nowMs = performance.now()) {
  if (!isHammerCritState(entity, nowMs)) return false;
  const elapsed = nowMs - (entity.critStartedAt || nowMs);
  return elapsed < HAMMER_CRIT_ABS_DURATION_MS;
}

function getHammerRemainingAbsSec(entity, nowMs = performance.now()) {
  if (!isHammerCritState(entity, nowMs)) return 0;
  const rem = HAMMER_CRIT_ABS_DURATION_MS - (nowMs - (entity.critStartedAt || nowMs));
  return Math.max(0, rem / 1000);
}

function resetHammerCritAndCharge(entity) {
  if (!entity) return;
  entity.hammerCharge = 0;
  entity.critReady = false;
  entity.critActive = false;
  entity.critStartedAt = 0;
  entity.critLightHitsAfterExpiry = 0;
}

function handleHammerHitProgress(entity, wasCrit) {
  if (!entity || entity.charKey !== "hammer") return;
  const nowMs = performance.now();
  if (wasCrit) {
    resetHammerCritAndCharge(entity);
  } else {
    entity.hammerCharge = (entity.hammerCharge || 0) + HAMMER_HIT_GAIN;
    if (entity.hammerCharge >= HAMMER_CRIT_THRESHOLD && !entity.critReady) {
      entity.critReady = true;
      entity.critStartedAt = nowMs;
      entity.critLightHitsAfterExpiry = 0;
    }
  }
}

function handleHammerIncomingHit(entity, wasSmash, wasLight, nowMs = performance.now()) {
  if (!entity || entity.charKey !== "hammer") return { changed: false, resetOccurred: false };

  const inCrit = isHammerCritState(entity, nowMs);
  const absMode = isHammerAbsoluteCritMode(entity, nowMs);

  if (inCrit && absMode) {
    return { changed: false, resetOccurred: false };
  }

  if (inCrit && !absMode) {
    if (wasSmash) {
      resetHammerCritAndCharge(entity);
      return { changed: true, resetOccurred: true };
    }
    if (wasLight) {
      entity.critLightHitsAfterExpiry = (entity.critLightHitsAfterExpiry || 0) + 1;
      if (entity.critLightHitsAfterExpiry >= HAMMER_EXPIRED_LIGHT_RESET_COUNT) {
        resetHammerCritAndCharge(entity);
        return { changed: true, resetOccurred: true };
      }
      return { changed: true, resetOccurred: false };
    }
    return { changed: false, resetOccurred: false };
  }

  let gain = 0;
  if (wasSmash) gain = HAMMER_HIT_SMASH_GAIN;
  else if (wasLight) gain = HAMMER_HIT_LIGHT_GAIN;

  if (gain > 0) {
    entity.hammerCharge = (entity.hammerCharge || 0) + gain;
    if (entity.hammerCharge >= HAMMER_CRIT_THRESHOLD && !entity.critReady) {
      entity.critReady = true;
      entity.critStartedAt = nowMs;
      entity.critLightHitsAfterExpiry = 0;
    }
    return { changed: true, resetOccurred: false };
  }

  return { changed: false, resetOccurred: false };
}

function canUseEnhanceAction(actor, nowMs = performance.now()) {
  if (!actor || actor.charKey !== "enhancer") return false;
  if (actor.stocks <= 0 || actor.stun > 0 || actor.shielding || actor.burnedOut || actor.frozen) return false;
  if ((actor.enhanceLevel || 0) >= ENHANCE_MAX_LEVEL) return false;
  return nowMs >= (actor.enhanceCooldownUntil || 0);
}

function tryEnhanceSelfForEntity(actor) {
  if (!actor || actor.charKey !== "enhancer") return false;
  const now = performance.now();
  if (actor.enhanceLevel >= ENHANCE_MAX_LEVEL || now < actor.enhanceCooldownUntil) return false;
  actor.enhanceLevel += 1;
  actor.enhanceCooldownUntil = now + ENHANCE_COOLDOWN_MS;
  spawnHitSpark(actor.x + actor.w * 0.5, actor.y + actor.h * 0.5, "#34d399", 12);
  if (actor.role === myRole) sendMyState(actor, true);
  return true;
}

function tryEnhanceSelf(me) {
  tryEnhanceSelfForEntity(me);
}

function cycleElementMagic(me) {
  if (!me || me.charKey !== "elementalist") return;
  const curIdx = MAGIC_MODES.indexOf(me.magicMode);
  me.magicMode = MAGIC_MODES[(curIdx + 1) % MAGIC_MODES.length];
  if (me.role === myRole) sendMyState(me, true);
}

function createBeamObject(me, mode) {
  const beamW = 260, beamH = 26;
  return {
    ownerRole: me.role,
    mode,
    x: me.facing === 1 ? me.x + me.w + 4 : me.x - beamW - 4,
    y: me.y + 9,
    w: beamW,
    h: beamH,
    dir: me.facing,
    life: 16,
    maxLife: 16,
    hasHitRoles: []
  };
}

function castSelectedElementMagic(me) {
  if (!me || me.charKey !== "elementalist" || me.cooldown > 0 || me.stun > 0 || me.shielding) return false;
  const mode = me.magicMode || "fire";
  const info = MAGIC_INFO[mode];
  const curMp = me.mp || 0;

  if (mode === "magic") {
    if (curMp < info.minCost) return false;
    const spentMp = curMp;
    const power = calcMagicPowerFromMp(spentMp);
    me.mp = 0; me.cooldown = 28; me.hasHit = false;
    const ring = {
      ownerRole: me.role, cx: me.x + me.w / 2, cy: me.y + me.h / 2,
      maxRadius: power.maxRadius, life: 24, maxLife: 24,
      spentMp: Math.floor(spentMp), dmg: power.dmg, basePower: power.basePower, hasHitRoles: []
    };
    ringEffects.push(ring);
    if (!isPracticeMode && me.role === myRole && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "ring", ring }));
    }
    if (me.role === myRole) sendMyState(me, true);
    return true;
  }

  if (curMp < info.cost) return false;
  me.mp -= info.cost; me.cooldown = 20; me.hasHit = false;
  if (mode === "heal") {
    me.percent = Math.max(0, me.percent - 80);
    spawnHitSpark(me.x + me.w * 0.5, me.y + me.h * 0.5, "#4ade80", 14);
    beams.push({ ownerRole: me.role, mode: "heal", x: me.x - 16, y: me.y - 12, w: me.w + 32, h: me.h + 24, dir: me.facing, life: 18, maxLife: 18, hasHitRoles: [] });
  } else {
    const beam = createBeamObject(me, mode);
    beams.push(beam);
    if (!isPracticeMode && me.role === myRole && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "beam", beam }));
    }
  }
  if (me.role === myRole) sendMyState(me, true);
  return true;
}

function canUseSummonAction(actor, nowMs = performance.now()) {
  if (!actor || actor.charKey !== "summoner") return false;
  if (actor.stocks <= 0 || actor.stun > 0 || actor.shielding || actor.burnedOut || actor.frozen) return false;
  if (clones[actor.role] && clones[actor.role].active) return false;
  return nowMs >= (actor.summonCooldownUntil || 0);
}

function trySummonCloneForRole(actorRole) {
  const actor = players[actorRole];
  if (!actor || actor.charKey !== "summoner") return false;
  const now = performance.now();
  if (clones[actorRole] && clones[actorRole].active) return false;
  if (now < (actor.summonCooldownUntil || 0)) return false;

  const pickedChar = SUMMON_CANDIDATES[Math.floor(Math.random() * SUMMON_CANDIDATES.length)];
  const spec = CHAR_SPECS[pickedChar] || CHAR_SPECS.fighter;
  const ground = findSolidBeneath(actor.x + actor.w / 2, actor.y + actor.h);
  const spawnX = Math.max(ground.x + 8, Math.min(ground.x + ground.w - 40, actor.x + actor.facing * 42));

  const newClone = {
    ownerRole: actorRole, active: true, charKey: pickedChar,
    x: spawnX, y: actor.y - 6, w: 32, h: 42, vx: 0, vy: -2.0,
    facing: actor.facing, jumps: spec.maxJumps || 2, onGround: false, percent: 0, stun: 0, atkDir: "side", atkTimer: 0, cooldown: 35, hasHit: false,
    hammerCharge: 0, critReady: false, critActive: false, critStartedAt: 0, critLightHitsAfterExpiry: 0
  };
  clones[actorRole] = newClone;
  actor.hasClone = true;
  actor.summonCooldownUntil = now + SUMMON_COOLDOWN_MS;
  spawnHitSpark(newClone.x + newClone.w * 0.5, newClone.y + newClone.h * 0.5, "#2dd4bf", 12);
  if (actorRole === myRole) {
    sendCloneSync(newClone);
    sendMyState(actor, true);
  }
  return true;
}

function trySummonClone(me) {
  trySummonCloneForRole(me.role);
}

function cycleTrapMode(me) {
  if (!me || me.charKey !== "trapper") return;
  const curIdx = TRAP_MODES.indexOf(me.trapMode);
  me.trapMode = TRAP_MODES[(curIdx + 1) % TRAP_MODES.length];
  if (me.role === myRole) sendMyState(me, true);
}

function canUseTrapAction(actor, nowMs = performance.now()) {
  if (!actor || actor.charKey !== "trapper") return false;
  if (actor.stocks <= 0 || actor.stun > 0 || actor.shielding || actor.burnedOut || actor.frozen) return false;
  return nowMs >= (actor.trapCooldownUntil || 0);
}

function detonateTrapInPlace(trap) {
  if (!trap || trap.triggered) return;
  trap.triggered = true;
  traps = traps.filter(t => t.id !== trap.id);

  const cx = trap.x + trap.w * 0.5;
  const cy = trap.y + trap.h * 0.5;
  const info = TRAP_INFO[trap.mode] || TRAP_INFO.explosion;
  const blastRadius = info.radius + 14;
  spawnHitSpark(cx, cy, info.color, 12);

  const effectObj = {
    ownerRole: trap.ownerRole,
    mode: trap.mode,
    cx,
    cy,
    radius: blastRadius,
    life: 20,
    maxLife: 20,
    dir: 1
  };
  trapEffects.push(effectObj);

  if (!isPracticeMode && trap.ownerRole === myRole && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: "trap_detonate", trapId: trap.id, effectObj }));
  }

  const canApplyEffect = !isPublicLobbyRoom() && phase === "playing" && !(isPracticeMode && isPracticeStopped) && !entryBlockedByHost && !isRoomFullBlocked &&
    ((trap.ownerRole === myRole && !isSpectator) || (isPracticeMode && trap.ownerRole === 2));

  if (!canApplyEffect) return;

  for (const r of getParticipantRoles()) {
    if (r === trap.ownerRole || isSameTeam(trap.ownerRole, r)) continue;
    const target = players[r];
    if (!target || !target.active || target.stocks <= 0) continue;
    const closestX = Math.max(target.x, Math.min(cx, target.x + target.w));
    const closestY = Math.max(target.y, Math.min(cy, target.y + target.h));
    if (Math.hypot(closestX - cx, closestY - cy) <= blastRadius) {
      const dir = ((target.x + target.w * 0.5) >= cx) ? 1 : -1;
      if (trap.mode === "explosion") {
        sendHitFromActorToTarget(trap.ownerRole, target.role, 20, 9.5, dir, null, 0.78, { wasSmash: true });
      } else if (trap.mode === "stun") {
        sendHitFromActorToTarget(trap.ownerRole, target.role, 4, 0, dir, "trap_stun_2s", 0.2, { wasLight: true });
      } else if (trap.mode === "wind") {
        sendHitFromActorToTarget(trap.ownerRole, target.role, 8, 10.0, dir, "trap_wind", 0.45, { wasSmash: true });
      }
    }
  }

  for (const ownerStr of Object.keys(clones)) {
    const ownerRole = Number(ownerStr);
    if (ownerRole === trap.ownerRole || isSameTeam(trap.ownerRole, ownerRole) || isRoleSpectating(ownerRole)) continue;
    const cl = clones[ownerRole];
    if (!cl || !cl.active) continue;
    const closestX = Math.max(cl.x, Math.min(cx, cl.x + cl.w));
    const closestY = Math.max(cl.y, Math.min(cy, cl.y + cl.h));
    if (Math.hypot(closestX - cx, closestY - cy) <= blastRadius) {
      const dir = ((cl.x + cl.w * 0.5) >= cx) ? 1 : -1;
      if (trap.mode === "explosion") {
        sendHitFromActorToClone(trap.ownerRole, ownerRole, 20, 9.5, dir, null, 0.78, { wasSmash: true });
      } else if (trap.mode === "stun") {
        sendHitFromActorToClone(trap.ownerRole, ownerRole, 4, 0, dir, "trap_stun_2s", 0.2, { wasLight: true });
      } else if (trap.mode === "wind") {
        sendHitFromActorToClone(trap.ownerRole, ownerRole, 8, 10.0, dir, "trap_wind", 0.45, { wasSmash: true });
      }
    }
  }
}

function tryPlaceTrapForEntity(actor, nowMs = performance.now()) {
  if (!canUseTrapAction(actor, nowMs)) return false;
  if (!actor.onGround) return false;
  const mode = TRAP_INFO[actor.trapMode] ? actor.trapMode : "explosion";
  const info = TRAP_INFO[mode];

  const ownedTraps = traps.filter(t => t.ownerRole === actor.role);
  if (ownedTraps.length >= MAX_TRAPS_PER_OWNER) {
    const oldest = ownedTraps[0];
    detonateTrapInPlace(oldest);
  }

  const trapX = actor.x + actor.w * 0.5 - 12;
  const trapY = actor.y + actor.h - 20;

  const newTrap = {
    id: `${actor.role}_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    ownerRole: actor.role,
    mode,
    x: trapX,
    y: trapY,
    w: 24,
    h: 20,
    life: info.lifeFrames,
    armDelay: 18,
    triggered: false
  };

  traps.push(newTrap);
  actor.trapCooldownUntil = nowMs + info.cooldownMs;

  if (!isPracticeMode && actor.role === myRole && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: "trap_place", trap: newTrap }));
  }
  if (actor.role === myRole) sendMyState(actor, true);
  return true;
}

function triggerTrapExplosion(trap, victimRole, victimEntity, isClone = false) {
  if (!trap || trap.triggered) return;
  trap.triggered = true;
  traps = traps.filter(t => t.id !== trap.id);

  const cx = trap.x + trap.w * 0.5;
  const cy = trap.y + trap.h * 0.5;
  const info = TRAP_INFO[trap.mode] || TRAP_INFO.explosion;
  const dir = victimEntity ? ((victimEntity.x + victimEntity.w * 0.5) >= cx ? 1 : -1) : 1;
  spawnHitSpark(cx, cy, info.color, 14);

  const effectObj = {
    ownerRole: trap.ownerRole,
    mode: trap.mode,
    cx,
    cy,
    radius: info.radius,
    life: 18,
    maxLife: 18,
    dir
  };
  trapEffects.push(effectObj);

  if (!isPracticeMode && trap.ownerRole === myRole && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: "trap_detonate", trapId: trap.id, effectObj }));
  }

  const canApplyEffect = !isPublicLobbyRoom() && phase === "playing" && !(isPracticeMode && isPracticeStopped) && !entryBlockedByHost && !isRoomFullBlocked &&
    ((trap.ownerRole === myRole && !isSpectator) || (isPracticeMode && trap.ownerRole === 2));

  if (!canApplyEffect || !victimEntity) return;

  if (trap.mode === "explosion") {
    if (isClone) {
      sendHitFromActorToClone(trap.ownerRole, victimRole, 20, 9.5, dir, null, 0.78, { wasSmash: true });
    } else {
      sendHitFromActorToTarget(trap.ownerRole, victimRole, 20, 9.5, dir, null, 0.78, { wasSmash: true });
    }
  } else if (trap.mode === "stun") {
    if (isClone) {
      sendHitFromActorToClone(trap.ownerRole, victimRole, 4, 0, dir, "trap_stun_2s", 0.2, { wasLight: true });
    } else {
      sendHitFromActorToTarget(trap.ownerRole, victimRole, 4, 0, dir, "trap_stun_2s", 0.2, { wasLight: true });
    }
  } else if (trap.mode === "wind") {
    if (isClone) {
      sendHitFromActorToClone(trap.ownerRole, victimRole, 8, 10.0, dir, "trap_wind", 0.45, { wasSmash: true });
    } else {
      sendHitFromActorToTarget(trap.ownerRole, victimRole, 8, 10.0, dir, "trap_wind", 0.45, { wasSmash: true });
    }
  }
}

function updateTraps(dtScale) {
  for (let i = traps.length - 1; i >= 0; i--) {
    const tr = traps[i];
    tr.life -= dtScale;
    if (tr.armDelay > 0) tr.armDelay = Math.max(0, tr.armDelay - dtScale);

    if (tr.life <= 0) {
      traps.splice(i, 1);
      continue;
    }

    if (tr.armDelay > 0) continue;

    const isOwnerAuth = !isPublicLobbyRoom() && phase === "playing" && !(isPracticeMode && isPracticeStopped) && !entryBlockedByHost && !isRoomFullBlocked &&
      ((tr.ownerRole === myRole && !isSpectator) || (isPracticeMode && tr.ownerRole === 2));

    if (!isOwnerAuth) continue;

    for (const r of getParticipantRoles()) {
      if (r === tr.ownerRole || isSameTeam(tr.ownerRole, r)) continue;
      const target = players[r];
      if (!target || !target.active || target.stocks <= 0) continue;
      if (rectsOverlap(tr, target)) {
        triggerTrapExplosion(tr, target.role, target, false);
        break;
      }
    }

    if (traps.includes(tr)) {
      for (const ownerStr of Object.keys(clones)) {
        const ownerRole = Number(ownerStr);
        if (ownerRole === tr.ownerRole || isSameTeam(tr.ownerRole, ownerRole) || isRoleSpectating(ownerRole)) continue;
        const cl = clones[ownerRole];
        if (!cl || !cl.active) continue;
        if (rectsOverlap(tr, cl)) {
          triggerTrapExplosion(tr, ownerRole, cl, true);
          break;
        }
      }
    }
  }

  for (let i = trapEffects.length - 1; i >= 0; i--) {
    trapEffects[i].life -= dtScale;
    if (trapEffects[i].life <= 0) trapEffects.splice(i, 1);
  }
}

function drawTrapsAndEffects() {
  for (const tr of traps) {
    if (tr.ownerRole !== myRole) continue;
    const info = TRAP_INFO[tr.mode] || TRAP_INFO.explosion;
    const armed = (tr.armDelay || 0) <= 0;
    ctx.save();
    ctx.globalAlpha = armed ? 0.95 : 0.48;
    ctx.fillStyle = info.color;
    ctx.shadowColor = info.color;
    ctx.shadowBlur = armed ? 12 : 4;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(tr.x, tr.y, tr.w, tr.h, 6);
    } else {
      ctx.rect(tr.x, tr.y, tr.w, tr.h);
    }
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = armed ? 2 : 1;
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.font = "bold 10px sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(armed ? info.label : "設置中", tr.x + tr.w * 0.5, tr.y - 4);
    ctx.textAlign = "left";
    ctx.restore();
  }

  for (const fx of trapEffects) {
    const info = TRAP_INFO[fx.mode] || TRAP_INFO.explosion;
    const ratio = 1 - Math.max(0, fx.life / fx.maxLife);
    const alpha = Math.max(0.1, fx.life / fx.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (fx.mode === "wind") {
      ctx.fillStyle = info.waveColor;
      const windW = 140 * (0.4 + ratio * 0.8);
      const windX = fx.dir === 1 ? fx.cx : fx.cx - windW;
      ctx.fillRect(windX, fx.cy - 22, windW, 44);
      ctx.font = "bold 12px sans-serif";
      ctx.fillStyle = "#e0f2fe";
      ctx.fillText(fx.dir === 1 ? "💨 >>>" : "<<< 💨", fx.cx - 24, fx.cy - 28);
    } else {
      ctx.beginPath();
      ctx.arc(fx.cx, fx.cy, Math.max(8, fx.radius * (0.35 + ratio * 0.75)), 0, Math.PI * 2);
      ctx.fillStyle = info.waveColor;
      ctx.fill();
      ctx.strokeStyle = info.color;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function canUseUltimateAction(actor) {
  if (isUltimatesDisabled()) return false;
  if (!actor) return false;
  if (actor.stocks <= 0 || actor.stun > 0 || actor.shielding || actor.burnedOut || actor.frozen) return false;
  return (Number(actor.ultGauge) || 0) >= ULTIMATE_MAX_GAUGE;
}

function executeUltimateForEntity(actor) {
  if (isUltimatesDisabled()) return false;
  if (!canUseUltimateAction(actor)) return false;
  const ultSpec = CHAR_ULTIMATES[actor.charKey] || CHAR_ULTIMATES.fighter;

  actor.ultGauge = 0;
  actor.smashCharging = false;
  actor.smashPendingStop = false;
  actor.smashChargeRatio = 0;
  actor.hasHit = false;
  actor.cooldown = Math.max(actor.cooldown || 0, 26);

  if (actor.charKey === "enhancer") {
    actor.enhanceLevel = ENHANCE_MAX_LEVEL;
  }

  const cx = actor.x + actor.w * 0.5;
  const cy = actor.y + actor.h * 0.5;
  spawnHitSpark(cx, cy, ultSpec.color || "#fde047", 22);

  if (actor.charKey === "mage") {
    const beamLen = ultSpec.beamLen || 720;
    const beamH = ultSpec.beamH || 48;
    const ultBeam = {
      ownerRole: actor.role,
      mode: "ult_beam",
      x: actor.facing === 1 ? actor.x + actor.w + 4 : actor.x - beamLen - 4,
      y: cy - beamH * 0.5,
      w: beamLen,
      h: beamH,
      dir: actor.facing,
      life: 22,
      maxLife: 22,
      dmg: ultSpec.dmg,
      basePower: ultSpec.basePower,
      upAngleMult: ultSpec.upAngleMult,
      color: ultSpec.color,
      hasHitRoles: []
    };
    beams.push(ultBeam);
    if (!isPracticeMode && actor.role === myRole && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "beam", beam: ultBeam }));
    }
  } else {
    const isLineBox = ["fighter", "enhancer", "hammer"].includes(actor.charKey);
    const box = isLineBox
      ? {
          x: actor.facing === 1 ? actor.x + actor.w - 4 : actor.x - (ultSpec.rangeW || 140) + 4,
          y: cy - (ultSpec.rangeH || 68) * 0.5,
          w: ultSpec.rangeW || 140,
          h: ultSpec.rangeH || 68
        }
      : {
          x: cx - (ultSpec.radius || 145),
          y: cy - (ultSpec.radius || 145),
          w: (ultSpec.radius || 145) * 2,
          h: (ultSpec.radius || 145) * 2
        };

    const fxObj = {
      ownerRole: actor.role,
      charKey: actor.charKey,
      name: ultSpec.name,
      isLineBox,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      cx,
      cy,
      radius: ultSpec.radius || 145,
      dir: actor.facing,
      color: ultSpec.color,
      life: 22,
      maxLife: 22
    };
    ultEffects.push(fxObj);
    if (!isPracticeMode && actor.role === myRole && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "ult_fx", fx: fxObj }));
    }

    const isAuthoritative = !isPublicLobbyRoom() && phase === "playing" && !(isPracticeMode && isPracticeStopped) && !entryBlockedByHost && !isRoomFullBlocked &&
      ((actor.role === myRole && !isSpectator) || (isPracticeMode && actor.role === 2));

    if (isAuthoritative) {
      const hitRadius = ultSpec.radius || 145;
      for (const r of getParticipantRoles()) {
        if (r === actor.role || isSameTeam(actor.role, r)) continue;
        const target = players[r];
        if (!target || !target.active || target.stocks <= 0) continue;

        let matched = false;
        if (isLineBox) {
          matched = rectsOverlap(box, target);
        } else {
          const closestX = Math.max(target.x, Math.min(cx, target.x + target.w));
          const closestY = Math.max(target.y, Math.min(cy, target.y + target.h));
          matched = Math.hypot(closestX - cx, closestY - cy) <= hitRadius;
        }
        if (matched) {
          const hitDir = isLineBox
            ? actor.facing
            : (((target.x + target.w * 0.5) >= cx) ? 1 : -1);
          const extra = { wasSmash: true, wasLight: false, wasUlt: true, pierceGuard: actor.charKey === "hammer" };
          if (actor.charKey === "elementalist") {
            sendHitFromActorToTarget(actor.role, target.role, ultSpec.dmg, ultSpec.basePower, hitDir, "burn", ultSpec.upAngleMult, extra);
          } else {
            sendHitFromActorToTarget(actor.role, target.role, ultSpec.dmg, ultSpec.basePower, hitDir, null, ultSpec.upAngleMult, extra);
          }
        }
      }

      for (const ownerStr of Object.keys(clones)) {
        const ownerRole = Number(ownerStr);
        if (ownerRole === actor.role || isSameTeam(actor.role, ownerRole) || isRoleSpectating(ownerRole)) continue;
        const cl = clones[ownerRole];
        if (!cl || !cl.active) continue;
        let matched = false;
        if (isLineBox) {
          matched = rectsOverlap(box, cl);
        } else {
          const closestX = Math.max(cl.x, Math.min(cx, cl.x + cl.w));
          const closestY = Math.max(cl.y, Math.min(cy, cl.y + cl.h));
          matched = Math.hypot(closestX - cx, closestY - cy) <= hitRadius;
        }
        if (matched) {
          const hitDir = isLineBox ? actor.facing : (((cl.x + cl.w * 0.5) >= cx) ? 1 : -1);
          sendHitFromActorToClone(actor.role, ownerRole, ultSpec.dmg, ultSpec.basePower, hitDir, null, ultSpec.upAngleMult, { wasSmash: true, wasUlt: true });
        }
      }
    }
  }

  if (actor.role === myRole) sendMyState(actor, true);
  return true;
}

function updateUltEffects(dtScale) {
  if (isUltimatesDisabled()) {
    ultEffects = [];
    return;
  }
  for (let i = ultEffects.length - 1; i >= 0; i--) {
    ultEffects[i].life -= dtScale;
    if (ultEffects[i].life <= 0) ultEffects.splice(i, 1);
  }
}

function drawUltEffects() {
  if (isUltimatesDisabled()) return;
  for (const fx of ultEffects) {
    const ratio = 1 - Math.max(0, fx.life / fx.maxLife);
    const alpha = Math.max(0.12, fx.life / fx.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = fx.color || "#facc15";
    ctx.shadowBlur = 18;
    if (fx.isLineBox) {
      ctx.fillStyle = fx.color || "#facc15";
      ctx.fillRect(fx.x, fx.y, fx.w, fx.h);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.strokeRect(fx.x, fx.y, fx.w, fx.h);
    } else {
      const r = Math.max(16, (fx.radius || 145) * (0.3 + ratio * 0.75));
      ctx.beginPath();
      ctx.arc(fx.cx, fx.cy, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(250, 204, 21, 0.25)";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = fx.color || "#facc15";
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.font = "bold 14px sans-serif";
    ctx.fillStyle = "#fde047";
    ctx.textAlign = "center";
    ctx.fillText(`★ ${fx.name || "必殺技"} ★`, fx.cx, fx.y - 10);
    ctx.textAlign = "left";
    ctx.restore();
  }
}
