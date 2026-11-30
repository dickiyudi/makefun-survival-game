// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the world. ?shot=play|night|title|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createAudio } from './audio.js';
import {
  EVENT_CHOP, EVENT_COOK, EVENT_CRAFT, EVENT_DAY, EVENT_DRINK, EVENT_EAT,
  EVENT_FIRE, EVENT_HIT, EVENT_HOWL, EVENT_HURT, EVENT_NIGHT, EVENT_OVER,
  EVENT_PICKUP, EVENT_SLEEP, EVENT_SPLASH, EVENT_WOLF_DIE, createWorld,
  resetWorld, stepWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_CRAFT, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best, { craftOpen: false }, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let craftOpen = false;
  let accumulator = 0;
  let last = performance.now();
  let nearFire = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function playEvents(events) {
    if (events & EVENT_HIT) audio.swing();
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_DRINK) audio.drink();
    if (events & EVENT_SPLASH) audio.splash();
    if (events & EVENT_COOK) audio.fire();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_FIRE) audio.fire();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_WOLF_DIE) audio.wolfDie();
    if (events & EVENT_HOWL) audio.howl();
    if (events & EVENT_DAY) audio.dayChime();
    if (events & EVENT_NIGHT) audio.nightFall();
    if (events & EVENT_SLEEP) audio.dayChime();
    if (events & EVENT_OVER) audio.gameOver();
  }

  function startGame() {
    resetWorld(world);
    accumulator = 0;
    craftOpen = false;
    screen = SCREEN_PLAY;
    announce('Playing. Survive the hollow.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    craftOpen = false;
    if (world.score > best) {
      best = world.score;
      saveBest(best);
    }
    announce(`Game over. ${world.overReason} Score ${world.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CRAFT && screen === SCREEN_PLAY) {
      craftOpen = !craftOpen;
      announce(craftOpen ? 'Crafting menu open.' : 'Crafting menu closed.');
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      if (craftOpen) {
        craftOpen = false;
        announce('Crafting menu closed.');
      } else {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The hollow lives behind the title: the world idles, rain may fall. If the
      // idle survivor is killed while the title sits open, the hollow starts over.
      if (world.gameOver) resetWorld(world);
      stepWorld(world, STEP, {
        moveX: 0, moveY: 0, attack: false, gather: false,
        eat: null, drink: false, cook: false, craft: null, rest: false, torchToggle: false,
      });
      return;
    }
    const frameInput = input.read(renderer.toWorld, craftOpen);
    const events = stepWorld(world, STEP, frameInput);
    playEvents(events);
    const fireNear = world.campfires.some((f) => Math.hypot(f.x - world.player.x, f.y - world.player.y) < 140);
    if (fireNear && !nearFire) audio.startCrackle();
    else if (!fireNear && nearFire) audio.stopCrackle();
    nearFire = fireNear;
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HURT) announce(`A wolf bit you! Health ${Math.ceil(world.player.hp)}.`);
    else if (events & EVENT_NIGHT) announce('Night falls. The wolves are out — stay by the fire!');
    else if (events & EVENT_DAY) announce(`Day ${world.day}. You survived the night.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    audio.unlock();
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best, { craftOpen }, dt);
  }

  // Leaving the tab pauses a running game rather than letting wolves bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('WILDHOLLOW. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
