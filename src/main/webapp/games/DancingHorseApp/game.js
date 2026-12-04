// =============================================================================
// Dancing Horse Revolution - HTML5 / JavaScript Edition (UI/UX 改善版)
// =============================================================================
// 【構成】
//   SONGS / DIFFICULTY_CONFIG / JUDGE ... 設定データ
//   SoundManager ... BGM再生・合成効果音・音楽時刻の取得（補間つき）
//   Note / Chart ... ノーツと譜面データ
//   Horse        ... 馬キャラクターの描画
//   GameEngine   ... 入力・状態遷移・判定・スコア・描画
// 【主な改善点】
//   ・ノーツは起動時に1回だけ画像化(スプライト)して毎フレーム drawImage で描画
//   ・背景やレーンの静的部分もキャッシュし、毎フレームの描画負荷を削減
//   ・音楽時刻を performance.now() で補間し、判定とノーツ移動をなめらかに
//   ・設定（ノーツ速度 / 音ズレ補正 / 音量）を選曲画面から変更・保存可能
//   ・判定表示を中央上部に集約（FAST / LATE 表示つき）、コンボを大きく表示
//   ・Retina 等の高解像度ディスプレイでもくっきり描画
//   ・タブ切替時の自動ポーズ、キー長押しによる連続入力の防止
// 【削除方針】
//   論理削除：isHit などのフラグで判定・描画から除外する。
//   物理削除：update() の中で配列を1回走査して詰め直す（splice の繰り返しより軽い）。
// =============================================================================

const W = 980;   // 論理画面サイズ（Canvas の内部座標系）
const H = 620;

const HIT_WINDOW = 0.170;    // この秒数以内なら入力を受け付ける
const MISS_WINDOW = 0.180;   // これを過ぎたノーツはMISS確定
const PERFECT_WINDOW = 0.055;
const GREAT_WINDOW = 0.110;

// --- ロングノーツ(HOLD)の判定 ---
// 始点は通常ノーツと同じ判定窓。終点(離すタイミング)はやや広めの窓で判定する。
//   終点との差が HOLD_END_PERFECT 以内 → PERFECT / HOLD_END_GREAT 以内 → GREAT / HOLD_END_LIMIT 以内 → GOOD
//   HOLD_END_LIMIT より早く離す → 終点MISS（途中離し）
//   HOLD_END_LIMIT より遅くまで押し続ける → 自動的に終点GOOD(LATE)で完了
const HOLD_END_PERFECT = 0.085;
const HOLD_END_GREAT = 0.135;
const HOLD_END_LIMIT = 0.185;

// --- 3D遠近レーン定数 ---
// 奥(LANE_HORIZON_Y)から手前(LANE_JUDGE_Y)へ向かって広がる遠近感のパラメータ。
const LANE_CENTER_X  = W / 2; // 490
const LANE_HORIZON_Y = 148;   // レーン最奥のY座標
const LANE_JUDGE_Y   = 515;   // 判定ラインのY座標（画面手前）
const LANE_BOTTOM_Y  = H;     // 画面下端 (620)
const LANE_HALF_W    = 340;   // 判定ライン上での4レーン合計の半幅（全幅680px、1レーン170px）
const LANE_WIDTH_J   = (LANE_HALF_W * 2) / 4; // 判定ライン上の1レーン幅 (170px)
const LANE_DEPTH_K   = 2.2;   // 奥行きの強さ（大きいほど奥が細く、手前で加速して見える）
const LANE_PERSP_TOP = 1.0 / (1.0 + LANE_DEPTH_K);

// Y座標から遠近スケール(0.3125〜1.2)を求める共通ヘルパー
function scaleAtY(y) {
    const t = (y - LANE_HORIZON_Y) / (LANE_JUDGE_Y - LANE_HORIZON_Y);
    return LANE_PERSP_TOP + t * (1.0 - LANE_PERSP_TOP);
}

// レーン中心のX座標を返す（dir: 0〜3, scale: 遠近スケール）
function laneCenterX(dir, scale = 1.0) {
    return LANE_CENTER_X + (dir - 1.5) * LANE_WIDTH_J * scale;
}

// --- 楽曲リスト定義 ---
// id は譜面の振り分けとハイスコア保存キーに使用するため、重複させない。
const SONGS = [
    {
        id: 'dance_with_me',
        title: 'Dance With Me',
        artist: 'FL Studio',
        genre: 'Vocal Dance Pop',
        bpm: 120.0,
        duration: 82.0,
        src: 'music.m4a',
        fallbackSrc: 'music.mp3',
        description: 'ボーカルに合わせて仁王立ちダンシング！初心者から楽しめる王道チューン。',
        color: '#ff2d75',
        icon: '💃'
    },
    {
        id: 'what_club_beat',
        title: 'What! (Club Beat)',
        artist: 'FL Studio',
        genre: 'Funky Club EDM',
        bpm: 120.0,
        duration: 132.0,
        src: 'music2.m4a',
        fallbackSrc: 'music2.m4a',
        description: '「What!」のシャウトと重低音キックが炸裂する熱狂の2分超えロングトラック！',
        color: '#00d4ff',
        icon: '💥'
    },
    {
        id: 'let_it_go',
        title: 'Let It Go',
        artist: 'FL Studio',
        genre: 'Future Vocal EDM',
        bpm: 120.0,
        duration: 88.0,
        src: 'music3.m4a',
        fallbackSrc: 'music3.m4a',
        description: '「These eyes... Let it go!」美麗ボーカルと強烈ドロップが響く最新EDMトラック！',
        color: '#a855f7',
        icon: '✨'
    },
    {
        id: 'marmot_phonk',
        title: 'Marmot Phonk',
        artist: 'Unknown',
        genre: 'Phonk',
        bpm: 140.0,
        duration: 118.6,
        src: 'marmotphonk.m4a',
        fallbackSrc: 'marmotphonk.mp3',
        // ファイル名の書き方が少し違っても見つけられるように、候補を順番に試す
        sources: [
            'marmotphonk.m4a', 'marmotphonk.mp3', 'marmotphonk.wav', 'marmotphonk.ogg',
            'marmot_phonk.m4a', 'marmot-phonk.m4a', 'marmot phonk.m4a', 'Marmot Phonk.m4a',
            'marmot_phonk.mp3', 'marmot phonk.mp3', 'Marmot Phonk.mp3'
        ],
        beatOffset: 0.40,   // 1拍目の位置(秒)。内蔵ビートをノーツと合わせるために使う
        description: '140BPMの重厚なフォンクビート！ブレイク明けの怒涛のドロップを駆け抜けろ！',
        color: '#ff8a00',
        icon: '🔥'
    }
];

// --- 難易度設定マスター ---
const DIFFICULTIES = ['NORMAL', 'HARD', 'EXPERT'];

const DIFFICULTY_CONFIG = {
    NORMAL: {
        label: 'NORMAL',
        color: '#32cd32',
        missDamage: 9,
        lifeRecovery: { perfect: 3.0, great: 2.0, good: 0.8 },
        description: '基本ビートでリズムに乗れる標準難易度'
    },
    HARD: {
        label: 'HARD',
        color: '#ff3b30',
        missDamage: 12,
        lifeRecovery: { perfect: 2.5, great: 1.5, good: 0.5 },
        description: '裏拍やシンコペーションを織り交ぜた高難度'
    },
    EXPERT: {
        label: 'EXPERT',
        color: '#e040fb',
        missDamage: 16,
        lifeRecovery: { perfect: 2.0, great: 1.0, good: 0.3 },
        description: '16分連打・同時押し・ロング絡みの極限難易度'
    }
};

// --- 判定テーブル ---
// 判定ごとの得点・フィーバー増加量・表示をまとめ、checkHit の重複コードをなくす。
// 得点 = base × (1 + コンボ数 × comboK)
const JUDGE = {
    PERFECT: { base: 1000, comboK: 0.05, fever: 6, text: '✨ PERFECT!!', color: '#ffd700', scale: 1.35, particle: '#ffd700' },
    GREAT:   { base: 600,  comboK: 0.03, fever: 4, text: '⭐ GREAT!',    color: '#50ff78', scale: 1.2,  particle: '#32cd32' },
    GOOD:    { base: 250,  comboK: 0,    fever: 2, text: '👍 GOOD',      color: '#00ffff', scale: 1.05, particle: '#00ffff' }
};

// --- 設定項目 ---
// 値は localStorage に保存される。offset は「音が遅れて聞こえる分」を補正する(ms)。
const SPEED_TABLE = [2.0, 1.8, 1.6, 1.45, 1.35, 1.25, 1.15, 1.05, 0.95, 0.85]; // ノーツが降りてくる秒数
const SETTINGS_DEF = [
    { key: 'speed',  label: 'NOTE SPEED',   keys: 'Z/X', min: 0,    max: 9,   step: 1,  fmt: v => `${v + 1}` },
    { key: 'offset', label: 'AUDIO OFFSET', keys: 'C/V', min: -150, max: 150, step: 10, fmt: v => `${v > 0 ? '+' : ''}${v} ms` },
    { key: 'volume', label: 'VOLUME',       keys: 'B/N', min: 0,    max: 10,  step: 1,  fmt: v => `${v * 10}%` }
];
const DEFAULT_SETTINGS = { speed: 4, offset: 0, volume: 8 };
const SETTING_KEY_MAP = { Z: [0, -1], X: [0, 1], C: [1, -1], V: [1, 1], B: [2, -1], N: [2, 1] };
const SETTING_ROW_Y = [554, 572, 590];   // 選曲画面での各設定行のY座標
// 選曲画面のレイアウト（曲が4つになったので、カードを少し詰めて配置している）
const SELECT_CARD_Y = 100;      // 先頭の曲カードのY
const SELECT_CARD_STEP = 84;    // 曲カードの間隔
const SELECT_CARD_H = 78;       // 曲カードの高さ
const SELECT_DIFF_Y = 436;      // 難易度ボックスのY（高さ42）
const SELECT_START_Y = 484;     // スタートボタンのY（高さ46）
const SETTING_MINUS_X = 350;             // 「−」ボタンの左端 (幅38)
const SETTING_PLUS_X = 392;              // 「＋」ボタンの左端 (幅38)

// --- ノーツ描画スタイル ---
// coreColor: 近未来的で視認性の高い明るい発光コア色 / noteColor: ネオン外枠色
const NOTE_STYLES = [
    { noteColor: 'rgb(0, 225, 255)',  coreColor: '#dcfaff', glowColor: 'rgba(0, 225, 255, 0.5)',  rgb: '0, 225, 255' },  // 0: ← Cyan (D)
    { noteColor: 'rgb(255, 45, 130)', coreColor: '#ffe3f1', glowColor: 'rgba(255, 45, 130, 0.5)', rgb: '255, 45, 130' }, // 1: ↑ Pink (F)
    { noteColor: 'rgb(0, 255, 145)',  coreColor: '#dcffef', glowColor: 'rgba(0, 255, 145, 0.5)',  rgb: '0, 255, 145' },  // 2: ↓ Green (J)
    { noteColor: 'rgb(255, 205, 30)', coreColor: '#fff7d6', glowColor: 'rgba(255, 205, 30, 0.5)', rgb: '255, 205, 30' }  // 3: → Gold (K)
];
const NOTE_ARROW_LABELS = ['←', '↑', '↓', '→'];

// --- 合成効果音のパラメーター ---
// from → to へ周波数を下げながら音量を減衰させる短い電子音。
const SE_PRESETS = {
    PERFECT:  { type: 'triangle', from: 1800, to: 300, vol: 0.4,  dur: 0.05 },
    GREAT:    { type: 'sine',     from: 1200, to: 250, vol: 0.3,  dur: 0.045 },
    GOOD:     { type: 'sine',     from: 700,  to: 200, vol: 0.2,  dur: 0.04 },
    MISS:     { type: 'sawtooth', from: 220,  to: 90,  vol: 0.25, dur: 0.12 },
    GAMEOVER: { type: 'sawtooth', from: 320,  to: 55,  vol: 0.35, dur: 0.7 }
};
const FEVER_CHORD = [523.25, 659.25, 783.99, 1046.5];

// --- 1. サウンドマネージャー ---
// BGM と Web Audio API による合成効果音を担当する。ゲーム判定ロジックとは分離する。
class SoundManager {
    constructor() {
        this.audioCtx = null;
        this.seGain = null;          // 効果音の音量をまとめて調整するノード
        this.volume = 0.8;
        this.offsetSec = 0;          // 音ズレ補正(秒)
        this.previewId = 0;          // プレビュー再生の取り消し用ID
        this.bgm = new Audio();
        this.bgm.preload = 'auto';
        this.currentSong = null;

        // 音楽時刻の補間用（audio.currentTime は更新が粗いため）
        this.clockRaw = 0;
        this.clockStamp = 0;
        this.clockMoving = false;
        this.lastOut = 0;

        // --- 音源が見つからない時の「内蔵ビート」モード用 ---
        // 音源ファイルが読めないと audio.currentTime が 0 のまま止まり、ゲームが進まなくなる。
        // そこで、読めなかった時は performance.now() を時計にして進め、
        // Web Audio API で作ったビートを鳴らす。
        this.srcList = [];            // 試すファイル名の候補
        this.srcIndex = 0;            // 今試している候補の番号
        this.failedSongs = new Set(); // 音源が見つからなかった曲の id
        this.audioFailed = false;     // 今の曲の音源が使えないか
        this.wantPlay = false;        // 今「再生していてほしい」状態か
        this.pendingStart = 0;        // 再生を始めたい位置(秒)
        this.synthMode = false;       // 内蔵ビートの時計を使っているか
        this.synthRunning = false;
        this.synthOffset = 0;
        this.synthPerf = 0;
        this.synthTimer = null;
        this.synthNextStep = 0;
        this.noiseBuffer = null;
        this.bgmGain = null;

        // 読み込み失敗 → 次の候補へ。全部ダメなら内蔵ビートに切り替える
        this.bgm.addEventListener('error', () => {
            const s = this.currentSong;
            if (!s || !this.bgm.getAttribute('src')) return;
            if (this.srcIndex + 1 < this.srcList.length) {
                this.srcIndex++;
                this.bgm.src = this.srcList[this.srcIndex];
                this.bgm.load();
                return;
            }
            this.markFailed(s);
        });

        // 内蔵ビートに切り替えた後で音源が遅れて鳴り出した場合は止める（二重再生防止）
        this.bgm.addEventListener('playing', () => {
            if (this.synthMode) this.bgm.pause();
        });
    }

    // 曲の音源ファイル候補の一覧を作る（重複は除く）
    static sourcesOf(song) {
        const list = song.sources ? [...song.sources] : [song.src, song.fallbackSrc];
        return list.filter((v, i) => v && list.indexOf(v) === i);
    }

    // 今の曲の音源が使えないと確定した時の処理
    markFailed(song) {
        if (this.audioFailed) return;
        this.audioFailed = true;
        this.failedSongs.add(song.id);
        console.warn(`音源ファイルが見つかりません: ${song.src} → 内蔵ビートで進行します`);
        if (this.wantPlay) this.startSynth(this.pendingStart);
    }

    // 選曲画面などで「この曲は音源がない」と表示するために使う
    isSongMissing(song) {
        return this.failedSongs.has(song.id);
    }

    // 今、内蔵ビートで進行しているか
    get silentFallback() {
        return this.synthMode;
    }

    // 曲を選んで、音源の読み込みを始める
    setSource(song) {
        this.currentSong = song;
        this.stopSynth();
        this.srcList = SoundManager.sourcesOf(song);
        this.srcIndex = 0;
        this.audioFailed = this.failedSongs.has(song.id);
        if (this.audioFailed) return; // 一度失敗した曲は再読み込みしない
        this.bgm.src = this.srcList[0];
        this.bgm.load();
    }

    // at 秒の位置から再生を始める（音源 or 内蔵ビート）
    startAudioAt(at) {
        this.initAudioContext();
        this.pendingStart = at;
        this.wantPlay = true;
        const token = this.previewId;

        if (this.audioFailed) { this.startSynth(at); return; }

        const go = () => {
            if (token !== this.previewId || !this.wantPlay || this.synthMode) return;
            try { this.bgm.currentTime = at; } catch (e) { }
            this.bgm.play().catch(e => {
                if (e.name === 'AbortError') return;            // 候補切り替え中などは無視
                if (token !== this.previewId || !this.wantPlay) return;
                if (e.name === 'NotSupportedError') return;     // error イベント側で次の候補へ
                console.warn('BGMを再生できませんでした:', e);
                if (this.currentSong) this.markFailed(this.currentSong);
            });
        };
        if (this.bgm.readyState >= 1) go();
        else this.bgm.addEventListener('loadedmetadata', go, { once: true });

        // 4秒たっても再生が始まらない時は、内蔵ビートで進める（ゲームが固まらないように）
        setTimeout(() => {
            if (token !== this.previewId || !this.wantPlay || this.synthMode) return;
            if (this.bgm.paused || this.bgm.readyState < 2) {
                if (this.currentSong) this.markFailed(this.currentSong);
            }
        }, 4000);
    }

    // ---------- 内蔵ビート（時計 + 合成ドラム） ----------
    synthTime() {
        return this.synthRunning
            ? this.synthOffset + (performance.now() - this.synthPerf) / 1000
            : this.synthOffset;
    }

    startSynth(at) {
        this.bgm.pause();
        this.synthMode = true;
        this.synthOffset = at;
        this.synthPerf = performance.now();
        this.synthRunning = true;
        this.lastOut = at;
        this.startScheduler(at);
    }

    pauseSynth() {
        if (!this.synthMode) return;
        this.synthOffset = this.synthTime();
        this.synthRunning = false;
        this.stopScheduler();
    }

    resumeSynth() {
        if (!this.synthMode) return;
        this.synthPerf = performance.now();
        this.synthRunning = true;
        this.startScheduler(this.synthOffset);
    }

    stopSynth() {
        this.stopScheduler();
        this.synthMode = false;
        this.synthRunning = false;
        this.synthOffset = 0;
    }

    // 少し先(0.12秒)までのドラムを予約し続ける
    startScheduler(at) {
        this.stopScheduler();
        const song = this.currentSong;
        if (!song) return;
        const step = 60.0 / song.bpm / 4.0;   // 16分音符の長さ
        const offset = song.beatOffset || 0;
        this.synthNextStep = Math.max(0, Math.ceil((at - offset) / step - 1e-6));

        this.synthTimer = setInterval(() => {
            if (!this.audioCtx || !this.synthRunning) return;
            const now = this.synthTime();
            while (true) {
                const t = offset + this.synthNextStep * step;
                if (t > now + 0.12) break;
                if (t > song.duration) { this.stopScheduler(); return; }
                const when = this.audioCtx.currentTime + Math.max(0, t - now);
                if (t >= now - 0.03) this.playBeatStep(this.synthNextStep, when);
                this.synthNextStep++;
            }
        }, 25);
    }

    stopScheduler() {
        if (this.synthTimer) clearInterval(this.synthTimer);
        this.synthTimer = null;
    }

    // 16分音符1つ分のドラムを鳴らす（フォンク風：キック・クラップ・ハイハット・カウベル）
    playBeatStep(n, when) {
        const s = n % 16;               // 小節内の位置 (0〜15)
        const bar = Math.floor(n / 16); // 何小節目か
        if (bar < 2) {                  // 最初の2小節はハイハットとカウベルだけ（イントロ）
            if (s % 2 === 0) this.drumHat(when);
            if (s === 0 || s === 8) this.drumCowbell(when, 0);
            return;
        }
        if (s === 0 || s === 6 || s === 10) this.drumKick(when);
        if (s === 4 || s === 12) this.drumClap(when);
        if (s % 2 === 0 || (bar % 4 === 3 && s >= 12)) this.drumHat(when); // 4小節ごとにハット連打
        const COWBELL = [[0, 0], [3, 0], [6, 3], [8, 5], [11, 3], [14, 7]]; // [位置, 半音]
        const shift = [0, 0, -2, 3][bar % 4];
        for (const [pos, semi] of COWBELL) {
            if (s === pos) this.drumCowbell(when, semi + shift);
        }
    }

    // BGM用の音量ノード（効果音とは別）
    getBgmOut() {
        if (!this.bgmGain) {
            this.bgmGain = this.audioCtx.createGain();
            this.bgmGain.gain.value = this.volume * 0.7;
            this.bgmGain.connect(this.audioCtx.destination);
        }
        return this.bgmGain;
    }

    getNoise() {
        if (!this.noiseBuffer) {
            const ctx = this.audioCtx;
            const buf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
            const d = buf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            this.noiseBuffer = buf;
        }
        return this.noiseBuffer;
    }

    drumKick(t) {
        const ctx = this.audioCtx;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.28);
        g.gain.setValueAtTime(1.0, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.connect(g); g.connect(this.getBgmOut());
        osc.start(t); osc.stop(t + 0.36);
    }

    drumNoise(t, freq, vol, dur) {
        const ctx = this.audioCtx;
        const src = ctx.createBufferSource();
        src.buffer = this.getNoise();
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(f); f.connect(g); g.connect(this.getBgmOut());
        src.start(t); src.stop(t + dur + 0.02);
    }

    drumClap(t) { this.drumNoise(t, 1200, 0.55, 0.16); }
    drumHat(t)  { this.drumNoise(t, 7000, 0.14, 0.04); }

    drumCowbell(t, semitone) {
        const ctx = this.audioCtx;
        const r = Math.pow(2, semitone / 12);
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 900 * r;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.22, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        f.connect(g); g.connect(this.getBgmOut());
        for (const base of [540, 800]) {
            const o = ctx.createOscillator();
            o.type = 'square';
            o.frequency.value = base * r;
            o.connect(f);
            o.start(t); o.stop(t + 0.31);
        }
    }

    // ユーザー操作後に呼び出してブラウザーの音声出力を有効にする。
    initAudioContext() {
        if (!this.audioCtx) {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioContextClass) {
                console.warn('このブラウザーは Web Audio API に対応していません。');
                return;
            }
            this.audioCtx = new AudioContextClass();
            this.seGain = this.audioCtx.createGain();
            this.seGain.gain.value = this.volume;
            this.seGain.connect(this.audioCtx.destination);
        }
        if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    }

    // 音量(0〜1)をBGMと効果音の両方へ反映する。
    setVolume(v) {
        this.volume = v;
        this.bgm.volume = v;
        if (this.seGain) this.seGain.gain.value = v;
        if (this.bgmGain) this.bgmGain.gain.value = v * 0.7;
    }

    loadSong(song) {
        this.previewId++;
        this.setSource(song);
    }

    playBgm() {
        this.previewId++;
        this.startAudioAt(0);
    }

    // 選曲画面用プレビュー（サビ付近から再生）
    playPreview(song) {
        this.previewId++;
        this.stopSynth();
        this.bgm.pause();
        if (this.currentSong !== song || (this.bgm.readyState === 0 && !this.audioFailed)) {
            this.setSource(song);
        }
        this.startAudioAt(18.0);
    }

    pauseBgm() {
        this.wantPlay = false;
        if (this.synthMode) this.pauseSynth();
        else this.bgm.pause();
    }

    resumeBgm() {
        this.initAudioContext();
        this.wantPlay = true;
        if (this.synthMode) { this.resumeSynth(); return; }
        this.bgm.play().catch(e => console.warn('Resume blocked:', e));
    }

    stopBgm() {
        this.previewId++;
        this.wantPlay = false;
        this.stopSynth();
        this.bgm.pause();
        try { this.bgm.currentTime = 0; } catch (e) { }
    }

    // 補間なしの音楽時刻に、performance.now() による経過時間を足してなめらかにする。
    // 一時停止中や再生開始直後(時刻がまだ動いていない間)は補間しない。
    // 音源が無い曲（内蔵ビートモード）では performance.now() の時計をそのまま使う。
    get audioTime() {
        if (this.synthMode) return this.synthTime();
        const b = this.bgm;
        const raw = b.currentTime || 0;
        const now = performance.now();

        if (b.paused || b.ended) {
            this.clockRaw = raw;
            this.clockStamp = now;
            this.clockMoving = false;
            this.lastOut = raw;
            return raw;
        }
        if (raw !== this.clockRaw) {
            this.clockRaw = raw;
            this.clockStamp = now;
            this.clockMoving = true;
        }
        if (!this.clockMoving) return raw;

        let out = raw + Math.min((now - this.clockStamp) / 1000, 0.1);
        // 時刻が小さく巻き戻らないようにする（ノーツのガタつき防止）
        if (out < this.lastOut && this.lastOut - out < 0.05) out = this.lastOut;
        this.lastOut = out;
        return out;
    }

    // ゲーム全体で使う時刻（音ズレ補正込み）
    get currentTime() {
        return this.audioTime + this.offsetSec;
    }

    get duration() {
        return this.currentSong ? this.currentSong.duration : (this.bgm.duration || 82.0);
    }

    // 短い電子音を1つ鳴らす。音声ノードは再生後に破棄されるため、都度生成する。
    playTone(p, freqFrom = p.from, freqTo = p.to) {
        if (!this.audioCtx) return;
        try {
            const t = this.audioCtx.currentTime;
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.type = p.type;
            osc.frequency.setValueAtTime(freqFrom, t);
            osc.frequency.exponentialRampToValueAtTime(freqTo, t + p.dur);
            gain.gain.setValueAtTime(p.vol, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + p.dur);
            osc.connect(gain);
            gain.connect(this.seGain);
            osc.start(t);
            osc.stop(t + p.dur);
        } catch (e) {
            console.warn('効果音の再生に失敗しました:', e);
        }
    }

    playHitSE(rating) {
        const p = SE_PRESETS[rating];
        if (p) this.playTone(p);
    }

    playFeverSE() {
        const p = { type: 'triangle', vol: 0.15, dur: 0.28 };
        FEVER_CHORD.forEach(f => this.playTone(p, f, f));
    }

    playGameOverSE() {
        this.playTone(SE_PRESETS.GAMEOVER);
    }
}

