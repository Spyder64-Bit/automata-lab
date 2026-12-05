/* The Lab: visual editor + command console over a set of saved machines. */
(function () {
'use strict';
const F = window.FA, D = window.Dg;
const { esc, nm, setH } = D;
const KEY = 'automata-lab-machines-v1';
const S = { machines: {}, cur: null, sim: null, hist: [], hi: -1, quiet: false, mounted: false };
let ed, root;
const $ = s => root.querySelector(s);

const EXAMPLES = [
  ['M1', 'Fig. 1.4: at least one 1, and an even number of 0s after the last 1', 'dfa M1; q1 -0-> q1; q1 -1-> q2; q2 -1-> q2; q2 -0-> q3; q3 -0,1-> q2; start q1; accept q2'],
  ['M2', 'Ex. 1.7: strings that end in 1', 'dfa M2; q1 -0-> q1; q1 -1-> q2; q2 -1-> q2; q2 -0-> q1; start q1; accept q2'],
  ['M4', 'Ex. 1.11: starts and ends with the same symbol', 'dfa M4; s -a-> q1; s -b-> r1; q1 -a-> q1; q1 -b-> q2; q2 -a-> q1; q2 -b-> q2; r1 -b-> r1; r1 -a-> r2; r2 -a-> r2; r2 -b-> r1; start s; accept q1 r1'],
  ['M5', 'Ex. 1.13: sum mod 3 is 0; R stands for RESET', 'dfa M5; q0 -0,R-> q0; q0 -1-> q1; q0 -2-> q2; q1 -0-> q1; q1 -1-> q2; q1 -2,R-> q0; q2 -0-> q2; q2 -1,R-> q0; q2 -2-> q1; start q0; accept q0'],
  ['E2', 'contains 001 as a substring', 'dfa E2; q -1-> q; q -0-> q0; q0 -1-> q; q0 -0-> q00; q00 -0-> q00; q00 -1-> q001; q001 -0,1-> q001; start q; accept q001'],
  ['N1', 'Fig. 1.27: contains 101 or 11', 'nfa N1; q1 -0,1-> q1; q1 -1-> q2; q2 -0,ε-> q3; q3 -1-> q4; q4 -0,1-> q4; start q1; accept q4'],
  ['N2', 'Ex. 1.30: a 1 third from the end', 'nfa N2; q1 -0,1-> q1; q1 -1-> q2; q2 -0,1-> q3; q3 -0,1-> q4; start q1; accept q4'],
  ['N3', 'Ex. 1.33: 0^k, k a multiple of 2 or 3', 'nfa N3; s -ε-> p0; s -ε-> r0; p0 -0-> p1; p1 -0-> p0; r0 -0-> r1; r1 -0-> r2; r2 -0-> r0; start s; accept p0 r0'],
  ['N4', 'Ex. 1.35 / 1.41', 'nfa N4; 1 -b-> 2; 1 -ε-> 3; 2 -a-> 2,3; 2 -b-> 3; 3 -a-> 1; start 1; accept 1'],
  ['G1', 'Ex. 1.66: try gnfa, rip 2, rip 1', 'dfa G1; 1 -a-> 1; 1 -b-> 2; 2 -a,b-> 2; start 1; accept 2'],
  ['G2', 'Ex. 1.68: try gnfa, rip 1, rip 2, rip 3', 'dfa G2; 1 -a-> 2; 1 -b-> 3; 2 -a-> 1; 2 -b-> 2; 3 -a-> 2; 3 -b-> 1; start 1; accept 2 3'],
];
const CMDS = [
  ['Build', [['dfa M · nfa N', 'new empty machine (or draw it with the tools)'], ['q1 -0,1-> q2', 'add arrows; ε as e or _; NFA targets may be listed: q1 -1-> q1,q2'], ['start q1 · accept q2 q3', 'start and accept states (unaccept q removes one)'], ['alphabet 0 1 · state q5', 'set Σ · add isolated states'], ['del q1 -0-> q2 · del q3', 'remove an arrow or a state · rename q3 r3'], ['regex R = (0∪1)*1 [over 01]', 'NFA from a regular expression (Lemma 1.55)'], ['example N1 · examples', 'load a machine from the chapter']]],
  ['Simulate', [['run 010110', 'load the tape, then step with ▶ ◀ or the arrow keys'], ['test 0 01 ε 111', 'accept or reject several strings'], ['tree 010110', 'computation tree of an NFA run'], ['pump 0011', 'pumping lemma split read off the DFA run']]],
  ['Convert', [['todfa [all]', 'subset construction (Thm 1.39)'], ['gnfa', 'DFA/NFA → GNFA (Lemma 1.60)'], ['rip [q] · toregex', 'one step of CONVERT(G), or all of it'], ['minimize · complete', 'smallest equivalent DFA · add a trap state']]],
  ['Combine and compare', [['union A B · concat A B · star A', 'Thms 1.45, 1.47, 1.49'], ['product A B and|or · complement A', 'product DFA (Thm 1.25) · swap accept states'], ['equiv A (0∪1)*1', 'same language? machines or regexes; shows a string where they differ']]],
  ['Manage', [['ls · use M · show', 'list · switch · print the 5-tuple'], ['copy M2 · drop M · export', 'duplicate · delete · commands that rebuild it'], ['clear · reset', 'clear the console · restore the examples']]],
];

const cur = () => S.machines[S.cur];
const out = (html, cls = '') => { if (S.quiet) return; const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; $('.log').appendChild(d); };
const note = t => out(esc(t), 'note');
class UErr extends Error {}
const fail = m => { throw new UErr(m); };
const need = name => { const M = name ? S.machines[name] : cur(); if (!M) fail(name ? `no machine called ${name} (ls lists them)` : 'no current machine: try example N1 or dfa M'); return M; };
const wordOf = s => (s == null || s === 'ε' || s === 'e' || s === '_') ? [] : [...s];
const word = w => w.length ? esc(w.join ? w.join('') : w) : 'ε';
const autoName = base => { let i = 1; while (S.machines[base + i]) i++; return base + i; };
const touched = M => { if (S.sim && S.sim.name === M.name) S.sim = null; };
const tbl = (head, rows) => `<div class="tw"><table class="dt"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
function put(M, quiet) { if (S.machines[M.name] && !quiet) note(`(replaced the old ${M.name})`); M.pos = M.pos && Object.keys(M.pos).length ? M.pos : {}; S.machines[M.name] = M; S.cur = M.name; S.sim = null; S.fresh = true; }

function edgeCmd(M, f, label, tgt, del) {
  label = label.trim(); tgt = tgt.trim();
  const targets = M.states.includes(tgt) ? [tgt] : tgt.replace(/^\{|\}$/g, '').split(',').map(t => t.trim()).filter(Boolean);
  if (!targets.length || targets.some(t => /\s/.test(t))) fail('write arrows as  q1 -0,1-> q2');
  if (M.type === 'gnfa') {
    const t = targets[0];
    if (del) { F.gset(M, f, t, F.E0); return; }
    const r = F.parse(label).ast; F.addState(M, f); F.addState(M, t); F.regexSyms(r).forEach(a => F.addSym(M, a)); F.gset(M, f, t, r); touched(M); return;
  }
  const syms = label.split(',').map(s => D.symOf(s.trim()));
  if (syms.some(s => [...s].length > 1)) fail('symbols are single characters, separated by commas: q1 -0,1-> q2');
  if (label === '') fail('write ε (or e) for an empty-string arrow');
  for (const t of targets) for (const a of syms) {
    if (del) { M.edges = M.edges.filter(e => !(e.f === f && e.s === a && e.t === t)); continue; }
    if (M.type === 'dfa') {
      if (a === '') fail('a DFA has no ε-arrows: make it an NFA (nfa NAME)');
      const old = M.edges.find(e => e.f === f && e.s === a && e.t !== t);
      if (old) { note(`δ(${f}, ${a}) was ${old.t}, now ${t}: a DFA has one arrow per symbol`); M.edges = M.edges.filter(e => e !== old); }
    }
    F.addEdge(M, f, a, t);
  }
  if (M.start == null && !del) M.start = f;
  touched(M);
}
function newMachine(type, name) {
  name = name || autoName(type === 'dfa' ? 'M' : 'N');
  if (/[\s;-]/.test(name)) fail('machine names cannot contain spaces, ; or -');
  const M = F.make(name, type); M.alpha = ['0', '1']; put(M);
  return `New ${type.toUpperCase()} ${nm(name)} over Σ = {0,1}. Draw it with the tools, or type arrows like <code>q1 -0-> q2</code>.`;
}

const C = {};
C.help = () => out(CMDS.map(([g, list]) => `<b>${g}</b>` + tbl(['command', 'what it does'], list.map(([c, d]) => [esc(c), esc(d)]))).join(''));
C.dfa = a => out(newMachine('dfa', a[0]));
C.nfa = a => out(newMachine('nfa', a[0]));
C.state = a => { const M = need(); a.forEach(q => F.addState(M, q)); touched(M); };
C.start = a => { const M = need(); if (!a[0]) fail('start q1'); if (M.type === 'gnfa') fail('a GNFA keeps its own start state'); F.addState(M, a[0]); M.start = a[0]; touched(M); };
C.accept = a => { const M = need(); if (M.type === 'gnfa') fail('a GNFA keeps its own accept state'); a.forEach(q => { F.addState(M, q); if (!M.accept.includes(q)) M.accept.push(q); }); touched(M); };
C.unaccept = a => { const M = need(); M.accept = M.accept.filter(q => !a.includes(q)); touched(M); };
C.alphabet = a => { const M = need(); const s = a.join(',').split(',').map(x => x.trim()).filter(Boolean); if (s.some(x => [...x].length > 1)) fail('symbols are single characters'); M.alpha = s; M.edges.forEach(e => F.addSym(M, e.s)); touched(M); out(`Σ = {${M.alpha.map(esc).join(', ')}}`); };
C.del = (a, raw) => {
  const M = need(), m = raw.slice(3).trim().match(D.EDGE);
  if (m) { edgeCmd(M, m[1], m[2], m[3], true); return; }
  for (const q of a) {
    if (!M.states.includes(q)) fail(`no state ${q}`);
    if (M.type === 'gnfa' && (q === M.start || q === M.accept[0])) fail('use rip to remove GNFA states');
    M.states = M.states.filter(x => x !== q); M.edges = M.edges.filter(e => e.f !== q && e.t !== q);
    M.accept = M.accept.filter(x => x !== q); if (M.start === q) M.start = null; delete M.pos[q];
    for (const k of Object.keys(M.g)) { const [f, t] = k.split('\t'); if (f === q || t === q) delete M.g[k]; }
  }
  touched(M);
};
C.rename = a => {
  const M = need(), [o, n] = a; if (!n) fail('rename old new');
  if (!M.states.includes(o)) fail(`no state ${o}`); if (M.states.includes(n)) fail(`${n} already exists`);
  const r = q => q === o ? n : q;
  M.states = M.states.map(r); M.edges.forEach(e => { e.f = r(e.f); e.t = r(e.t); }); M.start = r(M.start); M.accept = M.accept.map(r);
  if (M.pos[o]) { M.pos[n] = M.pos[o]; delete M.pos[o]; }
  const g = {}; for (const k of Object.keys(M.g)) { const [f, t] = k.split('\t'); g[F.key(r(f), r(t))] = M.g[k]; } M.g = g;
  touched(M);
};
C.examples = () => out(tbl(['name', 'from the book'], EXAMPLES.map(([n, d]) => [`<a href="#" data-run="example ${esc(n)}">${esc(n)}</a>`, esc(d)])));
C.example = a => {
  if (!a[0]) return C.examples();
  const ex = EXAMPLES.find(e => e[0].toLowerCase() === a[0].toLowerCase()); if (!ex) fail(`no example ${a[0]} (examples lists them)`);
  delete S.machines[ex[0]];
  S.quiet = true; try { runLine(ex[2]); } finally { S.quiet = false; }
  out(`${nm(ex[0])}: ${esc(ex[1])}`);
};
C.ls = C.list = () => out(tbl(['name', 'type', 'states', 'Σ'], Object.values(S.machines).map(M => [`<a href="#" data-run="use ${esc(M.name)}">${nm(M.name)}</a>`, M.type.toUpperCase(), M.states.length, esc(M.alpha.join(' '))])));
C.use = a => { need(a[0]); S.cur = a[0]; S.sim = null; S.fresh = true; };
C.show = () => out(defHTML(need()));
C.copy = a => { const M = need(); const n = a[0] || autoName(M.name + '.copy'); put(F.clone(M, n)); out(`copied to ${nm(n)}`); };
C.drop = a => { const M = need(a[0]); delete S.machines[M.name]; if (S.cur === M.name) S.cur = Object.keys(S.machines).pop() || null; S.sim = null; S.fresh = true; note(`deleted ${M.name}`); };
C.clear = () => { $('.log').innerHTML = ''; };
C.reset = () => { S.machines = {}; S.cur = null; S.sim = null; loadExamples(); S.cur = 'N1'; S.fresh = true; C.clear(); out('Examples restored; your own machines were removed.'); };
C.export = () => { const src = scriptOf(need()); out(`<pre>${esc(src.replace(/; /g, ';\n'))}</pre><button class="btn" data-copy="${esc(src)}">Copy</button>`); };
function scriptOf(M) {
  const L = [M.type === 'gnfa' ? `gnfa new ${M.name}` : `${M.type} ${M.name}`];
  if (M.alpha.length) L.push('alphabet ' + M.alpha.join(' '));
  if (M.type === 'gnfa') { for (const k of Object.keys(M.g)) { const [f, t] = k.split('\t'); L.push(`${f} -${F.show(M.g[k])}-> ${t}`); } return L.join('; '); }
  L.push('state ' + M.states.join(' '));
  const groups = new Map();
  for (const e of M.edges) { const k = e.f + '\t' + e.t; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e.s === '' ? 'ε' : e.s); }
  for (const [k, s] of groups) { const [f, t] = k.split('\t'); L.push(`${f} -${s.join(',')}-> ${t}`); }
  if (M.start != null) L.push('start ' + M.start);
  if (M.accept.length) L.push('accept ' + M.accept.join(' '));
  return L.join('; ');
}
function runnable(M) { if (M.type === 'gnfa') fail('run a DFA or NFA; for a GNFA use test, or toregex'); if (M.start == null) fail(`${M.name} has no start state: start q1`); }
C.run = a => {
  const M = need(); runnable(M);
  const w = wordOf(a[0]), bad = [...new Set(w.filter(c => !M.alpha.includes(c)))];
  if (bad.length) note(`${bad.join(', ')} is not in Σ = {${M.alpha.join(',')}}: no arrow can read it`);
  const r = F.simulate(M, w);
  S.sim = { name: M.name, w, steps: r.steps, acc: r.acc, k: 0 };
  if (M.type === 'dfa') { const i = F.issues(M); if (i.miss.length) note(`δ is missing ${i.miss.length} arrow(s); a run that needs one dies (complete adds a trap state)`); }
  out(`Run of ${nm(M.name)} on ${word(w)}:` + tbl(['step', 'read', M.type === 'dfa' ? 'state' : 'states'], r.steps.map((s, i) => [i, i ? esc(s.sym) : '—', M.type === 'dfa' && s.S.length <= 1 ? (s.S.length ? nm(s.S[0]) : '∅') : setH(s.S)])) + (r.acc ? '<span class="badge yes">accepted</span>' : '<span class="badge no">rejected</span>') + ' <span class="mute">step through it with ▶</span>');
};
C.test = a => { const M = need(); if (M.type !== 'gnfa') runnable(M); if (!a.length) fail('test 0 01 ε'); out(tbl(['string', 'result'], a.map(s => [word(wordOf(s)), F.accepts(M, wordOf(s)) ? '<b class="ok">accept</b>' : '<span class="bad">reject</span>']))); };
C.tree = a => { const M = need(); runnable(M); const t = F.tree(M, wordOf(a[0])); out(`Computation tree of ${nm(M.name)} on ${word(wordOf(a[0]))}:<pre>${t.lines.map(l => esc(l.text) + (l.ok ? `<b class="ok">${esc(l.tag)}</b>` : `<span class="mute">${esc(l.tag)}</span>`)).join('\n')}</pre>` + (t.acc ? '<span class="badge yes">some branch accepts</span>' : '<span class="badge no">no branch accepts</span>')); };
C.pump = a => {
  const M = need(), w = wordOf(a[0]), r = F.pump(M, w);
  let h = `Pumping length p = ${r.p}. ${r.inL ? `s = ${word(w)} is in the language.` : `<span class="bad">s = ${word(w)} is not in the language</span>, so the lemma says nothing about it.`}`;
  if (r.x == null) return out(h + '<div>No state repeats while reading s, so there is no split.</div>');
  out(h + `<div>The run repeats ${nm(r.q)} after ${r.i} and ${r.j} symbols:</div>` + tbl(['x', 'y', 'z'], [[word(r.x), `<b>${word(r.y)}</b>`, word(r.z)]]) + tbl(['i', 'xyⁱz', 'result'], r.tests.map(t => [t.k, word(t.s), t.acc ? '<b class="ok">accept</b>' : '<span class="bad">reject</span>'])));
};
C.todfa = a => {
  const M = need(); if (M.type === 'gnfa') fail('turn a GNFA into a regex first (toregex)'); runnable(M);
  const all = a.includes('all'), name = a.find(x => x !== 'all') || M.name + '.dfa';
  if (all && M.states.length > 6) fail('all lists 2^k subsets: use it with at most 6 states');
  const r = F.subset(M, { all, name }), eps = M.edges.some(e => e.s === '');
  put(r.D, true);
  out(`Subset construction on ${nm(M.name)}. Start: ${eps ? `E({${nm(M.start)}}) = ` : ''}${nm(r.st)}.` + tbl(['R', ...M.alpha.map(s => `δ′(R, ${esc(s)})`), ''], r.rows.map(x => [(x.n === r.st ? '→ ' : '') + nm(x.n), ...M.alpha.map(s => nm(x.to[s])), x.acc ? 'accept' : ''])) + `<div class="mute">${r.D.states.length} states.</div>`);
};
C.gnfa = a => {
  if (a[0] === 'new') { const n = a[1] || autoName('G'), g = F.make(n, 'gnfa'); g.states = ['s', 'a']; g.start = 's'; g.accept = ['a']; put(g); out(`Empty GNFA ${nm(n)}: add arrows like <code>s -(0∪1)*-> a</code>`); return; }
  const M = need(); if (M.type === 'gnfa') fail(`${M.name} is already a GNFA: rip a state`); runnable(M);
  const g = F.toGNFA(M, a[0] || M.name + '.gnfa'); put(g, true);
  out(`GNFA ${nm(g.name)}: new start ${nm(g.start)} → ${nm(M.start)} by ε, new accept ${nm(g.accept[0])} reached by ε from ${setH(M.accept)}. Now <code>rip</code> states, or <code>toregex</code>.`);
};
function ripHTML(st) {
  if (!st.ch.length) return `Removed ${nm(st.q)}: no path went through it.`;
  return `Ripped ${nm(st.q)}; δ′(q<sub>i</sub>,q<sub>j</sub>) = (R<sub>1</sub>)(R<sub>2</sub>)*(R<sub>3</sub>) ∪ (R<sub>4</sub>):` + tbl(['q<sub>i</sub> → q<sub>j</sub>', 'R<sub>1</sub>', 'R<sub>2</sub>', 'R<sub>3</sub>', 'R<sub>4</sub>', 'new label'], st.ch.map(c => [nm(c.qi) + ' → ' + nm(c.qj), esc(F.show(c.R1)), esc(F.show(c.R2)), esc(F.show(c.R3)), esc(F.show(c.R4)), `<b>${esc(F.show(c.nw))}</b>`]));
}
C.rip = a => {
  const M = need(); if (M.type !== 'gnfa') fail('rip works on a GNFA: type gnfa first');
  const st = F.rip(M, a[0]); touched(M);
  out(ripHTML(st) + (M.states.length === 2 ? `<div>Regular expression: <b>${esc(F.show(F.gget(M, M.start, M.accept[0])))}</b></div>` : ''));
};
C.toregex = a => { const M = need(); if (M.type !== 'gnfa') runnable(M); const r = F.toRegex(M, a); out(r.steps.map(st => `<div>${ripHTML(st)}</div>`).join('') + `<div>Regular expression: <b>${esc(F.show(r.ast))}</b></div>`); };
C.regex = (a, raw) => {
  const m = raw.match(/^regex\s+(?:([^\s=]+)\s*=\s*)?(.+?)(?:\s+over\s+(\S+))?$/); if (!m) fail('regex R = (0∪1)*1');
  const name = m[1] || autoName('R'), over = m[3] ? [...m[3].replace(/,/g, '')] : null;
  const p = F.parse(m[2], over), N = F.regexNFA(p.ast, p.alpha, name);
  put(N, true); out(`NFA for <b>${esc(F.show(p.ast))}</b> over Σ = {${p.alpha.map(esc).join(',')}}: ${N.states.length} states.`);
};
C.minimize = a => { const M = need(a[0]), r = F.minimize(M, a[1] || M.name + '.min'); put(r.D, true); out(`Minimal DFA ${nm(r.D.name)}: ${r.before} → ${r.D.states.length} states.` + (r.removed.length ? ` Unreachable: ${setH(r.removed)}.` : '') + (r.groups.length ? ` Merged: ${r.groups.map(setH).join(', ')}.` : ' No two states were equivalent.')); };
C.complete = a => { const M = need(a[0]); if (M.type !== 'dfa') fail('complete works on a DFA'); const r = F.complete(M); Object.assign(M, { states: r.D.states, edges: r.D.edges }); touched(M); out(r.dead ? `Added trap state ${nm(r.dead)}.` : 'δ was already total.'); };
const pick = n => S.machines[n] || (() => { try { const p = F.parse(n); return F.regexNFA(p.ast, p.alpha, n); } catch (e) { fail(`${n} is neither a machine nor a regular expression (${e.message})`); } })();
C.union = a => { const [A, B] = [need(a[0]), need(a[1])]; put(F.unionNFA(A, B, a[2] || `${A.name}.or.${B.name}`), true); out(`Union NFA ${nm(cur().name)} (Thm 1.45).`); };
C.concat = a => { const [A, B] = [need(a[0]), need(a[1])]; put(F.concatNFA(A, B, a[2] || `${A.name}.${B.name}`), true); out(`Concatenation NFA ${nm(cur().name)} (Thm 1.47).`); };
C.star = a => { const A = need(a[0]); put(F.starNFA(A, a[1] || `${A.name}.star`), true); out(`Star NFA ${nm(cur().name)} (Thm 1.49).`); };
C.product = a => { const [A, B] = [need(a[0]), need(a[1])], op = a[2] === 'or' ? 'or' : 'and'; put(F.product(A, B, op, a[3] || `${A.name}.${op}.${B.name}`), true); out(`Product DFA ${nm(cur().name)}: ${cur().states.length} reachable pairs.`); };
C.complement = C.not = a => { const A = need(a[0]); put(F.complement(A, a[1] || `${A.name}.not`), true); out(`Complement DFA ${nm(cur().name)}.`); };
C.equiv = a => { if (a.length < 2) fail('equiv A B (machines or regexes without spaces)'); const r = F.equiv(pick(a[0]), pick(a[1])); out(r ? `<span class="bad">Different.</span> On ${word(r.w)}: ${esc(a[0])} ${r.a ? 'accepts' : 'rejects'}, ${esc(a[1])} ${r.b ? 'accepts' : 'rejects'}.` : `<b class="ok">Same language.</b>`); };
C.next = () => step(1); C.back = () => step(-1);

function runLine(line) {
  for (let part of line.split(/;|\n/)) {
    part = part.trim(); if (!part) continue;
    const m = part.match(D.EDGE);
    if (m && !/^(del|equiv|regex)\s/.test(part)) { edgeCmd(need(), m[1], m[2], m[3]); continue; }
    const [c, ...a] = part.split(/\s+/);
    const fn = C[c.toLowerCase()] || { ex: C.example, '?': C.help, convert: C.toregex, min: C.minimize }[c.toLowerCase()];
    if (!fn) fail(`unknown command ${c}: type help`);
    fn(a, part);
  }
}
function exec(line) {
  line = line.trim(); if (!line) return;
  out('› ' + esc(line), 'cmd'); S.hist.push(line); S.hist = S.hist.slice(-80); S.hi = -1;
  try { runLine(line); } catch (e) { out(esc(e instanceof UErr ? e.message : 'error: ' + e.message), 'err'); if (!(e instanceof UErr)) console.error(e); }
  save(); render();
  const L = $('.log'); L.scrollTop = L.scrollHeight;
}

function defHTML(M) {
  let h = `<p>${nm(M.name)} = ${M.type === 'gnfa' ? '(Q, Σ, δ, q<sub>start</sub>, q<sub>accept</sub>)' : '(Q, Σ, δ, q<sub>0</sub>, F)'}, ${M.type === 'nfa' ? 'an' : 'a'} ${M.type.toUpperCase()}</p><p>Q = ${setH(M.states)}</p><p>Σ = {${M.alpha.map(esc).join(', ')}}</p>`;
  if (M.type === 'gnfa') {
    const rows = M.states.filter(q => q !== M.accept[0]), cols = M.states.filter(q => q !== M.start);
    return h + tbl(['', ...cols.map(nm)], rows.map(r => [nm(r), ...cols.map(c => esc(F.show(F.gget(M, r, c))))]));
  }
  const syms = M.alpha.concat(M.type === 'nfa' ? [''] : []);
  h += tbl(['δ', ...syms.map(s => s === '' ? 'ε' : esc(s))], M.states.map(q => [(q === M.start ? '→ ' : '') + (M.accept.includes(q) ? '* ' : '') + nm(q), ...syms.map(a => { const ts = M.edges.filter(e => e.f === q && e.s === a).map(e => e.t); return M.type === 'dfa' ? (ts.length ? ts.map(nm).join(' / ') : '—') : setH(ts); })]));
  h += `<p>q<sub>0</sub> = ${M.start != null ? nm(M.start) : '<span class="bad">not set</span>'}, F = ${setH(M.accept)}</p>`;
  if (M.type === 'dfa') { const i = F.issues(M); if (i.miss.length) h += `<p class="bad small">δ is not total: ${i.miss.slice(0, 5).map(([q, a]) => `δ(${nm(q)}, ${esc(a)})`).join(', ')}${i.miss.length > 5 ? '…' : ''} missing. <code>complete</code> adds a trap state.</p>`; }
  return h;
}

function step(d) {
  if (!S.sim) return;
  S.sim.k = Math.max(0, Math.min(S.sim.w.length, S.sim.k + d)); showSim();
}
function showSim() {
  const M = cur(), sim = S.sim && M && S.sim.name === M.name ? S.sim : null;
  root.querySelectorAll('.lab-steps button').forEach(b => { const d = +b.dataset.d; b.disabled = !sim || (d < 0 ? sim.k === 0 : sim.k === sim.w.length); });
  if (!sim) { ed.showRun(null, null); $('.tape').innerHTML = ''; $('.lab-status').innerHTML = M && M.type === 'gnfa' ? 'GNFA: use <code>rip</code> or <code>toregex</code>' : 'Type <code>run 0101</code> to load the tape'; return; }
  const st = sim.steps[sim.k], n = sim.w.length;
  ed.showRun(new Set(st.S), new Set(st.used));
  $('.tape').innerHTML = sim.w.map((c, i) => `<span class="cell${i < sim.k ? ' done' : ''}${i === sim.k ? ' cur' : ''}">${esc(c)}</span>`).join('') + `<span class="cell endc${sim.k === n ? ' cur' : ''}">${n ? '⊣' : 'ε'}</span>`;
  const set = M.type === 'dfa' && st.S.length === 1 ? nm(st.S[0]) : setH(st.S);
  $('.lab-status').innerHTML = sim.k === n ? `in ${set} ${sim.acc ? '<span class="badge yes">accepted</span>' : '<span class="badge no">rejected</span>'}` : `step ${sim.k}/${n} · in ${set}`;
}
function render() {
  const M = cur();
  $('.lab-chips').innerHTML = Object.values(S.machines).map(m => `<button class="chip" type="button" data-use="${esc(m.name)}" aria-pressed="${m.name === S.cur}">${nm(m.name)}<small>${m.type.toUpperCase()}</small></button>`).join('') + '<button class="chip add" type="button" data-run="dfa">+ DFA</button><button class="chip add" type="button" data-run="nfa">+ NFA</button>';
  if (M) { if (S.fresh || ed.M !== M) ed.setMachine(M, false); else ed.draw(); S.fresh = false; }
  else ed.setMachine(F.make('—', 'dfa'), true);
  $('.lab-title').innerHTML = M ? `${nm(M.name)} <small>${M.type.toUpperCase()} · ${M.states.length} state${M.states.length === 1 ? '' : 's'} · Σ = {${M.alpha.map(esc).join(',')}}</small>` : 'No machine';
  $('.lab-def').innerHTML = '<h2>Formal definition</h2>' + (M ? defHTML(M) : '<p>No machine.</p>');
  const sg = ['help', 'examples'];
  if (M && M.type !== 'gnfa') sg.push('run ' + (M.alpha.slice(0, 2).join('') || '01').repeat(2), 'test ', 'tree ');
  if (M && M.type === 'nfa') sg.push('todfa', 'gnfa'); if (M && M.type === 'dfa') sg.push('minimize', 'gnfa', 'complement'); if (M && M.type === 'gnfa') sg.push('rip', 'toregex');
  $('.sugg').innerHTML = sg.map(c => `<button type="button" data-ins="${esc(c)}">${esc(c)}</button>`).join('') + ['ε', '∅', '∪', 'Σ'].map(k => `<button type="button" class="k" data-key="${k}">${k}</button>`).join('');
  showSim();
  const ch = $('.lab-chips'), on = ch.querySelector('[aria-pressed=true]');
  if (on && (on.offsetLeft < ch.scrollLeft || on.offsetLeft + on.offsetWidth > ch.scrollLeft + ch.clientWidth)) ch.scrollLeft = on.offsetLeft - 8;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify({ machines: S.machines, cur: S.cur, hist: S.hist })); } catch (e) {} }
function loadExamples() { S.quiet = true; for (const ex of EXAMPLES) { try { runLine(ex[2]); } catch (e) { console.error(ex[0], e); } } S.quiet = false; }

function mount(host) {
  if (S.mounted) { host.appendChild(root); render(); return; }
  root = document.createElement('div'); root.className = 'lab';
  root.innerHTML = `<div class="lab-head"><h1>Lab</h1><p class="lede">Draw machines with the tools or type commands. Everything you make is kept in this browser.</p></div><nav class="lab-chips chips" aria-label="Machines"></nav>
  <div class="lab-work"><section class="plate"><div class="bar"><h2 class="lab-title"></h2></div><div class="lab-ed"></div><div class="tapebar"><div class="lab-steps"><button type="button" data-d="-1e9" aria-label="Back to start">⏮</button><button type="button" data-d="-1" aria-label="Previous">◀</button><button type="button" data-d="1" aria-label="Next">▶</button><button type="button" data-d="1e9" aria-label="End">⏭</button></div><div class="tape"></div><div class="lab-status"></div></div></section>
  <section class="plate console"><div class="bar"><h2>Console</h2><span class="mute small">↑ ↓ history · ← → step when the line is empty</span></div><div class="log" aria-live="polite"></div><div class="inrow"><form autocomplete="off"><input class="cmdin" spellcheck="false" aria-label="Command" placeholder="help · example N1 · run 0101"><button class="btn pri" type="submit" aria-label="Run">↵</button></form><div class="sugg"></div></div></section></div>
  <div class="lab-below"><section class="plate lab-def"></section><section class="plate"><h2>Commands</h2><div class="ref">${CMDS.map(([g, list]) => `<h3>${g}</h3><dl>${list.map(([c, d]) => `<dt>${esc(c)}</dt><dd>${esc(d)}</dd>`).join('')}</dl>`).join('')}</div></section></div>`;
  host.appendChild(root);
  ed = new D.Editor($('.lab-ed'), { alphaEditable: true, onChange: M => { touched(M); save(); $('.lab-def').innerHTML = '<h2>Formal definition</h2>' + defHTML(M); $('.lab-title').innerHTML = `${nm(M.name)} <small>${M.type.toUpperCase()} · ${M.states.length} states · Σ = {${M.alpha.map(esc).join(',')}}</small>`; showSim(); } });
  root.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const i = $('.cmdin'); const v = i.value; i.value = ''; exec(v); });
  $('.cmdin').addEventListener('keydown', e => {
    const i = e.target;
    if (e.key === 'ArrowUp' && (i.value === '' || S.hi >= 0)) { e.preventDefault(); if (!S.hist.length) return; S.hi = S.hi < 0 ? S.hist.length - 1 : Math.max(0, S.hi - 1); i.value = S.hist[S.hi]; }
    else if (e.key === 'ArrowDown' && S.hi >= 0) { e.preventDefault(); S.hi++; if (S.hi >= S.hist.length) { S.hi = -1; i.value = ''; } else i.value = S.hist[S.hi]; }
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && i.value === '' && S.sim) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
  });
  root.addEventListener('click', e => {
    const s = e.target.closest('.lab-steps [data-d]'); if (s) { step(+s.dataset.d); return; }
    const t = e.target.closest('[data-use],[data-run],[data-ins],[data-key],[data-copy]'); if (!t || t.closest('.ed')) return;
    e.preventDefault();
    if (t.dataset.use) exec('use ' + t.dataset.use);
    else if (t.dataset.run) exec(t.dataset.run);
    else if (t.dataset.ins) { const v = t.dataset.ins; if (v.endsWith(' ')) { $('.cmdin').value = v; $('.cmdin').focus(); } else exec(v); }
    else if (t.dataset.key) { const i = $('.cmdin'), p = i.selectionStart ?? i.value.length; i.value = i.value.slice(0, p) + t.dataset.key + i.value.slice(i.selectionEnd ?? p); i.focus(); i.setSelectionRange(p + 1, p + 1); }
    else if (t.dataset.copy) navigator.clipboard?.writeText(t.dataset.copy).then(() => { t.textContent = 'Copied'; }, () => { t.textContent = 'Select the text to copy'; });
  });
  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (saved && saved.machines && Object.keys(saved.machines).length) { S.machines = saved.machines; S.cur = saved.cur in saved.machines ? saved.cur : Object.keys(saved.machines)[0]; S.hist = saved.hist || []; out(`Welcome back: ${Object.keys(S.machines).length} machines restored. Type <code>help</code> for every command.`, 'note'); }
  else { loadExamples(); S.cur = 'N1'; out('The examples from the chapter are loaded (the chips above). This is N₁: press ▶ to step through 010110, draw with the tools, or type <code>help</code>.', 'note'); out('› run 010110', 'cmd'); runLine('run 010110'); S.sim.k = 2; }
  S.fresh = true; S.mounted = true;
  render();
}
window.Lab = { mount, keydown: e => { if (!S.mounted || !root.isConnected || !S.sim || e.target.closest('input,textarea')) return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); } } };
})();
