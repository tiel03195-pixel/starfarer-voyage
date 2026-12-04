// The world: a procedurally generated star system, the ship flying in it,
// and the rules that make a route a decision — fuel, time, hull, scans,
// landings, and the three relic fragments that win the mission.
import {
  ASTEROID_COUNT, DAY_SECONDS, DOCK_RANGE, DRAG, FUEL_MAX, GRAVITY_STRENGTH,
  HULL_MAX, LAND_FUEL_COST, LAND_RANGE, MAX_SPEED, MISSION_DAYS, RELICS_TO_WIN,
  SCAN_FUEL_COST, SCAN_RANGE, SCAN_TIME, SENSOR_RANGE, SHIP_RADIUS, START_FUEL,
  START_HULL, TAKEOFF_FUEL_COST, THRUST_ACCEL, THRUST_FUEL_PER_SEC, TURN_RATE,
  WORLD_RADIUS, PLANET_NAMES, PLANET_TYPES, STORY,
} from './config.js';
import { clamp, createRandom, hashString } from './random.js';

export const EVENT_DISCOVERY = 1;
export const EVENT_LAND = 2;
export const EVENT_DOCK = 4;
export const EVENT_HIT = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_ALARM = 64;

// Palettes per planet type: [surface, dark, light, atmosphere].
const PALETTES = {
  rocky: ['#8a6f5c', '#4a382c', '#c9a582', 'rgba(200,170,140,0.35)'],
  ice: ['#bfe3f2', '#6f9db5', '#eefaff', 'rgba(160,220,255,0.5)'],
  volcanic: ['#5c2a1e', '#2a0f0a', '#ff7a3c', 'rgba(255,110,50,0.45)'],
  desert: ['#d9a45b', '#8a5f2c', '#f2d194', 'rgba(230,190,120,0.3)'],
  ocean: ['#2e6fb0', '#123a63', '#7cc4f2', 'rgba(110,190,255,0.5)'],
  jungle: ['#3f7d44', '#1d4423', '#8fd07a', 'rgba(120,220,140,0.35)'],
  gas: ['#c98f4e', '#7a4a22', '#f2cf9a', 'rgba(240,200,140,0.4)'],
  barren: ['#7d7d84', '#43434a', '#b9b9c2', 'rgba(180,180,200,0.25)'],
};

// What a landing can find, by planet type. Each entry: [log text, effect].
const LANDING_FINDS = {
  rocky: [
    ['岩层中嵌着钛矿脉，采矿臂装满了货舱。', { titanium: 6 }],
    ['风化的石柱像一座座纪念碑，测绘数据 +20。', { data: 20 }],
  ],
  ice: [
    ['冰盖下是纯净的水冰，精炼后可作燃料。', { ice: 12 }],
    ['冰裂缝里闪着蓝光，采样数据 +25。', { data: 25 }],
  ],
  volcanic: [
    ['熔岩河边拾到高能晶体，能源读数飙升。', { data: 30 }],
    ['火山灰呛坏了进气口，船体 -8。', { hull: -8 }],
  ],
  desert: [
    ['沙丘下埋着一座古代驿站的残骸。', { data: 35 }],
    ['沙暴刮过船体，装甲出现划痕，船体 -6。', { hull: -6 }],
  ],
  ocean: [
    ['浅滩上漂浮着发光的浮游群，样本珍贵。', { data: 30 }],
    ['潮汐池里发现成群的金属结核，钛 +8。', { titanium: 8 }],
  ],
  jungle: [
    ['林冠层回荡着陌生的鸣叫，生物数据 +30。', { data: 30 }],
    ['藤蔓缠住了起落架，挣脱时船体 -5。', { hull: -5 }],
  ],
  gas: [
    ['云层深处采到氦-3 气囊，燃料原料 +10。', { ice: 10 }],
    ['风暴把飞船甩出航道，船体 -10。', { hull: -10 }],
  ],
  barren: [
    ['环形山里躺着一艘坠毁的无人探测器。', { data: 40 }],
    ['荒原寂静无声，只有自己的脚步声。', { data: 10 }],
  ],
};

