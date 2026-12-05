/* Lesson widgets and graded tasks. Each renderer takes (host, block, id) and fills host. */
(function () {
'use strict';
const F = window.FA, D = window.Dg;
const { esc, nm, setH, mk } = D;
const PKEY = 'automata-lab-progress-v1';

/* ---------- progress ---------- */
const Progress = {
  data: (() => { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } })(),
  save() { try { localStorage.setItem(PKEY, JSON.stringify(this.data)); } catch (e) {} },
  done(id) { this.data.done = this.data.done || {}; if (!this.data.done[id]) { this.data.done[id] = 1; this.save(); document.dispatchEvent(new CustomEvent('progress', { detail: id })); } },
  isDone(id) { return !!(this.data.done && this.data.done[id]); },
  set(k, v) { this.data[k] = v; this.save(); },
  reset() { this.data = {}; this.save(); document.dispatchEvent(new CustomEvent('progress')); },
};

const wordOf = s => (s == null || s === 'ε' || s === '') ? [] : [...s];
const W = w => w.length ? esc(Array.isArray(w) ? w.join('') : w) : 'ε';
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const accept = (M, w) => F.accepts(M, Array.isArray(w) ? w : wordOf(w));

function taskShell(host, id, kind, title) {
  host.classList.add('task');
  host.id = 'task-' + id.replace(/\./g, '-');
  host.innerHTML = `<div class="task-h"><span class="tk">${kind}</span><span class="tt">${title}</span><span class="tick" ${Progress.isDone(id) ? '' : 'hidden'}>Done</span></div><div class="task-b"></div><div class="fb" aria-live="polite"></div>`;
  const body = host.querySelector('.task-b'), fb = host.querySelector('.fb');
  return {
    body,
    fb: (html, cls = '') => { fb.className = 'fb ' + cls; fb.innerHTML = html; },
    pass() { Progress.done(id); host.querySelector('.tick').hidden = false; host.classList.add('passed'); },
  };
}

/* ---------- player: a machine, a tape and step controls ---------- */
function stepText(M, steps, k) {
  if (k === 0) {
    const s0 = steps[0].S, extra = s0.filter(q => q !== M.start);
    return `Start in ${nm(M.start)}${extra.length ? `, and the ε-arrows also reach ${setH(extra)}` : ''}.`;
  }
  const prev = new Set(steps[k - 1].S), a = steps[k].sym, R = F.move(M, prev, a), C = steps[k].S;
  if (M.type === 'dfa' && prev.size === 1) return C.length ? `Read <b>${esc(a)}</b>: follow the arrow from ${nm([...prev][0])} to ${nm(C[0])}.` : `Read <b>${esc(a)}</b>: ${nm([...prev][0])} has no arrow for ${esc(a)}, so the run dies.`;
  const extra = C.filter(q => !R.has(q));
  if (!prev.size) return `Read <b>${esc(a)}</b>: no copies are left.`;
  return `Read <b>${esc(a)}</b>: the copies in ${setH([...prev])} move to ${setH(F.sortSet(M, R))}${extra.length ? `, then ε-arrows add ${setH(extra)}` : ''}.${!C.length ? ' Every copy has died.' : ''}`;
}
function player(host, b) {
  const M = typeof b.m === 'string' ? mk(b.m) : b.m;
  host.classList.add('player');
  host.innerHTML = `<div class="pl-fig"></div><div class="pl-ctl"><form class="pl-in"><label>Input <input value="${esc(b.word ?? '')}" spellcheck="false" autocomplete="off" aria-label="Input word"></label><button class="btn" type="submit">Load</button></form>
    <div class="pl-steps"><button type="button" data-d="-1e9" aria-label="Back to start">⏮</button><button type="button" data-d="-1" aria-label="Previous symbol">◀</button><button type="button" data-d="1" aria-label="Next symbol" class="pri">▶</button><button type="button" data-d="1e9" aria-label="To the end">⏭</button></div></div>
    <div class="tape"></div><p class="pl-say"></p>${M.type === 'nfa' && b.tree !== false ? '<details class="pl-tree"><summary>Show the computation tree</summary><pre></pre></details>' : ''}`;
  const v = D.view(host.querySelector('.pl-fig'), M);
  const st = { w: [], steps: [], k: 0, acc: false };
  const load = w => {
    st.w = wordOf(w); const r = F.simulate(M, st.w); st.steps = r.steps; st.acc = r.acc; st.k = 0;
    const tr = host.querySelector('.pl-tree pre');
    if (tr) { const t = F.tree(M, st.w, 300); tr.innerHTML = t.lines.map(l => esc(l.text) + (l.ok ? `<b class="ok">${esc(l.tag)}</b>` : `<span class="mute">${esc(l.tag)}</span>`)).join('\n') + (t.cut ? '\n…' : ''); }
    show();
  };
  const show = () => {
    const s = st.steps[st.k], n = st.w.length;
    v.set(M, { active: new Set(s.S), used: new Set(s.used) });
    host.querySelector('.tape').innerHTML = st.w.map((c, i) => `<span class="cell${i < st.k ? ' done' : ''}${i === st.k ? ' cur' : ''}">${esc(c)}</span>`).join('') + `<span class="cell endc${st.k === n ? ' cur' : ''}">${n ? '⊣' : 'ε'}</span>`;
    let say = stepText(M, st.steps, st.k);
    if (st.k === n) say += st.acc ? ` <span class="badge yes">Accepted</span> ${M.type === 'dfa' ? 'it ends in an accept state.' : 'at least one copy is in an accept state.'}` : ` <span class="badge no">Rejected</span> ${M.type === 'dfa' ? 'it does not end in an accept state.' : 'no copy is in an accept state.'}`;
    host.querySelector('.pl-say').innerHTML = say;
    host.querySelectorAll('[data-d]').forEach(x => { const d = +x.dataset.d; x.disabled = d < 0 ? st.k === 0 : st.k === n; });
  };
  host.querySelector('form').addEventListener('submit', e => { e.preventDefault(); load(host.querySelector('input').value.trim()); });
  host.querySelector('.pl-steps').addEventListener('click', e => { const x = e.target.closest('[data-d]'); if (!x) return; st.k = Math.max(0, Math.min(st.w.length, st.k + +x.dataset.d)); show(); });
  host.tabIndex = -1;
  host.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); st.k = Math.max(0, Math.min(st.w.length, st.k + (e.key === 'ArrowRight' ? 1 : -1))); show(); } });
  load(b.word ?? '');
  return { load: w => { host.querySelector('input').value = Array.isArray(w) ? w.join('') : w; load(w); }, M };
}

