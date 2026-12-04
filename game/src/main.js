// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between title, play, paused, win and game-over screens.
//
// ?seed=N fixes the star system. ?shot=cover|flight|surface|complete (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_ALARM, EVENT_DISCOVERY, EVENT_DOCK, EVENT_HIT, EVENT_LAND, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_LAND, ACTION_MAP, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createRandom } from './random.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, createRenderer } from './render.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'starfarer-voyage-best';
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
world.generate(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function runShot(name) {
  const ui = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, { ...ui, time: performance.now() / 1000, best: readBest() });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let mapOpen = false;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let thrusting = false;
  let timeSec = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset(seed);
    accumulator = 0;
    mapOpen = false;
    screen = SCREEN_PLAY;
    announce('Playing. Explore the Zhulong system.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won ? `Mission complete. Score ${world.state.score}.` : `Mission failed. Score ${world.state.score}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_DISCOVERY) audio.discovery();
    if (events & EVENT_LAND) audio.land();
    if (events & EVENT_DOCK) audio.dock();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_ALARM) audio.alarm();
    if (events & EVENT_WIN) {
      audio.fanfare();
      endGame(true);
    } else if (events & EVENT_OVER) {
      endGame(false);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const on = audio.toggle();
      announce(on ? 'Sound on.' : 'Sound off.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        audio.setThrust(false);
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_MAP) {
      mapOpen = !mapOpen;
      audio.blip();
    }
    if (actions & ACTION_SCAN) {
      const target = world.state.selected;
      if (target) {
        audio.scan();
        world.startScan(target);
      }
    }
    if (actions & ACTION_LAND) {
      const s = world.state;
      if (s.ship.landed) {
        world.takeoff();
        audio.blip();
      } else if (s.ship.docked) {
        world.undock();
        audio.blip();
      } else if (world.stationDistance() < 200) {
        handleEvents(world.dock());
      } else if (s.selected) {
        handleEvents(world.land(s.selected));
      }
    }
    const click = input.takeClick();
    if (click && screen === SCREEN_PLAY) {
      audio.unlock();
      // A click selects the nearest planet under the cursor (world coords).
      const wx = click.x - 640 + world.state.camera.x;
      const wy = click.y - 400 + world.state.camera.y;
      const hit = world.nearestPlanet(wx, wy, 60);
      if (hit) {
        world.state.selected = hit;
        audio.blip();
      }
    }
  }

  function step() {
    const s = world.state;
    if (screen === SCREEN_TITLE) return;
    const inputState = {
      turn: input.turn(),
      thrust: input.thrusting() && !mapOpen,
      brake: input.braking(),
    };
    thrusting = inputState.thrust && s.fuel > 0 && !s.ship.landed && !s.ship.docked;
    audio.setThrust(thrusting);
    const events = world.step(STEP, inputState);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    timeSec += dt;
    handleActions();
    if (screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      audio.setThrust(false);
    }
    renderer.draw(world.state, {
      screen,
      mapOpen,
      thrusting: screen === SCREEN_PLAY && thrusting,
      time: timeSec,
      best,
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    }
  });

  announce('Starfarer Voyage. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
