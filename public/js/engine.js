/* Finite-automata engine for the Automata workbench.
   DFA, NFA, GNFA and regular expressions, following the constructions of
   Sipser, "Introduction to the Theory of Computation", chapter 1. */
(function (G) {
'use strict';
const EPS = 'ε', EMP = '∅';
const E0 = { k: 'empty' }, E1 = { k: 'eps' };
const sym = v => ({ k: 'sym', v });

/* ---------- regular expressions ---------- */
function show(n, p = 0) {
  switch (n.k) {
    case 'empty': return EMP;
    case 'eps': return EPS;
    case 'sym': return n.v;
    case 'alt': { const s = show(n.a, 0) + '∪' + show(n.b, 0); return p > 0 ? '(' + s + ')' : s; }
    case 'cat': { const s = show(n.a, 1) + show(n.b, 1); return p > 1 ? '(' + s + ')' : s; }
    case 'star': case 'plus': { const s = show(n.a, 3) + (n.k === 'star' ? '*' : '+'); return p > 2 ? '(' + s + ')' : s; }
  }
  return '?';
}
const terms = n => n.k === 'alt' ? terms(n.a).concat(terms(n.b)) : [n];
// simplifying constructors, used by the GNFA state elimination
function alt(a, b) {
  if (a.k === 'empty') return b;
  if (b.k === 'empty') return a;
  const have = new Set(terms(a).map(t => show(t)));
  let r = a;
  for (const t of terms(b)) { const s = show(t); if (!have.has(s)) { have.add(s); r = { k: 'alt', a: r, b: t }; } }
  return r;
}
function cat(a, b) {
  if (a.k === 'empty' || b.k === 'empty') return E0;
  if (a.k === 'eps') return b;
  if (b.k === 'eps') return a;
  return { k: 'cat', a, b };
}
function star(a) {
  if (a.k === 'empty' || a.k === 'eps') return E1;
  if (a.k === 'star') return a;
  return { k: 'star', a };
}

function tokenize(src) {
  const out = [];
  for (const ch of src) {
    if (/\s/.test(ch)) continue;
    if ('()*+'.includes(ch)) out.push({ t: ch });
    else if (ch === '|' || ch === '∪') out.push({ t: '|' });
    else if (ch === 'ε' || ch === '_') out.push({ t: 'eps' });
    else if (ch === '∅' || ch === '#') out.push({ t: 'empty' });
    else if (ch === 'Σ' || ch === '.') out.push({ t: 'sigma' });
    else out.push({ t: 'sym', v: ch });
  }
  return out;
}
const tokText = t => t.t === 'sym' ? t.v : t.t === '|' ? '∪' : t.t === 'eps' ? EPS : t.t === 'empty' ? EMP : t.t === 'sigma' ? 'Σ' : t.t;

/* parse(src, over) -> { ast, alpha }. Σ (or .) stands for the union of the alphabet. */
function parse(src, over) {
  const toks = tokenize(src);
  if (!toks.length) throw new Error('empty regular expression (write ε for the empty string)');
  const syms = [...new Set(toks.filter(t => t.t === 'sym').map(t => t.v))];
  let alpha;
  if (over && over.length) {
    alpha = over.slice();
    const bad = syms.filter(s => !alpha.includes(s));
    if (bad.length) throw new Error(`symbol ${bad.join(', ')} is not in Σ = {${alpha.join(',')}}`);
  } else if (toks.some(t => t.t === 'sigma')) {
    alpha = syms.every(s => '01'.includes(s)) ? ['0', '1'] : syms.every(s => 'ab'.includes(s)) ? ['a', 'b'] : syms.sort();
  } else alpha = syms.sort();
  let i = 0;
  const peek = () => toks[i];
  const pAlt = () => {
    let n = pCat();
    while (peek() && peek().t === '|') { i++; n = { k: 'alt', a: n, b: pCat() }; }
    return n;
  };
  const pCat = () => {
    let n = null;
    while (peek() && peek().t !== '|' && peek().t !== ')') { const m = pPost(); n = n ? { k: 'cat', a: n, b: m } : m; }
    if (!n) throw new Error(`missing expression ${peek() ? "before '" + tokText(peek()) + "'" : 'at the end'}`);
    return n;
  };
  const pPost = () => {
    let n = pAtom();
    while (peek() && (peek().t === '*' || peek().t === '+')) { n = { k: peek().t === '*' ? 'star' : 'plus', a: n }; i++; }
    return n;
  };
  const pAtom = () => {
    const t = toks[i++];
    if (!t) throw new Error('unexpected end of expression');
    if (t.t === 'sym') return sym(t.v);
    if (t.t === 'eps') return E1;
    if (t.t === 'empty') return E0;
    if (t.t === 'sigma') {
      if (!alpha.length) throw new Error('Σ used but the alphabet is unknown: add "over 01"');
      return alpha.map(sym).reduce((a, b) => ({ k: 'alt', a, b }));
    }
    if (t.t === '(') {
      const n = pAlt();
      if (!peek() || peek().t !== ')') throw new Error("missing ')'");
      i++;
      return n;
    }
    throw new Error(`unexpected '${tokText(t)}'`);
  };
  const ast = pAlt();
  if (i < toks.length) throw new Error(`unexpected '${tokText(toks[i])}'`);
  return { ast, alpha };
}

/* ---------- machines ---------- */
function make(name, type) { return { name, type, states: [], alpha: [], start: null, accept: [], edges: [], g: {}, pos: {} }; }
function clone(M, name) { const C = JSON.parse(JSON.stringify(M)); if (name) C.name = name; return C; }
function addState(M, q) { if (!M.states.includes(q)) M.states.push(q); }
function addSym(M, a) { if (a !== '' && !M.alpha.includes(a)) { M.alpha.push(a); M.alpha.sort(); } }
function addEdge(M, f, s, t) {
  addState(M, f); addState(M, t); addSym(M, s);
  if (!M.edges.some(e => e.f === f && e.s === s && e.t === t)) M.edges.push({ f, s, t });
}
const key = (f, t) => f + '\t' + t;
const gget = (M, f, t) => M.g[key(f, t)] || E0;
function gset(M, f, t, r) { if (r.k === 'empty') delete M.g[key(f, t)]; else M.g[key(f, t)] = r; }
function regexSyms(n, out = new Set()) {
  if (n.k === 'sym') out.add(n.v);
  if (n.a) regexSyms(n.a, out);
  if (n.b) regexSyms(n.b, out);
  return out;
}
function fresh(M, base) { let n = base; while (M.states.includes(n)) n += '′'; return n; }

function issues(M) {
  const miss = [], multi = [];
  for (const q of M.states) for (const a of M.alpha) {
    const ts = M.edges.filter(e => e.f === q && e.s === a);
    if (!ts.length) miss.push([q, a]);
    else if (ts.length > 1) multi.push([q, a, ts.map(e => e.t)]);
  }
  return { miss, multi, eps: M.edges.filter(e => e.s === '') };
}
const isDet = M => { const i = issues(M); return !i.multi.length && !i.eps.length; };

function closure(M, set) {
  const S = new Set(set), st = [...S];
  while (st.length) {
    const q = st.pop();
    for (const e of M.edges) if (e.f === q && e.s === '' && !S.has(e.t)) { S.add(e.t); st.push(e.t); }
  }
  return S;
}
function move(M, S, a) { const R = new Set(); for (const e of M.edges) if (e.s === a && S.has(e.f)) R.add(e.t); return R; }
function sortSet(M, S) {
  const ix = q => { const i = M.states.indexOf(q); return i < 0 ? 1e9 : i; };
  return [...S].sort((a, b) => ix(a) - ix(b));
}
const setName = (M, S) => S.size ? '{' + sortSet(M, S).join(',') + '}' : EMP;

/* step-by-step run; each step lists the active states (after ε-closure) and the edges used */
function simulate(M, w) {
  let S = M.start != null ? closure(M, [M.start]) : new Set();
  const epsUsed = C => M.edges.map((e, i) => (e.s === '' && C.has(e.f) && C.has(e.t)) ? i : -1).filter(i => i >= 0);
  const steps = [{ S: sortSet(M, S), used: epsUsed(S), sym: null }];
  for (const a of w) {
    const R = new Set(), used = [];
    M.edges.forEach((e, i) => { if (e.s === a && S.has(e.f)) { R.add(e.t); used.push(i); } });
    S = closure(M, R);
    steps.push({ S: sortSet(M, S), used: used.concat(epsUsed(S)), sym: a });
  }
  return { steps, acc: [...S].some(q => M.accept.includes(q)) };
}

/* Theorem 1.39: subset construction (with ε-closure E(R)) */
function subset(M, opts = {}) {
  const alpha = opts.alpha || M.alpha.slice();
  const D = make(opts.name || M.name + '_dfa', 'dfa');
  D.alpha = alpha.slice();
  const st = closure(M, M.start != null ? [M.start] : []);
  const seen = new Map(), queue = [], rows = [];
  const visit = S => { const n = setName(M, S); if (!seen.has(n)) { seen.set(n, S); queue.push(S); addState(D, n); } return n; };
  if (opts.all) {
    const k = M.states.length, masks = [];
    for (let m = 0; m < (1 << k); m++) masks.push(m);
    const pc = m => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
    masks.sort((a, b) => pc(a) - pc(b) || a - b);
    for (const m of masks) visit(new Set(M.states.filter((_, i) => m & (1 << i))));
  }
  D.start = visit(st);
  while (queue.length) {
    const S = queue.shift(), n = setName(M, S);
    const row = { n, acc: [...S].some(q => M.accept.includes(q)), to: {} };
    for (const a of alpha) {
      const tn = visit(closure(M, move(M, S, a)));
      D.edges.push({ f: n, s: a, t: tn });
      row.to[a] = tn;
    }
    rows.push(row);
    if (row.acc) D.accept.push(n);
  }
  return { D, rows, st: setName(M, st) };
}

function complete(M, alpha) {
  const D = clone(M);
  if (alpha) for (const a of alpha) addSym(D, a);
  let dead = null;
  for (const q of D.states.slice()) for (const a of D.alpha) {
    if (D.edges.some(e => e.f === q && e.s === a)) continue;
    if (!dead) { dead = fresh(D, 'q_dead'); addState(D, dead); for (const b of D.alpha) D.edges.push({ f: dead, s: b, t: dead }); }
    D.edges.push({ f: q, s: a, t: dead });
  }
  return { D, dead };
}
function dmap(D) { const m = new Map(); for (const e of D.edges) if (!m.has(key(e.f, e.s))) m.set(key(e.f, e.s), e.t); return m; }

/* Lemma 1.55: regex -> NFA, built exactly as in the proof (and Theorems 1.45, 1.47, 1.49) */
function regexNFA(ast, alpha, name, onPart) {
  let n = 0;
  const nw = () => n++;
  const build = x => {
    let F;
    switch (x.k) {
      case 'sym': { const s = nw(), t = nw(); F = { start: s, acc: [t], states: [s, t], edges: [[s, x.v, t]] }; break; }
      case 'eps': { const s = nw(); F = { start: s, acc: [s], states: [s], edges: [] }; break; }
      case 'empty': { const s = nw(); F = { start: s, acc: [], states: [s], edges: [] }; break; }
      case 'alt': {
        const A = build(x.a), B = build(x.b), s = nw();
        F = { start: s, acc: [...A.acc, ...B.acc], states: [s, ...A.states, ...B.states],
          edges: [[s, '', A.start], [s, '', B.start], ...A.edges, ...B.edges] };
        break;
      }
      case 'cat': {
        const A = build(x.a), B = build(x.b);
        F = { start: A.start, acc: B.acc, states: [...A.states, ...B.states],
          edges: [...A.edges, ...A.acc.map(f => [f, '', B.start]), ...B.edges] };
        break;
      }
      case 'star': {
        const A = build(x.a), s = nw();
        F = { start: s, acc: [s, ...A.acc], states: [s, ...A.states],
          edges: [[s, '', A.start], ...A.edges, ...A.acc.map(f => [f, '', A.start])] };
        break;
      }
      case 'plus': return build({ k: 'cat', a: x.a, b: { k: 'star', a: x.a } });
    }
    if (onPart) onPart(x, F);
    return F;
  };
  return fragM(build(ast), alpha, name);
}
function fragM(F, alpha, name) {
  const M = make(name, 'nfa');
  M.alpha = alpha.slice();
  const order = [F.start], seen = new Set(order);
  for (let i = 0; i < order.length; i++)
    for (const [f, , t] of F.edges) if (f === order[i] && !seen.has(t)) { seen.add(t); order.push(t); }
  for (const s of F.states) if (!seen.has(s)) { seen.add(s); order.push(s); }
  const nm = id => 'q' + order.indexOf(id);
  for (const s of order) addState(M, nm(s));
  for (const [f, a, t] of F.edges) addEdge(M, nm(f), a, nm(t));
  M.start = nm(F.start);
  M.accept = F.acc.map(nm);
  return M;
}

/* GNFA (Lemma 1.60) */
function toGNFA(M, name) {
  const g = make(name, 'gnfa');
  const s = M.states.includes('s') ? fresh(M, 'q_start') : 's';
  const a = M.states.includes('a') ? fresh(M, 'q_accept') : 'a';
  g.states = [s, ...M.states, a];
  g.alpha = M.alpha.slice();
  g.start = s; g.accept = [a];
  if (M.start != null) gset(g, s, M.start, E1);
  for (const e of M.edges) gset(g, e.f, e.t, alt(gget(g, e.f, e.t), e.s === '' ? E1 : sym(e.s)));
  for (const f of M.accept) gset(g, f, a, alt(gget(g, f, a), E1));
  const ps = Object.values(M.pos || {});
  if (ps.length === M.states.length && ps.length) {
    g.pos = JSON.parse(JSON.stringify(M.pos));
    const xs = ps.map(p => p.x), ys = ps.map(p => p.y);
    const st = M.pos[M.start] || { y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    g.pos[s] = { x: Math.min(...xs) - 160, y: st.y };
    g.pos[a] = { x: Math.max(...xs) + 160, y: Math.max(...ys) + 90 };
  }
  return g;
}
/* one step of CONVERT(G): remove q_rip, relabel δ'(qi,qj) = (R1)(R2)*(R3) ∪ (R4) */
function rip(g, q) {
  const s = g.start, a = g.accept[0];
  if (q == null) q = g.states.find(x => x !== s && x !== a);
  if (q == null) throw new Error('only q_start and q_accept are left: the regular expression is on their arrow');
  if (!g.states.includes(q)) throw new Error(`no state ${q}`);
  if (q === s || q === a) throw new Error('q_start and q_accept cannot be ripped');
  const R2 = gget(g, q, q), ch = [];
  for (const qi of g.states) {
    if (qi === a || qi === q) continue;
    for (const qj of g.states) {
      if (qj === s || qj === q) continue;
      const R1 = gget(g, qi, q), R3 = gget(g, q, qj);
      if (R1.k === 'empty' || R3.k === 'empty') continue;
      const R4 = gget(g, qi, qj);
      ch.push({ qi, qj, R1, R2, R3, R4, nw: alt(cat(cat(R1, star(R2)), R3), R4) });
    }
  }
  for (const k of Object.keys(g.g)) { const [f, t] = k.split('\t'); if (f === q || t === q) delete g.g[k]; }
  g.states = g.states.filter(x => x !== q);
  if (g.pos) delete g.pos[q];
  for (const c of ch) gset(g, c.qi, c.qj, c.nw);
  return { q, ch };
}
function toRegex(M, order) {
  const g = M.type === 'gnfa' ? clone(M) : toGNFA(M, M.name + '_gnfa');
  const steps = [], ord = (order || []).slice();
  while (g.states.length > 2) steps.push(rip(g, ord.length ? ord.shift() : undefined));
  return { ast: gget(g, g.start, g.accept[0]), steps, g };
}

/* conversions used by the comparison tools */
function asNFA(M) { return M.type === 'gnfa' ? regexNFA(toRegex(M).ast, M.alpha, M.name) : M; }
function ensureDFA(M, alpha) {
  M = asNFA(M);
  alpha = alpha || M.alpha;
  if (M.start == null) throw new Error(`${M.name} has no start state`);
  if (isDet(M)) return complete(M, alpha).D;
  return subset(M, { alpha }).D;
}
function accepts(M, w) {
  if (M.type === 'gnfa') return simulate(asNFA(M), w).acc;
  return simulate(M, w).acc;
}
function unionAlpha(A, B) { return [...new Set([...A.alpha, ...B.alpha])]; }

function rename(B, taken) {
  const C = clone(B), map = {};
  for (const q of B.states) { let n = q; while (taken.includes(n)) n += '′'; map[q] = n; }
  C.states = B.states.map(q => map[q]);
  C.edges = B.edges.map(e => ({ f: map[e.f], s: e.s, t: map[e.t] }));
  C.start = map[B.start]; C.accept = B.accept.map(q => map[q]);
  return C;
}
function newStart(states) { let n = 'q0'; while (states.includes(n)) n += '′'; return n; }
// Theorem 1.45
function unionNFA(A, B, name) {
  A = asNFA(A); B = rename(asNFA(B), A.states);
  const N = make(name, 'nfa'), s = newStart([...A.states, ...B.states]);
  N.states = [s, ...A.states, ...B.states]; N.alpha = unionAlpha(A, B);
  N.edges = [{ f: s, s: '', t: A.start }, { f: s, s: '', t: B.start }, ...A.edges, ...B.edges];
  N.start = s; N.accept = [...A.accept, ...B.accept];
  return N;
}
// Theorem 1.47
function concatNFA(A, B, name) {
  A = asNFA(A); B = rename(asNFA(B), A.states);
  const N = make(name, 'nfa');
  N.states = [...A.states, ...B.states]; N.alpha = unionAlpha(A, B);
  N.edges = [...A.edges, ...A.accept.map(f => ({ f, s: '', t: B.start })), ...B.edges];
  N.start = A.start; N.accept = B.accept.slice();
  return N;
}
// Theorem 1.49
function starNFA(A, name) {
  A = asNFA(A);
  const N = make(name, 'nfa'), s = newStart(A.states);
  N.states = [s, ...A.states]; N.alpha = A.alpha.slice();
  N.edges = [{ f: s, s: '', t: A.start }, ...A.edges, ...A.accept.map(f => ({ f, s: '', t: A.start }))];
  N.start = s; N.accept = [s, ...A.accept];
  return N;
}
// Theorem 1.25 (product construction)
function product(A, B, op, name) {
  const alpha = unionAlpha(A, B), X = ensureDFA(A, alpha), Y = ensureDFA(B, alpha);
  const dx = dmap(X), dy = dmap(Y), P = make(name, 'dfa');
  P.alpha = alpha;
  const nm = (p, q) => '(' + p + ',' + q + ')';
  const todo = [[X.start, Y.start]];
  addState(P, nm(X.start, Y.start)); P.start = nm(X.start, Y.start);
  while (todo.length) {
    const [p, q] = todo.shift(), n = nm(p, q);
    const ax = X.accept.includes(p), ay = Y.accept.includes(q);
    if (op === 'and' ? ax && ay : ax || ay) P.accept.push(n);
    for (const a of alpha) {
      const p2 = dx.get(key(p, a)), q2 = dy.get(key(q, a)), n2 = nm(p2, q2);
      if (!P.states.includes(n2)) { addState(P, n2); todo.push([p2, q2]); }
      P.edges.push({ f: n, s: a, t: n2 });
    }
  }
  return P;
}
function complement(M, name) {
  const D = ensureDFA(M);
  D.name = name; D.type = 'dfa';
  D.accept = D.states.filter(q => !D.accept.includes(q));
  return D;
}
function reachable(D) {
  const d = dmap(D), seen = [D.start];
  for (let i = 0; i < seen.length; i++) for (const a of D.alpha) { const t = d.get(key(seen[i], a)); if (t != null && !seen.includes(t)) seen.push(t); }
  return seen;
}
function minimize(M, name) {
  const D0 = ensureDFA(M), d = dmap(D0), R = reachable(D0);
  const removed = D0.states.filter(q => !R.includes(q));
  let block = new Map(R.map(q => [q, D0.accept.includes(q) ? 0 : 1])), count = new Set(block.values()).size, rounds = 0;
  for (;;) {
    rounds++;
    const sig = new Map(), nb = new Map();
    for (const q of R) {
      const s = [block.get(q), ...D0.alpha.map(a => block.get(d.get(key(q, a))))].join(',');
      if (!sig.has(s)) sig.set(s, sig.size);
      nb.set(q, sig.get(s));
    }
    block = nb;
    if (sig.size === count) break;
    count = sig.size;
  }
  const groups = [];
  for (const q of R) { const b = block.get(q); (groups[b] = groups[b] || []).push(q); }
  const gname = b => groups[b].length > 1 ? '{' + groups[b].join(',') + '}' : groups[b][0];
  const D = make(name, 'dfa');
  D.alpha = D0.alpha.slice();
  groups.forEach((_, b) => addState(D, gname(b)));
  groups.forEach((gr, b) => { for (const a of D.alpha) D.edges.push({ f: gname(b), s: a, t: gname(block.get(d.get(key(gr[0], a)))) }); });
  D.start = gname(block.get(D0.start));
  D.accept = groups.map((gr, b) => D0.accept.includes(gr[0]) ? gname(b) : null).filter(Boolean);
  return { D, groups: groups.filter(g => g.length > 1), removed, rounds, before: D0.states.length };
}
/* shortest string on which A and B disagree, or null if L(A) = L(B) */
function equiv(A, B) {
  const alpha = unionAlpha(A, B), X = ensureDFA(A, alpha), Y = ensureDFA(B, alpha);
  const dx = dmap(X), dy = dmap(Y);
  const start = key(X.start, Y.start), prev = new Map([[start, null]]), todo = [[X.start, Y.start]];
  while (todo.length) {
    const [p, q] = todo.shift(), k = key(p, q);
    const ap = X.accept.includes(p), aq = Y.accept.includes(q);
    if (ap !== aq) {
      const w = [];
      for (let c = k; prev.get(c); c = prev.get(c).k) w.unshift(prev.get(c).a);
      return { w: w.join(''), a: ap, b: aq };
    }
    for (const a of alpha) {
      const p2 = dx.get(key(p, a)), q2 = dy.get(key(q, a)), k2 = key(p2, q2);
      if (!prev.has(k2)) { prev.set(k2, { k, a }); todo.push([p2, q2]); }
    }
  }
  return null;
}
/* pumping lemma (Theorem 1.70) read off a DFA run: the first repeated state gives x y z */
function pump(M, w) {
  const D = ensureDFA(M), d = dmap(D), p = D.states.length;
  const bad = w.filter(c => !D.alpha.includes(c));
  if (bad.length) throw new Error(`symbol ${bad[0]} is not in Σ`);
  const run = [D.start];
  for (const c of w) run.push(d.get(key(run[run.length - 1], c)));
  const acc = s => { let q = D.start; for (const c of s) q = d.get(key(q, c)); return D.accept.includes(q); };
  let i = -1, j = -1;
  for (let k = 1; k < run.length && i < 0; k++) { const f = run.indexOf(run[k]); if (f < k) { i = f; j = k; } }
  const res = { p, D, inL: acc(w), n: w.length, run };
  if (i < 0) return res;
  const x = w.slice(0, i), y = w.slice(i, j), z = w.slice(j);
  res.x = x.join(''); res.y = y.join(''); res.z = z.join(''); res.q = run[i]; res.i = i; res.j = j;
  res.tests = [0, 1, 2, 3].map(k => { const s = [...x, ...Array(k).fill(y).flat(), ...z]; return { k, s: s.join(''), acc: acc(s) }; });
  return res;
}
/* computation tree of an NFA on w (as in Figure 1.29) */
function tree(M, w, limit = 400) {
  const lines = [];
  let count = 0, any = false, cut = false;
  const rec = (q, pos, prefix, label, last, epsSeen) => {
    if (++count > limit) { cut = true; return; }
    const kids = [];
    for (const e of M.edges) {
      if (e.f !== q) continue;
      if (e.s === '' && !epsSeen.has(e.t)) kids.push({ t: e.t, sym: EPS, pos });
      else if (e.s !== '' && pos < w.length && e.s === w[pos]) kids.push({ t: e.t, sym: e.s, pos: pos + 1 });
    }
    let tag = '';
    if (pos === w.length) { if (M.accept.includes(q)) { tag = '  ✓ accept'; any = true; } else if (!kids.length) tag = '  · end, reject'; }
    else if (!kids.length) tag = '  ✗ dies';
    lines.push({ text: prefix + (label ? (last ? '└─' : '├─') + label + '→ ' : '') + q, tag, ok: tag.includes('✓') });
    const np = prefix + (label ? (last ? '   ' : '│  ') : '');
    kids.forEach((c, i) => rec(c.t, c.pos, np, c.sym, i === kids.length - 1, c.sym === EPS ? new Set([...epsSeen, c.t]) : new Set([c.t])));
  };
  if (M.start != null) rec(M.start, 0, '', '', true, new Set([M.start]));
  return { lines, acc: any, cut };
}

G.FA = { EPS, EMP, E0, E1, sym, show, alt, cat, star, parse, make, clone, addState, addSym, addEdge, gget, gset, key,
  regexSyms, issues, isDet, closure, move, setName, sortSet, simulate, subset, complete, dmap, regexNFA, toGNFA, rip,
  toRegex, asNFA, ensureDFA, accepts, unionNFA, concatNFA, starNFA, product, complement, minimize, equiv, pump, tree, fresh };
})(typeof window !== 'undefined' ? window : globalThis);