/* ---------- formal definition next to the diagram ---------- */
function formalHTML(M) {
  const syms = M.alpha.concat(M.type === 'nfa' ? [''] : []);
  const rows = M.states.map(q => `<tr data-q="${esc(q)}"><th>${q === M.start ? '→ ' : ''}${M.accept.includes(q) ? '* ' : ''}${nm(q)}</th>${syms.map(a => {
    const ts = M.edges.filter(e => e.f === q && e.s === a).map(e => e.t);
    return `<td data-a="${esc(a)}">${M.type === 'dfa' ? (ts.length ? ts.map(nm).join(' / ') : '—') : setH(ts)}</td>`;
  }).join('')}</tr>`).join('');
  return `<ol class="tuple"><li><b>Q</b> = ${setH(M.states)}, the states</li><li><b>Σ</b> = {${M.alpha.map(esc).join(', ')}}, the alphabet</li><li><b>δ</b>: ${M.type === 'dfa' ? 'Q × Σ → Q' : 'Q × Σ<sub>ε</sub> → P(Q)'}, the table below</li><li><b>q<sub>0</sub></b> = ${nm(M.start)}, the start state</li><li><b>F</b> = ${setH(M.accept)}, the accept states</li></ol>
  <div class="tw"><table class="dt"><tr><th>δ</th>${syms.map(a => `<th>${a === '' ? 'ε' : esc(a)}</th>`).join('')}</tr>${rows}</table></div><p class="mute small">→ marks the start state, * the accept states. Point at a cell to see its arrow.</p>`;
}
function formal(host, b) {
  const M = mk(b.m);
  host.classList.add('duo');
  host.innerHTML = `<div class="duo-fig"></div><div class="duo-txt">${formalHTML(M)}</div>`;
  const v = D.view(host.querySelector('.duo-fig'), M);
  host.querySelector('.duo-txt').addEventListener('pointerover', e => {
    const td = e.target.closest('td[data-a]'), tr = e.target.closest('tr[data-q]');
    if (!tr) { v.set(M, {}); return; }
    const q = tr.dataset.q;
    if (td) { const a = td.dataset.a; const used = new Set(M.edges.map((x, i) => (x.f === q && x.s === a) ? i : -1).filter(i => i >= 0)); v.set(M, { active: new Set([q]), used }); }
    else v.set(M, { active: new Set([q]) });
  });
  host.querySelector('.duo-txt').addEventListener('pointerleave', () => v.set(M, {}));
}

/* ---------- quiz ---------- */
function quiz(host, b, id) {
  const T = taskShell(host, id, 'Question', b.q);
  const multi = Array.isArray(b.a);
  T.body.innerHTML = `<div class="opts${multi ? ' multi' : ''}">${b.opts.map((o, i) => `<button type="button" class="opt" data-i="${i}" aria-pressed="false">${o}</button>`).join('')}</div>${multi ? '<button type="button" class="btn pri chk">Check</button>' : ''}`;
  const finish = ok => { if (ok) { T.fb(`<b>Right.</b> ${b.why || ''}`, 'good'); T.pass(); } };
  if (!multi) {
    T.body.addEventListener('click', e => {
      const o = e.target.closest('.opt'); if (!o) return;
      const i = +o.dataset.i;
      T.body.querySelectorAll('.opt').forEach(x => x.classList.remove('bad'));
      if (i === b.a) { o.classList.add('good'); finish(true); }
      else { o.classList.add('bad'); T.fb((b.wrong && b.wrong[i]) || 'Not quite. Try another answer.', 'bad'); }
    });
  } else {
    T.body.addEventListener('click', e => {
      const o = e.target.closest('.opt');
      if (o) { o.setAttribute('aria-pressed', o.getAttribute('aria-pressed') !== 'true'); return; }
      if (!e.target.closest('.chk')) return;
      const picked = [...T.body.querySelectorAll('.opt')].filter(x => x.getAttribute('aria-pressed') === 'true').map(x => +x.dataset.i);
      const ok = picked.length === b.a.length && b.a.every(i => picked.includes(i));
      if (ok) { T.body.querySelectorAll('.opt').forEach(x => x.classList.toggle('good', b.a.includes(+x.dataset.i))); finish(true); }
      else { const miss = b.a.filter(i => !picked.includes(i)).length, extra = picked.filter(i => !b.a.includes(i)).length; T.fb(`Not yet: ${miss ? `${miss} correct answer${miss > 1 ? 's are' : ' is'} missing` : ''}${miss && extra ? ' and ' : ''}${extra ? `${extra} selected answer${extra > 1 ? 's are' : ' is'} wrong` : ''}.`, 'bad'); }
    });
  }
}

