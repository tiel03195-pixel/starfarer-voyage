// Staged scenes for screenshots: each one drives the real world code into
// a state worth showing (?shot=cover|flight|surface|complete&seed=N), paints
// it twice and sets window.__shotReady. Nothing here is faked art — every
// pixel comes from the game's own renderer.
import { SCREEN_PLAY } from './render.js';

function setLog(world, entries) {
  world.state.log.length = 0;
  for (const [day, text] of entries) world.state.log.push({ day, text });
}

/**
 * Stage one named scene on the world and return the UI flags to paint it
 * with ({ mapOpen, thrusting, screen }). The caller paints twice.
 */
export function stageShot(name, world) {
  const s = world.state;
  const ship = s.ship;

  if (name === 'cover') {
    // Star chart open over a busy system: several worlds scanned, the ship
    // mid-route, the log full of finds.
    const scanned = [0, 1, 3, 4, 6];
    scanned.forEach((i) => {
      const p = s.planets[i];
      p.scanned = true;
      p.yieldText = `钛 ${p.titaniumYield} · 冰 ${p.iceYield} · 数据 ${p.dataYield}` + (p.hasRelic ? ' · 信标信号！' : '');
    });
    ship.x = s.planets[2].x * 0.55;
    ship.y = s.planets[2].y * 0.55;
    ship.vx = 120;
    ship.vy = -60;
    ship.angle = -0.6;
    s.camera.x = ship.x;
    s.camera.y = ship.y;
    s.fuel = 62;
    s.hull = 88;
    s.day = 7;
    s.cargo = { titanium: 8, ice: 6, data: 145, relics: 1 };
    s.score = 480;
    setLog(world, [
      [7, '扫描完成：雾海（海洋行星），钛 3 · 冰 2 · 数据 30。'],
      [7, '登陆青瓷：林冠层回荡着陌生的鸣叫，生物数据 +30。'],
      [6, '重大发现！在熔炉地下找到远古信标碎片（1/3）。'],
      [5, '扫描完成：烛龙（岩质行星），钛 10 · 冰 2 · 数据 22。'],
      [4, '在归雁站补给：燃料、船体已恢复，钛矿兑换数据 +40。'],
      [3, '撞上小行星！船体 -12（剩余 88）。'],
      [2, '扫描完成：霜镜（冰封行星），钛 1 · 冰 14 · 数据 18。'],
      [1, '任务开始：萤火号离开归雁站，驶入烛龙星系。'],
    ]);
    return { screen: SCREEN_PLAY, mapOpen: true, thrusting: false };
  }

  if (name === 'flight') {
    // Mid-flight beside a ringed gas giant, engines burning, scan sweeping.
    const giant = s.planets.find((p) => p.type === 'gas') || s.planets[2];
    giant.scanned = true;
    giant.yieldText = `钛 ${giant.titaniumYield} · 冰 ${giant.iceYield} · 数据 ${giant.dataYield}` + (giant.hasRelic ? ' · 信标信号！' : '');
    const a = Math.atan2(-giant.y, -giant.x);
    ship.x = giant.x + Math.cos(a + 0.9) * (giant.radius + 190);
    ship.y = giant.y + Math.sin(a + 0.9) * (giant.radius + 190);
    ship.angle = Math.atan2(giant.y - ship.y, giant.x - ship.x);
    ship.vx = Math.cos(ship.angle) * 200;
    ship.vy = Math.sin(ship.angle) * 200;
    s.camera.x = ship.x;
    s.camera.y = ship.y;
    s.selected = giant;
    s.scan = { planet: giant, progress: 0.55 };
    s.fuel = 74;
    s.hull = 96;
    s.day = 5;
    s.cargo = { titanium: 4, ice: 2, data: 88, relics: 0 };
    s.score = 210;
    setLog(world, [
      [5, '扫描中：银帆（气态巨行星）……云层深处有异常读数。'],
      [4, '登陆霜镜：冰盖下是纯净的水冰，精炼后可作燃料。'],
      [3, '扫描完成：烛龙（岩质行星），钛 10 · 冰 2 · 数据 22。'],
      [2, '在归雁站补给：燃料、船体已恢复。'],
      [1, '任务开始：萤火号离开归雁站，驶入烛龙星系。'],
    ]);
    return { screen: SCREEN_PLAY, mapOpen: false, thrusting: true };
  }

  if (name === 'surface') {
    // Landed on a world, the discovery banner up, the log telling the story.
    const target = s.planets.find((p) => p.hasRelic) || s.planets[1];
    target.scanned = true;
    target.landed = true;
    target.hasRelic = false;
    target.yieldText = `钛 ${target.titaniumYield} · 冰 ${target.iceYield} · 数据 ${target.dataYield} · 信标信号！`;
    ship.landed = target;
    ship.x = target.x;
    ship.y = target.y;
    s.camera.x = target.x;
    s.camera.y = target.y;
    s.fuel = 41;
    s.hull = 82;
    s.day = 11;
    s.cargo = { titanium: 12, ice: 4, data: 260, relics: 2 };
    s.score = 940;
    setLog(world, [
      [11, '重大发现！在赤砂地下找到远古信标碎片（2/3）。'],
      [11, `登陆${target.name}：沙丘下埋着一座古代驿站的残骸。`],
      [9, '扫描完成：雾海（海洋行星），钛 3 · 冰 2 · 数据 30。'],
      [8, '登陆青瓷：林冠层回荡着陌生的鸣叫，生物数据 +30。'],
      [6, '重大发现！在熔炉地下找到远古信标碎片（1/3）。'],
      [4, '在归雁站补给：燃料、船体已恢复，钛矿兑换数据 +40。'],
      [1, '任务开始：萤火号离开归雁站，驶入烛龙星系。'],
    ]);
    return { screen: SCREEN_PLAY, mapOpen: false, thrusting: false };
  }

  if (name === 'complete') {
    // Mission complete: all three fragments home, full log, final score.
    s.planets.forEach((p, i) => {
      if (i < 6) {
        p.scanned = true;
        p.yieldText = `钛 ${p.titaniumYield} · 冰 ${p.iceYield} · 数据 ${p.dataYield}`;
      }
    });
    ship.docked = true;
    ship.x = 0;
    ship.y = 0;
    s.camera.x = 0;
    s.camera.y = 0;
    s.fuel = 100;
    s.hull = 100;
    s.day = 16;
    s.cargo = { titanium: 0, ice: 2, data: 512, relics: 3 };
    s.score = 1890;
    s.won = true;
    s.over = true;
    setLog(world, [
      [16, '任务完成！三块信标碎片已送达归雁站。'],
      [16, '在归雁站补给：燃料、船体已恢复，钛矿兑换数据 +55。'],
      [15, '重大发现！在长夜地下找到远古信标碎片（3/3）。'],
      [11, '重大发现！在赤砂地下找到远古信标碎片（2/3）。'],
      [6, '重大发现！在熔炉地下找到远古信标碎片（1/3）。'],
      [4, '扫描完成：烛龙（岩质行星），钛 10 · 冰 2 · 数据 22。'],
      [1, '任务开始：萤火号离开归雁站，驶入烛龙星系。'],
    ]);
    return { screen: 'win', mapOpen: false, thrusting: false };
  }

  // Unknown name: plain play scene.
  return { screen: SCREEN_PLAY, mapOpen: false, thrusting: false };
}
