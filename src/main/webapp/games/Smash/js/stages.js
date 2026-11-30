const STAGES = {
  battlefield: {
    name: "⚔️ 戦場",
    theme: {
      skyTop: "#141e33",
      skyBottom: "#0c1322",
      accent: "#38bdf8",
      solidFill: "#334155",
      solidStroke: "#7dd3fc",
      platFill: "#475569",
      platStroke: "#bae6fd"
    },
    solids: [{ x: 170, y: 390, w: 740, h: 36 }],
    platforms: [
      { x: 250, y: 300, w: 170, h: 14 },
      { x: 660, y: 300, w: 170, h: 14 },
      { x: 455, y: 215, w: 170, h: 14 }
    ],
    spawns: {
      1: { x: 260, y: 260, facing: 1 },
      2: { x: 780, y: 260, facing: -1 },
      3: { x: 400, y: 180, facing: 1 },
      4: { x: 640, y: 180, facing: -1 }
    }
  },
  final: {
    name: "🌌 終点",
    theme: {
      skyTop: "#191334",
      skyBottom: "#0a0d1c",
      accent: "#c084fc",
      solidFill: "#312e81",
      solidStroke: "#d8b4fe",
      platFill: "#4338ca",
      platStroke: "#e9d5ff"
    },
    solids: [{ x: 140, y: 392, w: 800, h: 38 }],
    platforms: [],
    spawns: {
      1: { x: 230, y: 320, facing: 1 },
      2: { x: 810, y: 320, facing: -1 },
      3: { x: 410, y: 320, facing: 1 },
      4: { x: 630, y: 320, facing: -1 }
    }
  },
  yoshi: {
    name: "☁️ ヨッシーストーリー（消える足場）",
    theme: {
      skyTop: "#132a2e",
      skyBottom: "#0b1922",
      accent: "#4ade80",
      solidFill: "#264653",
      solidStroke: "#6ee7b7",
      platFill: "#2a9d8f",
      platStroke: "#a7f3d0"
    },
    solids: [{ x: 180, y: 394, w: 720, h: 34 }],
    platforms: [{ x: 455, y: 235, w: 170, h: 14 }],
    disappearingPlatforms: [
      { x: 230, y: 310, w: 150, h: 14, cycleFrames: 240, visibleFrames: 140, phaseOffset: 0 },
      { x: 700, y: 310, w: 150, h: 14, cycleFrames: 240, visibleFrames: 140, phaseOffset: 120 }
    ],
    spawns: {
      1: { x: 250, y: 320, facing: 1 },
      2: { x: 790, y: 320, facing: -1 },
      3: { x: 410, y: 320, facing: 1 },
      4: { x: 630, y: 320, facing: -1 }
    }
  },
  fzero: {
    name: "🏎️ ミュートシティ（動く足場）",
    theme: {
      skyTop: "#281538",
      skyBottom: "#110d24",
      accent: "#f472b6",
      solidFill: "#3b1d5e",
      solidStroke: "#f9a8d4",
      platFill: "#701a75",
      platStroke: "#fbcfe8"
    },
    solids: [{ x: 175, y: 396, w: 730, h: 34 }],
    platforms: [{ x: 455, y: 215, w: 170, h: 14 }],
    movingPlatforms: [
      { baseX: 210, baseY: 315, x: 210, y: 315, w: 145, h: 14, rangeX: 95, rangeY: 0, speed: 0.025, phase: 0, dx: 0, dy: 0 },
      { baseX: 725, baseY: 315, x: 725, y: 315, w: 145, h: 14, rangeX: 95, rangeY: 0, speed: 0.025, phase: Math.PI, dx: 0, dy: 0 }
    ],
    spawns: {
      1: { x: 245, y: 260, facing: 1 },
      2: { x: 795, y: 260, facing: -1 },
      3: { x: 410, y: 320, facing: 1 },
      4: { x: 630, y: 320, facing: -1 }
    }
  },
  brinstar: {
    name: "🌋 ブリンスタ深部（溶岩＆バネ）",
    theme: {
      skyTop: "#2b1418",
      skyBottom: "#130b14",
      accent: "#fb923c",
      solidFill: "#451a1f",
      solidStroke: "#fdba74",
      platFill: "#7c2d12",
      platStroke: "#fed7aa"
    },
    solids: [{ x: 165, y: 396, w: 750, h: 34 }],
    platforms: [
      { x: 250, y: 295, w: 165, h: 14 },
      { x: 665, y: 295, w: 165, h: 14 }
    ],
    springs: [
      { x: 516, y: 382, w: 48, h: 14, bounceVy: -13.2 }
    ],
    hazardZones: [
      { x: 475, y: 384, w: 36, h: 12, label: "溶岩", dmg: 7, kbX: 5.5, kbY: -9.0 },
      { x: 569, y: 384, w: 36, h: 12, label: "溶岩", dmg: 7, kbX: 5.5, kbY: -9.0 }
    ],
    spawns: {
      1: { x: 230, y: 320, facing: 1 },
      2: { x: 810, y: 320, facing: -1 },
      3: { x: 310, y: 240, facing: 1 },
      4: { x: 730, y: 240, facing: -1 }
    }
  },
  icicle: {
    name: "❄️ アイスクリスタル（氷床＆ワープ）",
    theme: {
      skyTop: "#10283d",
      skyBottom: "#091524",
      accent: "#7dd3fc",
      solidFill: "#1e3a5f",
      solidStroke: "#bae6fd",
      platFill: "#0284c7",
      platStroke: "#e0f2fe"
    },
    solids: [{ x: 160, y: 396, w: 760, h: 34 }],
    platforms: [
      { x: 245, y: 295, w: 165, h: 14 },
      { x: 670, y: 295, w: 165, h: 14 }
    ],
    iceFloors: [
      { x: 340, y: 396, w: 400, h: 10 }
    ],
    warps: [
      { id: "w_left", pairId: "w_right", x: 190, y: 346, w: 36, h: 50, color: "#38bdf8" },
      { id: "w_right", pairId: "w_left", x: 854, y: 346, w: 36, h: 50, color: "#c084fc" }
    ],
    spawns: {
      1: { x: 260, y: 320, facing: 1 },
      2: { x: 780, y: 320, facing: -1 },
      3: { x: 310, y: 240, facing: 1 },
      4: { x: 730, y: 240, facing: -1 }
    }
  }
};