/* ---------- predict accept / reject ---------- */
function predict(host, b, id) {
  const T = taskShell(host, id, 'Predict', b.q || 'Accept or reject? Decide first, then watch the machine.');
  const M = mk(b.m);
  T.body.innerHTML = `<div class="pred-grid"><div class="pred-pl"></div><div class="pred-list">${b.words.map((w, i) => `<div class="prow" data-i="${i}"><span class="pw">${W(wordOf(w))}</span><button type="button" data-v="1">Accept</button><button type="button" data-v="0">Reject</button><span class="pr"></span></div>`).join('')}</div></div>`;
  const pl = player(T.body.querySelector('.pred-pl'), { m: M, word: b.words[0], tree: false });
  const right = new Set();
  T.body.querySelector('.pred-list').addEventListener('click', e => {
    const btn = e.target.closest('button[data-v]'); if (!btn) return;
    const row = btn.closest('.prow'), i = +row.dataset.i, w = b.words[i], truth = accept(M, w);
    const ok = (btn.dataset.v === '1') === truth;
    row.querySelectorAll('button').forEach(x => x.classList.remove('good', 'bad'));
    btn.classList.add(ok ? 'good' : 'bad');
    row.querySelector('.pr').textContent = ok ? '✓' : `✗ it ${truth ? 'accepts' : 'rejects'}`;
    if (ok) right.add(i);
    pl.load(w);
    if (right.size === b.words.length) { T.fb(`<b>All correct.</b> ${b.why || ''}`, 'good'); T.pass(); }
    else if (!ok) T.fb('Step through it with ▶ to see why, then pick the right answer.', 'bad');
    else T.fb(`${right.size} of ${b.words.length} right so far.`);
  });
}

/* ---------- build a machine in the editor ---------- */
function target(b) { const p = F.parse(b.re, [...b.alpha]); return F.regexNFA(p.ast, p.alpha, 'target'); }
function runTrace(M, w) {
  const r = F.simulate(M, w);
  if (M.type === 'dfa' && F.isDet(M)) return r.steps.map((s, i) => (i ? ` −${esc(s.sym)}→ ` : '') + (s.S.length ? nm(s.S[0]) : '∅ (no arrow)')).join('');
  return r.steps.map((s, i) => (i ? ` −${esc(s.sym)}→ ` : '') + setH(s.S)).join('');
}
function build(host, b, id) {
  const T = taskShell(host, id, b.type === 'nfa' ? 'Build an NFA' : 'Build a DFA', b.lang);
  T.body.innerHTML = `<p class="small mute">Alphabet Σ = {${[...b.alpha].map(esc).join(', ')}}${b.max ? ` · use at most ${b.max} states` : ''}${b.type === 'nfa' ? ' · ε-arrows allowed' : ''}</p><div class="edhost"></div><div class="row"><button type="button" class="btn pri chk">Check my machine</button><button type="button" class="btn hint">Hint</button><button type="button" class="btn sol" hidden>Show a solution</button></div>`;
  const ed = new D.Editor(T.body.querySelector('.edhost'), { type: b.type || 'dfa', alpha: [...b.alpha], onChange: () => T.fb(''), maxStates: b.max });
  if (b.start) ed.setMachine(mk(b.start));
  let fails = 0, hintN = 0, timer = null;
  const watch = w => {
    clearInterval(timer); const M = ed.M, r = F.simulate(M, w); let k = 0;
    const tick = () => { const s = r.steps[k]; ed.showRun(new Set(s.S), new Set(s.used)); if (++k >= r.steps.length) clearInterval(timer); };
    tick(); timer = setInterval(tick, 750);
  };
  T.body.querySelector('.chk').addEventListener('click', () => {
    const M = ed.M;
    if (!M.states.length) return T.fb('Add some states first: pick <b>Add state</b> and click on the canvas.', 'bad');
    if (M.start == null) return T.fb('Choose a start state with the <b>Start</b> tool.', 'bad');
    const iss = F.issues(M);
    if ((b.type || 'dfa') === 'dfa' && (iss.multi.length || iss.eps.length)) return T.fb(`This is not deterministic: ${iss.multi.length ? `${nm(iss.multi[0][0])} has two arrows for ${esc(iss.multi[0][1])}` : 'it has ε-arrows'}.`, 'bad');
    const r = F.equiv(M, target(b));
    if (r) {
      fails++; if (fails >= 2) T.body.querySelector('.sol').hidden = !b.sol;
      T.fb(`<b>Not yet.</b> Your machine ${r.a ? 'accepts' : 'rejects'} <code>${W(r.w)}</code>, but that string ${r.a ? 'is not' : 'is'} in the language.<div class="trace">Your run: ${runTrace(M, wordOf(r.w))}</div><button type="button" class="btn watch">Watch this run</button>`, 'bad');
      T.body.parentNode.querySelector('.watch').onclick = () => watch(wordOf(r.w));
      return;
    }
    if (b.max && M.states.length > b.max) return T.fb(`<b>It recognises the right language</b>, but it uses ${M.states.length} states. Can you do it with ${b.max}?`, 'bad');
    let note = '';
    if ((b.type || 'dfa') === 'dfa' && iss.miss.length) note = ` One detail: a DFA needs an arrow for every symbol from every state, and ${iss.miss.length} ${iss.miss.length > 1 ? 'are' : 'is'} missing (for example from ${nm(iss.miss[0][0])} on ${esc(iss.miss[0][1])}). Missing arrows act like a hidden trap state that rejects; drawing that trap state makes it a complete DFA.`;
    T.fb(`<b>Correct!</b> Your machine recognises exactly this language.${note} ${b.why || ''}`, 'good'); T.pass();
  });
  T.body.querySelector('.hint').addEventListener('click', () => {
    const hs = b.hints || ['Ask yourself what the machine must remember about the part of the input it has read.'];
    T.fb(`<b>Hint ${Math.min(hintN + 1, hs.length)}/${hs.length}.</b> ${hs[Math.min(hintN, hs.length - 1)]}`); hintN++;
  });
  T.body.querySelector('.sol').addEventListener('click', () => { ed.snap(); const S = mk(b.sol); ed.setMachine(S); T.fb('Here is one solution. Step through a few strings in your head, then press Check.'); });
}

