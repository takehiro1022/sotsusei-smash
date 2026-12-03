const canvas = document.getElementById("game");
const ctx = canvas ? canvas.getContext("2d") : null;

// 名前入力ゲート（#name-gate-overlay）
const nameGateOverlayEl = document.getElementById("name-gate-overlay");
const gateNameInputEl = document.getElementById("gate-name-input");
const gateEnterBtnEl = document.getElementById("gate-enter-btn");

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
let isPracticeMode = false;
let isPracticeStopped = false;
let isPracticeReady = false;
let botLevel = loadSavedBotLevel();
let botCharKey = "fighter";

let phase = "map_select"; // "map_select" | "char_select" | "countdown" | "playing" | "gameover"
let gameMode = "ffa";
let currentStageKey = "battlefield";
let readyRoles = new Set();
let spectatorRoles = new Set();
let activeRoles = [];
let seenPeerRoles = new Set();
let ghostFilterActive = false;
let entryBlockedByHost = false;
let fixedHostThisPc = false;
try {
  fixedHostThisPc = localStorage.getItem("smash_host_locked") === "1";
} catch (_) {}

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
    if (typeof activeRankedPair === "undefined" || !activeRankedPair || !activeRankedPair.a || !activeRankedPair.b) {
      return true;
    }
    return r !== Number(activeRankedPair.a) && r !== Number(activeRankedPair.b);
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
  return !isPracticeMode && typeof RANKED_ROOM_ID !== "undefined" && currentPassphrase === RANKED_ROOM_ID;
}

function getServerRoomId() {
  if (isPracticeMode) return "practice";
  if (isRankedRoom()) return "__ranked_room__";
  return currentPassphrase || "lobby";
}

function getRoomCapacity() {
  if (isPracticeMode) return 2;
  if (isRankedRoom()) return typeof MAX_RANKED_ROOM_PLAYERS !== "undefined" ? MAX_RANKED_ROOM_PLAYERS : 20;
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

if (typeof sendHitFromActorToTarget !== "function") {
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
    if (attacker && typeof addUltimateGauge === "function") {
      addUltimateGauge(attacker, Math.max(8, (dmg || 8) * 2.5));
    }
    if (typeof addUltimateGauge === "function") {
      addUltimateGauge(target, Math.max(6, (dmg || 8) * 1.8));
    }

    if (target.shielding && !meta.pierceGuard) {
      target.shieldHp = Math.max(0, (target.shieldHp || 100) - (dmg || 8) * 1.6);
      if (target.shieldHp <= 0 && typeof triggerBurnout === "function") {
        triggerBurnout(target);
      }
      if (typeof spawnHitSpark === "function") {
        spawnHitSpark(target.x + target.w * 0.5, target.y + target.h * 0.5, "#38bdf8", 8);
      }
      return;
    }

    if (target.charKey === "hammer" && typeof handleHammerIncomingHit === "function") {
      handleHammerIncomingHit(target, !!meta.wasSmash, !!meta.wasLight, performance.now());
    }

    target.percent = Math.min(999, (target.percent || 0) + (dmg || 8));

    if (effect === "freeze") {
      target.frozen = true;
      target.stun = Math.max(target.stun || 0, 55);
    } else if (effect === "trap_stun_2s") {
      target.stun = Math.max(target.stun || 0, 120);
    } else if (effect === "burn") {
      burnDebuffs.push({
        targetRole,
        dmgPerTick: 4,
        ticksLeft: 3,
        tickTimer: 0
      });
    } else if ((basePower || 0) > 0) {
      target.stun = Math.max(target.stun || 0, 12);
    }

    const scale = 1 + (target.percent || 0) / 75;
    const power = (basePower || 0) * scale * 0.65;
    const dir = hitDir >= 0 ? 1 : -1;
    if (power > 0) {
      target.vx = dir * power;
      target.vy = -Math.max(3.5, power * (upAngleMult || 0.65));
      target.onGround = false;
    }

    if (typeof spawnHitSpark === "function") {
      spawnHitSpark(target.x + target.w * 0.5, target.y + target.h * 0.5, "#facc15", 10);
    }

    if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: "hit",
        attackerRole,
        targetRole,
        dmg,
        basePower,
        hitDir: dir,
        effect,
        upAngleMult,
        meta
      }));
    }
  };
}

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

function applyLoggedInAccount(username) {
  loggedInUsername = (username || "").trim().slice(0, 32);
  const badgeEl = document.getElementById("auth-status-badge");
  const logoutBtn = document.getElementById("auth-logout-btn");
  const openBtn = document.getElementById("open-auth-btn");

  if (loggedInUsername) {
    myName = sanitizePlayerName(loggedInUsername, myRole || 1);
    saveNicknameToStorage(myName);

    if (inlineNameInputEl) {
      inlineNameInputEl.value = myName;
      inlineNameInputEl.readOnly = true;
    }
    if (saveInlineNameBtnEl) saveInlineNameBtnEl.disabled = true;
    if (gateNameInputEl) gateNameInputEl.value = myName;

    if (badgeEl) badgeEl.textContent = `ログイン中: ${loggedInUsername}`;
    if (logoutBtn) logoutBtn.classList.remove("hidden");
    if (openBtn) openBtn.textContent = "アカウント切替";

    const maxP = getMaxBattlePlayersCount();
    if (myRole >= 1 && myRole <= maxP && players[myRole]) {
      players[myRole].name = myName;
    }
    if (typeof fetchAndRenderRanking === "function") {
      fetchAndRenderRanking(20, true);
    }
    if (typeof syncMyRankedProfile === "function") syncMyRankedProfile();
    else if (typeof sendProfileSync === "function") sendProfileSync();
    if (typeof updateRankedQueueUI === "function") updateRankedQueueUI();
  } else {
    if (inlineNameInputEl) inlineNameInputEl.readOnly = false;
    if (saveInlineNameBtnEl) saveInlineNameBtnEl.disabled = false;
    if (badgeEl) badgeEl.textContent = "未ログイン（ゲスト）";
    if (logoutBtn) logoutBtn.classList.add("hidden");
    if (openBtn) openBtn.textContent = "🔐 ログイン / 登録";
  }
}

