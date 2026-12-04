const canvas = document.getElementById("game");
const ctx = canvas ? canvas.getContext("2d") : null;

// 認証ゲート（#name-gate-overlay：ログイン・新規登録画面）
const nameGateOverlayEl = document.getElementById("name-gate-overlay");
let gateNameInputEl = document.getElementById("gate-name-input");
let gateEnterBtnEl = document.getElementById("gate-enter-btn");

// 上部バー・プロフィール・モード切替
const inlineNameInputEl = document.getElementById("inline-name-input");
const saveInlineNameBtnEl = document.getElementById("save-inline-name-btn");
const ratingBadgeEl = document.getElementById("rating-badge");
const titleSelectEl = document.getElementById("title-select");

const publicRoomBtnEl = document.getElementById("public-room-btn");
const openRankedBtnEl = document.getElementById("open-ranked-btn");
const openPracticeBtnEl = document.getElementById("open-practice-btn");
const passphraseInputEl = document.getElementById("passphrase-input");
const joinPassphraseBtnEl = document.getElementById("join-passphrase-btn");

// レート戦キュー表示
const rankedQueueRowEl = document.getElementById("ranked-queue-row");
const rankedQueueToggleBtnEl = document.getElementById("ranked-queue-toggle-btn");
const rankedQueueStatusEl = document.getElementById("ranked-queue-status");
const rankedRosterPreviewEl = document.getElementById("ranked-roster-preview");

// 練習場コントロール
const practiceControlRowEl = document.getElementById("practice-control-row");
const practiceStopBtnEl = document.getElementById("practice-stop-btn");
const practiceStartResumeBtnEl = document.getElementById("practice-start-resume-btn");
const practiceResetBtnEl = document.getElementById("practice-reset-btn");
const practiceExitBtnEl = document.getElementById("practice-exit-btn");

const practiceBotRowEl = document.getElementById("practice-bot-row");
const practiceBotCharSelectEl = document.getElementById("practice-bot-char-select");
const practiceBotLevelSelectEl = document.getElementById("practice-bot-level-select");

// カラー・マップ・キャラ・準備ステップ
const colorRowEl = document.getElementById("color-row");
const colorPaletteEl = document.getElementById("color-palette");

const mapStepRowEl = document.getElementById("map-step-row");
const stageSelectEl = document.getElementById("stage-select");
const modeSelectEl = document.getElementById("mode-select");
const confirmMapBtnEl = document.getElementById("confirm-map-btn");
const hostLockBtnEl = document.getElementById("host-lock-btn");
const resetGhostBtnEl = document.getElementById("reset-ghost-btn");

const charStepRowEl = document.getElementById("char-step-row");
const charSelectDropdownEl = document.getElementById("char-select-dropdown");
const charDescInlineEl = document.getElementById("char-desc-inline");
const readyToggleBtnEl = document.getElementById("ready-toggle-btn");
const backToMapBtnEl = document.getElementById("back-to-map-btn");
const readySummaryEl = document.getElementById("ready-summary");

// チャットサイドバー
const chatSidebarEl = document.getElementById("chat-sidebar");
const chatSidebarSubEl = document.getElementById("chat-sidebar-sub");
const chatLogEl = document.getElementById("chat-log");
const chatInputEl = document.getElementById("chat-input");
const chatSendBtnEl = document.getElementById("chat-send-btn");

const SAFE_PLAYER_COLORS = (typeof PLAYER_COLORS !== "undefined" && PLAYER_COLORS)
  ? PLAYER_COLORS
  : { 1: "#ef4444", 2: "#3b82f6", 3: "#22c55e", 4: "#eab308" };

const SAFE_COLOR_CHOICES = (typeof PLAYER_COLOR_CHOICES !== "undefined" && Array.isArray(PLAYER_COLOR_CHOICES) && PLAYER_COLOR_CHOICES.length > 0)
  ? PLAYER_COLOR_CHOICES
  : [
      { hex: "#ef4444", name: "レッド" },
      { hex: "#3b82f6", name: "ブルー" },
      { hex: "#22c55e", name: "グリーン" },
      { hex: "#eab308", name: "イエロー" },
      { hex: "#a855f7", name: "パープル" },
      { hex: "#ec4899", name: "ピンク" },
      { hex: "#14b8a6", name: "ティール" },
      { hex: "#f97316", name: "オレンジ" }
    ];

const CHAT_HISTORY_STORAGE_PREFIX = "smash_chat_history_v1:";
const TRAIT_CHARS_USING_K = new Set(["enhancer", "elementalist", "summoner", "trapper"]);

const DEFAULT_RATING = typeof globalThis.DEFAULT_RATING !== "undefined" ? globalThis.DEFAULT_RATING : 1500;
const RANKED_ROOM_ID = typeof globalThis.RANKED_ROOM_ID !== "undefined" ? globalThis.RANKED_ROOM_ID : "__ranked_room__";
const MAX_RANKED_ROOM_PLAYERS = typeof globalThis.MAX_RANKED_ROOM_PLAYERS !== "undefined" ? globalThis.MAX_RANKED_ROOM_PLAYERS : 20;
const RANKED_STAGE_KEYS = typeof globalThis.RANKED_STAGE_KEYS !== "undefined"
  ? globalThis.RANKED_STAGE_KEYS
  : ["battlefield", "omega"];

function normalizeBotLevel(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 5;
  return Math.max(1, Math.min(10, Math.round(num)));
}

let hasEnteredLobby = false;
let ws = null;
let myRole = 0;
let isSpectator = false;
let isRoomFullBlocked = false;
let currentPassphrase = "";
let myName = loadSavedNickname();
let myColor = loadSavedColor();
let loggedInUsername = "";
let authCheckedOnce = false;
let isPracticeMode = false;
let isPracticeStopped = false;
let isPracticeReady = false;
let botLevel = loadSavedBotLevel();
let botCharKey = "fighter";

// 他スクリプト（js/rating.js 等）と共有する状態は globalThis 経由で安全に初期化・参照する
if (typeof globalThis.myRating !== "number") globalThis.myRating = DEFAULT_RATING;
if (typeof globalThis.myPeakRating !== "number") globalThis.myPeakRating = globalThis.myRating;
if (!globalThis.myStats || typeof globalThis.myStats !== "object") globalThis.myStats = { wins: 0, losses: 0 };
if (typeof globalThis.equippedTitle !== "string") globalThis.equippedTitle = "rookie";
if (!Array.isArray(globalThis.unlockedTitles)) globalThis.unlockedTitles = ["rookie"];

if (typeof globalThis.isInRankedQueue !== "boolean") globalThis.isInRankedQueue = false;
if (typeof globalThis.rankedQueuedSinceMs !== "number") globalThis.rankedQueuedSinceMs = 0;
if (typeof globalThis.activeRankedPair === "undefined") globalThis.activeRankedPair = null;
if (typeof globalThis.lastRankedOpponentRole !== "number") globalThis.lastRankedOpponentRole = 0;
if (!globalThis.rankedQueueEntries || typeof globalThis.rankedQueueEntries !== "object") globalThis.rankedQueueEntries = {};
if (!globalThis.rankedRosterProfiles || typeof globalThis.rankedRosterProfiles !== "object") globalThis.rankedRosterProfiles = {};

let phase = "map_select"; // "map_select" | "char_select" | "countdown" | "playing" | "gameover"
let gameMode = "ffa";
let currentStageKey = "battlefield";
let readyRoles = new Set();
let spectatorRoles = new Set();
let activeRoles = [];
let seenPeerRoles = new Set();
let ghostFilterActive = false;
let entryBlockedByHost = false;

if (typeof globalThis.fixedHostThisPc === "undefined") {
  try {
    globalThis.fixedHostThisPc = localStorage.getItem("smash_host_locked") === "1";
  } catch (_) {
    globalThis.fixedHostThisPc = false;
  }
}

function isFixedHostLocked() {
  return Boolean(globalThis.fixedHostThisPc);
}

function setFixedHostLocked(nextVal, persist = false) {
  const normalized = Boolean(nextVal);
  globalThis.fixedHostThisPc = normalized;
  if (persist) {
    try {
      localStorage.setItem("smash_host_locked", normalized ? "1" : "0");
    } catch (_) {}
  }
  return normalized;
}

let countdownTimer = null;
let resultTimer = null;
let countdownLeft = 0;
let resultSecLeft = 0;
let winnerInfo = null;
let gameOverSent = false;
let matchStartedAt = 0;
let statusBannerText = "";
let lastStateSentAt = 0;
let stageElapsedSec = 0;

// モード切替通知バナー状態
let modeSwitchNotice = {
  text: "",
  subText: "",
  color: "#38bdf8",
  expiresAt: 0
};

const keys = {};
let selectedChar = "fighter";

let projectiles = [];
let beams = [];
let ringEffects = [];
let burnDebuffs = [];
let clones = {};
let traps = [];
let trapEffects = [];
let ultEffects = [];
let hitSparks = [];
const hudGaugeTrail = {};

function safeWsSend(payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(typeof payload === "string" ? payload : JSON.stringify(payload));
  } catch (_) {}
}

function getMaxBattlePlayersCount() {
  return typeof MAX_BATTLE_PLAYERS !== "undefined" ? MAX_BATTLE_PLAYERS : 4;
}

function isCombatSlotRole(role) {
  const r = Number(role);
  const maxP = getMaxBattlePlayersCount();
  return Number.isInteger(r) && r >= 1 && r <= maxP;
}

function isSpectatorRole(role) {
  if (!role) return true;
  if (typeof role === "string" && role.toLowerCase().startsWith("spec")) return true;
  const r = Number(role);
  if (!Number.isInteger(r) || r <= 0) return true;
  if (spectatorRoles.has(r)) return true;
  if (isRankedRoom()) {
    if (!globalThis.activeRankedPair || !globalThis.activeRankedPair.a || !globalThis.activeRankedPair.b) {
      return true;
    }
    return r !== Number(globalThis.activeRankedPair.a) && r !== Number(globalThis.activeRankedPair.b);
  }
  const p = (typeof players !== "undefined" && players && players[r]) ? players[r] : null;
  if (p && p.spectator) return true;
  return false;
}

function loadSavedNickname() {
  try {
    const saved = (localStorage.getItem("smash_player_name") || "").trim();
    return saved ? saved.slice(0, 14) : "";
  } catch (_) {
    return "";
  }
}

function saveNicknameToStorage(name) {
  try {
    localStorage.setItem("smash_player_name", name);
  } catch (_) {}
}