/* ---------- type words ---------- */
function word(host, b, id) {
  const T = taskShell(host, id, 'Find a string', b.q);
  const M = b.m ? mk(b.m) : null, M2 = b.m2 ? mk(b.m2) : null;
  T.body.innerHTML = `<form class="row"><input class="inp" spellcheck="false" autocomplete="off" aria-label="Your string" placeholder="type a string (ε for empty)"><button class="btn pri">Check</button></form>`;
  T.body.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    const s = T.body.querySelector('input').value.trim(), w = s === 'ε' ? '' : s;
    if (b.alpha && [...w].some(c => !b.alpha.includes(c))) return T.fb(`Use only the symbols ${[...b.alpha].join(', ')}.`, 'bad');
    const res = b.check(w, { M, M2, acc: (X, x) => accept(X, x) });
    if (res === true) { T.fb(`<b>Yes!</b> ${b.why ? b.why(w) : ''}`, 'good'); T.pass(); }
    else T.fb(typeof res === 'string' ? res : 'That one does not work. Try again.', 'bad');
  });
}

/* ---------- write a regular expression ---------- */
function regex(host, b, id) {
  const T = taskShell(host, id, 'Write a regular expression', b.lang);
  T.body.innerHTML = `<p class="small mute">Σ = {${[...b.alpha].join(', ')}}. Type ∪ as | , ε as _ , ∅ as # , and Σ as . (or use the buttons).</p><form class="row"><input class="inp re" spellcheck="false" autocomplete="off" aria-label="Your regular expression"><button class="btn pri">Check</button></form><div class="keys">${['∪', '*', 'ε', '∅', 'Σ', '(', ')'].map(k => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>`;
  keypad(T.body);
  let hintN = 0;
  T.body.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    const s = T.body.querySelector('input').value;
    let N;
    try { const p = F.parse(s, [...b.alpha]); N = F.regexNFA(p.ast, p.alpha, 'you'); }
    catch (err) { return T.fb(esc(err.message), 'bad'); }
    const r = F.equiv(N, target(b));
    if (r) { const hs = b.hints || []; T.fb(`<b>Not yet.</b> Your expression ${r.a ? 'matches' : 'does not match'} <code>${W(r.w)}</code>, which ${r.a ? 'is not' : 'is'} in the language.${hs.length ? ` <span class="mute">Hint: ${hs[Math.min(hintN++, hs.length - 1)]}</span>` : ''}`, 'bad'); }
    else { T.fb(`<b>Correct!</b> ${b.why || ''}`, 'good'); T.pass(); }
  });
}
function keypad(root) {
  root.addEventListener('click', e => {
    const k = e.target.closest('.keys [data-k]'); if (!k) return;
    const i = root.querySelector('input'), p = i.selectionStart ?? i.value.length;
    i.value = i.value.slice(0, p) + k.dataset.k + i.value.slice(i.selectionEnd ?? p); i.focus(); i.setSelectionRange(p + 1, p + 1);
    i.dispatchEvent(new Event('input'));
  });
}

