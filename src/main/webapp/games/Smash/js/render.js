// render.js - canvas未定義エラー対策版

function resolveGameCanvas() {
  if (typeof canvas !== "undefined" && canvas) {
    return canvas;
  }
  if (typeof gameCanvas !== "undefined" && gameCanvas) {
    return gameCanvas;
  }
  if (typeof document !== "undefined") {
    return (
      document.getElementById("gameCanvas") ||
      document.getElementById("canvas") ||
      document.querySelector("canvas")
    );
  }
  return null;
}

function renderGame() {
  const targetCanvas = resolveGameCanvas();
  if (!targetCanvas) return;

  const renderCtx = targetCanvas.getContext("2d");
  if (!renderCtx) return;

  const w = targetCanvas.width;
  const h = targetCanvas.height;

  // 画面シェイク計算
  let shakeX = 0;
  let shakeY = 0;
  if (typeof screenShakeTimer !== "undefined" && screenShakeTimer > 0) {
    const mag = typeof screenShakeMagnitude !== "undefined" ? screenShakeMagnitude : 6;
    shakeX = (Math.random() - 0.5) * mag * 2;
    shakeY = (Math.random() - 0.5) * mag * 2;
  }

  renderCtx.save();
  renderCtx.clearRect(0, 0, w, h);
  renderCtx.translate(shakeX, shakeY);

  // 1. ステージ背景・地形描画
  drawStageBackground(renderCtx, w, h);
  drawStagePlatforms(renderCtx);

  // 2. 飛び道具・必殺技（マダンテ等）描画
  drawProjectiles(renderCtx);

  // 3. プレイヤー（1P〜4P）描画
  if (Array.isArray(players)) {
    for (let r = 1; r < players.length; r++) {
      const p = players[r];
      if (!p) continue;
      if (typeof activeRoles !== "undefined" && Array.isArray(activeRoles) && activeRoles.length > 0) {
        if (!activeRoles.includes(r)) continue;
      }
      drawPlayer(renderCtx, p, r);
    }
  }

  // 4. パーティクル・エフェクト描画
  drawParticles(renderCtx);

  // 5. KO / 試合終了フラッシュ演出
  drawGameOverOverlay(renderCtx, w, h);

  renderCtx.restore();
}