function initStageGimmicks(stage, resetPhase = true) {
  if (!stage) return;
  if (resetPhase) {
    gimmickFrameCounter = 0;
  }
  if (Array.isArray(stage.movingPlatforms)) {
    stage.movingPlatforms.forEach(mp => {
      if (typeof mp.baseX !== "number") mp.baseX = mp.x;
      if (typeof mp.baseY !== "number") mp.baseY = mp.y;
      mp.x = mp.baseX;
      mp.y = mp.baseY;
      mp.dx = 0;
      mp.dy = 0;
    });
  }
}

function getVisibleDisappearingPlatforms(stage) {
  if (!stage || !Array.isArray(stage.disappearingPlatforms)) return [];
  return stage.disappearingPlatforms.filter(dp => {
    const cycle = dp.cycleFrames || 240;
    const vis = dp.visibleFrames || 140;
    const offset = dp.phaseOffset || 0;
    const t = ((gimmickFrameCounter + offset) % cycle + cycle) % cycle;
    return t < vis;
  });
}

function updateStageGimmicks(dtScale) {
  gimmickFrameCounter += dtScale;
  const st = getCurrentStage();
  if (st && Array.isArray(st.movingPlatforms)) {
    for (const mp of st.movingPlatforms) {
      const prevX = mp.x;
      const prevY = mp.y;
      const angle = gimmickFrameCounter * (mp.speed || 0.025) + (mp.phase || 0);
      mp.x = (mp.baseX || 0) + Math.sin(angle) * (mp.rangeX || 0);
      mp.y = (mp.baseY || 0) + Math.cos(angle) * (mp.rangeY || 0);
      mp.dx = mp.x - prevX;
      mp.dy = mp.y - prevY;
    }
  }
}