// --- 2. ノーツクラス (Note) ---
// 1個のノーツ（方向・判定時刻・3D画面位置・処理状態）を保持する。
// 位置更新と3D台形バー描画だけを担当し、スコアは変更しない。
class Note {
    // endTime が targetTime より後ならロングノーツ(HOLD)。省略すると通常ノーツ(TAP)。
    constructor(dir, targetTime, approachDuration = 1.35, endTime = 0) {
        this.direction = dir; // 0=←(D), 1=↑(F), 2=↓(J), 3=→(K)
        this.targetTime = targetTime;
        this.approachDuration = approachDuration;
        this.endTime = endTime > targetTime ? endTime : targetTime;
        this.isHold = endTime > targetTime;
        this.holding = false; // HOLD: 始点を押して押下中
        this.isHit = false;   // 論理削除フラグ: ヒット済み（次の update で配列から除去）
        this.y = LANE_HORIZON_Y;
        this.scale = LANE_PERSP_TOP;
        this.tailY = LANE_HORIZON_Y;     // HOLD: 終点のY座標・拡大率
        this.tailScale = LANE_PERSP_TOP;
        this.isNear = false;
        this.isTailNear = false;
        this.isVisible = false;
        this.curTime = 0;
    }

    // ロングノーツの帯（パッチ側で実装）。通常ノーツでは何もしない。
    drawBody(ctx) { }

    // 判定までの残り割合 u（1=最奥, 0=判定ライン, 負=通過後）から画面の Y と拡大率を求める。
    static depth(u) {
        const z = Math.max(0.35, 1.0 + u * LANE_DEPTH_K);
        const persp = 1.0 / z;
        const t = (persp - LANE_PERSP_TOP) / (1.0 - LANE_PERSP_TOP);
        return { s: persp, y: LANE_HORIZON_Y + t * (LANE_JUDGE_Y - LANE_HORIZON_Y) };
    }

    // 現在の楽曲時刻から 3D遠近法による Y座標 と 拡大率(scale) を計算する。
    // 奥(u=1)では細く遅く見え、手前(u=0)の判定ラインへ向かうほど大きく加速して迫る。
    // HOLD は押している間、始点が判定ラインに張り付き、終点だけが近づいてくる。
    updatePosition(currentTime) {
        const timeUntilHit = this.targetTime - currentTime;
        if (timeUntilHit > this.approachDuration) {
            this.isVisible = false;
            return;
        }
        this.isVisible = true;
        this.curTime = currentTime;
        this.isNear = Math.abs(timeUntilHit) <= 0.085;

        let u = timeUntilHit / this.approachDuration;
        if (this.holding && u < 0) u = 0;
        const d = Note.depth(u);
        this.scale = d.s;
        this.y = d.y;

        if (this.isHold) {
            const tTail = this.endTime - currentTime;
            const ut = Math.min(1.0, tTail / this.approachDuration);
            const dt = Note.depth(Math.max(0, ut));
            this.tailScale = dt.s;
            this.tailY = dt.y;
            this.isTailNear = this.holding && Math.abs(tTail) <= HOLD_END_PERFECT;
        }
    }