function bindAuthUiEvents() {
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

  function setAuthMode(nextMode) {
    mode = nextMode;
    if (errorEl) errorEl.textContent = "";
    if (titleEl) titleEl.textContent = mode === "register" ? "新規登録" : "ログイン";
    if (submitBtn) submitBtn.textContent = mode === "register" ? "登録してログイン" : "ログイン";
  }

  if (openBtn && modal) {
    openBtn.addEventListener("click", () => {
      setAuthMode("login");
      modal.classList.remove("hidden");
      if (userInput) userInput.focus();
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
    submitBtn.addEventListener("click", async () => {
      if (errorEl) errorEl.textContent = "";
      const username = userInput ? userInput.value.trim() : "";
      const password = passInput ? passInput.value : "";

      try {
        const res = await fetch(getAuthApiUrl(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: mode, username, password })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          if (errorEl) errorEl.textContent = data.message || "認証に失敗しました。";
          return;
        }
        applyLoggedInAccount(data.username);
        if (passInput) passInput.value = "";
        if (modal) modal.classList.add("hidden");
      } catch (_) {
        if (errorEl) errorEl.textContent = "通信エラーが発生しました。";
      }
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
      applyLoggedInAccount("");
    });
  }

  fetch(getAuthApiUrl())
    .then(r => r.json())
    .then(data => {
      if (data && data.loggedIn && data.username) {
        applyLoggedInAccount(data.username);
      } else {
        applyLoggedInAccount("");
      }
    })
    .catch(() => applyLoggedInAccount(""));
}

function safeWsSend(payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(typeof payload === "string" ? payload : JSON.stringify(payload));
  } catch (_) {}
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
    rating: typeof myRating !== "undefined" ? myRating : 1500,
    title: typeof equippedTitle !== "undefined" ? equippedTitle : "rookie",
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
    rating: typeof myRating !== "undefined" ? myRating : 1500,
    title: typeof equippedTitle !== "undefined" ? equippedTitle : "rookie"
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
  if (typeof st.stocks === "number" && Number.isFinite(st.stocks)) target.stocks = Math.max(0, st.stocks);
  if (typeof st.active === "boolean") target.active = st.active;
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
      } else if (myRole > 0 && isRankedRoom() && (typeof activeRankedPair === "undefined" || !activeRankedPair)) {
        isSpectator = true;
      }
      if (myRole >= 1 && myRole <= maxP && players[myRole]) {
        players[myRole].name = sanitizePlayerName(myName, myRole);
        players[myRole].color = sanitizeColorHex(myColor, myRole);
        players[myRole].charKey = selectedChar;
        players[myRole].spectator = isSpectator;
        if (typeof myRating !== "undefined") players[myRole].rating = myRating;
        if (typeof equippedTitle !== "undefined") players[myRole].title = equippedTitle;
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

    case "leave": {
      const leftRole = Number(data.role);
      if (leftRole > 0) {
        const wasSpec = isRoleSpectating(leftRole) || leftRole > maxP;
        seenPeerRoles.delete(leftRole);
        readyRoles.delete(leftRole);
        spectatorRoles.delete(leftRole);
        activeRoles = activeRoles.filter(r => r !== leftRole);
        if (typeof rankedQueueEntries !== "undefined" && rankedQueueEntries) {
          delete rankedQueueEntries[leftRole];
        }
        if (leftRole >= 1 && leftRole <= maxP && players[leftRole]) {
          players[leftRole].active = false;
          players[leftRole].spectator = false;
        }
        if (!wasSpec && phase === "playing" && (matchStartedAt <= 0 || performance.now() - matchStartedAt >= 1500)) {
          if (isRankedRoom() && typeof activeRankedPair !== "undefined" && activeRankedPair && !gameOverSent) {
            const pairRoles = [Number(activeRankedPair.a), Number(activeRankedPair.b)].filter(Boolean);
            if (pairRoles.includes(myRole) && pairRoles.includes(leftRole)) {
              broadcastGameOver({ type: "player", winnerRole: myRole, reason: "opponent_left" });
            }
          }
          checkMatchEndCondition();
        }
      }
      syncActivePlayersFromRoles();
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
      if (r > 0 && typeof rankedRosterProfiles !== "undefined" && rankedRosterProfiles) {
        const prev = rankedRosterProfiles[r] || {};
        rankedRosterProfiles[r] = {
          role: r,
          name: typeof data.name === "string" ? sanitizePlayerName(data.name, r) : (prev.name || `Player${r}`),
          rating: typeof data.rating === "number" ? data.rating : (prev.rating || (typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500)),
          title: typeof data.title === "string" ? data.title : (prev.title || "rookie")
        };
      }
      if (data.type === "hello" && myRole > 0) {
        sendProfileSync();
        if (isRankedRoom() && typeof isInRankedQueue !== "undefined" && isInRankedQueue && typeof broadcastRankedQueueState === "function") {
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
            } else if (data.effect === "trap_stun_2s") {
              me.stun = Math.max(me.stun || 0, 120);
            } else if (data.effect === "burn") {
              burnDebuffs.push({ targetRole: myRole, dmgPerTick: 4, ticksLeft: 3, tickTimer: 0 });
            } else if ((data.basePower || 0) > 0) {
              me.stun = Math.max(me.stun || 0, 12);
            }
            const scale = 1 + (me.percent || 0) / 75;
            const power = (data.basePower || 0) * scale * 0.65;
            const dir = (data.hitDir || 1) >= 0 ? 1 : -1;
            if (power > 0) {
              me.vx = dir * power;
              me.vy = -Math.max(3.5, power * (data.upAngleMult || 0.65));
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
      const curName = (typeof loggedInUsername !== "undefined" && loggedInUsername)
        ? loggedInUsername
        : sanitizePlayerName(myName, myRole || 1);
      const isWinnerMe = (curName && data.winnerName === curName) || (myRole > 0 && Number(data.winnerRole) === myRole);
      const isLoserMe = !isWinnerMe && ((curName && data.loserName === curName) || (myRole > 0 && Number(data.loserRole) === myRole));

      if (typeof myRating !== "undefined") {
        if (isWinnerMe && typeof data.winnerRating === "number") {
          myRating = data.winnerRating;
          if (typeof myPeakRating !== "undefined") myPeakRating = Math.max(myPeakRating, myRating);
          if (typeof myStats !== "undefined" && typeof data.winnerWins === "number") {
            myStats.wins = data.winnerWins;
          }
          if (typeof saveRatingAndTitles === "function") saveRatingAndTitles();
        } else if (isLoserMe && typeof data.loserRating === "number") {
          myRating = data.loserRating;
          if (typeof myStats !== "undefined" && typeof data.loserLosses === "number") {
            myStats.losses = data.loserLosses;
          }
          if (typeof saveRatingAndTitles === "function") saveRatingAndTitles();
        }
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

      if (typeof fetchAndRenderRanking === "function") {
        fetchAndRenderRanking(20, false);
      }
      if (typeof updateRankedQueueUI === "function") {
        updateRankedQueueUI();
      }
      break;
    }

    case "ranked_queue": {
      if (typeof rankedQueueEntries !== "undefined" && rankedQueueEntries && data.entry && data.entry.role) {
        const r = Number(data.entry.role);
        if (data.active === false) {
          delete rankedQueueEntries[r];
        } else {
          rankedQueueEntries[r] = data.entry;
          if (typeof rankedRosterProfiles !== "undefined" && rankedRosterProfiles) {
            rankedRosterProfiles[r] = {
              role: r,
              name: sanitizePlayerName(data.entry.name, r),
              rating: Number(data.entry.rating) || (typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500),
              title: data.entry.title || "rookie"
            };
          }
        }
        if (typeof updateRankedQueueUI === "function") updateRankedQueueUI();
        if (typeof attemptNearestRatingMatch === "function") attemptNearestRatingMatch();
      }
      break;
    }

    case "ranked_matched": {
      if (data.pair) {
        const a = Number(data.pair.a);
        const b = Number(data.pair.b);
        if (typeof lastRankedOpponentRole !== "undefined") {
          if (myRole === a && b > 0) lastRankedOpponentRole = b;
          else if (myRole === b && a > 0) lastRankedOpponentRole = a;
        }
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
      if (typeof isInRankedQueue !== "undefined") isInRankedQueue = false;
      if (typeof activeRankedPair !== "undefined") activeRankedPair = null;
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
    rating: typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500,
    title: "rookie",
    active: false,
    spectator: false,
    x: spawnX, y: 120, w: 30, h: 38,
    vx: 0, vy: 0, facing: role === 1 ? 1 : -1,
    jumps: 2, onGround: false, onIce: false,
    percent: 0, stocks: typeof MAX_STOCK !== "undefined" ? MAX_STOCK : 3,
    atkTimer: 0, cooldown: 0, atkType: null, atkDir: "side", hasHit: false,
    smashCharging: false, smashChargeStart: 0, smashChargeRatio: 0, smashPendingStop: false,
    enhanceLevel: 0, hammerCharge: 0, critReady: false, critActive: false,
    critStartedAt: 0, critLightHitsAfterExpiry: 0,
    guardianHits: 0, invincibleTimer: 0,
    hasClone: false, mp: typeof MAX_MP !== "undefined" ? MAX_MP : 100, magicMode: "fire", trapMode: "stun", lastTrapAt: 0,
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
  const defaultRating = typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500;
  const keepName = isBot
    ? `CPU Lv.${botLevel}`
    : ((role === myRole) ? sanitizePlayerName(myName, role) : sanitizePlayerName(p ? p.name : "", role));
  const keepColor = (role === myRole && !isBot) ? sanitizeColorHex(myColor, role) : sanitizeColorHex(p ? p.color : "", role);
  const keepRating = (role === myRole && !isBot) ? (typeof myRating !== "undefined" ? myRating : defaultRating) : (p && p.rating ? p.rating : defaultRating);
  const keepTitle = (role === myRole && !isBot) ? (typeof equippedTitle !== "undefined" ? equippedTitle : "rookie") : (p && p.title ? p.title : "rookie");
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
  const fallbackSpawns = [
    { x: 320, y: 120, facing: 1 },
    { x: 700, y: 120, facing: -1 },
    { x: 460, y: 120, facing: 1 },
    { x: 580, y: 120, facing: -1 }
  ];
  const spawns = (st && Array.isArray(st.spawns) && st.spawns.length > 0)
    ? st.spawns
    : fallbackSpawns;
  const participants = getParticipantRoles();
  const maxStock = typeof MAX_STOCK !== "undefined" ? MAX_STOCK : 3;
  participants.forEach((r, idx) => {
    const p = players[r];
    if (!p) return;
    const rawSp = spawns[idx % spawns.length];
    const fb = fallbackSpawns[idx % fallbackSpawns.length];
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
    if (typeof activeRankedPair !== "undefined" && activeRankedPair && activeRankedPair.a && activeRankedPair.b) {
      const a = Number(activeRankedPair.a);
      const b = Number(activeRankedPair.b);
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
  if (!isRankedRoom() || typeof activeRankedPair === "undefined" || !activeRankedPair) return [];
  return [Number(activeRankedPair.a), Number(activeRankedPair.b)].filter(r => isCombatSlotRole(r));
}

function isHost() {
  if (isPracticeMode || isPublicLobbyRoom() || isRankedRoom()) return false;
  if (fixedHostThisPc) return myRole === 1;
  return activeRoles.length > 0 && activeRoles[0] === myRole;
}

function getHostRole() {
  if (isPracticeMode || isPublicLobbyRoom() || isRankedRoom()) return 0;
  if (fixedHostThisPc) return 1;
  return activeRoles.length > 0 ? activeRoles[0] : 0;
}

function isHostPresentInList(list) {
  if (!Array.isArray(list) || list.length === 0) return false;
  if (fixedHostThisPc) return list.includes(1);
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
  if (typeof rankedRosterProfiles !== "undefined" && rankedRosterProfiles[role] && rankedRosterProfiles[role].name) {
    return sanitizePlayerName(rankedRosterProfiles[role].name, role);
  }
  return `Player${role}`;
}

function getRatingOfRole(role) {
  const defaultRating = typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500;
  if (role === myRole && !isPracticeMode && typeof myRating !== "undefined") return myRating;
  const maxP = getMaxBattlePlayersCount();
  if (role >= 1 && role <= maxP && players[role] && typeof players[role].rating === "number") {
    return players[role].rating;
  }
  if (typeof rankedRosterProfiles !== "undefined" && rankedRosterProfiles[role] && typeof rankedRosterProfiles[role].rating === "number") {
    return rankedRosterProfiles[role].rating;
  }
  return defaultRating;
}

function getTitleOfRole(role) {
  if (role === myRole && !isPracticeMode && typeof equippedTitle !== "undefined") return equippedTitle;
  const maxP = getMaxBattlePlayersCount();
  if (role >= 1 && role <= maxP && players[role] && typeof TITLE_CATALOG !== "undefined" && TITLE_CATALOG[players[role].title]) {
    return players[role].title;
  }
  if (typeof rankedRosterProfiles !== "undefined" && rankedRosterProfiles[role] && typeof TITLE_CATALOG !== "undefined" && TITLE_CATALOG[rankedRosterProfiles[role].title]) {
    return rankedRosterProfiles[role].title;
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

  const curTitle = typeof equippedTitle !== "undefined" ? equippedTitle : "rookie";
  const payload = {
    type: "chat",
    sender: sanitizePlayerName(myName, myRole || 1),
    color: sanitizeColorHex(myColor, myRole || 1),
    title: curTitle,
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

function getHammerRemainingAbsSec(p, nowMs = performance.now()) {
  if (!p || !p.critReady || !p.critStartedAt) return 0;
  const absSec = typeof HAMMER_ABS_CRIT_SEC !== "undefined"
    ? HAMMER_ABS_CRIT_SEC
    : (typeof HAMMER_CRIT_ABS_DURATION_MS !== "undefined" ? HAMMER_CRIT_ABS_DURATION_MS / 1000 : 5);
  const elapsedSec = (nowMs - p.critStartedAt) / 1000;
  return Math.max(0, absSec - elapsedSec);
}

function isHammerAbsoluteCritMode(p, nowMs = performance.now()) {
  return Boolean(p && p.charKey === "hammer" && p.critReady && getHammerRemainingAbsSec(p, nowMs) > 0);
}

function isHammerCritState(p, nowMs = performance.now()) {
  if (!p || p.charKey !== "hammer" || !p.critReady) return false;
  if (isHammerAbsoluteCritMode(p, nowMs)) return true;
  const limit = typeof HAMMER_EXPIRED_LIGHT_LIMIT !== "undefined"
    ? HAMMER_EXPIRED_LIGHT_LIMIT
    : (typeof HAMMER_EXPIRED_LIGHT_RESET_COUNT !== "undefined" ? HAMMER_EXPIRED_LIGHT_RESET_COUNT : 2);
  return (p.critLightHitsAfterExpiry || 0) < limit;
}

function handleHammerIncomingHit(p, wasSmash, wasLight, nowMs = performance.now()) {
  if (!p || p.charKey !== "hammer") return { changed: false };
  const limit = typeof HAMMER_EXPIRED_LIGHT_LIMIT !== "undefined"
    ? HAMMER_EXPIRED_LIGHT_LIMIT
    : (typeof HAMMER_EXPIRED_LIGHT_RESET_COUNT !== "undefined" ? HAMMER_EXPIRED_LIGHT_RESET_COUNT : 2);
  const threshold = typeof HAMMER_CRIT_THRESHOLD !== "undefined" ? HAMMER_CRIT_THRESHOLD : 120;

  if (p.critReady) {
    if (!isHammerAbsoluteCritMode(p, nowMs) && wasLight) {
      p.critLightHitsAfterExpiry = (p.critLightHitsAfterExpiry || 0) + 1;
      if (p.critLightHitsAfterExpiry >= limit) {
        p.critReady = false;
        p.critActive = false;
        p.critStartedAt = 0;
        p.critLightHitsAfterExpiry = 0;
        p.hammerCharge = 0;
      }
      return { changed: true };
    }
    return { changed: false };
  }
  const gain = wasSmash ? 40 : (wasLight ? 20 : 15);
  p.hammerCharge = Math.min(threshold, (p.hammerCharge || 0) + gain);
  if (p.hammerCharge >= threshold) {
    p.critReady = true;
    p.critStartedAt = nowMs;
    p.critLightHitsAfterExpiry = 0;
  }
  return { changed: true };
}

function handleHammerHitProgress(p, wasCrit) {
  if (!p || p.charKey !== "hammer") return;
  if (wasCrit) {
    p.critReady = false;
    p.critActive = false;
    p.critStartedAt = 0;
    p.critLightHitsAfterExpiry = 0;
    p.hammerCharge = 0;
  }
}

function addUltimateGauge(p, amount) {
  if (!p || isUltimatesDisabled()) return;
  const maxG = typeof ULTIMATE_MAX_GAUGE !== "undefined" ? ULTIMATE_MAX_GAUGE : 500;
  p.ultGauge = Math.min(maxG, Math.max(0, (p.ultGauge || 0) + amount));
}

function canUseUltimateAction(p) {
  if (!p || isUltimatesDisabled()) return false;
  const maxG = typeof ULTIMATE_MAX_GAUGE !== "undefined" ? ULTIMATE_MAX_GAUGE : 500;
  if ((p.ultGauge || 0) < maxG) return false;
  if (p.stun > 0 || p.frozen || p.burnedOut || p.shielding) return false;
  return true;
}

function executeUltimateForEntity(actor) {
  if (!canUseUltimateAction(actor)) return false;
  actor.ultGauge = 0;
  actor.atkTimer = 24;
  actor.atkType = "ult";
  actor.atkDir = "side";
  actor.hasHit = false;
  actor.cooldown = 28;
  actor.invincibleTimer = Math.max(actor.invincibleTimer || 0, 36);

  const cx = actor.x + actor.w * 0.5;
  const cy = actor.y + actor.h * 0.5;
  const dir = actor.facing || 1;
  const color = getColorOfRole(actor.role);

  const fx = {
    ownerRole: actor.role,
    charKey: actor.charKey,
    x: cx,
    y: cy,
    dir,
    color,
    life: 28,
    maxLife: 28
  };
  ultEffects.push(fx);
  if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: "ult_fx", fx }));
  }

  if (actor.charKey === "mage" || actor.charKey === "elementalist") {
    const beamObj = {
      ownerRole: actor.role,
      mode: "ult_beam",
      x: dir === 1 ? actor.x + actor.w : actor.x - 420,
      y: actor.y - 10,
      w: 420,
      h: actor.h + 20,
      dir,
      color: actor.charKey === "elementalist" ? "#fde047" : "#e879f9",
      dmg: 28,
      basePower: 18.5,
      upAngleMult: 0.78,
      pierceGuard: true,
      wasUlt: true,
      hitRoles: [],
      hitCloneOwners: [],
      life: 22,
      maxLife: 22
    };
    beams.push(beamObj);
    if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "beam", beam: beamObj }));
    }
    if (actor.charKey === "elementalist") {
      actor.mp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
    }
  } else if (actor.charKey === "enhancer") {
    const maxLv = (typeof ENHANCE_LEVELS !== "undefined" && Array.isArray(ENHANCE_LEVELS)) ? ENHANCE_LEVELS.length - 1 : 5;
    actor.enhanceLevel = Math.min(maxLv, (actor.enhanceLevel || 0) + 2);
    actor.jumps = getMaxJumpsForPlayer(actor);
    actor.percent = Math.max(0, (actor.percent || 0) - 25);
  } else if (actor.charKey === "summoner") {
    trySummonCloneForRole(actor.role);
  }

  const blastBox = {
    x: cx - 125,
    y: cy - 95,
    w: 250,
    h: 190
  };
  const dmg = actor.charKey === "hammer" ? 32 : 24;
  const basePower = actor.charKey === "hammer" ? 19.5 : 16.5;
  const maxP = getMaxBattlePlayersCount();

  for (let r = 1; r <= maxP; r++) {
    if (r === actor.role || isSameTeam(actor.role, r) || isRoleSpectating(r)) continue;
    const target = players[r];
    if (!target || !target.active || target.spectator || (target.stocks || 0) <= 0) continue;
    if (typeof rectsOverlap === "function" && rectsOverlap(blastBox, target)) {
      const hitDir = (target.x + target.w * 0.5) >= cx ? 1 : -1;
      sendHitFromActorToTarget(actor.role, r, dmg, basePower, hitDir, null, 0.78, {
        pierceGuard: true,
        wasUlt: true
      });
    }
  }
  if (typeof checkHitEnemyClonesByBoxForActor === "function") {
    checkHitEnemyClonesByBoxForActor(actor.role, blastBox, dmg, basePower, dir, null, 0.78, null, cx, cy, true, {
      pierceGuard: true,
      wasUlt: true
    });
  }

  if (actor.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(actor, true);
  return true;
}

function updateUltEffects(dtScale) {
  for (let i = ultEffects.length - 1; i >= 0; i--) {
    ultEffects[i].life -= dtScale;
    if (ultEffects[i].life <= 0) ultEffects.splice(i, 1);
  }
}

function drawUltEffects() {
  if (!ctx) return;
  for (const fx of ultEffects) {
    const progress = 1 - Math.max(0, fx.life / (fx.maxLife || 28));
    const radius = 24 + progress * 105;
    const alpha = Math.max(0.1, fx.life / (fx.maxLife || 28));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = fx.color || "#fde047";
    ctx.fillStyle = "rgba(253, 224, 71, 0.14)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function getEffectiveLightStats(p, spec) {
  let dmg = spec.lightDmg || 8;
  let basePower = spec.lightPower || 6;
  if (p.charKey === "enhancer" && p.enhanceLevel > 0 && typeof ENHANCE_LEVELS !== "undefined" && Array.isArray(ENHANCE_LEVELS)) {
    const lvInfo = ENHANCE_LEVELS[Math.min(p.enhanceLevel, ENHANCE_LEVELS.length - 1)];
    if (lvInfo) {
      dmg = Math.round(dmg * (lvInfo.dmgMult || 1));
      basePower *= (lvInfo.powerMult || 1);
    }
  }
  return { dmg, basePower };
}

function canUseStandardLight(p) {
  if (!p || p.stocks <= 0 || p.stun > 0 || p.frozen || p.burnedOut || p.shielding || p.smashCharging || p.smashPendingStop) return false;
  return p.cooldown <= 0 && p.atkTimer <= 0;
}

function canUseStandardSmash(p) {
  if (!p || p.stocks <= 0 || p.stun > 0 || p.frozen || p.burnedOut || p.shielding) return false;
  return p.cooldown <= 0 && p.atkTimer <= 0;
}

function canUseEnhanceAction(p) {
  if (!p || p.charKey !== "enhancer" || p.stocks <= 0) return false;
  if (p.stun > 0 || p.frozen || p.burnedOut || p.shielding || p.smashCharging || p.smashPendingStop) return false;
  const maxLv = (typeof ENHANCE_LEVELS !== "undefined" && Array.isArray(ENHANCE_LEVELS)) ? ENHANCE_LEVELS.length - 1 : 5;
  return p.cooldown <= 0 && (p.enhanceLevel || 0) < maxLv;
}

function tryEnhanceSelfForEntity(p) {
  if (!canUseEnhanceAction(p)) return false;
  p.enhanceLevel = (p.enhanceLevel || 0) + 1;
  p.jumps = getMaxJumpsForPlayer(p);
  p.cooldown = 18;
  if (typeof spawnHitSpark === "function") spawnHitSpark(p.x + p.w * 0.5, p.y + p.h * 0.5, "#60a5fa", 10);
  if (p.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(p, true);
  return true;
}

function canUseSummonAction(p) {
  if (!p || p.charKey !== "summoner" || p.stocks <= 0) return false;
  if (p.stun > 0 || p.frozen || p.burnedOut || p.shielding || p.smashCharging || p.smashPendingStop) return false;
  return p.cooldown <= 0 && !p.hasClone && !clones[p.role];
}

function trySummonCloneForRole(role) {
  const p = players[role];
  if (!canUseSummonAction(p)) return false;
  const dir = p.facing || 1;
  const cl = {
    ownerRole: role,
    charKey: p.charKey,
    active: true,
    x: p.x - dir * 38,
    y: p.y,
    w: p.w,
    h: p.h,
    vx: 0,
    vy: 0,
    facing: dir,
    percent: 0,
    stun: 0,
    atkTimer: 0,
    cooldown: 24,
    atkType: null,
    atkDir: "side",
    hammerCharge: 0,
    critReady: false,
    critActive: false,
    critStartedAt: 0,
    critLightHitsAfterExpiry: 0
  };
  clones[role] = cl;
  p.hasClone = true;
  p.cooldown = 24;
  if (typeof spawnHitSpark === "function") spawnHitSpark(cl.x + cl.w * 0.5, cl.y + cl.h * 0.5, "#2dd4bf", 10);
  if (role === myRole && !isPracticeMode) {
    if (typeof sendCloneSync === "function") sendCloneSync(cl);
    if (typeof sendMyState === "function") sendMyState(p, true);
  }
  return true;
}

function canUseTrapAction(p, nowMs = performance.now()) {
  if (!p || p.charKey !== "trapper" || p.stocks <= 0) return false;
  if (p.stun > 0 || p.frozen || p.burnedOut || p.shielding || p.smashCharging || p.smashPendingStop) return false;
  if (p.cooldown > 0) return false;
  const maxTraps = typeof MAX_TRAPS_PER_PLAYER !== "undefined" ? MAX_TRAPS_PER_PLAYER : 3;
  const cdMs = typeof TRAP_PLACE_COOLDOWN_MS !== "undefined" ? TRAP_PLACE_COOLDOWN_MS : 800;
  const activeCount = traps.filter(t => t.ownerRole === p.role).length;
  if (activeCount >= maxTraps) return false;
  return (nowMs - (p.lastTrapAt || 0)) >= cdMs;
}

function cycleTrapMode(p) {
  if (!p || p.charKey !== "trapper") return;
  p.trapMode = p.trapMode === "stun" ? "wind" : "stun";
  if (p.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(p, true);
}

function tryPlaceTrapForEntity(p, nowMs = performance.now()) {
  if (!canUseTrapAction(p, nowMs)) return false;
  const mode = p.trapMode === "wind" ? "wind" : "stun";
  const trapObj = {
    id: `trap_${p.role}_${nowMs}_${Math.floor(Math.random() * 10000)}`,
    ownerRole: p.role,
    mode,
    x: p.x + p.w * 0.5 - 16,
    y: p.y + p.h - 12,
    w: 32,
    h: 12,
    facing: p.facing || 1,
    placedAt: nowMs,
    lifeFrames: 600
  };
  traps.push(trapObj);
  p.lastTrapAt = nowMs;
  p.cooldown = 16;
  if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: "trap_place", trap: trapObj }));
  }
  if (p.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(p, true);
  return true;
}

function getMagicCycleList() {
  if (typeof MAGIC_CYCLE !== "undefined" && Array.isArray(MAGIC_CYCLE) && MAGIC_CYCLE.length > 0) {
    return MAGIC_CYCLE;
  }
  if (typeof MAGIC_MODES !== "undefined" && Array.isArray(MAGIC_MODES) && MAGIC_MODES.length > 0) {
    return MAGIC_MODES;
  }
  return ["fire", "ice", "heal", "magic"];
}

function cycleElementMagic(p) {
  if (!p || p.charKey !== "elementalist") return;
  const cycle = getMagicCycleList();
  const idx = cycle.indexOf(p.magicMode);
  p.magicMode = cycle[(idx + 1 + cycle.length) % cycle.length];
  if (p.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(p, true);
}

function castSelectedElementMagic(p) {
  if (!p || p.charKey !== "elementalist" || p.stocks <= 0) return false;
  if (p.stun > 0 || p.frozen || p.burnedOut || p.shielding || p.smashCharging || p.smashPendingStop) return false;
  if (p.cooldown > 0) return false;

  const cycle = getMagicCycleList();
  const mode = cycle.includes(p.magicMode) ? p.magicMode : cycle[0];
  const info = (typeof MAGIC_INFO !== "undefined" && MAGIC_INFO && MAGIC_INFO[mode]) ? MAGIC_INFO[mode] : { cost: 20, color: "#c084fc" };
  const mp = p.mp || 0;
  const maxMp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
  const maxP = getMaxBattlePlayersCount();

  if (mode === "mp_charge" || mode === "magic") {
    p.mp = Math.min(maxMp, mp + 45);
    p.cooldown = 20;
    if (typeof spawnHitSpark === "function") spawnHitSpark(p.x + p.w * 0.5, p.y + p.h * 0.5, info.color || "#c084fc", 10);
    if (p.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(p, true);
    return true;
  }

  if (mode === "heal") {
    const cost = info.cost || 25;
    if (mp < cost) return false;
    p.mp = mp - cost;
    p.percent = Math.max(0, (p.percent || 0) - 22);
    p.cooldown = 24;
    const beamObj = {
      ownerRole: p.role,
      mode: "heal",
      x: p.x - 10,
      y: p.y - 10,
      w: p.w + 20,
      h: p.h + 20,
      dir: p.facing || 1,
      hitRoles: [],
      hitCloneOwners: [],
      life: 16,
      maxLife: 16
    };
    beams.push(beamObj);
    if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "beam", beam: beamObj }));
    }
    if (p.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(p, true);
    return true;
  }

  if (mode === "fire" || mode === "ice") {
    const cost = info.cost || 20;
    if (mp < cost) return false;
    p.mp = mp - cost;
    p.cooldown = 18;
    const dir = p.facing || 1;
    const proj = {
      ownerRole: p.role,
      mode,
      x: dir === 1 ? p.x + p.w + 2 : p.x - 22,
      y: p.y + 10,
      w: 20,
      h: 16,
      vx: dir * 9.5,
      vy: 0,
      dir,
      dmg: mode === "fire" ? 11 : 9,
      basePower: mode === "fire" ? 11.5 : 8.5,
      effect: mode === "fire" ? "burn" : "freeze",
      upAngleMult: 0.62,
      pierceGuard: false,
      hitRoles: [],
      hitCloneOwners: [],
      life: 65
    };
    projectiles.push(proj);
    if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "projectile", proj }));
    }
    if (p.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(p, true);
    return true;
  }

  if (mode === "madante") {
    if (mp < 20) return false;
    const spentMp = mp;
    p.mp = 0;
    p.cooldown = 36;
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    const radius = Math.min(260, 75 + spentMp * 1.85);
    const dmg = Math.max(12, Math.round(spentMp * 0.34));
    const power = Math.min(22, 8.0 + spentMp * 0.13);

    const ringObj = {
      ownerRole: p.role,
      cx,
      cy,
      maxRadius: radius,
      spentMp,
      life: 24,
      maxLife: 24
    };
    ringEffects.push(ringObj);
    if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "ring", ring: ringObj }));
    }

    const blastRect = { x: cx - radius, y: cy - radius, w: radius * 2, h: radius * 2 };
    for (let r = 1; r <= maxP; r++) {
      if (r === p.role || isSameTeam(p.role, r) || isRoleSpectating(r)) continue;
      const target = players[r];
      if (!target || !target.active || target.spectator || (target.stocks || 0) <= 0) continue;
      const tcx = target.x + target.w * 0.5;
      const tcy = target.y + target.h * 0.5;
      const dist = Math.hypot(tcx - cx, tcy - cy);
      if (dist <= radius) {
        const hitDir = tcx >= cx ? 1 : -1;
        sendHitFromActorToTarget(p.role, r, dmg, power, hitDir, null, 0.78, { pierceGuard: true });
      }
    }
    if (typeof checkHitEnemyClonesByBoxForActor === "function") {
      checkHitEnemyClonesByBoxForActor(p.role, blastRect, dmg, power, p.facing || 1, null, 0.78, null, cx, cy, true, { pierceGuard: true });
    }

    if (p.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(p, true);
    return true;
  }

  return false;
}