function drawStage(stage) {
  const th = (stage && stage.theme) || STAGES.battlefield.theme;

  // 背景グラデーション
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, th.skyTop);
  bgGrad.addColorStop(1, th.skyBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 舞台中央の淡いリング演出
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(canvas.width * 0.5, canvas.height * 0.44, 155, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(canvas.width * 0.5, canvas.height * 0.44, 215, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 背景の浮遊パーティクル
  for (const sp of BG_SPARKS) {
    sp.x += sp.speedX;
    sp.y += sp.speedY;
    if (sp.x < -10) sp.x = canvas.width + 10;
    if (sp.x > canvas.width + 10) sp.x = -10;
    if (sp.y < -10) sp.y = canvas.height + 10;
    if (sp.y > canvas.height + 10) sp.y = -10;
    ctx.fillStyle = `rgba(255, 255, 255, ${sp.alpha})`;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // メイン床（ソリッド）
  for (const s of (stage.solids || [])) {
    ctx.save();
    ctx.fillStyle = th.solidFill;
    ctx.strokeStyle = th.solidStroke;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = th.accent;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(s.x, s.y, s.w, s.h, 8);
    } else {
      ctx.rect(s.x, s.y, s.w, s.h);
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();
    ctx.restore();
  }

  // すり抜け足場
  for (const p of (stage.platforms || [])) {
    ctx.save();
    ctx.fillStyle = th.platFill;
    ctx.strokeStyle = th.platStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(p.x, p.y, p.w, p.h, 6);
    } else {
      ctx.rect(p.x, p.y, p.w, p.h);
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 消える足場（予告点滅＋実体）
  for (const dp of (stage.disappearingPlatforms || [])) {
    const cycle = dp.cycleFrames || 240;
    const vis = dp.visibleFrames || 140;
    const offset = dp.phaseOffset || 0;
    const t = ((gimmickFrameCounter + offset) % cycle + cycle) % cycle;
    const isVis = t < vis;
    const isWarning = isVis && (vis - t) <= 36;

    ctx.save();
    if (isVis) {
      ctx.globalAlpha = isWarning ? (0.4 + 0.45 * Math.sin(gimmickFrameCounter * 0.6)) : 0.92;
      ctx.fillStyle = th.platFill;
      ctx.strokeStyle = isWarning ? "#fde047" : th.platStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(dp.x, dp.y, dp.w, dp.h, 6);
      else ctx.rect(dp.x, dp.y, dp.w, dp.h);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(dp.x, dp.y, dp.w, dp.h);
    }
    ctx.restore();
  }

  // 動く足場
  for (const mp of (stage.movingPlatforms || [])) {
    ctx.save();
    ctx.fillStyle = th.platFill;
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(mp.x, mp.y, mp.w, mp.h, 6);
    else ctx.rect(mp.x, mp.y, mp.w, mp.h);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 氷床
  for (const ice of (stage.iceFloors || [])) {
    ctx.save();
    ctx.fillStyle = "rgba(125, 211, 252, 0.55)";
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 1.5;
    ctx.fillRect(ice.x, ice.y - 4, ice.w, 6);
    ctx.strokeRect(ice.x, ice.y - 4, ice.w, 6);
    ctx.restore();
  }

  // バネ
  for (const sp of (stage.springs || [])) {
    ctx.save();
    ctx.fillStyle = "#4ade80";
    ctx.strokeStyle = "#dcfce7";
    ctx.lineWidth = 2;
    ctx.fillRect(sp.x, sp.y, sp.w, sp.h);
    ctx.strokeRect(sp.x, sp.y, sp.w, sp.h);
    ctx.font = "bold 10px sans-serif";
    ctx.fillStyle = "#052e16";
    ctx.textAlign = "center";
    ctx.fillText("▲", sp.x + sp.w * 0.5, sp.y + sp.h - 3);
    ctx.textAlign = "left";
    ctx.restore();
  }

  // ハザードゾーン（溶岩など）
  for (const hz of (stage.hazardZones || [])) {
    ctx.save();
    ctx.fillStyle = "rgba(239, 68, 68, 0.85)";
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 1.5;
    ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
    ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
    ctx.restore();
  }

  // ワープゲート
  for (const wp of (stage.warps || [])) {
    ctx.save();
    ctx.strokeStyle = wp.color || "#c084fc";
    ctx.fillStyle = "rgba(192, 132, 252, 0.20)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(wp.x, wp.y, wp.w, wp.h, 10);
    else ctx.rect(wp.x, wp.y, wp.w, wp.h);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ステージ名ラベル
  ctx.save();
  ctx.font = "bold 13px sans-serif";
  ctx.fillStyle = "rgba(248, 250, 252, 0.72)";
  ctx.fillText(stage.name || "", 18, 26);
  ctx.restore();
}