/* ---------- regex playground ---------- */
function regexlab(host, b) {
  host.classList.add('rlab');
  host.innerHTML = `<form class="row"><label class="grow">Expression <input class="inp re" value="${esc(b.re)}" spellcheck="false" autocomplete="off"></label></form><div class="keys">${['∪', '*', 'ε', '∅', 'Σ', '(', ')'].map(k => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>
    <div class="duo"><div class="duo-fig"></div><div class="duo-txt"><label>Test strings <input class="inp tw2" value="${esc(b.tests || '')}" spellcheck="false"></label><div class="rl-out"></div></div></div>`;
  keypad(host);
  const v = D.view(host.querySelector('.duo-fig'), null);
  const upd = () => {
    const out = host.querySelector('.rl-out');
    let N;
    try { const p = F.parse(host.querySelector('.re').value, b.alpha ? [...b.alpha] : null); N = F.regexNFA(p.ast, p.alpha, 'R'); }
    catch (e) { out.innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
    v.set(N, {});
    const ws = host.querySelector('.tw2').value.trim().split(/\s+/).filter(Boolean);
    out.innerHTML = `<p class="small mute">The NFA on the left is built from your expression (lesson 10 shows how). ${N.states.length} states.</p>` + (ws.length ? `<table class="dt">${ws.map(w => `<tr><td><code>${W(wordOf(w))}</code></td><td>${accept(N, w) ? '<b class="ok">matches</b>' : '<span class="bad">no match</span>'}</td></tr>`).join('')}</table>` : '');
  };
  host.addEventListener('input', upd); host.querySelector('form').addEventListener('submit', e => { e.preventDefault(); upd(); });
  upd();
}

/* ---------- subset construction table ---------- */
function subsetTask(host, b, id) {
  const T = taskShell(host, id, 'Fill in the table', b.q || 'Convert this NFA into a DFA with the subset construction.');
  const M = mk(b.m), r = F.subset(M);
  const pick = (key) => `<span class="pick" data-key="${key}">${M.states.map(q => `<button type="button" data-q="${esc(q)}" aria-pressed="false">${nm(q)}</button>`).join('')}</span>`;
  T.body.innerHTML = `<div class="duo"><div class="duo-fig"></div><div class="duo-txt"><p>Step 1. Which states can the NFA be in before reading anything? That is E({${nm(M.start)}}), the start state of the DFA.</p>${pick('start')}<button type="button" class="btn pri s1">Check</button><div class="s2" hidden></div></div></div>`;
  D.view(T.body.querySelector('.duo-fig'), M);
  const val = sp => F.setName(M, new Set([...sp.querySelectorAll('[aria-pressed=true]')].map(x => x.dataset.q)));
  T.body.addEventListener('click', e => {
    const q = e.target.closest('.pick button'); if (q) { q.setAttribute('aria-pressed', q.getAttribute('aria-pressed') !== 'true'); return; }
    if (e.target.closest('.s1')) {
      if (val(T.body.querySelector('[data-key=start]')) !== r.st) return T.fb('Not quite: start from the start state and follow every ε-arrow you can (repeatedly).', 'bad');
      T.fb(`Right: the DFA starts in ${nm(r.st)}.`, 'good');
      const s2 = T.body.querySelector('.s2'); s2.hidden = false;
      s2.innerHTML = `<p>Step 2. For each DFA state R and symbol a, mark the states reachable by reading a from some state of R and then following ε-arrows. Leave a cell empty for ∅.</p><div class="tw"><table class="dt sub"><tr><th>R</th>${M.alpha.map(a => `<th>${esc(a)}</th>`).join('')}</tr>${r.rows.map((row, i) => `<tr><th>${nm(row.n)}</th>${M.alpha.map(a => `<td>${pick(i + ':' + a)}</td>`).join('')}</tr>`).join('')}</table></div><button type="button" class="btn pri s2c">Check the table</button>`;
      return;
    }
    if (e.target.closest('.s2c')) {
      let wrong = 0;
      r.rows.forEach((row, i) => M.alpha.forEach(a => { const sp = T.body.querySelector(`[data-key="${i}:${a}"]`); const ok = val(sp) === row.to[a]; sp.closest('td').className = ok ? 'okc' : 'badc'; if (!ok) wrong++; }));
      if (wrong) return T.fb(`${wrong} cell${wrong > 1 ? 's are' : ' is'} not right yet (marked). Remember to add the ε-closure after each move.`, 'bad');
      T.fb(`<b>Perfect.</b> These ${r.rows.length} subsets are all the DFA needs; the accepting ones are ${setH(r.rows.filter(x => x.acc).map(x => x.n))}, since they contain an accept state of the NFA.`, 'good'); T.pass();
    }
  });
}

/* ---------- GNFA state elimination ---------- */
function ripTable(st) {
  if (!st.ch.length) return `<p>Removing ${nm(st.q)} changes no labels: no path went through it.</p>`;
  return `<div class="tw"><table class="dt"><tr><th>q<sub>i</sub> → q<sub>j</sub></th><th>R<sub>1</sub></th><th>R<sub>2</sub></th><th>R<sub>3</sub></th><th>R<sub>4</sub></th><th>new label (R<sub>1</sub>)(R<sub>2</sub>)*(R<sub>3</sub>) ∪ (R<sub>4</sub>)</th></tr>${st.ch.map(c => `<tr><td>${nm(c.qi)} → ${nm(c.qj)}</td><td>${esc(F.show(c.R1))}</td><td>${esc(F.show(c.R2))}</td><td>${esc(F.show(c.R3))}</td><td>${esc(F.show(c.R4))}</td><td><b>${esc(F.show(c.nw))}</b></td></tr>`).join('')}</table></div>`;
}
function rip(host, b) {
  host.classList.add('ripw');
  const base = mk(b.m);
  host.innerHTML = `<div class="row ripbar"></div><div class="rip-fig"></div><div class="rip-out"></div>`;
  const v = D.view(host.querySelector('.rip-fig'), null);
  let G;
  const reset = () => { D.layout(base); G = F.toGNFA(base, 'G'); bar(); v.set(G, {}); host.querySelector('.rip-out').innerHTML = `<p>This is the GNFA: new start ${nm(G.start)} and new accept ${nm(G.accept[0])} joined by ε-arrows. Arrows labelled ∅ are not drawn. Pick a state to rip.</p>`; };
  const bar = () => {
    const inner = G.states.filter(q => q !== G.start && q !== G.accept[0]);
    host.querySelector('.ripbar').innerHTML = inner.map(q => `<button type="button" class="btn" data-rip="${esc(q)}">Rip ${nm(q)}</button>`).join('') + `<button type="button" class="btn" data-reset>Start over</button>`;
  };
  host.addEventListener('click', e => {
    const x = e.target.closest('[data-rip]');
    if (x) {
      const st = F.rip(G, x.dataset.rip); bar();
      v.set(G, { hot: new Set(st.ch.map(c => c.qi + '\t' + c.qj)) });
      let h = `<p>Ripped ${nm(st.q)}. Every path that went through it is replaced by a direct arrow:</p>` + ripTable(st);
      if (G.states.length === 2) h += `<p class="final">Only ${nm(G.start)} and ${nm(G.accept[0])} remain, so the regular expression is <b>${esc(F.show(F.gget(G, G.start, G.accept[0])))}</b></p>`;
      host.querySelector('.rip-out').innerHTML = h;
    } else if (e.target.closest('[data-reset]')) reset();
  });
  reset();
}
function ripLabel(host, b, id) {
  const T = taskShell(host, id, 'Predict the label', b.q);
  const base = mk(b.m); D.layout(base);
  const G = F.toGNFA(base, 'G'); for (const q of b.before || []) F.rip(G, q);
  const after = F.clone(G); F.rip(after, b.rip);
  const truth = F.gget(after, b.from, b.to);
  T.body.innerHTML = `<div class="rip-fig"></div><form class="row"><input class="inp re" spellcheck="false" autocomplete="off" aria-label="New label"><button class="btn pri">Check</button></form><div class="keys">${['∪', '*', 'ε', '∅', '(', ')'].map(k => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>`;
  keypad(T.body);
  const v = D.view(T.body.querySelector('.rip-fig'), G);
  T.body.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    let N; try { const p = F.parse(T.body.querySelector('input').value, base.alpha); N = F.regexNFA(p.ast, p.alpha, 'x'); } catch (err) { return T.fb(esc(err.message), 'bad'); }
    const r = F.equiv(N, F.regexNFA(truth, base.alpha, 't'));
    if (r) return T.fb(`Not quite: your label ${r.a ? 'matches' : 'misses'} <code>${W(r.w)}</code>. Use R<sub>1</sub> = label ${nm(b.from)}→${nm(b.rip)}, R<sub>2</sub> = loop on ${nm(b.rip)}, R<sub>3</sub> = label ${nm(b.rip)}→${nm(b.to)}, R<sub>4</sub> = old label ${nm(b.from)}→${nm(b.to)}.`, 'bad');
    v.set(after, { hot: new Set([b.from + '\t' + b.to]) });
    T.fb(`<b>Correct.</b> The machine writes it as <b>${esc(F.show(truth))}</b>; any equivalent expression counts.`, 'good'); T.pass();
  });
}

