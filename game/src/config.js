// Tuning and fiction constants for Starfarer Voyage （星渊远航）.
// One small job: every number the game balances on lives here, so the
// rest of the code reads intent instead of magic numbers.
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const STEP = 1 / 60; // fixed simulation step

// Physics: the ship drifts. Thrust is a decision because it burns fuel.
export const THRUST_ACCEL = 240; // px/s^2 at full thrust
export const THRUST_FUEL_PER_SEC = 5.0;
export const TURN_RATE = 3.4; // rad/s
export const MAX_SPEED = 420; // px/s, soft cap by drag
export const DRAG = 0.12; // per second, keeps drift readable
export const SHIP_RADIUS = 14;

// Resources.
export const FUEL_MAX = 100;
export const HULL_MAX = 100;
export const SCAN_FUEL_COST = 2;
export const LAND_FUEL_COST = 5;
export const TAKEOFF_FUEL_COST = 5;
export const MISSION_DAYS = 30; // the clock that ends the run
export const DAY_SECONDS = 25; // one mission day per 25 s of flight
export const RELICS_TO_WIN = 3;
export const START_FUEL = 100;
export const START_HULL = 100;

// Scanning and landing.
export const SCAN_RANGE = 260; // px from a planet centre
export const SCAN_TIME = 1.6; // seconds to hold a scan
export const LAND_RANGE = 70; // px from a planet centre (edge distance)
export const DOCK_RANGE = 90; // px from the home station
export const SENSOR_RANGE = 520; // planets inside this show a hint

// World scale.
export const WORLD_RADIUS = 2600; // planets live inside this circle
export const GRAVITY_STRENGTH = 9000; // planet pull, px^3/s^2-ish
export const ASTEROID_COUNT = 26;

// Scoring.
export const SCORE_PER_DATA = 10;
export const SCORE_PER_RELIC = 250;
export const SCORE_PER_CARGO = 5;

// Colours of the fiction: deep indigo space, warm amber UI, cyan scans.
export const COLORS = {
  spaceTop: '#070b1d',
  spaceBottom: '#0d1533',
  nebulaA: 'rgba(88, 60, 180, 0.20)',
  nebulaB: 'rgba(20, 120, 140, 0.16)',
  nebulaC: 'rgba(190, 80, 90, 0.12)',
  hudPanel: 'rgba(6, 12, 28, 0.78)',
  hudBorder: 'rgba(120, 180, 255, 0.35)',
  hudText: '#dfe9ff',
  hudDim: '#8fa3c8',
  accent: '#ffc857',
  accentDim: '#c98f2e',
  cyan: '#5fe8ff',
  green: '#7dffa8',
  red: '#ff6b6b',
  fuel: '#ffb347',
  hull: '#7dffa8',
};

// Planet name pools. All names are invented for this game.
export const PLANET_NAMES = [
  '烛龙', '霜镜', '熔炉', '青瓷', '雾海', '赤砂', '幽谷', '银帆', '长夜',
  '琥珀', '潮汐', '孤灯', '苔原', '蜂巢', '回声', '砚台',
];
export const PLANET_TYPES = [
  { key: 'rocky', label: '岩质行星', labelEn: 'ROCKY' },
  { key: 'ice', label: '冰封行星', labelEn: 'FROZEN' },
  { key: 'volcanic', label: '火山行星', labelEn: 'VOLCANIC' },
  { key: 'desert', label: '沙漠行星', labelEn: 'DESERT' },
  { key: 'ocean', label: '海洋行星', labelEn: 'OCEAN' },
  { key: 'jungle', label: '丛林行星', labelEn: 'JUNGLE' },
  { key: 'gas', label: '气态巨行星', labelEn: 'GAS GIANT' },
  { key: 'barren', label: '荒芜行星', labelEn: 'BARREN' },
];

// The story beats the log tells as the run goes on.
export const STORY = {
  shipName: '萤火号',
  shipNameEn: 'FFV FIREFLY',
  systemName: '烛龙星系',
  systemNameEn: 'ZHULONG SYSTEM',
  stationName: '归雁站',
  stationNameEn: 'HOMESTEAD STATION',
  mission:
    '烛龙星系深处藏着三块远古信标碎片。驾驶萤火号出发，扫描每一颗星球，' +
    '登陆采集，带齐三块碎片回到归雁站——在 30 天的任务时限之内。',
  missionEn:
    'Three ancient beacon fragments hide in the Zhulong system. Scan every world, ' +
    'land and harvest, and bring all three home to Homestead Station within 30 days.',
};
