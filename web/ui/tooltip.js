// One tooltip for the whole interface. Native tooltips vanish when the stage redraws under the pointer.
// Any element with data-tip, a title attribute or an SVG <title> child gets this one instead: it
// appears after a short pause next to the pointer and follows the element it explains.

const DELAY = 220;
let box = null, timer = null, current = null, lastXY = [0, 0];

function textOf(el) {
  // Move a native title into data-tip so the browser's own tooltip never doubles ours. A title set again (the
  // interface redrawn in another language) replaces the old text.
  const attr = el.getAttribute?.('title');
  if (attr) { el.dataset.tip = attr; el.removeAttribute('title'); return attr; }
  if (el.dataset?.tip) return el.dataset.tip;
  const svgTitle = [...(el.children || [])].find(c => c.tagName?.toLowerCase() === 'title');
  if (svgTitle) { const s = svgTitle.textContent; el.dataset.tip = s; svgTitle.remove(); return s; }
  return '';
}

function target(from) {
  for (let el = from; el && el !== document.documentElement; el = el.parentElement || el.parentNode) {
    if (el.nodeType !== 1) continue;
    if (el.dataset?.tip || el.hasAttribute?.('title') || [...(el.children || [])].some(c => c.tagName?.toLowerCase() === 'title')) return el;
  }
  return null;
}

function place() {
  if (!box || box.hidden) return;
  const [x, y] = lastXY, r = box.getBoundingClientRect();
  let left = x + 14, top = y + 18;
  if (left + r.width > innerWidth - 8) left = Math.max(8, x - r.width - 10);
  if (top + r.height > innerHeight - 8) top = Math.max(8, y - r.height - 12);
  box.style.left = left + 'px'; box.style.top = top + 'px';
}

function hide() { clearTimeout(timer); current = null; if (box) box.hidden = true; }

export function installTooltips() {
  box = document.createElement('div');
  box.id = 'tip'; box.setAttribute('role', 'tooltip'); box.hidden = true;
  document.body.appendChild(box);
  document.addEventListener('mouseover', e => {
    const el = target(e.target);
    if (el === current) return;
    const s = el ? textOf(el) : '';
    // The stage redraws under the pointer (hover audition, playback): the same text on a fresh element keeps the tooltip.
    if (s && !box.hidden && box.textContent === s) { current = el; return; }
    hide();
    if (!s) return;
    current = el;
    timer = setTimeout(() => { if (current !== el) return; box.textContent = s; box.hidden = false; place(); }, DELAY);
  });
  document.addEventListener('mousemove', e => { lastXY = [e.clientX, e.clientY]; place(); }, { passive: true });
  // A click on a plain explanation (cursor: help) keeps it: there is nothing to do there but read.
  document.addEventListener('mousedown', e => {
    if (current?.contains(e.target) && getComputedStyle(current).cursor === 'help') return;
    hide();
  }, true);
  document.addEventListener('dragstart', hide, true);
  document.addEventListener('keydown', hide, true);
  window.addEventListener('blur', hide);
}