/* ---------- regex -> NFA, piece by piece ---------- */
function thompson(host, b) {
  host.classList.add('thw');
  const p = F.parse(b.re, b.alpha ? [...b.alpha] : null), parts = [];
  F.regexNFA(p.ast, p.alpha, 'R', (x) => parts.push(x));
  host.innerHTML = `<div class="chips">${parts.map((x, i) => `<button type="button" class="chip" data-i="${i}">${esc(F.show(x))}</button>`).join('')}</div><div class="th-fig"></div><p class="th-say"></p>`;
  const v = D.view(host.querySelector('.th-fig'), null);
  const say = x => ({ sym: `The base case for a single symbol ${esc(x.v)}: two states and one arrow.`, eps: 'The base case for ε: one state that is both start and accept.', empty: 'The base case for ∅: one state and no accept state.',
    alt: 'Union: a new start state with ε-arrows to the start states of the two pieces.', cat: 'Concatenation: ε-arrows from the accept states of the first piece to the start of the second; only the second keeps its accept states.',
    star: 'Star: a new accepting start state with an ε-arrow to the old start, and ε-arrows from the old accept states back to the old start.', plus: 'R+ is built as RR*.' })[x.k];
  const show = i => {
    host.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', +c.dataset.i === i));
    v.set(F.regexNFA(parts[i], p.alpha, 'P'), {});
    host.querySelector('.th-say').innerHTML = `<b>Step ${i + 1} of ${parts.length}: ${esc(F.show(parts[i]))}.</b> ${say(parts[i])}`;
  };
  host.addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) show(+c.dataset.i); });
  show(parts.length - 1);
}

