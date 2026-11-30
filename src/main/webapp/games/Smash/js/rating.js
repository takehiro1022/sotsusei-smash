const rankedQueueRow = document.getElementById("ranked-queue-row");
const rankedQueueToggleBtn = document.getElementById("ranked-queue-toggle-btn");
const rankedQueueStatus = document.getElementById("ranked-queue-status");
const rankedRosterPreview = document.getElementById("ranked-roster-preview");

function loadPlayerRating() {
  const raw = Number(localStorage.getItem("smash_player_rating"));
  if (!Number.isFinite(raw) || raw < 100) return DEFAULT_RATING;
  return Math.floor(raw);
}

function loadPeakRating(currentRp) {
  const raw = Number(localStorage.getItem("smash_peak_rating"));
  const base = Number.isFinite(raw) && raw >= 100 ? Math.floor(raw) : DEFAULT_RATING;
  return Math.max(base, currentRp);
}

function loadPlayerStats() {
  try {
    const parsed = JSON.parse(localStorage.getItem("smash_player_stats") || "{}");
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

function loadUnlockedTitles() {
  try {
    const arr = JSON.parse(localStorage.getItem("smash_unlocked_titles") || "[\"rookie\"]");
    const valid = Array.isArray(arr) ? arr.filter(id => !!TITLE_CATALOG[id]) : [];
    if (!valid.includes("rookie")) valid.unshift("rookie");
    return valid;
  } catch (e) {
    return ["rookie"];
  }
}

let myRating = loadPlayerRating();
let myPeakRating = loadPeakRating(myRating);
let myStats = loadPlayerStats();
let unlockedTitles = loadUnlockedTitles();
let equippedTitle = localStorage.getItem("smash_equipped_title") || "rookie";
if (!unlockedTitles.includes(equippedTitle)) equippedTitle = "rookie";

let rankedQueueEntries = {};
let rankedRosterProfiles = {};
let isInRankedQueue = false;
let rankedQueuedSinceMs = 0;
let lastRankedOpponentRole = 0;
let activeRankedPair = null;

function saveRatingAndTitles() {
  myPeakRating = Math.max(myPeakRating, myRating);
  localStorage.setItem("smash_player_rating", String(myRating));
  localStorage.setItem("smash_peak_rating", String(myPeakRating));
  localStorage.setItem("smash_player_stats", JSON.stringify(myStats));
  localStorage.setItem("smash_unlocked_titles", JSON.stringify(unlockedTitles));
  localStorage.setItem("smash_equipped_title", equippedTitle);
  syncTitleUnlockConditions();
  rebuildTitleSelectOptions();
  updateRatingBadge();
}

function unlockTitleIfNeeded(titleId, newlyUnlockedList) {
  if (!TITLE_CATALOG[titleId]) return;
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
  if (!titleSelectEl) return;
  titleSelectEl.innerHTML = "";
  unlockedTitles.forEach(id => {
    const meta = getTitleMeta(id);
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = meta.label;
    titleSelectEl.appendChild(opt);
  });
  if (!unlockedTitles.includes(equippedTitle)) {
    equippedTitle = "rookie";
  }
  titleSelectEl.value = equippedTitle;
  syncTitleSelectStyle(titleSelectEl, equippedTitle);
}

function updateRatingBadge() {
  if (!ratingBadgeEl) return;
  ratingBadgeEl.textContent = `${myRating} RP`;
  ratingBadgeEl.title = `最高 ${myPeakRating} RP`;
  syncTitleSelectStyle(titleSelectEl, equippedTitle);
}

function getAllowedDiffForWaitMs(waitMs) {
  if (waitMs < 15000) return 100;
  if (waitMs < 30000) return 250;
  if (waitMs < 50000) return 500;
  return Infinity;
}

function updateRankedQueueUI() {
  if (!rankedQueueRow) return;
  const show = isRankedRoom() && !entryBlockedByHost && !isRoomFullBlocked;
  rankedQueueRow.classList.toggle("hidden", !show);
  if (!show) return;

  const entries = Object.values(rankedQueueEntries).filter(e => e && activeRoles.includes(e.role));
  const waitSec = isInRankedQueue && rankedQueuedSinceMs > 0
    ? Math.max(0, Math.floor((performance.now() - rankedQueuedSinceMs) / 1000))
    : 0;
  const allowedDiff = getAllowedDiffForWaitMs(waitSec * 1000);
  const diffLabel = Number.isFinite(allowedDiff) ? `±${allowedDiff}` : "無制限";

  if (rankedQueueToggleBtn) {
    rankedQueueToggleBtn.disabled = phase === "playing" || phase === "countdown" || myRole === 0;
    rankedQueueToggleBtn.classList.toggle("ready-active", isInRankedQueue);
    rankedQueueToggleBtn.classList.toggle("success", !isInRankedQueue);
    rankedQueueToggleBtn.textContent = isInRankedQueue ? "✖ 中止" : "🎯 マッチ開始";
  }

  if (rankedQueueStatus) {
    if (phase === "playing" && activeRankedPair) {
      const nA = getDisplayNameOfRole(activeRankedPair.a);
      const nB = getDisplayNameOfRole(activeRankedPair.b);
      rankedQueueStatus.textContent = `${nA} VS ${nB}`;
    } else {
      rankedQueueStatus.textContent = isInRankedQueue
        ? `探索中 ${waitSec}s (${diffLabel})・待機 ${entries.length}人`
        : `待機 ${entries.length}人（${activeRoles.length}/${MAX_RANKED_ROOM_PLAYERS}人）`;
    }
  }

  if (rankedRosterPreview) {
    const previews = activeRoles.slice(0, 6).map(r => {
      const nm = getDisplayNameOfRole(r);
      const rp = getRatingOfRole(r);
      return `${nm}(${rp})`;
    });
    rankedRosterPreview.textContent = previews.join("・");
  }
}

function attemptNearestRatingMatch() {
  if (!isRankedRoom() || phase === "playing" || phase === "countdown") return;
  if (!isInRankedQueue || myRole === 0) return;

  const nowMs = performance.now();
  const myWaitMs = rankedQueuedSinceMs > 0 ? Math.max(0, nowMs - rankedQueuedSinceMs) : 0;
  const myMaxDiff = getAllowedDiffForWaitMs(myWaitMs);

  const candidates = Object.values(rankedQueueEntries)
    .filter(e => e && e.role !== myRole && activeRoles.includes(e.role));

  if (candidates.length === 0) return;

  let bestCandidate = null;
  let bestScore = Infinity;

  for (const cand of candidates) {
    const candWaitMs = cand.queuedAt ? Math.max(0, nowMs - cand.queuedAt) : 0;
    const candMaxDiff = getAllowedDiffForWaitMs(candWaitMs);
    const effectiveMaxDiff = Math.max(myMaxDiff, candMaxDiff);
    const diff = Math.abs(myRating - (Number(cand.rating) || DEFAULT_RATING));
    if (diff > effectiveMaxDiff) continue;

    const repeatPenalty = (cand.role === lastRankedOpponentRole || cand.lastOpponentRole === myRole) ? 180 : 0;
    const score = diff + repeatPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestCandidate = cand;
    }
  }

  if (!bestCandidate) return;

  const stagePool = RANKED_STAGE_KEYS;
  const chosenStage = stagePool[Math.floor(Math.random() * stagePool.length)] || "battlefield";
  const pairObj = { a: myRole, b: bestCandidate.role, stageKey: chosenStage };

  isInRankedQueue = false;
  rankedQueuedSinceMs = 0;
  delete rankedQueueEntries[myRole];
  delete rankedQueueEntries[bestCandidate.role];
  lastRankedOpponentRole = bestCandidate.role;
  activeRankedPair = pairObj;

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: "ranked_matched",
      pair: pairObj,
      initiatorRole: myRole
    }));
  }

  startRankedPairMatch(pairObj);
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
  if (!isRankedRoom() || isSpectator || myRole === 0 || !info) return null;
  const pairRoles = getRankedMatchRoles();
  if (pairRoles.length === 2 && !pairRoles.includes(myRole)) return null;

  const oppRole = pairRoles.find(r => r !== myRole) || 0;
  const oppRp = oppRole ? getRatingOfRole(oppRole) : DEFAULT_RATING;
  const iWon = info.winnerRole === myRole;
  const delta = calcEloDelta(myRating, oppRp, iWon);
  const prevRating = myRating;
  const nextRating = Math.max(100, prevRating + delta);

  const me = (myRole >= 1 && myRole <= MAX_BATTLE_PLAYERS) ? players[myRole] : null;
  const opp = (oppRole >= 1 && oppRole <= MAX_BATTLE_PLAYERS) ? players[oppRole] : null;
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
  if (myRole > 0) {
    rankedRosterProfiles[myRole] = {
      role: myRole,
      name: sanitizePlayerName(myName, myRole),
      rating: myRating,
      title: equippedTitle
    };
  }
  sendProfileSync();

  const actualDelta = nextRating - prevRating;
  return { iWon, delta: actualDelta, rating: nextRating, peak: myPeakRating };
}
