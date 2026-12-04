const rankedQueueRow = document.getElementById("ranked-queue-row");
const rankedQueueToggleBtn = document.getElementById("ranked-queue-toggle-btn");
const rankedQueueStatus = document.getElementById("ranked-queue-status");
const rankedRosterPreview = document.getElementById("ranked-roster-preview");

function getRatingStorageSuffix() {
  return (typeof loggedInUsername === "string" && loggedInUsername.trim())
    ? `:${loggedInUsername.trim()}`
    : "";
}

function loadPlayerRating() {
  const baseRating = typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500;
  const suffix = getRatingStorageSuffix();
  const raw = Number(
    (suffix ? localStorage.getItem(`smash_player_rating${suffix}`) : null) ??
    localStorage.getItem("smash_player_rating")
  );
  if (!Number.isFinite(raw) || raw < 100) return baseRating;
  return Math.floor(raw);
}

function loadPeakRating(currentRp) {
  const baseRating = typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500;
  const suffix = getRatingStorageSuffix();
  const raw = Number(
    (suffix ? localStorage.getItem(`smash_peak_rating${suffix}`) : null) ??
    localStorage.getItem("smash_peak_rating")
  );
  const base = Number.isFinite(raw) && raw >= 100 ? Math.floor(raw) : baseRating;
  return Math.max(base, currentRp);
}

function loadPlayerStats() {
  try {
    const suffix = getRatingStorageSuffix();
    const raw = (suffix ? localStorage.getItem(`smash_player_stats${suffix}`) : null) ??
      localStorage.getItem("smash_player_stats") ??
      "{}";
    const parsed = JSON.parse(raw);
    return {
      wins: Math.max(0, Number(parsed.wins) || 0),
      losses: Math.max(0, Number(parsed.losses) || 0),
      streak: Math.max(0, Number(parsed.streak) || 0),
      matches: Math.max(0, Number(parsed.matches) || 0)
    };
  } catch (e) {
    return { wins: 0, losses: 0, streak: 0, matches: 0 };
  }
}

function isValidTitleId(titleId) {
  return Boolean(typeof TITLE_CATALOG !== "undefined" && TITLE_CATALOG && TITLE_CATALOG[titleId]);
}

function loadUnlockedTitles() {
  try {
    const suffix = getRatingStorageSuffix();
    const raw = (suffix ? localStorage.getItem(`smash_unlocked_titles${suffix}`) : null) ??
      localStorage.getItem("smash_unlocked_titles") ??
      '["rookie"]';
    const arr = JSON.parse(raw);
    const valid = Array.isArray(arr) ? arr.filter(id => isValidTitleId(id)) : [];
    if (!valid.includes("rookie")) valid.unshift("rookie");
    return valid;
  } catch (e) {
    return ["rookie"];
  }
}

var myRating = loadPlayerRating();
var myPeakRating = loadPeakRating(myRating);
var myStats = loadPlayerStats();
var unlockedTitles = loadUnlockedTitles();
var equippedTitle = localStorage.getItem("smash_equipped_title") || "rookie";
if (!unlockedTitles.includes(equippedTitle)) equippedTitle = "rookie";

var rankedQueueEntries = {};
var rankedRosterProfiles = {};
var isInRankedQueue = false;
var rankedQueuedSinceMs = 0;
var lastRankedOpponentRole = 0;
var activeRankedPair = null;
var activeRankedMatchId = "";

function loadSavedRatingState() {
  myRating = loadPlayerRating();
  myPeakRating = loadPeakRating(myRating);
  myStats = loadPlayerStats();
  unlockedTitles = loadUnlockedTitles();
  const suffix = getRatingStorageSuffix();
  equippedTitle = (suffix ? localStorage.getItem(`smash_equipped_title${suffix}`) : null) ||
    localStorage.getItem("smash_equipped_title") ||
    "rookie";
  if (!unlockedTitles.includes(equippedTitle)) equippedTitle = "rookie";
  syncTitleUnlockConditions();
  rebuildTitleSelectOptions();
  updateRatingBadge();
}

