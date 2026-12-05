/* Routing and pages: home (course map), lessons, practice, lab, glossary. */
(function () {
'use strict';
const F = window.FA, D = window.Dg, Wd = window.Widgets, P = Wd.Progress;
const { esc } = D;
const L = window.LESSONS, PR = window.PRACTICE;
const app = document.getElementById('app');

const taskIds = l => l.blocks.map((b, i) => b.t ? `${l.id}.${i}` : null).filter(Boolean);
const lessonDone = l => taskIds(l).filter(id => P.isDone(id)).length;
const allIds = () => [...L.flatMap(taskIds), ...PR.map((_, i) => `p.${i}`)];
const nextLesson = () => L.find(l => lessonDone(l) < taskIds(l).length) || L[L.length - 1];

function updateBadge() {
  const ids = allIds(), d = ids.filter(id => P.isDone(id)).length;
  document.getElementById('prog').innerHTML = `<span class="pbar"><i style="width:${(100 * d / ids.length).toFixed(1)}%"></i></span>${d}/${ids.length} tasks`;
}
document.addEventListener('progress', () => {
  updateBadge();
  const h = document.querySelector('[data-lesson-count]');
  if (h) { const l = L.find(x => x.id === +h.dataset.lessonCount); h.textContent = `${lessonDone(l)} of ${taskIds(l).length} tasks done`; }
  document.querySelectorAll('.side a[data-l]').forEach(a => { const l = L.find(x => x.id === +a.dataset.l); a.classList.toggle('done', lessonDone(l) === taskIds(l).length); });
});

/* ---------- the course map: the course drawn as an automaton ---------- */
function courseMap(host) {
  host.classList.add('fig', 'map');
  host.innerHTML = '<svg role="img" aria-label="Course map: twelve lessons as states of an automaton"></svg>';
  const svg = host.firstChild;
  const draw = () => {
    const W = host.clientWidth || 900, cols = W >= 760 ? 6 : W >= 480 ? 4 : 3, rows = Math.ceil(L.length / cols);
    const cw = W / cols, rh = 150, H = rows * rh + 20;
    host.style.height = H + 'px';
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const nxt = nextLesson();
    const pos = L.map((l, i) => { const r = Math.floor(i / cols), c0 = i % cols, c = r % 2 ? cols - 1 - c0 : c0; return { x: cw * c + cw / 2, y: r * rh + 56 }; });
    let edges = '', nodes = '';
    const R = 27;
    for (let i = 0; i < L.length - 1; i++) {
      const a = pos[i], b = pos[i + 1];
      if (a.y === b.y) { const s = Math.sign(b.x - a.x); edges += `<path class="edge${lessonDone(L[i]) === taskIds(L[i]).length ? ' hot' : ''}" marker-end="url(#mapa)" d="M${a.x + s * R} ${a.y} L${b.x - s * (R + 2)} ${b.y}"/>`; }
      else { const ox = a.x + (a.x > W / 2 ? 1 : -1) * 0; edges += `<path class="edge${lessonDone(L[i]) === taskIds(L[i]).length ? ' hot' : ''}" marker-end="url(#mapa)" d="M${a.x} ${a.y + R} C${ox} ${a.y + 92} ${b.x} ${b.y - 92} ${b.x} ${b.y - R - 2}"/>`; }
    }
    L.forEach((l, i) => {
      const p = pos[i], n = taskIds(l).length, d = lessonDone(l), done = d === n, here = l === nxt && !done;
      const words = l.title.split(' '), lines = [''];
      for (const w of words) { if ((lines[lines.length - 1] + ' ' + w).trim().length > (cw < 130 ? 12 : 17)) lines.push(w); else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + w).trim(); }
      nodes += `<a href="#lesson-${l.id}" class="mnode${done ? ' done' : ''}${here ? ' here' : ''}" aria-label="Lesson ${l.id}: ${esc(l.title)}${done ? ', completed' : ''}"><g transform="translate(${p.x} ${p.y})">${here ? `<circle class="pulse" r="${R}"/>` : ''}<circle class="ring" r="${R}"/>${i === L.length - 1 ? `<circle class="ring in" r="${R - 5}"/>` : ''}<text class="num" text-anchor="middle" dominant-baseline="central">${l.id}</text>
        ${lines.map((t, k) => `<text class="mt" y="${R + 18 + k * 16}" text-anchor="middle">${esc(t)}</text>`).join('')}<text class="mc" y="${R + 20 + lines.length * 16}" text-anchor="middle">${d}/${n}</text></g></a>`;
    });
    const s0 = pos[0];
    edges += `<path class="edge" marker-end="url(#mapa)" d="M${s0.x - R - 34} ${s0.y} L${s0.x - R - 2} ${s0.y}"/>`;
    svg.innerHTML = `<defs><marker id="mapa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z" class="ah"/></marker></defs>${edges}${nodes}`;
  };
  const ro = new ResizeObserver(draw); ro.observe(host);
}

function home() {
  const n = nextLesson(), ids = allIds(), d = ids.filter(id => P.isDone(id)).length;
  app.innerHTML = `<section class="hero band"><div class="hero-t"><h1>Learn finite automata by building them</h1><p class="lede">Twelve short lessons take you from "what is a state?" to proving that a language is not regular. Every idea comes with a machine you can run and tasks that check your answers.</p>
    <div class="row"><a class="btn pri big" href="#lesson-${n.id}">${d ? 'Continue' : 'Start'}: lesson ${n.id}</a><a class="btn big" href="#lab">Open the Lab</a></div></div>
    <div class="hero-m"><p class="maplabel">Your course, drawn as an automaton. Finished lessons light up; lesson 12 is the accept state.</p><div class="mapbox"></div></div></section>
    <section class="band"><h2 class="sec">The lessons</h2><div class="cards">${L.map(l => { const t = taskIds(l).length, dd = lessonDone(l); return `<a class="card${dd === t ? ' done' : ''}" href="#lesson-${l.id}"><span class="cn">${l.id}</span><span class="ct">${esc(l.title)}</span><span class="cs">${esc(l.short)}</span><span class="cp"><span class="pbar"><i style="width:${100 * dd / t}%"></i></span>${dd}/${t}</span></a>`; }).join('')}</div></section>
    <section class="band two-up"><a class="plate promo" href="#practice"><h2>Practice</h2><p>${PR.length} problems: design DFAs and NFAs in the editor or write regular expressions. Wrong answers come back with a string your machine gets wrong.</p></a><a class="plate promo" href="#lab"><h2>Lab</h2><p>A free workbench: draw or type machines, run them step by step, convert NFA → DFA → regular expression, minimise, compare languages.</p></a></section>`;
  courseMap(app.querySelector('.mapbox'));
}

const WIDGETS = { player: (h, b) => Wd.player(h, b.subset ? { ...b, m: F.subset(D.mk(b.subset)).D } : b), formal: Wd.formal, regexlab: Wd.regexlab, rip: Wd.rip, thompson: Wd.thompson, combine: Wd.combine, pumpdemo: Wd.pumpDemo, pumpfree: (h, b) => Wd.pumpGame(h, b, 'free.' + b.lang) };
const TASKS = { quiz: Wd.quiz, predict: Wd.predict, build: Wd.build, word: Wd.word, regex: Wd.regex, subset: Wd.subsetTask, riplabel: Wd.ripLabel, pump: Wd.pumpGame };

function lesson(id) {
  const l = L.find(x => x.id === id); if (!l) return home();
  const i = L.indexOf(l), prev = L[i - 1], next = L[i + 1];
  app.innerHTML = `<div class="lesson"><nav class="side" aria-label="Lessons">${L.map(x => `<a href="#lesson-${x.id}" data-l="${x.id}" class="${x.id === id ? 'cur' : ''}${lessonDone(x) === taskIds(x).length ? ' done' : ''}"><span>${x.id}</span>${esc(x.title)}</a>`).join('')}</nav>
    <article class="art"><header class="lh"><p class="kick">Lesson ${l.id} of ${L.length}</p><h1>${esc(l.title)}</h1><p class="lede">${esc(l.short)}</p><p class="count" data-lesson-count="${l.id}">${lessonDone(l)} of ${taskIds(l).length} tasks done</p></header><div class="blocks"></div>
    <footer class="lnav">${prev ? `<a class="btn" href="#lesson-${prev.id}">← ${esc(prev.title)}</a>` : '<a class="btn" href="#home">← Course map</a>'}${next ? `<a class="btn pri" href="#lesson-${next.id}">Next: ${esc(next.title)} →</a>` : '<a class="btn pri" href="#practice">On to practice →</a>'}</footer></article></div>`;
  const host = app.querySelector('.blocks');
  l.blocks.forEach((b, k) => {
    let e;
    if (b.p) { e = document.createElement('p'); e.innerHTML = b.p; }
    else if (b.h) { e = document.createElement('h2'); e.textContent = b.h; }
    else if (b.note) { e = document.createElement('aside'); e.className = 'note'; e.innerHTML = b.note; }
    else if (b.w) { e = document.createElement('div'); e.className = 'widget wide'; host.appendChild(e); try { WIDGETS[b.w](e, b); } catch (err) { console.error(err); e.textContent = 'This widget failed to load.'; } return; }
    else if (b.t) { e = document.createElement('div'); e.className = 'wide'; host.appendChild(e); try { TASKS[b.t](e, b, `${l.id}.${k}`); } catch (err) { console.error(err); e.textContent = 'This task failed to load.'; } return; }
    host.appendChild(e);
  });
  P.set('last', l.id);
}

function practice() {
  const levels = [...new Set(PR.map(p => p.level))];
  app.innerHTML = `<div class="band narrow"><h1>Practice</h1><p class="lede">Open a problem, solve it, press Check. If your answer is wrong you get a string it handles incorrectly, and you can watch your machine run on it.</p>
    ${levels.map(lv => `<h2 class="sec">${esc(lv)}</h2>${PR.map((p, i) => p.level === lv ? `<details class="prob${P.isDone('p.' + i) ? ' done' : ''}" data-i="${i}"><summary><span class="pk">${p.t === 'regex' ? 'Regex' : p.type.toUpperCase()}</span>${p.lang}<span class="tick" ${P.isDone('p.' + i) ? '' : 'hidden'}>Done</span></summary><div class="ph"></div></details>` : '').join('')}`).join('')}</div>`;
  app.querySelectorAll('details.prob').forEach(d => d.addEventListener('toggle', () => {
    if (!d.open || d.dataset.ok) return; d.dataset.ok = 1;
    const i = +d.dataset.i, p = PR[i]; TASKS[p.t](d.querySelector('.ph'), p, 'p.' + i);
  }));
  document.addEventListener('progress', e => { const d = app.querySelector(`details.prob[data-i="${String(e.detail || '').replace('p.', '')}"]`); if (d && e.detail && e.detail.startsWith('p.')) { d.classList.add('done'); d.querySelector('summary .tick').hidden = false; } });
}

function glossary() {
  app.innerHTML = `<div class="band narrow"><h1>Glossary</h1><p class="lede">The words of chapter 1, in one place.</p><dl class="gloss">${window.GLOSSARY.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></div>`;
}

function route() {
  const h = location.hash.replace('#', '') || 'home';
  document.querySelectorAll('.nav a').forEach(a => a.setAttribute('aria-current', (h === a.getAttribute('href').slice(1) || (h.startsWith('lesson') && a.getAttribute('href') === '#home')) ? 'page' : 'false'));
  app.innerHTML = '';
  const m = h.match(/^lesson-(\d+)$/);
  if (m) lesson(+m[1]);
  else if (h === 'practice') practice();
  else if (h === 'lab') { window.Lab.mount(app); }
  else if (h === 'glossary') glossary();
  else home();
  document.title = m ? `Lesson ${m[1]} · Automata Lab` : h === 'home' ? 'Automata Lab' : `${h[0].toUpperCase() + h.slice(1)} · Automata Lab`;
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
document.addEventListener('keydown', e => window.Lab.keydown(e));
const rp = document.getElementById('resetp');
rp.addEventListener('click', () => {
  if (rp.dataset.armed) { P.reset(); rp.textContent = 'Progress cleared'; delete rp.dataset.armed; route(); setTimeout(() => { rp.textContent = 'Reset my progress'; }, 2500); }
  else { rp.dataset.armed = 1; rp.textContent = 'Click again to erase all progress'; setTimeout(() => { if (rp.dataset.armed) { delete rp.dataset.armed; rp.textContent = 'Reset my progress'; } }, 4000); }
});
updateBadge();
route();
})();
