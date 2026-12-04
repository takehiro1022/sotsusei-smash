const STAGES = {
  battlefield: {
    key: "battlefield",
    name: "戦場（スタンダード）",
    bgTop: "#131c36",
    bgBottom: "#24345c",
    solids: [{ x: 180, y: 390, w: 720, h: 34 }],
    platforms: [
      { x: 250, y: 295, w: 170, h: 14 },
      { x: 660, y: 295, w: 170, h: 14 },
      { x: 455, y: 210, w: 170, h: 14 }
    ],
    spawns: {
      1: { x: 260, y: 336, facing: 1 },
      2: { x: 800, y: 336, facing: -1 },
      3: { x: 380, y: 336, facing: 1 },
      4: { x: 680, y: 336, facing: -1 }
    }
  },
  final_dest: {
    key: "final_dest",
    name: "終点（フラット）",
    bgTop: "#1b1433",
    bgBottom: "#351f59",
    solids: [{ x: 140, y: 400, w: 800, h: 36 }],
    platforms: [],
    spawns: {
      1: { x: 240, y: 346, facing: 1 },
      2: { x: 820, y: 346, facing: -1 },
      3: { x: 390, y: 346, facing: 1 },
      4: { x: 670, y: 346, facing: -1 }
    }
  },
  sky_ruins: {
    key: "sky_ruins",
    name: "天空の遺跡（動く足場）",
    bgTop: "#102838",
    bgBottom: "#1d4c63",
    solids: [{ x: 210, y: 410, w: 660, h: 32 }],
    platforms: [{ x: 465, y: 235, w: 150, h: 14 }],
    movingPlatforms: [
      { id: "move_l", baseX: 220, baseY: 315, w: 140, h: 14, ampX: 75, ampY: 0, speed: 0.022, phase: 0, x: 220, y: 315, dx: 0, dy: 0 },
      { id: "move_r", baseX: 720, baseY: 315, w: 140, h: 14, ampX: 75, ampY: 0, speed: 0.022, phase: Math.PI, x: 720, y: 315, dx: 0, dy: 0 }
    ],
    spawns: {
      1: { x: 270, y: 356, facing: 1 },
      2: { x: 790, y: 356, facing: -1 },
      3: { x: 400, y: 356, facing: 1 },
      4: { x: 660, y: 356, facing: -1 }
    }
  },
  magma_core: {
    key: "magma_core",
    name: "マグマ炉（消える足場・溶岩）",
    bgTop: "#2b1116",
    bgBottom: "#591c1c",
    solids: [
      { x: 150, y: 405, w: 290, h: 34 },
      { x: 640, y: 405, w: 290, h: 34 }
    ],
    platforms: [{ x: 465, y: 225, w: 150, h: 14 }],
    disappearingPlatforms: [
      { id: "vanish_c", x: 455, y: 330, w: 170, h: 14, cycleFrames: 240, visibleFrames: 150, phaseOffset: 0, visible: true }
    ],
    hazardZones: [
      { x: 440, y: 418, w: 200, h: 24, label: "MAGMA", dmg: 8, kbX: 6.0 }
    ],
    spawns: {
      1: { x: 230, y: 351, facing: 1 },
      2: { x: 820, y: 351, facing: -1 },
      3: { x: 340, y: 351, facing: 1 },
      4: { x: 720, y: 351, facing: -1 }
    }
  },
  crystal_caverns: {
    key: "crystal_caverns",
    name: "水晶洞窟（スプリング・ワープ）",
    bgTop: "#11242b",
    bgBottom: "#1d3f4d",
    solids: [{ x: 170, y: 405, w: 740, h: 34 }],
    platforms: [
      { x: 240, y: 290, w: 160, h: 14 },
      { x: 680, y: 290, w: 160, h: 14 },
      { x: 460, y: 195, w: 160, h: 14 }
    ],
    springs: [
      { x: 350, y: 387, w: 46, h: 18, bounceVy: -13.5 },
      { x: 684, y: 387, w: 46, h: 18, bounceVy: -13.5 }
    ],
    warps: [
      { id: "warp_a", pairId: "warp_b", x: 190, y: 353, w: 34, h: 52, color: "#38bdf8", label: "A" },
      { id: "warp_b", pairId: "warp_a", x: 856, y: 353, w: 34, h: 52, color: "#c084fc", label: "B" }
    ],
    spawns: {
      1: { x: 250, y: 351, facing: 1 },
      2: { x: 810, y: 351, facing: -1 },
      3: { x: 410, y: 351, facing: 1 },
      4: { x: 650, y: 351, facing: -1 }
    }
  },
  glacier_peak: {
    key: "glacier_peak",
    name: "氷河頂上（氷床・縦リフト）",
    bgTop: "#11253a",
    bgBottom: "#234b70",
    solids: [{ x: 165, y: 405, w: 750, h: 34 }],
    platforms: [
      { x: 220, y: 285, w: 155, h: 14 },
      { x: 705, y: 285, w: 155, h: 14 }
    ],
    movingPlatforms: [
      { id: "lift_mid", baseX: 465, baseY: 270, w: 150, h: 14, ampX: 0, ampY: 68, speed: 0.02, phase: 0, x: 465, y: 270, dx: 0, dy: 0 }
    ],
    iceFloors: [
      { x: 230, y: 405, w: 620, h: 10 }
    ],
    spawns: {
      1: { x: 245, y: 351, facing: 1 },
      2: { x: 815, y: 351, facing: -1 },
      3: { x: 380, y: 351, facing: 1 },
      4: { x: 680, y: 351, facing: -1 }
    }
  }
};