    // 奥行きのある近未来3Dバーとして描画する（レーンの傾きと完全に平行な台形）。
    draw(ctx) {
        if (!this.isVisible || this.isHit) return;

        const style = NOTE_STYLES[this.direction];
        const s = this.scale;
        const y = this.y;
        const halfH = 9.5 * s;

        // レーン左右端からの内側余白（他レーンと隙間を空けて見やすくする）
        const leftOff = (this.direction - 2) * LANE_WIDTH_J + 11;
        const rightOff = (this.direction - 1) * LANE_WIDTH_J - 11;

        const dScale = (halfH / (LANE_JUDGE_Y - LANE_HORIZON_Y)) * (1.0 - LANE_PERSP_TOP);
        const sTop = Math.max(0.18, s - dScale);
        const sBot = s + dScale;

        const xTL = LANE_CENTER_X + leftOff * sTop;
        const xTR = LANE_CENTER_X + rightOff * sTop;
        const xBR = LANE_CENTER_X + rightOff * sBot;
        const xBL = LANE_CENTER_X + leftOff * sBot;
        const yTop = y - halfH;
        const yBot = y + halfH;

        ctx.save();

        // 1. 外周ネオングロー（判定ライン接近時にさらに強く光る）
        const gPad = (this.isNear ? 9 : 6) * s;
        ctx.fillStyle = `rgba(${style.rgb}, ${this.isNear ? 0.55 : 0.28})`;
        ctx.beginPath();
        ctx.moveTo(xTL - gPad, yTop - gPad * 0.6);
        ctx.lineTo(xTR + gPad, yTop - gPad * 0.6);
        ctx.lineTo(xBR + gPad, yBot + gPad * 0.6);
        ctx.lineTo(xBL - gPad, yBot + gPad * 0.6);
        ctx.closePath();
        ctx.fill();

        // 2. 手前側面の立体厚み（3Dプレートの奥行き影）
        const depthH = 4.0 * s;
        ctx.fillStyle = `rgba(${style.rgb}, 0.85)`;
        ctx.beginPath();
        ctx.moveTo(xBL, yBot);
        ctx.lineTo(xBR, yBot);
        ctx.lineTo(xBR + 1.5 * s, yBot + depthH);
        ctx.lineTo(xBL - 1.5 * s, yBot + depthH);
        ctx.closePath();
        ctx.fill();

        // 3. 発光する近未来ホワイトコア本体
        ctx.fillStyle = style.coreColor;
        ctx.beginPath();
        ctx.moveTo(xTL, yTop);
        ctx.lineTo(xTR, yTop);
        ctx.lineTo(xBR, yBot);
        ctx.lineTo(xBL, yBot);
        ctx.closePath();
        ctx.fill();

        // 4. ネオンカラー縁取り + 上端ハイライト
        ctx.strokeStyle = this.isNear ? '#ffffff' : style.noteColor;
        ctx.lineWidth = Math.max(1.2, 2.4 * s);
        ctx.stroke();

        // 中央の白い光沢帯（視認性アップ）
        const innerPad = 14 * s;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(LANE_CENTER_X + (this.direction - 1.5) * LANE_WIDTH_J * s - (52 * s - innerPad * 0.2), y - 2.5 * s, (104 * s - innerPad * 0.4), 5.0 * s);

        // 5. 方向バッジ（奥から手前に大きく見える矢印記号）
        if (s >= 0.40) {
            const cx = laneCenterX(this.direction, s);
            ctx.fillStyle = '#0c1224';
            ctx.beginPath();
            ctx.arc(cx, y, 10.5 * s, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = style.noteColor;
            ctx.lineWidth = Math.max(1.0, 1.8 * s);
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${Math.max(9, Math.round(13 * s))}px "Arial Black", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(NOTE_ARROW_LABELS[this.direction], cx, y + 0.5 * s);
        }

        ctx.restore();
    }
}

// =============================================================================
// ロングノーツ(HOLD)対応の譜面データ
// =============================================================================
// ■ EXPERT 専用譜面 (EXPERT_CHARTS)
//   音源の解析結果（キック・スネア・ボーカルのアクセント位置と伸ばし音）と曲の構成に合わせて作った譜面。
//   taps  : 通常ノーツ。各値 = 16分スロット番号 × 4 + レーン番号 (0=D, 1=F, 2=J, 3=K)
//   holds : ロングノーツ。[始点(スロット×4+レーン), 長さ(16分スロット数)] の組を並べた配列
//   時刻 = beatOffset + スロット番号 × (60 / BPM / 4) 秒
//   同じスロットに複数のレーンがあれば同時押し。ロング中は最大2本まで（残りの指で他レーンを叩く）。
const EXPERT_CHARTS = {
    // Dance With Me
    dance_with_me: {
        taps: [
            3, 10, 17, 24, 32, 41, 50, 59, 65, 74, 83, 89, 99, 106, 113, 123, 128, 137, 146, 155,
            160, 169, 178, 187, 195, 202, 209, 216, 227, 234, 237, 240, 247, 250, 253, 259, 262, 265, 272, 277,
            282, 290, 293, 296, 302, 305, 312, 318, 320, 329, 338, 341, 346, 352, 361, 370, 379, 382, 384, 393,
            402, 411, 419, 426, 432, 443, 444, 451, 459, 464, 475, 476, 483, 485, 490, 496, 507, 509, 512, 515,
            517, 522, 524, 529, 531, 534, 539, 540, 546, 551, 552, 563, 564, 571, 578, 587, 590, 595, 602, 607,
            609, 610, 617, 626, 632, 640, 643, 646, 648, 655, 656, 663, 665, 671, 673, 674, 679, 682, 685, 690,
            698, 701, 706, 709, 712, 717, 720, 722, 725, 728, 733, 736, 741, 747, 748, 753, 759, 760, 765, 768,
            771, 773, 776, 783, 785, 788, 795, 797, 803, 805, 810, 812, 819, 821, 827, 828, 833, 836, 843, 848,
            857, 864, 869, 875, 876, 881, 887, 888, 896, 907, 913, 915, 920, 922, 929, 938, 945, 954, 961, 966,
            969, 974, 977, 986, 993, 1002, 1005, 1010, 1017, 1022, 1025, 1027, 1030, 1035, 1042, 1045, 1050, 1057, 1062, 1067,
            1070, 1073, 1075, 1081, 1086, 1091, 1096, 1106, 1108, 1115, 1120, 1130, 1139, 1146, 1152, 1155, 1163, 1170, 1172, 1179,
            1184, 1189, 1194, 1199, 1202, 1209, 1216, 1219, 1221, 1226, 1231, 1232, 1237, 1242, 1247, 1248, 1254, 1257, 1263, 1264,
            1270, 1273, 1279, 1280, 1282, 1285, 1290, 1292, 1299, 1302, 1305, 1308, 1315, 1318, 1321, 1324, 1331, 1334, 1337, 1340,
            1345, 1347, 1350, 1353, 1356, 1363, 1366, 1369, 1372, 1377, 1382, 1385, 1391, 1392, 1397, 1402, 1405, 1410, 1418, 1425,
            1434, 1442, 1449, 1458, 1461, 1466, 1469, 1471, 1474, 1476, 1482, 1485, 1491, 1492, 1498, 1501, 1503, 1504, 1511, 1513,
            1518, 1520, 1523, 1526, 1529, 1534, 1537, 1545, 1554, 1561, 1569, 1578, 1585, 1590, 1593, 1598, 1600, 1603, 1605, 1610,
            1613, 1616, 1619, 1621, 1626, 1628, 1634, 1639, 1640, 1642, 1647, 1648, 1650, 1655, 1658, 1666, 1674, 1681, 1690, 1697,
            1706, 1713, 1718, 1721, 1726, 1728, 1731, 1733, 1736, 1738, 1741, 1747, 1748, 1753, 1755, 1756, 1761, 1763, 1764, 1769,
            1775, 1777, 1780, 1787, 1789, 1792, 1795, 1798, 1801, 1804, 1809, 1814, 1819, 1822, 1824, 1825, 1827, 1830, 1833, 1839,
            1842, 1845, 1850, 1853, 1858, 1861, 1867, 1869, 1874, 1879, 1881, 1886, 1889, 1891, 1894, 1897, 1899, 1902, 1905, 1907,
            1910, 1913, 1918, 1920, 1923, 1926, 1929, 1932, 1937, 1939, 1942, 1945, 1947, 1950, 1955, 1957, 1962, 1965, 1967, 1970,
            1973, 1979, 1981, 1987, 1988, 1993, 1994, 1996, 2001, 2003, 2004, 2010, 2013, 2016, 2019, 2022, 2025, 2028, 2035, 2038,
            2041, 2044, 2049, 2050, 2052, 2057, 2058, 2060, 2065, 2066, 2068, 2073, 2074, 2076, 2081, 2086, 2089, 2092, 2097, 2102,
            2104, 2109, 2112, 2115, 2118, 2121, 2127, 2128, 2130, 2133, 2138, 2143, 2144, 2146, 2151, 2153, 2154, 2159, 2160, 2161,
            2162, 2167, 2169, 2174, 2176, 2179, 2182, 2184, 2191, 2192, 2193, 2194, 2199, 2200, 2207, 2208, 2209, 2210, 2215, 2216,
            2218, 2223, 2224, 2226, 2229, 2232, 2234, 2239, 2240, 2242, 2247, 2248, 2250, 2255, 2256, 2258, 2263, 2264, 2271, 2272,
            2278, 2283, 2284, 2290, 2295, 2296, 2302, 2304, 2307, 2309, 2312, 2314, 2317, 2320, 2323, 2325, 2331, 2332, 2337, 2339,
            2340, 2345, 2347, 2348, 2353, 2355, 2356, 2361, 2363, 2364, 2369, 2371, 2374, 2376, 2377, 2379, 2382, 2384, 2391, 2393,
            2398, 2400, 2403, 2405, 2410, 2413, 2416, 2419, 2421, 2427, 2429, 2432, 2435, 2437, 2440, 2447, 2448, 2453, 2459, 2461,
            2467, 2475, 2477, 2483, 2485, 2491, 2493, 2498, 2501, 2506, 2511, 2514, 2517, 2520, 2525, 2528, 2531, 2534, 2537, 2540,
            2547, 2550, 2553, 2556, 2561, 2563, 2566, 2569, 2575
        ],
        holds: [
            64, 12, 291, 8, 417, 8, 450, 6, 545, 8,
            576, 6, 672, 6, 707, 6, 738, 8, 834, 8,
            939, 6, 1024, 8, 1105, 12, 1408, 12, 1411, 12,
            1536, 12, 1539, 12, 1633, 6, 1664, 12, 1667, 12,
            1762, 6, 1856, 10, 1952, 6, 2051, 10, 2241, 10,
            2338, 6, 2434, 10, 2464, 6
        ]
    },
    // What! (Club Beat)
    what_club_beat: {
        taps: [
            65, 75, 81, 91, 96, 107, 112, 123, 128, 137, 146, 155, 163, 169, 178, 187, 193, 203, 208, 219,
            224, 234, 241, 251, 256, 265, 274, 282, 288, 298, 305, 312, 320, 329, 338, 347, 355, 362, 369, 376,
            387, 394, 401, 408, 419, 426, 432, 443, 451, 457, 466, 472, 480, 489, 498, 507, 513, 522, 529, 537,
            545, 555, 561, 571, 577, 586, 591, 593, 598, 603, 610, 617, 623, 624, 626, 633, 640, 649, 654, 659,
            664, 673, 682, 689, 698, 704, 706, 713, 716, 722, 729, 737, 746, 748, 751, 753, 762, 768, 771, 779,
            780, 787, 792, 801, 810, 813, 816, 818, 826, 832, 842, 847, 848, 858, 864, 867, 874, 879, 880, 886,
            891, 899, 905, 910, 912, 923, 928, 931, 937, 944, 946, 955, 960, 969, 975, 976, 985, 992, 1001, 1004,
            1007, 1009, 1014, 1019, 1025, 1035, 1037, 1040, 1043, 1049, 1056, 1059, 1066, 1073, 1076, 1083, 1088, 1098, 1101, 1107,
            1112, 1120, 1125, 1130, 1139, 1142, 1145, 1155, 1160, 1166, 1169, 1179, 1184, 1193, 1198, 1203, 1210, 1216, 1226, 1229,
            1235, 1240, 1251, 1256, 1262, 1267, 1268, 1274, 1283, 1289, 1294, 1297, 1307, 1313, 1321, 1326, 1331, 1338, 1341, 1347,
            1353, 1358, 1360, 1370, 1372, 1377, 1382, 1385, 1392, 1397, 1402, 1408, 1410, 1418, 1421, 1424, 1432, 1438, 1443, 1450,
            1456, 1459, 1467, 1472, 1475, 1483, 1485, 1491, 1496, 1501, 1507, 1513, 1519, 1521, 1526, 1529, 1537, 1547, 1549, 1554,
            1560, 1568, 1574, 1577, 1582, 1584, 1594, 1601, 1610, 1613, 1618, 1621, 1626, 1633, 1642, 1647, 1650, 1657, 1665, 1674,
            1679, 1682, 1689, 1697, 1706, 1709, 1714, 1721, 1726, 1728, 1737, 1742, 1744, 1753, 1762, 1769, 1772, 1777, 1786, 1789,
            1792, 1801, 1806, 1809, 1817, 1820, 1825, 1834, 1841, 1850, 1852, 1858, 1866, 1871, 1872, 1874, 1882, 1887, 1888, 1898,
            1907, 1912, 1920, 1923, 1930, 1935, 1936, 1946, 1953, 1962, 1969, 1971, 1977, 1980, 1985, 1993, 1999, 2000, 2005, 2011,
            2012, 2019, 2025, 2028, 2033, 2035, 2036, 2041, 2047, 2049, 2057, 2060, 2067, 2073, 2076, 2081, 2090, 2093, 2098, 2101,
            2106, 2112, 2115, 2117, 2122, 2124, 2131, 2133, 2138, 2140, 2147, 2150, 2153, 2156, 2163, 2166, 2169, 2172, 2177, 2179,
            2182, 2185, 2191, 2192, 2197, 2202, 2207, 2210, 2213, 2218, 2220, 2225, 2227, 2230, 2233, 2236, 2241, 2243, 2246, 2249,
            2252, 2259, 2261, 2266, 2268, 2273, 2275, 2278, 2281, 2287, 2288, 2294, 2297, 2303, 2304, 2306, 2309, 2314, 2319, 2320,
            2326, 2329, 2335, 2336, 2338, 2341, 2346, 2348, 2355, 2357, 2362, 2365, 2370, 2378, 2385, 2394, 2401, 2410, 2417, 2422,
            2425, 2430, 2432, 2435, 2438, 2441, 2447, 2448, 2454, 2457, 2463, 2464, 2470, 2472, 2473, 2475, 2478, 2480, 2481, 2483,
            2486, 2489, 2494, 2497, 2505, 2514, 2521, 2530, 2537, 2546, 2549, 2554, 2557, 2560, 2563, 2565, 2568, 2570, 2571, 2573,
            2576, 2579, 2581, 2587, 2589, 2592, 2594, 2595, 2597, 2602, 2605, 2608, 2611, 2613, 2618, 2621, 2626, 2634, 2641, 2650,
            2657, 2666, 2673, 2678, 2681, 2686, 2688, 2691, 2694, 2696, 2697, 2699, 2702, 2704, 2711, 2713, 2718, 2720, 2723, 2726,
            2729, 2735, 2736, 2737, 2738, 2743, 2745, 2750, 2753, 2761, 2770, 2777, 2786, 2793, 2802, 2805, 2810, 2813, 2816, 2818,
            2819, 2821, 2824, 2826, 2829, 2832, 2835, 2837, 2842, 2845, 2848, 2851, 2854, 2857, 2863, 2864, 2866, 2871, 2873, 2874,
            2881, 2890, 2897, 2906, 2913, 2922, 2929, 2934, 2937, 2942, 2944, 2945, 2947, 2950, 2953, 2958, 2960, 2967, 2969, 2974,
            2977, 2979, 2982, 2984, 2985, 2987, 2990, 2993, 2999, 3001, 3006, 3009, 3018, 3025, 3034, 3041, 3050, 3057, 3062, 3065,
            3070, 3073, 3075, 3078, 3081, 3083, 3086, 3089, 3094, 3097, 3102, 3104, 3107, 3110, 3112, 3119, 3120, 3122, 3127, 3129,
            3134, 3137, 3145, 3154, 3161, 3169, 3178, 3185, 3190, 3193, 3198, 3200, 3203, 3205, 3210, 3212, 3217, 3218, 3219, 3220,
            3225, 3226, 3228, 3233, 3238, 3241, 3246, 3249, 3254, 3257, 3262, 3265, 3267, 3270, 3273, 3275, 3278, 3281, 3286, 3291,
            3294, 3297, 3299, 3302, 3305, 3311, 3313, 3314, 3316, 3321, 3322, 3323, 3324, 3329, 3330, 3331, 3332, 3338, 3341, 3344,
            3347, 3349, 3352, 3354, 3357, 3360, 3363, 3366, 3369, 3374, 3376, 3377, 3379, 3382, 3385, 3387, 3390, 3392, 3393, 3395,
            3398, 3400, 3403, 3406, 3408, 3415, 3416, 3421, 3423, 3424, 3430, 3433, 3439, 3440, 3446, 3449, 3454, 3456, 3462, 3465,
            3468, 3474, 3477, 3480, 3486, 3488, 3494, 3497, 3500, 3505, 3506, 3508, 3513, 3515, 3518, 3520, 3523, 3526, 3529, 3532,
            3535, 3537, 3542, 3545, 3547, 3550, 3553, 3559, 3561, 3564, 3566, 3567, 3569, 3575, 3576, 3577, 3578, 3583, 3584, 3586,
            3589, 3592, 3594, 3595, 3597, 3603, 3604, 3609, 3610, 3617, 3626, 3633, 3642, 3650, 3655, 3656, 3658, 3663, 3664, 3666,
            3671, 3672, 3678, 3680, 3683, 3686, 3688, 3691, 3694, 3696, 3699, 3701, 3704, 3707, 3710, 3712, 3713, 3715, 3718, 3721,
            3727, 3728, 3730, 3733, 3736, 3738, 3743, 3744, 3746, 3749, 3754, 3756, 3761, 3762, 3763, 3764, 3769, 3771, 3774, 3776,
            3779, 3782, 3785, 3787, 3790, 3792, 3793, 3795, 3798, 3801, 3806, 3809, 3818, 3825, 3833, 3841, 3844, 3849, 3855, 3857,
            3860, 3867, 3869, 3872, 3875, 3877, 3880, 3883, 3885, 3888, 3891, 3893, 3898, 3903, 3904, 3906, 3911, 3913, 3918, 3920,
            3923, 3926, 3929, 3931, 3934, 3936, 3939, 3941, 3944, 3946, 3951, 3952, 3953, 3954, 3959, 3962, 3967, 3968, 3970, 3973,
            3978, 3983, 3984, 3986, 3991, 3993, 3998, 4001, 4009, 4018, 4025, 4030, 4033, 4038
        ],
        holds: [
            160, 6, 291, 6, 417, 6, 546, 6, 576, 8,
            707, 8, 833, 8, 962, 8, 1241, 8, 1288, 4,
            1371, 10, 1433, 10, 1482, 8, 1512, 4, 1579, 4,
            1600, 16, 1731, 16, 1857, 16, 1986, 16, 2368, 12,
            2371, 12, 2496, 12, 2499, 12, 2624, 12, 2627, 12,
            2752, 12, 2755, 12, 2880, 12, 2883, 12, 3008, 12,
            3011, 12, 3136, 12, 3139, 12, 3264, 10, 3459, 10,
            3616, 6, 3619, 6, 3649, 10, 3808, 6, 3811, 6,
            3842, 10, 4000, 6, 4003, 6
        ]
    },
    // Let It Go
    let_it_go: {
        taps: [
            1, 10, 17, 26, 35, 42, 49, 57, 65, 74, 81, 90, 97, 106, 113, 122, 130, 137, 144, 153,
            162, 169, 176, 185, 194, 202, 209, 217, 225, 234, 243, 250, 258, 266, 275, 282, 288, 298, 307, 314,
            322, 330, 337, 346, 353, 362, 369, 377, 384, 393, 403, 408, 416, 425, 435, 440, 448, 457, 466, 474,
            480, 489, 498, 504, 514, 521, 530, 536, 543, 544, 546, 549, 554, 559, 560, 566, 569, 575, 576, 584,
            595, 600, 608, 619, 624, 631, 632, 639, 642, 650, 657, 664, 671, 673, 681, 684, 689, 691, 692, 697,
            705, 707, 713, 718, 721, 731, 739, 746, 753, 762, 768, 770, 777, 784, 793, 800, 805, 810, 813, 818,
            825, 830, 833, 842, 849, 859, 862, 865, 870, 875, 881, 882, 889, 896, 899, 902, 905, 911, 912, 914,
            917, 922, 927, 930, 938, 946, 948, 955, 960, 963, 971, 972, 979, 985, 993, 995, 1001, 1007, 1009, 1017,
            1025, 1027, 1034, 1039, 1041, 1050, 1056, 1065, 1074, 1082, 1088, 1094, 1096, 1106, 1112, 1123, 1130, 1136, 1139, 1145,
            1148, 1151, 1153, 1161, 1164, 1171, 1173, 1176, 1183, 1185, 1190, 1193, 1195, 1203, 1205, 1210, 1213, 1218, 1221, 1226,
            1234, 1237, 1242, 1248, 1250, 1253, 1256, 1262, 1264, 1270, 1272, 1278, 1280, 1283, 1290, 1292, 1298, 1303, 1306, 1308,
            1315, 1318, 1321, 1324, 1331, 1334, 1336, 1344, 1354, 1359, 1362, 1368, 1376, 1379, 1382, 1384, 1395, 1402, 1409, 1418,
            1425, 1434, 1442, 1449, 1457, 1466, 1473, 1482, 1490, 1497, 1502, 1504, 1513, 1522, 1527, 1530, 1533, 1536, 1539, 1542,
            1545, 1548, 1555, 1556, 1558, 1561, 1564, 1569, 1574, 1577, 1579, 1582, 1584, 1590, 1593, 1599, 1600, 1602, 1605, 1610,
            1612, 1617, 1619, 1622, 1625, 1628, 1633, 1635, 1638, 1641, 1644, 1651, 1654, 1657, 1660, 1665, 1670, 1673, 1679, 1680,
            1682, 1685, 1690, 1695, 1696, 1698, 1701, 1706, 1708, 1715, 1718, 1721, 1724, 1729, 1731, 1734, 1737, 1743, 1744, 1749,
            1754, 1759, 1762, 1765, 1770, 1772, 1779, 1782, 1785, 1790, 1793, 1801, 1810, 1817, 1825, 1834, 1841, 1846, 1849, 1854,
            1856, 1859, 1861, 1866, 1869, 1872, 1874, 1875, 1877, 1882, 1885, 1888, 1891, 1894, 1896, 1903, 1904, 1906, 1911, 1913,
            1918, 1921, 1930, 1937, 1946, 1954, 1961, 1970, 1973, 1978, 1981, 1984, 1986, 1991, 1993, 1999, 2000, 2001, 2002, 2007,
            2009, 2015, 2018, 2020, 2025, 2026, 2028, 2033, 2035, 2036, 2041, 2042, 2049, 2058, 2065, 2074, 2082, 2089, 2098, 2101,
            2106, 2109, 2112, 2115, 2117, 2120, 2122, 2123, 2125, 2128, 2131, 2133, 2136, 2138, 2143, 2144, 2145, 2146, 2151, 2152,
            2153, 2154, 2159, 2160, 2162, 2167, 2169, 2174, 2177, 2185, 2194, 2201, 2209, 2218, 2225, 2230, 2233, 2238, 2240, 2241,
            2243, 2246, 2249, 2255, 2256, 2258, 2261, 2266, 2271, 2272, 2274, 2279, 2281, 2286, 2288, 2291, 2294, 2297, 2302, 2305,
            2314, 2321, 2330, 2337, 2346, 2353, 2358, 2361, 2366, 2368, 2371, 2374, 2376, 2377, 2379, 2382, 2384, 2387, 2390, 2393,
            2399, 2400, 2402, 2405, 2410, 2412, 2417, 2419, 2422, 2425, 2427, 2428, 2433, 2434, 2435, 2436, 2441, 2444, 2449, 2451,
            2454, 2459, 2462, 2464, 2467, 2470, 2473, 2476, 2481, 2482, 2483, 2484, 2489, 2490, 2492, 2497, 2498, 2500, 2506, 2508,
            2513, 2516, 2518, 2521, 2526, 2529, 2534, 2536, 2541, 2544, 2546, 2549, 2554, 2556, 2561, 2562, 2563, 2564, 2569, 2571,
            2572, 2577, 2579, 2582, 2584, 2587, 2590, 2592, 2595, 2597, 2600, 2602, 2605, 2608, 2610, 2611, 2613, 2618, 2620, 2627,
            2628, 2634, 2639, 2640, 2646, 2648, 2651, 2654, 2656, 2659, 2662, 2664, 2670, 2675, 2676, 2678, 2681, 2686, 2688, 2691,
            2694, 2697, 2700, 2705, 2707, 2710, 2715, 2718, 2720, 2721, 2723, 2726, 2729, 2731, 2734, 2736, 2737, 2739, 2742, 2745,
            2751, 2752, 2754, 2757, 2760, 2762, 2765
        ],
        holds: [
            0, 14, 131, 14, 224, 6, 257, 14, 386, 14,
            483, 6, 578, 12, 585, 10, 682, 6, 712, 10,
            763, 16, 832, 12, 945, 6, 970, 8, 1000, 8,
            1051, 10, 1089, 10, 1146, 6, 1192, 6, 1235, 6,
            1281, 6, 1345, 12, 1408, 16, 1411, 16, 1792, 12,
            1795, 12, 1920, 12, 1923, 12, 2048, 12, 2051, 12,
            2176, 12, 2179, 12, 2304, 12, 2307, 12, 2499, 8,
            2625, 8
        ]
    },
    // Marmot Phonk
    marmot_phonk: {
        taps: [
            128, 137, 146, 155, 161, 171, 177, 187, 193, 202, 211, 217, 227, 234, 241, 250, 257, 266, 273, 282,
            289, 298, 305, 314, 320, 330, 336, 346, 355, 362, 368, 379, 384, 395, 400, 411, 416, 425, 435, 441,
            451, 457, 467, 473, 481, 490, 497, 502, 505, 510, 515, 518, 521, 524, 531, 534, 537, 544, 554, 560,
            563, 566, 568, 574, 577, 586, 592, 601, 610, 617, 624, 630, 633, 636, 641, 646, 649, 655, 656, 662,
            665, 671, 672, 682, 688, 694, 696, 702, 704, 714, 723, 728, 736, 739, 746, 752, 758, 761, 766, 769,
            778, 785, 794, 802, 809, 818, 821, 826, 829, 832, 834, 835, 837, 842, 844, 849, 851, 854, 857, 860,
            865, 867, 870, 873, 878, 880, 887, 889, 894, 897, 905, 914, 921, 929, 938, 945, 950, 953, 958, 960,
            963, 966, 969, 974, 976, 979, 982, 985, 990, 995, 997, 1002, 1004, 1011, 1013, 1018, 1021, 1026, 1029, 1035,
            1037, 1043, 1051, 1059, 1061, 1067, 1069, 1075, 1077, 1083, 1085, 1088, 1091, 1093, 1098, 1101, 1107, 1109, 1115, 1117,
            1122, 1125, 1130, 1133, 1138, 1141, 1146, 1149, 1152, 1154, 1155, 1157, 1162, 1164, 1171, 1174, 1176, 1183, 1184, 1195,
            1200, 1211, 1216, 1223, 1224, 1231, 1232, 1233, 1234, 1239, 1240, 1247, 1248, 1250, 1253, 1258, 1261, 1267, 1268, 1274,
            1277, 1280, 1283, 1286, 1289, 1294, 1296, 1302, 1305, 1310, 1312, 1317, 1322, 1324, 1329, 1331, 1334, 1336, 1341, 1344,
            1347, 1349, 1354, 1356, 1363, 1365, 1370, 1372, 1379, 1382, 1385, 1388, 1395, 1398, 1401, 1404, 1409, 1411, 1414, 1416,
            1423, 1426, 1431, 1434, 1439, 1440, 1447, 1448, 1455, 1456, 1463, 1464, 1471, 1473, 1478, 1481, 1486, 1489, 1491, 1494,
            1497, 1502, 1504, 1510, 1513, 1519, 1520, 1527, 1528, 1534, 1536, 1539, 1542, 1544, 1547, 1555, 1560, 1571, 1572, 1579,
            1580, 1587, 1588, 1595, 1596, 1601, 1602, 1603, 1604, 1609, 1610, 1615, 1618, 1621, 1626, 1629, 1634, 1637, 1642, 1645,
            1650, 1653, 1658, 1661, 1664, 1667, 1669, 1672, 1674, 1675, 1677, 1680, 1682, 1683, 1685, 1691, 1692, 1699, 1704, 1715,
            1720, 1728, 1735, 1736, 1742, 1744, 1750, 1752, 1758, 1760, 1766, 1769, 1772, 1777, 1782, 1785, 1788, 1793, 1795, 1796,
            1803, 1804, 1811, 1816, 1827, 1828, 1835, 1836, 1843, 1844, 1851, 1852, 1857, 1863, 1864, 1869, 1872, 1877, 1880, 1885,
            1888, 1891, 1893, 1896, 1899, 1902, 1905, 1907, 1908, 1915, 1917, 1920, 1923, 1926, 1929, 1932, 1939, 1942, 1944, 1951,
            1952, 1963, 1968, 1979, 1987, 1988, 1995, 1996, 2001, 2003, 2004, 2011, 2012, 2017, 2019, 2022, 2025, 2027, 2030, 2032,
            2038, 2041, 2046, 2049, 2057, 2065, 2074, 2082, 2089, 2097, 2106, 2114, 2121, 2129, 2138, 2147, 2154, 2161, 2169, 2177,
            2186, 2193, 2202, 2209, 2218, 2221, 2226, 2229, 2234, 2237, 2240, 2243, 2245, 2250, 2252, 2257, 2258, 2259, 2267, 2269,
            2275, 2278, 2281, 2283, 2286, 2289, 2291, 2294, 2297, 2302, 2305, 2314, 2321, 2330, 2337, 2346, 2349, 2354, 2357, 2362,
            2365, 2368, 2371, 2373, 2378, 2380, 2386, 2388, 2394, 2397, 2400, 2406, 2409, 2412, 2418, 2421, 2426, 2429, 2434, 2442,
            2449, 2458, 2465, 2474, 2477, 2482, 2485, 2490, 2493, 2496, 2499, 2502, 2504, 2507, 2510, 2512, 2518, 2520, 2526, 2528,
            2534, 2536, 2539, 2542, 2544, 2547, 2550, 2552, 2557, 2560, 2563, 2569, 2576, 2587, 2595, 2597, 2600, 2611, 2617, 2620,
            2627, 2629, 2632, 2637, 2643, 2645, 2648, 2656, 2665, 2670, 2675, 2678, 2681, 2686, 2689, 2691, 2694, 2697, 2702, 2705,
            2715, 2721, 2730, 2735, 2737, 2746, 2753, 2755, 2758, 2763, 2766, 2769, 2771, 2777, 2784, 2793, 2802, 2807, 2808, 2813,
            2816, 2819, 2822, 2825, 2830, 2832, 2838, 2841, 2846, 2849, 2854, 2856, 2861, 2864, 2866, 2869, 2874, 2877, 2880, 2882,
            2885, 2888, 2890, 2891, 2893, 2896, 2898, 2899, 2901, 2906, 2911, 2912, 2914, 2919, 2920, 2922, 2927, 2928, 2934, 2939,
            2940, 2946, 2951, 2952, 2959, 2960, 2965, 2968, 2971, 2973, 2979, 2980, 2985, 2991, 2992, 2994, 2997, 3000, 3002, 3003,
            3008, 3011, 3014, 3016, 3019, 3022, 3024, 3027, 3030, 3035, 3038, 3043, 3050, 3058, 3061, 3066, 3069, 3072, 3074, 3082,
            3084, 3090, 3092, 3098, 3103, 3104, 3106, 3111, 3112, 3114, 3119, 3120, 3122, 3125, 3131, 3132, 3137, 3139, 3142, 3145,
            3148, 3153, 3155, 3156, 3161, 3167, 3169, 3175, 3177, 3183, 3185, 3186, 3191, 3193, 3199, 3201, 3207, 3209, 3212, 3217,
            3219, 3220, 3227, 3229, 3235, 3236, 3241, 3247, 3248, 3253, 3259, 3260, 3265, 3266, 3268, 3273, 3274, 3276, 3282, 3285,
            3288, 3290, 3293, 3296, 3298, 3301, 3304, 3310, 3312, 3315, 3318, 3320, 3326, 3328, 3331, 3339, 3340, 3347, 3349, 3355,
            3357, 3363, 3365, 3371, 3373, 3379, 3381, 3387, 3389, 3394, 3397, 3400, 3402, 3405, 3410, 3413, 3418, 3420, 3425, 3426,
            3428, 3433, 3434, 3436, 3441, 3442, 3443, 3444, 3449, 3454, 3456, 3457, 3459, 3462, 3465, 3471, 3472, 3473, 3474, 3479,
            3480, 3482, 3485, 3488, 3491, 3494, 3497, 3500, 3505, 3507, 3510, 3513, 3516, 3523, 3526, 3528, 3531, 3534, 3539, 3542,
            3547, 3548, 3555, 3558, 3560, 3567, 3569, 3572, 3577, 3579, 3580, 3585, 3587, 3593, 3599, 3601, 3607, 3609, 3610, 3615,
            3617, 3618, 3623, 3625, 3626, 3631, 3633, 3638, 3641, 3643, 3646, 3649, 3654, 3657, 3660, 3665, 3666, 3668, 3674, 3676,
            3682, 3684, 3690, 3695, 3696, 3702, 3704, 3710, 3712, 3715, 3718, 3723, 3724, 3731, 3734, 3736, 3743, 3744, 3751, 3753,
            3759, 3761, 3767, 3775, 3778, 3786, 3795, 3802, 3810, 3815, 3818, 3823, 3826, 3831, 3834, 3839, 3840, 3842, 3845, 3850,
            3852, 3859, 3861, 3866, 3868, 3873, 3874, 3875, 3876, 3882, 3885, 3888, 3891, 3893, 3898, 3901, 3904, 3907, 3909, 3912,
            3914, 3917, 3920, 3923, 3925, 3931, 3933, 3936, 3943, 3944, 3945, 3946, 3951, 3952, 3954, 3959, 3961, 3967, 3968, 3975,
            3977, 3980, 3985, 3987, 3988, 3993, 3999, 4000, 4005, 4008, 4011, 4013, 4016, 4019, 4021, 4024, 4026, 4031, 4032, 4034,
            4037, 4042, 4045, 4050, 4057, 4065, 4074, 4081, 4086, 4089, 4094, 4097, 4102, 4107, 4110, 4113, 4115, 4118, 4121, 4127,
            4130, 4133, 4138, 4143, 4146, 4149, 4155, 4158, 4160, 4163, 4165, 4170, 4175, 4176, 4178, 4181, 4184, 4186, 4191, 4192,
            4194, 4197, 4200, 4202, 4207, 4208, 4209, 4210, 4215, 4216, 4218, 4221, 4224, 4226, 4229, 4232, 4234, 4237, 4240, 4242,
            4245, 4248, 4253, 4256, 4258, 4261, 4264, 4269, 4272, 4274, 4277, 4280, 4282, 4285, 4288, 4291, 4293, 4298, 4303, 4304,
            4309, 4312, 4314, 4319, 4320, 4322, 4325, 4328, 4330
        ],
        holds: [
            192, 12, 259, 16, 321, 16, 386, 16, 448, 8,
            579, 8, 705, 8, 768, 12, 771, 12, 896, 12,
            899, 12, 1024, 12, 1042, 4, 1104, 4, 1185, 8,
            1186, 8, 1299, 4, 1425, 4, 1537, 12, 1554, 4,
            1616, 4, 1697, 8, 1698, 8, 1747, 4, 1794, 12,
            1809, 4, 1866, 6, 1953, 8, 1954, 8, 2048, 16,
            2051, 16, 2176, 10, 2179, 10, 2264, 6, 2304, 10,
            2307, 10, 2395, 6, 2432, 10, 2435, 10, 2521, 6,
            2562, 16, 2688, 16, 2835, 4, 2913, 10, 2962, 4,
            3009, 10, 3040, 4, 3059, 6, 3081, 6, 3154, 4,
            3168, 8, 3202, 10, 3275, 6, 3313, 6, 3338, 6,
            3360, 6, 3403, 6, 3529, 6, 3570, 6, 3592, 6,
            3659, 6, 3681, 10, 3746, 4, 3760, 12, 3777, 10,
            3970, 10, 4048, 8, 4051, 8, 4096, 12, 4227, 12
        ]
    }
};

// ■ NORMAL / HARD のロングノーツ (HOLD_CONVERT)
//   既存の譜面はそのまま残し、一部の通常ノーツをロングノーツに置き換える（ノーツ数・リズムは変わらない）。
//   各値 = [始点の時刻(秒), レーン番号, 長さ(秒)] を平らに並べた配列。
const HOLD_CONVERT = {
    dance_with_me: {
        NORMAL: [
            6, 0, 1.0, 10, 0, 1.0, 15, 2, 1.0, 19, 0, 1.5,
            23, 2, 1.0, 26, 0, 1.5, 30, 0, 1.5, 34, 0, 1.5,
            46, 0, 1.0, 50, 0, 1.0, 54, 0, 1.0, 63, 2, 1.0,
            69, 1, 1.5, 75, 1, 1.0
        ],
        HARD: [
            7, 1, 1.0, 9, 0, 0.75, 11, 2, 1.0, 13, 3, 0.75,
            15, 2, 1.0, 19, 0, 1.5, 23, 2, 1.0, 27, 2, 1.5,
            31, 2, 1.75, 35, 2, 1.5, 46.25, 0, 1.0, 48.25, 0, 1.0,
            50.25, 0, 1.0, 52.25, 0, 1.0, 54.25, 0, 1.0, 58.25, 0, 1.5,
            62.25, 0, 1.0, 66, 0, 1.5, 70, 0, 1.0, 74, 0, 1.5,
            78, 0, 1.5
        ]
    },
    what_club_beat: {
        NORMAL: [
            4, 1, 1.0, 8, 2, 1.0, 12, 0, 1.0, 18, 0, 1.0,
            22, 0, 1.0, 26, 0, 1.0, 30, 0, 1.0, 35, 0, 0.75,
            41, 0, 1.0, 47, 0, 0.75, 50, 0, 1.5, 54, 0, 1.5,
            58, 0, 1.5, 62, 0, 1.5, 74, 0, 1.0, 80, 0, 1.0,
            86, 0, 1.0, 92, 0, 1.0, 98, 0, 1.0, 103, 1, 1.0,
            109, 1, 1.5, 115, 1, 1.0, 121, 1, 1.5, 127, 1, 1.0
        ],
        HARD: [
            2, 0, 1.0, 6, 0, 0.5, 10.5, 1, 0.75, 14, 0, 1.0,
            19, 2, 1.0, 23, 2, 1.0, 27, 2, 1.0, 31, 2, 1.0,
            33, 2, 0.75, 35, 0, 1.0, 39, 0, 0.75, 43, 0, 1.0,
            47, 0, 0.75, 50, 0, 0.5, 54, 0, 0.5, 58, 0, 0.5,
            62, 0, 0.5, 74.25, 0, 1.0, 78.25, 0, 1.5, 82.25, 0, 1.0,
            86.25, 0, 1.5, 90.25, 0, 1.0, 94.25, 0, 1.5, 98.25, 0, 1.0,
            103, 1, 1.0, 107, 1, 1.5, 111, 1, 1.0, 115, 1, 1.5,
            119, 1, 1.0, 123, 1, 1.5, 127, 1, 1.0
        ]
    },
    let_it_go: {
        NORMAL: [
            1, 1, 1.5, 5, 2, 1.0, 9, 1, 1.0, 13, 2, 1.0,
            18, 1, 1.5, 24, 0, 2.0, 30, 3, 1.5, 36, 0, 1.5,
            42, 0, 1.5, 44, 0, 1.5, 46, 0, 2.0, 57, 2, 1.0,
            63, 2, 1.5, 69, 2, 1.0, 75, 2, 1.5, 77, 2, 1.5,
            80, 0, 1.5, 84, 0, 1.5
        ],
        HARD: [
            1, 1, 1.25, 4, 0, 2.0, 9, 1, 1.25, 13, 2, 1.25,
            18.5, 2, 1.25, 22.5, 0, 1.25, 26.5, 2, 1.0, 30.5, 0, 1.25,
            34.5, 2, 2.0, 38, 0, 1.0, 42, 0, 1.5, 44, 0, 1.75,
            46, 0, 2.0, 56.25, 0, 1.5, 60.25, 0, 1.0, 64.25, 0, 1.5,
            68.25, 0, 1.0, 72.25, 0, 1.5, 76, 0, 1.5, 80, 0, 1.75,
            84, 0, 1.5
        ]
    },
    marmot_phonk: {
        NORMAL: [
            5.543, 3, 1.286, 8.971, 1, 1.286, 14.114, 1, 0.429, 17.543, 2, 0.429,
            22.686, 1, 0.857, 29.543, 0, 1.286, 36.4, 1, 0.857, 43.257, 1, 0.429,
            50.114, 1, 0.857, 58.686, 1, 0.429, 63.829, 0, 0.857, 77.543, 3, 0.857,
            84.4, 0, 1.286, 91.257, 2, 0.857, 98.114, 1, 0.857, 104.971, 2, 0.429,
            110.114, 2, 1.286, 113.543, 2, 1.286
        ],
        HARD: [
            5.971, 1, 0.643, 8.971, 3, 1.286, 14.971, 0, 0.857, 18.4, 0, 0.429,
            22.686, 0, 0.429, 28.686, 3, 0.429, 32.971, 1, 0.429, 38.971, 3, 0.857,
            43.257, 0, 0.857, 49.257, 0, 0.643, 54.4, 3, 0.857, 58.686, 3, 0.429,
            62.114, 1, 0.429, 65.543, 0, 0.429, 77.543, 0, 0.429, 82.686, 3, 0.857,
            87.829, 0, 1.071, 92.971, 3, 0.857, 98.114, 1, 0.643, 103.257, 1, 0.429,
            108.4, 2, 0.429, 110.114, 0, 1.071, 113.543, 0, 0.857
        ]
    }
};

// --- 3. 譜面データ (Chart) ---
// 全楽曲・全難易度 (NORMAL / HARD / EXPERT) のノーツデータを生成する。
class Chart {
    // 単体ノーツ追加
    static add(list, dir, time) {
        list.push(new Note(dir, Math.round(time * 1000) / 1000));
    }

    // 複数ノーツ一括追加 (基準時刻, [方向, オフセット秒, 方向, オフセット秒, ...])
    static addN(list, baseTime, ...pairs) {
        for (let i = 0; i < pairs.length; i += 2) {
            list.push(new Note(pairs[i], Math.round((baseTime + pairs[i + 1]) * 1000) / 1000));
        }
    }

    // ロングノーツ追加 (方向, 始点時刻, 長さ秒)
    static addHold(list, dir, time, length) {
        const t0 = Math.round(time * 1000) / 1000;
        const t1 = Math.round((time + length) * 1000) / 1000;
        list.push(new Note(dir, t0, 1.35, t1));
    }

    // 連打・トリル・階段生成ヘルパー
    static addRoll(list, startSec, count, stepSec, dirs) {
        for (let i = 0; i < count; i++) {
            list.push(new Note(dirs[i % dirs.length], Math.round((startSec + i * stepSec) * 1000) / 1000));
        }
    }

    // 曲IDと難易度からノーツ配列を生成し、targetTime順にソートして返す
    //   EXPERT        : 専用譜面データ (EXPERT_CHARTS) から生成
    //   NORMAL / HARD : 従来の譜面を生成し、HOLD_CONVERT のロングノーツを適用
    static loadChart(songId, difficulty = 'NORMAL') {
        let notes = [];
        if (difficulty === 'EXPERT' && EXPERT_CHARTS[songId]) {
            notes = this.loadExpert(songId);
        } else {
            if (songId === 'let_it_go') {
                notes = this.loadChartLetItGo(difficulty);
            } else if (songId === 'marmot_phonk') {
                notes = this.loadChartMarmotPhonk(difficulty);
            } else if (songId === 'what_club_beat') {
                notes = this.loadChartWhat(difficulty);
            } else {
                notes = this.loadChartDanceWithMe(difficulty);
            }
            this.applyHolds(notes, songId, difficulty);
        }
        return notes.sort((a, b) => a.targetTime - b.targetTime);
    }

    // EXPERT 専用譜面データ → ノーツ配列
    static loadExpert(songId) {
        const song = SONGS.find(s => s.id === songId) || SONGS[0];
        const data = EXPERT_CHARTS[song.id];
        const sixteenth = 60.0 / song.bpm / 4.0;
        const offset = song.beatOffset || 0;
        const list = [];
        for (const v of data.taps) this.add(list, v & 3, offset + (v >> 2) * sixteenth);
        for (let k = 0; k < data.holds.length; k += 2) {
            const v = data.holds[k];
            this.addHold(list, v & 3, offset + (v >> 2) * sixteenth, data.holds[k + 1] * sixteenth);
        }
        return list;
    }