function persistRatingStateOnly() {
  myPeakRating = Math.max(myPeakRating, myRating);
  const suffix = getRatingStorageSuffix();
  if (suffix) {
    localStorage.setItem(`smash_player_rating${suffix}`, String(myRating));
    localStorage.setItem(`smash_peak_rating${suffix}`, String(myPeakRating));
    localStorage.setItem(`smash_player_stats${suffix}`, JSON.stringify(myStats));
    localStorage.setItem(`smash_unlocked_titles${suffix}`, JSON.stringify(unlockedTitles));
    localStorage.setItem(`smash_equipped_title${suffix}`, equippedTitle);
  }
  localStorage.setItem("smash_player_rating", String(myRating));
  localStorage.setItem("smash_peak_rating", String(myPeakRating));
  localStorage.setItem("smash_player_stats", JSON.stringify(myStats));
  localStorage.setItem("smash_unlocked_titles", JSON.stringify(unlockedTitles));
  localStorage.setItem("smash_equipped_title", equippedTitle);
  rebuildTitleSelectOptions();
  updateRatingBadge();
}

function saveRatingAndTitles() {
  myPeakRating = Math.max(myPeakRating, myRating);
  syncTitleUnlockConditions();
  persistRatingStateOnly();
}

function syncRatingFromServerProfile(meData) {
  if (!meData || typeof meData !== "object") return;
  const serverRp = Number(meData.rating);
  const serverPeak = Number(meData.peakRating);
  const serverWins = Number(meData.wins);
  const serverLosses = Number(meData.losses);

  if (Number.isFinite(serverRp) && serverRp >= 100) {
    myRating = Math.floor(serverRp);
  }
  if (Number.isFinite(serverPeak) && serverPeak >= 100) {
    myPeakRating = Math.max(Math.floor(serverPeak), myRating);
  } else {
    myPeakRating = Math.max(myPeakRating, myRating);
  }
  if (Number.isFinite(serverWins) && serverWins >= 0 && Number.isFinite(serverLosses) && serverLosses >= 0) {
    myStats.wins = Math.floor(serverWins);
    myStats.losses = Math.floor(serverLosses);
    myStats.matches = Math.max(myStats.matches || 0, myStats.wins + myStats.losses);
  }
  persistRatingStateOnly();
  if (typeof syncMyRankedProfile === "function") {
    syncMyRankedProfile();
  }
}

function unlockTitleIfNeeded(titleId, newlyUnlockedList) {
  if (!isValidTitleId(titleId)) return;
  if (!unlockedTitles.includes(titleId)) {
    unlockedTitles.push(titleId);
    if (newlyUnlockedList) newlyUnlockedList.push(titleId);
  }
}

function syncTitleUnlockConditions() {
  const newly = [];
  if (myStats.wins >= 1) unlockTitleIfNeeded("first_win", newly);
  if (myStats.streak >= 3) unlockTitleIfNeeded("streak_3", newly);
  if (myStats.streak >= 5) unlockTitleIfNeeded("streak_5", newly);
  if (myRating >= 1550 || myPeakRating >= 1550) unlockTitleIfNeeded("rp_1550", newly);
  if (myRating >= 1600 || myPeakRating >= 1600) unlockTitleIfNeeded("rp_1600", newly);
  if (myRating >= 1700 || myPeakRating >= 1700) unlockTitleIfNeeded("rp_1700", newly);
  if (myRating >= 1800 || myPeakRating >= 1800) unlockTitleIfNeeded("rp_1800", newly);
  if (myPeakRating >= 1650) unlockTitleIfNeeded("peak_breaker", newly);
  if (myStats.wins >= 10) unlockTitleIfNeeded("veteran_10w", newly);
  if (myStats.matches >= 20) unlockTitleIfNeeded("veteran_20m", newly);
  if (newly.length > 0) {
    equippedTitle = newly[newly.length - 1];
    localStorage.setItem("smash_unlocked_titles", JSON.stringify(unlockedTitles));
    localStorage.setItem("smash_equipped_title", equippedTitle);
  }
}

