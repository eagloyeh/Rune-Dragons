/* Saving, statistics, input, dialogue, menus and the typing challenge. */
'use strict';
const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pick = a => a[Math.random() * a.length | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- persistent data ---------- */
const SAVE_KEY = 'runedragons.save.v1', STATS_KEY = 'runedragons.stats.v1', OPT_KEY = 'runedragons.opts.v1';
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } },
};
const Opts = Object.assign({ music: true, sfx: true, guide: true, pressure: 'normal' }, store.get(OPT_KEY) || {});
const emptyStats = () => ({ days: {}, keys: {}, levels: {} });
let Stats = Object.assign(emptyStats(), store.get(STATS_KEY) || {});
let G = store.get(SAVE_KEY);
const saveGame = () => { if (G?.started) store.set(SAVE_KEY, G); };
const saveOpts = () => store.set(OPT_KEY, Opts);
function today() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
function dayStats() { return (Stats.days[today()] ||= { playSec: 0, typeMs: 0, chars: 0, hits: 0, misses: 0, ok: 0, fail: 0 }); }
function record(level, r, kind = 'quick') {
  earnStars(level, kind, r);
  const d = dayStats(), L = (Stats.levels[level] ||= { ok: 0, fail: 0, hits: 0, misses: 0, typeMs: 0, chars: 0 });
  for (const o of [d, L]) { o.ok += r.success ? 1 : 0; o.fail += r.success ? 0 : 1; o.hits += r.hits; o.misses += r.errors; o.typeMs += r.typeMs; o.chars += r.speedChars; }
  for (const [k, v] of Object.entries(r.keys)) { const s = (Stats.keys[k] ||= { hit: 0, miss: 0 }); s.hit += v.hit; s.miss += v.miss; }
  store.set(STATS_KEY, Stats);
}
const wpmOf = o => o.typeMs > 0 ? Math.round((o.chars / 5) / (o.typeMs / 60000)) : 0;
const accOf = o => (o.hits + o.misses) ? Math.round(100 * o.hits / (o.hits + o.misses)) : 0;
setInterval(() => { if (!document.hidden && Date.now() - lastInput < 60000) { dayStats().playSec += 10; store.set(STATS_KEY, Stats); } }, 10000);

/* ---------- flow control: leaving a screen abandons whatever was waiting ---------- */
let epoch = 0, lastInput = Date.now();
const sleep = ms => { const e = epoch; return new Promise(res => setTimeout(() => { if (e === epoch) res(); }, ms)); };
const keyStack = [];
const held = new Set();
function pushKeys(fn) { keyStack.push(fn); return () => { const i = keyStack.lastIndexOf(fn); if (i >= 0) keyStack.splice(i, 1); }; }
window.addEventListener('keydown', e => {
  lastInput = Date.now();
  Sound.init();
  if (e.ctrlKey || e.metaKey) return;
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', "'", '/', 'Backspace', 'Tab', 'Enter'].includes(e.key)) e.preventDefault();
  if (e.key !== 'Escape' && e.target.closest?.('.parent')) return;
  held.add(e.code);
  const top = keyStack[keyStack.length - 1];
  if (top) top(e);
});
window.addEventListener('keyup', e => held.delete(e.code));
window.addEventListener('blur', () => held.clear());
window.addEventListener('pointerdown', () => { lastInput = Date.now(); Sound.init(); });

const UI = () => $('#ui');
function clearUI() { UI().innerHTML = ''; }
function abandon() { epoch++; keyStack.length = 0; held.clear(); clearUI(); }

const fill = s => s.replace(/\{name\}/g, G ? G.name : 'speller');

