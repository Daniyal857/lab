// "Try this": a small card over the scene that says what you can do, and shows it when asked. Not a
// dialog on purpose: the experiment stays visible and playable beside it.
// Content: <template id="try"> with a list; <li data-show="name"> gets a "Show me" button once the
// experiment has set lab.show = { name() {} }. Opened by the button in the top bar or the ? key.
import { lab } from './hooks.js';

/** Moves an unseen hand along path(e) → [x, y] (0 … 1 across the window), e = 0 … 1. */
export function gesture(path, seconds = 1.8) {
  const from = performance.now();
  const step = () => {
    const e = Math.min(1, (performance.now() - from) / 1000 / seconds);
    moveHand(...path(e));
    if (e < 1) requestAnimationFrame(step);
    else liftHand();
  };
  requestAnimationFrame(step);
}
const HAND = 9001; // its own pointer, so it never becomes the visitor's
/** The unseen hand goes away, so nothing is drawn from where it stopped to where the real one is. */
export const liftHand = () => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: HAND, pointerType: 'pen' }));
export function moveHand(x, y) {
  const at = { clientX: x * innerWidth, clientY: y * innerHeight, pointerId: HAND, pointerType: 'mouse', isPrimary: true, bubbles: true };
  const under = document.elementsFromPoint(at.clientX, at.clientY).find((el) => !el.closest('.lab-meter, .lab-bar, .lab-try-card'));
  (under ?? document.body).dispatchEvent(new PointerEvent('pointermove', at));
}

export function mountTry(bar, before) {
  const tpl = document.getElementById('try');
  if (!tpl) return { close() {} };
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'lab-try';
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'lab-try-card');
  button.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 10.500V4.300a1.300 1.300 0 0 1 2.600 0V9l3.700.9a1.700 1.700 0 0 1 1.300 1.900l-.5 3.200a2.600 2.600 0 0 1-2.600 2.200H9.800a2.600 2.600 0 0 1-2-1L4.900 12.700a1.200 1.200 0 0 1 1.800-1.600z"/><path d="M5.600 5.900a3.800 3.800 0 0 1 7.400 0"/></svg><span>Try this</span>';
  before.before(button);

  const card = document.createElement('section');
  card.id = 'lab-try-card';
  card.className = 'lab-try-card';
  card.setAttribute('aria-label', 'Things to try');
  card.hidden = true;
  card.innerHTML = '<div class="lab-try-head"><h2>Things to try</h2><button type="button" class="x" aria-label="Close things to try">✕</button></div>';
  card.append(tpl.content.cloneNode(true));
  bar.after(card);
  for (const li of card.querySelectorAll('li[data-show]')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'show';
    b.textContent = 'Show me';
    b.setAttribute('aria-label', `Show me: ${li.querySelector('b').textContent}`);
    b.addEventListener('click', () => {
      if (lab.paused) document.querySelector('.lab-pause')?.click();
      if (innerWidth <= 640) set(false); // on a phone the card would cover it
      lab.show?.[li.dataset.show]?.();
    });
    li.append(b);
  }
  const set = (open) => {
    // They share a corner. First the panel goes, while the card is still hidden, or this click would close the card.
    if (open) document.querySelector('.lab-fps[aria-expanded="true"]')?.click();
    card.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => set(card.hidden));
  card.querySelector('.x').addEventListener('click', () => (set(false), button.focus()));
  bar.addEventListener('click', (e) => e.target.closest('.lab-fps') && !card.hidden && set(false));
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select') || document.documentElement.classList.contains('lab-open')) return;
    if (e.key === '?') set(card.hidden);
    else if (e.key === 'Escape' && !card.hidden) (set(false), button.focus());
  });
  return { close: () => set(false) };
}