    // NORMAL / HARD: 該当する通常ノーツ(時刻・レーンが一致)をロングノーツに置き換える
    static applyHolds(list, songId, difficulty) {
        const conv = HOLD_CONVERT[songId] && HOLD_CONVERT[songId][difficulty];
        if (!conv) return;
        for (let k = 0; k < conv.length; k += 3) {
            const t = conv[k], lane = conv[k + 1], len = conv[k + 2];
            const n = list.find(x => !x.isHold && x.direction === lane && Math.abs(x.targetTime - t) < 0.002);
            if (!n) continue;
            n.endTime = Math.round((n.targetTime + len) * 1000) / 1000;
            n.isHold = true;
        }
    }

    // =========================================================================
    // Track 1: Dance With Me (120 BPM, 82s, 41 Bars)
    // =========================================================================
    static loadChartDanceWithMe(difficulty) {
        const isHard = (difficulty === 'HARD');
        const list = [];
        const BarSec = 2.0;

        // 1. INTRO (0.0s ～ 6.0s / Bars 0 ～ 2)
        this.addN(list, 0, 0, 1.0, 3, 1.5, 1, 2.5, 2, 3.0);
        if (isHard) this.add(list, 3, 3.5);
        this.addN(list, 0, 0, 4.5, 1, 5.0, 3, 5.5);
        if (isHard) this.add(list, 2, 5.75);
    

        // 2. FIRST GROOVE (6.0s ～ 14.0s / Bars 3 ～ 6)
        for (let bar = 3; bar <= 6; bar++) {
            const b = bar * BarSec;
            if (bar === 3) {
                this.addN(list, b, 0, 0.0, 3, 0.5, 1, 1.0, 2, 1.5);
                if (isHard) this.addN(list, b, 0, 0.25, 3, 1.25);
            } else if (bar === 4) {
                this.addN(list, b, 2, 0.0, 1, 0.5, 0, 1.0, 3, 1.5);
                if (isHard) this.addN(list, b, 1, 0.75, 2, 1.25);
            } else if (bar === 5) {
                this.addN(list, b, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
                if (isHard) this.addN(list, b, 0, 0.25, 3, 1.75);
            } else {
                this.addN(list, b, 1, 0.0, 2, 0.5, 3, 1.0, 0, 1.5);
                if (isHard) this.addN(list, b, 1, 1.25, 2, 1.75);
            }
        
        }

        // 3. DROP 1 (14.0s ～ 26.0s / Bars 7 ～ 12)
        for (let bar = 7; bar <= 12; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, (bar % 4), 0.0, ((bar + 1) % 4), 0.5, ((bar + 3) % 4), 1.0, ((bar + 2) % 4), 1.5);
            if (isHard) {
                this.addN(list, b, (bar % 4), 0.25, ((bar + 2) % 4), 1.25);
            }
        
        }

        // 4. VERSE & VOCAL (26.0s ～ 38.0s / Bars 13 ～ 18)
        for (let bar = 13; bar <= 18; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
            if (isHard) this.addN(list, b, 0, 0.75, 3, 1.25);
        
        }

        // 5. SNARE ACCELERATION BUILD-UP (38.0s ～ 42.0s / Bars 19 ～ 20)
        for (let i = 0; i < 8; i++) {
            this.add(list, (i % 2 === 0 ? 1 : 2), 38.0 + i * 0.25);
        }
        if (isHard) {
            for (let i = 0; i < 8; i++) {
                this.add(list, (i % 4), 40.0 + i * 0.25);
                this.add(list, ((i + 2) % 4), 40.0 + i * 0.25 + 0.125);
            }
        } else {
            for (let i = 0; i < 8; i++) {
                this.add(list, (i % 4), 40.0 + i * 0.25);
            }
        }
    

        // 6. MAIN CLIMAX DROP 2 (42.0s ～ 66.0s / Bars 21 ～ 32)
        for (let bar = 21; bar <= 32; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
            if (isHard) {
                this.addN(list, b, 0, 0.25, 1, 0.75, 2, 1.25, 3, 1.75);
            }
        
        }

        // 7. OUTRO (66.0s ～ 81.0s / Bars 33 ～ 40)
        for (let bar = 33; bar <= 39; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 2, 0.5, 1, 1.0, 3, 1.5);
            if (isHard) this.addN(list, b, 1, 0.25, 2, 1.25);
        
        }
        this.add(list, 1, 80.5);

        return list;
    }

    // =========================================================================
    // Track 2: What! (Club Beat) (120 BPM, 132s, 66 Bars)
    // =========================================================================
    static loadChartWhat(difficulty) {
        const isHard = (difficulty === 'HARD');
        const list = [];
        const BarSec = 2.0;

        // 1. INTRO SCRATCH & BEAT IN (0.0s ～ 18.0s / Bars 0 ～ 8)
        this.addN(list, 0, 0, 2.0, 3, 3.0, 1, 4.0, 2, 5.0, 0, 6.0, 1, 6.5, 1, 7.0);
        if (isHard) this.addN(list, 0, 2, 2.5, 1, 3.5, 0, 4.5, 3, 5.5, 0, 6.75, 2, 7.25);
        this.addN(list, 8, 2, 0.0, 3, 0.5, 0, 1.0, 2, 1.5);
        this.addN(list, 10, 1, 0.0, 1, 0.5, 2, 1.0, 1, 1.5);
        if (isHard) this.addN(list, 10, 0, 0.25, 3, 0.75, 2, 1.25);
        this.addN(list, 12, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
        this.addN(list, 14, 0, 0.0, 3, 0.5, 1, 1.0, 2, 1.5);
        this.addN(list, 16, 2, 0.0, 1, 0.5, 0, 1.0, 3, 1.5);
        if (isHard) this.addN(list, 16, 1, 0.25, 2, 0.75, 0, 1.25, 3, 1.75);
    

        // 2. CLUB DROP 1 (18.0s ～ 34.0s / Bars 9 ～ 16)
        for (let bar = 9; bar <= 16; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
            if (isHard) {
                this.addN(list, b, 0, 0.25, 2, 0.75, 1, 1.25);
            }
        
        }

        // 3. BRASS & FUNKY SECTION (34.0s ～ 50.0s / Bars 17 ～ 24)
        for (let bar = 17; bar <= 24; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 1, 0.0, 2, 0.5, 0, 1.0, 3, 1.5);
            if (isHard) this.addN(list, b, 1, 0.25, 3, 1.25);
        
        }

        // 4. MID BREAKDOWN (50.0s ～ 66.0s / Bars 25 ～ 32)
        for (let bar = 25; bar <= 32; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 2, 0.5, 1, 1.0, 3, 1.5);
            if (isHard) this.addN(list, b, 0, 0.75, 3, 1.25);
        
        }

        // 5. MEGA BUILD-UP (66.0s ～ 74.0s / Bars 33 ～ 36)
        for (let i = 0; i < 16; i++) {
            this.add(list, (i % 4), 66.0 + i * 0.5);
            if (isHard && i >= 8) this.add(list, ((i + 2) % 4), 66.0 + i * 0.5 + 0.25);
        }
    

        // 6. SUPER DROP 2 (74.0s ～ 102.0s / Bars 37 ～ 50)
        for (let bar = 37; bar <= 50; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
            if (isHard) this.addN(list, b, 0, 0.25, 1, 0.75, 2, 1.25, 3, 1.75);
        
        }

        // 7. FINAL STRETCH & OUTRO (102.0s ～ 131.0s / Bars 51 ～ 65)
        for (let bar = 51; bar <= 64; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 3, 0.5, 1, 1.0, 2, 1.5);
            if (isHard) this.addN(list, b, 0, 0.25, 2, 1.25);
        
        }
        this.add(list, 1, 130.0);

        return list;
    }

    // =========================================================================
    // Track 3: Let It Go (120 BPM, 88s, 44 Bars)
    // =========================================================================
    static loadChartLetItGo(difficulty) {
        const isHard = (difficulty === 'HARD');
        const list = [];
        const BarSec = 2.0;

        // 1. INTRO & VOCALS (0.0s ～ 16.0s / Bars 0 ～ 7)
        this.addN(list, 0, 1, 1.0, 2, 2.0, 0, 3.0, 3, 3.5);
        if (isHard) this.addN(list, 0, 1, 2.5, 2, 3.75);
        this.addN(list, 4, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
        if (isHard) this.addN(list, 4, 1, 1.25, 2, 1.75);
        this.addN(list, 6, 3, 0.0, 2, 0.5, 1, 1.0, 0, 1.5);
        this.addN(list, 8, 0, 0.0, 3, 0.5, 1, 1.0, 2, 1.5);
        if (isHard) this.addN(list, 8, 0, 0.25, 3, 0.75);
        this.addN(list, 10, 2, 0.0, 1, 0.5, 0, 1.0, 3, 1.5);
        this.addN(list, 12, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
        if (isHard) this.addN(list, 12, 0, 0.25, 3, 1.25);
        this.addN(list, 14, 1, 0.0, 2, 0.5, 3, 1.0, 0, 1.5);
        if (isHard) this.addN(list, 14, 1, 0.75, 2, 1.25, 0, 1.75);
    

        // 2. FUTURE BASS DROP 1 (16.0s ～ 36.0s / Bars 8 ～ 17)
        for (let bar = 8; bar <= 17; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, (bar % 4), 0.0, ((bar + 1) % 4), 0.5, ((bar + 2) % 4), 1.0, ((bar + 3) % 4), 1.5);
            if (isHard) this.addN(list, b, (bar % 4), 0.25, ((bar + 2) % 4), 1.25);
        
        }

        // 3. BREAKDOWN & VOCAL SOLO (36.0s ～ 48.0s / Bars 18 ～ 23)
        for (let bar = 18; bar <= 23; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
            if (isHard) this.addN(list, b, 1, 0.25, 2, 1.25);
        
        }

        // 4. DRAMATIC SNARE BUILD-UP (48.0s ～ 56.0s / Bars 24 ～ 27)
        for (let i = 0; i < 8; i++) {
            this.add(list, (i % 2 === 0 ? 1 : 2), 48.0 + i * 0.25);
        }
        if (isHard) {
            for (let i = 0; i < 16; i++) {
                this.add(list, (i % 4), 50.0 + i * 0.25);
                this.add(list, ((i + 2) % 4), 50.0 + i * 0.25 + 0.125);
            }
        } else {
            for (let i = 0; i < 16; i++) {
                this.add(list, (i % 4), 50.0 + i * 0.25);
            }
        }
    

        // 5. FINAL SUPER DROP (56.0s ～ 76.0s / Bars 28 ～ 37)
        for (let bar = 28; bar <= 37; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
            if (isHard) this.addN(list, b, 0, 0.25, 1, 0.75, 2, 1.25, 3, 1.75);
        
        }

        // 6. EMOTIONAL OUTRO (76.0s ～ 87.0s / Bars 38 ～ 43)
        for (let bar = 38; bar <= 42; bar++) {
            const b = bar * BarSec;
            this.addN(list, b, 0, 0.0, 1, 0.5, 2, 1.0, 3, 1.5);
            if (isHard) this.addN(list, b, 1, 0.25, 2, 1.25);
        
        }

        // 86.0s & 86.5s: ラストキメ！
        this.addN(list, 86.0, 0, 0.0, 3, 0.25, 1, 0.5);

        return list;
    }

    // =========================================================================
    // Track 4: Marmot Phonk (140 BPM, 118.6s, 68 Bars)  ※音源: marmotphonk.m4a
    // =========================================================================
    // 音源を解析して求めた拍(1拍目 0.40秒 / 140BPM)に合わせ、16分音符のグリッド上に置いた譜面。
    // 各数値 = 16分スロット番号 × 4 + レーン番号 (0=D, 1=F, 2=J, 3=K)
    // 時刻 = 0.40 + スロット番号 × (60 / 140 / 4) 秒
    static loadChartMarmotPhonk(difficulty) {
        const DATA = {
            NORMAL: [
            35, 49, 64, 82, 97, 112, 130, 147, 161, 178, 195, 209, 240, 258, 275, 289, 304, 321, 336, 354,
            371, 386, 400, 418, 435, 496, 513, 531, 545, 560, 593, 627, 642, 656, 674, 689, 706, 723, 738, 752,
            769, 787, 801, 816, 833, 851, 866, 880, 898, 913, 931, 946, 953, 960, 978, 995, 1009, 1024, 1041, 1059,
            1074, 1088, 1105, 1123, 1138, 1153, 1168, 1186, 1203, 1217, 1232, 1249, 1267, 1282, 1296, 1314, 1331, 1338, 1345, 1360,
            1378, 1395, 1409, 1424, 1441, 1459, 1466, 1473, 1488, 1506, 1523, 1537, 1552, 1570, 1587, 1594, 1601, 1616, 1633, 1651,
            1666, 1680, 1698, 1715, 1722, 1729, 1744, 1761, 1779, 1793, 1808, 1826, 1843, 1850, 1857, 1872, 1890, 1907, 1921, 1938,
            1952, 1969, 1978, 1987, 2001, 2019, 2034, 2048, 2065, 2080, 2098, 2131, 2146, 2160, 2177, 2194, 2209, 2227, 2241, 2258,
            2275, 2289, 2304, 2322, 2339, 2354, 2368, 2385, 2402, 2416, 2433, 2451, 2466, 2481, 2490, 2499, 2513, 2528, 2546, 2579,
            2593, 2608, 2626, 2640, 2657, 2675, 2704, 2722, 2739, 2753, 2768, 2786, 2803, 2817, 2834, 2848, 2865, 2874, 2883, 2897,
            2912, 2930, 2947, 2961, 2976, 2994, 3001, 3008, 3026, 3043, 3058, 3075, 3089, 3104, 3122, 3129, 3136, 3153, 3171, 3186,
            3200, 3217, 3235, 3250, 3267, 3281, 3296, 3314, 3331, 3346, 3361, 3376, 3385, 3394, 3408, 3425, 3443, 3458, 3475, 3489,
            3504, 3513, 3522, 3539, 3554, 3568, 3585, 3600, 3617, 3635, 3642, 3649, 3667, 3682, 3696, 3713, 3731, 3746, 3760, 3769,
            3778, 3792, 3809, 3827, 3841, 3859, 3874, 3888, 3897, 3906, 3923, 3938, 3952, 3970, 3984, 4001, 4019, 4026, 4033, 4051,
            4065, 4080, 4098, 4115, 4129, 4144, 4162, 4176, 4193, 4211, 4226, 4240, 4257, 4275, 4333
            ],
            HARD: [
            34, 41, 48, 57, 66, 75, 82, 96, 113, 122, 131, 138, 145, 152, 161, 170, 179, 186, 193, 200,
            209, 235, 242, 249, 256, 274, 288, 305, 314, 323, 330, 337, 352, 369, 387, 402, 419, 433, 442, 451,
            465, 480, 498, 512, 529, 544, 561, 570, 579, 586, 593, 611, 626, 643, 657, 672, 690, 697, 704, 713,
            722, 731, 738, 741, 744, 749, 754, 759, 762, 765, 768, 777, 786, 803, 817, 832, 841, 850, 864, 882,
            899, 906, 913, 931, 945, 954, 963, 970, 977, 984, 993, 1008, 1022, 1025, 1032, 1041, 1059, 1074, 1087, 1090,
            1097, 1104, 1122, 1139, 1149, 1154, 1163, 1170, 1184, 1201, 1212, 1217, 1226, 1235, 1249, 1264, 1273, 1278, 1283, 1290,
            1297, 1304, 1313, 1322, 1331, 1338, 1341, 1344, 1353, 1362, 1371, 1378, 1385, 1392, 1406, 1409, 1416, 1425, 1434, 1443,
            1450, 1457, 1464, 1473, 1482, 1491, 1498, 1505, 1512, 1521, 1530, 1535, 1538, 1545, 1552, 1561, 1570, 1579, 1586, 1593,
            1600, 1609, 1618, 1627, 1634, 1641, 1648, 1657, 1666, 1675, 1682, 1689, 1696, 1705, 1714, 1723, 1726, 1729, 1736, 1745,
            1754, 1763, 1770, 1777, 1784, 1789, 1794, 1803, 1810, 1817, 1824, 1833, 1842, 1851, 1854, 1857, 1864, 1873, 1882, 1891,
            1898, 1905, 1912, 1917, 1922, 1931, 1938, 1945, 1952, 1961, 1970, 1979, 1982, 1985, 1992, 2001, 2010, 2019, 2026, 2033,
            2048, 2066, 2080, 2097, 2106, 2115, 2129, 2144, 2161, 2179, 2194, 2211, 2225, 2240, 2258, 2272, 2290, 2305, 2323, 2337,
            2354, 2368, 2377, 2386, 2403, 2410, 2417, 2432, 2450, 2464, 2481, 2490, 2499, 2506, 2513, 2520, 2529, 2538, 2547, 2568,
            2577, 2595, 2602, 2609, 2616, 2625, 2634, 2643, 2658, 2665, 2672, 2681, 2699, 2706, 2720, 2729, 2738, 2747, 2754, 2768,
            2785, 2794, 2803, 2817, 2826, 2835, 2849, 2858, 2867, 2874, 2877, 2880, 2889, 2898, 2912, 2921, 2930, 2939, 2946, 2953,
            2960, 2969, 2978, 2987, 2994, 3001, 3004, 3009, 3018, 3027, 3042, 3049, 3056, 3065, 3070, 3075, 3082, 3089, 3096, 3105,
            3114, 3123, 3130, 3133, 3136, 3145, 3154, 3163, 3170, 3177, 3184, 3193, 3198, 3203, 3210, 3217, 3232, 3241, 3250, 3264,
            3273, 3282, 3299, 3306, 3313, 3320, 3329, 3338, 3347, 3361, 3370, 3379, 3386, 3389, 3392, 3401, 3410, 3424, 3433, 3442,
            3459, 3466, 3473, 3488, 3497, 3506, 3515, 3522, 3529, 3536, 3553, 3562, 3571, 3578, 3581, 3584, 3593, 3602, 3619, 3626,
            3633, 3640, 3649, 3658, 3667, 3682, 3689, 3696, 3705, 3714, 3723, 3730, 3737, 3744, 3753, 3762, 3771, 3778, 3785, 3792,
            3801, 3810, 3819, 3826, 3833, 3836, 3841, 3850, 3859, 3866, 3873, 3880, 3889, 3898, 3903, 3906, 3913, 3920, 3929, 3938,
            3947, 3954, 3961, 3964, 3969, 3978, 3987, 3994, 4001, 4008, 4017, 4026, 4031, 4034, 4041, 4048, 4057, 4066, 4075, 4082,
            4089, 4096, 4105, 4114, 4131, 4138, 4145, 4152, 4161, 4170, 4179, 4192, 4201, 4210, 4224, 4233, 4242, 4251, 4258, 4265,
            4272, 4281, 4335
            ]
        };
        const slots = DATA[difficulty] || DATA.NORMAL;
        const SIXTEENTH = 60.0 / 140.0 / 4.0;
        const list = [];
        for (const v of slots) this.add(list, v & 3, 0.40 + (v >> 2) * SIXTEENTH);
        return list;
    }
}

// --- 4. 馬クラス (Horse) ---
// 馬キャラクターの位置・色・姿勢・ダンス状態・アニメーションを管理する。
// draw 系メソッドは見た目だけを担当し、ゲームの得点処理には関与しない。
class Horse {
    constructor(x, y, options = {}) {
        this.x = x;
        this.y = y;
        this.scale = options.scale || 1.0;
        this.isStoodUp = options.isStoodUp || false;
        this.standProgress = this.isStoodUp ? 1.0 : 0.0;
        this.danceMove = 'IDLE';
        this.moveTimer = 0;
        this.animTick = 0;
        this.beatBounce = 0.0;

        this.coatColor = options.coatColor || '#a0552d';
        this.darkCoatColor = options.darkCoatColor || '#733719';
        this.maneColor = options.maneColor || '#1e1919';
    }

    toggleStance() {
        this.isStoodUp = !this.isStoodUp;
    }

    setDanceMove(move, duration = 20) {
        this.danceMove = move;
        this.moveTimer = duration;
    }

    // 毎フレーム呼び出す更新処理。立ち姿への補間、ビートの跳ね、ダンス動作の残り時間を更新する。
    update(songBeatProgress = 0.0) {
        this.animTick++;

        const targetStand = this.isStoodUp ? 1.0 : 0.0;
        this.standProgress += (targetStand - this.standProgress) * 0.14;

        this.beatBounce = Math.pow(1.0 - songBeatProgress, 2.0) * 6.0;

        if (this.moveTimer > 0) {
            this.moveTimer--;
            if (this.moveTimer === 0 && this.danceMove !== 'FINISH') {
                this.danceMove = 'IDLE';
            }
        }
    }

