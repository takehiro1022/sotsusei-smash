var MAX_STOCK = 3;
var MAX_BATTLE_PLAYERS = 4;
var MAX_RANKED_ROOM_PLAYERS = 20;
var RANKED_ROOM_ID = "__ranked_room__";
var DEFAULT_RATING = 1500;
var RANKED_STAGE_KEYS = ["battlefield", "final_dest"];

var PLAYER_COLORS = {
  1: "#ef4444",
  2: "#3b82f6",
  3: "#22c55e",
  4: "#eab308"
};

var PLAYER_COLOR_CHOICES = [
  { hex: "#ef4444", name: "レッド" },
  { hex: "#3b82f6", name: "ブルー" },
  { hex: "#22c55e", name: "グリーン" },
  { hex: "#eab308", name: "イエロー" },
  { hex: "#a855f7", name: "パープル" },
  { hex: "#ec4899", name: "ピンク" },
  { hex: "#14b8a6", name: "ティール" },
  { hex: "#f97316", name: "オレンジ" }
];

var GRAVITY_ACCEL = 0.55;
var MAX_FALL_SPEED = 14.3;
var MAX_MOVE_SPEED = 6.0;
var KNOCKBACK_PERCENT_SCALE = 0.012;
var KNOCKBACK_POWER_SCALE = 1.0;

var BLAST_MARGIN_X = 640;
var BLAST_TOP_MARGIN = 520;
var BLAST_BOTTOM_MARGIN = 480;

var SMASH_MAX_CHARGE_MS = 1000;
var RESPAWN_INVINCIBLE_FRAMES = 120;

var MAX_SHIELD = 160;
var MAX_MP = 100;

var ULTIMATE_MAX_GAUGE = 500;
var ULTIMATE_HIT_GAIN = 25;
var ULTIMATE_HURT_GAIN = 18;

var GUARDIAN_INVINCIBLE_HITS = 5;
var GUARDIAN_INVINCIBLE_FRAMES = 180;

var HAMMER_CRIT_THRESHOLD = 120;
var HAMMER_CRIT_ABS_DURATION_MS = 5000;
var HAMMER_EXPIRED_LIGHT_RESET_COUNT = 3;
var HAMMER_HIT_GAIN = 25;
var HAMMER_HIT_SMASH_GAIN = 30;
var HAMMER_HIT_LIGHT_GAIN = 15;
var HAMMER_CRIT_BONUS_DMG = 40;

var ENHANCE_MAX_LEVEL = 5;
var ENHANCE_COOLDOWN_MS = 10000;
var ENHANCE_LEVELS = [
  { bonusJumps: 0 },
  { bonusJumps: 0 },
  { bonusJumps: 0 },
  { bonusJumps: 1 },
  { bonusJumps: 1 },
  { bonusJumps: 2 }
];

var SUMMON_CANDIDATES = [
  "fighter",
  "guardian",
  "mage",
  "enhancer",
  "jumper",
  "elementalist",
  "hammer",
  "trapper"
];
var SUMMON_COOLDOWN_MS = 30000;
var SUMMON_CLONE_MAX_PERCENT = 100;

var TITLE_CATALOG = {
  rookie: {
    label: "ルーキー",
    color: "#f8fafc",
    border: "#94a3b8",
    bg: "#1e293b",
    tierClass: "tier-rookie"
  },
  first_win: {
    label: "初勝利",
    color: "#e0f2fe",
    border: "#7dd3fc",
    bg: "#0369a1",
    tierClass: "tier-silver"
  },
  streak_3: {
    label: "3連勝",
    color: "#e0f2fe",
    border: "#38bdf8",
    bg: "#0284c7",
    tierClass: "tier-silver"
  },
  streak_5: {
    label: "5連勝",
    color: "#ffe4e6",
    border: "#fda4af",
    bg: "#9f1239",
    tierClass: "tier-crimson"
  },
  rp_1550: {
    label: "プラチナ到達",
    color: "#e0f2fe",
    border: "#7dd3fc",
    bg: "#0369a1",
    tierClass: "tier-silver"
  },
  rp_1600: {
    label: "ゴールド覇者",
    color: "#fef9c3",
    border: "#fde047",
    bg: "#b45309",
    tierClass: "tier-gold"
  },
  rp_1700: {
    label: "紅蓮の闘士",
    color: "#ffe4e6",
    border: "#fda4af",
    bg: "#9f1239",
    tierClass: "tier-crimson"
  },
  rp_1800: {
    label: "マスター",
    color: "#fae8ff",
    border: "#f0abfc",
    bg: "#6b21a8",
    tierClass: "tier-mythic"
  },
  peak_breaker: {
    label: "限界突破",
    color: "#fef9c3",
    border: "#fde047",
    bg: "#b45309",
    tierClass: "tier-gold"
  },
  veteran_10w: {
    label: "歴戦の10勝",
    color: "#ecfdf5",
    border: "#6ee7b7",
    bg: "#047857",
    tierClass: "tier-emerald"
  },
  veteran_20m: {
    label: "鉄人20戦",
    color: "#ecfdf5",
    border: "#6ee7b7",
    bg: "#047857",
    tierClass: "tier-emerald"
  },
  comeback: {
    label: "逆転劇",
    color: "#ffe4e6",
    border: "#fda4af",
    bg: "#9f1239",
    tierClass: "tier-crimson"
  },
  close_match: {
    label: "紙一重の勝者",
    color: "#fef9c3",
    border: "#fde047",
    bg: "#b45309",
    tierClass: "tier-gold"
  }
};

var BG_SPARKS = Array.from({ length: 36 }, (_, i) => ({
  x: (i * 197 + 43) % 1080,
  y: (i * 113 + 29) % 480,
  r: 1.2 + (i % 3) * 0.7,
  alpha: 0.14 + (i % 4) * 0.05
}));