function rebuildTitleSelectOptions() {
  if (typeof titleSelectEl === "undefined" || !titleSelectEl) return;
  titleSelectEl.innerHTML = "";
  unlockedTitles.forEach(id => {
    const meta = typeof getTitleMeta === "function"
      ? getTitleMeta(id)
      : { label: id };
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = meta.label;
    titleSelectEl.appendChild(opt);
  });
  if (!unlockedTitles.includes(equippedTitle)) {
    equippedTitle = "rookie";
  }
  titleSelectEl.value = equippedTitle;
  if (typeof syncTitleSelectStyle === "function") {
    syncTitleSelectStyle(titleSelectEl, equippedTitle);
  }
}

function getRankTierLabel(rating) {
  const r = Number(rating) || (typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500);
  if (r >= 2000) return "レジェンド";
  if (r >= 1800) return "マスター";
  if (r >= 1650) return "ダイヤ";
  if (r >= 1550) return "プラチナ";
  if (r >= 1450) return "ゴールド";
  return "シルバー";
}

function updateRatingBadge() {
  if (typeof ratingBadgeEl === "undefined" || !ratingBadgeEl) return;
  const tier = getRankTierLabel(myRating);
  ratingBadgeEl.textContent = `${myRating} RP (${tier})`;
  ratingBadgeEl.title = `最高 ${myPeakRating} RP / ${myStats.wins || 0}勝${myStats.losses || 0}敗`;
  if (typeof titleSelectEl !== "undefined" && titleSelectEl && typeof syncTitleSelectStyle === "function") {
    syncTitleSelectStyle(titleSelectEl, equippedTitle);
  }
}

function getAllowedDiffForWaitMs(waitMs) {
  if (waitMs < 15000) return 100;
  if (waitMs < 30000) return 250;
  if (waitMs < 50000) return 500;
  return Infinity;
}

function broadcastRankedQueueState() {
  if (typeof isRankedRoom !== "function" || !isRankedRoom()) return;
  if (typeof ws === "undefined" || !ws || ws.readyState !== WebSocket.OPEN) return;
  if (typeof myRole === "undefined" || myRole <= 0) return;

  const myEntry = isInRankedQueue
    ? {
      role: myRole,
      name: typeof sanitizePlayerName === "function" ? sanitizePlayerName(myName, myRole) : (myName || `Player${myRole}`),
      rating: myRating,
      title: equippedTitle,
      queuedAt: rankedQueuedSinceMs || performance.now(),
      lastOpponentRole: lastRankedOpponentRole || 0
    }
    : null;

  const payload = {
    type: "ranked_queue",
    active: Boolean(isInRankedQueue),
    entry: myEntry || { role: myRole }
  };

  if (typeof safeWsSend === "function") {
    safeWsSend(payload);
  } else {
    try {
      ws.send(JSON.stringify(payload));
    } catch (_) { }
  }
}

function syncMyRankedProfile() {
  if (typeof myRole === "undefined" || myRole <= 0) return;
  rankedRosterProfiles[myRole] = {
    role: myRole,
    name: typeof sanitizePlayerName === "function" ? sanitizePlayerName(myName, myRole) : (myName || `Player${myRole}`),
    rating: myRating,
    title: equippedTitle
  };
  if (typeof sendProfileSync === "function") {
    sendProfileSync();
  }
  if (typeof isRankedRoom === "function" && isRankedRoom() && isInRankedQueue) {
    broadcastRankedQueueState();
  }
}