function executeAttackForEntity(actor, isSmash, chargeRatio = 0, dirInput = null, nowMs = performance.now()) {
  if (!actor) return;
  let atkDir = "side";
  if (!isSmash && dirInput === "up") {
    atkDir = "up";
  } else if (!isSmash && dirInput === "down") {
    atkDir = "down";
  } else if (!isSmash && (dirInput === "left" || dirInput === "right")) {
    actor.facing = dirInput === "right" ? 1 : -1;
    atkDir = "side";
  }

  actor.atkDir = atkDir;
  actor.atkType = isSmash ? "smash" : "light";
  actor.atkTimer = isSmash ? 18 : 11;
  actor.cooldown = isSmash ? 24 : 13;
  actor.hasHit = false;

  const isHammerCrit = actor.charKey === "hammer" && isSmash && isHammerCritState(actor, nowMs);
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
      ws.send(JSON.stringify({ type: "beam", beam: beamObj }));
    }
  }

  if (actor.role === myRole && !isPracticeMode && typeof sendMyState === "function") sendMyState(actor, true);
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
      if (typeof spawnHitSpark === "function") spawnHitSpark(pr.x + pr.w * 0.5, pr.y + pr.h * 0.5, pr.mode === "fire" ? "#fb923c" : "#7dd3fc", 6);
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
    const dmg = bm.mode === "ult_beam" ? (bm.dmg || 28) : 10;
    const power = bm.mode === "ult_beam" ? (bm.basePower || 18.5) : 9.5;
    const upMult = bm.upAngleMult !== undefined ? bm.upAngleMult : 0.62;
    const pierce = !!bm.pierceGuard;
    const wasUlt = !!bm.wasUlt;

    for (let r = 1; r <= maxP; r++) {
      if (r === bm.ownerRole || isSameTeam(bm.ownerRole, r) || isRoleSpectating(r)) continue;
      bm.hitRoles = bm.hitRoles || [];
      if (bm.hitRoles.includes(r)) continue;
      const target = players[r];
      if (!target || !target.active || target.spectator || (target.stocks || 0) <= 0) continue;
      if (typeof rectsOverlap === "function" && rectsOverlap(clipped, target)) {
        bm.hitRoles.push(r);
        sendHitFromActorToTarget(bm.ownerRole, r, dmg, power, bm.dir || 1, null, upMult, {
          pierceGuard: pierce,
          wasUlt
        });
      }
    }
    if (typeof checkHitEnemyClonesByBoxForActor === "function") {
      checkHitEnemyClonesByBoxForActor(bm.ownerRole, clipped, dmg, power, bm.dir || 1, null, upMult, bm.hitCloneOwners, null, null, true, {
        pierceGuard: pierce,
        wasUlt
      });
    }
  }

  for (let i = ringEffects.length - 1; i >= 0; i--) {
    ringEffects[i].life -= dtScale;
    if (ringEffects[i].life <= 0) ringEffects.splice(i, 1);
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

function updateTrapsAndEffects(dtScale) {
  const maxP = getMaxBattlePlayersCount();
  for (let i = traps.length - 1; i >= 0; i--) {
    const tr = traps[i];
    tr.lifeFrames -= dtScale;
    if (tr.lifeFrames <= 0) {
      traps.splice(i, 1);
      continue;
    }

    let triggered = false;
    for (let r = 1; r <= maxP; r++) {
      if (r === tr.ownerRole || isSameTeam(tr.ownerRole, r) || isRoleSpectating(r)) continue;
      const target = players[r];
      if (!target || !target.active || target.spectator || (target.stocks || 0) <= 0) continue;
      if (typeof rectsOverlap === "function" && rectsOverlap(tr, target)) {
        triggered = true;
        if (tr.mode === "wind") {
          const dir = (target.x + target.w * 0.5) >= (tr.x + tr.w * 0.5) ? 1 : -1;
          sendHitFromActorToTarget(tr.ownerRole, r, 8, 13.0, dir, "trap_wind", 0.65, {});
        } else {
          sendHitFromActorToTarget(tr.ownerRole, r, 4, 0, tr.facing || 1, "trap_stun_2s", 0.5, {});
        }
        break;
      }
    }

    if (triggered) {
      const eff = {
        ownerRole: tr.ownerRole,
        mode: tr.mode,
        x: tr.x + tr.w * 0.5,
        y: tr.y + tr.h * 0.5,
        life: 18,
        maxLife: 18
      };
      trapEffects.push(eff);
      if (!isPracticeMode && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "trap_detonate", trapId: tr.id, effectObj: eff }));
      }
      traps.splice(i, 1);
    }
  }

  for (let i = trapEffects.length - 1; i >= 0; i--) {
    trapEffects[i].life -= dtScale;
    if (trapEffects[i].life <= 0) trapEffects.splice(i, 1);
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
    ws.send(JSON.stringify({ type: "gameover", info }));
  }
  finishGame(info);
}