let gimmickTime = 0;

function initStageGimmicks(stage, resetClock = false) {
  if (resetClock) gimmickTime = 0;
  if (!stage) return;

  for (const m of (stage.movingPlatforms || [])) {
    m.x = m.baseX;
    m.y = m.baseY;
    m.dx = 0;
    m.dy = 0;
  }

  for (const d of (stage.disappearingPlatforms || [])) {
    const cycle = d.cycleFrames || 240;
    const vis = d.visibleFrames || 150;
    const pos = ((gimmickTime + (d.phaseOffset || 0)) % cycle + cycle) % cycle;
    d.visible = pos < vis;
  }
}

function updateStageGimmicks(dtScale) {
  const step = Math.max(0.1, Math.min(3.0, dtScale || 1));
  gimmickTime += step;

  const st = typeof getCurrentStage === "function" ? getCurrentStage() : null;
  if (!st) return;

  for (const m of (st.movingPlatforms || [])) {
    const prevX = typeof m.x === "number" ? m.x : m.baseX;
    const prevY = typeof m.y === "number" ? m.y : m.baseY;
    const phase = (m.phase || 0) + gimmickTime * (m.speed || 0.02);
    const nextX = m.baseX + Math.cos(phase) * (m.ampX || 0);
    const nextY = m.baseY + Math.sin(phase) * (m.ampY || 0);
    m.x = nextX;
    m.y = nextY;
    m.dx = nextX - prevX;
    m.dy = nextY - prevY;
  }

  for (const d of (st.disappearingPlatforms || [])) {
    const cycle = d.cycleFrames || 240;
    const vis = d.visibleFrames || 150;
    const pos = ((gimmickTime + (d.phaseOffset || 0)) % cycle + cycle) % cycle;
    d.visible = pos < vis;
  }
}

function getVisibleDisappearingPlatforms(stage) {
  if (!stage || !Array.isArray(stage.disappearingPlatforms)) return [];
  return stage.disappearingPlatforms.filter(d => d.visible !== false);
}

function drawStage(stage) {
  if (!stage) return;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, stage.bgTop || "#131c36");
  grad.addColorStop(1, stage.bgBottom || "#24345c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (typeof BG_SPARKS !== "undefined" && Array.isArray(BG_SPARKS)) {
    for (const sp of BG_SPARKS) {
      ctx.save();
      ctx.globalAlpha = sp.alpha || 0.2;
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r || 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  for (const hz of (stage.hazardZones || [])) {
    ctx.save();
    const pulse = 0.75 + 0.25 * Math.sin(gimmickTime * 0.14);
    ctx.fillStyle = `rgba(239, 68, 68, ${0.55 * pulse})`;
    ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
    ctx.strokeStyle = "#fca5a5";
    ctx.lineWidth = 2;
    ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
    ctx.font = "bold 11px sans-serif";
    ctx.fillStyle = "#fef2f2";
    ctx.textAlign = "center";
    ctx.fillText(hz.label || "HAZARD", hz.x + hz.w * 0.5, hz.y + hz.h - 6);
    ctx.textAlign = "left";
    ctx.restore();
  }

  for (const s of (stage.solids || [])) {
    ctx.save();
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2;
    ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.strokeRect(s.x, s.y, s.w, s.h);
    ctx.restore();
  }

  for (const ice of (stage.iceFloors || [])) {
    ctx.save();
    ctx.fillStyle = "rgba(125, 211, 252, 0.72)";
    ctx.fillRect(ice.x, ice.y - 4, ice.w, ice.h);
    ctx.restore();
  }

  for (const p of (stage.platforms || [])) {
    ctx.save();
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    ctx.restore();
  }

  for (const m of (stage.movingPlatforms || [])) {
    ctx.save();
    ctx.fillStyle = "#0284c7";
    ctx.strokeStyle = "#7dd3fc";
    ctx.lineWidth = 2;
    ctx.fillRect(m.x, m.y, m.w, m.h);
    ctx.strokeRect(m.x, m.y, m.w, m.h);
    ctx.restore();
  }

  for (const d of (stage.disappearingPlatforms || [])) {
    ctx.save();
    if (d.visible !== false) {
      ctx.fillStyle = "#d97706";
      ctx.strokeStyle = "#fde68a";
      ctx.lineWidth = 2;
      ctx.fillRect(d.x, d.y, d.w, d.h);
      ctx.strokeRect(d.x, d.y, d.w, d.h);
    } else {
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(253, 230, 138, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(d.x, d.y, d.w, d.h);
    }
    ctx.restore();
  }

  for (const sp of (stage.springs || [])) {
    ctx.save();
    ctx.fillStyle = "#22c55e";
    ctx.strokeStyle = "#bbf7d0";
    ctx.lineWidth = 2;
    ctx.fillRect(sp.x, sp.y, sp.w, sp.h);
    ctx.strokeRect(sp.x, sp.y, sp.w, sp.h);
    ctx.restore();
  }

  for (const wp of (stage.warps || [])) {
    ctx.save();
    ctx.strokeStyle = wp.color || "#c084fc";
    ctx.fillStyle = "rgba(192, 132, 252, 0.22)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(wp.x + wp.w * 0.5, wp.y + wp.h * 0.5, wp.w * 0.45, wp.h * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = "bold 12px sans-serif";
    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "center";
    ctx.fillText(wp.label || "W", wp.x + wp.w * 0.5, wp.y - 6);
    ctx.textAlign = "left";
    ctx.restore();
  }
}