/* ---------- combine two machines ---------- */
function combine(host, b) {
  const A = mk(b.a, 'A'), B = mk(b.b, 'B');
  const OPS = { union: ['A ∪ B', () => F.unionNFA(A, B, 'U'), 'A new start state guesses which machine to run, with an ε-arrow to each start state.'],
    concat: ['A ∘ B', () => F.concatNFA(A, B, 'C'), 'Every accept state of A gets an ε-arrow to the start of B: the machine guesses where the A part ends.'],
    star: ['A*', () => F.starNFA(A, 'S'), 'A new accepting start state (so ε is accepted) and ε-arrows from the accept states back to the start of A.'],
    and: ['A ∩ B (product)', () => F.product(A, B, 'and', 'P'), 'Run both DFAs side by side: a state is a pair (state of A, state of B). Accept when both accept.'],
    or: ['A ∪ B (product)', () => F.product(A, B, 'or', 'P'), 'The same pairs, accepting when at least one of the two accepts.'] };
  host.classList.add('comb');
  host.innerHTML = `<div class="two"><figure><figcaption>A: ${b.an}</figcaption><div class="cb-a"></div></figure><figure><figcaption>B: ${b.bn}</figcaption><div class="cb-b"></div></figure></div><div class="row">${b.ops.map(o => `<button type="button" class="btn" data-op="${o}">${OPS[o][0]}</button>`).join('')}</div><div class="cb-r"></div><p class="cb-say"></p>`;
  D.view(host.querySelector('.cb-a'), A, { maxScale: 1 }); D.view(host.querySelector('.cb-b'), B, { maxScale: 1 });
  const v = D.view(host.querySelector('.cb-r'), null);
  const show = o => { host.querySelectorAll('[data-op]').forEach(x => x.setAttribute('aria-pressed', x.dataset.op === o)); const R = OPS[o][1](); v.set(R, {}); host.querySelector('.cb-say').innerHTML = `<b>${OPS[o][0]}</b>, ${R.states.length} states. ${OPS[o][2]}`; };
  host.addEventListener('click', e => { const x = e.target.closest('[data-op]'); if (x) show(x.dataset.op); });
  show(b.ops[0]);
}