function finishGame(info) {
  clearTimers();
  phase = "gameover";
  const finalInfo = Object.assign({}, info);
  if (isRankedRoom() && !isPracticeMode && typeof applyRankedResultDelta === "function") {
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
        if (typeof activeRankedPair !== "undefined") activeRankedPair = null;
        isSpectator = true;
        phase = "map_select";
        resetPlayersForNewMatch();
        syncActivePlayersFromRoles();
        updateLoopUI();
        if (typeof updateRankedQueueUI === "function") updateRankedQueueUI();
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
  if (typeof activeRankedPair !== "undefined") {
    activeRankedPair = { a, b, stageKey: pair.stageKey || "battlefield" };
  }
  if (typeof isInRankedQueue !== "undefined") isInRankedQueue = false;
  if (typeof rankedQueuedSinceMs !== "undefined") rankedQueuedSinceMs = 0;
  if (typeof rankedQueueEntries !== "undefined") {
    delete rankedQueueEntries[a];
    delete rankedQueueEntries[b];
  }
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
    ws.send(JSON.stringify({ type: "mode", mode: gameMode }));
  }
}

function setStage(nextStageKey, broadcast = true) {
  if (typeof STAGES === "undefined" || !STAGES[nextStageKey]) return;
  if (isRankedRoom() && typeof RANKED_STAGE_KEYS !== "undefined" && !RANKED_STAGE_KEYS.includes(nextStageKey)) return;
  currentStageKey = nextStageKey;
  if (stageSelectEl) stageSelectEl.value = currentStageKey;
  stageElapsedSec = 0;
  if (phase !== "playing") {
    positionPlayersAtSpawn();
  }
  updateLoopUI();
  if (broadcast && !isPracticeMode && !isPublicLobbyRoom() && !isRankedRoom() && ws && ws.readyState === WebSocket.OPEN && myRole !== 0) {
    ws.send(JSON.stringify({ type: "stage", stageKey: currentStageKey }));
  }
}

