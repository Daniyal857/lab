import './lab.css';
import { flags, lab, FULL_MOTION_KEY } from './hooks.js';
import { mountMeter } from './meter.js';
import { mountTry } from './try.js';

/**
 * Standard experiment chrome (docs/design/lab-visual-language.md §5):
 * top bar (back link, title, Theory button), Theory drawer as a modal dialog
 * (T opens, Esc closes, focus trapped and returned), pause button (P),
 * reduced-motion note with a per-page "play full version" opt-in.
 * The drawer content comes from <template id="theory"> in the page.
 */
export function mountChrome({ title }) {
  const bar = document.createElement('header');
  bar.className = 'lab-bar';
  bar.innerHTML = `
    <div class="lab-group">
      <a class="lab-back" href="${import.meta.env.BASE_URL}"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.800 3.500 5.300 8l4.500 4.500"/></svg><span class="lab-back-text">Gallery</span></a>
      <h1 class="lab-title"></h1>
      <a class="lab-credit" href="https://github.com/Daniyal857" rel="author noopener">by Daniyal Khan</a>
    </div>
    <div class="lab-group lab-tools">
      <button class="lab-btn" type="button" aria-haspopup="dialog" aria-controls="lab-theory">Theory</button>
    </div>`;
  bar.querySelector('.lab-title').textContent = title;
  document.body.prepend(bar);
  mountMeter();
  const openBtn = bar.querySelector('.lab-btn');
  const tries = mountTry(bar, openBtn);

  const scrim = document.createElement('div');
  scrim.className = 'lab-scrim';
  const drawer = document.createElement('aside');
  drawer.id = 'lab-theory';
  drawer.className = 'lab-theory';
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-modal', 'true');
  drawer.setAttribute('aria-labelledby', 'lab-theory-title');
  drawer.innerHTML = `
    <div class="lab-theory-head">
      <h2 id="lab-theory-title">How it works</h2>
      <button class="lab-btn" type="button">Close</button>
    </div>`;
  const tpl = document.getElementById('theory');
  if (tpl) drawer.append(tpl.content.cloneNode(true));
  const made = document.createElement('p');
  made.className = 'lab-made';
  made.innerHTML = 'Made by <a href="https://github.com/Daniyal857" rel="author noopener">Daniyal Khan</a>, with an AI agent team. Part of <a href="' + import.meta.env.BASE_URL + '">Motionsite Experiments</a>.';
  drawer.append(made);
  document.body.append(scrim, drawer);
  const closeBtn = drawer.querySelector('.lab-theory-head .lab-btn');

  const root = document.documentElement;
  const isOpen = () => root.classList.contains('lab-open');
  const focusables = () =>
    [...drawer.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')];
  const open = () => {
    tries.close();
    root.classList.add('lab-open');
    closeBtn.focus();
  };
  const close = () => {
    root.classList.remove('lab-open');
    openBtn.focus();
  };
  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  scrim.addEventListener('click', close);

  addEventListener('keydown', (e) => {
    const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
    if (e.key === 'Escape' && isOpen()) return close();
    if (e.key === 'Tab' && isOpen()) {
      const f = focusables();
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.key === 't' || e.key === 'T') && !isOpen()) open();
    if ((e.key === 'p' || e.key === 'P') && !isOpen()) pauseBtn?.click();
  });

  // Pause control (WCAG 2.2.2). Not shown when the clock is held (?t) or motion is reduced.
  let pauseBtn = null;
  if (flags.t === null && !flags.reducedMotion) {
    pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'lab-pause';
    const sync = () => {
      pauseBtn.textContent = lab.paused ? '▶' : '❚❚';
      pauseBtn.setAttribute('aria-label', lab.paused ? 'Play animation' : 'Pause animation');
    };
    pauseBtn.addEventListener('click', () => {
      lab.paused = !lab.paused;
      sync();
    });
    sync();
    document.body.append(pauseBtn);
  }

  document.documentElement.classList.toggle('lab-reduced', flags.reducedMotion);
  document.documentElement.classList.toggle('lab-held', flags.freeze); // a held picture has no entrance
  if (flags.reducedMotion) {
    const say = (className) => {
      const p = document.createElement('p');
      p.className = className;
      p.innerHTML = 'Reduced motion is on: this is a calmer version. <a href="#">Play full version</a>';
      p.querySelector('a').addEventListener('click', (e) => {
        e.preventDefault();
        try {
          sessionStorage.setItem(FULL_MOTION_KEY, '1');
        } catch {
          /* storage blocked: nothing to persist */
        }
        location.reload();
      });
      return p;
    };
    // The note is short-lived and never in the way; the same words stay in the drawer for good.
    drawer.querySelector('.lab-theory-head').after(say('lab-calm'));
    const note = say('lab-note');
    const away = document.createElement('button');
    away.type = 'button';
    away.setAttribute('aria-label', 'Close this note');
    away.textContent = '×';
    away.addEventListener('click', () => (note.remove(), openBtn.focus()));
    note.append(away);
    document.body.append(note);
    if (!flags.freeze) {
      const leave = () => (note.matches(':hover, :focus-within') ? setTimeout(leave, 2000) : note.remove());
      setTimeout(leave, 9000);
    }
  }
}

/**
 * Shown when neither WebGPU nor WebGL 2 is available: the experiment's poster
 * (pass { poster: './thumb.webp' } once it has one) behind a banner.
 */
export function showNoGL(stage, { poster = null } = {}) {
  const box = document.createElement('div');
  box.className = 'lab-nogl';
  box.dataset.labFallback = '';
  if (poster) {
    box.style.backgroundImage = `url(${poster})`;
    box.classList.add('has-poster');
  }
  box.innerHTML = `
    <div class="lab-nogl-banner" role="status">
      <h2>This experiment needs WebGL 2 (or WebGPU)</h2>
      <p>Graphics acceleration is off or unsupported in this browser${poster ? ', so a still frame is shown' : ''}.
      The write-up is still available: <a href="#" data-open-theory>read how it works</a>.</p>
    </div>`;
  box.querySelector('[data-open-theory]').addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelector('.lab-bar .lab-btn')?.click();
  });
  stage.append(box);
}