function updateRankedQueueUI() {
  if (!rankedQueueRow) return;
  const activeSession = (typeof hasEnteredLobby === "undefined" || hasEnteredLobby)
    && (typeof loggedInUsername === "undefined" || Boolean(loggedInUsername));
  const show = activeSession
    && typeof isRankedRoom === "function"
    && isRankedRoom()
    && (typeof entryBlockedByHost === "undefined" || !entryBlockedByHost)
    && (typeof isRoomFullBlocked === "undefined" || !isRoomFullBlocked);
  rankedQueueRow.classList.toggle("hidden", !show);
  if (!show) return;

  const rolesList = typeof activeRoles !== "undefined" && Array.isArray(activeRoles) ? activeRoles : [];
  const entries = Object.values(rankedQueueEntries).filter(
    e => e && rolesList.includes(Number(e.role))
  );
  const waitSec = isInRankedQueue && rankedQueuedSinceMs > 0
    ? Math.max(0, Math.floor((performance.now() - rankedQueuedSinceMs) / 1000))
    : 0;
  const allowedDiff = getAllowedDiffForWaitMs(waitSec * 1000);
  const diffLabel = Number.isFinite(allowedDiff) ? `±${allowedDiff}` : "無制限";
  const maxRanked = typeof MAX_RANKED_ROOM_PLAYERS !== "undefined" ? MAX_RANKED_ROOM_PLAYERS : 20;
  const curPhase = typeof phase !== "undefined" ? phase : "map_select";
  const curRole = typeof myRole !== "undefined" ? myRole : 0;

  if (rankedQueueToggleBtn) {
    rankedQueueToggleBtn.disabled = curPhase === "playing" || curPhase === "countdown" || curRole <= 0;
    rankedQueueToggleBtn.classList.toggle("ready-active", isInRankedQueue);
    rankedQueueToggleBtn.classList.toggle("success", !isInRankedQueue);
    rankedQueueToggleBtn.textContent = isInRankedQueue ? "✖ 中止" : "🎯 マッチ開始";
  }

  if (rankedQueueStatus) {
    if ((curPhase === "playing" || curPhase === "countdown") && activeRankedPair) {
      const nA = typeof getDisplayNameOfRole === "function" ? getDisplayNameOfRole(activeRankedPair.a) : `Player${activeRankedPair.a}`;
      const nB = typeof getDisplayNameOfRole === "function" ? getDisplayNameOfRole(activeRankedPair.b) : `Player${activeRankedPair.b}`;
      rankedQueueStatus.textContent = `${nA} VS ${nB}`;
    } else {
      rankedQueueStatus.textContent = isInRankedQueue
        ? `探索中 ${waitSec}s (${diffLabel})・待機 ${entries.length}人`
        : `待機 ${entries.length}人（${rolesList.length}/${maxRanked}人）`;
    }
  }

  if (rankedRosterPreview) {
    const previews = rolesList.slice(0, 6).map(r => {
      const nm = typeof getDisplayNameOfRole === "function" ? getDisplayNameOfRole(r) : `Player${r}`;
      const rp = typeof getRatingOfRole === "function" ? getRatingOfRole(r) : myRating;
      return `${nm}(${rp})`;
    });
    rankedRosterPreview.textContent = previews.join("・");
  }
}