function updatePassphraseUI() {
  if (chatSidebarEl) {
    chatSidebarEl.classList.toggle("hidden", !hasEnteredLobby);
  }
  if (chatSidebarSubEl) {
    if (isPracticeMode) chatSidebarSubEl.textContent = "練習場";
    else if (isRankedRoom()) chatSidebarSubEl.textContent = "レート戦";
    else if (isPublicLobbyRoom()) chatSidebarSubEl.textContent = "公開ロビー";
    else chatSidebarSubEl.textContent = currentPassphrase || "ルーム";
  }

  if (rankedQueueRowEl) {
    rankedQueueRowEl.classList.toggle("hidden", !hasEnteredLobby || !isRankedRoom());
  }
  if (practiceControlRowEl) {
    practiceControlRowEl.classList.toggle("hidden", !hasEnteredLobby || !isPracticeMode);
  }
  if (practiceBotRowEl) {
    practiceBotRowEl.classList.toggle("hidden", !hasEnteredLobby || !isPracticeMode);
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
  if (typeof updateRankedQueueUI === "function") updateRankedQueueUI();
}

function updateLoopUI() {
  const showBattleControls = hasEnteredLobby && !isPublicLobbyRoom() && !entryBlockedByHost && !isRoomFullBlocked;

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
    hostLockBtnEl.textContent = fixedHostThisPc ? "🔒 固定ホスト" : "🔓 固定ホスト";
    hostLockBtnEl.classList.toggle("ready-active", fixedHostThisPc);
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
  clearTimers();
  isPracticeMode = true;
  isPracticeStopped = false;
  isPracticeReady = false;
  if (typeof isInRankedQueue !== "undefined") isInRankedQueue = false;
  if (typeof rankedQueuedSinceMs !== "undefined") rankedQueuedSinceMs = 0;
  if (typeof activeRankedPair !== "undefined") activeRankedPair = null;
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
  isPracticeMode = false;
  isPracticeStopped = false;
  isPracticeReady = false;
  if (typeof isInRankedQueue !== "undefined") isInRankedQueue = false;
  if (typeof rankedQueuedSinceMs !== "undefined") rankedQueuedSinceMs = 0;
  if (typeof activeRankedPair !== "undefined") activeRankedPair = null;
  if (typeof connectToPassphrase === "function") connectToPassphrase("", true);
}

function enterRankedMode() {
  isPracticeMode = false;
  isPracticeStopped = false;
  isPracticeReady = false;
  const rankedId = typeof RANKED_ROOM_ID !== "undefined" ? RANKED_ROOM_ID : "ranked";
  if (typeof connectToPassphrase === "function") connectToPassphrase(rankedId, false);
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
    const maxChargeMs = typeof SMASH_MAX_CHARGE_MS !== "undefined" ? SMASH_MAX_CHARGE_MS : 1000;
    const elapsed = Math.max(0, nowMs - (me.smashChargeStart || nowMs));
    me.smashChargeRatio = Math.min(1, elapsed / maxChargeMs);
    if (typeof applySmashChargeMovementLock === "function") applySmashChargeMovementLock(me, dtScale);
  }

  if (me.stun <= 0 && !me.shielding && !me.smashCharging && !me.smashPendingStop) {
    const moveAcc = typeof getSmashLikeMoveAcc === "function" ? getSmashLikeMoveAcc(me, spec) : 1.1;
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

  if (me.smashCharging) {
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

  if (me.smashCharging) {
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
      const upMult = (!hb.isSmash && hb.atkDir === "up") ? 0.95 : (hb.isSmash ? 0.78 : 0.65);
      const hitMeta = {
        wasSmash: hb.isSmash,
        wasLight: !hb.isSmash,
        pierceGuard: hb.isSmash && me.charKey === "hammer"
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
  if (typeof updateHitSparks === "function") updateHitSparks(dtScale);
  updateUltEffects(dtScale);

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
        updateTrapsAndEffects(dtScale);
        checkMatchEndCondition();
      }
    } else if (!isPublicLobbyRoom() && !entryBlockedByHost && !isRoomFullBlocked) {
      if (!isSpectator && !isRoleSpectating(myRole) && myRole >= 1 && myRole <= maxP) {
        updateLocalPlayer(players[myRole], dtScale, nowMs);
      }
      updateClones(dtScale);
      updateProjectilesAndBeams(dtScale);
      updateBurnDebuffs(dtScale);
      updateTrapsAndEffects(dtScale);
      checkMatchEndCondition();
    }
  } else if (phase === "map_select" || phase === "char_select" || phase === "countdown") {
    if (isRankedRoom() && typeof isInRankedQueue !== "undefined" && isInRankedQueue) {
      if (typeof updateRankedQueueUI === "function") updateRankedQueueUI();
      if (typeof attemptNearestRatingMatch === "function") attemptNearestRatingMatch();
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
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (e) => {
  if (!hasEnteredLobby) return;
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
    if (me.charKey === "enhancer") tryEnhanceSelfForEntity(me);
    else if (me.charKey === "summoner") trySummonCloneForRole(me.role);
    else if (me.charKey === "trapper") tryPlaceTrapForEntity(me, performance.now());
    else if (me.charKey === "elementalist") castSelectedElementMagic(me);
  }

  if (firstPress && (code === "KeyI" || code === "KeyV")) {
    if (me.charKey === "elementalist") cycleElementMagic(me);
    else if (me.charKey === "trapper") cycleTrapMode(me);
  }

  if (firstPress && code === "KeyU") {
    executeUltimateForEntity(me);
  }
});

window.addEventListener("keyup", (e) => {
  const code = e.code;
  keys[code] = false;

  const maxP = getMaxBattlePlayersCount();
  if (!hasEnteredLobby || phase !== "playing" || isSpectator || isRoleSpectating(myRole)) return;
  if (myRole < 1 || myRole > maxP) return;
  const me = players[myRole];
  if (!me || me.spectator) return;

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
  const typedName = (gateNameInputEl ? gateNameInputEl.value : "").trim().slice(0, 14);
  myName = loggedInUsername
    ? sanitizePlayerName(loggedInUsername, myRole || 1)
    : (typedName || myName || "Player");
  saveNicknameToStorage(myName);

  if (inlineNameInputEl) inlineNameInputEl.value = myName;
  if (typeof updateRatingBadge === "function") updateRatingBadge();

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
  if (loggedInUsername) {
    myName = sanitizePlayerName(loggedInUsername, myRole || 1);
    saveNicknameToStorage(myName);
    if (inlineNameInputEl) inlineNameInputEl.value = myName;
    if (gateNameInputEl) gateNameInputEl.value = myName;
    return;
  }
  const maxP = getMaxBattlePlayersCount();
  const nextName = (inlineNameInputEl ? inlineNameInputEl.value : "").trim().slice(0, 14);
  myName = nextName || "Player";
  saveNicknameToStorage(myName);
  if (inlineNameInputEl) inlineNameInputEl.value = myName;
  if (gateNameInputEl) gateNameInputEl.value = myName;

  if (myRole >= 1 && myRole <= maxP && players[myRole]) {
    players[myRole].name = sanitizePlayerName(myName, myRole);
  }
  if (typeof syncMyRankedProfile === "function") syncMyRankedProfile();
  else if (typeof sendProfileSync === "function") sendProfileSync();
  if (typeof updateRankedQueueUI === "function") updateRankedQueueUI();
}

function bindUiEvents() {
  const defaultRating = typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500;

  if (gateEnterBtnEl) {
    gateEnterBtnEl.addEventListener("click", enterArenaFromGate);
  }
  if (gateNameInputEl) {
    gateNameInputEl.addEventListener("keydown", (e) => {
      if (e.code === "Enter" || e.key === "Enter") {
        e.preventDefault();
        enterArenaFromGate();
      }
    });
  }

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
      if (typeof unlockedTitles !== "undefined" && Array.isArray(unlockedTitles) && unlockedTitles.includes(nextT)) {
        equippedTitle = nextT;
        syncTitleSelectStyle(titleSelectEl, equippedTitle);
        if (typeof saveRatingAndTitles === "function") saveRatingAndTitles();
        if (typeof syncMyRankedProfile === "function") syncMyRankedProfile();
        else if (typeof sendProfileSync === "function") sendProfileSync();
        if (typeof updateRankedQueueUI === "function") updateRankedQueueUI();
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
      if (!isRankedRoom() || phase === "playing" || phase === "countdown" || myRole === 0) return;
      if (typeof isInRankedQueue !== "undefined" && !isInRankedQueue) {
        isInRankedQueue = true;
        if (typeof rankedQueuedSinceMs !== "undefined") rankedQueuedSinceMs = performance.now();
        if (typeof rankedQueueEntries !== "undefined") {
          rankedQueueEntries[myRole] = {
            role: myRole,
            name: sanitizePlayerName(myName, myRole),
            rating: typeof myRating !== "undefined" ? myRating : defaultRating,
            title: typeof equippedTitle !== "undefined" ? equippedTitle : "rookie",
            queuedAt: performance.now(),
            lastOpponentRole: typeof lastRankedOpponentRole !== "undefined" ? lastRankedOpponentRole : 0
          };
        }
        if (typeof broadcastRankedQueueState === "function") broadcastRankedQueueState();
        if (typeof attemptNearestRatingMatch === "function") attemptNearestRatingMatch();
      } else {
        if (typeof isInRankedQueue !== "undefined") isInRankedQueue = false;
        if (typeof rankedQueuedSinceMs !== "undefined") rankedQueuedSinceMs = 0;
        if (typeof rankedQueueEntries !== "undefined") delete rankedQueueEntries[myRole];
        if (typeof broadcastRankedQueueState === "function") broadcastRankedQueueState();
      }
      if (typeof updateRankedQueueUI === "function") updateRankedQueueUI();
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
      fixedHostThisPc = !fixedHostThisPc;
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
        ws.send(JSON.stringify({ type: "ready_state", role: myRole, ready: readyRoles.has(myRole) }));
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

function init() {
  if (canvas && (!canvas.width || !canvas.height)) {
    canvas.width = 1080;
    canvas.height = 600;
  }
  if (inlineNameInputEl) inlineNameInputEl.value = myName;
  if (gateNameInputEl) gateNameInputEl.value = myName;

  renderColorPalette();
  populateCharSelects();
  populateStageSelect();
  populateBotLevelSelect();
  restoreChatHistoryForCurrentRoom();

  if (
    typeof syncTitleUnlockConditions === "function" &&
    typeof rebuildTitleSelectOptions === "function" &&
    typeof unlockedTitles !== "undefined" &&
    typeof equippedTitle !== "undefined"
  ) {
    syncTitleUnlockConditions();
    rebuildTitleSelectOptions();
    if (titleSelectEl) {
      titleSelectEl.value = equippedTitle;
      syncTitleSelectStyle(titleSelectEl, equippedTitle);
    }
  }

  if (typeof updateRatingBadge === "function") updateRatingBadge();
  updatePassphraseUI();
  updateLoopUI();
  bindUiEvents();
  bindAuthUiEvents();
  requestAnimationFrame(loop);
}

init();