function loadSavedColor() {
  try {
    const saved = (localStorage.getItem("smash_player_color") || "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(saved) ? saved.toLowerCase() : SAFE_PLAYER_COLORS[1];
  } catch (_) {
    return SAFE_PLAYER_COLORS[1];
  }
}

function saveColorToStorage(hex) {
  try {
    localStorage.setItem("smash_player_color", hex);
  } catch (_) {}
}

function loadSavedBotLevel() {
  try {
    const raw = localStorage.getItem("smash_bot_level");
    if (raw === null || raw === "") return 5;
    return normalizeBotLevel(raw);
  } catch (_) {
    return 5;
  }
}

function saveBotLevelToStorage(lv) {
  try {
    localStorage.setItem("smash_bot_level", String(normalizeBotLevel(lv)));
  } catch (_) {}
}

function setBotLevel(lv) {
  botLevel = normalizeBotLevel(lv);
  saveBotLevelToStorage(botLevel);
  if (practiceBotLevelSelectEl && practiceBotLevelSelectEl.value !== String(botLevel)) {
    practiceBotLevelSelectEl.value = String(botLevel);
  }
  if (players[2] && players[2].isBot) {
    players[2].name = `CPU Lv.${botLevel}`;
  }
  updatePassphraseUI();
}

function sanitizePassphrase(raw) {
  return (raw || "").trim().slice(0, 32);
}

function sanitizePlayerName(raw, role = 1) {
  const trimmed = (raw || "").trim().slice(0, 14);
  if (trimmed) return trimmed;
  return role > 0 ? `Player${role}` : "Player";
}

function sanitizeColorHex(raw, role = 1) {
  if (typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim().toLowerCase();
  }
  return SAFE_PLAYER_COLORS[role] || SAFE_PLAYER_COLORS[1];
}

function getTitleMeta(titleId) {
  if (typeof TITLE_CATALOG !== "undefined" && TITLE_CATALOG && TITLE_CATALOG[titleId]) {
    return TITLE_CATALOG[titleId];
  }
  return { label: "ルーキー", color: "#e2e8f0", border: "#38bdf8", bg: "#0f172a" };
}

function syncTitleSelectStyle(selectEl, titleId) {
  if (!selectEl) return;
  const meta = getTitleMeta(titleId);
  selectEl.style.borderColor = meta.border || "#38bdf8";
  selectEl.style.color = meta.color || "#e2e8f0";
  selectEl.style.backgroundColor = meta.bg || "#0f172a";
}

function isPublicLobbyRoom() {
  return !isPracticeMode && currentPassphrase === "";
}

function isRankedRoom() {
  return !isPracticeMode && currentPassphrase === RANKED_ROOM_ID;
}

function getServerRoomId() {
  if (isPracticeMode) return "practice";
  if (isRankedRoom()) return "__ranked_room__";
  return currentPassphrase || "lobby";
}

function getRoomCapacity() {
  if (isPracticeMode) return 2;
  if (isRankedRoom()) return MAX_RANKED_ROOM_PLAYERS;
  if (isPublicLobbyRoom()) return 30;
  return getMaxBattlePlayersCount();
}

function isUltimatesDisabled() {
  return Boolean(isRankedRoom());
}

function setStatusBanner(msg) {
  statusBannerText = msg || "";
}

function getCurrentStage() {
  if (typeof STAGES !== "undefined" && STAGES && STAGES[currentStageKey]) {
    return STAGES[currentStageKey];
  }
  if (typeof STAGES !== "undefined" && STAGES && STAGES.battlefield) {
    return STAGES.battlefield;
  }
  return { name: "戦場" };
}

// モード切替のラベル・色・説明を取得（自分・相手双方にわかりやすく表示）
function getModeSwitchDisplayInfo(charKey, modeValue) {
  if (charKey === "elementalist") {
    switch (modeValue) {
      case "fire":
        return { icon: "🔥", label: "炎魔法", desc: "火傷付与・ガード削り", color: "#fb923c" };
      case "ice":
        return { icon: "❄️", label: "氷魔法", desc: "凍結付与・追撃倍率UP", color: "#38bdf8" };
      case "heal":
        return { icon: "💚", label: "回復魔法", desc: "HP回復・状態異常解除", color: "#4ade80" };
      default:
        return { icon: "✨", label: `精霊魔法(${modeValue})`, desc: "モード切替", color: "#c084fc" };
    }
  }
  if (charKey === "trapper") {
    switch (modeValue) {
      case "explosion":
        return { icon: "💥", label: "爆発罠", desc: "高火力・強吹っ飛ばし", color: "#f87171" };
      case "stun":
        return { icon: "⚡", label: "スタン罠", desc: "2秒行動不能スタン", color: "#facc15" };
      default:
        return { icon: "🪤", label: `罠(${modeValue})`, desc: "モード切替", color: "#fbbf24" };
    }
  }
  return { icon: "🔄", label: String(modeValue || ""), desc: "モード切替", color: "#38bdf8" };
}

function announceModeSwitch(actorRole, charKey, nextMode, broadcastToPeers = true) {
  const actorName = getDisplayNameOfRole(actorRole);
  const info = getModeSwitchDisplayInfo(charKey, nextMode);
  const isSelf = actorRole === myRole;

  modeSwitchNotice = {
    text: `${info.icon} ${actorName} → ${info.label} に切替`,
    subText: info.desc,
    color: info.color,
    expiresAt: performance.now() + 2000
  };

  renderChatMessageDom({
    sender: "SYSTEM",
    color: info.color,
    title: null,
    text: `${actorName} が ${info.icon}${info.label}（${info.desc}）に切り替えました`
  });

  if (broadcastToPeers && isSelf && !isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
    safeWsSend({
      type: "mode_switch",
      role: actorRole,
      charKey,
      mode: nextMode
    });
  }
}

function drawModeSwitchNoticeOverlay(nowMs = performance.now()) {
  if (!ctx || !canvas || !modeSwitchNotice.text || nowMs > modeSwitchNotice.expiresAt) return;
  const remain = modeSwitchNotice.expiresAt - nowMs;
  const alpha = Math.min(1, remain / 350);

  ctx.save();
  ctx.globalAlpha = alpha;
  const boxW = Math.min(460, canvas.width - 40);
  const boxH = 54;
  const bx = (canvas.width - boxW) * 0.5;
  const by = 64;

  ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
  ctx.strokeStyle = modeSwitchNotice.color || "#38bdf8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 16px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(modeSwitchNotice.text, canvas.width * 0.5, by + 19);

  if (modeSwitchNotice.subText) {
    ctx.fillStyle = modeSwitchNotice.color || "#cbd5e1";
    ctx.font = "12px sans-serif";
    ctx.fillText(modeSwitchNotice.subText, canvas.width * 0.5, by + 39);
  }
  ctx.restore();
}

if (typeof findSolidBeneath !== "function") {
  window.findSolidBeneath = function findSolidBeneath(x, y) {
    const st = typeof getCurrentStage === "function" ? getCurrentStage() : null;
    const plats = (st && Array.isArray(st.platforms)) ? st.platforms : [];
    let best = null;
    for (const pl of plats) {
      if (!pl) continue;
      const px = pl.x ?? 0;
      const pw = pl.w ?? 0;
      const py = pl.y ?? 0;
      if (x >= px && x <= px + pw && py >= y) {
        if (!best || py < best.y) {
          best = { x: px, y: py, w: pw, h: pl.h ?? 20, platform: pl };
        }
      }
    }
    if (best) return best;
    const floorY = (typeof canvas !== "undefined" && canvas) ? canvas.height - 80 : 440;
    return {
      x: 0,
      y: floorY,
      w: (typeof canvas !== "undefined" && canvas) ? canvas.width : 1080,
      h: 80,
      platform: null
    };
  };
}

function hasTraitOnKeyK(actor) {
  return Boolean(actor && TRAIT_CHARS_USING_K.has(actor.charKey));
}

function executeTraitForEntity(actor, nowMs = performance.now()) {
  if (!actor) return false;
  if ((actor.stocks || 0) <= 0 || (actor.stun || 0) > 0 || actor.frozen || actor.burnedOut || actor.shielding) {
    return false;
  }

  let handled = false;
  switch (actor.charKey) {
    case "enhancer":
      if (typeof tryEnhanceSelfForEntity === "function") {
        handled = Boolean(tryEnhanceSelfForEntity(actor));
      } else if (typeof tryEnhanceSelf === "function") {
        tryEnhanceSelf(actor);
        handled = true;
      }
      break;

    case "elementalist":
      if (typeof castSelectedElementMagic === "function") {
        handled = Boolean(castSelectedElementMagic(actor));
      }
      break;

    case "summoner":
      if (typeof trySummonCloneForRole === "function") {
        handled = Boolean(trySummonCloneForRole(actor.role));
      } else if (typeof trySummonClone === "function") {
        trySummonClone(actor);
        handled = true;
      }
      break;

    case "trapper":
      if (typeof tryPlaceTrapForEntity === "function") {
        handled = Boolean(tryPlaceTrapForEntity(actor, nowMs));
      }
      break;

    default:
      handled = false;
  }

  if (handled && actor.role === myRole && !isPracticeMode && typeof sendMyState === "function") {
    sendMyState(actor, true);
  }
  return handled;
}

function cycleTraitModeForEntity(actor) {
  if (!actor) return false;
  if ((actor.stocks || 0) <= 0 || (actor.stun || 0) > 0 || actor.frozen || actor.burnedOut) {
    return false;
  }

  if (actor.charKey === "elementalist") {
    if (typeof cycleElementMagic === "function") {
      cycleElementMagic(actor);
    } else {
      const order = ["fire", "ice", "heal"];
      const idx = order.indexOf(actor.magicMode || "fire");
      actor.magicMode = order[(idx + 1) % order.length];
    }
    announceModeSwitch(actor.role, "elementalist", actor.magicMode, true);
    if (actor.role === myRole && !isPracticeMode && typeof sendMyState === "function") {
      sendMyState(actor, true);
    }
    return true;
  }

  if (actor.charKey === "trapper") {
    if (typeof cycleTrapMode === "function") {
      cycleTrapMode(actor);
    } else {
      actor.trapMode = (actor.trapMode === "stun") ? "explosion" : "stun";
    }
    announceModeSwitch(actor.role, "trapper", actor.trapMode, true);
    if (actor.role === myRole && !isPracticeMode && typeof sendMyState === "function") {
      sendMyState(actor, true);
    }
    return true;
  }

  return false;
}

(function bindTraitAndModeKeyOverrides() {
  if (window.__traitAndModeKeyOverridesInstalled) return;
  window.__traitAndModeKeyOverridesInstalled = true;

  window.addEventListener("keydown", (e) => {
    if (!e || !e.code) return;
    if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;

    const me = (typeof players !== "undefined" && players && typeof myRole !== "undefined") ? players[myRole] : null;
    if (!me || !me.active || me.spectator) return;

    if (e.code === "KeyI") {
      if (!e.repeat && cycleTraitModeForEntity(me)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      return;
    }

    if (e.code === "KeyK" && hasTraitOnKeyK(me)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      me.smashCharging = false;
      me.smashPendingStop = false;
      me.smashChargeRatio = 0;
      if (!e.repeat) {
        executeTraitForEntity(me, performance.now());
      }
    }
  }, true);

  window.addEventListener("keyup", (e) => {
    if (!e || !e.code) return;
    const me = (typeof players !== "undefined" && players && typeof myRole !== "undefined") ? players[myRole] : null;
    if (!me || !me.active || me.spectator) return;

    if (e.code === "KeyK" && hasTraitOnKeyK(me)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      me.smashCharging = false;
      me.smashPendingStop = false;
      me.smashChargeRatio = 0;
    }
  }, true);
})();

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
  if (attacker && !hitMeta.fromClone && !hitMeta.wasUlt && typeof addUltimateGauge === "function" && !isUltimatesDisabled()) {
    addUltimateGauge(attacker, typeof ULTIMATE_HIT_GAIN !== "undefined" ? ULTIMATE_HIT_GAIN : 25);
  }
  if (attacker && !hitMeta.fromClone) {
    if (attacker.charKey === "elementalist") {
      const maxMp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
      attacker.mp = Math.min(maxMp, (attacker.mp || 0) + 5);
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

  if (typeof applyHitToCloneByOwner === "function") {
    applyHitToCloneByOwner(ownerRole, dmg, basePower, hitDir, effect, upAngleMult, hitMeta);
  }

  if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
    safeWsSend({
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
    });
  }
};

window.sendHitFromActorToTarget = function sendHitFromActorToTarget(
  attackerRole,
  targetRole,
  dmg,
  basePower,
  hitDir,
  effect = null,
  upAngleMult = 0.65,
  meta = {}
) {
  const maxP = getMaxBattlePlayersCount();
  if (targetRole < 1 || targetRole > maxP || isRoleSpectating(targetRole)) return;
  const target = players[targetRole];
  if (!target || !target.active || target.spectator || (target.stocks || 0) <= 0) return;
  if ((target.invincibleTimer || 0) > 0) return;

  const attacker = (attackerRole >= 1 && attackerRole <= maxP) ? players[attackerRole] : null;
  let finalDmg = dmg;
  let finalBasePower = basePower;
  const finalMeta = Object.assign({}, meta);

  if (attacker && !finalMeta.fromClone) {
    if (!finalMeta.wasUlt && typeof addUltimateGauge === "function" && !isUltimatesDisabled()) {
      addUltimateGauge(attacker, typeof ULTIMATE_HIT_GAIN !== "undefined" ? ULTIMATE_HIT_GAIN : Math.max(8, (dmg || 8) * 2.5));
    }
    if (attacker.charKey === "elementalist") {
      const maxMp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
      attacker.mp = Math.min(maxMp, (attacker.mp || 0) + 5);
    }
    if (attacker.charKey === "guardian" && finalMeta.wasLight && (attacker.invincibleTimer || 0) <= 0) {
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
    if (attacker.charKey === "hammer" && finalMeta.wasSmash) {
      const isCritNow = Boolean(
        finalMeta.wasCrit ||
        attacker.critActive ||
        (typeof isHammerCritState === "function" && isHammerCritState(attacker, performance.now()))
      );
      if (isCritNow) {
        const bonusDmg = typeof HAMMER_CRIT_BONUS_DMG !== "undefined" ? HAMMER_CRIT_BONUS_DMG : 40;
        finalDmg = (finalDmg || 0) + bonusDmg;
        finalBasePower = Math.max(finalBasePower || 0, 15.5);
        finalMeta.wasCrit = true;
        finalMeta.pierceGuard = true;
      }
      if (typeof handleHammerHitProgress === "function") {
        handleHammerHitProgress(attacker, isCritNow);
      }
      if (attacker.role === myRole && !isPracticeMode && typeof sendMyState === "function") {
        sendMyState(attacker, true);
      }
    }
  }

  if (typeof addUltimateGauge === "function" && !isUltimatesDisabled()) {
    addUltimateGauge(target, Math.max(6, (finalDmg || 8) * 1.8));
  }

  if (target.shielding && !finalMeta.pierceGuard) {
    target.shieldHp = Math.max(0, (target.shieldHp || 100) - (finalDmg || 8) * 1.6);
    if (target.shieldHp <= 0 && typeof triggerBurnout === "function") {
      triggerBurnout(target);
    }
    if (typeof spawnHitSpark === "function") {
      spawnHitSpark(target.x + target.w * 0.5, target.y + target.h * 0.5, "#38bdf8", 8);
    }
    return;
  }

  if (target.frozen && !finalMeta.wasLight && effect !== "freeze") {
    finalBasePower = (finalBasePower || 8) * 1.25;
  }

  if (target.charKey === "hammer" && typeof handleHammerIncomingHit === "function") {
    handleHammerIncomingHit(target, !!finalMeta.wasSmash, !!finalMeta.wasLight, performance.now());
  }

  target.percent = Math.min(999, (target.percent || 0) + (finalDmg || 8));

  if (effect === "freeze") {
    target.frozen = true;
    target.stun = Math.max(target.stun || 0, 55);
    target.smashCharging = false;
    target.smashPendingStop = false;
  } else if (effect === "trap_stun_2s") {
    target.stun = Math.max(target.stun || 0, 120);
    target.smashCharging = false;
    target.smashPendingStop = false;
  } else if (effect === "burn") {
    burnDebuffs.push({
      targetRole,
      dmgPerTick: 4,
      ticksLeft: 3,
      tickTimer: 0
    });
  } else if ((finalBasePower || 0) > 0) {
    target.stun = Math.max(target.stun || 0, 14);
  }

  const dir = hitDir >= 0 ? 1 : -1;
  if ((finalBasePower || 0) > 0) {
    target.smashCharging = false;
    target.smashPendingStop = false;
    target.smashChargeRatio = 0;
    target.knockbackLockFrames = 10;

    const scale = 1 + (target.percent || 0) / 65;
    const power = (finalBasePower || 0) * scale * 0.9;
    const isHorizontal = finalMeta.isHorizontal !== false;

    if (isHorizontal) {
      target.vx = dir * Math.max(7.5, power * 1.25);
      target.vy = -Math.max(1.8, Math.min(7.5, power * 0.25));
    } else {
      target.vx = dir * Math.max(3.5, power * 0.5);
      target.vy = -Math.max(4.5, power * (upAngleMult || 0.75));
    }
    target.onGround = false;
  }

  if (typeof spawnHitSpark === "function") {
    spawnHitSpark(target.x + target.w * 0.5, target.y + target.h * 0.5, finalMeta.wasCrit ? "#fb923c" : "#facc15", finalMeta.wasCrit ? 16 : 10);
  }

  if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
    safeWsSend({
      type: "hit",
      attackerRole,
      targetRole,
      dmg: finalDmg,
      basePower: finalBasePower,
      hitDir: dir,
      effect,
      upAngleMult,
      meta: finalMeta
    });
  }
};

function buildSmashWsUrl(roomName) {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const encodedRoom = encodeURIComponent(roomName || "lobby");

  const parts = (location.pathname || "/").split("/").filter(Boolean);
  const contextRoot = parts.length > 0 ? `/${parts[0]}` : "";

  return `${protocol}//${location.host}${contextRoot}/smash-ws?room=${encodedRoom}`;
}

function getAuthApiUrl() {
  const parts = (location.pathname || "/").split("/").filter(Boolean);
  const contextRoot = parts.length > 0 ? `/${parts[0]}` : "";
  return `${contextRoot}/api/auth`;
}

function mountAuthGateScreen() {
  const hostContainer = nameGateOverlayEl
    ? (nameGateOverlayEl.querySelector(".name-gate-card, .gate-card, .modal-card") || nameGateOverlayEl)
    : null;
  if (!hostContainer) return;

  if (!document.getElementById("gate-auth-style")) {
    const styleEl = document.createElement("style");
    styleEl.id = "gate-auth-style";
    styleEl.textContent = `
      #gate-auth-box {
        width: 100%;
        max-width: 380px;
        margin: 0 auto;
        padding: 24px 22px;
        border-radius: 16px;
        background: rgba(15, 23, 42, 0.96);
        border: 1px solid rgba(148, 163, 184, 0.28);
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
        color: #f8fafc;
        box-sizing: border-box;
        text-align: left;
      }
      #gate-auth-box .gate-auth-brand {
        text-align: center;
        font-size: 20px;
        font-weight: 800;
        letter-spacing: 0.04em;
        margin-bottom: 6px;
        color: #7dd3fc;
      }
      #gate-auth-box .gate-auth-sub {
        text-align: center;
        font-size: 12px;
        color: #94a3b8;
        margin-bottom: 16px;
      }
      #gate-auth-box .gate-auth-tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        margin-bottom: 14px;
      }
      #gate-auth-box .gate-tab-btn {
        padding: 9px 10px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: rgba(30, 41, 59, 0.75);
        color: #cbd5e1;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
      }
      #gate-auth-box .gate-tab-btn.active {
        background: linear-gradient(135deg, #3b82f6, #6366f1);
        color: #ffffff;
        border-color: transparent;
      }
      #gate-auth-box .gate-field {
        margin-bottom: 12px;
      }
      #gate-auth-box label {
        display: block;
        font-size: 12px;
        color: #cbd5e1;
        margin-bottom: 5px;
      }
      #gate-auth-box input {
        width: 100%;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(2, 6, 23, 0.85);
        color: #f8fafc;
        font-size: 14px;
        box-sizing: border-box;
      }
      #gate-auth-box .gate-submit-btn {
        width: 100%;
        padding: 11px 14px;
        border: none;
        border-radius: 10px;
        background: linear-gradient(135deg, #3b82f6, #6366f1);
        color: #ffffff;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
        margin-top: 4px;
      }
      #gate-auth-box .gate-submit-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      #gate-auth-box .gate-error {
        min-height: 18px;
        margin-top: 10px;
        font-size: 12px;
        color: #f87171;
        text-align: center;
      }
    `;
    document.head.appendChild(styleEl);
  }

  for (const child of Array.from(hostContainer.children)) {
    if (child.id !== "gate-auth-box") {
      child.style.display = "none";
    }
  }

  let box = document.getElementById("gate-auth-box");
  if (!box) {
    box = document.createElement("div");
    box.id = "gate-auth-box";
    box.innerHTML = `
      <div class="gate-auth-brand">SMASH ARENA</div>
      <div class="gate-auth-sub">アカウントを作成またはログインして入室してください</div>
      <div class="gate-auth-tabs">
        <button type="button" class="gate-tab-btn active" id="gate-tab-login">ログイン</button>
        <button type="button" class="gate-tab-btn" id="gate-tab-register">新規登録</button>
      </div>
      <div class="gate-field">
        <label for="gate-auth-username">ユーザー名</label>
        <input type="text" id="gate-auth-username" autocomplete="username" placeholder="ユーザー名を入力" maxlength="32" />
      </div>
      <div class="gate-field">
        <label for="gate-auth-password">パスワード</label>
        <input type="password" id="gate-auth-password" autocomplete="current-password" placeholder="パスワードを入力" />
      </div>
      <button type="button" class="gate-submit-btn" id="gate-auth-submit">ログイン</button>
      <div class="gate-error" id="gate-auth-error"></div>
    `;
    hostContainer.appendChild(box);
  }

  gateNameInputEl = null;
  gateEnterBtnEl = null;
}

function showAuthGateIfRequired() {
  mountAuthGateScreen();
  if (!nameGateOverlayEl) return;

  if (!loggedInUsername) {
    hasEnteredLobby = false;
    nameGateOverlayEl.classList.remove("hidden");
    nameGateOverlayEl.style.display = "flex";
    const userInput = document.getElementById("gate-auth-username");
    if (userInput && document.activeElement !== userInput) {
      setTimeout(() => {
        try { userInput.focus(); } catch (_) {}
      }, 20);
    }
  } else {
    nameGateOverlayEl.classList.add("hidden");
    nameGateOverlayEl.style.display = "none";
  }
  updatePassphraseUI();
  updateLoopUI();
}

function applyLoggedInAccount(username) {
  loggedInUsername = (username || "").trim().slice(0, 32);
  const badgeEl = document.getElementById("auth-status-badge");
  const logoutBtn = document.getElementById("auth-logout-btn");
  const openBtn = document.getElementById("open-auth-btn");

  if (loggedInUsername) {
    loadSavedRatingState();
    myName = sanitizePlayerName(loggedInUsername, myRole || 1);
    saveNicknameToStorage(myName);

    if (inlineNameInputEl) {
      inlineNameInputEl.value = myName;
      inlineNameInputEl.readOnly = true;
    }
    if (saveInlineNameBtnEl) saveInlineNameBtnEl.disabled = true;

    if (badgeEl) badgeEl.textContent = `ログイン中: ${loggedInUsername}`;
    if (logoutBtn) logoutBtn.classList.remove("hidden");
    if (openBtn) openBtn.textContent = "アカウント切替";

    const maxP = getMaxBattlePlayersCount();
    if (myRole >= 1 && myRole <= maxP && players[myRole]) {
      players[myRole].name = myName;
    }
    updateRatingBadge();
    fetchAndRenderRanking(20, true);
    syncMyRankedProfile();
    updateRankedQueueUI();

    showAuthGateIfRequired();
    enterArenaFromGate();
  } else {
    hasEnteredLobby = false;
    if (ws && ws.readyState <= WebSocket.OPEN) {
      try { ws.close(); } catch (_) {}
    }
    if (inlineNameInputEl) inlineNameInputEl.readOnly = false;
    if (saveInlineNameBtnEl) saveInlineNameBtnEl.disabled = false;
    if (badgeEl) badgeEl.textContent = "未ログイン（アカウント必須）";
    if (logoutBtn) logoutBtn.classList.add("hidden");
    if (openBtn) openBtn.textContent = "🔐 ログイン / 新規登録";

    if (authCheckedOnce) {
      showAuthGateIfRequired();
    }
  }
}

function bindAuthUiEvents() {
  mountAuthGateScreen();

  let mode = "login";
  const modal = document.getElementById("auth-modal");
  const titleEl = document.getElementById("auth-modal-title");
  const tabLogin = document.getElementById("auth-tab-login");
  const tabRegister = document.getElementById("auth-tab-register");
  const userInput = document.getElementById("auth-username-input");
  const passInput = document.getElementById("auth-password-input");
  const submitBtn = document.getElementById("auth-submit-btn");
  const closeBtn = document.getElementById("auth-close-btn");
  const errorEl = document.getElementById("auth-error-msg");
  const openBtn = document.getElementById("open-auth-btn");
  const logoutBtn = document.getElementById("auth-logout-btn");

  const gateTabLogin = document.getElementById("gate-tab-login");
  const gateTabRegister = document.getElementById("gate-tab-register");
  const gateUserInput = document.getElementById("gate-auth-username");
  const gatePassInput = document.getElementById("gate-auth-password");
  const gateSubmitBtn = document.getElementById("gate-auth-submit");
  const gateErrorEl = document.getElementById("gate-auth-error");

  function setAuthMode(nextMode) {
    mode = nextMode;
    if (errorEl) errorEl.textContent = "";
    if (gateErrorEl) gateErrorEl.textContent = "";
    if (titleEl) titleEl.textContent = mode === "register" ? "新規登録" : "ログイン";
    if (submitBtn) submitBtn.textContent = mode === "register" ? "登録してログイン" : "ログイン";
    if (gateSubmitBtn) gateSubmitBtn.textContent = mode === "register" ? "新規登録して入室" : "ログインして入室";
    if (gatePassInput) {
      gatePassInput.setAttribute("autocomplete", mode === "register" ? "new-password" : "current-password");
    }
    if (gateTabLogin) gateTabLogin.classList.toggle("active", mode === "login");
    if (gateTabRegister) gateTabRegister.classList.toggle("active", mode === "register");
  }

  async function submitAuthForm(targetMode, rawUsername, rawPassword, targetErrorEl, targetPassEl, onSuccessClose) {
    if (targetErrorEl) targetErrorEl.textContent = "";
    const username = (rawUsername || "").trim();
    const password = rawPassword || "";

    if (!username) {
      if (targetErrorEl) targetErrorEl.textContent = "ユーザー名を入力してください。";
      return;
    }
    if (!password) {
      if (targetErrorEl) targetErrorEl.textContent = "パスワードを入力してください。";
      return;
    }

    if (gateSubmitBtn) gateSubmitBtn.disabled = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const res = await fetch(getAuthApiUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: targetMode, username, password })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (targetErrorEl) {
          targetErrorEl.textContent = data.message || (targetMode === "register" ? "新規登録に失敗しました。" : "ログインに失敗しました。");
        }
        return;
      }
      if (targetPassEl) targetPassEl.value = "";
      if (typeof onSuccessClose === "function") onSuccessClose();
      applyLoggedInAccount(data.username || username);
    } catch (_) {
      if (targetErrorEl) targetErrorEl.textContent = "通信エラーが発生しました。";
    } finally {
      if (gateSubmitBtn) gateSubmitBtn.disabled = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  if (gateTabLogin) gateTabLogin.addEventListener("click", () => setAuthMode("login"));
  if (gateTabRegister) gateTabRegister.addEventListener("click", () => setAuthMode("register"));

  if (gateSubmitBtn) {
    gateSubmitBtn.addEventListener("click", () => {
      submitAuthForm(
        mode,
        gateUserInput ? gateUserInput.value : "",
        gatePassInput ? gatePassInput.value : "",
        gateErrorEl,
        gatePassInput,
        null
      );
    });
  }

  const handleGateEnterKey = (e) => {
    if (e.code === "Enter" || e.key === "Enter") {
      e.preventDefault();
      submitAuthForm(
        mode,
        gateUserInput ? gateUserInput.value : "",
        gatePassInput ? gatePassInput.value : "",
        gateErrorEl,
        gatePassInput,
        null
      );
    }
  };
  if (gateUserInput) gateUserInput.addEventListener("keydown", handleGateEnterKey);
  if (gatePassInput) gatePassInput.addEventListener("keydown", handleGateEnterKey);

  if (openBtn) {
    openBtn.addEventListener("click", () => {
      if (!loggedInUsername) {
        setAuthMode("login");
        showAuthGateIfRequired();
        return;
      }
      if (modal) {
        setAuthMode("login");
        modal.classList.remove("hidden");
        if (userInput) userInput.focus();
      }
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener("click", () => {
      modal.classList.add("hidden");
      if (errorEl) errorEl.textContent = "";
    });
  }

  if (tabLogin) tabLogin.addEventListener("click", () => setAuthMode("login"));
  if (tabRegister) tabRegister.addEventListener("click", () => setAuthMode("register"));

  if (submitBtn) {
    submitBtn.addEventListener("click", () => {
      submitAuthForm(
        mode,
        userInput ? userInput.value : "",
        passInput ? passInput.value : "",
        errorEl,
        passInput,
        () => {
          if (modal) modal.classList.add("hidden");
        }
      );
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      try {
        await fetch(getAuthApiUrl(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "logout" })
        });
      } catch (_) {}
      setAuthMode("login");
      applyLoggedInAccount("");
    });
  }

  setAuthMode("login");
  showAuthGateIfRequired();

  fetch(getAuthApiUrl())
    .then(r => r.json())
    .then(data => {
      authCheckedOnce = true;
      if (data && data.loggedIn && data.username) {
        applyLoggedInAccount(data.username);
      } else {
        applyLoggedInAccount("");
      }
    })
    .catch(() => {
      authCheckedOnce = true;
      applyLoggedInAccount("");
    });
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
    rating: globalThis.myRating,
    title: globalThis.equippedTitle,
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
    rating: globalThis.myRating,
    title: globalThis.equippedTitle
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
  if (isPracticeMode || myRole <= 0 || !cl) return;
  safeWsSend({
    type: "clone_sync",
    role: myRole,
    clone: cl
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
  const maxP = getMaxBattlePlayersCount();
  if (!Number.isInteger(roleNum) || roleNum < 1 || roleNum > maxP || roleNum === myRole || !st) return;
  if (st.spectator || isRoleSpectating(roleNum)) return;
  const target = players[roleNum];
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

  switch (data.type) {
    case "role": {
      myRole = Number(data.role) || 0;
      isRoomFullBlocked = false;
      if (myRole > maxP) {
        spectatorRoles.add(myRole);
        isSpectator = true;
      } else if (myRole > 0 && isRankedRoom() && (!globalThis.activeRankedPair || !globalThis.activeRankedPair.a || !globalThis.activeRankedPair.b)) {
        isSpectator = true;
      }
      if (myRole >= 1 && myRole <= maxP && players[myRole]) {
        players[myRole].name = sanitizePlayerName(myName, myRole);
        players[myRole].color = sanitizeColorHex(myColor, myRole);
        players[myRole].charKey = selectedChar;
        players[myRole].spectator = isSpectator;
        players[myRole].rating = globalThis.myRating;
        players[myRole].title = globalThis.equippedTitle;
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
        if (r > maxP) spectatorRoles.add(r);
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
        const wasSpec = isRoleSpectating(leftRole) || leftRole > maxP;
        seenPeerRoles.delete(leftRole);
        readyRoles.delete(leftRole);
        spectatorRoles.delete(leftRole);
        activeRoles = activeRoles.filter(r => r !== leftRole);
        delete globalThis.rankedQueueEntries[leftRole];
        if (leftRole >= 1 && leftRole <= maxP && players[leftRole]) {
          players[leftRole].active = false;
          players[leftRole].spectator = false;
          players[leftRole].stocks = 0;
        }
        if (!wasSpec && phase === "playing" && (matchStartedAt <= 0 || performance.now() - matchStartedAt >= 1500)) {
          if (isRankedRoom() && globalThis.activeRankedPair && !gameOverSent) {
            const pairRoles = [Number(globalThis.activeRankedPair.a), Number(globalThis.activeRankedPair.b)].filter(Boolean);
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
      if (r >= 1 && r <= maxP && players[r]) {
        seenPeerRoles.add(r);
        if (typeof data.name === "string") players[r].name = sanitizePlayerName(data.name, r);
        if (typeof data.color === "string") players[r].color = sanitizeColorHex(data.color, r);
        if (typeof data.rating === "number") players[r].rating = data.rating;
        if (typeof data.title === "string") players[r].title = data.title;
        if (typeof data.charKey === "string") {
          players[r].charKey = data.charKey;
          players[r].jumps = getMaxJumpsForPlayer(players[r]);
        }
      }
      if (r > 0) {
        const prev = globalThis.rankedRosterProfiles[r] || {};
        globalThis.rankedRosterProfiles[r] = {
          role: r,
          name: typeof data.name === "string" ? sanitizePlayerName(data.name, r) : (prev.name || `Player${r}`),
          rating: typeof data.rating === "number" ? data.rating : (prev.rating || DEFAULT_RATING),
          title: typeof data.title === "string" ? data.title : (prev.title || "rookie")
        };
      }
      if (data.type === "hello" && myRole > 0) {
        sendProfileSync();
        if (isRankedRoom() && globalThis.isInRankedQueue) {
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
      if (r >= 1 && r <= maxP && players[r] && typeof data.charKey === "string") {
        players[r].charKey = data.charKey;
        players[r].jumps = getMaxJumpsForPlayer(players[r]);
      }
      break;
    }

    case "mode_switch": {
      const r = Number(data.role);
      if (r > 0 && r !== myRole && typeof data.mode === "string") {
        const cKey = typeof data.charKey === "string"
          ? data.charKey
          : ((r >= 1 && r <= maxP && players[r]) ? players[r].charKey : "elementalist");
        if (r >= 1 && r <= maxP && players[r]) {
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
        if (data.phase === "countdown" && phase !== "playing") {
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
      if (r > 0 && !isRoleSpectating(r) && data.clone) {
        clones[r] = data.clone;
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
        }
      }
      break;
    }

    case "hit": {
      const targetRole = Number(data.targetRole);
      if (targetRole === myRole && !isSpectator && !isRoleSpectating(myRole)) {
        const me = players[myRole];
        if (me && me.active && !me.spectator && (me.stocks || 0) > 0 && (me.invincibleTimer || 0) <= 0) {
          if (me.shielding && !(data.meta && data.meta.pierceGuard)) {
            me.shieldHp = Math.max(0, (me.shieldHp || 100) - (data.dmg || 8) * 1.6);
            if (me.shieldHp <= 0 && typeof triggerBurnout === "function") triggerBurnout(me);
          } else {
            if (me.charKey === "hammer" && typeof handleHammerIncomingHit === "function") {
              handleHammerIncomingHit(
                me,
                Boolean(data.meta && data.meta.wasSmash),
                Boolean(data.meta && data.meta.wasLight),
                performance.now()
              );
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

              const scale = 1 + (me.percent || 0) / 65;
              const power = (data.basePower || 0) * scale * 0.9;
              const isHorizontal = !(data.meta && data.meta.isHorizontal === false);
              if (isHorizontal) {
                me.vx = dir * Math.max(7.5, power * 1.25);
                me.vy = -Math.max(1.8, Math.min(7.5, power * 0.25));
              } else {
                me.vx = dir * Math.max(3.5, power * 0.5);
                me.vy = -Math.max(4.5, power * (data.upAngleMult || 0.75));
              }
              me.onGround = false;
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
      if (data.info && phase === "playing" && !gameOverSent) {
        gameOverSent = true;
        finishGame(data.info);
      }
      break;
    }

    case "ranked_updated": {
      const curName = loggedInUsername || sanitizePlayerName(myName, myRole || 1);
      const isWinnerMe = (curName && data.winnerName === curName) || (myRole > 0 && Number(data.winnerRole) === myRole);
      const isLoserMe = !isWinnerMe && ((curName && data.loserName === curName) || (myRole > 0 && Number(data.loserRole) === myRole));

      if (isWinnerMe && typeof data.winnerRating === "number") {
        globalThis.myRating = data.winnerRating;
        globalThis.myPeakRating = Math.max(globalThis.myPeakRating, globalThis.myRating);
        if (typeof data.winnerWins === "number") globalThis.myStats.wins = data.winnerWins;
        saveRatingAndTitles();
        updateRatingBadge();
      } else if (isLoserMe && typeof data.loserRating === "number") {
        globalThis.myRating = data.loserRating;
        if (typeof data.loserLosses === "number") globalThis.myStats.losses = data.loserLosses;
        saveRatingAndTitles();
        updateRatingBadge();
      }

      if (winnerInfo && winnerInfo.rankedResult) {
        if (isWinnerMe && typeof data.winnerDelta === "number") {
          winnerInfo.rankedResult.delta = data.winnerDelta;
          winnerInfo.rankedResult.rating = globalThis.myRating;
        } else if (isLoserMe && typeof data.loserDelta === "number") {
          winnerInfo.rankedResult.delta = data.loserDelta;
          winnerInfo.rankedResult.rating = globalThis.myRating;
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
          delete globalThis.rankedQueueEntries[r];
        } else {
          globalThis.rankedQueueEntries[r] = data.entry;
          globalThis.rankedRosterProfiles[r] = {
            role: r,
            name: sanitizePlayerName(data.entry.name, r),
            rating: Number(data.entry.rating) || DEFAULT_RATING,
            title: data.entry.title || "rookie"
          };
        }
        updateRankedQueueUI();
        attemptNearestRatingMatch();
      }
      break;
    }

    case "ranked_matched": {
      if (data.pair) {
        const a = Number(data.pair.a);
        const b = Number(data.pair.b);
        if (myRole === a && b > 0) globalThis.lastRankedOpponentRole = b;
        else if (myRole === b && a > 0) globalThis.lastRankedOpponentRole = a;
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

if (typeof connectToPassphrase !== "function") {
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
      globalThis.isInRankedQueue = false;
      globalThis.activeRankedPair = null;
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
        try { ws.close(); } catch (_) {}
      }
      const nextWs = new WebSocket(wsUrl);
      nextWs.addEventListener("open", () => {
        sendHelloPacket();
      });
      nextWs.addEventListener("message", (ev) => {
        try {
          const data = JSON.parse(ev.data);
          handleServerSocketMessage(data);
        } catch (_) {}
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
}

function getVisibleDisappearingPlatforms(st) {
  if (!st || !Array.isArray(st.disappearingPlatforms)) return [];
  return st.disappearingPlatforms.filter(dp => {
    if (typeof dp.visible === "boolean") return dp.visible;
    const cycle = dp.cycleSec || 6.0;
    const activeSec = dp.activeSec || 3.6;
    const offset = dp.phaseOffsetSec || 0;
    const t = ((stageElapsedSec + offset) % cycle + cycle) % cycle;
    return t < activeSec;
  });
}

function createPlayer(role, isBot = false) {
  const spawnX = role === 1 ? 340 : 680;
  return {
    role,
    isBot,
    name: isBot ? `CPU Lv.${botLevel}` : `Player${role}`,
    color: sanitizeColorHex(SAFE_PLAYER_COLORS[role], role),
    rating: DEFAULT_RATING,
    title: "rookie",
    active: false,
    spectator: false,
    x: spawnX, y: 120, w: 30, h: 38,
    vx: 0, vy: 0, facing: role === 1 ? 1 : -1,
    jumps: 2, onGround: false, onIce: false,
    percent: 0, stocks: typeof MAX_STOCK !== "undefined" ? MAX_STOCK : 3,
    atkTimer: 0, cooldown: 0, atkType: null, atkDir: "side", hasHit: false,
    smashCharging: false, smashChargeStart: 0, smashChargeRatio: 0, smashPendingStop: false,
    knockbackLockFrames: 0,
    enhanceLevel: 0, enhanceCooldownUntil: 0, hammerCharge: 0, critReady: false, critActive: false,
    critStartedAt: 0, critLightHitsAfterExpiry: 0,
    guardianHits: 0, invincibleTimer: 0,
    hasClone: false, summonCooldownUntil: 0, mp: typeof MAX_MP !== "undefined" ? MAX_MP : 100,
    magicMode: "fire", trapMode: "explosion", trapCooldownUntil: 0, lastTrapAt: 0,
    frozen: false, stun: 0, charKey: "fighter",
    shielding: false, shieldHp: typeof MAX_SHIELD !== "undefined" ? MAX_SHIELD : 100, burnedOut: false, ultGauge: 0,
    warpCooldownFrames: 0, hazardCooldownFrames: 0
  };
}

const players = {
  1: createPlayer(1, false),
  2: createPlayer(2, false),
  3: createPlayer(3, false),
  4: createPlayer(4, false)
};

function getMaxJumpsForPlayer(p) {
  const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[p.charKey]) ? CHAR_SPECS[p.charKey] : { maxJumps: 2 };
  let j = spec.maxJumps || 2;
  if (p.charKey === "enhancer" && p.enhanceLevel > 0 && typeof ENHANCE_LEVELS !== "undefined" && Array.isArray(ENHANCE_LEVELS)) {
    j += ENHANCE_LEVELS[Math.min(p.enhanceLevel, ENHANCE_LEVELS.length - 1)].bonusJumps || 0;
  }
  return j;
}

function resetSinglePlayer(p, role) {
  const isBot = !!(p && p.isBot);
  const keepName = isBot
    ? `CPU Lv.${botLevel}`
    : ((role === myRole) ? sanitizePlayerName(myName, role) : sanitizePlayerName(p ? p.name : "", role));
  const keepColor = (role === myRole && !isBot) ? sanitizeColorHex(myColor, role) : sanitizeColorHex(p ? p.color : "", role);
  const keepRating = (role === myRole && !isBot) ? globalThis.myRating : (p && p.rating ? p.rating : DEFAULT_RATING);
  const keepTitle = (role === myRole && !isBot) ? globalThis.equippedTitle : (p && p.title ? p.title : "rookie");
  const keepChar = (role === myRole && !isBot) ? selectedChar : (role === 2 && isBot ? botCharKey : (p && p.charKey ? p.charKey : "fighter"));
  const keepActive = p ? p.active : false;
  const keepSpec = p ? !!p.spectator : false;
  const fresh = createPlayer(role, isBot);
  fresh.name = keepName;
  fresh.color = keepColor;
  fresh.rating = keepRating;
  fresh.title = keepTitle;
  fresh.charKey = keepChar;
  fresh.active = keepActive;
  fresh.spectator = keepSpec;
  fresh.jumps = getMaxJumpsForPlayer(fresh);
  fresh.mp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
  fresh.ultGauge = 0;
  players[role] = fresh;
}

function resetPlayersForNewMatch() {
  const maxP = getMaxBattlePlayersCount();
  for (let r = 1; r <= maxP; r++) {
    resetSinglePlayer(players[r], r);
  }
  projectiles = []; beams = []; ringEffects = []; burnDebuffs = []; clones = {}; traps = []; trapEffects = []; ultEffects = []; hitSparks = [];
  winnerInfo = null;
  gameOverSent = false;
}

function positionPlayersAtSpawn() {
  const st = getCurrentStage();
  const cw = (typeof canvas !== "undefined" && canvas && canvas.width) ? canvas.width : 1080;
  const fallbackSpawns = [
    { x: Math.round(cw * 0.24), y: 120, facing: 1 },
    { x: Math.round(cw * 0.72), y: 120, facing: -1 },
    { x: Math.round(cw * 0.40), y: 120, facing: 1 },
    { x: Math.round(cw * 0.58), y: 120, facing: -1 }
  ];
  const spawns = Array.isArray(st?.spawns) && st.spawns.length > 0
    ? st.spawns
    : (st?.spawns && typeof st.spawns === "object"
        ? [st.spawns[1], st.spawns[2], st.spawns[3], st.spawns[4]].filter(Boolean)
        : fallbackSpawns);
  const participants = getParticipantRoles();
  const maxStock = typeof MAX_STOCK !== "undefined" ? MAX_STOCK : 3;
  participants.forEach((r, idx) => {
    const p = players[r];
    if (!p) return;
    const rawSp = (st?.spawns && !Array.isArray(st.spawns) && st.spawns[r])
      ? st.spawns[r]
      : spawns[idx % spawns.length];
    const fb = fallbackSpawns[(r - 1) % fallbackSpawns.length] || fallbackSpawns[idx % fallbackSpawns.length];
    const sp = (rawSp && typeof rawSp.x === "number" && typeof rawSp.y === "number")
      ? rawSp
      : fb;
    p.x = sp.x;
    p.y = sp.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = (rawSp && rawSp.facing) ? rawSp.facing : fb.facing;
    p.jumps = getMaxJumpsForPlayer(p);
    p.onGround = false;
    p.percent = 0;
    p.stocks = maxStock;
    p.ultGauge = 0;
    p.active = true;
    p.spectator = false;
  });
}

function getParticipantRoles() {
  if (isPracticeMode) return [1, 2];
  if (isRankedRoom()) {
    if (globalThis.activeRankedPair && globalThis.activeRankedPair.a && globalThis.activeRankedPair.b) {
      const a = Number(globalThis.activeRankedPair.a);
      const b = Number(globalThis.activeRankedPair.b);
      return [a, b].filter(r => isCombatSlotRole(r) && !spectatorRoles.has(r));
    }
    return [];
  }
  const maxP = getMaxBattlePlayersCount();
  return activeRoles.filter(r => isCombatSlotRole(r) && r <= maxP && !spectatorRoles.has(r));
}

function isRoleSpectating(role) {
  return isSpectatorRole(role);
}

function getRankedMatchRoles() {
  if (!isRankedRoom() || !globalThis.activeRankedPair) return [];
  return [Number(globalThis.activeRankedPair.a), Number(globalThis.activeRankedPair.b)].filter(r => isCombatSlotRole(r));
}

function isHost() {
  if (isPracticeMode || isPublicLobbyRoom() || isRankedRoom()) return false;
  if (isFixedHostLocked()) return myRole === 1;
  return activeRoles.length > 0 && activeRoles[0] === myRole;
}

function getHostRole() {
  if (isPracticeMode || isPublicLobbyRoom() || isRankedRoom()) return 0;
  if (isFixedHostLocked()) return 1;
  return activeRoles.length > 0 ? activeRoles[0] : 0;
}

function isHostPresentInList(list) {
  if (!Array.isArray(list) || list.length === 0) return false;
  if (isFixedHostLocked()) return list.includes(1);
  return true;
}

function pruneGhostRoles(list) {
  if (!Array.isArray(list)) return [];
  const cap = getRoomCapacity();
  return [...new Set(list.map(Number).filter(r => {
    if (!Number.isInteger(r) || r < 1 || r > cap) return false;
    if (ghostFilterActive && r !== myRole && !seenPeerRoles.has(r)) return false;
    return true;
  }))].sort((a, b) => a - b);
}

function getDisplayNameOfRole(role) {
  if (isPracticeMode && role === 2) return `CPU Lv.${botLevel}`;
  if (role === myRole && !isPracticeMode) return sanitizePlayerName(myName, role);
  const maxP = getMaxBattlePlayersCount();
  if (role >= 1 && role <= maxP && players[role] && players[role].name) {
    return sanitizePlayerName(players[role].name, role);
  }
  if (globalThis.rankedRosterProfiles[role] && globalThis.rankedRosterProfiles[role].name) {
    return sanitizePlayerName(globalThis.rankedRosterProfiles[role].name, role);
  }
  return `Player${role}`;
}

function getRatingOfRole(role) {
  if (role === myRole && !isPracticeMode) return globalThis.myRating;
  const maxP = getMaxBattlePlayersCount();
  if (role >= 1 && role <= maxP && players[role] && typeof players[role].rating === "number") {
    return players[role].rating;
  }
  if (globalThis.rankedRosterProfiles[role] && typeof globalThis.rankedRosterProfiles[role].rating === "number") {
    return globalThis.rankedRosterProfiles[role].rating;
  }
  return DEFAULT_RATING;
}

function getTitleOfRole(role) {
  if (role === myRole && !isPracticeMode) return globalThis.equippedTitle;
  const maxP = getMaxBattlePlayersCount();
  if (role >= 1 && role <= maxP && players[role] && typeof TITLE_CATALOG !== "undefined" && TITLE_CATALOG[players[role].title]) {
    return players[role].title;
  }
  if (globalThis.rankedRosterProfiles[role] && typeof TITLE_CATALOG !== "undefined" && TITLE_CATALOG[globalThis.rankedRosterProfiles[role].title]) {
    return globalThis.rankedRosterProfiles[role].title;
  }
  return "rookie";
}

function getColorOfRole(role) {
  if (role === myRole && !isPracticeMode) return sanitizeColorHex(myColor, role);
  const maxP = getMaxBattlePlayersCount();
  if (role >= 1 && role <= maxP && players[role] && players[role].color) {
    return sanitizeColorHex(players[role].color, role);
  }
  return sanitizeColorHex(SAFE_PLAYER_COLORS[role], role);
}

function ensureNonConflictingColor() {
  if (isPracticeMode || isPublicLobbyRoom() || myRole === 0 || isRoleSpectating(myRole)) return;
  const maxP = getMaxBattlePlayersCount();
  const taken = new Set();
  for (const r of activeRoles) {
    if (r !== myRole && r >= 1 && r <= maxP && !isRoleSpectating(r) && players[r] && players[r].color) {
      taken.add(sanitizeColorHex(players[r].color, r));
    }
  }
  if (taken.has(myColor)) {
    const candidate = SAFE_COLOR_CHOICES.find(c => !taken.has(c.hex));
    if (candidate) {
      myColor = candidate.hex;
      saveColorToStorage(myColor);
      if (players[myRole]) players[myRole].color = myColor;
      renderColorPalette();
    }
  }
}

function syncActivePlayersFromRoles() {
  const maxP = getMaxBattlePlayersCount();
  if (isPracticeMode) {
    players[1].active = true;
    players[1].spectator = false;
    players[1].isBot = false;
    players[2].active = true;
    players[2].spectator = false;
    players[2].isBot = true;
    players[2].name = `CPU Lv.${botLevel}`;
    players[2].charKey = botCharKey;
    players[2].jumps = getMaxJumpsForPlayer(players[2]);
    for (let r = 3; r <= maxP; r++) {
      if (players[r]) {
        players[r].active = false;
        players[r].spectator = false;
      }
    }
    return;
  }
  if (isPublicLobbyRoom() || entryBlockedByHost || isRoomFullBlocked) {
    for (let r = 1; r <= maxP; r++) {
      if (players[r]) {
        players[r].active = false;
        players[r].spectator = false;
      }
    }
    return;
  }
  const participants = getParticipantRoles();
  for (let r = 1; r <= maxP; r++) {
    const p = players[r];
    if (!p) continue;
    p.isBot = false;
    const isSpec = isRoleSpectating(r);
    p.spectator = isSpec;
    if (phase === "playing") {
      p.active = participants.includes(r) && !isSpec && (p.stocks || 0) > 0;
    } else {
      p.active = activeRoles.includes(r) && !isSpec;
    }
  }
}

function promoteSpectatorsToParticipants() {
  isSpectator = isRankedRoom();
  spectatorRoles = new Set([...spectatorRoles].filter(r => !isCombatSlotRole(r)));
  const maxP = getMaxBattlePlayersCount();
  for (let r = 1; r <= maxP; r++) {
    if (players[r]) players[r].spectator = false;
  }
}

function syncReadyRolesToActive() {
  readyRoles = new Set([...readyRoles].filter(r => activeRoles.includes(r) && isCombatSlotRole(r) && !isRoleSpectating(r)));
}

function clearTimers() {
  if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
  if (resultTimer) { clearInterval(resultTimer); resultTimer = null; }
}

function getCurrentChatStorageKey() {
  const roomKey = isPracticeMode
    ? "practice"
    : (currentPassphrase ? `room_${currentPassphrase}` : "lobby");
  return `${CHAT_HISTORY_STORAGE_PREFIX}${roomKey}`;
}

function loadSavedChatHistory(storageKey = getCurrentChatStorageKey()) {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveChatHistoryItem(msg, storageKey = getCurrentChatStorageKey()) {
  if (!msg) return;
  const text = String(msg.text || "").trim().slice(0, 80);
  if (!text) return;

  const entry = {
    sender: sanitizePlayerName(msg.sender || "Player", 1),
    color: sanitizeColorHex(msg.color || "#38bdf8", 1),
    title: (typeof TITLE_CATALOG !== "undefined" && TITLE_CATALOG[msg.title]) ? msg.title : null,
    text
  };

  try {
    const list = loadSavedChatHistory(storageKey);
    list.push(entry);
    while (list.length > 80) {
      list.shift();
    }
    sessionStorage.setItem(storageKey, JSON.stringify(list));
  } catch (_) {}
}

function clearChatMessages(clearStored = false) {
  if (clearStored) {
    try {
      sessionStorage.removeItem(getCurrentChatStorageKey());
    } catch (_) {}
  }
  if (!chatLogEl) return;
  chatLogEl.innerHTML = `<div class="chat-empty">コメントなし</div>`;
}

function renderChatMessageDom(msg) {
  if (!chatLogEl || !msg) return;
  const senderName = sanitizePlayerName(msg.sender || "Player", 1);
  const senderColor = sanitizeColorHex(msg.color || "#38bdf8", 1);
  const senderTitle = (typeof TITLE_CATALOG !== "undefined" && TITLE_CATALOG[msg.title]) ? msg.title : null;
  const text = String(msg.text || "").trim().slice(0, 80);
  if (!text) return;

  const emptyEl = chatLogEl.querySelector(".chat-empty");
  if (emptyEl) emptyEl.remove();

  const item = document.createElement("div");
  item.className = "chat-msg";

  if (senderTitle) {
    const tMeta = getTitleMeta(senderTitle);
    const badge = document.createElement("span");
    badge.className = "chat-title-badge";
    badge.textContent = tMeta.label;
    badge.style.color = tMeta.color;
    badge.style.borderColor = tMeta.border;
    badge.style.background = tMeta.bg;
    item.appendChild(badge);
  }

  const nameSpan = document.createElement("span");
  nameSpan.className = "chat-sender";
  nameSpan.textContent = `${senderName}: `;
  nameSpan.style.color = senderColor;

  const bodySpan = document.createElement("span");
  bodySpan.textContent = text;

  item.appendChild(nameSpan);
  item.appendChild(bodySpan);
  chatLogEl.appendChild(item);
  while (chatLogEl.children.length > 80) {
    chatLogEl.removeChild(chatLogEl.firstChild);
  }
  chatLogEl.scrollTop = chatLogEl.scrollHeight;
}

function restoreChatHistoryForCurrentRoom() {
  clearChatMessages(false);
  const history = loadSavedChatHistory();
  for (const item of history) {
    renderChatMessageDom(item);
  }
}

function pushChatMessage(msg, persist = true) {
  if (!msg) return;
  const text = String(msg.text || "").trim().slice(0, 80);
  if (!text) return;

  const normalized = {
    sender: sanitizePlayerName(msg.sender || "Player", 1),
    color: sanitizeColorHex(msg.color || "#38bdf8", 1),
    title: (typeof TITLE_CATALOG !== "undefined" && TITLE_CATALOG[msg.title]) ? msg.title : null,
    text
  };

  if (persist) {
    saveChatHistoryItem(normalized);
  }
  renderChatMessageDom(normalized);
}

function sendChatMessage() {
  if (!chatInputEl) return;
  const text = chatInputEl.value.trim().slice(0, 80);
  if (!text) return;

  const payload = {
    type: "chat",
    sender: sanitizePlayerName(myName, myRole || 1),
    color: sanitizeColorHex(myColor, myRole || 1),
    title: globalThis.equippedTitle,
    text
  };

  pushChatMessage(payload, true);

  if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
    safeWsSend(payload);
  }
  chatInputEl.value = "";
}

function getTeamOfRole(role) {
  if (gameMode !== "team2v2") return role;
  return (role === 1 || role === 3) ? "A" : "B";
}

function isSameTeam(roleA, roleB) {
  if (gameMode !== "team2v2") return false;
  return getTeamOfRole(roleA) === getTeamOfRole(roleB);
}

function addUltimateGauge(p, amount) {
  if (!p || isUltimatesDisabled()) return;
  const maxG = typeof ULTIMATE_MAX_GAUGE !== "undefined" ? ULTIMATE_MAX_GAUGE : 500;
  p.ultGauge = Math.min(maxG, Math.max(0, (p.ultGauge || 0) + amount));
}

function canUseStandardLight(p) {
  if (!p || p.stocks <= 0 || p.stun > 0 || p.frozen || p.burnedOut || p.shielding || p.smashCharging || p.smashPendingStop) return false;
  return p.cooldown <= 0 && p.atkTimer <= 0;
}

function canUseStandardSmash(p) {
  if (!p || p.stocks <= 0 || p.stun > 0 || p.frozen || p.burnedOut || p.shielding) return false;
  return p.cooldown <= 0 && p.atkTimer <= 0;
}

function executeAttackForEntity(actor, isSmash, chargeRatio = 0, dirInput = null, nowMs = performance.now()) {
  if (!actor) return;
  if (hasTraitOnKeyK(actor) && isSmash) {
    executeTraitForEntity(actor, nowMs);
    return;
  }

  const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS && (CHAR_SPECS[actor.charKey] || CHAR_SPECS.fighter))
    ? (CHAR_SPECS[actor.charKey] || CHAR_SPECS.fighter)
    : null;

  let atkDir = "side";
  if (!isSmash && dirInput === "up") {
    atkDir = "up";
  } else if (!isSmash && dirInput === "down") {
    atkDir = "down";
  } else if (!isSmash && (dirInput === "left" || dirInput === "right")) {
    actor.facing = dirInput === "right" ? 1 : -1;
    atkDir = "side";
  }

  const isHammerCrit = Boolean(
    actor.charKey === "hammer" &&
    isSmash &&
    typeof isHammerCritState === "function" &&
    isHammerCritState(actor, nowMs)
  );

  actor.atkDir = atkDir;
  actor.atkType = isSmash ? "smash" : "light";
  actor.atkTimer = isSmash ? 18 : 11;
  actor.cooldown = isSmash
    ? ((spec && spec.smashCooldown) || 24)
    : ((spec && spec.lightCooldown) || 13);
  actor.hasHit = false;
  actor.critActive = isHammerCrit;

  if (actor.charKey === "mage" && !isSmash && atkDir === "side") {
    const dir = actor.facing || 1;
    const beamObj = {
      ownerRole: actor.role,
      mode: "mage_laser",
      x: dir === 1 ? actor.x + actor.w : actor.x - 240,
      y: actor.y + 11,
      w: 240,
      h: 14,
      dir,
      hitRoles: [],
      hitCloneOwners: [],
      life: 12,
      maxLife: 12
    };
    beams.push(beamObj);
    if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
      safeWsSend({ type: "beam", beam: beamObj });
    }
  }

  if (actor.role === myRole && !isPracticeMode && typeof sendMyState === "function") {
    sendMyState(actor, true);
  }
}

function updateProjectilesAndBeams(dtScale) {
  const maxP = getMaxBattlePlayersCount();
  const cw = canvas ? canvas.width : 1080;

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    const prevX = pr.x;
    const prevY = pr.y;
    pr.x += pr.vx * dtScale;
    pr.y += (pr.vy || 0) * dtScale;
    pr.life -= dtScale;

    const blocked = typeof isBlockedByStageSegment === "function"
      ? isBlockedByStageSegment(prevX + pr.w * 0.5, prevY + pr.h * 0.5, pr.x + pr.w * 0.5, pr.y + pr.h * 0.5)
      : false;

    if (pr.life <= 0 || pr.x < -100 || pr.x > cw + 100 || blocked) {
      if (typeof spawnHitSpark === "function") {
        spawnHitSpark(pr.x + pr.w * 0.5, pr.y + pr.h * 0.5, pr.mode === "fire" ? "#fb923c" : "#7dd3fc", 6);
      }
      projectiles.splice(i, 1);
      continue;
    }

    let hitSomething = false;
    for (let r = 1; r <= maxP; r++) {
      if (r === pr.ownerRole || isSameTeam(pr.ownerRole, r) || isRoleSpectating(r)) continue;
      if (pr.hitRoles && pr.hitRoles.includes(r)) continue;
      const target = players[r];
      if (!target || !target.active || target.spectator || (target.stocks || 0) <= 0) continue;
      if (typeof rectsOverlap === "function" && rectsOverlap(pr, target)) {
        pr.hitRoles = pr.hitRoles || [];
        pr.hitRoles.push(r);
        sendHitFromActorToTarget(pr.ownerRole, r, pr.dmg, pr.basePower, pr.dir, pr.effect, pr.upAngleMult, {
          pierceGuard: !!pr.pierceGuard
        });
        hitSomething = true;
      }
    }

    if (!hitSomething && typeof checkHitEnemyClonesByBoxForActor === "function") {
      checkHitEnemyClonesByBoxForActor(pr.ownerRole, pr, pr.dmg, pr.basePower, pr.dir, pr.effect, pr.upAngleMult, pr.hitCloneOwners, null, null, true, {
        pierceGuard: !!pr.pierceGuard
      });
    }

    if (hitSomething) {
      projectiles.splice(i, 1);
    }
  }

  for (let i = beams.length - 1; i >= 0; i--) {
    const bm = beams[i];
    bm.life -= dtScale;
    if (bm.life <= 0) {
      beams.splice(i, 1);
      continue;
    }
    if (bm.mode === "heal") continue;

    const clipped = typeof getClippedBeamRect === "function" ? getClippedBeamRect(bm) : bm;
    let dmg = 10;
    let power = 9.5;
    let effect = null;
    let upMult = bm.upAngleMult !== undefined ? bm.upAngleMult : 0.62;
    const pierce = !!bm.pierceGuard;
    const wasUlt = bm.mode === "ult_beam" || !!bm.wasUlt;

    if (bm.mode === "ult_beam") {
      dmg = bm.dmg || 65;
      power = bm.basePower || 14.0;
    } else if (bm.mode === "fire") {
      dmg = 14;
      power = 10.5;
      effect = "burn";
    } else if (bm.mode === "ice") {
      dmg = 10;
      power = 6.5;
      effect = "freeze";
    }

    for (let r = 1; r <= maxP; r++) {
      if (r === bm.ownerRole || isSameTeam(bm.ownerRole, r) || isRoleSpectating(r)) continue;
      bm.hitRoles = bm.hitRoles || [];
      if (bm.hitRoles.includes(r)) continue;
      const target = players[r];
      if (!target || !target.active || target.spectator || (target.stocks || 0) <= 0) continue;
      if (typeof rectsOverlap === "function" && rectsOverlap(clipped, target)) {
        bm.hitRoles.push(r);
        sendHitFromActorToTarget(bm.ownerRole, r, dmg, power, bm.dir || 1, effect, upMult, {
          pierceGuard: pierce,
          wasUlt
        });
      }
    }

    if (typeof checkHitEnemyClonesByBoxForActor === "function") {
      checkHitEnemyClonesByBoxForActor(bm.ownerRole, clipped, dmg, power, bm.dir || 1, effect, upMult, bm.hitCloneOwners, null, null, true, {
        pierceGuard: pierce,
        wasUlt
      });
    }
  }

  for (let i = ringEffects.length - 1; i >= 0; i--) {
    const rg = ringEffects[i];
    rg.life -= dtScale;
    const maxLife = rg.maxLife || 24;
    const progress = 1 - Math.max(0, rg.life / maxLife);
    const curRadius = Math.max(12, (rg.maxRadius || 150) * progress);

    const canApplyRing = !isPublicLobbyRoom() && phase === "playing" && !(isPracticeMode && isPracticeStopped) &&
      ((rg.ownerRole === myRole && !isSpectator) || (isPracticeMode && rg.ownerRole === 2));

    if (canApplyRing) {
      rg.hasHitRoles = rg.hasHitRoles || [];
      for (let r = 1; r <= maxP; r++) {
        if (r === rg.ownerRole || isSameTeam(rg.ownerRole, r) || isRoleSpectating(r)) continue;
        if (rg.hasHitRoles.includes(r)) continue;
        const target = players[r];
        if (!target || !target.active || target.spectator || (target.stocks || 0) <= 0) continue;

        const closestX = Math.max(target.x, Math.min(rg.cx, target.x + target.w));
        const closestY = Math.max(target.y, Math.min(rg.cy, target.y + target.h));
        if (Math.hypot(closestX - rg.cx, closestY - rg.cy) <= curRadius) {
          rg.hasHitRoles.push(r);
          const hitDir = ((target.x + target.w * 0.5) >= rg.cx) ? 1 : -1;
          sendHitFromActorToTarget(
            rg.ownerRole,
            r,
            rg.dmg || 25,
            rg.basePower || 12.0,
            hitDir,
            null,
            0.72,
            { wasSmash: true, pierceGuard: true }
          );
        }
      }

      if (typeof checkHitEnemyClonesByBoxForActor === "function") {
        const ringBox = {
          x: rg.cx - curRadius,
          y: rg.cy - curRadius,
          w: curRadius * 2,
          h: curRadius * 2
        };
        checkHitEnemyClonesByBoxForActor(
          rg.ownerRole,
          ringBox,
          rg.dmg || 25,
          rg.basePower || 12.0,
          1,
          null,
          0.72,
          rg.hitCloneOwners || [],
          null,
          null,
          true,
          { wasSmash: true, pierceGuard: true }
        );
      }
    }

    if (rg.life <= 0) {
      ringEffects.splice(i, 1);
    }
  }
}

function updateBurnDebuffs(dtScale) {
  for (let i = burnDebuffs.length - 1; i >= 0; i--) {
    const b = burnDebuffs[i];
    b.tickTimer += dtScale;
    if (b.tickTimer >= 24) {
      b.tickTimer = 0;
      b.ticksLeft -= 1;
      if (b.targetRole === myRole && !isPracticeMode && !isRoleSpectating(myRole)) {
        const me = players[myRole];
        if (me && me.active && !me.spectator && !isSpectator && (me.invincibleTimer || 0) <= 0) {
          me.percent += b.dmgPerTick || 5;
          if (typeof sendMyState === "function") sendMyState(me, true);
        }
      } else if (isPracticeMode && b.targetRole === 2) {
        const bot = players[2];
        if (bot && bot.active && (bot.invincibleTimer || 0) <= 0) {
          bot.percent += b.dmgPerTick || 5;
        }
      }
      if (b.ticksLeft <= 0) {
        burnDebuffs.splice(i, 1);
      }
    }
  }
}

function updateClones(dtScale) {
  for (const ownerStr of Object.keys(clones)) {
    const ownerRole = Number(ownerStr);
    if (isRoleSpectating(ownerRole)) {
      delete clones[ownerRole];
      continue;
    }
    const cl = clones[ownerRole];
    if (!cl || !cl.active) continue;
    if (cl.stun > 0) cl.stun = Math.max(0, cl.stun - dtScale);
    if (cl.atkTimer > 0) {
      cl.atkTimer = Math.max(0, cl.atkTimer - dtScale);
      if (cl.atkTimer === 0) {
        cl.atkType = null;
        cl.atkDir = "side";
      }
    }
    if (ownerRole === myRole && !isPracticeMode) {
      const owner = players[ownerRole];
      if (owner) {
        const targetX = owner.x - (owner.facing || 1) * 44;
        const dx = targetX - cl.x;
        cl.x += Math.max(-4.5, Math.min(4.5, dx * 0.14)) * dtScale;
        cl.y += (owner.y - cl.y) * 0.14 * dtScale;
        cl.facing = owner.facing || 1;
      }
    }
  }
}

function getLiveParticipants() {
  return getParticipantRoles().filter(r => {
    if (!isCombatSlotRole(r) || isRoleSpectating(r)) return false;
    const p = players[r];
    return p && p.active && !p.spectator && (p.stocks || 0) > 0;
  });
}

function checkMatchEndCondition() {
  if (phase !== "playing" || gameOverSent) return;
  if (matchStartedAt > 0 && performance.now() - matchStartedAt < 1500) {
    return;
  }

  const participants = getParticipantRoles().filter(r => isCombatSlotRole(r) && !isRoleSpectating(r));
  if (participants.length < 2) {
    return;
  }

  const live = getLiveParticipants();
  if (live.length === 0) return;

  if (gameMode === "team2v2") {
    const teamsAlive = new Set(live.map(r => getTeamOfRole(r)));
    if (teamsAlive.size === 1) {
      const winnerTeam = [...teamsAlive][0];
      broadcastGameOver({ type: "team", winnerTeam });
    }
    return;
  }

  if (live.length === 1) {
    broadcastGameOver({ type: "player", winnerRole: live[0] });
  }
}

function broadcastGameOver(info) {
  if (gameOverSent) return;
  gameOverSent = true;
  if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
    safeWsSend(Object.assign({ type: "gameover", info }, info));
  }
  finishGame(info);
}

function finishGame(info) {
  clearTimers();
  phase = "gameover";
  const finalInfo = Object.assign({}, info);
  if (isRankedRoom() && !isPracticeMode) {
    const rr = applyRankedResultDelta(finalInfo);
    if (rr) finalInfo.rankedResult = rr;
  }
  winnerInfo = finalInfo;
  resultSecLeft = 4;
  updateLoopUI();

  resultTimer = setInterval(() => {
    resultSecLeft -= 1;
    if (resultSecLeft <= 0) {
      clearInterval(resultTimer);
      resultTimer = null;
      if (isPracticeMode) {
        startPracticeMode();
        return;
      }
      if (isRankedRoom()) {
        globalThis.activeRankedPair = null;
        isSpectator = true;
        phase = "map_select";
        resetPlayersForNewMatch();
        syncActivePlayersFromRoles();
        updateLoopUI();
        updateRankedQueueUI();
        return;
      }
      promoteSpectatorsToParticipants();
      phase = "map_select";
      readyRoles.clear();
      resetPlayersForNewMatch();
      syncActivePlayersFromRoles();
      updateLoopUI();
      if (isHost() && typeof sendLoopStateSync === "function") sendLoopStateSync();
    }
  }, 1000);
}

function startTenSecondCountdown() {
  clearTimers();
  phase = "countdown";
  countdownLeft = 3;
  updateLoopUI();
  countdownTimer = setInterval(() => {
    countdownLeft -= 1;
    updateLoopUI();
    if (countdownLeft <= 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
      beginActualMatch();
    }
  }, 1000);
}

function beginActualMatch() {
  clearTimers();
  restoreChatHistoryForCurrentRoom();
  isPracticeReady = false;
  isPracticeStopped = false;
  phase = "playing";
  matchStartedAt = performance.now();
  resetPlayersForNewMatch();
  syncActivePlayersFromRoles();
  positionPlayersAtSpawn();
  if (typeof initStageGimmicks === "function") {
    initStageGimmicks(getCurrentStage(), true);
  }

  const maxStock = typeof MAX_STOCK !== "undefined" ? MAX_STOCK : 3;
  for (const r of getParticipantRoles()) {
    const p = players[r];
    if (p && isCombatSlotRole(r) && !isRoleSpectating(r)) {
      p.active = true;
      p.spectator = false;
      p.stocks = maxStock;
    }
  }

  updateLoopUI();
  updatePassphraseUI();
  if (!isPracticeMode && myRole > 0 && !isSpectator && !isRoleSpectating(myRole)) {
    if (typeof sendMyState === "function") sendMyState(players[myRole], true);
    if (isHost() && typeof sendLoopStateSync === "function") sendLoopStateSync();
  }
}

function checkAllReadyAndStartCountdown() {
  if (isPublicLobbyRoom() || isRankedRoom() || entryBlockedByHost || isRoomFullBlocked) return;

  if (isPracticeMode) {
    if (isPracticeReady && (phase === "map_select" || phase === "char_select")) {
      startTenSecondCountdown();
    } else {
      updateLoopUI();
    }
    return;
  }

  syncReadyRolesToActive();
  const participants = activeRoles.filter(r => isCombatSlotRole(r) && !isRoleSpectating(r));
  const allReady = participants.length >= 2 && participants.every(r => readyRoles.has(r));
  if (allReady && (phase === "map_select" || phase === "char_select")) {
    startTenSecondCountdown();
    if (isHost() && typeof sendLoopStateSync === "function") sendLoopStateSync();
  } else {
    updateLoopUI();
  }
}

function startRankedPairMatch(pair) {
  if (!pair || !pair.a || !pair.b) return;
  const a = Number(pair.a);
  const b = Number(pair.b);
  if (!isCombatSlotRole(a) || !isCombatSlotRole(b) || a === b) return;
  clearTimers();
  globalThis.activeRankedPair = { a, b, stageKey: pair.stageKey || "battlefield" };
  globalThis.isInRankedQueue = false;
  globalThis.rankedQueuedSinceMs = 0;
  delete globalThis.rankedQueueEntries[a];
  delete globalThis.rankedQueueEntries[b];
  if (pair.stageKey && typeof STAGES !== "undefined" && STAGES[pair.stageKey]) {
    currentStageKey = pair.stageKey;
    if (stageSelectEl) stageSelectEl.value = currentStageKey;
  }
  gameMode = "ffa";
  if (modeSelectEl) modeSelectEl.value = "ffa";
  isSpectator = (myRole !== a && myRole !== b);
  beginActualMatch();
}

function setMode(nextMode, broadcast = true) {
  if (isRankedRoom()) nextMode = "ffa";
  if (nextMode !== "ffa" && nextMode !== "team2v2") return;
  gameMode = nextMode;
  if (modeSelectEl) modeSelectEl.value = gameMode;
  updateLoopUI();
  if (broadcast && !isPracticeMode && !isPublicLobbyRoom() && !isRankedRoom() && ws && ws.readyState === WebSocket.OPEN && myRole !== 0) {
    safeWsSend({ type: "mode", mode: gameMode });
  }
}

function setStage(nextStageKey, broadcast = true) {
  if (typeof STAGES === "undefined" || !STAGES[nextStageKey]) return;
  if (isRankedRoom() && !RANKED_STAGE_KEYS.includes(nextStageKey)) return;
  currentStageKey = nextStageKey;
  if (stageSelectEl) stageSelectEl.value = currentStageKey;
  stageElapsedSec = 0;
  if (typeof initStageGimmicks === "function") {
    initStageGimmicks(getCurrentStage(), true);
  }
  if (phase !== "playing") {
    positionPlayersAtSpawn();
  }
  updateLoopUI();
  if (broadcast && !isPracticeMode && !isPublicLobbyRoom() && !isRankedRoom() && ws && ws.readyState === WebSocket.OPEN && myRole !== 0) {
    safeWsSend({ type: "stage", stageKey: currentStageKey });
  }
}

function updatePassphraseUI() {
  const activeSession = hasEnteredLobby && Boolean(loggedInUsername);

  if (chatSidebarEl) {
    chatSidebarEl.classList.toggle("hidden", !activeSession);
  }
  if (chatSidebarSubEl) {
    if (isPracticeMode) chatSidebarSubEl.textContent = "練習場";
    else if (isRankedRoom()) chatSidebarSubEl.textContent = "レート戦";
    else if (isPublicLobbyRoom()) chatSidebarSubEl.textContent = "公開ロビー";
    else chatSidebarSubEl.textContent = currentPassphrase || "ルーム";
  }

  if (rankedQueueRowEl) {
    rankedQueueRowEl.classList.toggle("hidden", !activeSession || !isRankedRoom());
  }
  if (practiceControlRowEl) {
    practiceControlRowEl.classList.toggle("hidden", !activeSession || !isPracticeMode);
  }
  if (practiceBotRowEl) {
    practiceBotRowEl.classList.toggle("hidden", !activeSession || !isPracticeMode);
  }
  if (practiceStopBtnEl) {
    practiceStopBtnEl.textContent = isPracticeStopped ? "⏸ ストップ中" : "⏸ ストップ";
  }
  if (practiceStartResumeBtnEl) {
    if (phase === "playing") {
      practiceStartResumeBtnEl.textContent = isPracticeStopped ? "▶ 再開" : "▶ 実行中";
    } else if (phase === "countdown") {
      practiceStartResumeBtnEl.textContent = "▶ カウント中";
    } else {
      practiceStartResumeBtnEl.textContent = "▶ スタート";
    }
  }
  updateRankedQueueUI();
}

function updateLoopUI() {
  const showBattleControls = hasEnteredLobby && Boolean(loggedInUsername) && !isPublicLobbyRoom() && !entryBlockedByHost && !isRoomFullBlocked;
  const locked = isFixedHostLocked();

  if (colorRowEl) {
    colorRowEl.classList.toggle("hidden", !showBattleControls);
  }
  if (mapStepRowEl) {
    mapStepRowEl.classList.toggle("hidden", !showBattleControls || phase !== "map_select");
  }
  if (charStepRowEl) {
    charStepRowEl.classList.toggle("hidden", !showBattleControls || phase !== "char_select");
  }

  if (hostLockBtnEl) {
    hostLockBtnEl.textContent = locked ? "🔒 固定ホスト" : "🔓 固定ホスト";
    hostLockBtnEl.classList.toggle("ready-active", locked);
  }

  const canChangeSettings = isPracticeMode || (!isRankedRoom() && (isHost() || phase === "map_select" || phase === "char_select"));
  if (stageSelectEl) stageSelectEl.disabled = !canChangeSettings || phase === "playing" || phase === "countdown";
  if (modeSelectEl) modeSelectEl.disabled = isRankedRoom() || !canChangeSettings || phase === "playing" || phase === "countdown";

  const isReady = isPracticeMode ? isPracticeReady : (myRole > 0 && readyRoles.has(myRole));
  if (readyToggleBtnEl) {
    readyToggleBtnEl.disabled = phase === "playing" || phase === "countdown" || isSpectator || isRoleSpectating(myRole) || (!isPracticeMode && myRole === 0);
    readyToggleBtnEl.classList.toggle("ready-active", isReady);
    readyToggleBtnEl.textContent = isReady ? "✔ 完了済み" : "✅ 完了";
  }

  if (readySummaryEl) {
    if (isPracticeMode) {
      readySummaryEl.textContent = isPracticeReady ? "1/1" : "0/1";
    } else {
      const readyCount = [...readyRoles].filter(r => isCombatSlotRole(r) && !isRoleSpectating(r)).length;
      const partCount = activeRoles.filter(r => isCombatSlotRole(r) && !isRoleSpectating(r)).length;
      readySummaryEl.textContent = `${readyCount}/${partCount}`;
    }
  }
}

function startPracticeMode() {
  if (!loggedInUsername) {
    showAuthGateIfRequired();
    return;
  }
  clearTimers();
  isPracticeMode = true;
  isPracticeStopped = false;
  isPracticeReady = false;
  globalThis.isInRankedQueue = false;
  globalThis.rankedQueuedSinceMs = 0;
  globalThis.activeRankedPair = null;
  entryBlockedByHost = false;
  isRoomFullBlocked = false;
  isSpectator = false;
  myRole = 1;
  activeRoles = [1, 2];
  readyRoles.clear();
  spectatorRoles.clear();
  phase = "map_select";
  restoreChatHistoryForCurrentRoom();
  resetPlayersForNewMatch();
  syncActivePlayersFromRoles();
  positionPlayersAtSpawn();
  if (typeof initStageGimmicks === "function") {
    initStageGimmicks(getCurrentStage(), true);
  }
  if (typeof resetBotAiState === "function") resetBotAiState();
  updatePassphraseUI();
  updateLoopUI();
}

function stopPracticeMode() {
  if (!isPracticeMode) return;
  isPracticeStopped = true;
  updatePassphraseUI();
}

function startOrResumePracticeMode() {
  if (!isPracticeMode) return;
  if (phase === "map_select") {
    phase = "char_select";
    isPracticeReady = false;
    updateLoopUI();
    updatePassphraseUI();
  } else if (phase === "char_select") {
    isPracticeReady = true;
    checkAllReadyAndStartCountdown();
  } else if (phase === "playing") {
    isPracticeStopped = false;
    updatePassphraseUI();
  }
}

function resetPracticeMatch() {
  if (!isPracticeMode) return;
  startPracticeMode();
}

function enterLobbyMode() {
  if (!loggedInUsername) {
    showAuthGateIfRequired();
    return;
  }
  isPracticeMode = false;
  isPracticeStopped = false;
  isPracticeReady = false;
  globalThis.isInRankedQueue = false;
  globalThis.rankedQueuedSinceMs = 0;
  globalThis.activeRankedPair = null;
  if (typeof connectToPassphrase === "function") connectToPassphrase("", true);
}

function enterRankedMode() {
  if (!loggedInUsername) {
    showAuthGateIfRequired();
    return;
  }
  isPracticeMode = false;
  isPracticeStopped = false;
  isPracticeReady = false;
  if (typeof connectToPassphrase === "function") connectToPassphrase(RANKED_ROOM_ID, false);
}

function isEntityOutOfBlastZone(ent) {
  if (!ent) return false;
  if (typeof isOutOfBlastZone === "function" && isOutOfBlastZone(ent)) {
    return true;
  }
  const cw = (typeof canvas !== "undefined" && canvas && canvas.width) ? canvas.width : 1080;
  const ch = (typeof canvas !== "undefined" && canvas && canvas.height) ? canvas.height : 600;
  const marginX = 140;
  const marginBottom = 140;
  const marginTop = 260;

  return (
    ent.x + ent.w < -marginX ||
    ent.x > cw + marginX ||
    ent.y > ch + marginBottom ||
    ent.y + ent.h < -marginTop
  );
}

function handleEntityBlastKo(ent) {
  if (!ent || ent.spectator || isRoleSpectating(ent.role)) return false;
  if (!isEntityOutOfBlastZone(ent)) return false;

  const nextStocks = Math.max(0, (ent.stocks || 0) - 1);
  if (typeof spawnHitSpark === "function" && typeof canvas !== "undefined" && canvas) {
    spawnHitSpark(
      Math.max(40, Math.min(canvas.width - 40, ent.x + ent.w * 0.5)),
      Math.max(40, Math.min(canvas.height - 40, ent.y + ent.h * 0.5)),
      "#fb7185",
      18
    );
  }

  if (typeof resetSinglePlayer === "function") {
    resetSinglePlayer(ent, ent.role);
  }
  const updated = players[ent.role] || ent;
  updated.stocks = nextStocks;
  updated.spectator = false;

  if (nextStocks <= 0) {
    updated.active = false;
    updated.x = -9999;
    updated.y = -9999;
    updated.vx = 0;
    updated.vy = 0;
    if (updated.role === myRole && typeof sendMyState === "function") {
      sendMyState(updated, true);
    }
    if (typeof checkMatchEndCondition === "function") {
      checkMatchEndCondition();
    }
  } else {
    updated.active = true;
    updated.x = updated.role === 1 ? 340 : 680;
    updated.y = 120;
    updated.vx = 0;
    updated.vy = 0;
    updated.invincibleTimer = typeof RESPAWN_INVINCIBLE_FRAMES !== "undefined" ? RESPAWN_INVINCIBLE_FRAMES : 120;
    if (updated.role === myRole && typeof sendMyState === "function") {
      sendMyState(updated, true);
    }
  }
  return true;
}

function updateLocalPlayer(me, dtScale, nowMs) {
  if (!me || !me.active || me.spectator || isSpectator || isRoleSpectating(me.role) || (me.stocks || 0) <= 0) return;
  const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[me.charKey]) ? CHAR_SPECS[me.charKey] : { maxJumps: 2, lightDmg: 8, lightPower: 6, smashDmg: 16, jumpPower: -11, shieldDrain: 0.4 };
  const maxJumps = getMaxJumpsForPlayer(me);
  const prevX = me.x;
  const prevY = me.y;

  if (me.knockbackLockFrames > 0) me.knockbackLockFrames = Math.max(0, me.knockbackLockFrames - dtScale);
  if (me.warpCooldownFrames > 0) me.warpCooldownFrames = Math.max(0, me.warpCooldownFrames - dtScale);
  if (me.hazardCooldownFrames > 0) me.hazardCooldownFrames = Math.max(0, me.hazardCooldownFrames - dtScale);
  if (me.invincibleTimer > 0) me.invincibleTimer = Math.max(0, me.invincibleTimer - dtScale);

  const maxMp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
  const maxShield = typeof MAX_SHIELD !== "undefined" ? MAX_SHIELD : 100;
  const maxP = getMaxBattlePlayersCount();

  if (me.charKey === "elementalist") {
    me.mp = Math.min(maxMp, (me.mp || 0) + 0.16 * dtScale);
  }

  if (me.cooldown > 0) me.cooldown = Math.max(0, me.cooldown - dtScale);
  if (me.atkTimer > 0) {
    me.atkTimer = Math.max(0, me.atkTimer - dtScale);
    if (me.atkTimer === 0) {
      me.atkType = null;
      me.atkDir = "side";
      me.critActive = false;
    }
  }

  if (me.stun > 0) {
    me.stun = Math.max(0, me.stun - dtScale);
    if (me.stun === 0) {
      me.frozen = false;
      if (me.burnedOut) {
        me.burnedOut = false;
        me.shieldHp = maxShield;
      }
    }
  }

  const leftDown = !!(keys["ArrowLeft"] || keys["KeyA"]);
  const rightDown = !!(keys["ArrowRight"] || keys["KeyD"]);
  const downDown = !!(keys["ArrowDown"] || keys["KeyS"]);
  const shieldDown = !!(keys["KeyJ"] || keys["ShiftLeft"] || keys["ShiftRight"]);

  const friction = typeof getSmashLikeFriction === "function" ? getSmashLikeFriction(me, spec) : 0.85;
  if (me.stun <= 0 && !me.burnedOut && !me.smashCharging && !me.smashPendingStop && shieldDown) {
    me.shielding = true;
    me.vx *= Math.pow(friction, dtScale);
    me.shieldHp -= (spec.shieldDrain || 0.4) * dtScale;
    if (me.shieldHp <= 0 && typeof triggerBurnout === "function") triggerBurnout(me);
  } else {
    me.shielding = false;
    if (!me.burnedOut) {
      me.shieldHp = Math.min(maxShield, me.shieldHp + 0.22 * dtScale);
    }
  }

  if (me.smashPendingStop && !me.smashCharging) {
    me.vx *= Math.pow(friction, dtScale);
    if (Math.abs(me.vx) <= 0.35) me.vx = 0;
    if (typeof canStartSmashChargeNow === "function" && canStartSmashChargeNow(me)) {
      me.vx = 0;
      me.smashPendingStop = false;
      me.smashCharging = true;
      me.smashChargeStart = nowMs;
      me.smashChargeRatio = 0;
    }
  }

  if (me.smashCharging) {
    if ((me.knockbackLockFrames || 0) > 0) {
      me.smashCharging = false;
      me.smashPendingStop = false;
    } else {
      const maxChargeMs = typeof SMASH_MAX_CHARGE_MS !== "undefined" ? SMASH_MAX_CHARGE_MS : 1000;
      const elapsed = Math.max(0, nowMs - (me.smashChargeStart || nowMs));
      me.smashChargeRatio = Math.min(1, elapsed / maxChargeMs);
      if (typeof applySmashChargeMovementLock === "function") applySmashChargeMovementLock(me, dtScale);
    }
  }

  if (me.stun <= 0 && !me.shielding && !me.smashCharging && !me.smashPendingStop) {
    const moveAcc = typeof getSmashLikeMoveAcc === "function" ? getSmashLikeMoveAcc(me, spec) : 1.1;
    const inputDir = (leftDown && !rightDown) ? -1 : ((rightDown && !leftDown) ? 1 : 0);
    if (inputDir !== 0 && typeof applyTurnaroundFriction === "function") {
      applyTurnaroundFriction(me, inputDir, dtScale);
    }
    if (leftDown && !rightDown) {
      me.vx -= moveAcc * dtScale;
      me.facing = -1;
    } else if (rightDown && !leftDown) {
      me.vx += moveAcc * dtScale;
      me.facing = 1;
    } else {
      me.vx *= Math.pow(friction, dtScale);
      if (Math.abs(me.vx) < 0.15) me.vx = 0;
    }
  } else if (!me.smashCharging) {
    me.vx *= Math.pow(friction, dtScale);
  }

  if ((me.knockbackLockFrames || 0) <= 0 && me.smashCharging) {
    me.vx = 0;
  }

  const maxSpeed = typeof getSmashLikeMaxSpeed === "function" ? getSmashLikeMaxSpeed() : 8;
  me.vx = Math.max(-maxSpeed, Math.min(maxSpeed, me.vx));
  if (typeof applySmashGravityAndFall === "function") {
    applySmashGravityAndFall(me, dtScale, downDown);
  } else {
    const maxFall = typeof EFFECTIVE_MAX_FALL_SPEED !== "undefined" ? EFFECTIVE_MAX_FALL_SPEED : 18;
    const grav = typeof EFFECTIVE_GRAVITY_ACCEL !== "undefined" ? EFFECTIVE_GRAVITY_ACCEL : 0.6;
    me.vy = Math.min(maxFall, me.vy + grav * dtScale);
  }

  me.x += me.vx * dtScale;
  me.y += me.vy * dtScale;

  const canDropPlatforms = downDown && me.stun <= 0 && !me.shielding;
  if (typeof resolveStageCollisions === "function") {
    resolveStageCollisions(me, prevX, prevY, maxJumps, canDropPlatforms, dtScale);
  }

  if ((me.knockbackLockFrames || 0) <= 0 && me.smashCharging) {
    me.vx = 0;
  }

  if (!me.hasHit && typeof getMeleeHitbox === "function") {
    const hb = getMeleeHitbox(me, nowMs);
    if (hb) {
      const dmg = hb.isSmash
        ? ((spec.smashDmg || 16) + Math.round((me.smashChargeRatio || 0) * 16))
        : getEffectiveLightStats(me, spec).dmg;
      const basePower = hb.isSmash
        ? (11.5 + (me.smashChargeRatio || 0) * 8.5)
        : (getEffectiveLightStats(me, spec).basePower * 1.25);
      const isHorizontalAttack = !(!hb.isSmash && (hb.atkDir === "up" || hb.atkDir === "down"));
      const upMult = (!hb.isSmash && hb.atkDir === "up") ? 0.95 : (hb.isSmash ? 0.78 : 0.65);
      const hitMeta = {
        wasSmash: hb.isSmash,
        wasLight: !hb.isSmash,
        pierceGuard: hb.isSmash && me.charKey === "hammer",
        isHorizontal: isHorizontalAttack
      };
      const originX = me.x + me.w * 0.5;
      const originY = me.y + me.h * 0.5;

      for (let r = 1; r <= maxP; r++) {
        if (r === me.role || isSameTeam(me.role, r) || isRoleSpectating(r)) continue;
        const target = players[r];
        if (!target || !target.active || target.spectator || (target.stocks || 0) <= 0) continue;
        if (typeof doesMeleeHitEntity === "function" && doesMeleeHitEntity(hb, originX, originY, target)) {
          me.hasHit = true;
          const hitDir = hb.atkDir === "up" ? (me.vx >= 0 ? 1 : -1) : me.facing;
          sendHitFromActorToTarget(me.role, r, dmg, basePower, hitDir, null, upMult, hitMeta);
          break;
        }
      }

      if (!me.hasHit && typeof checkHitEnemyClonesByBoxForActor === "function") {
        if (checkHitEnemyClonesByBoxForActor(me.role, hb, dmg, basePower, me.facing, null, upMult, null, originX, originY, false, hitMeta)) {
          me.hasHit = true;
        }
      }
    }
  }

  if (!handleEntityBlastKo(me) && typeof sendMyState === "function") {
    sendMyState(me, false);
  }
}

function update(dtScale, nowMs) {
  stageElapsedSec += (dtScale / 60);
  if (typeof updateStageGimmicks === "function") updateStageGimmicks(dtScale);
  if (typeof updateHitSparks === "function") updateHitSparks(dtScale);
  if (typeof updateUltEffects === "function") updateUltEffects(dtScale);

  const maxMp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
  const maxUlt = typeof ULTIMATE_MAX_GAUGE !== "undefined" ? ULTIMATE_MAX_GAUGE : 500;
  const maxP = getMaxBattlePlayersCount();
  for (let r = 1; r <= maxP; r++) {
    const p = players[r];
    if (!p) continue;
    const curRatio = p.charKey === "elementalist"
      ? Math.max(0, Math.min(1, (p.mp || 0) / maxMp))
      : Math.max(0, Math.min(1, (p.ultGauge || 0) / maxUlt));
    if (!hudGaugeTrail[r]) {
      hudGaugeTrail[r] = { ratio: curRatio, holdFrames: 0 };
    }
    const tr = hudGaugeTrail[r];
    if (curRatio >= tr.ratio) {
      tr.ratio = curRatio;
      tr.holdFrames = 0;
    } else if (tr.holdFrames < 10) {
      tr.holdFrames += dtScale;
    } else {
      tr.ratio = Math.max(curRatio, tr.ratio - 0.025 * dtScale);
    }
  }

  if (phase === "playing") {
    if (isPracticeMode) {
      if (!isPracticeStopped) {
        updateLocalPlayer(players[1], dtScale, nowMs);
        if (typeof updateBotEntity === "function") {
          updateBotEntity(players[2], players[1], botLevel, dtScale, nowMs);
        }
        updateClones(dtScale);
        updateProjectilesAndBeams(dtScale);
        updateBurnDebuffs(dtScale);
        if (typeof updateTraps === "function") updateTraps(dtScale);
        checkMatchEndCondition();
      }
    } else if (!isPublicLobbyRoom() && !entryBlockedByHost && !isRoomFullBlocked) {
      if (!isSpectator && !isRoleSpectating(myRole) && myRole >= 1 && myRole <= maxP) {
        updateLocalPlayer(players[myRole], dtScale, nowMs);
      }
      updateClones(dtScale);
      updateProjectilesAndBeams(dtScale);
      updateBurnDebuffs(dtScale);
      if (typeof updateTraps === "function") updateTraps(dtScale);
      checkMatchEndCondition();
    }
  } else if (phase === "map_select" || phase === "char_select" || phase === "countdown") {
    if (isRankedRoom() && globalThis.isInRankedQueue) {
      updateRankedQueueUI();
      attemptNearestRatingMatch();
    }
  }
}

let lastFrameMs = performance.now();
function loop(nowMs = performance.now()) {
  const rawDt = (nowMs - lastFrameMs) / (1000 / 60);
  lastFrameMs = nowMs;
  const dtScale = Math.max(0.25, Math.min(2.5, rawDt || 1));

  update(dtScale, nowMs);
  if (typeof draw === "function") draw(nowMs);
  drawModeSwitchNoticeOverlay(nowMs);
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (e) => {
  if (!hasEnteredLobby || !loggedInUsername) return;
  if (document.activeElement && ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;

  const code = e.code;
  const firstPress = !keys[code];
  keys[code] = true;

  const maxP = getMaxBattlePlayersCount();
  if (phase !== "playing" || isSpectator || isRoleSpectating(myRole)) return;
  if (isPracticeMode && isPracticeStopped) return;
  if (myRole < 1 || myRole > maxP) return;
  const me = players[myRole];
  if (!me || !me.active || me.spectator || (me.stocks || 0) <= 0 || me.stun > 0) return;

  if (firstPress && (code === "Space" || code === "ArrowUp" || code === "KeyW")) {
    const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[me.charKey]) ? CHAR_SPECS[me.charKey] : { jumpPower: -11 };
    const canJump = typeof canJumpDuringSmashState === "function" ? canJumpDuringSmashState(me) : !me.smashCharging;
    if (canJump && !me.frozen && !me.burnedOut && !me.shielding && me.jumps > 0) {
      me.vy = spec.jumpPower || -11;
      me.jumps--;
      me.onGround = false;
      if (typeof sendMyState === "function") sendMyState(me, true);
    }
  }

  if (firstPress && (code === "KeyL" || code === "KeyZ")) {
    if (canUseStandardLight(me)) {
      const dirInput = (keys["ArrowUp"] || keys["KeyW"]) ? "up"
        : ((keys["ArrowDown"] || keys["KeyS"]) ? "down"
        : ((keys["ArrowLeft"] || keys["KeyA"]) ? "left"
        : ((keys["ArrowRight"] || keys["KeyD"]) ? "right" : null)));
      executeAttackForEntity(me, false, 0, dirInput, performance.now());
    }
  }

  if (firstPress && (code === "KeyK" || code === "KeyX")) {
    if (code === "KeyK" && hasTraitOnKeyK(me)) {
      executeTraitForEntity(me, performance.now());
      return;
    }
    if (canUseStandardSmash(me) && !me.smashCharging && !me.smashPendingStop) {
      const now = performance.now();
      if (typeof canStartSmashChargeNow === "function" && canStartSmashChargeNow(me)) {
        me.vx = 0;
        me.smashPendingStop = false;
        me.smashCharging = true;
        me.smashChargeStart = now;
        me.smashChargeRatio = 0;
      } else {
        me.smashPendingStop = true;
      }
    }
  }

  if (firstPress && code === "KeyC") {
    executeTraitForEntity(me, performance.now());
  }

  if (firstPress && (code === "KeyI" || code === "KeyV")) {
    cycleTraitModeForEntity(me);
  }

  if (firstPress && code === "KeyU" && typeof executeUltimateForEntity === "function") {
    executeUltimateForEntity(me);
  }
});

window.addEventListener("keyup", (e) => {
  const code = e.code;
  keys[code] = false;

  const maxP = getMaxBattlePlayersCount();
  if (!hasEnteredLobby || !loggedInUsername || phase !== "playing" || isSpectator || isRoleSpectating(myRole)) return;
  if (myRole < 1 || myRole > maxP) return;
  const me = players[myRole];
  if (!me || me.spectator) return;

  if (code === "KeyK" && hasTraitOnKeyK(me)) {
    me.smashCharging = false;
    me.smashPendingStop = false;
    me.smashChargeRatio = 0;
    return;
  }

  if (code === "KeyK" || code === "KeyX") {
    me.smashPendingStop = false;
    if (me.smashCharging) {
      const maxChargeMs = typeof SMASH_MAX_CHARGE_MS !== "undefined" ? SMASH_MAX_CHARGE_MS : 1000;
      const ratio = Math.min((performance.now() - (me.smashChargeStart || performance.now())) / maxChargeMs, 1.0);
      me.smashCharging = false;
      me.smashChargeRatio = ratio;
      if (typeof canStartSmashChargeNow === "function" && canStartSmashChargeNow(me)) {
        executeAttackForEntity(me, true, ratio, null, performance.now());
      }
    }
  }
});

function updateCharDescriptionInline() {
  if (!charDescInlineEl || typeof CHAR_SPECS === "undefined") return;
  const spec = CHAR_SPECS[selectedChar];
  charDescInlineEl.textContent = spec ? (spec.desc || spec.label || spec.name || "") : "";
}

function populateCharSelects() {
  const maxP = getMaxBattlePlayersCount();
  if (typeof CHAR_SPECS === "undefined") return;

  if (charSelectDropdownEl) {
    charSelectDropdownEl.innerHTML = "";
    Object.keys(CHAR_SPECS).forEach(key => {
      const spec = CHAR_SPECS[key];
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = spec.label || spec.name || key;
      charSelectDropdownEl.appendChild(opt);
    });
    charSelectDropdownEl.value = selectedChar;
    charSelectDropdownEl.addEventListener("change", () => {
      selectedChar = charSelectDropdownEl.value;
      updateCharDescriptionInline();
      if (myRole >= 1 && myRole <= maxP && players[myRole]) {
        players[myRole].charKey = selectedChar;
        players[myRole].jumps = getMaxJumpsForPlayer(players[myRole]);
      }
      if (typeof sendCharChange === "function") sendCharChange();
    });
  }

  if (practiceBotCharSelectEl) {
    practiceBotCharSelectEl.innerHTML = "";
    Object.keys(CHAR_SPECS).forEach(key => {
      const spec = CHAR_SPECS[key];
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = spec.label || spec.name || key;
      practiceBotCharSelectEl.appendChild(opt);
    });
    practiceBotCharSelectEl.value = botCharKey;
    practiceBotCharSelectEl.addEventListener("change", () => {
      botCharKey = practiceBotCharSelectEl.value;
      if (players[2]) {
        players[2].charKey = botCharKey;
        players[2].jumps = getMaxJumpsForPlayer(players[2]);
      }
    });
  }

  updateCharDescriptionInline();
}

function renderColorPalette() {
  if (!colorPaletteEl) return;
  const maxP = getMaxBattlePlayersCount();
  colorPaletteEl.innerHTML = "";

  SAFE_COLOR_CHOICES.forEach(c => {
    const hex = String(c.hex).toLowerCase();
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "color-chip-btn" + (hex === myColor ? " active" : "");
    btn.style.backgroundColor = hex;
    btn.title = c.name || hex;
    btn.setAttribute("aria-label", c.name || hex);
    btn.addEventListener("click", () => {
      myColor = sanitizeColorHex(hex, myRole || 1);
      saveColorToStorage(myColor);
      if (myRole >= 1 && myRole <= maxP && players[myRole]) {
        players[myRole].color = myColor;
      }
      renderColorPalette();
      if (typeof sendProfileSync === "function") sendProfileSync();
    });
    colorPaletteEl.appendChild(btn);
  });
}

function populateStageSelect() {
  if (!stageSelectEl || typeof STAGES === "undefined") return;
  stageSelectEl.innerHTML = "";
  Object.keys(STAGES).forEach(key => {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = STAGES[key].name;
    stageSelectEl.appendChild(opt);
  });
  stageSelectEl.value = currentStageKey;
}

function populateBotLevelSelect() {
  if (!practiceBotLevelSelectEl) return;
  practiceBotLevelSelectEl.innerHTML = "";
  for (let lv = 1; lv <= 10; lv++) {
    const opt = document.createElement("option");
    opt.value = String(lv);
    opt.textContent = `Lv.${lv}`;
    practiceBotLevelSelectEl.appendChild(opt);
  }
  practiceBotLevelSelectEl.value = String(botLevel);
}

function enterArenaFromGate() {
  if (!loggedInUsername) {
    showAuthGateIfRequired();
    return;
  }

  myName = sanitizePlayerName(loggedInUsername, myRole || 1);
  saveNicknameToStorage(myName);

  if (inlineNameInputEl) inlineNameInputEl.value = myName;
  updateRatingBadge();

  hasEnteredLobby = true;
  if (nameGateOverlayEl) {
    nameGateOverlayEl.classList.add("hidden");
    nameGateOverlayEl.style.display = "none";
  }

  if (typeof connectToPassphrase === "function") {
    const urlRoom = new URL(location.href).searchParams.get("room");
    connectToPassphrase(urlRoom ? sanitizePassphrase(urlRoom) : "", false);
  } else {
    restoreChatHistoryForCurrentRoom();
    updatePassphraseUI();
    updateLoopUI();
  }
}

function applyInlineNicknameChange() {
  if (!loggedInUsername) {
    showAuthGateIfRequired();
    return;
  }
  myName = sanitizePlayerName(loggedInUsername, myRole || 1);
  saveNicknameToStorage(myName);
  if (inlineNameInputEl) inlineNameInputEl.value = myName;

  const maxP = getMaxBattlePlayersCount();
  if (myRole >= 1 && myRole <= maxP && players[myRole]) {
    players[myRole].name = myName;
  }
  syncMyRankedProfile();
  updateRankedQueueUI();
}

function bindUiEvents() {
  if (saveInlineNameBtnEl) {
    saveInlineNameBtnEl.addEventListener("click", applyInlineNicknameChange);
  }
  if (inlineNameInputEl) {
    inlineNameInputEl.addEventListener("keydown", (e) => {
      if (e.code === "Enter" || e.key === "Enter") {
        e.preventDefault();
        applyInlineNicknameChange();
      }
    });
    inlineNameInputEl.addEventListener("change", applyInlineNicknameChange);
  }

  if (titleSelectEl) {
    titleSelectEl.addEventListener("change", () => {
      const nextT = titleSelectEl.value;
      if (Array.isArray(globalThis.unlockedTitles) && globalThis.unlockedTitles.includes(nextT)) {
        globalThis.equippedTitle = nextT;
        syncTitleSelectStyle(titleSelectEl, globalThis.equippedTitle);
        saveRatingAndTitles();
        syncMyRankedProfile();
        updateRankedQueueUI();
      }
    });
  }

  if (publicRoomBtnEl) publicRoomBtnEl.addEventListener("click", enterLobbyMode);
  if (openRankedBtnEl) openRankedBtnEl.addEventListener("click", enterRankedMode);
  if (openPracticeBtnEl) openPracticeBtnEl.addEventListener("click", startPracticeMode);

  if (joinPassphraseBtnEl && passphraseInputEl) {
    joinPassphraseBtnEl.addEventListener("click", () => {
      const phrase = sanitizePassphrase(passphraseInputEl.value);
      if (!phrase) return;
      if (typeof connectToPassphrase === "function") connectToPassphrase(phrase, true);
    });
    passphraseInputEl.addEventListener("keydown", (e) => {
      if (e.code === "Enter" || e.key === "Enter") {
        e.preventDefault();
        const phrase = sanitizePassphrase(passphraseInputEl.value);
        if (!phrase) return;
        if (typeof connectToPassphrase === "function") connectToPassphrase(phrase, true);
      }
    });
  }

  if (practiceStopBtnEl) practiceStopBtnEl.addEventListener("click", stopPracticeMode);
  if (practiceStartResumeBtnEl) practiceStartResumeBtnEl.addEventListener("click", startOrResumePracticeMode);
  if (practiceResetBtnEl) practiceResetBtnEl.addEventListener("click", resetPracticeMatch);
  if (practiceExitBtnEl) practiceExitBtnEl.addEventListener("click", enterLobbyMode);

  if (practiceBotLevelSelectEl) {
    practiceBotLevelSelectEl.addEventListener("change", () => {
      setBotLevel(practiceBotLevelSelectEl.value);
    });
  }

  if (rankedQueueToggleBtnEl) {
    rankedQueueToggleBtnEl.addEventListener("click", () => {
      if (!loggedInUsername) {
        showAuthGateIfRequired();
        return;
      }
      if (!isRankedRoom() || phase === "playing" || phase === "countdown" || myRole === 0) return;
      if (!globalThis.isInRankedQueue) {
        globalThis.isInRankedQueue = true;
        globalThis.rankedQueuedSinceMs = performance.now();
        globalThis.rankedQueueEntries[myRole] = {
          role: myRole,
          name: sanitizePlayerName(myName, myRole),
          rating: globalThis.myRating,
          title: globalThis.equippedTitle,
          queuedAt: performance.now(),
          lastOpponentRole: globalThis.lastRankedOpponentRole || 0
        };
        broadcastRankedQueueState();
        attemptNearestRatingMatch();
      } else {
        globalThis.isInRankedQueue = false;
        globalThis.rankedQueuedSinceMs = 0;
        delete globalThis.rankedQueueEntries[myRole];
        broadcastRankedQueueState();
      }
      updateRankedQueueUI();
    });
  }

  if (stageSelectEl) {
    stageSelectEl.addEventListener("change", () => {
      setStage(stageSelectEl.value, true);
    });
  }

  if (modeSelectEl) {
    modeSelectEl.addEventListener("change", () => {
      setMode(modeSelectEl.value, true);
    });
  }

  if (confirmMapBtnEl) {
    confirmMapBtnEl.addEventListener("click", () => {
      if (isRankedRoom() || isPublicLobbyRoom() || entryBlockedByHost || isRoomFullBlocked) return;
      if (isPracticeMode) isPracticeReady = false;
      phase = "char_select";
      updateLoopUI();
      updatePassphraseUI();
      if (!isPracticeMode && isHost() && typeof sendLoopStateSync === "function") sendLoopStateSync();
    });
  }

  if (backToMapBtnEl) {
    backToMapBtnEl.addEventListener("click", () => {
      if (isRankedRoom() || isPublicLobbyRoom() || entryBlockedByHost || isRoomFullBlocked) return;
      if (isPracticeMode) isPracticeReady = false;
      phase = "map_select";
      updateLoopUI();
      updatePassphraseUI();
      if (!isPracticeMode && isHost() && typeof sendLoopStateSync === "function") sendLoopStateSync();
    });
  }

  if (hostLockBtnEl) {
    hostLockBtnEl.addEventListener("click", () => {
      setFixedHostLocked(!isFixedHostLocked(), true);
      updateLoopUI();
    });
  }

  if (resetGhostBtnEl) {
    resetGhostBtnEl.addEventListener("click", () => {
      ghostFilterActive = true;
      activeRoles = pruneGhostRoles(activeRoles);
      syncReadyRolesToActive();
      syncActivePlayersFromRoles();
      updateLoopUI();
    });
  }

  if (readyToggleBtnEl) {
    readyToggleBtnEl.addEventListener("click", () => {
      if (isSpectator || isRoleSpectating(myRole) || isRankedRoom()) return;
      if (isPracticeMode) {
        isPracticeReady = !isPracticeReady;
        checkAllReadyAndStartCountdown();
        return;
      }
      if (myRole === 0) return;
      if (readyRoles.has(myRole)) readyRoles.delete(myRole);
      else readyRoles.add(myRole);
      if (ws && ws.readyState === WebSocket.OPEN) {
        safeWsSend({ type: "ready_state", role: myRole, ready: readyRoles.has(myRole) });
      }
      checkAllReadyAndStartCountdown();
    });
  }

  if (chatSendBtnEl) chatSendBtnEl.addEventListener("click", sendChatMessage);
  if (chatInputEl) {
    chatInputEl.addEventListener("keydown", (e) => {
      if (e.code === "Enter" || e.key === "Enter") {
        e.preventDefault();
        sendChatMessage();
      }
    });
  }
}

// =========================================================================
// レート戦（キュー・マッチング・レート表示・ランキング・結果反映）
// =========================================================================

function loadSavedRatingState() {
  try {
    const suffix = loggedInUsername ? `:${loggedInUsername}` : "";
    const raw = localStorage.getItem(`smash_ranked_profile_v1${suffix}`) || localStorage.getItem("smash_ranked_profile_v1");
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (typeof parsed.rating === "number" && Number.isFinite(parsed.rating)) {
      globalThis.myRating = Math.round(parsed.rating);
    }
    if (typeof parsed.peakRating === "number" && Number.isFinite(parsed.peakRating)) {
      globalThis.myPeakRating = Math.max(globalThis.myRating, Math.round(parsed.peakRating));
    } else {
      globalThis.myPeakRating = globalThis.myRating;
    }
    if (parsed.stats && typeof parsed.stats === "object") {
      globalThis.myStats = {
        wins: Number(parsed.stats.wins) || 0,
        losses: Number(parsed.stats.losses) || 0
      };
    }
    if (typeof parsed.equippedTitle === "string") {
      globalThis.equippedTitle = parsed.equippedTitle;
    }
    if (Array.isArray(parsed.unlockedTitles) && parsed.unlockedTitles.length > 0) {
      globalThis.unlockedTitles = [...new Set(["rookie", ...parsed.unlockedTitles])];
    }
  } catch (_) {}
}

function saveRatingAndTitles() {
  try {
    const suffix = loggedInUsername ? `:${loggedInUsername}` : "";
    const payload = JSON.stringify({
      rating: globalThis.myRating,
      peakRating: globalThis.myPeakRating,
      stats: globalThis.myStats,
      equippedTitle: globalThis.equippedTitle,
      unlockedTitles: globalThis.unlockedTitles
    });
    localStorage.setItem(`smash_ranked_profile_v1${suffix}`, payload);
    localStorage.setItem("smash_ranked_profile_v1", payload);
  } catch (_) {}
}

function getRankTierLabel(rating) {
  const r = Number(rating) || DEFAULT_RATING;
  if (r >= 2000) return "レジェンド";
  if (r >= 1800) return "マスター";
  if (r >= 1650) return "ダイヤ";
  if (r >= 1550) return "プラチナ";
  if (r >= 1450) return "ゴールド";
  return "シルバー";
}

function updateRatingBadge() {
  if (!ratingBadgeEl) return;
  const tier = getRankTierLabel(globalThis.myRating);
  ratingBadgeEl.textContent = `レート ${Math.round(globalThis.myRating)} (${tier}) / ${globalThis.myStats.wins}勝${globalThis.myStats.losses}敗`;
}

function syncMyRankedProfile() {
  if (myRole > 0) {
    globalThis.rankedRosterProfiles[myRole] = {
      role: myRole,
      name: sanitizePlayerName(myName, myRole),
      rating: globalThis.myRating,
      title: globalThis.equippedTitle
    };
    if (players[myRole]) {
      players[myRole].name = sanitizePlayerName(myName, myRole);
      players[myRole].rating = globalThis.myRating;
      players[myRole].title = globalThis.equippedTitle;
    }
  }
  updateRatingBadge();
  if (typeof sendProfileSync === "function") {
    sendProfileSync();
  }
}

function broadcastRankedQueueState() {
  if (!isRankedRoom() || myRole <= 0) return;
  if (globalThis.isInRankedQueue) {
    globalThis.rankedQueueEntries[myRole] = {
      role: myRole,
      name: sanitizePlayerName(myName, myRole),
      rating: globalThis.myRating,
      title: globalThis.equippedTitle,
      queuedAt: globalThis.rankedQueuedSinceMs || performance.now(),
      lastOpponentRole: globalThis.lastRankedOpponentRole || 0
    };
  } else {
    delete globalThis.rankedQueueEntries[myRole];
  }
  safeWsSend({
    type: "ranked_queue",
    active: globalThis.isInRankedQueue,
    entry: globalThis.rankedQueueEntries[myRole] || { role: myRole }
  });
}

function getAllowedRatingDiffForWait(waitMs) {
  if (waitMs >= 20000) return 9999;
  if (waitMs >= 10000) return 350;
  return 180;
}

function attemptNearestRatingMatch() {
  if (!isRankedRoom() || !globalThis.isInRankedQueue || globalThis.activeRankedPair || phase === "playing" || phase === "countdown" || myRole <= 0) {
    return;
  }

  const now = performance.now();
  const myEntry = globalThis.rankedQueueEntries[myRole] || {
    role: myRole,
    name: sanitizePlayerName(myName, myRole),
    rating: globalThis.myRating,
    title: globalThis.equippedTitle,
    queuedAt: globalThis.rankedQueuedSinceMs || now,
    lastOpponentRole: globalThis.lastRankedOpponentRole || 0
  };
  globalThis.rankedQueueEntries[myRole] = myEntry;

  const candidates = Object.values(globalThis.rankedQueueEntries)
    .filter(item => item && Number(item.role) > 0 && Number(item.role) !== myRole && isCombatSlotRole(Number(item.role)))
    .sort((a, b) => Number(a.role) - Number(b.role));

  if (candidates.length === 0) return;

  const waitMs = Math.max(0, now - (myEntry.queuedAt || globalThis.rankedQueuedSinceMs || now));
  const maxDiff = getAllowedRatingDiffForWait(waitMs);

  let best = null;
  let bestDiff = Infinity;

  for (const cand of candidates) {
    const diff = Math.abs((Number(cand.rating) || DEFAULT_RATING) - (Number(myEntry.rating) || DEFAULT_RATING));
    if (diff <= maxDiff && diff < bestDiff) {
      bestDiff = diff;
      best = cand;
    }
  }

  if (!best) return;

  const roleA = Math.min(myRole, Number(best.role));
  const roleB = Math.max(myRole, Number(best.role));
  const pool = RANKED_STAGE_KEYS.filter(k => typeof STAGES !== "undefined" && STAGES[k]);
  const chosenStage = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : "battlefield";

  const pairPayload = {
    a: roleA,
    b: roleB,
    stageKey: chosenStage
  };

  if (myRole === roleA) {
    safeWsSend({
      type: "ranked_matched",
      pair: pairPayload
    });
  }
  startRankedPairMatch(pairPayload);
}

function updateRankedQueueUI() {
  if (!rankedQueueRowEl || !isRankedRoom()) return;

  if (rankedQueueToggleBtnEl) {
    rankedQueueToggleBtnEl.disabled = phase === "playing" || phase === "countdown" || myRole <= 0;
    rankedQueueToggleBtnEl.classList.toggle("ready-active", globalThis.isInRankedQueue);
    rankedQueueToggleBtnEl.textContent = globalThis.isInRankedQueue ? "✖ キュー解除" : "⚔ レート戦検索";
  }

  const queuedList = Object.values(globalThis.rankedQueueEntries).filter(e => e && Number(e.role) > 0);
  if (rankedQueueStatusEl) {
    if (globalThis.activeRankedPair) {
      rankedQueueStatusEl.textContent = `対戦中: P${globalThis.activeRankedPair.a} vs P${globalThis.activeRankedPair.b}`;
    } else if (globalThis.isInRankedQueue) {
      const waitSec = Math.max(0, Math.floor((performance.now() - (globalThis.rankedQueuedSinceMs || performance.now())) / 1000));
      rankedQueueStatusEl.textContent = `マッチング検索中...（待機 ${waitSec}秒 / 待機中 ${queuedList.length}人）`;
    } else {
      rankedQueueStatusEl.textContent = `待機中（キュー参加 ${queuedList.length}人）`;
    }
  }

  if (rankedRosterPreviewEl) {
    const names = queuedList.map(e => `${sanitizePlayerName(e.name, e.role)}(${Math.round(Number(e.rating) || DEFAULT_RATING)})`);
    rankedRosterPreviewEl.textContent = names.length > 0 ? `キュー: ${names.join(" / ")}` : "キュー待機プレイヤーなし";
  }
}

function applyRankedResultDelta(info) {
  if (!info || myRole <= 0) return null;
  let won = false;
  if (info.type === "player") {
    won = Number(info.winnerRole) === myRole;
  } else if (info.type === "team" && info.winnerTeam) {
    won = getTeamOfRole(myRole) === info.winnerTeam;
  }

  let oppRating = DEFAULT_RATING;
  if (globalThis.activeRankedPair) {
    const oppRole = Number(globalThis.activeRankedPair.a) === myRole ? Number(globalThis.activeRankedPair.b) : Number(globalThis.activeRankedPair.a);
    if (oppRole > 0) {
      globalThis.lastRankedOpponentRole = oppRole;
      oppRating = getRatingOfRole(oppRole);
    }
  }

  const expected = 1 / (1 + Math.pow(10, (oppRating - globalThis.myRating) / 400));
  const actual = won ? 1 : 0;
  const kFactor = 24;
  const delta = Math.round(kFactor * (actual - expected));

  globalThis.myRating = Math.max(100, globalThis.myRating + delta);
  globalThis.myPeakRating = Math.max(globalThis.myPeakRating, globalThis.myRating);
  if (won) globalThis.myStats.wins = (globalThis.myStats.wins || 0) + 1;
  else globalThis.myStats.losses = (globalThis.myStats.losses || 0) + 1;

  saveRatingAndTitles();
  updateRatingBadge();
  syncMyRankedProfile();

  const curUsername = loggedInUsername || sanitizePlayerName(myName, myRole);
  safeWsSend({
    type: "ranked_result",
    winnerRole: won ? myRole : (globalThis.activeRankedPair ? (Number(globalThis.activeRankedPair.a) === myRole ? Number(globalThis.activeRankedPair.b) : Number(globalThis.activeRankedPair.a)) : 0),
    loserRole: won ? (globalThis.activeRankedPair ? (Number(globalThis.activeRankedPair.a) === myRole ? Number(globalThis.activeRankedPair.b) : Number(globalThis.activeRankedPair.a)) : 0) : myRole,
    winnerName: won ? curUsername : null,
    loserName: !won ? curUsername : null,
    winnerRating: won ? globalThis.myRating : null,
    loserRating: !won ? globalThis.myRating : null,
    winnerDelta: won ? delta : null,
    loserDelta: !won ? delta : null,
    winnerWins: won ? globalThis.myStats.wins : null,
    loserLosses: !won ? globalThis.myStats.losses : null
  });

  return {
    won,
    delta,
    rating: globalThis.myRating
  };
}

async function fetchAndRenderRanking(limit = 20, force = false) {
  const listEl = document.getElementById("ranking-list") || document.getElementById("ranking-content");
  if (!listEl) return;

  try {
    const parts = (location.pathname || "/").split("/").filter(Boolean);
    const contextRoot = parts.length > 0 ? `/${parts[0]}` : "";
    const res = await fetch(`${contextRoot}/api/ranking?limit=${encodeURIComponent(limit)}`, {
      cache: force ? "no-store" : "default"
    });
    if (!res.ok) return;
    const data = await res.json();
    const rows = Array.isArray(data) ? data : (Array.isArray(data.ranking) ? data.ranking : []);
    if (rows.length === 0) return;

    listEl.innerHTML = "";
    const ul = document.createElement("ul");
    rows.forEach((row, idx) => {
      const li = document.createElement("li");
      const rName = sanitizePlayerName(row.username || row.name || `Player${idx + 1}`, idx + 1);
      const rVal = Math.round(Number(row.rating) || DEFAULT_RATING);
      li.textContent = `${idx + 1}. ${rName} — ${rVal}`;
      ul.appendChild(li);
    });
    listEl.appendChild(ul);
  } catch (_) {}
}

function init() {
  if (canvas && (!canvas.width || !canvas.height)) {
    canvas.width = 1080;
    canvas.height = 600;
  }
  loadSavedRatingState();
  if (inlineNameInputEl) inlineNameInputEl.value = myName;

  renderColorPalette();
  populateCharSelects();
  populateStageSelect();
  populateBotLevelSelect();
  restoreChatHistoryForCurrentRoom();

  if (
    typeof syncTitleUnlockConditions === "function" &&
    typeof rebuildTitleSelectOptions === "function" &&
    Array.isArray(globalThis.unlockedTitles) &&
    typeof globalThis.equippedTitle !== "undefined"
  ) {
    syncTitleUnlockConditions();
    rebuildTitleSelectOptions();
    if (titleSelectEl) {
      titleSelectEl.value = globalThis.equippedTitle;
      syncTitleSelectStyle(titleSelectEl, globalThis.equippedTitle);
    }
  }

  updateRatingBadge();
  updatePassphraseUI();
  updateLoopUI();
  bindUiEvents();
  bindAuthUiEvents();
  requestAnimationFrame(loop);
}

init();