function attemptNearestRatingMatch() {
  // サーバー側(SmashSocket)が接続中の場合はサーバーが matchId 付きでマッチングを確定する
  if (typeof ws !== "undefined" && ws && ws.readyState === WebSocket.OPEN) return;
  if (typeof isRankedRoom !== "function" || !isRankedRoom()) return;
  const curPhase = typeof phase !== "undefined" ? phase : "map_select";
  if (curPhase === "playing" || curPhase === "countdown") return;
  if (!isInRankedQueue || typeof myRole === "undefined" || myRole <= 0 || activeRankedPair) return;

  const baseRating = typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500;
  const rolesList = typeof activeRoles !== "undefined" && Array.isArray(activeRoles) ? activeRoles : [];
  const nowMs = performance.now();
  const myWaitMs = rankedQueuedSinceMs > 0 ? Math.max(0, nowMs - rankedQueuedSinceMs) : 0;
  const myMaxDiff = getAllowedDiffForWaitMs(myWaitMs);

  const candidates = Object.values(rankedQueueEntries)
    .filter(e => {
      const r = Number(e && e.role);
      return r > 0 && r !== myRole && rolesList.includes(r);
    });

  if (candidates.length === 0) return;

  let bestCandidate = null;
  let bestScore = Infinity;

  for (const cand of candidates) {
    const candWaitMs = cand.queuedAt ? Math.max(0, nowMs - cand.queuedAt) : 0;
    const candMaxDiff = getAllowedDiffForWaitMs(candWaitMs);
    const effectiveMaxDiff = Math.max(myMaxDiff, candMaxDiff);
    const diff = Math.abs(myRating - (Number(cand.rating) || baseRating));
    if (diff > effectiveMaxDiff) continue;

    const candRole = Number(cand.role);
    const repeatPenalty = (candRole === lastRankedOpponentRole || Number(cand.lastOpponentRole) === myRole) ? 180 : 0;
    const score = diff + repeatPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestCandidate = cand;
    }
  }

  if (!bestCandidate) return;

  const oppRole = Number(bestCandidate.role);
  const stagePool = (typeof RANKED_STAGE_KEYS !== "undefined" && Array.isArray(RANKED_STAGE_KEYS) && RANKED_STAGE_KEYS.length > 0)
    ? RANKED_STAGE_KEYS
    : ["battlefield"];
  const chosenStage = stagePool[Math.floor(Math.random() * stagePool.length)] || "battlefield";
  const pairObj = { a: myRole, b: oppRole, stageKey: chosenStage };

  isInRankedQueue = false;
  rankedQueuedSinceMs = 0;
  delete rankedQueueEntries[myRole];
  delete rankedQueueEntries[oppRole];
  lastRankedOpponentRole = oppRole;
  activeRankedPair = pairObj;

  const matchedPayload = {
    type: "ranked_matched",
    pair: pairObj,
    initiatorRole: myRole
  };

  if (typeof safeWsSend === "function") {
    safeWsSend(matchedPayload);
  } else if (typeof ws !== "undefined" && ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(matchedPayload));
    } catch (_) { }
  }

  if (typeof startRankedPairMatch === "function") {
    startRankedPairMatch(pairObj);
  }
}

function calcEloDelta(myRp, oppRp, iWon) {
  const expected = 1 / (1 + Math.pow(10, (oppRp - myRp) / 400));
  const score = iWon ? 1 : 0;
  const kFactor = 32;
  const raw = Math.round(kFactor * (score - expected));
  if (iWon) return Math.max(6, raw);
  return Math.min(-6, raw);
}