function drawStageBackground(ctx, w, h) {
  const stage = typeof currentStage !== "undefined" ? currentStage : null;
  const theme = stage?.theme || "default";

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (theme === "sunset" || theme === "ruins") {
    grad.addColorStop(0, "#1e1b4b");
    grad.addColorStop(0.55, "#7c2d12");
    grad.addColorStop(1, "#fb923c");
  } else if (theme === "sky" || theme === "battlefield") {
    grad.addColorStop(0, "#0f172a");
    grad.addColorStop(0.6, "#1d4ed8");
    grad.addColorStop(1, "#93c5fd");
  } else {
    grad.addColorStop(0, "#090d16");
    grad.addColorStop(0.65, "#162038");
    grad.addColorStop(1, "#253659");
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.beginPath();
  ctx.arc(w * 0.2, h * 0.22, 64, 0, Math.PI * 2);
  ctx.arc(w * 0.78, h * 0.18, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStagePlatforms(ctx) {
  const stage = typeof currentStage !== "undefined" ? currentStage : null;
  const platforms = Array.isArray(stage?.platforms) ? stage.platforms : [];

  for (const plat of platforms) {
    if (!plat) continue;
    const isPassThrough = Boolean(plat.passThrough || plat.oneWay);

    ctx.save();
    if (isPassThrough) {
      ctx.fillStyle = plat.color || "#64748b";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h || 14);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(plat.x, plat.y, plat.w, 4);
    } else {
      ctx.fillStyle = plat.color || "#334155";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

      ctx.fillStyle = plat.topColor || "#38bdf8";
      ctx.fillRect(plat.x, plat.y, plat.w, 6);

      ctx.strokeStyle = "rgba(15, 23, 42, 0.75)";
      ctx.lineWidth = 2;
      ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
    }
    ctx.restore();
  }
}

function drawPlayer(ctx, p, roleNum) {
  if (p.dead || p.eliminated) return;

  const x = Number.isFinite(p.x) ? p.x : 0;
  const y = Number.isFinite(p.y) ? p.y : 0;
  const w = p.w || 44;
  const h = p.h || 56;
  const facing = p.facing === -1 ? -1 : 1;

  ctx.save();

  if ((p.invincibleTimer || 0) > 0 && Math.floor(performance.now() / 60) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  const roleColors = {
    1: "#ef4444",
    2: "#3b82f6",
    3: "#eab308",
    4: "#22c55e"
  };
  const baseColor = p.color || roleColors[roleNum] || "#f8fafc";

  if (typeof drawCharacterSprite === "function") {
    drawCharacterSprite(ctx, p, roleNum);
  } else {
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(facing, 1);

    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 10);
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(2, -h * 0.22, w * 0.34, 8);
  }

  ctx.restore();

  if (typeof showHitboxes !== "undefined" && showHitboxes && p.attackBox) {
    const ab = p.attackBox;
    ctx.save();
    ctx.fillStyle = "rgba(244, 63, 94, 0.28)";
    ctx.strokeStyle = "#fb7185";
    ctx.lineWidth = 2;
    ctx.fillRect(ab.x, ab.y, ab.w, ab.h);
    ctx.strokeRect(ab.x, ab.y, ab.w, ab.h);
    ctx.restore();
  }

  ctx.save();
  const label = p.name ? `${roleNum}P: ${p.name}` : `${roleNum}P`;
  const dmg = Math.max(0, Math.floor(p.damage ?? p.percent ?? 0));

  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = 4;
  ctx.fillText(label, x + w / 2, y - 22);

  ctx.font = "bold 14px sans-serif";
  ctx.fillStyle = dmg >= 150 ? "#ef4444" : dmg >= 90 ? "#fb923c" : "#fde047";
  ctx.fillText(`${dmg}%`, x + w / 2, y - 7);
  ctx.restore();
}

function drawProjectiles(ctx) {
  if (typeof projectiles === "undefined" || !Array.isArray(projectiles)) return;

  for (const proj of projectiles) {
    if (!proj) continue;
    ctx.save();

    if (proj.kind === "madante") {
      const r = proj.radius || 90;
      const grad = ctx.createRadialGradient(proj.x, proj.y, 6, proj.x, proj.y, r);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      grad.addColorStop(0.45, "rgba(168, 85, 247, 0.75)");
      grad.addColorStop(1, "rgba(59, 130, 246, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const r = proj.r || proj.radius || 12;
      ctx.fillStyle = proj.color || "#38bdf8";
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawParticles(ctx) {
  if (typeof particles === "undefined" || !Array.isArray(particles)) return;

  for (const pt of particles) {
    if (!pt) continue;
    const alpha = Math.max(0, Math.min(1, pt.alpha ?? ((pt.life ?? 1) / (pt.maxLife || 30))));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color || "#fbbf24";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size || pt.r || 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawGameOverOverlay(ctx, w, h) {
  if (typeof matchEnded === "undefined" || !matchEnded) return;

  ctx.save();
  ctx.fillStyle = "rgba(2, 6, 23, 0.55)";
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 44px sans-serif";
  ctx.fillText("GAME SET", w / 2, h / 2 - 12);

  if (typeof winnerText !== "undefined" && winnerText) {
    ctx.font = "bold 24px sans-serif";
    ctx.fillStyle = "#facc15";
    ctx.fillText(winnerText, w / 2, h / 2 + 34);
  }
  ctx.restore();
}

if (typeof window !== "undefined") {
  window.renderGame = renderGame;
  window.render = renderGame;
}