import { DataTexture, HalfFloatType, LinearFilter, OrthographicCamera, RenderTarget, RGBAFormat, Scene, UnsignedByteType } from 'three/webgpu';
import { flags, lab, makeRandom, setReady } from '../../src/lab/hooks.js';
import { boot } from '../../src/lab/renderer.js';
import { startLoop } from '../../src/lab/clock.js';
import { mountChrome, showNoGL } from '../../src/lab/chrome.js';
import { createSound } from '../../src/lab/sound.js';
import { createCursor } from '../../src/lab/cursor.js';
import { weave } from '../../src/lab/speed.js';
import { gesture } from '../../src/lab/try.js';
import { createPace } from '../../src/lab/pace.js';
import { carve } from './letters.js';
import { createBed } from './bed.js';
import { createLife } from './life.js';
import { createGarden, FIREFLIES, IVY, TILT, WRITERS } from './garden.js';
import { lastDay, OLD, strokes, TURN } from './year.js';
import { createMeadow } from './meadow.js';
import { FLIP, inkAt, lightAt, MOMENTS, nameAt, nearest, START } from './day.js';
import { voices, guards } from './sound.js';
import { chordNote, tune } from './piano.js';
import poster from './thumb.webp';
import './style.css';

const DT = 1 / 60;
const MAX = 24;
const REST = 0.56; // how far the garden grows by itself; flowers need a hand
const COS = Math.cos(TILT);
const tidy = (s) => [...(s ?? '').normalize('NFC').replace(/[^\p{L}\p{N}\p{M} !?&.'-]/gu, '').replace(/\s+/g, ' ')].slice(0, MAX).join('');

mountChrome({ title: 'Overgrown' });
const stage = document.getElementById('stage');
const plot = document.getElementById('plot');
const field = document.getElementById('word');
const title = document.getElementById('grown');
const reduced = flags.reducedMotion;
const handed = !!document.querySelector('.lab-loader'); // the loader is on screen: start lit, it fades into us
const lead = document.getElementById('lead');
const foot = document.getElementById('foot');
let word = tidy(new URLSearchParams(location.search).get('word')).trim() || (lastDay && !flags.freeze ? OLD : 'Grow');
field.value = word;
title.textContent = word;

const created = await boot(stage, (el) => showNoGL(el, { poster }));
if (!created) document.documentElement.classList.add('no-garden');
else {
  const { renderer, backend } = created;
  const sound = createSound({ voices, guards, bed: createBed, volume: 0.5, accent: '#B5D84A', maxVoices: 9 });
  if (!flags.freeze) tune();
  const map = () => {
    const t = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType);
    t.minFilter = t.magFilter = LinearFilter;
    return t;
  };
  const shapeMap = map();
  const lifeMap = map();
  const picture = () => new RenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  const relief = picture();
  const light = picture();
  const small = Math.min(innerWidth, innerHeight) < 500;
  const garden = createGarden({ shape: shapeMap, life: lifeMap, relief: relief.texture, lightMap: light.texture, blades: small ? 15000 : 32000, flowers: small ? 180 : 320, drops: small ? 150 : 340 });
  // Sharp enough for leaves this small; more pixels would only cost frames.
  if (!flags.freeze && renderer.getPixelRatio() > 1.5) {
    renderer.setPixelRatio(1.5);
    renderer.setSize(innerWidth, innerHeight);
  }
  const { U, C } = garden;
  const life = createLife();
  const scene = new Scene();
  scene.add(garden.plane, garden.mossMesh, garden.flowerMesh, garden.butterfly, garden.front, garden.fireflies, garden.stalk, garden.fluff, ...garden.shower);
  const passes = [[relief, garden.reliefPass], [light, garden.lightPass]].map(([target, mesh]) => {
    const s = new Scene();
    s.add(mesh);
    return [target, s];
  });
  const camera = new OrthographicCamera(-1, 1, 0.5, -0.5, 0, 12);
  camera.position.set(0, -5 * Math.sin(TILT), 5 * COS);
  camera.lookAt(0, 0, 0);

  let aspect = 1;
  let view = null;
  let drawn = 0; // frames since the layout
  let flowers = [];
  let extent = { left: -0.5, right: 0.5, y: 0 };
  let simT = 0;
  let born = 0; // when this word was planted
  // The weather: null → { t, x, y, let: null | time it was let go, short }.
  let rain = null;
  let wave = null; // the bloom spreading after rain: { t, x, y }
  let wet = 0;
  let soak = 0; // the wall itself: wets in seconds, dries slowly
  let breeze = 0;
  let day = START; // the light follows `goal`, which a hand or the slider sets
  let goal = START;
  let pace_ = 0;
  let nightfall = false;
  let turn = null; // the old year becoming the new one: { t, next, changed, dawned, bloomed }
  let writers = [];
  let sunTouched = false;
  let bloomedAt = 0;
  let lit = 0; // the wall behind the words follows their colour, a blink later
  let bugs = [];
  let gold = 1;
  let look = 0;
  let fly = null; // the butterfly: { x, y, z, turn, to, t, rest }
  let nextFly = 4.5;
  let rnd = makeRandom(31);

  // Words on the wall and flowers in the hand keep out of each other's way.
  const keepOut = (q, room = 0.03) => {
    const o = { ...q };
    for (const b of [U.calm.value, U.calm2.value]) {
      if (Math.abs(o.x - b.x) > b.z + room || Math.abs(o.y - b.y) > b.w + room) continue;
      o.y = b.y > extent.y ? b.y - b.w - room : b.y + b.w + room;
    }
    return o;
  };
  let carvedNow = null;
  const meadow = createMeadow({
    garden,
    life,
    flowers: () => flowers,
    carved: () => carvedNow,
    extent: () => extent,
    random: () => rnd(),
    play: (name, { x }) => sound.play(name, { t: simT, x: (x / aspect) * 2, tuned: name === 'bloom', ...(name === 'bloom' ? { f: chordNote((x - extent.left) / Math.max(0.1, extent.right - extent.left), simT) } : {}) }),
    keepOut,
  });

  await document.fonts.load('800 100px Inter').catch(() => {});

  // The box is as wide as what is in it.
  const fitField = () => (field.style.width = `${Math.min(innerWidth < 640 ? 14 : 19, Math.max(6, [...field.value].length + 0.8))}ch`);
  const plantWord = (keepTurn = false) => {
    if (!keepTurn) turn = null;
    const place = { y: aspect < 1 ? 0.1 : innerHeight < 480 ? 0 : 0.05, width: aspect * (aspect < 1 ? 0.82 : 0.72), height: aspect < 1 ? 0.24 : 0.4, block: aspect < 1 ? 0.45 : innerHeight < 480 ? 0.5 : 0.46 };
    let carved = carve(word, view, place);
    if (carved.lines > 1) {
      place.y -= aspect < 1 ? 0.03 : 0.028; // a block stands a little lower, clear of the line above it
      carved = carve(word, view, place);
    }
    shapeMap.dispose();
    shapeMap.image = { data: carved.data, width: carved.w, height: carved.h };
    shapeMap.needsUpdate = true;
    life.resize(view, carved);
    lifeMap.dispose();
    lifeMap.image = { data: life.data, width: life.cols, height: life.rows };
    flowers = garden.sow(carved, makeRandom(9), view);
    const { left, right } = carved;
    extent = { left, right, y: place.y, tall: carved.tall, size: carved.size };
    fitField();
    title.textContent = word;
    carvedNow = carved;
    U.middle.value.set((left + right) / 2, place.y, 0, 0);
    meadow.reset(simT);
    hatch();
    rain = wave = null;
    born = simT;
    if (reduced) life.fill(REST);
  };
  const layout = () => {
    aspect = innerWidth / innerHeight;
    view = { wide: aspect * 1.04, tall: 1.06 / COS + 0.1 };
    camera.left = -aspect / 2;
    camera.right = aspect / 2;
    camera.updateProjectionMatrix();
    garden.plane.scale.set(view.wide, view.tall, 1);
    U.view.value.set(view.wide, view.tall, 0, 0);
    relief.setSize(Math.round((900 * view.wide) / view.tall), 900);
    light.setSize(Math.round((600 * view.wide) / view.tall), 600);
    drawn = 0;
    U.aspect.value = aspect;
    // Keep leaf shadows off the words on the wall.
    const calm = (el, u) => {
      const r = el.getBoundingClientRect();
      u.set((r.left + r.width / 2) / innerHeight - aspect / 2, (0.5 - (r.top + r.height / 2) / innerHeight) / COS, r.width / 2 / innerHeight + 0.01, r.height / 2 / innerHeight / COS + 0.012);
    };
    calm(lead, U.calm.value);
    calm(foot, U.calm2.value);
    const keep = (el, u) => {
      const r = el.getBoundingClientRect();
      u.set((r.left + r.width / 2) / innerHeight, 1 - (r.top + r.height / 2) / innerHeight, r.width / 2 / innerHeight, r.height / 2 / innerHeight);
    };
    keep(foot, U.free.value);
    keep(lead, U.free2.value);
    // Two branches reach into the corners, close to the lens: leaves in pairs along each stem.
    const leaf = makeRandom(17);
    const wideness = Math.min(1, 0.42 + aspect * 0.36);
    for (let i = 0; i < IVY; i++) {
      const low = i < 8;
      const k = low ? i / 7 : (i - 8) / 4;
      const side = i % 2 ? 1 : -1;
      const x = low ? -0.05 + k * 0.33 * wideness : aspect + 0.05 - k * 0.27 * wideness;
      // On a phone the lower corner belongs to the words, and the upper branch stays above them.
      const y = low ? (aspect < 1 ? -9 : 0.02 + k * 0.15) : (aspect < 1 ? 1.03 : 1.0) - k * 0.11;
      const along = low ? 0.42 : Math.PI + 0.38;
      U.ivy.array[i].set(x, y, along + side * (0.55 + leaf() * 0.35), (0.19 + leaf() * 0.09) * wideness);
    }
    plantWord();
  };

  // --- Hands ---
  const hands = new Map();
  let sunHand = null; // who is moving the sun: a drag { id, x, from } or 'slider'
  let marker = null;
  const spot = { x: 0, y: 0, on: 0 };
  // From the screen to the face of the letters.
  const at = (e) => ({ x: e.clientX / innerHeight - aspect / 2, y: (0.5 - e.clientY / innerHeight) / COS - 0.05 * Math.tan(TILT) });

  const sweep = (age, span, radius, amount, top) => {
    const e = age / span;
    if (e < 0 || e > 1.02) return;
    const x = extent.left - 0.05 + (extent.right - extent.left + 0.1) * e;
    const y = extent.y + Math.sin(e * 17) * extent.tall * 0.26;
    life.plant({ x, y }, { x, y }, radius, amount, top);
  };
  const overWord = (q) => q.x > extent.left - 0.06 && q.x < extent.right + 0.06 && Math.abs(q.y - extent.y) < extent.tall * 0.37 + 0.04;
  const startRain = (x, y, hand = null) => {
    if (reduced) return;
    rain = { t: simT, x, y, hand, pressed: !!hand?.down, id: [...hands].find(([, h]) => h === hand)?.[0], over: 0 };
    wave = null;
    sound.play('thunder', { t: simT });
  };
  const stopRain = () => {
    rain.over = simT;
    wave = { t: simT, x: rain.x, y: rain.y };
    sound.play('sun', { t: simT });
    if (fly) fly.rest = 0;
    else nextFly = Math.min(nextFly, simT + 0.6);
  };
  // The butterfly drifts in, sits on an open flower for a while, and leaves when a hand comes near.
  const flutter = () => {
    if (reduced) return;
    if (day > 0.72 && fly && !fly.leaving) [fly.visits, fly.rest, fly.to] = [0, 0, null]; // home before dark
    if (!fly) {
      if (simT < nextFly || day > 0.7) return;
      const side = rnd() < 0.5 ? -1 : 1;
      fly = { x: (side * aspect) / 2 + side * 0.08, y: 0.1 + rnd() * 0.3, z: 0.2, turn: 0, to: null, rest: 0, visits: 1 + Math.floor(rnd() * 3), beat: 0 };
    }
    const hand = !meadow.held && [...hands.values()].find((h) => Math.hypot(h.x - fly.x, h.y - fly.y) < 0.1);
    if (fly.rest > 0 && !hand) {
      fly.rest -= DT;
      fly.beat += DT * 2.4;
      return;
    }
    if (hand) [fly.rest, fly.to] = [0, null];
    if (!fly.to) {
      const open = flowers.filter((f) => f.open);
      if (fly.visits-- > 0 && open.length) fly.to = open[Math.floor(rnd() * open.length)];
      else [fly.to, fly.leaving] = [{ x: (fly.x > 0 ? 1 : -1) * (aspect / 2 + 0.15), y: 0.55 }, true];
    }
    const dx = fly.to.x - fly.x;
    const dy = fly.to.y - fly.y;
    const far = Math.hypot(dx, dy);
    const v = Math.min(0.42, 0.1 + far * 0.9);
    fly.x += ((dx / (far || 1)) * v + Math.sin(simT * 7.3) * 0.09 * Math.min(1, far * 4)) * DT;
    fly.y += ((dy / (far || 1)) * v + Math.cos(simT * 5.1) * 0.11 * Math.min(1, far * 4)) * DT;
    fly.z += ((far < 0.06 && !fly.leaving ? 0.1 : 0.2) - fly.z) * (1 - Math.exp(-4 * DT));
    fly.turn += (Math.atan2(-dx, Math.max(0.05, Math.abs(dy) + 0.05)) * 0.7 - fly.turn) * (1 - Math.exp(-5 * DT));
    fly.beat += DT * 26;
    if (far < 0.012) {
      if (fly.leaving) {
        fly = null;
        nextFly = simT + 16 + rnd() * 18;
      } else [fly.rest, fly.to] = [3 + rnd() * 4, null];
    }
  };

  // --- The turn of the year ---
  const beginTurn = () => {
    const next = String(+word + 1);
    if (reduced) {
      changeWord(next);
      return life.fill(1);
    }
    turn = { t: simT, next };
    meadow.reset(simT + 99);
    // Flowers that were moved or sown go with the others.
    for (const f of flowers) if (f.at < 0) garden.setFlower(f.i, f.x, f.y, null, (f.at = 0.05));
    const place = makeRandom(27);
    const n = small ? 100 : WRITERS;
    const { points, wide } = strokes(next, n);
    const size = Math.min(extent.tall * 0.73, (extent.right - extent.left) / wide) * 0.96;
    writers = points.map((p) => {
      const from = flowers.length ? flowers[Math.floor(place() * flowers.length)] : { x: 0, y: 0 };
      return { from: { x: from.x + (place() - 0.5) * 0.2, y: from.y - place() * 0.12 }, to: { x: (extent.left + extent.right) / 2 + p.x * size, y: extent.y + p.y * size }, bend: (place() - 0.5) * 0.5, late: place(), beat: 2.6 + place() * 1.2, seed: place(), off: { x: (place() - 0.5) * 0.9, y: 0.1 + place() * 0.45 } };
    });
  };
  const changeWord = (next) => {
    word = next;
    field.value = word;
    const url = new URL(location.href);
    url.searchParams.set('word', word);
    if (!flags.freeze) history.replaceState(null, '', url);
    plantWord(true);
  };
  const part = ([a, b], t) => {
    const e = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return e * e * (3 - 2 * e);
  };
  const turning = () => {
    const t = simT - turn.t;
    if (!turn.changed) for (const f of flowers) f.open = false;
    if (t > TURN.wither[0] && t < TURN.change) {
      life.wither(t < TURN.wither[1] + 0.4 ? DT * 0.46 : 1);
    }
    if (!turn.changed && t > TURN.change) {
      turn.changed = true;
      changeWord(turn.next);
      born = simT + TURN.grow[0] - TURN.change - 0.7; // the new numbers wait for the light
    }
    if (!turn.dawned && t > TURN.dawn) {
      turn.dawned = true;
      goal = 0;
      syncSun();
    }
    if (!turn.bloomed && t > TURN.bloom) {
      turn.bloomed = true;
      wave = { t: simT, x: (extent.left + extent.right) / 2, y: extent.y };
      sound.play('sun', { t: simT, wet: 0.6, tuned: true });
    }
    if (t > TURN.end) turn = null;
  };

  // Fireflies wander over the word, each with its own slow pulse, and drift toward a hand that is near.
  const swarm = () => {
    const wake = lightAt(day).night;
    if (!wake) return;
    const hand = [...hands.values()][0];
    bugs.forEach((b, i) => {
      const t = simT * b.pace + b.seed * 40;
      let x = b.x + Math.sin(t * 0.61) * 0.13 + Math.sin(t * 1.3 + 2) * 0.04;
      let y = b.y + Math.cos(t * 0.47) * 0.07 + Math.sin(t * 1.1) * 0.03;
      if (hand && i % 3) {
        const pull = 0.72 * Math.exp(-(Math.hypot(hand.x - x, hand.y - y) ** 2) / 0.09);
        x += (hand.x + Math.cos(t * 1.7) * 0.06 - x) * pull;
        y += (hand.y + Math.sin(t * 1.9) * 0.05 - y) * pull;
      }
      ({ x, y } = keepOut({ x, y }, 0.045));
      const ease = 1 - Math.exp(-1.5 * DT);
      b.px += (x - b.px) * ease;
      b.py += (y - b.py) * ease;
    });
  };

  function step() {
    simT += DT;
    // It follows a hand closely; by itself the light takes its time, so every colour on the way is seen.
    const tow = (goal - day) * (sunHand ? 9 : 2.4);
    pace_ += ((sunHand ? tow : Math.max(-0.24, Math.min(0.24, tow))) - pace_) * (1 - Math.exp(-(sunHand ? 30 : 5) * DT));
    day = Math.min(1, Math.max(0, day + pace_ * DT));
    if (Math.abs(goal - day) < 0.0008) [day, pace_] = [goal, 0];
    lit += ((day >= FLIP ? 1 : 0) - lit) * (1 - Math.exp(-16 * DT));
    swarm();
    const dark = lightAt(day).night;
    // The old year in bloom sees the sun go down by itself, unless someone has already moved it.
    if (word === OLD && !turn && !sunTouched && bloomedAt && simT - bloomedAt > 2.6) {
      bloomedAt = 0;
      if (reduced) beginTurn(); // no night in between: only the new year, in bloom
      else {
        goal = 1;
        syncSun();
      }
    }
    if (word === OLD && !turn && dark > 0.92 && !(rain && !rain.over) && !wave) beginTurn();
    if (turn) turning();
    // The bed of the hour, which now and then asks for a far note of the piano.
    const far = sound.air({ day, hand: breeze, rain: wet });
    if (far) sound.play('star', { t: simT, ...far, x: Math.random() * 1.6 - 0.8, wet: 0.9, tuned: true });
    if (dark > 0.6 && !nightfall) {
      nightfall = true;
      sound.play('sun', { t: simT, gain: 0.7, wet: 0.5, tuned: true });
    }
    if (dark < 0.3) nightfall = false;
    const age = simT - born;
    if (!reduced) {
      // The garden arrives by itself once the sun has reached the letters: two passes, left to right.
      sweep(age - 1.15, 2.1, 0.16 + extent.tall * 0.2, 0.06, REST);
      sweep(age - 1.8, 2.3, 0.2 + extent.tall * 0.25, 0.05, REST);
    }
    let on = null;
    let pull = 0; // how fast the hand moves, screen heights a second
    for (const h of hands.values()) {
      pull = Math.max(pull, Math.hypot(h.x - h.from.x, h.y - h.from.y) / DT);
      if (h.fresh > 0 || h.down) {
        if (!meadow.held) life.plant(h.from, h, h.down ? 0.1 : 0.085, h.down ? 0.07 : 0.05, 1);
        on = h;
      }
      // A quick hand past the dandelion is a gust of wind.
      const clock = meadow.stalk(simT);
      if (clock && !clock.blown && !meadow.held) {
        const [dx, dy] = [h.x - h.from.x, h.y - h.from.y];
        const near = Math.hypot(h.x - clock.head.x, h.y - clock.head.y);
        if ((near < 0.075 && Math.hypot(dx, dy) / DT > 0.85) || (near < 0.05 && h.down && h.held > 0.4)) meadow.blow(dx || -0.6, dy || 0.5, simT);
      }
      const moved = Math.hypot(h.x - h.from.x, h.y - h.from.y) > 0.0015;
      h.held = moved ? 0 : (h.held ?? 0) + DT;
      // Hold still over the word and a cloud comes. Move on, or let go, and the sun returns.
      // A resting mouse gets one shower, which passes; it must travel before the next. Pressing keeps it raining.
      if (h.spent && (h.down || Math.hypot(h.x - h.spent.x, h.y - h.spent.y) > 0.25) && simT - h.spent.t > (h.down ? 0.5 : 5)) h.spent = null;
      if (h.held > (h.down ? 0.55 : 1.1) && !rain && !wave && !h.spent && !meadow.held && overWord(h)) {
        startRain(h.x, h.y, h);
        h.spent = { x: h.x, y: h.y, t: simT };
      }
      if (rain?.hand === h && !rain.over && (moved || (rain.pressed ? !h.down : simT - rain.t > 3.2))) stopRain();
      h.fresh -= DT;
      h.from = { x: h.x, y: h.y };
    }
    if (marker?.on > 0) {
      life.plant(marker, marker, 0.11, 0.07, 1);
      marker.on -= DT;
      on = marker;
    }
    if (on) {
      Object.assign(spot, { x: on.x, y: on.y });
    }
    // A hand through the leaves is only air: it wakes the wind in the bed.
    const swift = on && life.at(on.x, on.y) > 0.3 ? Math.min(1, pull * 1.1) : 0;
    breeze += (swift - breeze) * (1 - Math.exp(-(swift > breeze ? 2.2 : 1.1) * DT));
    if (rain && !rain.over && !hands.has(rain.id) && rain.hand) stopRain(); // the hand left the window
    if (rain && !rain.hand && !rain.over && simT - rain.t > 1.5) stopRain();
    wet += ((rain && !rain.over ? 1 : 0) - wet) * (1 - Math.exp(-(rain && !rain.over ? 3.4 : 1.6) * DT));
    soak += rain && !rain.over ? DT * wet * 0.42 : -DT * 0.13;
    soak = Math.min(1, Math.max(0, soak));
    const evening = Math.max(0, 1 - Math.abs(day - 0.64) / 0.2); // rain at dusk keeps more of its light
    const wantGold = rain && !rain.over ? 0.5 + 0.34 * evening : wave && simT - wave.t < 2.6 ? 1.16 : 1;
    gold += (wantGold - gold) * (1 - Math.exp(-(wantGold < 1 ? 3.2 : 2.2) * DT));
    if (wet > 0.05 && rain && !rain.over) sound.loop('rain', { gain: 0.16 * wet, f: 2300, q: 0.35 });
    if (rain?.over && simT - rain.over > 0.5) rain = null;
    if (wave) {
      // Everything opens, outward from where you held.
      const r = (simT - wave.t) * 0.95;
      const steps = 14;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * 6.2832 + simT * 3;
        const q = { x: wave.x + Math.cos(a) * r, y: wave.y + Math.sin(a) * r };
        life.plant(q, q, 0.09 + r * 0.3, 0.16, 1);
      }
      if (r < 0.2) life.plant(wave, wave, 0.2, 0.2, 1);
      if (r > aspect + 0.6) {
        life.fill(1);
        wave = null;
        bloomedAt = simT;
      }
    }
    meadow.step(DT, simT, !(rain && !rain.over) && flowers.length > 0 && flowers.reduce((n, f) => n + f.open, 0) > flowers.length * 0.5);
    // Hold a flower still in the air, by day, and the butterfly comes to it.
    if (meadow.held?.still > 0.8 && day < 0.7 && !reduced) {
      fly ??= { x: aspect / 2 + 0.08, y: 0.3, z: 0.2, turn: 0, to: null, rest: 0, visits: 1, beat: 0 };
      if (fly.to !== meadow.held.f && !(fly.rest > 0 && Math.hypot(fly.x - meadow.held.x, fly.y - meadow.held.y) < 0.03)) Object.assign(fly, { to: meadow.held.f, leaving: false, rest: 0 });
    }
    look += (((on ?? { x: 0 }).x / aspect) * 2 - look) * (1 - Math.exp(-1.4 * DT));
    flutter();
    spot.on += ((on && !reduced ? 1 : 0) - spot.on) * (1 - Math.exp(-(on ? 12 : 3.5) * DT));
    life.step(DT);
    for (const f of flowers) {
      if (rain && !rain.over && wet > 0.6) f.open = false; // folded: each will ring again when it opens
      else if (!f.open && life.at(f.x, f.y) > f.at && (!wave || Math.hypot(f.x - wave.x, f.y - wave.y) < (simT - wave.t) * 0.95)) {
        f.open = true;
        sound.play('bloom', { t: simT, f: chordNote((f.x - extent.left) / Math.max(0.1, extent.right - extent.left), simT), x: (f.x / aspect) * 2, tuned: true });
      }
    }
  }
  const reset = () => {
    simT = 0;
    rnd = makeRandom(31);
    fly = null;
    nextFly = 4.5;
    wet = look = soak = breeze = 0;
    day = goal = START;
    turn = null;
    sunTouched = false;
    bloomedAt = 0;
    pace_ = lit = 0;
    nightfall = false;
    sunHand = null;
    syncSun();
    gold = 1;
    plantWord();
    spot.on = 0;
  };
  const hatch = () => {
    const place = makeRandom(77);
    bugs = Array.from({ length: FIREFLIES }, () => {
      // Most live among the letters; none over the words you read.
      const near = flowers.length && place() < 0.7 ? flowers[Math.floor(place() * flowers.length)] : null;
      const { x, y } = keepOut(near ? { x: near.x, y: near.y - place() * 0.05 } : { x: (place() - 0.5) * aspect * 0.86, y: (place() - 0.62) * 0.6 }, 0.07);
      return { x, y, px: x, py: y, seed: place(), pace: 0.7 + place() * 0.6, beat: 2.4 + place() * 1.8, size: 0.8 + place() * 0.5 };
    });
  };
  const pace = createPace(renderer);
  let written = '';
  function frame(time) {
    pace();
    if (time < simT - 1e-6) reset();
    while (simT + DT <= time + 1e-9) step();
    U.time.value = reduced ? 3 : simT;
    U.wind.value = reduced ? 0 : 0.55 + 0.75 * Math.max(0, Math.sin(simT * 0.53)) ** 3 + wet * 0.5; // calm, then a gust
    // Opening shot: out of focus, the sun swings round, the lens finds the letters.
    const ease = (v) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3;
    const rise = reduced ? 1 : ease((simT - 0.35) / 1.5);
    if (reduced) day = goal;
    const L = lightAt(day);
    const az = L.around - 0.62 * (1 - rise) + (reduced ? 0 : 0.03 * Math.sin(simT * 0.05));
    const up = 0.12 + (L.up - 0.12) * rise;
    C.sun.value.copy(L.sun);
    C.shade.value.copy(L.shade);
    const tt = turn ? simT - turn.t : 0;
    U.dry.value = turn && !turn.changed ? part(TURN.dry, tt) : 0;
    U.rise.value = !turn ? 1 : tt < TURN.change ? 1 - part(TURN.sink, tt) : part(TURN.grow, tt);
    U.night.value = L.night;
    U.dusk.value = L.dusk;
    U.morning.value = L.morning;
    U.glare.value = L.glare;
    U.stride.value = Math.min(0.0125, Math.max(0.0068, 0.0031 / up));
    const ink = inkAt(day);
    if (ink !== written) document.documentElement.style.setProperty('--ink', (written = ink));
    U.lightWords.value = reduced ? +(day >= FLIP) : lit;
    garden.fireflies.visible = drawn < 3 || L.night > 0.01 || !!turn;
    if (L.night > 0.01 || turn) {
      const s = garden.fireflies.geometry.attributes.spark;
      bugs.forEach((b, i) => {
        // Slow and never together, so nothing flickers.
        const beat = reduced ? 0.5 : (0.5 + 0.5 * Math.sin((simT / b.beat + b.seed) * 6.2832)) ** 1.6;
        s.setXYZW(i, b.px, b.py, (0.12 + 0.88 * beat) * Math.min(1, Math.max(0, L.night * 1.7 - b.seed * 0.7)), b.size);
      });
      for (let i = 0; i < WRITERS; i++) {
        const w = turn && writers[i];
        if (!w) {
          s.setXYZW(FIREFLIES + i, 9, 9, 0, 0);
          continue;
        }
        // Each comes on its own curved way, keeps its place while the number stands, and leaves upward.
        const [a, b] = TURN.gather;
        const k = part([a + w.late * 1.5, b - 1.4 + w.late * 1.4], tt);
        const bow = Math.sin(Math.PI * k) * w.bend;
        const [dx, dy] = [w.to.x - w.from.x, w.to.y - w.from.y];
        const go = part([TURN.leave[0] + w.seed * 0.9, TURN.leave[1] - 0.6 + w.seed * 0.6], tt);
        const still = 0.0022 * k;
        const x = w.from.x + dx * k - dy * bow + w.off.x * go + Math.sin(simT * 1.7 + w.seed * 40) * still;
        const y = w.from.y + dy * k + dx * bow * 0.5 + w.off.y * go + Math.cos(simT * 1.4 + w.seed * 60) * still;
        const on = part([a - 0.8 + w.late * 1.5, a + 0.6 + w.late * 1.5], tt) * (1 - go);
        s.setXYZW(FIREFLIES + i, x, y, on * (0.84 + 0.16 * Math.sin((simT / w.beat + w.seed) * 6.2832)), 0.56);
      }
      s.needsUpdate = true;
    }
    const flat = Math.sqrt(1 - up * up);
    U.sun.value.set(Math.cos(az) * flat, Math.sin(az) * flat, up);
    U.fade.value = reduced || handed ? 1 : Math.min(1, simT / 0.4);
    const blur = reduced ? 0 : 14 * (1 - ease((simT - 0.25) / 0.95));
    renderer.domElement.style.filter = blur > 0.15 ? `blur(${blur.toFixed(1)}px)` : '';
    for (const [el, at] of [[lead, 0.9], [foot, 1.5]]) {
      const e = reduced ? 1 : ease((simT - at) / 0.8);
      el.style.opacity = e < 1 ? e : '';
      el.style.transform = e < 1 ? `translateY(${((1 - e) * 12).toFixed(1)}px)` : ''; // done: leave nothing behind
    }
    const c = meadow.stalk(simT);
    garden.stalk.visible = garden.fluff.visible = drawn < 3 || !!c;
    if (c) {
      U.tuft.value = c.scale;
      U.stalk.value.set(c.x, c.y - 0.01, c.head.x, c.head.y);
      U.stalkOn.value = Math.min(1, c.grow * 2) * (c.blown ? Math.min(1, Math.max(0, 1 - (simT - c.blown - 2) / 1.5)) : 1);
      const s = garden.fluff.geometry.attributes.tuft;
      c.seeds.forEach((d, i) => s.setXYZW(i, d.x, d.y, d.turn, d.show));
      s.needsUpdate = true;
    } else U.stalkOn.value = 0;
    U.gold.value = gold * L.power;
    U.rain.value = wet;
    U.soak.value = soak;
    // Drawn unseen in the first frames too: the graphics card gets ready then, not when the rain starts.
    const ready = drawn < 3;
    for (const m of garden.shower) m.visible = ready || wet > 0.01;
    U.look.value = reduced ? 0 : look;
    U.wave.value.set(wave?.x ?? 0, wave?.y ?? 0, wave ? (simT - wave.t) * 0.95 : 0, 0);
    U.hand.value.set(spot.x, spot.y, spot.on);
    garden.butterfly.visible = ready || !!fly;
    if (fly) {
      U.fly.value.set(fly.x, fly.y - 0.1, fly.turn, fly.z);
      U.beat.value = 0.62 + 0.62 * Math.sin(fly.beat);
    }
    life.write();
    lifeMap.needsUpdate = true;
    // The relief and its light change slowly: they take turns, one a frame.
    passes.forEach(([target, s], i) => {
      if (!flags.freeze && drawn > 1 && drawn % 2 !== i) return;
      renderer.setRenderTarget(target);
      renderer.render(s, camera);
    });
    renderer.setRenderTarget(null);
    drawn++;
    renderer.render(scene, camera);
  }

  addEventListener('pointermove', (e) => {
    if (sunHand?.id === e.pointerId) return setSun(sunHand.from + (e.clientX - sunHand.x) / (innerWidth * 0.55));
    const q = at(e);
    const h = hands.get(e.pointerId);
    if (!h) {
      if (e.pointerType === 'mouse') hands.set(e.pointerId, { ...q, from: q, fresh: 0, down: false });
      return;
    }
    if (lab.paused || (h.x === q.x && h.y === q.y)) return;
    // Press on a flower and pull: it comes along. On a touch screen press a moment first, so a swipe still plants.
    if (h.on && !meadow.held && h.down && Math.hypot(q.x - h.on.x, q.y - h.on.y) > 0.012) {
      const ready = e.pointerType === 'mouse' || performance.now() - h.on.at > 220;
      if (ready && !(rain && !rain.over)) meadow.pick(h.on.f, q);
      h.on = null;
    }
    if (h.down) meadow.move(q);
    if (document.documentElement.classList.contains('lab-open') || e.target.closest?.('.lab-bar, .lab-meter, .lab-try-card, .tools')) return Object.assign(h, q, { from: q });
    Object.assign(h, q, { fresh: 0.1 });
    marker = null;
  });
  plot.addEventListener('pointerdown', (e) => {
    if (lab.paused || e.button > 0) return;
    field.blur();
    if (e.clientY < innerHeight * 0.24) {
      sunHand = { id: e.pointerId, x: e.clientX, from: goal };
      return;
    }
    const q = at(e);
    const f = meadow.near(q);
    hands.set(e.pointerId, { ...q, from: q, fresh: 0.15, down: true, on: f && { f, ...q, at: performance.now() } });
    marker = null;
  });
  const lift = (e) => {
    if (sunHand?.id === e.pointerId) settle();
    const h = hands.get(e.pointerId);
    if (!h) return;
    h.on = null;
    if (h.down) meadow.drop();
    h.down = false;
    if (e.pointerType !== 'mouse') hands.delete(e.pointerId);
  };
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
  document.documentElement.addEventListener('pointerleave', () => hands.clear());

  plot.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || lab.paused) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d && e.key !== ' ' && e.key !== 'Enter') return;
    marker ??= { x: extent.left, y: extent.y, on: 0 };
    if (d) {
      marker.x = Math.min(aspect / 2, Math.max(-aspect / 2, marker.x + d[0] * 0.05));
      marker.y = Math.min(0.45, Math.max(-0.45, marker.y + d[1] * 0.05));
    }
    if (e.key === 'Enter' && !e.repeat && (meadow.held || meadow.near(marker, 0.05))) {
      if (meadow.held) meadow.drop();
      else meadow.pick(meadow.near(marker, 0.05), marker);
    }
    meadow.move(marker);
    marker.on = 0.35;
    e.preventDefault();
  });

  // --- The word ---
  let wait;
  const takeWord = () => {
    clearTimeout(wait);
    const next = tidy(field.value).trim();
    if (!next || next === word) return;
    word = next;
    const url = new URL(location.href);
    url.searchParams.set('word', word);
    history.replaceState(null, '', url);
    plantWord();
  };
  field.addEventListener('input', () => {
    fitField();
    clearTimeout(wait);
    wait = setTimeout(takeWord, 260);
  });
  field.addEventListener('focus', () => field.select());
  // --- The sun: drag it along its horizon, or drag the sky above the word. It settles at one of four moments. ---
  const slider = document.getElementById('sun');
  function syncSun() {
    slider.value = goal;
    slider.classList.toggle('moon', goal >= 0.8);
    slider.setAttribute('aria-valuetext', nameAt(goal));
    document.getElementById('moment').textContent = nameAt(goal);
  }
  const setSun = (d) => {
    if (turn) return syncSun(); // the year turns at its own pace
    sunTouched = true;
    goal = Math.min(1, Math.max(0, d));
    syncSun();
    if (reduced && lab.paused) frame(simT);
  };
  const settle = () => {
    sunHand = null;
    setSun(nearest(goal).at);
  };
  const turnSun = (by) => setSun(MOMENTS[Math.min(MOMENTS.length - 1, Math.max(0, MOMENTS.indexOf(nearest(goal)) + by))].at);
  slider.addEventListener('input', () => {
    if (lab.paused) document.querySelector('.lab-pause')?.click();
    sunHand = 'slider';
    setSun(+slider.value);
  });
  slider.addEventListener('change', settle);
  slider.addEventListener('pointerup', () => slider.blur()); // no ring after a mouse or a finger; the keyboard keeps it
  slider.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!by) return;
    e.preventDefault(); // one moment at a time
    turnSun(by);
  });
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input[type="text"], #word') || e.metaKey || e.ctrlKey || e.altKey || lab.paused) return;
    if ((e.key === 'd' || e.key === 'D') && !e.repeat) meadow.blow(-0.8, 0.25, simT);
    if (e.key === '[' || e.key === ']') turnSun(e.key === ']' ? 1 : -1);
  });
  // The button brings the same weather as a held hand: a short shower, then everything opens.
  const bloomAll = () => {
    if (reduced) {
      bloomedAt = simT;
      return life.fill(1);
    }
    if (!rain) startRain((extent.left + extent.right) / 2, extent.y);
  };
  document.getElementById('tools').addEventListener('submit', (e) => {
    e.preventDefault();
    field.blur();
    if (lab.paused) document.querySelector('.lab-pause')?.click();
    takeWord(); // Enter right after typing: plant the new word first, then bloom it
    sound.offer();
    bloomAll();
  });

  // A seed. Its hairs lean against the wind of your hand; hold still and it settles into the moss.
  createCursor({
    area: plot,
    className: 'seed',
    html: `<svg viewBox="-24 -34 48 48" width="48" height="48"><g class="hairs" stroke="#fffdf2" stroke-width="1.5" stroke-linecap="round" fill="none"><path d="M0-3V-17M0-17l-11-8M0-17l-6-11.500M0-17V-31M0-17l6-11.500M0-17l11-8"/><g fill="#fffdf2" stroke="none"><circle cx="-11" cy="-25" r="1.600"/><circle cx="-6" cy="-28.500" r="1.600"/><circle cy="-31" r="1.600"/><circle cx="6" cy="-28.500" r="1.600"/><circle cx="11" cy="-25" r="1.600"/></g></g><ellipse class="grain" rx="2.900" ry="4.200" fill="#5E3F1C" stroke="#fffdf2" stroke-width="1"/></svg><i class="ring"></i>`,
    update(el, s, dt) {
      const want = Math.max(-0.9, Math.min(0.9, -s.vx / 900));
      s.lean = (s.lean ?? 0) + ((s.leanV = ((s.leanV ?? 0) + (want - (s.lean ?? 0)) * 150 * dt) * Math.exp(-11 * dt)) * dt || 0);
      const settle = Math.min(1, Math.max(0, s.still - 0.15) / 0.95);
      el.children[0].style.transform = `translate(-24px, ${(-34 + settle * 3 + s.squash * 3).toFixed(2)}px)`;
      el.querySelector('.hairs').style.transform = `rotate(${(s.lean + (reduced ? 0 : Math.sin(s.t * 2.1) * 0.05)).toFixed(3)}rad) scale(${(1 + s.squash * 0.16 - settle * 0.1).toFixed(3)})`;
      el.children[1].style.transform = `translate(-50%, -50%) scale(${(0.3 + settle * 0.7).toFixed(3)})`;
      el.children[1].style.opacity = (settle * 0.9).toFixed(3);
    },
  });

  layout();
  let later;
  let laidOut = innerWidth;
  const refit = () => {
    laidOut = innerWidth;
    layout();
  };
  addEventListener('resize', () => {
    clearTimeout(later);
    // A phone's keyboard changes only the height: don't replant for that. Turning the phone changes the width.
    later = setTimeout(() => (document.activeElement !== field || innerWidth !== laidOut) && refit(), 140);
  });
  field.addEventListener('blur', () => setTimeout(() => Math.abs(innerWidth / innerHeight - aspect) > 0.01 && refit(), 350));

  lab.plant = (x, y, r = 0.1) => life.plant({ x, y }, { x, y }, r, 1, 1);
  lab.bloom = bloomAll;
  lab.rain = (on = true) => (on ? startRain((extent.left + extent.right) / 2, extent.y, null) : rain && stopRain());
  lab.turn = () => turn && { t: simT - turn.t, changed: !!turn.changed, rise: U.rise.value };
  lab.fireflies = () => bugs.map((_, i) => garden.fireflies.geometry.attributes.spark.getZ(i));
  lab.pick = (i, x, y) => {
    if (i === undefined) return meadow.drop();
    if (!meadow.held) meadow.pick(flowers[i], { x: flowers[i].x, y: flowers[i].y });
    meadow.move({ x, y });
  };
  lab.meadow = () => ({ clock: meadow.stalk(simT) && { ...meadow.stalk(simT).head, grow: meadow.stalk(simT).grow, blown: meadow.stalk(simT).blown }, held: meadow.held && { x: meadow.held.x, y: meadow.held.y }, flowers: flowers.map((f) => ({ x: f.x, y: f.y, open: f.open })) });
  lab.toScreen = (x, y) => [(x + aspect / 2) * innerHeight, (0.5 - (y + 0.05 * Math.tan(TILT)) * COS) * innerHeight];
  lab.sun = (d) => (d === undefined ? day : setSun(d));
  lab.garden = () => ({ word, day: +day.toFixed(3), rain: +wet.toFixed(3), soak: +soak.toFixed(3), raining: !!rain && !rain.over, butterfly: !!fly, life: life.amount(), open: flowers.filter((f) => f.open).length, flowers: flowers.length, marker, extent });
  lab.lifeAt = (x, y) => life.at(x, y);
  const middle = () => [(extent.left + extent.right) / 2, extent.y];
  lab.show = {
    plant: () => gesture((e) => [0.5 + (extent.left + (extent.right - extent.left) * e) / aspect, 0.5 - extent.y * COS + 0.06 * Math.sin(e * 16)], 2.6),
    rain: bloomAll,
    sun: () => setSun(goal > 0.8 ? START : 1),
    blow: () => {
      if (!meadow.stalk(simT)) bloomAll(); // it grows once the garden is in bloom
      let tries = 0;
      const wait = setInterval(() => (meadow.blow(-0.9, 0.2, simT) || ++tries > 60) && clearInterval(wait), 200);
    },
    word: () => field.focus(),
  };
  lab.tour = [
    { name: 'Still', seconds: 3 },
    { name: 'Moving', seconds: 5, tick: weave },
    // A pressed hand keeps it raining until the part ends.
    { name: 'Rain', seconds: 6, start: () => rain || startRain(...middle()), tick: () => rain && !rain.over && (rain.t = Math.max(rain.t, simT - 1)), end: () => rain && !rain.over && stopRain() },
    { name: 'Bloom', seconds: 5 },
    { name: 'Dandelion', seconds: 5, start: lab.show.blow },
    { name: 'Night', seconds: 6, start: () => setSun(1), tick: weave, end: () => setSun(START) },
  ];
  await startLoop(renderer, frame);
  setReady(backend);
}