/* ---------- dialogue ---------- */
function say(who, text) {
  text = fill(text);
  return new Promise(res => {
    const e = epoch, box = el('div', 'dialog');
    box.innerHTML = `${who ? `<div class="who">${esc(who)}</div>` : ''}<div class="text" aria-live="polite"></div><div class="more">Enter ▶</div>`;
    UI().appendChild(box);
    const t = box.querySelector('.text'); let i = 0, done = false;
    const tick = setInterval(() => {
      if (e !== epoch) return clearInterval(tick);
      i += 1; t.textContent = text.slice(0, i); if (i % 3 === 0) Sound.fx('blip');
      if (i >= text.length) { clearInterval(tick); done = true; }
    }, 24);
    const born = performance.now();
    const advance = () => {
      if (performance.now() - born < 250) return;
      if (!done) { clearInterval(tick); t.textContent = text; done = true; return; }
      off(); box.remove(); res();
    };
    const off = pushKeys(ev => { if ((ev.key === 'Enter' || ev.key === ' ') && !ev.repeat) advance(); });
    box.onclick = advance;
  });
}
async function talk(lines) { for (const [who, text] of lines) await say(who, text); }

/* ---------- menus: number keys, arrows + Enter, or click ---------- */
function menu(items, { title = '', cls = '', cancel = null, sel = 0 } = {}) {
  return new Promise(res => {
    const box = el('div', 'menu ' + cls);
    if (title) box.appendChild(el('div', 'menu-title', title));
    const list = el('div', 'menu-list'); box.appendChild(list);
    const born = performance.now();
    const done = v => { off(); box.remove(); Sound.fx('select'); res(v); };
    const btns = items.map((it, i) => {
      const b = el('button', 'item', `<span class="num">${i + 1}</span><span class="lbl">${it.label}${it.sub ? `<small>${it.sub}</small>` : ''}</span>`);
      b.type = 'button'; b.disabled = !!it.disabled; b.tabIndex = -1;
      b.onclick = () => done(it.value);
      b.onmouseenter = () => { sel = i; paint(); };
      list.appendChild(b); return b;
    });
    const paint = () => btns.forEach((b, i) => b.classList.toggle('sel', i === sel));
    const move = d => { for (let k = 0; k < items.length; k++) { sel = (sel + d + items.length) % items.length; if (!items[sel].disabled) break; } paint(); Sound.fx('blip'); };
    if (items[sel]?.disabled) move(1); paint();
    const off = pushKeys(e => {
      e.preventDefault();
      if (e.repeat && (e.key === 'Enter' || e.key === ' ')) return;
      const n = '123456789'.indexOf(e.key);
      if (n >= 0 && n < items.length && !items[n].disabled && !e.repeat && performance.now() - born > 250) return done(items[n].value);
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') move(1);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') move(-1);
      else if ((e.key === 'Enter' || e.key === ' ') && performance.now() - born > 200) done(items[sel].value);
      else if (e.key === 'Escape' && cancel !== null) done(cancel);
    });
    UI().appendChild(box);
  });
}

