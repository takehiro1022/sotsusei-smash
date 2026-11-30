function spawnHitSpark(x, y, color = "#fde047", count = 8) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const speed = 1.5 + Math.random() * 2.8;
    hitSparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.8,
      life: 14 + Math.random() * 8,
      maxLife: 22,
      color,
      size: 2.5 + Math.random() * 2.5
    });
  }
}

function updateHitSparks(dtScale) {
  for (let i = hitSparks.length - 1; i >= 0; i--) {
    const sp = hitSparks[i];
    sp.x += sp.vx * dtScale;
    sp.y += sp.vy * dtScale;
    sp.vy += 0.12 * dtScale;
    sp.life -= dtScale;
    if (sp.life <= 0) hitSparks.splice(i, 1);
  }
}

function drawHitSparks() {
  if (!ctx) return;
  for (const sp of hitSparks) {
    const alpha = Math.max(0, sp.life / sp.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = sp.color;
    ctx.shadowColor = sp.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.size * alpha, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayerEntity(p, nowMs = performance.now()) {
  if (!ctx || !p || !p.active || (phase === "playing" && (p.stocks || 0) <= 0)) return;
  const displayColor = getColorOfRole(p.role);
  const displayName = getDisplayNameOfRole(p.role);
  const isInvincible = (p.invincibleTimer || 0) > 0;
  const isHammerCrit = p.charKey === "hammer" && isHammerCritState(p, nowMs);
  const isHammerAbsCrit = p.charKey === "hammer" && isHammerAbsoluteCritMode(p, nowMs);
  const hammerRemSec = p.charKey === "hammer" ? getHammerRemainingAbsSec(p, nowMs) : 0;

  ctx.save();
  if (isInvincible) {
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(nowMs * 0.03);
  }
  ctx.fillStyle = p.frozen ? "#7dd3fc" : displayColor;
  ctx.shadowColor = displayColor;
  ctx.shadowBlur = (isHammerCrit || isInvincible) ? 16 : 8;
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(p.x, p.y, p.w, p.h, 8);
  } else {
    ctx.rect(p.x, p.y, p.w, p.h);
  }
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = isHammerAbsCrit ? "#fde047" : (isHammerCrit ? "#fb923c" : (isInvincible ? "#fef08a" : "#ffffff"));
  ctx.lineWidth = (isHammerCrit || isInvincible) ? 3 : 2;
  ctx.stroke();

  const eyeX = p.facing === 1 ? p.x + p.w - 11 : p.x + 6;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(eyeX, p.y + 11, 5, 6);

  if (p.shielding && !p.burnedOut) {
    ctx.strokeStyle = "#38bdf8";
    ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x + p.w * 0.5, p.y + p.h * 0.5, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (p.smashPendingStop && !p.smashCharging) {
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("停止待ち...", p.x + p.w * 0.5, p.y - 24);
    ctx.textAlign = "left";
  }

  if (p.smashCharging) {
    const ratio = Math.min(1, p.smashChargeRatio || 0);
    const barW = 44;
    const bx = p.x + p.w * 0.5 - barW * 0.5;
    const by = p.y - 16;
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(bx, by, barW, 6);
    ctx.fillStyle = ratio >= 0.85 ? "#fde047" : "#fb923c";
    ctx.fillRect(bx, by, barW * ratio, 6);
  }

  const hb = typeof getMeleeHitbox === "function" ? getMeleeHitbox(p, nowMs) : null;
  if (hb) {
    ctx.fillStyle = hb.isSmash
      ? (isHammerCrit ? "rgba(253, 224, 71, 0.52)" : "rgba(251, 146, 60, 0.42)")
      : "rgba(255, 255, 255, 0.34)";
    ctx.strokeStyle = hb.isSmash ? "#fde047" : "#ffffff";
    ctx.lineWidth = 2;
    ctx.fillRect(hb.x, hb.y, hb.w, hb.h);
    ctx.strokeRect(hb.x, hb.y, hb.w, hb.h);
  }

  const badgeParts = [displayName];
  if (p.charKey === "enhancer" && (p.enhanceLevel || 0) > 0) {
    badgeParts.push(`強化Lv.${p.enhanceLevel}`);
  }
  if (p.charKey === "hammer") {
    if (isHammerAbsCrit) badgeParts.push(`会心絶対 ${hammerRemSec.toFixed(1)}s`);
    else if (isHammerCrit) badgeParts.push("会心準備(超過)");
    else badgeParts.push(`会心${p.hammerCharge || 0}/120`);
  }
  if (isInvincible) {
    badgeParts.push(`無敵 ${Math.ceil((p.invincibleTimer || 0) / 60)}s`);
  }

  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(badgeParts.join("・"), p.x + p.w * 0.5, p.y - 22);
  ctx.textAlign = "left";
  ctx.restore();
}

function drawCloneEntity(cl, nowMs = performance.now()) {
  if (!ctx || !cl || !cl.active) return;
  const ownerColor = getColorOfRole(cl.ownerRole);
  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = ownerColor;
  ctx.strokeStyle = "#99f6e4";
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(cl.x, cl.y, cl.w, cl.h, 7);
  } else {
    ctx.rect(cl.x, cl.y, cl.w, cl.h);
  }
  ctx.fill();
  ctx.stroke();

  ctx.font = "bold 10px sans-serif";
  ctx.fillStyle = "#99f6e4";
  ctx.textAlign = "center";
  ctx.fillText(`分身(${cl.percent || 0}%)`, cl.x + cl.w * 0.5, cl.y - 8);
  ctx.textAlign = "left";
  ctx.restore();
}

function drawProjectilesAndBeams() {
  if (!ctx) return;
  for (const pr of projectiles) {
    ctx.save();
    ctx.fillStyle = pr.color || "#c084fc";
    ctx.shadowColor = pr.color || "#c084fc";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(pr.x, pr.y, pr.w, pr.h, 5);
    } else {
      ctx.rect(pr.x, pr.y, pr.w, pr.h);
    }
    ctx.fill();
    ctx.restore();
  }

  for (const bm of beams) {
    const clipped = typeof getClippedBeamRect === "function" ? getClippedBeamRect(bm) : bm;
    const alpha = Math.max(0.15, bm.life / (bm.maxLife || 16));
    const info = (typeof MAGIC_INFO !== "undefined" && MAGIC_INFO) ? MAGIC_INFO[bm.mode] : null;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (bm.mode === "heal") {
      ctx.strokeStyle = "#4ade80";
      ctx.fillStyle = "rgba(74, 222, 128, 0.24)";
      ctx.lineWidth = 3;
      ctx.strokeRect(bm.x, bm.y, bm.w, bm.h);
      ctx.fillRect(bm.x, bm.y, bm.w, bm.h);
    } else if (bm.mode === "mage_laser") {
      ctx.fillStyle = "#e879f9";
      ctx.shadowColor = "#c084fc";
      ctx.shadowBlur = 12;
      ctx.fillRect(clipped.x, clipped.y, clipped.w, clipped.h);
    } else if (bm.mode === "ult_beam") {
      ctx.fillStyle = bm.color || "#c084fc";
      ctx.shadowColor = bm.color || "#c084fc";
      ctx.shadowBlur = 20;
      ctx.fillRect(clipped.x, clipped.y, clipped.w, clipped.h);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect(clipped.x, clipped.y, clipped.w, clipped.h);
    } else {
      ctx.fillStyle = (info && info.beamColor) || "rgba(249, 115, 22, 0.75)";
      ctx.fillRect(clipped.x, clipped.y, clipped.w, clipped.h);
    }
    ctx.restore();
  }

  for (const rg of ringEffects) {
    const progress = 1 - Math.max(0, rg.life / (rg.maxLife || 24));
    const curRadius = Math.max(12, rg.maxRadius * progress);
    const alpha = Math.max(0.12, rg.life / (rg.maxLife || 24));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(rg.cx, rg.cy, curRadius, 0, Math.PI * 2);
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.font = "bold 13px sans-serif";
    ctx.fillStyle = "#fde047";
    ctx.textAlign = "center";
    ctx.fillText(`マダンテ (${rg.spentMp || 0}MP)`, rg.cx, rg.cy - curRadius - 8);
    ctx.textAlign = "left";
    ctx.restore();
  }
}

function drawHudCards() {
  if (!ctx || !canvas) return;
  const rolesToShow = getParticipantRoles();
  if (rolesToShow.length === 0) return;

  const cardW = 225;
  const cardH = 74;
  const gap = 14;
  const totalW = rolesToShow.length * cardW + Math.max(0, rolesToShow.length - 1) * gap;
  const startX = Math.max(16, (canvas.width - totalW) * 0.5);
  const y = canvas.height - cardH - 12;
  const maxMp = typeof MAX_MP !== "undefined" ? MAX_MP : 100;
  const maxUlt = typeof ULTIMATE_MAX_GAUGE !== "undefined" ? ULTIMATE_MAX_GAUGE : 500;

  rolesToShow.forEach((r, idx) => {
    const p = players[r];
    if (!p) return;
    const x = startX + idx * (cardW + gap);
    const spec = (typeof CHAR_SPECS !== "undefined" && CHAR_SPECS[p.charKey]) ? CHAR_SPECS[p.charKey] : { shortName: "格闘" };
    const color = getColorOfRole(r);
    const name = getDisplayNameOfRole(r);
    const stocks = Math.max(0, Number(p.stocks) || 0);
    const pct = Math.max(0, Math.floor(p.percent || 0));

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, cardW, cardH, 10);
    } else {
      ctx.rect(x, y, cardW, cardH);
    }
    ctx.fill();
    ctx.stroke();

    ctx.font = "bold 12px sans-serif";
    ctx.fillStyle = color;
    ctx.fillText(`${name} (${spec.shortName})`, x + 10, y + 18);

    ctx.fillStyle = "#fbbf24";
    ctx.textAlign = "right";
    ctx.fillText(stocks > 0 ? "★".repeat(stocks) : "OUT", x + cardW - 10, y + 18);
    ctx.textAlign = "left";

    ctx.font = "bold 24px sans-serif";
    ctx.fillStyle = pct >= 120 ? "#fb7185" : (pct >= 70 ? "#fbbf24" : "#f8fafc");
    ctx.fillText(`${pct}%`, x + 10, y + 48);

    const subX = x + 92;
    const subY = y + 32;
    const subW = cardW - 104;
    ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
    ctx.fillRect(subX, subY, subW, 7);
    if (p.charKey === "elementalist") {
      const mpRatio = Math.max(0, Math.min(1, (p.mp || 0) / maxMp));
      const mInfo = (typeof MAGIC_INFO !== "undefined" && MAGIC_INFO && MAGIC_INFO[p.magicMode]) ? MAGIC_INFO[p.magicMode] : { color: "#c084fc", label: p.magicMode || "火" };
      ctx.fillStyle = mInfo.color;
      ctx.fillRect(subX, subY, subW * mpRatio, 7);
      ctx.font = "bold 10px sans-serif";
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(`MP ${Math.floor(p.mp || 0)} [${mInfo.label}]`, subX, y + 62);
    } else if (!isUltimatesDisabled()) {
      const ultRatio = Math.max(0, Math.min(1, (p.ultGauge || 0) / maxUlt));
      ctx.fillStyle = ultRatio >= 1 ? "#fde047" : "#38bdf8";
      ctx.fillRect(subX, subY, subW * ultRatio, 7);
      ctx.font = "bold 10px sans-serif";
      ctx.fillStyle = ultRatio >= 1 ? "#fde047" : "#94a3b8";
      ctx.fillText(ultRatio >= 1 ? "必殺 MAX (U)" : `必殺 ${Math.floor(p.ultGauge || 0)}/${maxUlt}`, subX, y + 62);
    } else {
      ctx.font = "bold 10px sans-serif";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(`盾 ${Math.max(0, Math.round(p.shieldHp || 0))}`, subX, y + 62);
    }

    ctx.restore();
  });
}