function applyRankedResultDelta(info) {
  if (typeof isRankedRoom !== "function" || !isRankedRoom()) return null;
  if ((typeof isSpectator !== "undefined" && isSpectator) || typeof myRole === "undefined" || myRole <= 0 || !info) {
    return null;
  }
  const pairRoles = typeof getRankedMatchRoles === "function" ? getRankedMatchRoles() : [];
  if (pairRoles.length === 2 && !pairRoles.includes(myRole)) return null;

  const baseRating = typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500;
  const oppRole = pairRoles.find(r => r !== myRole) || 0;
  const oppRp = oppRole && typeof getRatingOfRole === "function" ? getRatingOfRole(oppRole) : baseRating;
  const iWon = Number(info.winnerRole) === myRole;
  const delta = calcEloDelta(myRating, oppRp, iWon);
  const prevRating = myRating;
  const nextRating = Math.max(100, prevRating + delta);

  const me = (typeof players !== "undefined" && players && myRole >= 1) ? players[myRole] : null;
  const opp = (typeof players !== "undefined" && players && oppRole >= 1) ? players[oppRole] : null;
  const myMaxPercent = me ? (me.percent || 0) : 0;
  const oppRemainingStocks = opp ? (opp.stocks || 0) : 0;

  myStats.matches += 1;
  if (iWon) {
    myStats.wins += 1;
    myStats.streak += 1;
    if (myMaxPercent >= 100) unlockTitleIfNeeded("comeback");
    if (oppRemainingStocks <= 1) unlockTitleIfNeeded("close_match");
  } else {
    myStats.losses += 1;
    myStats.streak = 0;
  }

  myRating = nextRating;
  saveRatingAndTitles();
  syncMyRankedProfile();

  if (!isPracticeMode && typeof ws !== "undefined" && ws && ws.readyState === WebSocket.OPEN) {
    const myDisplayName = typeof getDisplayNameOfRole === "function"
      ? getDisplayNameOfRole(myRole)
      : (myName || `Player${myRole}`);
    const oppDisplayName = oppRole && typeof getDisplayNameOfRole === "function"
      ? getDisplayNameOfRole(oppRole)
      : `Player${oppRole || 2}`;
    const matchId = (typeof activeRankedMatchId === "string" && activeRankedMatchId)
      ? activeRankedMatchId
      : (activeRankedPair
        ? `${activeRankedPair.a}-${activeRankedPair.b}-${typeof matchStartedAt !== "undefined" ? matchStartedAt : Date.now()}`
        : `${myRole}-${Date.now()}`);

    const rankedPayload = {
      type: "ranked_result",
      roomId: "__ranked_room__",
      matchId,
      winnerRole: Number(info.winnerRole),
      loserRole: oppRole || (Number(info.winnerRole) === 1 ? 2 : 1),
      winnerName: iWon ? myDisplayName : oppDisplayName,
      loserName: iWon ? oppDisplayName : myDisplayName
    };
    if (typeof safeWsSend === "function") {
      safeWsSend(rankedPayload);
    } else {
      try {
        ws.send(JSON.stringify(rankedPayload));
      } catch (_) { }
    }
  }

  const actualDelta = nextRating - prevRating;
  return { iWon, delta: actualDelta, rating: nextRating, peak: myPeakRating };
}

function getRankingApiUrl() {
  if (typeof getAuthApiUrl === "function") {
    return getAuthApiUrl().replace(/\/api\/auth\/?$/, "/api/ranking");
  }
  const parts = (location.pathname || "/").split("/").filter(Boolean);
  const contextRoot = parts.length > 0 ? `/${parts[0]}` : "";
  return `${contextRoot}/api/ranking`;
}

function escapeRankingHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildFallbackRankingData() {
  const defaultRating = typeof DEFAULT_RATING !== "undefined" ? DEFAULT_RATING : 1500;
  const currentName = (typeof loggedInUsername !== "undefined" && loggedInUsername)
    ? loggedInUsername
    : ((typeof myName !== "undefined" && myName) ? myName : "Player");
  const wins = myStats ? (myStats.wins || 0) : 0;
  const losses = myStats ? (myStats.losses || 0) : 0;
  const total = wins + losses;
  const winRate = total > 0 ? Math.round((wins * 1000) / total) / 10 : 0.0;

  const me = {
    playerName: currentName,
    rating: myRating || defaultRating,
    peakRating: myPeakRating || defaultRating,
    wins,
    losses,
    winRate
  };

  const mapByName = new Map();
  if (typeof rankedRosterProfiles !== "undefined" && rankedRosterProfiles) {
    Object.values(rankedRosterProfiles).forEach(prof => {
      if (!prof || !prof.name) return;
      mapByName.set(prof.name, {
        playerName: prof.name,
        rating: Number(prof.rating) || defaultRating,
        peakRating: Number(prof.rating) || defaultRating,
        wins: 0,
        losses: 0,
        winRate: 0.0
      });
    });
  }
  mapByName.set(me.playerName, me);

  const sorted = [...mapByName.values()]
    .sort((a, b) => b.rating - a.rating || b.wins - a.wins)
    .map((item, idx) => Object.assign({ rank: idx + 1 }, item));

  return {
    ok: true,
    ranking: sorted,
    me,
    isFallback: true
  };
}