/* ---------- finger guide ---------- */
const ROWS = [
  ['`1234567890-=', '~!@#$%^&*()_+', 0],
  ['qwertyuiop[]', 'QWERTYUIOP{}', 1.5],
  ["asdfghjkl;'", 'ASDFGHJKL:"', 1.85],
  ['zxcvbnm,./', 'ZXCVBNM<>?', 2.35],
];
const FINGERS = { '`1qaz': 'lp', '2wsx': 'lr', '3edc': 'lm', '45rtfgvb': 'li', '67yuhjnm': 'ri', '8ik,': 'rm', '9ol.': 'rr', "0-=p[];'/": 'rp' };
const FINGER_NAME = { lp: 'left little finger', lr: 'left ring finger', lm: 'left middle finger', li: 'left pointer finger', ri: 'right pointer finger', rm: 'right middle finger', rr: 'right ring finger', rp: 'right little finger', th: 'thumb' };
const fingerOf = base => base === ' ' ? 'th' : FINGERS[Object.keys(FINGERS).find(s => s.includes(base))];
function keyInfo(ch) {
  if (ch === ' ') return { base: ' ', shift: null, finger: 'th' };
  for (const [plain, shifted] of ROWS) {
    let i = plain.indexOf(ch); if (i >= 0) return { base: ch, shift: null, finger: fingerOf(ch) };
    i = shifted.indexOf(ch);
    if (i >= 0) { const base = plain[i], f = fingerOf(base); return { base, shift: f[0] === 'l' ? 'R' : 'L', finger: f }; }
  }
  return null;
}
function buildKeyboard() {
  const kb = el('div', 'kb'), map = {};
  const U = 44;
  const mk = (label, x, y, wd, finger, id) => {
    const k = el('div', `key f-${finger}`, label);
    k.style.cssText = `left:${x * U}px;top:${y * 37}px;width:${wd * U - 4}px`;
    kb.appendChild(k); map[id] = k; return k;
  };
  ROWS.forEach(([plain, , off], r) => [...plain].forEach((c, i) => {
    const k = mk(/[a-z]/.test(c) ? c.toUpperCase() : esc(c), off + i, r, 1, fingerOf(c), c);
    if (c === 'f' || c === 'j') k.classList.add('bump');
  }));
  mk('Shift', 0, 3, 2.35, 'lp', 'shiftL'); mk('Shift', 12.35, 3, 2.15, 'rp', 'shiftR');
  mk('space', 4, 4, 6, 'th', ' ');
  return {
    node: kb,
    show(ch) {
      kb.querySelectorAll('.next').forEach(k => k.classList.remove('next'));
      const i = ch == null ? null : keyInfo(ch); if (!i) return '';
      map[i.base]?.classList.add('next');
      if (i.shift) map['shift' + i.shift]?.classList.add('next');
      return (i.shift ? `${i.shift === 'L' ? 'Left' : 'Right'} Shift + ` : '') + FINGER_NAME[i.finger];
    },
  };
}

/* ---------- time limits ---------- */
function weigh(text) {
  let t = 0;
  for (const c of text) t += c === ' ' ? 0.7 : /[a-z]/.test(c) ? 1 : /[A-Z]/.test(c) ? 1.7 : /\d/.test(c) ? 1.6 : 1.9;
  return t;
}
function timeLimit(text, level, mult = 1) {
  const pressure = { gentle: 1.4, normal: 1, brisk: 0.8 }[Opts.pressure] || 1;
  const pace = G?.pace || 1.1;
  const ng = Math.max(0.65, Math.pow(0.85, G?.cycle || 0));
  return Math.round((2.8 + weigh(text) * LEVELS[level].spc * pace) * pressure * ng * mult * 1000);
}
const lastPicked = {};
function phrase(level, kind) {
  const list = LEVELS[level][kind];
  let p, n = 0; do { p = pick(list); } while (p === lastPicked[level + kind] && n++ < 6);
  lastPicked[level + kind] = p;
  return fill(p);
}

