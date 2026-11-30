const MAX_BATTLE_PLAYERS = 4;
const MIN_PASSPHRASE_PLAYERS = 2;
const MAX_RANKED_ROOM_PLAYERS = 20;
const MAX_LOBBY_PLAYERS = 30;
const LOBBY_SECTION_NAME = "公開待機ロビー";
const RANKED_ROOM_ID = "__ranked_room__";
const RANKED_STAGE_KEYS = ["battlefield", "final"];
const DEFAULT_RATING = 1500;
const MAX_STOCK = 3;
const MAX_SHIELD = 160;
const MAX_MP = 100;
const HAMMER_CRIT_THRESHOLD = 120;
const HAMMER_HIT_GAIN = 20;
const HAMMER_CRIT_BONUS_DMG = 40;
const HAMMER_CRIT_ABS_DURATION_MS = 5000;
const HAMMER_HIT_SMASH_GAIN = 10;
const HAMMER_HIT_LIGHT_GAIN = 5;
const HAMMER_EXPIRED_LIGHT_RESET_COUNT = 2;
const GUARDIAN_INVINCIBLE_HITS = 5;
const GUARDIAN_INVINCIBLE_FRAMES = 180;
const RESPAWN_INVINCIBLE_FRAMES = 300;
const SUMMON_COOLDOWN_MS = 30000;
const SUMMON_CLONE_MAX_PERCENT = 100;
const SUMMON_CANDIDATES = ["fighter", "guardian", "mage"];
const COUNTDOWN_SECONDS = 10;
const RESULT_SECONDS = 3;
const STATE_SEND_INTERVAL_MS = 33;
const ENHANCE_MAX_LEVEL = 5;
const ENHANCE_COOLDOWN_MS = 10000;
const ULTIMATE_MAX_GAUGE = 500;
const ULTIMATE_HIT_GAIN = 4;
const ULTIMATE_HURT_GAIN = 2;
const SMASH_MAX_CHARGE_MS = 1200;

// スピード調整
const GRAVITY_ACCEL = 0.40;
const MAX_FALL_SPEED = 12.5;
const MAX_MOVE_SPEED = 4.2;
const KNOCKBACK_PERCENT_SCALE = 0.0155;
const KNOCKBACK_POWER_SCALE = 1.05;

const BLAST_LEFT = -220;
const BLAST_RIGHT = 1300;
const BLAST_TOP = -240;
const BLAST_BOTTOM = 760;

const CHAT_MAX_ITEMS = 40;
let fixedHostThisPc = localStorage.getItem("smash_host_locked") === "1";

const TITLE_CATALOG = {
  rookie: { id: "rookie", label: "🔰 駆け出し挑戦者", tier: "tier-rookie", desc: "初期称号" },
  first_win: { id: "first_win", label: "✨ はじめの一歩", tier: "tier-emerald", desc: "初勝利を達成" },
  streak_3: { id: "streak_3", label: "🔥 破竹の3連勝", tier: "tier-gold", desc: "3連勝を達成" },
  streak_5: { id: "streak_5", label: "⚡ 無敗神話の5連勝", tier: "tier-crimson", desc: "5連勝を達成" },
  rp_1550: { id: "rp_1550", label: "📘 頭角を現す者(1550+)", tier: "tier-silver", desc: "レート1550到達" },
  rp_1600: { id: "rp_1600", label: "💎 実力派ファイター(1600+)", tier: "tier-silver", desc: "レート1600到達" },
  rp_1700: { id: "rp_1700", label: "👑 猛者の領域(1700+)", tier: "tier-gold", desc: "レート1700到達" },
  rp_1800: { id: "rp_1800", label: "🌟 頂点に迫る者(1800+)", tier: "tier-mythic", desc: "レート1800到達" },
  peak_breaker: { id: "peak_breaker", label: "🚀 限界突破の記録者", tier: "tier-gold", desc: "最高レート1650以上" },
  comeback: { id: "comeback", label: "💥 土壇場の逆転劇", tier: "tier-crimson", desc: "100%超えから勝利" },
  close_match: { id: "close_match", label: "⚔️ 紙一重の死闘", tier: "tier-emerald", desc: "最終ストック接戦勝利" },
  veteran_10w: { id: "veteran_10w", label: "🏅 10勝の闘士", tier: "tier-silver", desc: "累計10勝達成" },
  veteran_20m: { id: "veteran_20m", label: "🛡️ 百戦錬磨の挑戦者", tier: "tier-mythic", desc: "累計20戦達成" }
};

function getTitleMeta(titleId) {
  return TITLE_CATALOG[titleId] || TITLE_CATALOG.rookie;
}

function syncTitleSelectStyle(selectEl, titleId) {
  if (!selectEl) return;
  const meta = getTitleMeta(titleId);
  selectEl.className = meta.tier;
  selectEl.title = `${meta.label}：${meta.desc}`;
}

const BOT_LEVEL_LABELS = {
  1: "Lv.1 (超入門)",
  2: "Lv.2 (入門)",
  3: "Lv.3 (初級)",
  4: "Lv.4 (初中級)",
  5: "Lv.5 (中級)",
  6: "Lv.6 (中上級)",
  7: "Lv.7 (上級)",
  8: "Lv.8 (熟練)",
  9: "Lv.9 (達人)",
  10: "Lv.10 (ギリ勝てる強敵)"
};

const COLOR_PALETTE = [
  { hex: "#ff5c5c", label: "赤" },
  { hex: "#38bdf8", label: "青" },
  { hex: "#4ade80", label: "緑" },
  { hex: "#fbbf24", label: "黄" },
  { hex: "#c084fc", label: "紫" },
  { hex: "#fb923c", label: "橙" },
  { hex: "#f472b6", label: "桃" },
  { hex: "#2dd4bf", label: "水" }
];
const ALLOWED_COLORS = COLOR_PALETTE.map(c => c.hex.toLowerCase());

const PLAYER_COLORS = {
  1: "#ff5c5c",
  2: "#38bdf8",
  3: "#4ade80",
  4: "#fbbf24"
};

const BG_SPARKS = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 97) % 1080),
  y: ((i * 67) % 520),
  r: 1.5 + (i % 3) * 1.1,
  speedX: ((i % 2 === 0 ? 1 : -1) * (0.12 + (i % 4) * 0.04)),
  speedY: -0.09 - (i % 3) * 0.04,
  alpha: 0.16 + (i % 5) * 0.07
}));