async function fetchAndRenderRanking(limit = 20, syncLocalFromServer = true) {
  const contentEl = document.getElementById("ranking-content");
  if (!contentEl) return;
  contentEl.innerHTML = `<div class="ranking-empty">ランキングを読み込み中...</div>`;

  let data = null;
  try {
    const res = await fetch(`${getRankingApiUrl()}?limit=${encodeURIComponent(limit)}`, {
      credentials: "include"
    });
    if (res.ok) {
      data = await res.json();
    }
  } catch (_) {
    data = null;
  }

  if (!data || !data.ok) {
    data = buildFallbackRankingData();
  } else if (syncLocalFromServer && data.me && typeof loggedInUsername !== "undefined" && loggedInUsername) {
    syncRatingFromServerProfile(data.me);
  }

  const me = data.me;
  const meHtml = me
    ? `<div class="ranking-me-box">
         <div>
           <strong>${escapeRankingHtml(me.playerName)}</strong>
           <span style="color:#cbd5e1;margin-left:8px;">${me.wins}勝 ${me.losses}敗（勝率 ${Number(me.winRate || 0).toFixed(1)}%）</span>
         </div>
         <div class="ranking-me-rp">${me.rating} RP <span style="font-size:12px;color:#cbd5e1;">/ 最高 ${me.peakRating} RP</span></div>
       </div>`
    : `<div class="ranking-me-box">
         <span style="color:#cbd5e1;">ログインすると自分のレートと戦績がDBに紐づいて表示されます。</span>
       </div>`;

  const rows = Array.isArray(data.ranking) ? data.ranking : [];
  const rowsHtml = rows.length > 0
    ? rows.map(row => {
      const rankNum = Number(row.rank) || 0;
      const cls = rankNum >= 1 && rankNum <= 3 ? ` class="rank-${rankNum}"` : "";
      const rateText = Number(row.winRate || 0).toFixed(1);
      return `
          <tr${cls}>
            <td>#${rankNum}</td>
            <td>${escapeRankingHtml(row.playerName)}</td>
            <td><strong>${row.rating} RP</strong></td>
            <td>${row.peakRating} RP</td>
            <td>${row.wins}勝 ${row.losses}敗</td>
            <td>${rateText}%</td>
          </tr>
        `;
    }).join("")
    : `<tr><td colspan="6" class="ranking-empty">まだランキングデータがありません。</td></tr>`;

  const noteHtml = data.isFallback
    ? `<div style="font-size:11px;color:#94a3b8;text-align:right;">※ 現在のローカル・セッション情報を表示中</div>`
    : "";

  contentEl.innerHTML = `
    ${meHtml}
    <table class="ranking-table">
      <thead>
        <tr>
          <th>順位</th>
          <th>プレイヤー</th>
          <th>レート</th>
          <th>最高</th>
          <th>戦績</th>
          <th>勝率</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    ${noteHtml}
  `;
}

function bindRankingUiEvents() {
  const modal = document.getElementById("ranking-modal");
  const openBtn = document.getElementById("open-ranking-btn");
  const closeBtn = document.getElementById("close-ranking-btn");
  const refreshBtn = document.getElementById("refresh-ranking-btn");

  if (!modal) return;

  const openModal = () => {
    modal.classList.remove("hidden");
    fetchAndRenderRanking(20, true);
  };

  const closeModal = () => {
    modal.classList.add("hidden");
  };

  if (openBtn) openBtn.addEventListener("click", openModal);
  if (closeBtn) closeBtn.addEventListener("click", closeModal);
  if (refreshBtn) refreshBtn.addEventListener("click", () => fetchAndRenderRanking(20, true));

  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindRankingUiEvents);
} else {
  bindRankingUiEvents();
}