    // 姿勢に応じて四足歩行または仁王立ちの描画処理を選択する。
    draw(ctx) {
        ctx.save();
        if (this.scale !== 1.0) {
            ctx.translate(this.x, this.y);
            ctx.scale(this.scale, this.scale);
            ctx.translate(-this.x, -this.y);
        }
        const t = this.standProgress;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        const sw = 140.0 - (t * 50.0);
        ctx.beginPath();
        ctx.ellipse(this.x, this.y, sw / 2, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        if (t < 0.25) {
            this.drawQuadruped(ctx);
        } else {
            this.drawNioStanding(ctx, t);
        }

        ctx.restore();
    }

    drawQuadruped(ctx) {
        const x = this.x;
        const y = this.y;
        const eatBob = Math.sin(this.animTick * 0.08) * 4.0;

        ctx.fillStyle = this.darkCoatColor;
        ctx.fillRect(x - 60, y - 70, 14, 70);
        ctx.fillRect(x + 35, y - 70, 14, 70);

        const bodyGrad = ctx.createLinearGradient(x - 70, y - 110, x - 70, y - 45);
        bodyGrad.addColorStop(0, this.coatColor);
        bodyGrad.addColorStop(1, this.darkCoatColor);
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.ellipse(x, y - 77, 70, 32.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this.coatColor;
        ctx.fillRect(x - 45, y - 70, 14, 70);
        ctx.fillRect(x + 50, y - 70, 14, 70);

        ctx.fillStyle = '#141419';
        ctx.fillRect(x - 60, y - 8, 14, 8);
        ctx.fillRect(x - 45, y - 8, 14, 8);
        ctx.fillRect(x + 35, y - 8, 14, 8);
        ctx.fillRect(x + 50, y - 8, 14, 8);

        ctx.fillStyle = this.coatColor;
        ctx.beginPath();
        ctx.moveTo(x + 40, y - 95);
        ctx.lineTo(x + 85, y - 65 + eatBob);
        ctx.lineTo(x + 75, y - 45 + eatBob);
        ctx.lineTo(x + 30, y - 65);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(x + 86, y - 64 + eatBob, 16, 11, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#502d19';
        ctx.beginPath();
        ctx.ellipse(x + 99, y - 63 + eatBob, 7, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(x + 82, y - 70 + eatBob, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this.maneColor;
        ctx.beginPath();
        ctx.ellipse(x + 49, y - 82, 11, 17.5, 0, 0, Math.PI * 2);
        ctx.fill();

        const tailWag = Math.sin(this.animTick * 0.15) * 6.0;
        ctx.beginPath();
        ctx.ellipse(x - 76 + tailWag, y - 77, 9, 27.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#32cd32';
        ctx.font = 'bold 12px "Meiryo UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('🌱 ハムハム...', x + 75, y - 95);
    }

    drawNioStanding(ctx, t) {
        const baseH = 195.0 * t;
        const footY = this.y;
        let bodyY = this.y - baseH * 0.72 - this.beatBounce;
        let headY = this.y - baseH - this.beatBounce;

        let danceOffsetX = 0.0;
        let danceOffsetY = 0.0;
        let legSpread = 34.0;
        let isArmsCrossed = true;

        switch (this.danceMove) {
            case 'LEFT':
                danceOffsetX = -28.0 + Math.sin(this.animTick * 0.8) * 8.0;
                danceOffsetY = -8.0;
                isArmsCrossed = true;
                break;
            case 'UP':
                danceOffsetY = -35.0 - this.beatBounce * 2.0;
                isArmsCrossed = false;
                break;
            case 'DOWN':
                danceOffsetY = 18.0;
                legSpread = 50.0;
                isArmsCrossed = true;
                break;
            case 'RIGHT':
                danceOffsetX = 28.0 - Math.sin(this.animTick * 0.8) * 8.0;
                danceOffsetY = -8.0;
                isArmsCrossed = false;
                break;
            case 'FEVER':
                danceOffsetX = Math.sin(this.animTick * 0.9) * 22.0;
                danceOffsetY = -18.0;
                isArmsCrossed = false;
                break;
            case 'FINISH':
                danceOffsetY = -20.0;
                isArmsCrossed = false;
                legSpread = 42.0;
                break;
            case 'MISS':
                danceOffsetX = Math.sin(this.animTick * 1.5) * 12.0;
                danceOffsetY = 15.0;
                isArmsCrossed = true;
                break;
        }

        const curX = this.x + danceOffsetX;
        bodyY += danceOffsetY;
        headY += danceOffsetY;

        if (this.danceMove === 'FINISH' || this.danceMove === 'FEVER') {
            ctx.fillStyle = this.danceMove === 'FEVER' ? 'rgba(255, 45, 130, 0.18)' : 'rgba(255, 215, 0, 0.2)';
            ctx.beginPath();
            ctx.ellipse(curX, headY + 90, 82, 122, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.fillStyle = this.coatColor;
        ctx.fillRect(curX - legSpread, bodyY + 60, 18, footY - (bodyY + 60));
        ctx.fillRect(curX + legSpread - 18, bodyY + 60, 18, footY - (bodyY + 60));

        ctx.fillStyle = '#19191e';
        ctx.fillRect(curX - legSpread - 2, footY - 12, 22, 12);
        ctx.fillRect(curX + legSpread - 20, footY - 12, 22, 12);

        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(curX - legSpread - 2, footY - 12);
        ctx.lineTo(curX - legSpread + 20, footY - 12);
        ctx.moveTo(curX + legSpread - 20, footY - 12);
        ctx.lineTo(curX + legSpread + 2, footY - 12);
        ctx.stroke();

        const bodyW = 70.0;
        const bodyH = 88.0;
        const bodyGrad = ctx.createLinearGradient(curX - bodyW / 2, bodyY, curX + bodyW / 2, bodyY + bodyH);
        bodyGrad.addColorStop(0, this.coatColor);
        bodyGrad.addColorStop(1, this.darkCoatColor);
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.ellipse(curX, bodyY + bodyH / 2, bodyW / 2, bodyH / 2, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(90, 40, 15, 0.85)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(curX, bodyY + 15);
        ctx.lineTo(curX, bodyY + 55);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(curX - 13.5, bodyY + 32, 12.5, 0, Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(curX + 13.5, bodyY + 32, 12.5, 0, Math.PI);
        ctx.stroke();

        ctx.fillStyle = this.maneColor;
        const tailSwing = Math.sin(this.animTick * 0.25) * 16.0;
        ctx.beginPath();
        ctx.moveTo(curX - 12, bodyY + 60);
        ctx.lineTo(curX + 12, bodyY + 60);
        ctx.lineTo(curX + tailSwing + 22, footY - 5);
        ctx.lineTo(curX + tailSwing - 10, footY - 5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = this.coatColor;
        ctx.fillRect(curX - 17, headY + 25, 34, 46);

        const headGrad = ctx.createLinearGradient(curX - 23, headY, curX - 23, headY + 54);
        headGrad.addColorStop(0, this.coatColor);
        headGrad.addColorStop(1, this.darkCoatColor);
        ctx.fillStyle = headGrad;
        ctx.beginPath();
        ctx.ellipse(curX, headY + 27, 23, 27, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#5a2d19';
        ctx.beginPath();
        ctx.ellipse(curX, headY + 47.5, 17, 12.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(curX - 7, headY + 48, 3, 0, Math.PI * 2);
        ctx.arc(curX + 7, headY + 48, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this.coatColor;
        ctx.beginPath();
        ctx.moveTo(curX - 19, headY + 5);
        ctx.lineTo(curX - 23, headY - 18);
        ctx.lineTo(curX - 7, headY + 2);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(curX + 7, headY + 2);
        ctx.lineTo(curX + 23, headY - 18);
        ctx.lineTo(curX + 19, headY + 5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(curX - 12, headY + 18.5, 6, 4.5, 0, 0, Math.PI * 2);
        ctx.ellipse(curX + 12, headY + 18.5, 6, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(curX - 12, headY + 18, 3, 0, Math.PI * 2);
        ctx.arc(curX + 11, headY + 18, 3, 0, Math.PI * 2);
        ctx.fill();

        // 瞳に小さな白いハイライト（生き生きとした表情）
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(curX - 13, headY + 16.8, 1.1, 0, Math.PI * 2);
        ctx.arc(curX + 10, headY + 16.8, 1.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this.maneColor;
        const maneWhip = Math.sin(this.animTick * 0.35) * 12.0;
        ctx.beginPath();
        ctx.ellipse(curX, headY + 3, 13, 13, 0, 0, Math.PI * 2);
        ctx.ellipse(curX - 17 + maneWhip, headY + 34, 9.5, 24, 0, 0, Math.PI * 2);
        ctx.ellipse(curX + 17 - maneWhip, headY + 34, 9.5, 24, 0, 0, Math.PI * 2);
        ctx.fill();

        this.drawArms(ctx, curX, bodyY, isArmsCrossed);
    }

    drawArms(ctx, curX, bodyY, isArmsCrossed) {
        const armThickness = 15.0;

        if (isArmsCrossed) {
            ctx.fillStyle = this.coatColor;
            ctx.beginPath();
            ctx.ellipse(curX - 11, bodyY + 27, 25, (armThickness + 4) / 2, -0.15, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(curX + 11, bodyY + 31, 25, (armThickness + 4) / 2, 0.15, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#19191e';
            ctx.fillRect(curX + 18, bodyY + 20, 11, 13);
            ctx.fillRect(curX - 28, bodyY + 24, 11, 13);

            ctx.strokeStyle = 'rgba(90, 40, 15, 0.7)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(curX, bodyY + 30, 22, 0, Math.PI);
            ctx.stroke();

        } else {
            ctx.fillStyle = this.coatColor;

            if (this.danceMove === 'UP') {
                ctx.fillRect(curX - 36, bodyY - 22, armThickness, 48);
                ctx.fillRect(curX + 21, bodyY - 22, armThickness, 48);
                ctx.fillStyle = '#19191e';
                ctx.fillRect(curX - 37, bodyY - 30, 17, 10);
                ctx.fillRect(curX + 20, bodyY - 30, 17, 10);

            } else if (this.danceMove === 'RIGHT') {
                ctx.beginPath();
                ctx.ellipse(curX - 20, bodyY + 20, 10, armThickness / 2, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillRect(curX + 10, bodyY + 18, 48, armThickness);
                ctx.fillStyle = '#19191e';
                ctx.fillRect(curX + 54, bodyY + 17, 13, 17);

            } else if (this.danceMove === 'FEVER') {
                ctx.fillRect(curX - 58, bodyY + 15, 116, armThickness);
                ctx.fillStyle = '#19191e';
                ctx.fillRect(curX - 66, bodyY + 14, 11, 17);
                ctx.fillRect(curX + 55, bodyY + 14, 11, 17);

            } else if (this.danceMove === 'FINISH') {
                ctx.fillRect(curX + 18, bodyY - 30, armThickness, 55);
                ctx.beginPath();
                ctx.ellipse(curX - 23, bodyY + 26, 12.5, armThickness / 2, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#19191e';
                ctx.fillRect(curX + 17, bodyY - 40, 17, 12);
                ctx.fillRect(curX - 38, bodyY + 24, 12, 12);
            }
        }
    }
}

// --- 5. メインゲームエンジン (GameEngine) ---
// ゲーム全体の司令塔。入力・状態遷移・譜面判定・スコア・更新・描画を統括する。
// state は SELECT / PLAYING / PAUSED / RESULT / GAMEOVER のいずれか。
class GameEngine {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.sound = new SoundManager();

        // 高解像度ディスプレイ対応: 内部サイズを dpr 倍にし、描画時に座標を W×H へ合わせる
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = W * this.dpr;
        this.canvas.height = H * this.dpr;

        // 判定ライン上での4レーン中心X座標 [D(←), F(↑), J(↓), K(→)]
        this.LaneX = [0, 1, 2, 3].map(d => laneCenterX(d, 1.0));
        this.TargetY = LANE_JUDGE_Y;
        this.StartY = LANE_HORIZON_Y;

        this.state = 'SELECT';
        this.selectedSongIndex = 0;
        this.difficulty = 'NORMAL';
        this.stateTimer = 0;   // リザルト表示直後の誤クリック防止用（フレーム数）

        this.settings = this.loadSettings();
        this.sound.setVolume(this.settings.volume / 10);
        this.sound.offsetSec = this.settings.offset / 1000;

        // キャラクター（プレイ時は左右ウイングにバックダンサー、中央ステージにメインホース）
        this.mainHorse = new Horse(720, 480, { isStoodUp: false, scale: 1.05 });
        this.backDancer1 = new Horse(115, 435, {
            isStoodUp: true, coatColor: '#eeeeee', darkCoatColor: '#c3c3cd', maneColor: '#fcfcff', scale: 0.60
        });
        this.backDancer2 = new Horse(865, 435, {
            isStoodUp: true, coatColor: '#302d30', darkCoatColor: '#1a181a', maneColor: '#120f12', scale: 0.60
        });

        this.notes = [];
        this.lanePressGlow = [0, 0, 0, 0];

        // ロングノーツ用: レーンごとの「今押している入力」(キー/ポインター) と、押下中のHOLDノーツ
        this.laneSrc = [new Set(), new Set(), new Set(), new Set()];
        this.activeHolds = [null, null, null, null];
        this.pointerLane = new Map();   // pointerId → レーン番号
        this.holdFxTick = 0;

        // スコア
        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
        this.isNewRecord = false;

        // ライフ (最大100%, 0%でゲームオーバー)
        this.maxLife = 100;
        this.life = 100;
        this.displayLife = 100;
        this.damageFlashTimer = 0;

        // フィーバー
        this.feverGauge = 0;
        this.isFeverTime = false;
        this.feverTimer = 0;

        // 判定文字演出
        this.judgeText = '';
        this.judgeSub = '';
        this.judgeColor = '#ffd700';
        this.judgeAlpha = 0.0;
        this.judgeScale = 1.0;
        this.comboPulse = 0.0;

        // エフェクト（パーティクルとリング）
        this.effects = [];

        this.totalNotesCount = 0;
        this.hasCleared = false;
        this.clearWaitTimer = 0;

        // 静的な背景はあらかじめ画像にしておき、毎フレームは貼るだけにする
        this.layers = {
            sky: this.makeLayer(g => this.paintBackdrop(g, false)),
            skyFever: this.makeLayer(g => this.paintBackdrop(g, true)),
            track: this.makeLayer(g => this.paintTrack(g))
        };

        this.setupEventListeners();
        requestAnimationFrame(() => this.gameLoop());
    }

    get currentSong() {
        return SONGS[this.selectedSongIndex];
    }

    // ---------- 設定 ----------
    loadSettings() {
        const s = { ...DEFAULT_SETTINGS };
        try {
            const saved = JSON.parse(localStorage.getItem('horse_settings') || '{}');
            SETTINGS_DEF.forEach(d => {
                const v = Number(saved[d.key]);
                if (Number.isFinite(v)) s[d.key] = Math.min(d.max, Math.max(d.min, v));
            });
        } catch (e) { }
        return s;
    }

    // 設定値を dir (+1 / -1) だけ変更し、保存・反映する。
    changeSetting(index, dir) {
        const d = SETTINGS_DEF[index];
        const v = this.settings[d.key] + dir * d.step;
        this.settings[d.key] = Math.min(d.max, Math.max(d.min, v));
        this.sound.setVolume(this.settings.volume / 10);
        this.sound.offsetSec = this.settings.offset / 1000;
        try { localStorage.setItem('horse_settings', JSON.stringify(this.settings)); } catch (e) { }
        this.sound.playHitSE('GREAT');
    }

    // ---------- 入力 ----------
    // キーボードとポインター（マウス・タッチ）のイベントを一度だけ登録する。
    setupEventListeners() {
        window.addEventListener('keydown', (e) => this.handleKeyDown(e));
        window.addEventListener('keyup', (e) => this.handleKeyUp(e));

        // タブを切り替えたら自動でポーズ（音楽とゲーム進行のズレ防止）
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.pauseGame();
        });
        window.addEventListener('blur', () => {
            this.pauseGame();
            this.laneSrc.forEach(set => set.clear()); // 画面外でキーを離した可能性があるので押下状態を破棄
        });

        this.canvas.addEventListener('pointerdown', (e) => {
            this.sound.initAudioContext();
            const rect = this.canvas.getBoundingClientRect();
            const x = (e.clientX - rect.left) * (W / rect.width);
            const y = (e.clientY - rect.top) * (H / rect.height);
            const lane = this.handlePointer(x, y, 'p' + e.pointerId);
            if (lane >= 0) this.pointerLane.set(e.pointerId, lane);
        });

        // 指・マウスを離したら、そのポインターが押していたレーンを離す（HOLDの終点判定用）
        const pointerEnd = (e) => {
            const lane = this.pointerLane.get(e.pointerId);
            if (lane === undefined) return;
            this.pointerLane.delete(e.pointerId);
            this.releaseLane(lane, 'p' + e.pointerId);
        };
        window.addEventListener('pointerup', pointerEnd);
        window.addEventListener('pointercancel', pointerEnd);
    }

    // 座標が矩形内にあるか
    static inRect(x, y, rx, ry, rw, rh) {
        return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
    }

    // 押されたレーン番号（0〜3）を返す。レーン以外の操作なら -1。
    handlePointer(x, y, src = 'p') {
        const hit = GameEngine.inRect;

        if (this.state === 'SELECT') {
            // 曲カード (高さ96, 間隔108)
            for (let i = 0; i < SONGS.length; i++) {
                if (hit(x, y, 40, SELECT_CARD_Y + i * SELECT_CARD_STEP, 400, SELECT_CARD_H)) {
                    if (this.selectedSongIndex === i) this.startGame();
                    else this.selectSong(i);
                    return;
                }
            }
            if (hit(x, y, 40, SELECT_DIFF_Y, 400, 42)) { this.cycleDifficulty(1); return; }
            if (hit(x, y, 40, SELECT_START_Y, 400, 46)) { this.startGame(); return; }

            // 設定の − / ＋ ボタン
            for (let i = 0; i < SETTINGS_DEF.length; i++) {
                const ry = SETTING_ROW_Y[i] - 13;
                if (hit(x, y, SETTING_MINUS_X, ry, 38, 18)) { this.changeSetting(i, -1); return; }
                if (hit(x, y, SETTING_PLUS_X, ry, 38, 18)) { this.changeSetting(i, 1); return; }
            }

        } else if (this.state === 'GAMEOVER') {
            if (hit(x, y, 300, 275, 380, 50)) this.startGame();
            else if (hit(x, y, 300, 345, 380, 50)) this.returnToSelect();

        } else if (this.state === 'RESULT') {
            if (this.stateTimer > 0) return; // 結果表示直後は誤操作を防ぐ
            if (hit(x, y, 60, 455, 440, 40)) this.startGame();
            else if (hit(x, y, 60, 505, 440, 40)) this.returnToSelect();

        } else if (this.state === 'PAUSED') {
            if (hit(x, y, 300, 220, 380, 50)) this.resumeGame();
            else if (hit(x, y, 300, 290, 380, 50)) this.startGame();
            else if (hit(x, y, 300, 360, 380, 50)) this.returnToSelect();

        } else if (this.state === 'PLAYING') {
            // 右上の「一時停止」ボタン（円形・押しやすい広めの当たり判定）
            if (hit(x, y, 895, 8, 72, 48)) { this.pauseGame(); return; }

            // フィーバー発動タップ (中央上部)
            if (x >= 330 && x <= 650 && y <= 65 && this.feverGauge >= 100) {
                this.startFeverMode();
                return;
            }

            // 3D遠近レーンのタップ判定（タップしたY座標でのレーン幅に合わせて判定）
            const tapScale = Math.max(0.55, scaleAtY(Math.max(y, 280)));
            const laneW = LANE_WIDTH_J * tapScale;
            const leftEdge = LANE_CENTER_X - 2 * laneW - 70;
            const rightEdge = LANE_CENTER_X + 2 * laneW + 70;
            if (y >= 160 && x >= leftEdge && x <= rightEdge) {
                const rawDir = Math.floor((x - (LANE_CENTER_X - 2 * laneW)) / laneW);
                const dir = Math.max(0, Math.min(3, rawDir));
                this.pressLane(dir, src);
                return dir;
            }
        }
        return -1;
    }

    selectSong(i) {
        this.selectedSongIndex = i;
        this.sound.playHitSE('GREAT');
        this.sound.playPreview(this.currentSong);
    }

    // 難易度を循環切り替えする。dir: +1 で進む (NORMAL -> HARD -> EXPERT), -1 で戻る
    cycleDifficulty(dir = 1) {
        const curIdx = DIFFICULTIES.indexOf(this.difficulty);
        this.difficulty = DIFFICULTIES[(curIdx + dir + DIFFICULTIES.length) % DIFFICULTIES.length];
        this.sound.playHitSE('GREAT');
    }

    pauseGame() {
        if (this.state !== 'PLAYING') return;
        this.state = 'PAUSED';
        this.sound.pauseBgm();
    }

    resumeGame() {
        if (this.state !== 'PAUSED') return;
        this.state = 'PLAYING';
        this.sound.resumeBgm();
        // ポーズ中にキーを離していたHOLDは、再開の瞬間に「離した」として判定する
        for (let d = 0; d < 4; d++) {
            if (this.activeHolds[d] && this.laneSrc[d].size === 0 && this.state === 'PLAYING') this.releaseHold(d);
        }
    }

    // レーンを押した時の共通処理（キーボード・タッチ共通）。src は入力元の識別子。
    pressLane(dir, src = 'x') {
        this.laneSrc[dir].add(src);
        this.lanePressGlow[dir] = 1.0;
        this.checkHit(dir);
    }

    // 入力を離した時の共通処理。そのレーンに押下中の入力が残っていなければ「離した」とみなす。
    releaseLane(dir, src = 'x') {
        this.laneSrc[dir].delete(src);
        if (this.laneSrc[dir].size === 0 && this.state === 'PLAYING') this.releaseHold(dir);
    }

    handleKeyUp(e) {
        const dir = GameEngine.laneOfCode(e.code);
        if (dir >= 0) this.releaseLane(dir, e.code);
    }

    static laneOfCode(code) {
        if (code === 'ArrowLeft' || code === 'KeyD') return 0;
        if (code === 'ArrowUp' || code === 'KeyF') return 1;
        if (code === 'ArrowDown' || code === 'KeyJ') return 2;
        if (code === 'ArrowRight' || code === 'KeyK') return 3;
        return -1;
    }

    // キー入力を現在のゲーム状態に応じて処理する。
    handleKeyDown(e) {
        this.sound.initAudioContext();
        const key = e.key.toUpperCase();
        const isConfirm = e.code === 'Space' || e.code === 'Enter';

        if (this.state === 'SELECT') {
            if (e.code === 'ArrowUp' || key === 'W') {
                this.selectSong((this.selectedSongIndex - 1 + SONGS.length) % SONGS.length);
            } else if (e.code === 'ArrowDown' || key === 'S') {
                this.selectSong((this.selectedSongIndex + 1) % SONGS.length);
            } else if (e.code === 'ArrowLeft' || key === 'A') {
                this.cycleDifficulty(-1);
            } else if (e.code === 'ArrowRight' || key === 'D') {
                this.cycleDifficulty(1);
            } else if (isConfirm) {
                e.preventDefault();
                this.startGame();
            } else if (SETTING_KEY_MAP[key]) {
                this.changeSetting(...SETTING_KEY_MAP[key]);
            }
            return;
        }

        if (this.state === 'GAMEOVER') {
            if (isConfirm || key === 'R') this.startGame();
            else if (e.code === 'Escape' || e.code === 'Backspace' || key === 'Q') this.returnToSelect();
            return;
        }

        if (this.state === 'RESULT') {
            if (this.stateTimer > 0) return;
            if (isConfirm || key === 'R') this.startGame();
            else if (e.code === 'Escape') this.returnToSelect();
            return;
        }

        if (this.state === 'PAUSED') {
            if (isConfirm || key === 'P' || key === '1') {
                e.preventDefault();
                this.resumeGame();
            } else if (key === 'R' || key === '2') {
                this.startGame();
            } else if (e.code === 'Escape' || e.code === 'Backspace' || key === 'Q' || key === '3' || key === 'H') {
                this.returnToSelect();
            }
            return;
        }

        if (this.state === 'PLAYING') {
            if (e.code === 'Tab') {
                e.preventDefault();
                this.mainHorse.toggleStance();
                this.backDancer1.isStoodUp = this.mainHorse.isStoodUp;
                this.backDancer2.isStoodUp = this.mainHorse.isStoodUp;
                this.showJudge(this.mainHorse.isStoodUp ? '仁王立ちモード！' : '四足歩行モード（草ハムハム）', '#00ffff', 1.0);
                return;
            }
            if (e.code === 'Space') {
                e.preventDefault();
                if (this.feverGauge >= 100 && !e.repeat) this.startFeverMode();
                return;
            }
            if (key === 'R') { this.startGame(); return; }
            if (key === 'P' || e.code === 'Escape') { this.pauseGame(); return; }

            const dir = GameEngine.laneOfCode(e.code);
            if (dir >= 0) {
                e.preventDefault();
                if (!e.repeat) this.pressLane(dir, e.code); // 長押しで連続入力されないようにする
            }
        }
    }

    // ---------- 状態遷移 ----------
    // BGM を停止し、キャラクター位置と状態を選曲画面用に戻す。
    resetHolds() {
        this.activeHolds = [null, null, null, null];
        this.laneSrc.forEach(set => set.clear());
        this.pointerLane.clear();
    }

    returnToSelect() {
        this.resetHolds();
        this.sound.stopBgm();
        this.mainHorse.isStoodUp = false;
        this.mainHorse.danceMove = 'IDLE';
        this.mainHorse.x = 720;
        this.mainHorse.y = 480;
        this.backDancer1.isStoodUp = false;
        this.backDancer2.isStoodUp = false;
        this.state = 'SELECT';
        this.sound.playPreview(this.currentSong);
    }

    // 選択中の曲・難易度でゲームを初期化して開始する。リトライ時もここを通る。
    startGame() {
        const song = this.currentSong;
        this.resetHolds();
        this.sound.stopBgm();
        this.sound.loadSong(song);
        this.sound.playBgm();

        // 中央ステージ(490, 415)でメインホースが踊り、左右ウイングにバックダンサーを配置
        this.mainHorse = new Horse(490, 415, { isStoodUp: false, scale: 1.02 });
        this.backDancer1.x = 115;
        this.backDancer1.y = 435;
        this.backDancer2.x = 865;
        this.backDancer2.y = 435;

        // 設定のノーツ速度を全ノーツへ反映
        const approach = SPEED_TABLE[this.settings.speed];
        this.notes = Chart.loadChart(song.id, this.difficulty);
        this.notes.forEach(n => { n.approachDuration = approach; });
        // 判定回数: 通常ノーツ=1回、ロングノーツ=2回（始点＋終点）
        this.totalNotesCount = this.notes.reduce((sum, n) => sum + (n.isHold ? 2 : 1), 0);

        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
        this.isNewRecord = false;
        this.feverGauge = 0;
        this.isFeverTime = false;
        this.feverTimer = 0;
        this.effects = [];
        this.hasCleared = false;
        this.clearWaitTimer = 0;

        this.life = this.maxLife;
        this.displayLife = this.maxLife;
        this.damageFlashTimer = 0;

        this.state = 'PLAYING';
        this.showJudge(`🎵 START: ${song.title}!`, '#ffd700', 1.2);
    }

    // 判定文字を表示する共通処理
    showJudge(text, color, scale, sub = '') {
        this.judgeText = text;
        this.judgeSub = sub;
        this.judgeColor = color;
        this.judgeAlpha = 1.0;
        this.judgeScale = scale;
    }

    // ---------- 判定 ----------
    // 入力方向と一致するノーツのうち、判定時刻との差が最小のものを探す。
    // ノーツは時刻順に並んでいるため、判定窓より先のノーツに到達したら探索を打ち切る。
    checkHit(dir) {
        const curTime = this.sound.currentTime;
        let candidate = null;
        let bestDiff = 0.0;

        for (let i = 0; i < this.notes.length; i++) {
            const n = this.notes[i];
            if (n.targetTime - curTime > HIT_WINDOW) break;
            if (n.direction !== dir || n.isHit || n.holding) continue;
            const diff = curTime - n.targetTime;
            if (Math.abs(diff) <= HIT_WINDOW && (!candidate || Math.abs(diff) < Math.abs(bestDiff))) {
                candidate = n;
                bestDiff = diff;
            }
        }

        const moveName = ['LEFT', 'UP', 'DOWN', 'RIGHT'][dir];
        this.mainHorse.isStoodUp = true;
        this.mainHorse.setDanceMove(moveName, 22);

        if (this.combo >= 3 || this.isFeverTime || curTime >= 14.0) {
            this.backDancer1.isStoodUp = true;
            this.backDancer2.isStoodUp = true;
            this.backDancer1.setDanceMove(moveName, 22);
            this.backDancer2.setDanceMove(moveName, 22);
        }

        const x = this.LaneX[dir];

        if (!candidate) {
            this.showJudge('👣 FREE STEP', '#a0d2ff', 0.9);
            this.judgeAlpha = 0.7;
            this.spawnStarBurst(x, 'rgba(0, 225, 255, 0.75)', 3);
            return;
        }

        // 通常ノーツは論理削除（次の update で配列から除去）。HOLD は押下中として残し、終点で完了させる。
        if (candidate.isHold) {
            candidate.holding = true;
            this.activeHolds[dir] = candidate;
        } else {
            candidate.isHit = true;
        }

        const absDiff = Math.abs(bestDiff);
        const rating = absDiff <= PERFECT_WINDOW ? 'PERFECT' : (absDiff <= GREAT_WINDOW ? 'GREAT' : 'GOOD');
        this.applyJudge(dir, rating, bestDiff);
    }

    // 1回分の判定結果（PERFECT / GREAT / GOOD）をスコア・コンボ・ライフ・演出へ反映する。
    // 通常ノーツ・HOLD始点・HOLD終点で共通。diff < 0 は早い(FAST)、diff > 0 は遅い(LATE)。
    applyJudge(dir, rating, diff) {
        const j = JUDGE[rating];
        const fvMult = this.isFeverTime ? 1.5 : 1.0;
        const recovery = DIFFICULTY_CONFIG[this.difficulty].lifeRecovery[rating.toLowerCase()];

        this.counts[rating]++;
        this.combo++;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.score += Math.floor(j.base * (1.0 + this.combo * j.comboK));
        this.feverGauge = Math.min(100, this.feverGauge + j.fever);
        this.life = Math.min(this.maxLife, this.life + recovery * fvMult);
        this.comboPulse = 1.0;

        // PERFECT 以外は早押し(FAST)か遅押し(LATE)かを表示して、プレイヤーが修正できるようにする
        const sub = rating === 'PERFECT' ? '' : (diff < 0 ? 'FAST' : 'LATE');
        this.showJudge(j.text, j.color, j.scale, sub);
        this.sound.playHitSE(rating);

        // 3D判定ライン上のヒット光彩・ダイアモンド波紋・スター粒子を生成
        this.spawnHitBurst(dir, rating, j.color, NOTE_STYLES[dir].rgb);
    }

    // ---------- ロングノーツ(HOLD) ----------
    // 押していた入力を離した時の終点判定。
    releaseHold(dir) {
        const n = this.activeHolds[dir];
        if (!n) return;
        const diff = this.sound.currentTime - n.endTime;   // 負=早く離した / 正=遅く離した
        if (diff < -HOLD_END_LIMIT) {
            this.breakHold(n);          // 終点より早く離した → 途中離し(MISS)
        } else {
            const a = Math.abs(diff);
            const rating = a <= HOLD_END_PERFECT ? 'PERFECT' : (a <= HOLD_END_GREAT ? 'GREAT' : 'GOOD');
            this.finishHold(n, rating, diff);
        }
    }

    // 終点を正常に迎えた（または遅れて自動完了した）HOLDの完了処理
    finishHold(n, rating, diff) {
        n.holding = false;
        n.isHit = true;
        this.activeHolds[n.direction] = null;
        this.applyJudge(n.direction, rating, diff);
    }

    // 途中で離してしまったHOLD。終点MISSとして扱いコンボが途切れる。
    breakHold(n) {
        n.holding = false;
        n.isHit = true;
        this.activeHolds[n.direction] = null;
        this.spawnStarBurst(this.LaneX[n.direction], 'rgba(160, 165, 180, 0.9)', 3);
        this.registerMiss();
    }

    // 見逃しMISSの処理（ノーツの除去は update 側で行う）
    registerMiss() {
        this.counts.MISS++;
        this.combo = 0;
        this.showJudge('MISS...', '#9aa0b0', 1.0, '(ズッコケ)');
        this.sound.playHitSE('MISS');
        this.mainHorse.setDanceMove('MISS', 18);
        this.backDancer1.setDanceMove('MISS', 18);
        this.backDancer2.setDanceMove('MISS', 18);

        // ライフ減少（フィーバー中は半減）
        const dmg = DIFFICULTY_CONFIG[this.difficulty].missDamage * (this.isFeverTime ? 0.5 : 1.0);
        this.life = Math.max(0, this.life - dmg);
        this.damageFlashTimer = 14;

        if (this.life <= 0) this.triggerGameOver();
    }

    // フィーバーゲージが満タンになったときの演出・タイマーを開始する。
    startFeverMode() {
        this.isFeverTime = true;
        this.feverTimer = 260;
        this.feverGauge = 0;
        this.showJudge('🔥 FEVER TIME!! 仁王立ち大旋風！！', '#ff69b4', 1.4);
        this.sound.playFeverSE();

        this.mainHorse.setDanceMove('FEVER', 60);
        this.backDancer1.setDanceMove('FEVER', 60);
        this.backDancer2.setDanceMove('FEVER', 60);
    }

    // ---------- エフェクト ----------
    // 参考画像のような光の柱・遠近菱形波紋・4点星キラメキを生成する（上限110で軽量維持）。
    spawnHitBurst(dir, rating, color, rgb) {
        const x = this.LaneX[dir];
        const isPerfect = (rating === 'PERFECT');
        const count = isPerfect ? 10 : (rating === 'GREAT' ? 7 : 4);

        // 1. 判定スロット上の遠近ダイアモンド衝撃波
        if (this.effects.length < 110) {
            this.effects.push({
                type: 'diamond',
                x, y: LANE_JUDGE_Y,
                size: 24,
                speed: isPerfect ? 4.2 : 3.2,
                color,
                life: 16,
                maxLife: 16
            });
        }

        // 2. 奥に向かって立ち上がる光の柱フレア
        if (this.effects.length < 110) {
            this.effects.push({
                type: 'pillar',
                dir,
                x, y: LANE_JUDGE_Y,
                rgb,
                color,
                life: isPerfect ? 16 : 12,
                maxLife: isPerfect ? 16 : 12
            });
        }

        // 3. 放射状に飛び散るキラメキ星・光片（PERFECTはゴールド＋白で華やかに）
        this.spawnStarBurst(x, color, count);

        // コンボ節目（25の倍数）は追加の祝砲スターバースト
        if (this.combo > 0 && this.combo % 25 === 0) {
            this.spawnStarBurst(x, '#ffffff', 8);
        }
    }

    spawnStarBurst(laneX, color, count = 6) {
        for (let i = 0; i < count; i++) {
            if (this.effects.length >= 110) return;
            const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
            const spd = 2.8 + Math.random() * 5.2;
            const isNoteSym = (this.isFeverTime && i === 0);
            this.effects.push({
                type: isNoteSym ? 'note' : 'star',
                x: laneX + (Math.random() - 0.5) * 44,
                y: LANE_JUDGE_Y - 6 + (Math.random() - 0.5) * 14,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd - 1.0,
                size: 6 + Math.random() * 8,
                color: (i % 3 === 0) ? '#ffffff' : color,
                sym: '♪',
                life: 24 + Math.floor(Math.random() * 14),
                maxLife: 38
            });
        }
    }

    // ---------- メインループ ----------
    // requestAnimationFrame によるメインループ。更新→描画の順で毎フレーム実行。
    gameLoop() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.gameLoop());
    }

    // ゲーム内の時間経過を反映する。PLAYING 中はノーツ・判定・演出を更新する。
    update() {
        if (this.stateTimer > 0) this.stateTimer--;

        if (this.state === 'SELECT' || this.state === 'RESULT') {
            this.mainHorse.update(0.0);
        } else if (this.state === 'PLAYING') {
            if (!this.updatePlaying()) return;
        } else if (this.state === 'GAMEOVER') {
            this.mainHorse.update(0.0);
            if (this.damageFlashTimer > 0) this.damageFlashTimer--;
        }

        this.updateEffects();

        if (this.judgeAlpha > 0) this.judgeAlpha -= 0.025;
        if (this.judgeScale > 1.0) this.judgeScale -= 0.02;
        if (this.comboPulse > 0) this.comboPulse -= 0.08;
    }

    // PLAYING 中の更新。ゲームオーバーなどで以降の処理が不要なら false を返す。
    updatePlaying() {
        const curTime = this.sound.currentTime;
        const beatProgress = (((curTime % 0.5) + 0.5) % 0.5) / 0.5;

        // 曲の序盤ボーカルで仁王立ち
        if (curTime >= 4.5 && !this.mainHorse.isStoodUp) this.mainHorse.isStoodUp = true;

        this.mainHorse.update(beatProgress);
        this.backDancer1.update(beatProgress);
        this.backDancer2.update(beatProgress);

        for (let i = 0; i < 4; i++) {
            if (this.lanePressGlow[i] > 0) this.lanePressGlow[i] -= 0.12;
        }

        // ノーツの移動・MISS判定・物理削除を1回の走査でまとめて行う。
        // 生き残るノーツだけを先頭から詰め直す（splice を繰り返すより高速）。
        const notes = this.notes;
        let keep = 0;
        for (let i = 0; i < notes.length; i++) {
            const n = notes[i];
            if (n.isHit) continue; // ヒット済み → 除去

            if (n.holding) {
                // 押下中のHOLD: 離し忘れのイベント取りこぼしがあれば離した扱いにし、
                // 終点を大きく過ぎても押し続けていれば遅れ完了(GOOD)にする。
                if (this.laneSrc[n.direction].size === 0) {
                    this.releaseHold(n.direction);
                } else if (curTime - n.endTime > HOLD_END_LIMIT) {
                    this.finishHold(n, 'GOOD', curTime - n.endTime);
                }
                if (this.state !== 'PLAYING') return false;
                if (n.isHit) continue;
                this.lanePressGlow[n.direction] = Math.max(this.lanePressGlow[n.direction], 0.9);
                n.updatePosition(curTime);
                notes[keep++] = n;
                continue;
            }

            if (curTime - n.targetTime > MISS_WINDOW) { // 見逃し → MISS確定して除去
                this.registerMiss();
                // HOLD は始点を逃すと終点も取れないので、終点分のMISSも数える（ライフ減少は1回だけ）
                if (n.isHold) this.counts.MISS++;
                if (this.state !== 'PLAYING') return false;
                continue;
            }
            n.updatePosition(curTime);
            notes[keep++] = n;
        }
        notes.length = keep;

        // 押下中のHOLDから、一定間隔でキラメキを出す
        if (++this.holdFxTick % 5 === 0) {
            for (let d = 0; d < 4; d++) {
                if (this.activeHolds[d]) this.spawnStarBurst(this.LaneX[d], NOTE_STYLES[d].noteColor, 1);
            }
        }

        // ライフ表示のスムーズ追従
        this.displayLife += (this.life - this.displayLife) * 0.18;
        if (this.damageFlashTimer > 0) this.damageFlashTimer--;

        if (this.isFeverTime) {
            this.feverTimer--;
            if (this.feverTimer % 6 === 0) {
                this.spawnStarBurst(200 + Math.random() * 580, '#ffd700', 2);
            }
            if (this.feverTimer <= 0) {
                this.isFeverTime = false;
                this.mainHorse.setDanceMove('IDLE');
                this.backDancer1.setDanceMove('IDLE');
                this.backDancer2.setDanceMove('IDLE');
            }
        }

        // クリア判定 (楽曲終了直前)
        if (curTime >= this.currentSong.duration - 1.5 && !this.hasCleared) {
            this.hasCleared = true;
            this.clearWaitTimer = 75;
            this.mainHorse.setDanceMove('FINISH', 999);
            this.backDancer1.setDanceMove('FINISH', 999);
            this.backDancer2.setDanceMove('FINISH', 999);
            this.showJudge('🏆 STAGE CLEAR!! ヒヒィーーン！', '#ffd700', 1.5);
        }

        if (this.hasCleared && --this.clearWaitTimer <= 0) {
            this.isNewRecord = this.saveHighScore();
            this.state = 'RESULT';
            this.stateTimer = 40; // 約0.7秒は誤操作防止
            this.sound.stopBgm();
            this.mainHorse.x = 740;
            this.mainHorse.y = 480;
        }
        return true;
    }

    // パーティクル・衝撃波の更新。寿命が尽きたものは詰め直して物理除去する。
    updateEffects() {
        const list = this.effects;
        let keep = 0;
        for (let i = 0; i < list.length; i++) {
            const e = list[i];
            if (e.type === 'diamond') {
                e.size += e.speed;
            } else if (e.type === 'star' || e.type === 'note') {
                e.x += e.vx;
                e.y += e.vy;
                e.vx *= 0.96;
                e.vy += 0.12;
            }
            if (--e.life > 0) list[keep++] = e;
        }
        list.length = keep;
    }

    // ライフが0になった時のゲームオーバー処理
    triggerGameOver() {
        this.state = 'GAMEOVER';
        this.life = 0;
        this.displayLife = 0;
        this.sound.stopBgm();
        this.sound.playGameOverSE();
        this.mainHorse.setDanceMove('MISS', 999);
        this.backDancer1.setDanceMove('MISS', 999);
        this.backDancer2.setDanceMove('MISS', 999);
        this.showJudge('💀 GAME OVER... (スタミナ切れ)', '#ff3b30', 1.4);
    }

    // localStorage に曲・難易度別の最高スコアを保存する。ハイスコア更新なら true を返す。
    saveHighScore() {
        try {
            const key = `horse_score_${this.currentSong.id}_${this.difficulty}`;
            const prev = this.getHighScore(this.currentSong.id, this.difficulty);
            if (this.score > prev) {
                localStorage.setItem(key, this.score.toString());
                return true;
            }
        } catch (e) { }
        return false;
    }

    // 保存済みハイスコアを取得する。未保存・取得失敗時は 0 を返す。
    getHighScore(songId, diff) {
        try {
            const value = Number.parseInt(localStorage.getItem(`horse_score_${songId}_${diff}`) || '0', 10);
            return Number.isFinite(value) ? value : 0;
        } catch (e) {
            return 0;
        }
    }

    // ---------- 描画 ----------
    // 画面を一度だけ描いて画像として保存する（背景など毎フレーム変わらない部分用）。
    makeLayer(paintFn) {
        const c = document.createElement('canvas');
        c.width = W * this.dpr;
        c.height = H * this.dpr;
        const g = c.getContext('2d');
        g.scale(this.dpr, this.dpr);
        paintFn(g);
        return c;
    }

    // 現在の state に対応する画面を Canvas に描画する。
    draw() {
        const ctx = this.ctx;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        this.drawDiscoPaddock(ctx);

        if (this.state === 'SELECT') {
            this.drawSelectScreen(ctx);
        } else if (this.state === 'PLAYING' || this.state === 'PAUSED') {
            this.drawRhythmTrack(ctx);

            // バックダンサー（両脇レーンの背後）
            if (this.sound.currentTime >= 14.0 || this.combo >= 5 || this.isFeverTime) {
                this.backDancer1.draw(ctx);
                this.backDancer2.draw(ctx);
            }

            // メインホース（中央ステージ）→ ノーツ → エフェクト → HUD の順に重ねる。
            // ノーツは馬より手前に描くので、必ず見える。
            this.mainHorse.draw(ctx);
            this.drawNotes(ctx);
            this.drawEffects(ctx);
            this.drawHUD(ctx);

            if (this.state === 'PAUSED') this.drawPauseOverlay(ctx);
        } else if (this.state === 'RESULT') {
            this.mainHorse.draw(ctx);
            this.drawResultScreen(ctx);
        } else if (this.state === 'GAMEOVER') {
            this.drawRhythmTrack(ctx);
            this.mainHorse.draw(ctx);
            this.drawHUD(ctx);
            this.drawGameOverScreen(ctx);
        }
    }

    // 背景の静的部分（空・床・グリッド・ミラーボール）
    paintBackdrop(g, fever) {
        const skyGrad = g.createLinearGradient(0, 0, 0, 480);
        skyGrad.addColorStop(0, fever ? '#371241' : '#101422');
        skyGrad.addColorStop(1, fever ? '#782364' : '#1c2236');
        g.fillStyle = skyGrad;
        g.fillRect(0, 0, W, 480);

        const floorGrad = g.createLinearGradient(0, 480, 0, H);
        floorGrad.addColorStop(0, '#222634');
        floorGrad.addColorStop(1, '#0e1017');
        g.fillStyle = floorGrad;
        g.fillRect(0, 480, W, 140);

        // フロアのパースペクティブグリッド（画面中央 x:490 へ収束）
        g.strokeStyle = fever ? 'rgba(255, 215, 0, 0.55)' : 'rgba(0, 255, 255, 0.28)';
        g.lineWidth = 1.5;
        g.beginPath();
        for (let x = 0; x <= W; x += 70) {
            g.moveTo(x, 480);
            g.lineTo(x + (x - 490) * 0.4, H);
        }
        g.moveTo(0, 480); g.lineTo(W, 480);
        g.moveTo(0, 530); g.lineTo(W, 530);
        g.moveTo(0, 580); g.lineTo(W, 580);
        g.stroke();

        // 天井中央のミラーボール
        g.strokeStyle = '#c0c0c0';
        g.beginPath();
        g.moveTo(490, 0); g.lineTo(490, 32);
        g.stroke();
        const ballGrad = g.createRadialGradient(486, 44, 2, 490, 48, 18);
        ballGrad.addColorStop(0, '#ffffff');
        ballGrad.addColorStop(1, '#888899');
        g.fillStyle = ballGrad;
        g.beginPath();
        g.arc(490, 48, 18, 0, Math.PI * 2);
        g.fill();
    }

    // 背景 + 動くスポットライト。プレイ中はビームを控えめにして、ノーツの視認性を優先する。
    drawDiscoPaddock(ctx) {
        ctx.drawImage(this.isFeverTime ? this.layers.skyFever : this.layers.sky, 0, 0, W, H);

        const playing = (this.state === 'PLAYING' || this.state === 'PAUSED' || this.state === 'GAMEOVER');
        const dim = playing ? 0.6 : 1.0;
        const sec = (this.state === 'PLAYING') ? this.sound.currentTime : (Date.now() / 1000);
        const l1 = Math.sin(sec * 4.0) * 380.0;
        const l2 = Math.cos(sec * 4.0) * 340.0;

        ctx.lineWidth = 5.0;
        ctx.strokeStyle = this.isFeverTime ? `rgba(255, 215, 0, ${0.45 * dim})` : `rgba(255, 0, 255, ${0.32 * dim})`;
        ctx.beginPath();
        ctx.moveTo(490, 48);
        ctx.lineTo(310 + l1, 480);
        ctx.stroke();

        ctx.strokeStyle = this.isFeverTime ? `rgba(255, 105, 180, ${0.45 * dim})` : `rgba(0, 255, 255, ${0.32 * dim})`;
        ctx.beginPath();
        ctx.moveTo(490, 48);
        ctx.lineTo(670 + l2, 480);
        ctx.stroke();
    }

    // レーンの静的部分（背景・ネオンレール・中央ガイド線）
    paintTrack(g) {
        for (let i = 0; i < 4; i++) {
            const lx = this.LaneX[i];
            const laneW = 68;

            // 半透明の暗いレーン（ノーツが背景に埋もれないよう、やや濃いめ）
            g.fillStyle = 'rgba(8, 12, 24, 0.62)';
            g.fillRect(lx - laneW / 2, 0, laneW, H);

            g.strokeStyle = 'rgba(0, 220, 255, 0.22)';
            g.lineWidth = 1.0;
            g.beginPath();
            g.moveTo(lx - laneW / 2, 0); g.lineTo(lx - laneW / 2, H);
            g.moveTo(lx + laneW / 2, 0); g.lineTo(lx + laneW / 2, H);
            g.stroke();

            g.strokeStyle = 'rgba(255, 255, 255, 0.08)';
            g.setLineDash([6, 6]);
            g.beginPath();
            g.moveTo(lx, 0); g.lineTo(lx, this.TargetY);
            g.stroke();
            g.setLineDash([]);
        }
    }

    // レーン + 判定ライン(レセプター)。押した時の発光だけ毎フレーム描く。
    drawRhythmTrack(ctx) {
        ctx.drawImage(this.layers.track, 0, 0, W, H);

        const dirArrows = ['←', '↑', '↓', '→'];
        const keyGuides = ['D', 'F', 'J', 'K'];

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let i = 0; i < 4; i++) {
            const lx = this.LaneX[i];
            const rgb = NOTE_STYLES[i].rgb;
            const glow = this.lanePressGlow[i];

            // キー入力・タップ時のレーン発光ビーム
            if (glow > 0.04) {
                const g = ctx.createLinearGradient(0, 0, 0, this.TargetY);
                g.addColorStop(0, `rgba(${rgb}, 0)`);
                g.addColorStop(1, `rgba(${rgb}, ${glow * 0.5})`);
                ctx.fillStyle = g;
                ctx.fillRect(lx - 34, 0, 68, this.TargetY);
            }

            // ターゲットレセプター（押すと一瞬ふくらむ）
            const tr = 29.0 + (glow > 0.08 ? glow * 5.0 : 0);
            ctx.fillStyle = glow > 0.1 ? `rgba(${rgb}, 0.4)` : 'rgba(255, 255, 255, 0.08)';
            ctx.beginPath();
            ctx.arc(lx, this.TargetY, tr + 8, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = glow > 0.1 ? '#ffffff' : 'rgba(255, 255, 255, 0.9)';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.arc(lx, this.TargetY, tr, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = glow > 0.1 ? '#ffffff' : 'rgba(255, 255, 255, 0.75)';
            ctx.font = 'bold 20px "Arial Black", sans-serif';
            ctx.fillText(dirArrows[i], lx, this.TargetY - 1);

            // 下部のキーガイド文字
            ctx.fillStyle = '#ffd700';
            ctx.font = 'bold 12px "Meiryo UI", sans-serif';
            ctx.fillText(keyGuides[i], lx, this.TargetY + 36);
        }
        ctx.restore();
    }

    drawNotes(ctx) {
        // ロングノーツ(帯)を先に描き、その上に通常ノーツ・始点・終点を重ねる
        for (let i = 0; i < this.notes.length; i++) {
            const n = this.notes[i];
            if (n.isHold) n.drawBody(ctx);
        }
        for (let i = 0; i < this.notes.length; i++) {
            const n = this.notes[i];
            n.draw(ctx, this.LaneX[n.direction]);
        }
    }

    drawEffects(ctx) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 18px "Impact", sans-serif';
        ctx.lineWidth = 3;
        for (const e of this.effects) {
            if (e.type === 'ring') {
                ctx.globalAlpha = e.life / 14;
                ctx.strokeStyle = e.color;
                ctx.beginPath();
                ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
                ctx.stroke();
            } else {
                ctx.globalAlpha = Math.min(1, e.life / 20);
                ctx.fillStyle = e.color;
                ctx.fillText(e.sym, e.x, e.y);
            }
        }
        ctx.restore();
    }

    drawHUD(ctx) {
        // 左上: スコア
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px "Arial Black", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`SCORE: ${this.score.toLocaleString()}`, 24, 30);

        // 中央上部: フィーバーゲージ & 楽曲プログレスバー
        const fRect = { x: 295, y: 13, w: 230, h: 14 };
        ctx.fillStyle = '#222638';
        ctx.fillRect(fRect.x, fRect.y, fRect.w, fRect.h);

        const fRatio = Math.min(1.0, this.feverGauge / 100.0);
        const fGrad = ctx.createLinearGradient(fRect.x, 0, fRect.x + fRect.w, 0);
        fGrad.addColorStop(0, '#ffd700');
        fGrad.addColorStop(1, '#ff1493');
        ctx.fillStyle = fGrad;
        ctx.fillRect(fRect.x, fRect.y, fRect.w * fRatio, fRect.h);

        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(fRect.x, fRect.y, fRect.w, fRect.h);

        const feverReady = this.feverGauge >= 100;
        ctx.fillStyle = feverReady ? '#ffd700' : '#ffffff';
        ctx.font = 'bold 10px "Meiryo UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(feverReady ? '★ FEVER READY!! [Space] ★' : `FEVER GAUGE ${this.feverGauge}%`, fRect.x + fRect.w / 2, 24);

        const curTime = Math.max(0, this.sound.currentTime);
        const dur = this.currentSong.duration;
        const pRect = { x: 295, y: 35, w: 230, h: 6 };
        ctx.fillStyle = '#1e2230';
        ctx.fillRect(pRect.x, pRect.y, pRect.w, pRect.h);
        ctx.fillStyle = '#00d4ff';
        ctx.fillRect(pRect.x, pRect.y, pRect.w * Math.min(1.0, curTime / dur), pRect.h);

        ctx.fillStyle = '#b0bcd8';
        ctx.font = '9.5px "Meiryo UI", sans-serif';
        const fmt = (t) => `${Math.floor(t / 60)}:${Math.floor(t % 60).toString().padStart(2, '0')}`;
        ctx.fillText(`🎵 ${this.currentSong.title} (${this.difficulty}) [${fmt(curTime)} / ${fmt(dur)}]`, fRect.x + fRect.w / 2, 53);

        // 音源ファイルが無いときのお知らせ
        if (this.sound.silentFallback) {
            ctx.fillStyle = '#ffb070';
            ctx.font = 'bold 11px "Meiryo UI", sans-serif';
            ctx.fillText(`⚠ 音源ファイル「${this.currentSong.src}」が見つからないため、内蔵ビートで再生中`, 490, 592);
        }

        // 右上: ライフゲージ
        const lRect = { x: 555, y: 13, w: 300, h: 16 };
        ctx.fillStyle = 'rgba(18, 22, 34, 0.9)';
        ctx.fillRect(lRect.x, lRect.y, lRect.w, lRect.h);

        const lifeRatio = Math.max(0, Math.min(1.0, this.displayLife / this.maxLife));
        const lGrad = ctx.createLinearGradient(lRect.x, 0, lRect.x + lRect.w, 0);
        const isCritical = (this.life <= 25);
        const isBlink = Math.floor(Date.now() / 250) % 2 === 0;

        if (this.life > 60) {
            lGrad.addColorStop(0, '#00e676'); lGrad.addColorStop(1, '#00b0ff');
        } else if (this.life > 25) {
            lGrad.addColorStop(0, '#ffd700'); lGrad.addColorStop(1, '#ff9100');
        } else {
            lGrad.addColorStop(0, '#ff1744'); lGrad.addColorStop(1, '#ff5252');
        }
        ctx.fillStyle = lGrad;
        ctx.fillRect(lRect.x, lRect.y, lRect.w * lifeRatio, lRect.h);

        ctx.strokeStyle = isCritical ? (isBlink ? '#ff1744' : '#ffffff') : 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = isCritical ? 2.0 : 1.5;
        ctx.strokeRect(lRect.x, lRect.y, lRect.w, lRect.h);

        ctx.fillStyle = isCritical ? (isBlink ? '#ffffff' : '#ff5252') : '#ffffff';
        ctx.font = 'bold 11px "Meiryo UI", sans-serif';
        const lifePercent = Math.max(0, Math.round(this.displayLife));
        ctx.fillText(isCritical ? `⚠️ DANGER! ❤ LIFE ${lifePercent}%` : `❤ LIFE ${lifePercent}%`, lRect.x + lRect.w / 2, 26);

        // 右端: 「⏸ MENU」ボタン
        ctx.fillStyle = 'rgba(25, 32, 48, 0.85)';
        ctx.fillRect(885, 12, 80, 32);
        ctx.strokeStyle = '#00d4ff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(885, 12, 80, 32);
        ctx.fillStyle = '#00d4ff';
        ctx.font = 'bold 12px "Meiryo UI", sans-serif';
        ctx.fillText('⏸ MENU', 925, 32);

        // ダメージ時の赤フラッシュ
        if (this.damageFlashTimer > 0) {
            ctx.fillStyle = `rgba(255, 20, 50, ${Math.min(0.3, this.damageFlashTimer * 0.022)})`;
            ctx.fillRect(0, 0, W, H);
        }

        // 中央上部: コンボ数（ヒットのたびに少しふくらむ）
        if (this.combo >= 2) {
            const s = 1.0 + Math.max(0, this.comboPulse) * 0.25;
            ctx.save();
            ctx.globalAlpha = 0.92;
            ctx.fillStyle = '#ffd700';
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
            ctx.lineWidth = 4;
            ctx.font = `bold ${Math.floor(46 * s)}px "Impact", sans-serif`;
            ctx.strokeText(`${this.combo}`, 490, 118);
            ctx.fillText(`${this.combo}`, 490, 118);
            ctx.font = 'bold 14px "Arial Black", sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText('COMBO', 490, 138);
            ctx.restore();
        }

        // 中央: 判定文字（PERFECT / GREAT / GOOD / MISS）と FAST / LATE
        if (this.judgeAlpha > 0.05) {
            ctx.save();
            ctx.globalAlpha = Math.min(1, this.judgeAlpha);
            ctx.fillStyle = this.judgeColor;
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
            ctx.lineWidth = 4;
            ctx.font = `bold ${Math.floor(26 * this.judgeScale)}px "Impact", sans-serif`;
            ctx.strokeText(this.judgeText, 490, 188);
            ctx.fillText(this.judgeText, 490, 188);
            if (this.judgeSub) {
                ctx.font = 'bold 14px "Arial Black", sans-serif';
                ctx.fillStyle = (this.judgeSub === 'FAST') ? '#7ec8ff' : (this.judgeSub === 'LATE' ? '#ffb070' : '#c0c0c0');
                ctx.fillText(this.judgeSub, 490, 210);
            }
            ctx.restore();
        }

        // 下部中央: 操作説明バー
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.font = '10.5px "Meiryo UI", sans-serif';
        ctx.fillText('【操作】 ← ↑ ↓ → / D F J K: ステップ  |  Tab: 仁王立ち ⇔ 四足切替  |  Space: フィーバー  |  Esc: ポーズ', 490, 608);
    }

    // ボタン風の長方形を描く共通処理
    drawButton(ctx, x, y, w, h, c1, c2, border, lineW = 2.0) {
        const g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, c1);
        g.addColorStop(1, c2);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = border;
        ctx.lineWidth = lineW;
        ctx.strokeRect(x, y, w, h);
    }

    // ボタン内の2行テキスト（メインとキー案内）
    drawButtonLabel(ctx, x, y, w, title, hint, hintColor) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px "Arial Black", sans-serif';
        ctx.fillText(title, x + w / 2, y + 25);
        ctx.fillStyle = hintColor;
        ctx.font = '11px "Meiryo UI", sans-serif';
        ctx.fillText(hint, x + w / 2, y + 42);
    }

    // --- 曲選択画面 (MUSIC SELECT) ---
    drawSelectScreen(ctx) {
        this.mainHorse.draw(ctx);

        // 左側オーバーレイパネル
        ctx.fillStyle = 'rgba(10, 14, 24, 0.88)';
        ctx.fillRect(0, 0, 480, H);
        ctx.strokeStyle = 'rgba(0, 220, 255, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(0, 0, 480, H);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffd700';
        ctx.font = 'bold 28px "Impact", sans-serif';
        ctx.fillText('DANCING HORSE REVOLUTION', 40, 48);

        ctx.fillStyle = '#00d4ff';
        ctx.font = 'bold 13px "Arial Black", sans-serif';
        ctx.fillText('★ MUSIC SELECT (曲選択) ★', 40, 72);

        ctx.fillStyle = '#a0a8c0';
        ctx.font = '10.5px "Meiryo UI", sans-serif';
        ctx.fillText('↑ / ↓ キーまたはクリックで曲を選択！（選択中の曲をもう一度クリックで開始）', 40, 89);

        // 楽曲カード一覧 (高さ78px, 間隔84px)
        for (let i = 0; i < SONGS.length; i++) {
            const song = SONGS[i];
            const isSelected = (i === this.selectedSongIndex);
            const cy = SELECT_CARD_Y + i * SELECT_CARD_STEP;

            ctx.fillStyle = isSelected ? 'rgba(30, 45, 75, 0.92)' : 'rgba(18, 22, 34, 0.72)';
            ctx.fillRect(40, cy, 400, SELECT_CARD_H);
            ctx.strokeStyle = isSelected ? song.color : 'rgba(255, 255, 255, 0.15)';
            ctx.lineWidth = isSelected ? 3.0 : 1.0;
            ctx.strokeRect(40, cy, 400, SELECT_CARD_H);
            if (isSelected) {
                ctx.fillStyle = song.color;
                ctx.fillRect(40, cy, 7, SELECT_CARD_H);
            }

            ctx.font = '24px sans-serif';
            ctx.fillText(song.icon, 55, cy + 32);

            ctx.fillStyle = isSelected ? '#ffd700' : '#c0c8e0';
            ctx.font = 'bold 10px "Arial Black", sans-serif';
            ctx.fillText(`TRACK 0${i + 1}  •  ${song.genre}`, 95, cy + 17);

            ctx.fillStyle = isSelected ? '#ffffff' : '#e0e5f0';
            ctx.font = 'bold 17px "Impact", sans-serif';
            ctx.fillText(song.title, 95, cy + 37);

            ctx.fillStyle = '#a0a8c0';
            ctx.font = '9.5px "Meiryo UI", sans-serif';
            const m = Math.floor(song.duration / 60);
            const s = Math.floor(song.duration % 60).toString().padStart(2, '0');
            ctx.fillText(`BPM ${song.bpm}  |  Length: ${m}:${s}`, 95, cy + 53);

            ctx.fillStyle = isSelected ? '#ffd700' : '#808898';
            ctx.fillText(`HI-SCORE (${this.difficulty}): ${this.getHighScore(song.id, this.difficulty).toLocaleString()} pts`, 235, cy + 53);

            ctx.font = '9px "Meiryo UI", sans-serif';
            if (this.sound.isSongMissing(song)) {
                ctx.fillStyle = '#ffb070';
                ctx.fillText(`⚠ 音源「${song.src}」が見つかりません → 内蔵ビートで遊べます`, 55, cy + 69);
            } else {
                ctx.fillStyle = isSelected ? '#80e0ff' : '#606878';
                ctx.fillText(song.description, 55, cy + 69);
            }
        }

        // 難易度切り替え
        const cfg = DIFFICULTY_CONFIG[this.difficulty];
        ctx.fillStyle = 'rgba(20, 25, 40, 0.85)';
        ctx.fillRect(40, SELECT_DIFF_Y, 400, 42);
        ctx.strokeStyle = cfg.color;
        ctx.lineWidth = (this.difficulty === 'EXPERT') ? 2.0 : 1.5;
        ctx.strokeRect(40, SELECT_DIFF_Y, 400, 42);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px "Arial Black", sans-serif';
        ctx.fillText('DIFFICULTY:', 55, SELECT_DIFF_Y + 19);
        ctx.fillStyle = cfg.color;
        ctx.font = 'bold 15px "Arial Black", sans-serif';
        ctx.fillText(`< ${this.difficulty} >`, 175, SELECT_DIFF_Y + 20);
        ctx.fillStyle = '#80a0c0';
        ctx.font = '9.5px "Meiryo UI", sans-serif';
        ctx.fillText('(← / → キーまたはクリックで変更)', 265, SELECT_DIFF_Y + 19);
        ctx.fillStyle = (this.difficulty === 'EXPERT') ? '#f384ff' : '#9bb0c8';
        ctx.fillText(`★ ${cfg.description}`, 55, SELECT_DIFF_Y + 35);

        // スタートボタン (点滅)
        this.drawButton(ctx, 40, SELECT_START_Y, 400, 46, '#ff9500', '#ff2d75', '#ffd700');
        ctx.fillStyle = (Math.floor(Date.now() / 400) % 2 === 0) ? '#ffffff' : '#ffd700';
        ctx.font = 'bold 18px "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('▶ GAME START! [SPACE / ENTER]', 240, SELECT_START_Y + 30);

        this.drawSettings(ctx);
    }

    // 設定行（ノーツ速度 / 音ズレ補正 / 音量）。− ＋ ボタンまたはキーで変更できる。
    drawSettings(ctx) {
        ctx.font = 'bold 10.5px "Meiryo UI", sans-serif';
        for (let i = 0; i < SETTINGS_DEF.length; i++) {
            const d = SETTINGS_DEF[i];
            const y = SETTING_ROW_Y[i];

            ctx.textAlign = 'left';
            ctx.fillStyle = '#80a0c0';
            ctx.fillText(`${d.label} [${d.keys}]`, 40, y);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#ffd700';
            ctx.fillText(d.fmt(this.settings[d.key]), SETTING_MINUS_X - 8, y);

            // − ＋ ボタン
            ctx.textAlign = 'center';
            for (const [bx, label] of [[SETTING_MINUS_X, '−'], [SETTING_PLUS_X, '＋']]) {
                ctx.fillStyle = 'rgba(0, 212, 255, 0.15)';
                ctx.fillRect(bx, y - 13, 38, 18);
                ctx.strokeStyle = 'rgba(0, 212, 255, 0.6)';
                ctx.lineWidth = 1;
                ctx.strokeRect(bx, y - 13, 38, 18);
                ctx.fillStyle = '#00d4ff';
                ctx.fillText(label, bx + 19, y + 1);
            }
        }
    }

    // --- ゲームオーバー画面 ---
    drawGameOverScreen(ctx) {
        ctx.fillStyle = 'rgba(18, 5, 12, 0.88)';
        ctx.fillRect(0, 0, W, H);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff2b44';
        ctx.font = 'bold 44px "Impact", sans-serif';
        ctx.fillText('GAME OVER', 490, 110);

        ctx.fillStyle = '#ffb3ba';
        ctx.font = 'bold 15px "Meiryo UI", sans-serif';
        ctx.fillText('💀 馬がスタミナ切れで倒れてしまった…！ 💀', 490, 142);

        ctx.fillStyle = 'rgba(32, 10, 20, 0.85)';
        ctx.fillRect(260, 165, 460, 90);
        ctx.strokeStyle = '#ff3b5b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(260, 165, 460, 90);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px "Meiryo UI", sans-serif';
        ctx.fillText(`🎵 楽曲: ${this.currentSong.title} (${this.difficulty})`, 490, 190);
        ctx.fillStyle = '#ffd700';
        ctx.font = 'bold 13px "Arial Black", sans-serif';
        ctx.fillText(`到達スコア: ${this.score.toLocaleString()} pts  |  MAX COMBO: ${this.maxCombo}`, 490, 215);
        ctx.fillStyle = '#a0a8b8';
        ctx.font = '11px "Meiryo UI", sans-serif';
        ctx.fillText('💡 MISSが続くとライフが尽きます。PERFECT / GREATでライフを回復しよう！', 490, 240);

        this.drawButton(ctx, 300, 275, 380, 50, '#e67e22', '#d35400', '#f39c12');
        this.drawButtonLabel(ctx, 300, 275, 380, '🔄 もう一度挑戦する (Retry)', '[ Space / R / Enter / クリック ]', '#ffe0b2');

        this.drawButton(ctx, 300, 345, 380, 50, '#8e44ad', '#5b2c6f', '#bb8fce');
        this.drawButtonLabel(ctx, 300, 345, 380, '🔙 曲選択に戻る (Back to Select)', '[ Esc / Backspace / Q / クリック ]', '#e8daef');

        ctx.fillStyle = '#808898';
        ctx.font = '11px "Meiryo UI", sans-serif';
        ctx.fillText('※ 各ボタンはマウスクリックや画面タップでも直接選択できます。', 490, 430);
    }

    // --- ポーズ画面 ---
    drawPauseOverlay(ctx) {
        ctx.fillStyle = 'rgba(6, 10, 18, 0.86)';
        ctx.fillRect(0, 0, W, H);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd700';
        ctx.font = 'bold 42px "Impact", sans-serif';
        ctx.fillText('PAUSED', 490, 130);

        ctx.fillStyle = DIFFICULTY_CONFIG[this.difficulty].color;
        ctx.font = 'bold 15px "Meiryo UI", sans-serif';
        ctx.fillText(`🎵 プレイ中: ${this.currentSong.title} (${this.difficulty})`, 490, 168);

        ctx.fillStyle = '#a0a8b8';
        ctx.font = '12px "Meiryo UI", sans-serif';
        ctx.fillText('曲を選び直したい場合は「曲選択に戻る」を選択してください。', 490, 192);

        this.drawButton(ctx, 300, 220, 380, 50, '#00b074', '#0072b2', '#00ffc4');
        this.drawButtonLabel(ctx, 300, 220, 380, '▶ ゲームを再開する (Resume)', '[ Space / P / Enter ]', '#c0ffe8');

        this.drawButton(ctx, 300, 290, 380, 50, '#e69f00', '#d55e00', '#ffd700');
        this.drawButtonLabel(ctx, 300, 290, 380, '🔄 最初からやり直す (Restart)', '[ R キー ]', '#ffe0b2');

        this.drawButton(ctx, 300, 360, 380, 50, '#c71585', '#4a0e4e', '#ff69b4', 2.5);
        this.drawButtonLabel(ctx, 300, 360, 380, '🔙 曲選択に戻る (Back to Select)', '[ Esc / Backspace / Q キー ]', '#ffc0cb');

        ctx.fillStyle = '#808898';
        ctx.font = '11px "Meiryo UI", sans-serif';
        ctx.fillText('※ 各ボタンはマウスクリックや画面タップでも直接選択できます。', 490, 450);
    }

    // --- リザルト画面 ---
    drawResultScreen(ctx) {
        ctx.fillStyle = 'rgba(12, 16, 26, 0.88)';
        ctx.fillRect(40, 40, 480, 540);
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(40, 40, 480, 540);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffd700';
        ctx.font = 'bold 34px "Impact", sans-serif';
        ctx.fillText('STAGE CLEAR!!', 60, 85);

        ctx.fillStyle = DIFFICULTY_CONFIG[this.difficulty].color;
        ctx.font = 'bold 13px "Meiryo UI", sans-serif';
        ctx.fillText(`🎵 ${this.currentSong.title} (${this.difficulty})`, 60, 110);

        // ランク判定
        const c = this.counts;
        const maxScore = this.totalNotesCount * 1000;
        const rate = (maxScore > 0) ? (this.score / maxScore) : 0;
        let rank = 'C', rankCol = '#c0c0c0';
        if (c.MISS === 0 && c.GOOD === 0 && c.GREAT <= 3) { rank = 'SSS'; rankCol = '#ffd700'; }
        else if (rate >= 0.85) { rank = 'SS'; rankCol = '#ff82dc'; }
        else if (rate >= 0.70) { rank = 'S'; rankCol = '#50f0ff'; }
        else if (rate >= 0.55) { rank = 'A'; rankCol = '#78ff78'; }
        else if (rate >= 0.40) { rank = 'B'; rankCol = '#ffd250'; }

        ctx.fillStyle = '#a0a8b8';
        ctx.font = 'bold 13px "Meiryo UI", sans-serif';
        ctx.fillText('RANK', 360, 75);
        ctx.fillStyle = rankCol;
        ctx.font = 'bold 50px "Impact", sans-serif';
        ctx.fillText(rank, 360, 125);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 17px "Arial Black", sans-serif';
        ctx.fillText(`FINAL SCORE: ${this.score.toLocaleString()}`, 60, 145);
        ctx.fillStyle = '#ffd700';
        ctx.fillText(`MAX COMBO:   ${this.maxCombo} / ${this.totalNotesCount}`, 60, 175);

        if (this.isNewRecord) {
            ctx.fillStyle = (Math.floor(Date.now() / 300) % 2 === 0) ? '#ff69b4' : '#ffd700';
            ctx.font = 'bold 15px "Arial Black", sans-serif';
            ctx.fillText('🎉 NEW RECORD!', 60, 200);
        }

        const sy = 240;
        ctx.font = 'bold 13.5px "Meiryo UI", sans-serif';
        ctx.fillStyle = '#ffd700'; ctx.fillText(`PERFECT : ${c.PERFECT}`, 80, sy);
        ctx.fillStyle = '#32cd32'; ctx.fillText(`GREAT   : ${c.GREAT}`, 80, sy + 32);
        ctx.fillStyle = '#00ffff'; ctx.fillText(`GOOD    : ${c.GOOD}`, 80, sy + 64);
        ctx.fillStyle = '#808080'; ctx.fillText(`MISS    : ${c.MISS}`, 80, sy + 96);

        ctx.fillStyle = '#b0e0e6';
        const comment = (c.MISS === 0) ? '🐴「完璧なステップだ！ヒヒィーーーン！！」' :
            (rate >= 0.7) ? '🐴「ナイスな仁王立ちダンスだったぜ！」' : '🐴「次はもっとノリノリで踊ろうぜ！」';
        ctx.fillText(comment, 60, 395);

        // 下部のボタン（クリックでも操作可能）
        ctx.fillStyle = '#ffd700';
        ctx.font = 'bold 14px "Arial Black", sans-serif';
        ctx.fillText('▶ RETRY  [SPACE] / [R]', 60, 478);
        ctx.fillStyle = '#00d4ff';
        ctx.fillText('🔙 MUSIC SELECT (曲選択)  [ESC]', 60, 515);
    }
}

// 起動処理：HTML の読み込み完了後に GameEngine を1つ生成する。
window.addEventListener('DOMContentLoaded', () => {
    window.game = new GameEngine();
});


// =============================================================================
// game-visuals.js  -  Dancing Horse Revolution ビジュアル強化パッチ
// =============================================================================
// game.js の「後」に読み込むと、描画まわりだけを差し替えます。
//   ・奥(細い)→手前(広い)へ流れる3D遠近レーン + ビートに同期して流れるライン
//   ・手前の判定ライン(発光バー + DFJKレセプター)
//   ・発光する立体ノーツ(トレイル・グロー付き)
//   ・ヒット演出(光の柱・遠近波紋・4点星キラメキ)
//   ・PERFECT等の判定表示、コンボ数の段階演出
//
// 変更しないもの: 入力(DFJK / 矢印キー)、譜面、判定窓、スコア、ライフ、
//                 フィーバー、曲・難易度、馬の動き、各画面(選曲/ポーズ/リザルト)
// 元に戻したいときは index.html の <script src="game-visuals.js"> を消すだけです。
// =============================================================================
(function () {
    'use strict';

    const LW = LANE_WIDTH_J;      // 判定ライン上での1レーン幅
    const JY = LANE_JUDGE_Y;      // 判定ラインのY
    const HY = LANE_HORIZON_Y;    // 最奥のY
    const KEY_LABELS = ['D', 'F', 'J', 'K'];
    const ARROWS = ['←', '↑', '↓', '→'];

    // ---------- 共通ヘルパー ----------
    // レーン境界 k (0〜4) の、遠近スケール s におけるX座標
    function edgeX(k, s) {
        return LANE_CENTER_X + (k - 2) * LW * s;
    }

    // ノーツと同じ式で「判定までの残り割合 u」から画面Y・スケールを求める
    function depthAt(u) {
        const z = Math.max(0.35, 1.0 + u * LANE_DEPTH_K);
        const p = 1.0 / z;
        const t = (p - LANE_PERSP_TOP) / (1.0 - LANE_PERSP_TOP);
        return { y: HY + t * (JY - HY), s: p };
    }

    // レーン kL〜kR の台形パスを作る（inset は判定ライン上でのpx余白）
    function quad(ctx, kL, kR, y0, y1, inset = 0) {
        const s0 = scaleAtY(y0), s1 = scaleAtY(y1);
        ctx.beginPath();
        ctx.moveTo(LANE_CENTER_X + ((kL - 2) * LW + inset) * s0, y0);
        ctx.lineTo(LANE_CENTER_X + ((kR - 2) * LW - inset) * s0, y0);
        ctx.lineTo(LANE_CENTER_X + ((kR - 2) * LW - inset) * s1, y1);
        ctx.lineTo(LANE_CENTER_X + ((kL - 2) * LW + inset) * s1, y1);
        ctx.closePath();
    }

    // 4点星のパス
    function star4(ctx, x, y, r, rot) {
        const ri = r * 0.28;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const a = rot + i * Math.PI / 4;
            const rr = (i % 2 === 0) ? r : ri;
            const px = x + Math.cos(a) * rr;
            const py = y + Math.sin(a) * rr;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
    }

    // ---------- 1. レーン（静的部分：起動時に1回だけ画像化される） ----------
    GameEngine.prototype.paintTrack = function (g) {
        const y0 = HY, y1 = H;
        const s0 = scaleAtY(y0), s1 = scaleAtY(y1);

        // レーン全体（奥は薄く、手前は濃く）
        quad(g, 0, 4, y0, y1);
        let gr = g.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(0, 'rgba(6, 10, 28, 0.10)');
        gr.addColorStop(0.5, 'rgba(6, 10, 28, 0.60)');
        gr.addColorStop(1, 'rgba(3, 5, 16, 0.88)');
        g.fillStyle = gr;
        g.fill();

        // レーンごとの淡い色（ノーツ色と対応）
        for (let i = 0; i < 4; i++) {
            quad(g, i, i + 1, y0, y1, 3);
            gr = g.createLinearGradient(0, y0, 0, y1);
            gr.addColorStop(0, `rgba(${NOTE_STYLES[i].rgb}, 0.00)`);
            gr.addColorStop(1, `rgba(${NOTE_STYLES[i].rgb}, 0.15)`);
            g.fillStyle = gr;
            g.fill();
        }

        // 光のライン（奥へ向かって細く消えていく）
        g.lineCap = 'round';
        for (let k = 0; k <= 4; k++) {
            const outer = (k === 0 || k === 4);
            const lg = g.createLinearGradient(0, y0, 0, y1);
            lg.addColorStop(0, outer ? 'rgba(0, 230, 255, 0.10)' : 'rgba(140, 235, 255, 0.04)');
            lg.addColorStop(1, outer ? 'rgba(0, 230, 255, 1.00)' : 'rgba(140, 235, 255, 0.45)');
            g.save();
            g.strokeStyle = lg;
            g.lineWidth = outer ? 3.2 : 1.3;
            if (outer) { g.shadowColor = '#00e6ff'; g.shadowBlur = 14; }
            g.beginPath();
            g.moveTo(edgeX(k, s0), y0);
            g.lineTo(edgeX(k, s1), y1);
            g.stroke();
            g.restore();
        }

        // 最奥の地平線の光
        g.save();
        g.translate(LANE_CENTER_X, y0);
        g.scale(1, 0.16);
        const hg = g.createRadialGradient(0, 0, 0, 0, 0, 380);
        hg.addColorStop(0, 'rgba(120, 240, 255, 0.55)');
        hg.addColorStop(1, 'rgba(0, 120, 255, 0)');
        g.fillStyle = hg;
        g.fillRect(-380, -380, 760, 760);
        g.restore();
    };

    // ---------- 2. レーン（動的部分）+ 判定ライン ----------
    GameEngine.prototype.drawRhythmTrack = function (ctx) {
        ctx.drawImage(this.layers.track, 0, 0, W, H);

        const cur = this.sound.currentTime;
        const approach = SPEED_TABLE[this.settings.speed];
        const live = (this.state === 'PLAYING' || this.state === 'PAUSED');

        ctx.save();

        // (a) ビート(0.5秒)ごとのラインが奥から手前へ流れる。小節頭は明るい。
        const BEAT = 0.5;
        const k0 = Math.floor((cur - 0.06) / BEAT);
        for (let k = k0; ; k++) {
            const tUntil = k * BEAT - cur;
            if (tUntil > approach) break;
            const u = tUntil / approach;
            const d = depthAt(u);
            if (d.y > H) continue;
            const isBar = (((k % 4) + 4) % 4 === 0);
            const a = (0.08 + 0.30 * Math.pow(Math.max(0, 1 - u), 1.5)) * (isBar ? 2.0 : 1.0);
            ctx.strokeStyle = `rgba(130, 230, 255, ${Math.min(0.7, a)})`;
            ctx.lineWidth = (isBar ? 2.2 : 1.1) * Math.max(0.6, d.s);
            ctx.beginPath();
            ctx.moveTo(edgeX(0, d.s), d.y);
            ctx.lineTo(edgeX(4, d.s), d.y);
            ctx.stroke();
        }

        // (b) 判定ラインに近づいたノーツがあるレーンを検出（重なり時のフィードバック用）
        const prox = [0, 0, 0, 0];
        if (live) {
            const notes = this.notes;
            for (let i = 0; i < notes.length; i++) {
                const n = notes[i];
                const dt = n.targetTime - cur;
                if (dt > 0.14) break;
                if (n.isHit) continue;
                const p = 1 - Math.abs(dt) / 0.14;
                if (p > prox[n.direction]) prox[n.direction] = p;
            }
        }

        // (c) 光の加算合成：押下ビーム / 判定ラインの発光 / パッド
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) {
            const rgb = NOTE_STYLES[i].rgb;
            const glow = Math.max(0, this.lanePressGlow[i]);
            const pr = prox[i];
            const power = Math.max(glow, pr * 0.7);

            if (glow > 0.04) {
                quad(ctx, i, i + 1, HY + 10, JY, 4);
                const bg = ctx.createLinearGradient(0, HY, 0, JY);
                bg.addColorStop(0, `rgba(${rgb}, 0)`);
                bg.addColorStop(1, `rgba(${rgb}, ${glow * 0.55})`);
                ctx.fillStyle = bg;
                ctx.fill();
            }

            // 判定ライン上のレーン別バー
            quad(ctx, i, i + 1, JY - 5, JY + 5, 4);
            ctx.fillStyle = `rgba(${rgb}, ${0.35 + power * 0.55})`;
            ctx.fill();

            // 手前のレセプターパッド
            quad(ctx, i, i + 1, JY, JY + 58, 6);
            ctx.fillStyle = `rgba(${rgb}, ${0.08 + power * 0.45})`;
            ctx.fill();

            // 押した瞬間 / ノーツが重なった瞬間のブルーム
            if (power > 0.15) {
                ctx.save();
                ctx.translate(this.LaneX[i], JY);
                ctx.scale(1, 0.34);
                const bl = ctx.createRadialGradient(0, 0, 0, 0, 0, 105);
                bl.addColorStop(0, `rgba(${rgb}, ${power * 0.7})`);
                bl.addColorStop(1, `rgba(${rgb}, 0)`);
                ctx.fillStyle = bl;
                ctx.fillRect(-105, -105, 210, 210);
                ctx.restore();
            }
        }
        ctx.globalCompositeOperation = 'source-over';

        // (d) 判定ライン本体（白い発光バー）+ 両端のゲート
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#00e6ff';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(edgeX(0, 1), JY);
        ctx.lineTo(edgeX(4, 1), JY);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(edgeX(0, 1) - 7, JY - 11, 7, 22);
        ctx.fillRect(edgeX(4, 1), JY - 11, 7, 22);
        ctx.restore();

        // (e) パッドの枠線とキー表示 (D F J K)
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < 4; i++) {
            const rgb = NOTE_STYLES[i].rgb;
            const pressed = this.lanePressGlow[i] > 0.1;
            quad(ctx, i, i + 1, JY, JY + 58, 6);
            ctx.strokeStyle = `rgba(${rgb}, 0.9)`;
            ctx.lineWidth = 1.6;
            ctx.stroke();

            const x = this.LaneX[i];
            ctx.fillStyle = pressed ? '#ffffff' : `rgba(${rgb}, 0.95)`;
            ctx.font = 'bold 16px "Arial Black", sans-serif';
            ctx.fillText(ARROWS[i], x, JY + 19);
            ctx.fillStyle = pressed ? '#ffffff' : '#ffd700';
            ctx.font = 'bold 20px "Arial Black", sans-serif';
            ctx.fillText(KEY_LABELS[i], x, JY + 42);
        }
        ctx.restore();
    };

    // ---------- 3. ノーツ（発光する立体プレート） ----------
    // プレート1枚を (y, s) の位置に描く。通常ノーツ・ロングの始点・ロングの終点で共通。
    //   opts.halfHMul : プレートの厚み倍率（終点は薄く）
    //   opts.badge    : 方向バッジ(← ↑ ↓ →)を描くか
    //   opts.trail    : 手前へ流れるトレイルを描くか
    //   opts.tail     : 終点プレート（白く明るい終端表示）
    Note.prototype.drawPlate = function (ctx, y, s, near, opts) {
        const style = NOTE_STYLES[this.direction];
        const halfH = 10 * s * (opts.halfHMul || 1);

        // 地平線付近ではふわっと現れる
        const appear = Math.max(0, Math.min(1, (y - HY) / 36));
        if (appear <= 0) return;

        const leftOff = (this.direction - 2) * LW + 11;
        const rightOff = (this.direction - 1) * LW - 11;
        const dScale = (halfH / (JY - HY)) * (1.0 - LANE_PERSP_TOP);
        const sTop = Math.max(0.18, s - dScale);
        const sBot = s + dScale;

        const xTL = LANE_CENTER_X + leftOff * sTop;
        const xTR = LANE_CENTER_X + rightOff * sTop;
        const xBR = LANE_CENTER_X + rightOff * sBot;
        const xBL = LANE_CENTER_X + leftOff * sBot;
        const yTop = y - halfH;
        const yBot = y + halfH;

        ctx.save();
        ctx.globalAlpha = appear;

        // 1. 加算合成のグロー + 手前へ流れるトレイル
        ctx.globalCompositeOperation = 'lighter';
        if (opts.trail !== false) {
            const trailLen = 70 * s;
            const tg = ctx.createLinearGradient(0, yTop - trailLen, 0, yTop);
            tg.addColorStop(0, `rgba(${style.rgb}, 0)`);
            tg.addColorStop(1, `rgba(${style.rgb}, ${near ? 0.45 : 0.28})`);
            ctx.fillStyle = tg;
            ctx.beginPath();
            ctx.moveTo(LANE_CENTER_X + leftOff * scaleAtY(yTop - trailLen) * 0.92, yTop - trailLen);
            ctx.lineTo(LANE_CENTER_X + rightOff * scaleAtY(yTop - trailLen) * 0.92, yTop - trailLen);
            ctx.lineTo(xTR, yTop);
            ctx.lineTo(xTL, yTop);
            ctx.closePath();
            ctx.fill();
        }

        const gp = (near ? 11 : 7) * s;
        ctx.fillStyle = `rgba(${style.rgb}, ${near ? 0.55 : 0.30})`;
        ctx.beginPath();
        ctx.moveTo(xTL - gp, yTop - gp * 0.7);
        ctx.lineTo(xTR + gp, yTop - gp * 0.7);
        ctx.lineTo(xBR + gp, yBot + gp * 0.7);
        ctx.lineTo(xBL - gp, yBot + gp * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';

        // 2. 手前側の厚み（立体感）
        const depthH = 5 * s * (opts.halfHMul || 1);
        ctx.fillStyle = `rgba(${style.rgb}, 0.9)`;
        ctx.beginPath();
        ctx.moveTo(xBL, yBot);
        ctx.lineTo(xBR, yBot);
        ctx.lineTo(xBR + 2 * s, yBot + depthH);
        ctx.lineTo(xBL - 2 * s, yBot + depthH);
        ctx.closePath();
        ctx.fill();

        // 3. 本体（上が白く、下がネオン色のグラデーション。終点は全体が白く明るい）
        const bg = ctx.createLinearGradient(0, yTop, 0, yBot);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(opts.tail ? 0.8 : 0.45, opts.tail ? '#ffffff' : style.coreColor);
        bg.addColorStop(1, opts.tail ? style.coreColor : style.noteColor);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(xTL, yTop);
        ctx.lineTo(xTR, yTop);
        ctx.lineTo(xBR, yBot);
        ctx.lineTo(xBL, yBot);
        ctx.closePath();
        ctx.fill();

        // 4. 縁取り
        ctx.strokeStyle = near ? '#ffffff' : style.noteColor;
        ctx.lineWidth = Math.max(1.2, 2.4 * s);
        ctx.stroke();

        // 5. 上端のハイライト
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = Math.max(1, 1.6 * s);
        ctx.beginPath();
        ctx.moveTo(xTL + 3 * s, yTop + 1.2 * s);
        ctx.lineTo(xTR - 3 * s, yTop + 1.2 * s);
        ctx.stroke();

        // 6. 方向バッジ（D/F/J/K に対応する ← ↑ ↓ →）
        if (opts.badge !== false && s >= 0.40) {
            const cx = laneCenterX(this.direction, s);
            ctx.fillStyle = '#0c1224';
            ctx.beginPath();
            ctx.arc(cx, y, 11 * s, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = style.noteColor;
            ctx.lineWidth = Math.max(1.0, 2.0 * s);
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${Math.max(9, Math.round(14 * s))}px "Arial Black", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(NOTE_ARROW_LABELS[this.direction], cx, y + 0.5 * s);
        }

        ctx.restore();
    };

    // ロングノーツの帯（始点と終点をつなぐ半透明の光る面）。通常ノーツより先に描く。
    Note.prototype.drawBody = function (ctx) {
        if (!this.isHold || !this.isVisible || this.isHit) return;
        const style = NOTE_STYLES[this.direction];
        const yH = this.y, yT = this.tailY;
        if (yT >= yH - 0.5) return;           // 帯がまだ見えない長さ

        const appear = Math.max(0, Math.min(1, (yH - HY) / 36));
        if (appear <= 0) return;
        const on = this.holding;
        const sH = scaleAtY(yH), sT = scaleAtY(yT);
        const leftOff = (this.direction - 2) * LW + 22;
        const rightOff = (this.direction - 1) * LW - 22;
        const pulse = on ? 0.5 + 0.5 * Math.sin(this.curTime * 24) : 0;

        const path = (inL, inR, extra) => {
            ctx.beginPath();
            ctx.moveTo(LANE_CENTER_X + (leftOff + inL) * sT - extra, yT);
            ctx.lineTo(LANE_CENTER_X + (rightOff - inR) * sT + extra, yT);
            ctx.lineTo(LANE_CENTER_X + (rightOff - inR) * sH + extra, yH);
            ctx.lineTo(LANE_CENTER_X + (leftOff + inL) * sH - extra, yH);
            ctx.closePath();
        };

        ctx.save();
        ctx.globalAlpha = appear;

        // 外側のにじみ（押している間は強く光る）
        ctx.globalCompositeOperation = 'lighter';
        path(0, 0, 7 * sH);
        const og = ctx.createLinearGradient(0, yT, 0, yH);
        og.addColorStop(0, `rgba(${style.rgb}, 0.04)`);
        og.addColorStop(1, `rgba(${style.rgb}, ${on ? 0.42 + 0.14 * pulse : 0.2})`);
        ctx.fillStyle = og;
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';

        // 帯の本体（ガラスのような半透明）
        path(0, 0, 0);
        const bg = ctx.createLinearGradient(0, yT, 0, yH);
        bg.addColorStop(0, `rgba(${style.rgb}, ${on ? 0.30 : 0.20})`);
        bg.addColorStop(1, `rgba(${style.rgb}, ${on ? 0.78 : 0.50})`);
        ctx.fillStyle = bg;
        ctx.fill();

        // 中央の白いコア（押している間はより明るい）
        ctx.globalCompositeOperation = 'lighter';
        path(26, 26, 0);
        const cg = ctx.createLinearGradient(0, yT, 0, yH);
        cg.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
        cg.addColorStop(1, `rgba(255, 255, 255, ${on ? 0.5 + 0.2 * pulse : 0.28})`);
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';

        // 一定時間ごとの横ライン（流れる速さが分かる）
        const cur = this.curTime, ap = this.approachDuration;
        ctx.lineWidth = 1.2;
        for (let t = this.targetTime + 0.25; t < this.endTime - 0.05; t += 0.25) {
            if (t <= cur) continue;
            const d = Note.depth(Math.min(1.0, (t - cur) / ap));
            if (d.y >= yH || d.y <= yT) continue;
            ctx.strokeStyle = `rgba(255, 255, 255, ${on ? 0.5 : 0.32})`;
            ctx.beginPath();
            ctx.moveTo(LANE_CENTER_X + leftOff * d.s, d.y);
            ctx.lineTo(LANE_CENTER_X + rightOff * d.s, d.y);
            ctx.stroke();
        }

        // 左右の縁（ネオンの光る線）
        ctx.strokeStyle = on ? '#ffffff' : style.noteColor;
        ctx.lineWidth = Math.max(1.4, 2.6 * sH);
        ctx.shadowColor = style.noteColor;
        ctx.shadowBlur = on ? 14 : 8;
        ctx.beginPath();
        ctx.moveTo(LANE_CENTER_X + leftOff * sT, yT);
        ctx.lineTo(LANE_CENTER_X + leftOff * sH, yH);
        ctx.moveTo(LANE_CENTER_X + rightOff * sT, yT);
        ctx.lineTo(LANE_CENTER_X + rightOff * sH, yH);
        ctx.stroke();
        ctx.restore();
    };

    Note.prototype.draw = function (ctx) {
        if (!this.isVisible || this.isHit) return;

        if (this.isHold) {
            // 終点（薄い白いプレート）。押している間は終点が近づくと強く光る。
            const tailVisible = this.tailY > HY + 2;
            if (tailVisible) this.drawPlate(ctx, this.tailY, this.tailScale, this.isTailNear, { halfHMul: 0.55, badge: false, trail: false, tail: true });

            // 押している間は始点を判定ラインに固定し、脈打つ光輪を重ねる
            if (this.holding) {
                const pulse = 0.5 + 0.5 * Math.sin(this.curTime * 24);
                const rgb = NOTE_STYLES[this.direction].rgb;
                const x = laneCenterX(this.direction, 1.0);
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.translate(x, JY);
                ctx.scale(1, 0.38);
                const r = 92 + 14 * pulse;
                const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
                rg.addColorStop(0, `rgba(255, 255, 255, ${0.55 + 0.25 * pulse})`);
                rg.addColorStop(0.4, `rgba(${rgb}, 0.6)`);
                rg.addColorStop(1, `rgba(${rgb}, 0)`);
                ctx.fillStyle = rg;
                ctx.fillRect(-r, -r, r * 2, r * 2);
                ctx.restore();
            }
            this.drawPlate(ctx, this.y, this.scale, this.isNear || this.holding, {});
            return;
        }
        this.drawPlate(ctx, this.y, this.scale, this.isNear, {});
    };

    // ---------- 4. ヒットエフェクト ----------
    GameEngine.prototype.drawEffects = function (ctx) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (const e of this.effects) {
            const a = Math.max(0, e.life / (e.maxLife || 14));

            if (e.type === 'pillar') {
                // 判定ラインから奥へ立ち上がる光の柱
                const topY = JY - (150 + 130 * (1 - a));
                ctx.globalCompositeOperation = 'lighter';
                quad(ctx, e.dir, e.dir + 1, topY, JY, 8);
                const pg = ctx.createLinearGradient(0, topY, 0, JY);
                pg.addColorStop(0, `rgba(${e.rgb}, 0)`);
                pg.addColorStop(1, `rgba(${e.rgb}, ${a * 0.85})`);
                ctx.fillStyle = pg;
                ctx.fill();
                quad(ctx, e.dir, e.dir + 1, topY + 40, JY, 52);
                const cg = ctx.createLinearGradient(0, topY, 0, JY);
                cg.addColorStop(0, 'rgba(255, 255, 255, 0)');
                cg.addColorStop(1, `rgba(255, 255, 255, ${a * 0.75})`);
                ctx.fillStyle = cg;
                ctx.fill();
                ctx.globalCompositeOperation = 'source-over';

            } else if (e.type === 'diamond') {
                // 判定ライン上に広がる遠近ひし形の衝撃波
                const rx = e.size * 1.4, ry = e.size * 0.34;
                ctx.globalAlpha = a;
                ctx.strokeStyle = e.color;
                ctx.lineWidth = 1.5 + 3 * a;
                ctx.shadowColor = e.color;
                ctx.shadowBlur = 10;
                ctx.beginPath();
                ctx.moveTo(e.x - rx, e.y);
                ctx.lineTo(e.x, e.y - ry);
                ctx.lineTo(e.x + rx, e.y);
                ctx.lineTo(e.x, e.y + ry);
                ctx.closePath();
                ctx.stroke();
                ctx.shadowBlur = 0;

            } else if (e.type === 'star') {
                // 4点星のキラメキ
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = Math.min(1, a * 1.3);
                ctx.fillStyle = e.color;
                star4(ctx, e.x, e.y, e.size * (0.4 + 0.6 * a), e.life * 0.22);
                ctx.fill();
                ctx.globalCompositeOperation = 'source-over';

            } else if (e.type === 'ring') {
                ctx.globalAlpha = e.life / 14;
                ctx.strokeStyle = e.color;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
                ctx.stroke();

            } else {
                // 音符 ♪（フィーバー中）
                ctx.globalAlpha = Math.min(1, e.life / 20);
                ctx.fillStyle = e.color;
                ctx.font = 'bold 18px "Impact", sans-serif';
                ctx.fillText(e.sym, e.x, e.y);
            }
            ctx.globalAlpha = 1;
        }
        ctx.restore();
    };

    // ---------- 5. 判定表示とコンボ演出（HUD本体は元のまま、その上に重ねる） ----------
    const originalDrawHUD = GameEngine.prototype.drawHUD;
    GameEngine.prototype.drawHUD = function (ctx) {
        // 元のHUDには判定文字とコンボを描かせず（一時的に無効化）、後から新演出で描く
        const combo = this.combo, ja = this.judgeAlpha;
        this.combo = 0;
        this.judgeAlpha = 0;
        try {
            originalDrawHUD.call(this, ctx);
        } finally {
            this.combo = combo;
            this.judgeAlpha = ja;
        }
        this.drawComboFX(ctx);
        this.drawJudgeFX(ctx);
    };

    GameEngine.prototype.drawComboFX = function (ctx) {
        const c = this.combo;
        if (c < 2) return;

        let main, glow;
        if (c >= 100) {
            const h = (Date.now() / 6) % 360;
            main = `hsl(${h}, 100%, 70%)`; glow = `hsl(${h}, 100%, 55%)`;
        } else if (c >= 50) { main = '#ffa8ee'; glow = '#ff2dd2'; }
        else if (c >= 25) { main = '#a6f7ff'; glow = '#00d4ff'; }
        else if (c >= 10) { main = '#ffe680'; glow = '#ffb300'; }
        else { main = '#ffffff'; glow = '#ffd700'; }

        const pulse = Math.max(0, this.comboPulse);
        const s = 1 + pulse * 0.28;
        const cx = 490, cy = 112;

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';

        // オーラ
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.22 + pulse * 0.3;
        const aura = ctx.createRadialGradient(cx, cy - 16, 4, cx, cy - 16, 75 + pulse * 30);
        aura.addColorStop(0, glow);
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(cx - 120, cy - 100, 240, 170);

        // 25コンボごとの広がるリング
        if (c % 25 === 0 && pulse > 0) {
            ctx.globalAlpha = pulse;
            ctx.strokeStyle = glow;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(cx, cy - 16, (1 - pulse) * 130 + 20, (1 - pulse) * 45 + 8, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;

        // 数字
        const fs = Math.floor(52 * s);
        ctx.font = `bold ${fs}px "Impact", sans-serif`;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.strokeText(`${c}`, cx, cy);
        ctx.shadowColor = glow;
        ctx.shadowBlur = 16 + pulse * 14;
        const ng = ctx.createLinearGradient(0, cy - fs * 0.8, 0, cy);
        ng.addColorStop(0, '#ffffff');
        ng.addColorStop(1, main);
        ctx.fillStyle = ng;
        ctx.fillText(`${c}`, cx, cy);
        ctx.shadowBlur = 0;

        // ラベル
        try { ctx.letterSpacing = '5px'; } catch (e) { }
        ctx.font = 'bold 13px "Arial Black", sans-serif';
        ctx.fillStyle = main;
        ctx.fillText('COMBO', cx, cy + 22);
        try { ctx.letterSpacing = '0px'; } catch (e) { }
        ctx.restore();
    };

    GameEngine.prototype.drawJudgeFX = function (ctx) {
        if (this.judgeAlpha <= 0.02) return;

        const elapsed = 1 - Math.min(1, this.judgeAlpha);        // 0 → 1
        const text = this.judgeText;
        const isPerfect = /PERFECT/.test(text);
        const alpha = Math.min(1, this.judgeAlpha * 1.6);
        const x = 490, y = 198 - elapsed * 10;
        const fs = Math.floor(32 * this.judgeScale);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // PERFECT は左右へ伸びる光の筋とキラメキを添える
        if (isPerfect) {
            ctx.globalCompositeOperation = 'lighter';
            const len = 70 + elapsed * 150;
            const lg = ctx.createLinearGradient(x - len, 0, x + len, 0);
            lg.addColorStop(0, 'rgba(255, 215, 0, 0)');
            lg.addColorStop(0.5, 'rgba(255, 245, 180, 0.9)');
            lg.addColorStop(1, 'rgba(255, 215, 0, 0)');
            ctx.fillStyle = lg;
            ctx.fillRect(x - len, y + fs * 0.62, len * 2, 2.5);
            ctx.fillStyle = '#fff3b0';
            star4(ctx, x - 118 - elapsed * 30, y - 4, 10 + 6 * (1 - elapsed), elapsed * 3);
            ctx.fill();
            star4(ctx, x + 118 + elapsed * 30, y - 4, 10 + 6 * (1 - elapsed), -elapsed * 3);
            ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
        }

        ctx.font = `bold ${fs}px "Impact", sans-serif`;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.strokeText(text, x, y);

        ctx.shadowColor = this.judgeColor;
        ctx.shadowBlur = isPerfect ? 22 : 14;
        const g = ctx.createLinearGradient(0, y - fs * 0.5, 0, y + fs * 0.5);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.55, this.judgeColor);
        g.addColorStop(1, this.judgeColor);
        ctx.fillStyle = g;
        ctx.fillText(text, x, y);
        ctx.shadowBlur = 0;

        // FAST / LATE
        if (this.judgeSub) {
            ctx.font = 'bold 15px "Arial Black", sans-serif';
            ctx.fillStyle = (this.judgeSub === 'FAST') ? '#7ec8ff' : (this.judgeSub === 'LATE' ? '#ffb070' : '#c0c0c0');
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
            ctx.lineWidth = 3;
            ctx.strokeText(this.judgeSub, x, y + fs * 0.75 + 6);
            ctx.fillText(this.judgeSub, x, y + fs * 0.75 + 6);
        }
        ctx.restore();
    };
})();