function drawLobbyGuideOverlay() {
  if (!ctx || !canvas) return;
  ctx.save();
  ctx.fillStyle = "rgba(9, 14, 28, 0.72)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const boxW = 680;
  const boxH = 310;
  const bx = (canvas.width - boxW) * 0.5;
  const by = (canvas.height - boxH) * 0.5;

  ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(bx, by, boxW, boxH, 16);
  } else {
    ctx.rect(bx, by, boxW, boxH);
  }
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.font = "bold 26px sans-serif";
  ctx.fillStyle = "#38bdf8";
  ctx.fillText("🏠 公開待機ロビー（案内）", canvas.width * 0.5, by + 44);

  ctx.font = "14px sans-serif";
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText("上のメニューから遊びたいモード・場所へ移動できます：", canvas.width * 0.5, by + 76);

  const items = [
    { title: "🏆 レート戦", desc: "1v1 レーティング対戦（RP・称号が変動）", color: "#fbbf24" },
    { title: "🤖 練習場", desc: "Lv.1〜10 のCPUとオフラインで練習・検証", color: "#2dd4bf" },
    { title: "🔑 合言葉入室", desc: "合言葉を入力して仲間と最大4人ルーム対戦", color: "#60a5fa" },
    { title: "💬 右側コメント欄", desc: "ロビーや待機中のメンバーとチャット交流", color: "#f472b6" }
  ];

  items.forEach((it, idx) => {
    const iy = by + 112 + idx * 44;
    ctx.font = "bold 15px sans-serif";
    ctx.fillStyle = it.color;
    ctx.textAlign = "left";
    ctx.fillText(it.title, bx + 54, iy);

    ctx.font = "13px sans-serif";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`— ${it.desc}`, bx + 205, iy);
  });

  ctx.textAlign = "center";
  ctx.font = "bold 12px sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("※ 「ロビー」ボタンを押すと、いつでもこの案内ロビーに戻れます", canvas.width * 0.5, by + boxH - 18);

  ctx.restore();
}