export function createWorld(random) {
  const state = freshState();

  function freshState() {
    return {
      seed: 0,
      day: 1,
      timeInDay: 0,
      ship: { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, landed: null, docked: false },
      fuel: START_FUEL,
      hull: START_HULL,
      cargo: { titanium: 0, ice: 0, data: 0, relics: 0 },
      score: 0,
      planets: [],
      asteroids: [],
      particles: [],
      scan: null, // { planet, progress }
      selected: null,
      log: [],
      over: false,
      won: false,
      overReason: '',
      alarmGiven: false,
      flashes: [],
      camera: { x: 0, y: 0 },
    };
  }

  function log(text) {
    state.log.unshift({ day: state.day, text });
    if (state.log.length > 40) state.log.length = 40;
  }

  function addScore(n) {
    state.score += n;
  }

  /** Build the star system from the seed: station, planets, asteroid belt. */
  function generate(seed) {
    state.seed = seed;
    const rng = createRandom(seed);
    const names = [...PLANET_NAMES];
    // Shuffle names deterministically.
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    const count = 9;
    const planets = [];
    const usedAngles = [];
    for (let i = 0; i < count; i++) {
      const orbit = 420 + i * 240 + rng.range(-40, 40);
      let angle = rng.angle();
      // Keep planets spread out so no two share a bearing.
      let tries = 0;
      while (tries < 20 && usedAngles.some((a) => Math.abs(angleDiff(a, angle)) < 0.5)) {
        angle = rng.angle();
        tries++;
      }
      usedAngles.push(angle);
      const type = PLANET_TYPES[Math.floor(rng.next() * PLANET_TYPES.length)];
      const palette = PALETTES[type.key];
      const radius = type.key === 'gas' ? rng.range(64, 84) : rng.range(30, 52);
      const prng = createRandom(hashString(names[i] + seed));
      planets.push({
        id: i,
        name: names[i],
        type: type.key,
        typeLabel: type.label,
        typeLabelEn: type.labelEn,
        x: Math.cos(angle) * orbit,
        y: Math.sin(angle) * orbit,
        orbit,
        angle,
        radius,
        palette,
        seed: prng.next() * 1000,
        craters: Array.from({ length: 7 }, () => ({
          a: prng.angle(),
          d: prng.range(0.2, 0.75),
          r: prng.range(0.08, 0.2),
        })),
        bands: Array.from({ length: 4 }, () => ({
          y: prng.range(-0.7, 0.7),
          h: prng.range(0.08, 0.22),
          tone: prng.range(-0.25, 0.25),
        })),
        scanned: false,
        landed: false,
        hasRelic: false,
        yieldText: '',
        iceYield: 0,
        titaniumYield: 0,
        dataYield: 0,
      });
    }
    // Three relic fragments hide on three different worlds.
    const relicSpots = [0, 1, 2].map(() => Math.floor(rng.next() * count));
    const uniqueRelics = [...new Set(relicSpots)];
    while (uniqueRelics.length < 3) {
      const n = Math.floor(rng.next() * count);
      if (!uniqueRelics.includes(n)) uniqueRelics.push(n);
    }
    uniqueRelics.forEach((idx) => {
      planets[idx].hasRelic = true;
    });
    // Yields: ice worlds refuel, rocky worlds give titanium, all give data.
    for (const p of planets) {
      p.iceYield = p.type === 'ice' ? 14 : p.type === 'gas' ? 8 : rng.int(0, 4);
      p.titaniumYield = p.type === 'rocky' ? 10 : p.type === 'barren' ? 8 : rng.int(0, 5);
      p.dataYield = rng.int(15, 40);
    }
    // Asteroid belt between the middle orbits.
    const asteroids = [];
    for (let i = 0; i < ASTEROID_COUNT; i++) {
      const a = rng.angle();
      const r = rng.range(1050, 1450);
      asteroids.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        vx: Math.cos(a + Math.PI / 2) * rng.range(6, 16),
        vy: Math.sin(a + Math.PI / 2) * rng.range(6, 16),
        radius: rng.range(8, 20),
        angle: rng.angle(),
        spin: rng.range(-0.4, 0.4),
        seed: rng.next() * 10,
      });
    }
    state.planets = planets;
    state.asteroids = asteroids;
    state.ship.x = 150;
    state.ship.y = 0;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = -Math.PI / 2;
    state.ship.landed = null;
    state.ship.docked = false;
    log(`任务开始：${STORY.shipName}离开${STORY.stationName}，驶入${STORY.systemName}。`);
    log(`目标：找到 3 块远古信标碎片，${MISSION_DAYS} 天内带回本站。`);
    log('提示：靠近星球按 E 扫描，按 F 登陆；M 打开星图。');
  }

  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function nearestPlanet(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const p of state.planets) {
      const d = Math.hypot(p.x - x, p.y - y) - p.radius;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function stationDistance() {
    return Math.hypot(state.ship.x - 0, state.ship.y - 0);
  }

  function refineIce() {
    // Ice in the hold is refined into fuel automatically when it helps.
    if (state.cargo.ice <= 0 || state.fuel >= FUEL_MAX) return;
    const space = FUEL_MAX - state.fuel;
    const take = Math.min(state.cargo.ice, space);
    if (take > 0) {
      state.cargo.ice -= take;
      state.fuel += take;
    }
  }

  function startScan(planet) {
    if (state.scan || state.ship.landed || state.over) return;
    const d = Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y) - planet.radius;
    if (d > SCAN_RANGE) return;
    if (state.fuel < SCAN_FUEL_COST) return;
    state.scan = { planet, progress: 0 };
  }

  function finishScan() {
    const p = state.scan.planet;
    state.scan = null;
    state.fuel = Math.max(0, state.fuel - SCAN_FUEL_COST);
    if (p.scanned) {
      log(`再次扫描${p.name}：数据已在星图上。`);
      return EVENT_DISCOVERY;
    }
    p.scanned = true;
    state.cargo.data += p.dataYield;
    addScore(p.dataYield);
    const relicNote = p.hasRelic ? '探测到异常信号——地下深处有信标碎片的能量特征！' : '';
    p.yieldText = `钛 ${p.titaniumYield} · 冰 ${p.iceYield} · 数据 ${p.dataYield}` + (p.hasRelic ? ' · 信标信号！' : '');
    log(`扫描完成：${p.name}（${p.typeLabel}），${p.yieldText}。${relicNote}`);
    return EVENT_DISCOVERY;
  }

  function land(planet) {
    if (state.ship.landed || state.over) return 0;
    const d = Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y) - planet.radius;
    if (d > LAND_RANGE) return 0;
    if (state.fuel < LAND_FUEL_COST) {
      log('燃料不足，无法登陆。');
      return EVENT_ALARM;
    }
    state.fuel -= LAND_FUEL_COST;
    state.ship.landed = planet;
    state.ship.vx = 0;
    state.ship.vy = 0;
    planet.landed = true;
    const rng = createRandom(hashString(planet.name + state.seed + state.day));
    const finds = LANDING_FINDS[planet.type] || LANDING_FINDS.rocky;
    const find = finds[Math.floor(rng.next() * finds.length)];
    const fx = find[1];
    if (fx.titanium) state.cargo.titanium += fx.titanium;
    if (fx.ice) state.cargo.ice += fx.ice;
    if (fx.data) {
      state.cargo.data += fx.data;
      addScore(fx.data);
    }
    if (fx.hull) state.hull = clamp(state.hull + fx.hull, 0, HULL_MAX);
    if (planet.hasRelic) {
      planet.hasRelic = false;
      state.cargo.relics += 1;
      addScore(250);
      log(`登陆${planet.name}：${find[0]}`);
      log(`重大发现！在${planet.name}地下找到远古信标碎片（${state.cargo.relics}/${RELICS_TO_WIN}）。`);
      if (state.cargo.relics >= RELICS_TO_WIN) {
        log('三块碎片集齐！立即返回归雁站，完成任务。');
      }
      return EVENT_LAND | EVENT_DISCOVERY;
    }
    log(`登陆${planet.name}：${find[0]}`);
    return EVENT_LAND;
  }

  function takeoff() {
    if (!state.ship.landed || state.over) return;
    if (state.fuel < TAKEOFF_FUEL_COST) {
      log('燃料不足，无法起飞——先精炼冰水，或等待救援（任务失败边缘）。');
      return;
    }
    state.fuel -= TAKEOFF_FUEL_COST;
    const p = state.ship.landed;
    state.ship.landed = null;
    state.ship.x = p.x + Math.cos(p.angle) * (p.radius + 40);
    state.ship.y = p.y + Math.sin(p.angle) * (p.radius + 40);
    state.ship.vx = 0;
    state.ship.vy = 0;
    log(`离开${p.name}，回到轨道。`);
  }

  function dock() {
    if (state.ship.docked || state.over) return 0;
    if (stationDistance() > DOCK_RANGE) return 0;
    state.ship.docked = true;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.fuel = FUEL_MAX;
    state.hull = HULL_MAX;
    // Sell titanium for data credits at the station.
    if (state.cargo.titanium > 0) {
      const earned = state.cargo.titanium * 5;
      state.cargo.data += earned;
      addScore(earned);
      log(`在${STORY.stationName}补给：燃料、船体已恢复，钛矿兑换数据 +${earned}。`);
      state.cargo.titanium = 0;
    } else {
      log(`在${STORY.stationName}补给：燃料、船体已恢复。`);
    }
    if (state.cargo.relics >= RELICS_TO_WIN) {
      state.won = true;
      state.over = true;
      log('任务完成！三块信标碎片已送达归雁站。');
      return EVENT_DOCK | EVENT_WIN;
    }
    return EVENT_DOCK;
  }

  function undock() {
    if (!state.ship.docked) return;
    state.ship.docked = false;
    state.ship.x = 150;
    state.ship.y = 0;
    log('离开归雁站，继续探索。');
  }

  /** One fixed step of the simulation. Returns event bits. */
  function step(dt, input) {
    if (state.over) return 0;
    let events = 0;
    const ship = state.ship;

    // The mission clock only runs while flying free.
    if (!ship.landed && !ship.docked) {
      state.timeInDay += dt;
      if (state.timeInDay >= DAY_SECONDS) {
        state.timeInDay -= DAY_SECONDS;
        state.day += 1;
        if (state.day > MISSION_DAYS) {
          state.over = true;
          state.overReason = 'time';
          log(`第 ${MISSION_DAYS} 天结束，任务时限已到，未能带回碎片。`);
          return EVENT_OVER;
        }
        if (state.day === 20) log('第 20 天：任务时限只剩 10 天，注意燃料与返航。');
      }
    }

    if (ship.landed) {
      // Landed: the ship waits; take-off is an explicit action.
      return 0;
    }
    if (ship.docked) {
      return 0;
    }

    // Steering: turn, thrust (burns fuel), brake.
    ship.angle += input.turn * TURN_RATE * dt;
    const thrusting = input.thrust && state.fuel > 0;
    if (thrusting) {
      ship.vx += Math.cos(ship.angle) * THRUST_ACCEL * dt;
      ship.vy += Math.sin(ship.angle) * THRUST_ACCEL * dt;
      state.fuel = Math.max(0, state.fuel - THRUST_FUEL_PER_SEC * dt);
      spawnThrustParticles();
    }
    if (input.brake) {
      ship.vx *= Math.max(0, 1 - 2.2 * dt);
      ship.vy *= Math.max(0, 1 - 2.2 * dt);
    }

    // Gravity: every planet pulls; a close pass is a free slingshot.
    for (const p of state.planets) {
      const dx = p.x - ship.x;
      const dy = p.y - ship.y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2) || 1;
      const pull = (GRAVITY_STRENGTH * p.radius) / Math.max(d2, p.radius * p.radius * 4);
      ship.vx += (dx / d) * pull * dt;
      ship.vy += (dy / d) * pull * dt;
    }

    // Drag and soft speed cap.
    const dragK = Math.max(0, 1 - DRAG * dt);
    ship.vx *= dragK;
    ship.vy *= dragK;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > MAX_SPEED) {
      ship.vx = (ship.vx / speed) * MAX_SPEED;
      ship.vy = (ship.vy / speed) * MAX_SPEED;
    }

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // Stay inside the system; the edge pushes back gently.
    const r = Math.hypot(ship.x, ship.y);
    if (r > WORLD_RADIUS) {
      ship.x = (ship.x / r) * WORLD_RADIUS;
      ship.y = (ship.y / r) * WORLD_RADIUS;
      ship.vx *= -0.3;
      ship.vy *= -0.3;
    }

    // Scanning in progress.
    if (state.scan) {
      const p = state.scan.planet;
      const d = Math.hypot(p.x - ship.x, p.y - ship.y) - p.radius;
      if (d > SCAN_RANGE + 60) {
        state.scan = null;
        log('扫描中断：已飞出扫描范围。');
      } else {
        state.scan.progress += dt / SCAN_TIME;
        if (state.scan.progress >= 1) events |= finishScan();
      }
    }

    // Asteroid collisions.
    for (const a of state.asteroids) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.angle += a.spin * dt;
      const ad = Math.hypot(a.x - ship.x, a.y - ship.y);
      if (ad < a.radius + SHIP_RADIUS) {
        state.hull = clamp(state.hull - 12, 0, HULL_MAX);
        // Bounce the ship away from the rock.
        const nx = (ship.x - a.x) / (ad || 1);
        const ny = (ship.y - a.y) / (ad || 1);
        ship.vx = nx * 220;
        ship.vy = ny * 220;
        ship.x = a.x + nx * (a.radius + SHIP_RADIUS + 2);
        ship.y = a.y + ny * (a.radius + SHIP_RADIUS + 2);
        log(`撞上小行星！船体 -12（剩余 ${Math.round(state.hull)}）。`);
        events |= EVENT_HIT;
        if (state.hull <= 0) {
          state.over = true;
          state.overReason = 'hull';
          log('船体损毁，萤火号失去了动力。');
          return events | EVENT_OVER;
        }
      }
    }

    // Out of fuel while adrift: the run ends.
    if (state.fuel <= 0 && speed < 8 && !state.scan) {
      state.over = true;
      state.overReason = 'fuel';
      log('燃料耗尽，萤火号漂流在黑暗中，救援信号已发出……任务失败。');
      return events | EVENT_OVER;
    }
    if (state.fuel <= 15 && !state.alarmGiven) {
      state.alarmGiven = true;
      log('警告：燃料低于 15，尽快返回归雁站或登陆冰封星球补充。');
      events |= EVENT_ALARM;
    }
    if (state.fuel > 20) state.alarmGiven = false;

    // Auto-refine ice into fuel as space allows.
    refineIce();

    // Particles age out.
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    // Selection: the nearest planet within sensor range.
    state.selected = nearestPlanet(ship.x, ship.y, SENSOR_RANGE);
    return events;
  }

  function spawnThrustParticles() {
    const ship = state.ship;
    const back = ship.angle + Math.PI;
    for (let i = 0; i < 2; i++) {
      state.particles.push({
        x: ship.x + Math.cos(back) * 16 + (Math.random() - 0.5) * 6,
        y: ship.y + Math.sin(back) * 16 + (Math.random() - 0.5) * 6,
        vx: Math.cos(back) * 120 + (Math.random() - 0.5) * 40,
        vy: Math.sin(back) * 120 + (Math.random() - 0.5) * 40,
        life: 0.5,
        maxLife: 0.5,
        size: 2.5 + Math.random() * 2,
      });
    }
    if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
  }

  function reset(seed) {
    const fresh = freshState();
    Object.keys(fresh).forEach((k) => {
      state[k] = fresh[k];
    });
    generate(seed);
  }

  return {
    state,
    generate,
    reset,
    step,
    startScan,
    land,
    takeoff,
    dock,
    undock,
    nearestPlanet,
    stationDistance,
    log,
    get score() {
      return state.score;
    },
  };
}