/* ---------- pumping lemma ---------- */
const c = (w, ch) => [...w].filter(x => x === ch).length;
const LANGS = {
  '0n1n': { name: '{0ⁿ1ⁿ | n ≥ 0}', mem: w => /^0*1*$/.test(w) && c(w, '0') === c(w, '1'), hint: 'Try s = 0ᵖ1ᵖ: since |xy| ≤ p, y can only contain 0s.' },
  eq: { name: '{w | w has the same number of 0s and 1s}', mem: w => /^[01]*$/.test(w) && c(w, '0') === c(w, '1'), hint: 'A string like (01)ᵖ can be pumped (take y = 01). Pick one whose first p symbols are all 0s.' },
  ww: { name: '{ww | w ∈ {0,1}*}', mem: w => w.length % 2 === 0 && w.slice(0, w.length / 2) === w.slice(w.length / 2), hint: '0ᵖ0ᵖ can be pumped by y = 00. Try 0ᵖ1 0ᵖ1.' },
  gt: { name: '{0ⁱ1ʲ | i > j}', mem: w => /^0*1*$/.test(w) && c(w, '0') > c(w, '1'), hint: 'Take s = 0ᵖ⁺¹1ᵖ and pump down: i = 0 removes some 0s.' },
  sq: { name: '{1ⁿ | n is a perfect square}', mem: w => /^1*$/.test(w) && Number.isInteger(Math.sqrt(w.length)), hint: 'Take s = 1^(p²); then try i = 2: the length lands strictly between p² and (p+1)².' },
  reg: { name: '{w | w contains 11}', mem: w => w.includes('11'), hint: 'This language is regular, so the game cannot be won: some split always survives.' },
};
function pumpGame(host, b, id) {
  const L = LANGS[b.lang];
  const T = taskShell(host, id, 'Pumping game', `Show that ${L.name} is not regular.`);
  const p = b.plen || 4;
  T.body.innerHTML = `<ol class="game"><li><b>The opponent</b> claims the language is regular, with pumping length <b>p = ${p}</b>.</li><li><b>You</b> pick a string s in the language with |s| ≥ ${p}. <form class="row"><input class="inp" spellcheck="false" autocomplete="off" aria-label="Your string s" placeholder="s"><button class="btn pri">Play s</button></form></li><li class="g3" hidden></li><li class="g4" hidden></li></ol><details class="g-all" hidden><summary>See how every possible split fares</summary><div></div></details>`;
  let s = '', split = null;
  const pumped = (x, y, z, i) => x + y.repeat(i) + z;
  T.body.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    s = T.body.querySelector('input').value.trim();
    if (s === 'ε') s = '';
    if (!L.mem(s)) return T.fb(`${s ? `<code>${esc(s)}</code>` : 'ε'} is not in the language. s must be in it.`, 'bad');
    if (s.length < p) return T.fb(`s must have length at least p = ${p}.`, 'bad');
    const splits = [];
    for (let a = 0; a < p; a++) for (let bb = a + 1; bb <= p; bb++) {
      const x = s.slice(0, a), y = s.slice(a, bb), z = s.slice(bb);
      splits.push({ x, y, z, breaks: [0, 1, 2, 3, 4, 5].filter(i => !L.mem(pumped(x, y, z, i))) });
    }
    split = splits.slice().sort((u, v) => u.breaks.length - v.breaks.length)[0];
    const g3 = T.body.querySelector('.g3'); g3.hidden = false;
    g3.innerHTML = `<b>The opponent</b> splits s = xyz with |xy| ≤ p and |y| > 0, choosing the split that is hardest for you:<div class="split"><span class="sx">${W(split.x)}</span><span class="sy">${W(split.y)}</span><span class="sz">${W(split.z)}</span></div><span class="small mute">x = ${W(split.x)}, y = ${W(split.y)}, z = ${W(split.z)}</span>`;
    const g4 = T.body.querySelector('.g4'); g4.hidden = false;
    g4.innerHTML = `<b>You</b> pick i so that xyⁱz is <i>not</i> in the language: <span class="row">${[0, 1, 2, 3, 4, 5].map(i => `<button type="button" class="btn" data-i="${i}">i = ${i}</button>`).join('')}</span>`;
    const all = T.body.querySelector('.g-all'); all.hidden = false;
    all.querySelector('div').innerHTML = `<div class="tw"><table class="dt"><tr><th>x</th><th>y</th><th>z</th><th>i that break it</th></tr>${splits.map(t => `<tr><td>${W(t.x)}</td><td><b>${W(t.y)}</b></td><td>${W(t.z)}</td><td>${t.breaks.length ? t.breaks.join(', ') : '<span class="bad">none: this split survives</span>'}</td></tr>`).join('')}</table></div>`;
    T.fb(split.breaks.length ? '' : `Every i from 0 to 5 keeps this split inside the language, so this s does not lead to a contradiction. ${L.hint}`, split.breaks.length ? '' : 'bad');
  });
  T.body.addEventListener('click', e => {
    const x = e.target.closest('[data-i]'); if (!x || !split) return;
    const i = +x.dataset.i, w = pumped(split.x, split.y, split.z, i), inL = L.mem(w);
    if (!inL) {
      T.fb(`<b>You win.</b> xy<sup>${i}</sup>z = <code>${W(w)}</code> is not in the language, which contradicts the pumping lemma.${b.lang === 'reg' ? '' : ' Since the opponent picked the split that was hardest for you, your s beats every split (check the table): that is the proof.'}`, 'good');
      if (b.lang !== 'reg') T.pass();
    } else T.fb(`xy<sup>${i}</sup>z = <code>${W(w)}</code> is still in the language. ${split.breaks.length ? 'Try another i.' : L.hint}`, 'bad');
  });
}
/* pumping lemma read off a real DFA */
function pumpDemo(host, b) {
  const M = mk(b.m);
  host.classList.add('duo');
  host.innerHTML = `<div class="duo-fig"></div><div class="duo-txt"><form class="row"><label class="grow">s = <input class="inp" value="${esc(b.word)}" spellcheck="false"></label><button class="btn pri">Split</button></form><div class="pd-out"></div></div>`;
  const v = D.view(host.querySelector('.duo-fig'), M);
  const go = () => {
    const w = wordOf(host.querySelector('input').value.trim()), out = host.querySelector('.pd-out');
    let r; try { r = F.pump(M, w); } catch (e) { out.innerHTML = `<p class="bad">${esc(e.message)}</p>`; return; }
    if (r.x == null) { out.innerHTML = `<p>p = ${r.p} (the number of states). No state repeats while reading this string${w.length < r.p ? ': it is shorter than p' : ''}.</p>`; v.set(M, {}); return; }
    const loop = new Set(r.run.slice(r.i, r.j + 1));
    v.set(M, { active: new Set([r.q]), used: new Set(M.edges.map((e, k) => (loop.has(e.f) && loop.has(e.t)) ? k : -1).filter(k => k >= 0)) });
    out.innerHTML = `<p>p = ${r.p}. Reading s, the machine is in ${nm(r.q)} after ${r.i} and again after ${r.j} symbols: the symbols in between go round a loop.</p><div class="split"><span class="sx">${W(r.x)}</span><span class="sy">${W(r.y)}</span><span class="sz">${W(r.z)}</span></div><table class="dt">${r.tests.map(t => `<tr><td>i = ${t.k}</td><td><code>${W(t.s)}</code></td><td>${t.acc ? '<b class="ok">accepted</b>' : '<span class="bad">rejected</span>'}</td></tr>`).join('')}</table><p class="small mute">${r.inL ? 'Going round the loop any number of times (or skipping it) ends in the same state, so the answer never changes.' : 's is not in the language, so the lemma says nothing about it, but the loop still exists.'}</p>`;
  };
  host.querySelector('form').addEventListener('submit', e => { e.preventDefault(); go(); });
  go();
}

window.Widgets = { Progress, player, formal, quiz, predict, build, word, regex, regexlab, subsetTask, rip, ripLabel, thompson, combine, pumpGame, pumpDemo, LANGS, wordOf };
})();
