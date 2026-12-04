// Rendering: everything the player sees, painted on one canvas — the star
// field, planets, the ship, the HUD with its resources and discovery log,
// the star-map overlay, the landed surface scene, and the title/end screens.
import { COLORS, STORY, VIEW_H, VIEW_W } from './config.js';
import { clamp, createRandom, lerp } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const FONT = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let starLayers = null;
  let nebulae = null;
  let seedUsed = -1;

  function buildBackdrop(seed) {
    const rng = createRandom(seed ^ 0x5f3759df);
    starLayers = [0, 1, 2].map((layer) => {
      const stars = [];
      const n = [260, 160, 90][layer];
      for (let i = 0; i < n; i++) {
        stars.push({
          x: rng.range(-2600, 2600),
          y: rng.range(-2600, 2600),
          r: rng.range(0.6, 1.4 + layer * 0.5),
          tw: rng.range(0, Math.PI * 2),
          warm: rng.chance(0.25),
        });
      }
      return stars;
    });
    nebulae = Array.from({ length: 7 }, () => ({
      x: rng.range(-2200, 2200),
      y: rng.range(-2200, 2200),
      r: rng.range(500, 1100),
      color: rng.pick([COLORS.nebulaA, COLORS.nebulaB, COLORS.nebulaC]),
    }));
    seedUsed = seed;
  }

  function drawBackground(cam, time) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, COLORS.spaceTop);
    g.addColorStop(1, COLORS.spaceBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (!nebulae) return;
    for (const n of nebulae) {
      const sx = n.x - cam.x * 0.92 + VIEW_W / 2;
      const sy = n.y - cam.y * 0.92 + VIEW_H / 2;
      if (sx < -n.r || sx > VIEW_W + n.r || sy < -n.r || sy > VIEW_H + n.r) continue;
      const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
      rg.addColorStop(0, n.color);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
    }
    starLayers.forEach((stars, layer) => {
      const par = 1 - layer * 0.18;
      ctx.fillStyle = '#ffffff';
      for (const s of stars) {
        const sx = s.x - cam.x * par + VIEW_W / 2;
        const sy = s.y - cam.y * par + VIEW_H / 2;
        if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
        const tw = 0.55 + 0.45 * Math.sin(time * 1.5 + s.tw);
        ctx.globalAlpha = tw * (0.5 + layer * 0.2);
        ctx.fillStyle = s.warm ? '#ffe9c4' : '#dfe9ff';
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
  }

  function worldToScreen(x, y, cam) {
    return { x: x - cam.x + VIEW_W / 2, y: y - cam.y + VIEW_H / 2 };
  }

  function drawOrbitRings(cam, planets) {
    ctx.strokeStyle = 'rgba(140, 170, 255, 0.10)';
    ctx.lineWidth = 1;
    for (const p of planets) {
      const c = worldToScreen(0, 0, cam);
      ctx.beginPath();
      ctx.arc(c.x, c.y, p.orbit, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function shadeColor(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
    const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
    const b = clamp(Math.round((n & 255) * f), 0, 255);
    return `rgb(${r},${g},${b})`;
  }

  function drawPlanet(p, cam, time) {
    const s = worldToScreen(p.x, p.y, cam);
    if (s.x < -p.radius - 80 || s.x > VIEW_W + p.radius + 80) return;
    if (s.y < -p.radius - 80 || s.y > VIEW_H + p.radius + 80) return;
    const [base, dark, light, atmo] = p.palette;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(s.x, s.y, p.radius * 0.9, s.x, s.y, p.radius * 1.5);
    glow.addColorStop(0, atmo);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.radius * 1.5, 0, Math.PI * 2);
    ctx.fill();
    // Sphere: light from the upper left.
    const grad = ctx.createRadialGradient(
      s.x - p.radius * 0.4, s.y - p.radius * 0.45, p.radius * 0.1,
      s.x, s.y, p.radius,
    );
    grad.addColorStop(0, light);
    grad.addColorStop(0.55, base);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    // Bands (gas giants and oceans) or craters (rocky worlds).
    ctx.save();
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.radius, 0, Math.PI * 2);
    ctx.clip();
    if (p.type === 'gas' || p.type === 'ocean') {
      for (const b of p.bands) {
        ctx.fillStyle = shadeColor(base, 1 + b.tone);
        ctx.globalAlpha = 0.5;
        ctx.fillRect(s.x - p.radius, s.y + b.y * p.radius - b.h * p.radius, p.radius * 2, b.h * p.radius * 2);
      }
      ctx.globalAlpha = 1;
    } else {
      for (const c of p.craters) {
        const cx = s.x + Math.cos(c.a) * c.d * p.radius;
        const cy = s.y + Math.sin(c.a) * c.d * p.radius;
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(cx, cy, c.r * p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Terminator shadow on the dark side.
    const sh = ctx.createLinearGradient(s.x - p.radius, s.y, s.x + p.radius, s.y);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,10,0.45)');
    ctx.fillStyle = sh;
    ctx.fillRect(s.x - p.radius, s.y - p.radius, p.radius * 2, p.radius * 2);
    ctx.restore();
    // Ring for gas giants.
    if (p.type === 'gas') {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(240,210,150,0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 1.7, p.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,210,150,0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 1.95, p.radius * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Scanned marker / relic signal.
    if (p.scanned && p.hasRelic) {
      const pulse = 1 + 0.15 * Math.sin(time * 4);
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, (p.radius + 12) * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawStation(cam, time, showLabel) {
    const s = worldToScreen(0, 0, cam);
    ctx.save();
    ctx.translate(s.x, s.y);
    // Rotating ring station.
    ctx.rotate(time * 0.15);
    ctx.strokeStyle = '#9fb8e8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(159,184,232,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 46, Math.sin(a) * 46, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.rotate(-time * 0.15);
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c4a7a';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (showLabel) label(s.x, s.y - 74, `${STORY.stationName} · ${STORY.stationNameEn}`, '#dfe9ff');
  }

  function drawAsteroid(a, cam) {
    const s = worldToScreen(a.x, a.y, cam);
    if (s.x < -40 || s.x > VIEW_W + 40 || s.y < -40 || s.y > VIEW_H + 40) return;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(a.angle);
    ctx.fillStyle = '#6f6a63';
    ctx.beginPath();
    const n = 7;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const rr = a.radius * (0.75 + 0.25 * Math.sin(a.seed + i * 2.3));
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.arc(-a.radius * 0.25, -a.radius * 0.2, a.radius * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawShip(ship, cam, thrusting, time) {
    const s = worldToScreen(ship.x, ship.y, cam);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(ship.angle + Math.PI / 2);
    // Engine flame.
    if (thrusting) {
      const fl = 16 + Math.random() * 12;
      const fg = ctx.createLinearGradient(0, 12, 0, 12 + fl);
      fg.addColorStop(0, 'rgba(255,220,120,0.95)');
      fg.addColorStop(0.5, 'rgba(255,140,60,0.8)');
      fg.addColorStop(1, 'rgba(255,80,40,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.lineTo(0, 12 + fl);
      ctx.lineTo(6, 12);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a delta silhouette the eye knows at a glance.
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(11, 12);
    ctx.lineTo(4, 8);
    ctx.lineTo(0, 11);
    ctx.lineTo(-4, 8);
    ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2c4a7a';
    ctx.beginPath();
    ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5fe8ff';
    ctx.beginPath();
    ctx.arc(0, -4, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Wing lights blink.
    const blink = Math.sin(time * 6) > 0;
    ctx.fillStyle = blink ? '#ff6b6b' : 'rgba(255,107,107,0.35)';
    ctx.beginPath();
    ctx.arc(-11, 12, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = blink ? 'rgba(125,255,168,0.35)' : '#7dffa8';
    ctx.beginPath();
    ctx.arc(11, 12, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(particles, cam) {
    for (const p of particles) {
      const s = worldToScreen(p.x, p.y, cam);
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawScanRing(scan, cam, time) {
    if (!scan) return;
    const p = scan.planet;
    const s = worldToScreen(p.x, p.y, cam);
    const prog = clamp(scan.progress, 0, 1);
    const r = p.radius + 10 + prog * 120;
    ctx.strokeStyle = `rgba(95, 232, 255, ${0.9 - prog * 0.5})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(95,232,255,0.35)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    // Sweep line.
    const sa = time * 3;
    ctx.strokeStyle = 'rgba(95,232,255,0.7)';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + Math.cos(sa) * (p.radius + 6), s.y + Math.sin(sa) * (p.radius + 6));
    ctx.stroke();
    label(s.x, s.y + p.radius + 58, `扫描中 SCANNING ${Math.round(prog * 100)}%`, COLORS.cyan);
  }

  function label(x, y, text, color) {
    ctx.font = `600 13px ${FONT}`;
    const w = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(4, 8, 20, 0.65)';
    ctx.fillRect(x - w / 2 - 7, y - 11, w + 14, 20);
    ctx.fillStyle = color || COLORS.hudText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
  }

  function drawPlanetLabels(state, cam) {
    for (const p of state.planets) {
      const s = worldToScreen(p.x, p.y, cam);
      if (s.x < 90 || s.x > VIEW_W - 90 || s.y < -120 || s.y > VIEW_H + 120) continue;
      const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y);
      const isSel = state.selected === p;
      if (p.scanned || isSel || d < 700) {
        const name = p.scanned ? `${p.name} · ${p.typeLabel}` : `${p.name} · 未扫描`;
        label(s.x, s.y + p.radius + 18, name, isSel ? COLORS.accent : COLORS.hudText);
        if (p.scanned && p.yieldText) {
          ctx.font = `12px ${FONT}`;
          ctx.fillStyle = COLORS.hudDim;
          ctx.textAlign = 'center';
          ctx.fillText(p.yieldText, s.x, s.y + p.radius + 38);
        }
      }
    }
  }

  function bar(x, y, w, h, frac, color, labelText, valueText) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(frac, 0, 1)), h - 2);
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = '#0a1020';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (frac > 0.25) ctx.fillText(labelText, x + 6, y + h / 2 + 1);
    ctx.fillStyle = COLORS.hudText;
    ctx.textAlign = 'left';
    ctx.fillText(valueText, x + w + 10, y + h / 2 + 1);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = COLORS.hudPanel;
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  function drawHud(state, time) {
    // Top bar: the resources the whole game turns on.
    panel(12, 10, VIEW_W - 24, 54);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(`${STORY.shipName} · ${STORY.systemName}`, 26, 30);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText(`第 ${state.day} / ${30} 天  DAY ${state.day}/30`, 26, 50);
    bar(250, 22, 150, 16, state.fuel / 100, COLORS.fuel, '燃料 FUEL', `${Math.round(state.fuel)}`);
    bar(470, 22, 150, 16, state.hull / 100, COLORS.hull, '船体 HULL', `${Math.round(state.hull)}`);
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = COLORS.hudText;
    ctx.textAlign = 'left';
    ctx.fillText(`数据 DATA ${state.cargo.data}`, 660, 30);
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(`信标 RELIC ${state.cargo.relics}/3`, 800, 30);
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText(`钛 ${state.cargo.titanium} · 冰 ${state.cargo.ice}`, 920, 30);
    ctx.fillStyle = COLORS.accent;
    ctx.textAlign = 'right';
    ctx.fillText(`得分 SCORE ${state.score}`, VIEW_W - 26, 30);
    ctx.textAlign = 'left';
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = state.fuel <= 15 ? COLORS.red : COLORS.hudDim;
    ctx.fillText(state.fuel <= 15 ? '⚠ 燃料告急 LOW FUEL' : 'WASD 推进 · E 扫描 · F 登陆/对接 · M 星图', 250, 50);

    // Left: the objective, always visible.
    panel(12, 76, 250, 108);
    ctx.fillStyle = COLORS.accent;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('任务 OBJECTIVE', 26, 94);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `12px ${FONT}`;
    const obj = [
      `找到信标碎片 ${state.cargo.relics}/3`,
      state.cargo.relics >= 3 ? '返回归雁站完成任务' : '扫描星球，登陆采集',
      `时限：第 ${state.day}/30 天`,
    ];
    obj.forEach((line, i) => ctx.fillText(line, 26, 116 + i * 18));

    // Right: the discovery log.
    panel(VIEW_W - 322, 76, 310, 250);
    ctx.fillStyle = COLORS.accent;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText('发现日志 DISCOVERY LOG', VIEW_W - 308, 94);
    ctx.font = `12px ${FONT}`;
    const lines = state.log.slice(0, 9);
    lines.forEach((entry, i) => {
      const y = 116 + i * 21;
      ctx.fillStyle = COLORS.hudDim;
      ctx.fillText(`D${entry.day}`, VIEW_W - 308, y);
      ctx.fillStyle = COLORS.hudText;
      const text = entry.text.length > 26 ? entry.text.slice(0, 26) + '…' : entry.text;
      ctx.fillText(text, VIEW_W - 272, y);
    });

    // Bottom: selected planet card.
    if (state.selected) {
      const p = state.selected;
      const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y) - p.radius;
      panel(12, VIEW_H - 92, 420, 80);
      ctx.fillStyle = p.scanned ? COLORS.cyan : COLORS.hudText;
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(`${p.name} · ${p.typeLabel}`, 26, VIEW_H - 68);
      ctx.fillStyle = COLORS.hudDim;
      ctx.font = `12px ${FONT}`;
      ctx.fillText(p.scanned ? p.yieldText : '未扫描 — 靠近后按 E 扫描', 26, VIEW_H - 46);
      ctx.fillStyle = COLORS.hudText;
      ctx.fillText(
        d <= 260 ? '在扫描范围内 · E 扫描' : d <= 70 ? '可登陆 · F 登陆' : `距离 ${Math.round(d)} · 飞近些`,
        26, VIEW_H - 26,
      );
    }
    const dockD = Math.hypot(state.ship.x, state.ship.y);
    if (dockD < 200 && !state.ship.docked) {
      panel(VIEW_W / 2 - 170, VIEW_H - 92, 340, 44);
      ctx.fillStyle = COLORS.accent;
      ctx.font = `700 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('靠近归雁站 — 按 F 对接补给', VIEW_W / 2, VIEW_H - 70);
      ctx.textAlign = 'left';
    }
  }

  function drawMapOverlay(state) {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const scale = 0.20;
    const cx = VIEW_W / 2;
    const cy = VIEW_H / 2 + 34;
    ctx.strokeStyle = 'rgba(140,170,255,0.25)';
    ctx.lineWidth = 1;
    for (const p of state.planets) {
      ctx.beginPath();
      ctx.arc(cx, cy, p.orbit * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Station.
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9fb8e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(STORY.stationName, cx + 16, cy - 4);
    for (const p of state.planets) {
      const mx = cx + p.x * scale;
      const my = cy + p.y * scale;
      const [base] = p.palette;
      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(5, p.radius * scale * 1.6), 0, Math.PI * 2);
      ctx.fill();
      if (p.scanned) {
        ctx.strokeStyle = COLORS.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(8, p.radius * scale * 1.6) + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (p.scanned && p.hasRelic) {
        ctx.strokeStyle = COLORS.accent;
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(8, p.radius * scale * 1.6) + 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = p.scanned ? COLORS.hudText : COLORS.hudDim;
      ctx.font = `600 12px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(p.scanned ? `${p.name} · ${p.yieldText}` : `${p.name} · 未扫描`, mx + 12, my + 4);
    }
    // Ship marker.
    const sx = cx + state.ship.x * scale;
    const sy = cy + state.ship.y * scale;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 8);
    ctx.lineTo(sx + 6, sy + 6);
    ctx.lineTo(sx - 6, sy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = COLORS.cyan;
    ctx.beginPath();
    ctx.arc(sx, sy, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'left';
    // Title plate last, so it reads over any planet behind it.
    panel(cx - 280, 68, 560, 68);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${STORY.systemName} 星图 · STAR CHART`, cx, 96);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText('黄色星标 = 已扫描 · 金色圆环 = 信标信号 · 按 M 关闭', cx, 120);
    ctx.textAlign = 'left';
  }

  function drawSurface(state, time) {
    const p = state.ship.landed;
    if (!p) return;
    const [base, dark, light] = p.palette;
    // Sky in the planet's colours.
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, shadeColor(dark, 0.7));
    sky.addColorStop(0.6, base);
    sky.addColorStop(1, dark);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Sun.
    const sg = ctx.createRadialGradient(1080, 130, 10, 1080, 130, 130);
    sg.addColorStop(0, 'rgba(255,240,200,0.9)');
    sg.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(950, 0, 260, 260);
    // Distant mountains.
    ctx.fillStyle = shadeColor(dark, 0.9);
    ctx.beginPath();
    ctx.moveTo(0, 560);
    const rng = createRandom(Math.floor(p.seed));
    for (let x = 0; x <= VIEW_W; x += 80) {
      ctx.lineTo(x, 560 - rng.range(40, 170));
    }
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.lineTo(0, VIEW_H);
    ctx.closePath();
    ctx.fill();
    // Ground.
    ctx.fillStyle = shadeColor(base, 0.75);
    ctx.fillRect(0, 600, VIEW_W, 200);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 40; i++) {
      const rx = rng.range(0, VIEW_W);
      ctx.beginPath();
      ctx.ellipse(rx, 620 + rng.range(0, 160), rng.range(6, 26), rng.range(3, 8), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // The lander: the ship parked on its legs.
    ctx.save();
    ctx.translate(VIEW_W / 2, 560);
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.moveTo(0, -70);
    ctx.lineTo(34, 0);
    ctx.lineTo(12, 6);
    ctx.lineTo(0, 10);
    ctx.lineTo(-12, 6);
    ctx.lineTo(-34, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2c4a7a';
    ctx.beginPath();
    ctx.arc(0, -34, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5fe8ff';
    ctx.beginPath();
    ctx.arc(0, -34, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c8d4ef';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-24, 4);
    ctx.lineTo(-44, 34);
    ctx.moveTo(24, 4);
    ctx.lineTo(44, 34);
    ctx.stroke();
    ctx.restore();
    // Discovery banner.
    panel(VIEW_W / 2 - 320, 120, 640, 96);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.accent;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(`已登陆 ${p.name} · LANDED`, VIEW_W / 2, 152);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `14px ${FONT}`;
    const last = state.log[0];
    ctx.fillText(last ? last.text : '', VIEW_W / 2, 182);
    if (state.cargo.relics > 0 && last && last.text.includes('信标碎片')) {
      ctx.fillStyle = COLORS.accent;
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText(`信标碎片 ${state.cargo.relics}/3`, VIEW_W / 2, 206);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('按 F 起飞返回轨道 · 按 M 查看星图', VIEW_W / 2 - 150, VIEW_H - 40);
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.accent;
    ctx.font = `700 54px ${FONT}`;
    ctx.fillText('星渊远航', VIEW_W / 2, 210);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('STARFARER VOYAGE · 烛龙星系探索任务', VIEW_W / 2, 252);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = COLORS.hudDim;
    const lines = [
      '驾驶萤火号，扫描九颗星球，登陆采集，',
      '找到三块远古信标碎片，在 30 天内带回归雁站。',
      '燃料让每一次推进都成为决策；发现会改变下一步。',
    ];
    lines.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, 300 + i * 26));
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText('WASD / 方向键 推进 · 鼠标瞄准 · E 扫描 · F 登陆 / 对接 · M 星图 · P 暂停', VIEW_W / 2, 420);
    ctx.fillStyle = COLORS.accent;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('按 空格 或 点击 开始', VIEW_W / 2, 480);
    if (best > 0) {
      ctx.fillStyle = COLORS.hudDim;
      ctx.font = `14px ${FONT}`;
      ctx.fillText(`最佳得分 BEST SCORE ${best}`, VIEW_W / 2, 520);
    }
    ctx.textAlign = 'left';
  }

  function drawEnd(state, won) {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.84)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? COLORS.accent : COLORS.red;
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText(won ? '任务完成 · MISSION COMPLETE' : '任务失败 · MISSION FAILED', VIEW_W / 2, 180);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `16px ${FONT}`;
    const reason = won
      ? '三块远古信标碎片已送达归雁站，烛龙星系的秘密正在展开。'
      : state.overReason === 'fuel'
        ? '燃料耗尽，萤火号漂流在黑暗之中。'
        : state.overReason === 'hull'
          ? '船体损毁，萤火号失去了动力。'
          : '30 天时限已到，未能带回碎片。';
    ctx.fillText(reason, VIEW_W / 2, 224);
    // Final stats.
    ctx.font = `600 18px ${FONT}`;
    const stats = [
      `得分 SCORE ${state.score}`,
      `数据 DATA ${state.cargo.data}`,
      `信标碎片 RELICS ${state.cargo.relics}/3`,
      `存活天数 DAYS ${state.day}`,
      `已扫描星球 ${state.planets.filter((p) => p.scanned).length}/9`,
    ];
    stats.forEach((s, i) => ctx.fillText(s, VIEW_W / 2, 280 + i * 30));
    ctx.fillStyle = COLORS.accent;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText('按 空格 重新开始', VIEW_W / 2, 480);
    // The log, so the ending shows what was found.
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = `13px ${FONT}`;
    state.log.slice(0, 5).forEach((e, i) => {
      ctx.fillText(`D${e.day} · ${e.text}`, VIEW_W / 2, 530 + i * 22);
    });
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `700 36px ${FONT}`;
    ctx.fillText('已暂停 · PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText('按 P 或 空格 继续', VIEW_W / 2, VIEW_H / 2 + 30);
    ctx.textAlign = 'left';
  }

  /** Paint one frame. `ui` carries the screen and overlay flags. */
  function draw(state, ui) {
    const { screen, mapOpen, thrusting, time, best } = ui;
    if (seedUsed !== state.seed) buildBackdrop(state.seed);
    const ship = state.ship;
    // Camera follows the ship smoothly.
    const targetX = ship.landed ? ship.landed.x : ship.x;
    const targetY = ship.landed ? ship.landed.y : ship.y;
    const cam = {
      x: lerp(state.camera.x, targetX, 0.12),
      y: lerp(state.camera.y, targetY, 0.12),
    };
    state.camera.x = cam.x;
    state.camera.y = cam.y;

    drawBackground(cam, time);
    if (screen === SCREEN_TITLE) {
      drawOrbitRings(cam, state.planets);
      for (const p of state.planets) drawPlanet(p, cam, time);
      drawStation(cam, time, false);
      drawShip({ ...ship, x: 150, y: 0, angle: -Math.PI / 2 + Math.sin(time * 0.5) * 0.15 }, cam, false, time);
      drawTitle(state, best);
      return;
    }

    if (ship.landed) {
      drawSurface(state, time);
      drawHud(state, time);
      if (mapOpen) drawMapOverlay(state);
      if (screen === SCREEN_PAUSED) drawPaused();
      return;
    }

    drawOrbitRings(cam, state.planets);
    for (const p of state.planets) drawPlanet(p, cam, time);
    drawStation(cam, time, screen === SCREEN_PLAY && !mapOpen);
    for (const a of state.asteroids) drawAsteroid(a, cam);
    drawParticles(state.particles, cam);
    drawShip(ship, cam, thrusting, time);
    drawScanRing(state.scan, cam, time);
    if (screen === SCREEN_PLAY) drawPlanetLabels(state, cam);
    drawHud(state, time);
    if (mapOpen) drawMapOverlay(state);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawEnd(state, false);
    if (screen === SCREEN_WIN) drawEnd(state, true);
  }

  return { draw };
}