/* ---------- the typing challenge ---------- */
// ctl lets a caller watch and steer it: ctl.paused, ctl.over, ctl.hold(on) sets it aside for a while, ctl.stop(note) ends it with null.
// wait: ignore keys for this many ms, for a spell that appears while someone is typing another one.
function typeChallenge({ text, limit = 0, label = '', tone = '', untimed = false, wait = 0, ctl = {} }) {
  return new Promise(res => {
    const e = epoch;
    const box = el('div', 'typing ' + tone + (untimed ? ' untimed' : ''));
    box.innerHTML = `<div class="t-head"><span class="t-label">${label}</span><span class="t-time"></span></div>
      <div class="t-bar"><i></i></div><div class="t-text" aria-label="${esc(text)}"></div><div class="t-hint"></div>`;
    const tx = box.querySelector('.t-text');
    const spans = [...text].map(c => { const s = el('span', c === ' ' ? 'sp' : '', c === ' ' ? '␣' : esc(c)); tx.appendChild(s); return s; });
    if (text.length > 24) tx.classList.add('long');
    const bar = box.querySelector('.t-bar i'), time = box.querySelector('.t-time'), hint = box.querySelector('.t-hint');
    const kb = Opts.guide ? buildKeyboard() : null;
    if (kb) box.appendChild(kb.node); else box.classList.add('noguide');
    UI().appendChild(box);
    let i = 0, errors = 0, used = 0, last = performance.now(), paused = false, first = null, lastTick = 99, over = false, holding = false, deaf = performance.now() + wait;
    const keys = {};
    const cur = () => {
      spans.forEach((s, k) => s.classList.toggle('cur', k === i));
      const h = kb ? kb.show(text[i]) : '';
      hint.textContent = h ? 'Use your ' + h : '';
    };
    const quiet = () => { over = ctl.over = true; clearInterval(loop); document.removeEventListener('visibilitychange', onHide); window.removeEventListener('blur', onBlur); };
    ctl.hold = on => { if (over || on === holding) return; holding = box.hidden = on; last = performance.now(); if (!on) deaf = last + 500; };
    ctl.stop = note => {
      if (over) return; quiet(); box.querySelector('.veil')?.remove(); box.querySelector('.t-label').textContent = note;
      // keep catching keys until the box is gone, so late ones do not land on what is behind it
      setTimeout(() => { if (e !== epoch) return; off(); box.remove(); res(null); }, 700);
    };
    const finish = success => {
      if (over) return; quiet(); off();
      box.classList.add(success ? 'won' : 'lost');
      const typeMs = first == null ? 0 : Math.max(250, used - first);
      const r = { success, errors, hits: i, typeMs, ms: used, limit, speedChars: first == null ? 0 : Math.max(0, i - 1), keys, chars: text.length };
      if (first == null) r.typeMs = 0;
      setTimeout(() => { if (e !== epoch) return; box.remove(); res(r); }, 420);
    };
    const setPaused = p => {
      if (over || holding || p === paused) return; paused = ctl.paused = p; box.classList.toggle('paused', p);
      if (p) {
        const veil = el('div', 'veil', '<b>Paused</b><span>Press Esc or click to keep going</span><button type="button" class="quit">Quit to title</button>');
        veil.onclick = ev => { if (ev.target.classList.contains('quit')) { saveGame(); showTitle(); } else setPaused(false); };
        box.appendChild(veil);
      } else box.querySelector('.veil')?.remove();
      last = performance.now();
    };
    const onHide = () => { if (document.hidden) setPaused(true); };
    const onBlur = () => setPaused(true);
    document.addEventListener('visibilitychange', onHide); window.addEventListener('blur', onBlur);
    const loop = setInterval(() => {
      if (e !== epoch) return quiet();
      const now = performance.now(); if (!paused && !holding) used += Math.min(now - last, 250); last = now;
      if (untimed) return;
      const left = Math.max(0, limit - used);
      bar.style.width = (100 * left / limit) + '%';
      bar.className = left / limit < 0.25 ? 'low' : left / limit < 0.5 ? 'mid' : '';
      time.textContent = Math.ceil(left / 1000) + 's';
      const s = Math.ceil(left / 1000); if (s <= 3 && s < lastTick && left > 0 && !paused) { lastTick = s; Sound.fx('tick'); }
      if (left <= 0) { const k = text[i]; if (k) (keys[k] ||= { hit: 0, miss: 0 }); finish(false); }
    }, 50);
    const off = pushKeys(ev => {
      if (ev.key === 'Escape') return setPaused(!paused);
      if (paused || over || ev.key.length !== 1 || ev.repeat || performance.now() < deaf) return;
      const want = text[i];
      if (ev.getModifierState?.('CapsLock')) box.classList.add('caps'); else box.classList.remove('caps');
      const k = (keys[want] ||= { hit: 0, miss: 0 });
      if (ev.key === want) {
        if (first == null) first = used;
        k.hit++; spans[i].classList.add('ok'); i++; Sound.fx('key'); cur();
        if (i >= text.length) finish(true);
      } else {
        k.miss++; errors++; Sound.fx('wrong');
        spans[i].classList.remove('bad'); void spans[i].offsetWidth; spans[i].classList.add('bad');
      }
    });
    cur();
  });
}