function drawPhaseOverlay() {
  if (!ctx || !canvas) return;
  if (isPublicLobbyRoom() && phase === "map_select" && !statusBannerText) {
    drawLobbyGuideOverlay();
    return;
  }

  if (statusBannerText) {
    ctx.save();
    ctx.fillStyle = "rgba(9, 14, 28, 0.78)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = "bold 28px sans-serif";
    ctx.fillStyle = "#fde047";
    ctx.textAlign = "center";
    ctx.fillText(statusBannerText, canvas.width * 0.5, canvas.height * 0.5);
    ctx.restore();
    return;
  }

  if (entryBlockedByHost) {
    ctx.save();
    ctx.fillStyle = "rgba(9, 14, 28, 0.78)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = "bold 24px sans-serif";
    ctx.fillStyle = "#fca5a5";
    ctx.textAlign = "center";
    ctx.fillText("ホスト不在のため待機中（固定ホストを使うか他モードへ移動してください）", canvas.width * 0.5, canvas.height * 0.5);
    ctx.restore();
    return;
  }

  if (phase === "countdown") {
    ctx.save();
    ctx.fillStyle = "rgba(9, 14, 28, 0.45)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = "bold 56px sans-serif";
    ctx.fillStyle = "#fde047";
    ctx.textAlign = "center";
    ctx.fillText(`開始まで ${countdownLeft}`, canvas.width * 0.5, canvas.height * 0.5);
    ctx.restore();
    return;
  }

  if (isPracticeMode && phase === "playing" && isPracticeStopped) {
    ctx.save();
    ctx.fillStyle = "rgba(9, 14, 28, 0.55)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = "bold 36px sans-serif";
    ctx.fillStyle = "#fde047";
    ctx.textAlign = "center";
    ctx.fillText("⏸ 一時停止中", canvas.width * 0.5, canvas.height * 0.5);
    ctx.restore();
    return;
  }

  if (phase === "gameover" && winnerInfo) {
    ctx.save();
    ctx.fillStyle = "rgba(9, 14, 28, 0.78)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let titleText = "決着！";
    if (winnerInfo.type === "team") {
      titleText = `${winnerInfo.winnerTeam}チーム 勝利！`;
    } else if (winnerInfo.winnerRole) {
      titleText = `${getDisplayNameOfRole(winnerInfo.winnerRole)} 勝利！`;
    }

    ctx.font = "bold 38px sans-serif";
    ctx.fillStyle = "#fde047";
    ctx.textAlign = "center";
    ctx.fillText(titleText, canvas.width * 0.5, canvas.height * 0.42);

    if (winnerInfo.rankedResult) {
      const rr = winnerInfo.rankedResult;
      const sign = rr.delta >= 0 ? `+${rr.delta}` : `${rr.delta}`;
      ctx.font = "bold 20px sans-serif";
      ctx.fillStyle = rr.delta >= 0 ? "#4ade80" : "#fb7185";
      ctx.fillText(`レート ${rr.rating} RP (${sign})`, canvas.width * 0.5, canvas.height * 0.52);
    }

    ctx.font = "15px sans-serif";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`次の画面へ... (${Math.max(0, resultSecLeft)}s)`, canvas.width * 0.5, canvas.height * 0.62);
    ctx.restore();
  }
}

function draw(nowMs = performance.now()) {
  if (!ctx || !canvas) return;
  const st = getCurrentStage();
  if (typeof drawStage === "function") drawStage(st);

  if (phase === "playing" || phase === "gameover") {
    if (typeof drawTrapsAndEffects === "function") drawTrapsAndEffects();
    for (const ownerStr of Object.keys(clones)) {
      drawCloneEntity(clones[ownerStr], nowMs);
    }
    for (const r of getParticipantRoles()) {
      const p = players[r];
      if (p && p.active) {
        drawPlayerEntity(p, nowMs);
      }
    }
    drawProjectilesAndBeams();
    drawUltEffects();
    drawHudCards();
  } else {
    for (const r of getParticipantRoles()) {
      const p = players[r];
      if (p && p.active) {
        drawPlayerEntity(p, nowMs);
      }
    }
  }

  drawHitSparks();
  drawPhaseOverlay();
}