/* State diagrams: drawing, automatic layout, compact machine specs and the visual editor. */
(function () {
'use strict';
const F = window.FA;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NR = 24;
let uid = 0;

/* q1 -> q + subscript 1, q_even -> q + subscript even */
function subs(name) {
  const out = []; let last = 0, m;
  const re = /([A-Za-z])(\d+)|_([A-Za-z0-9]+)/g;
  name = String(name);
  while ((m = re.exec(name))) {
    if (m[1]) out.push([name.slice(last, m.index) + m[1], 0], [m[2], 1]);
    else out.push([name.slice(last, m.index), 0], [m[3], 1]);
    last = re.lastIndex;
  }
  out.push([name.slice(last), 0]);
  return out.filter(p => p[0] !== '');
}
const nm = name => subs(name).map(([t, s]) => s ? `<sub>${esc(t)}</sub>` : esc(t)).join('');
const setH = list => list.length ? '{' + list.map(nm).join(', ') + '}' : '∅';
const textW = q => subs(q).reduce((w, [t, s]) => w + [...t].length * (s ? 7 : 9.5), 0);

/* compact spec: "dfa M; q1 -0,1-> q2; start q1; accept q2"  or  "regex: (0∪1)*1 over 01" */
const EDGE = /^([^\s-]+)\s*-(.*?)->\s*(.+)$/;
const symOf = s => (s === 'ε' || s === 'e' || s === '_' || s === 'eps') ? '' : s;
function mk(src, name) {
  src = src.trim();
  const r = src.match(/^regex\s*:\s*(.+?)(?:\s+over\s+(\S+))?$/);
  if (r) { const p = F.parse(r[1], r[2] ? [...r[2].replace(/,/g, '')] : null); return F.regexNFA(p.ast, p.alpha, name || 'R'); }
  const parts = src.split(';').map(s => s.trim()).filter(Boolean);
  const head = parts.shift().split(/\s+/);
  const M = F.make(name || head[1] || 'M', head[0]);
  for (const p of parts) {
    const e = p.match(EDGE);
    if (e) {
      for (const t of e[3].split(',').map(s => s.trim())) for (const s of e[2].split(',')) F.addEdge(M, e[1], symOf(s.trim()), t);
      if (M.start == null) M.start = e[1];
      continue;
    }
    const [c, ...a] = p.split(/\s+/);
    if (c === 'start') { F.addState(M, a[0]); M.start = a[0]; }
    else if (c === 'accept') a.forEach(q => { F.addState(M, q); if (!M.accept.includes(q)) M.accept.push(q); });
    else if (c === 'alphabet') { M.alpha = a.join('').replace(/,/g, '').split(''); M.alpha.sort(); }
    else if (c === 'state') a.forEach(q => F.addState(M, q));
  }
  return M;
}

/* layered layout from the start state (breadth first); GNFA accept goes last */
function layout(M, o = {}) {
  const qs = M.states, pos = {};
  const narrow = (o.width || 800) < 520, gap = narrow ? 120 : 165, vgap = narrow ? 96 : 116;
  if (o.circle) {
    const R = Math.max(120, qs.length * 32);
    qs.forEach((q, i) => { const t = Math.PI + i * 2 * Math.PI / qs.length; pos[q] = { x: R * Math.cos(t), y: R * Math.sin(t) }; });
    M.pos = pos; return;
  }
  const nb = q => M.type === 'gnfa'
    ? Object.keys(M.g).map(k => k.split('\t')).filter(([f]) => f === q).map(([, t]) => t)
    : M.edges.filter(e => e.f === q).map(e => e.t);
  const layer = {}, order = [];
  if (M.start != null && qs.includes(M.start)) { layer[M.start] = 0; order.push(M.start); }
  for (let i = 0; i < order.length; i++) for (const t of nb(order[i])) if (!(t in layer)) { layer[t] = layer[order[i]] + 1; order.push(t); }
  const mx = Math.max(0, ...Object.values(layer));
  for (const q of qs) if (!(q in layer)) { layer[q] = mx + 1; order.push(q); }
  if (M.type === 'gnfa' && qs.length > 1) layer[M.accept[0]] = Math.max(...qs.filter(q => q !== M.accept[0]).map(q => layer[q])) + 1;
  const cols = {};
  for (const q of order) (cols[layer[q]] = cols[layer[q]] || []).push(q);
  let x = 0;
  for (const l of Object.keys(cols).map(Number).sort((a, b) => a - b)) {
    const list = cols[l], wmax = Math.max(...list.map(textW));
    list.forEach((q, i) => { pos[q] = { x, y: (i - (list.length - 1) / 2) * vgap + (list.length === 1 && l % 2 ? 22 : 0) }; });
    x += Math.max(gap, wmax + 96);
  }
  M.pos = pos;
}
/* place the machine inside a W x H box (used by the editor, which works in pixels) */
function fitInto(M, W, H, pad = 56) {
  if (!M.states.length) return;
  if (M.states.some(q => !M.pos || !M.pos[q])) layout(M, { width: W });
  const ps = M.states.map(q => M.pos[q]);
  const x0 = Math.min(...ps.map(p => p.x)), x1 = Math.max(...ps.map(p => p.x)), y0 = Math.min(...ps.map(p => p.y)), y1 = Math.max(...ps.map(p => p.y));
  const s = Math.min(1, (W - 2 * pad) / Math.max(1, x1 - x0), (H - 2 * pad - 50) / Math.max(1, y1 - y0));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (const q of M.states) { const p = M.pos[q]; M.pos[q] = { x: W / 2 + (p.x - cx) * s + 14, y: H / 2 + (p.y - cy) * s + 8 }; }
}

/* draw M into svg. o: {active:Set, used:Set(edge index), hot:Set(group keys), fit:true, maxScale, temp:{x1,y1,x2,y2}} */
function render(svg, M, o = {}) {
  if (!svg.dataset.mid) svg.dataset.mid = 'm' + (++uid);
  const mid = svg.dataset.mid;
  const W = svg.clientWidth || 600, H = svg.clientHeight || 360;
  if (!M || !M.states.length) { svg.innerHTML = ''; if (o.fit !== false) svg.setAttribute('viewBox', `0 0 ${W} ${H}`); return; }
  if (M.states.some(q => !M.pos || !M.pos[q])) { if (o.fit === false) fitInto(M, W, H); else layout(M, { width: W }); }
  const on = o.active || new Set(), used = o.used || new Set(), hotK = o.hot || new Set();
  const geo = {};
  for (const q of M.states) { const p = M.pos[q]; geo[q] = { x: p.x, y: p.y, rx: Math.max(NR, textW(q) / 2 + 13), ry: NR }; }
  const groups = new Map();
  if (M.type === 'gnfa') {
    for (const k of Object.keys(M.g)) { const [f, t] = k.split('\t'); if (geo[f] && geo[t]) groups.set(k, { f, t, label: F.show(M.g[k]), hot: hotK.has(k) }); }
  } else {
    M.edges.forEach((e, i) => {
      const k = e.f + '\t' + e.t; if (!geo[e.f] || !geo[e.t]) return;
      if (!groups.has(k)) groups.set(k, { f: e.f, t: e.t, syms: [], hot: hotK.has(k) });
      const g = groups.get(k); g.syms.push(e.s === '' ? 'ε' : e.s); if (used.has(i)) g.hot = true;
    });
  }
  const bnd = (n, tx, ty) => { const dx = tx - n.x, dy = ty - n.y; const t = 1 / Math.sqrt((dx / n.rx) ** 2 + (dy / n.ry) ** 2 || 1); return [n.x + dx * t, n.y + dy * t]; };
  let edges = '', labels = '';
  const ext = [];
  for (const [k, g] of groups) {
    let text = g.label != null ? g.label : g.syms.join(',');
    const full = text; if (text.length > 34) text = text.slice(0, 32) + '…';
    const cls = g.hot ? ' hot' : '', mk = `url(#${mid}${g.hot ? 'h' : 'a'})`, dk = esc(k);
    const A = geo[g.f], B = geo[g.t];
    let d, lx, ly;
    if (g.f === g.t) {
      const blocked = Object.values(geo).some(o2 => o2 !== A && Math.abs(o2.x - A.x) < 70 && o2.y < A.y && A.y - o2.y < 130);
      const sg = blocked ? 1 : -1, y0 = A.y + sg * (A.rx > NR ? NR : 21);
      d = `M${A.x - 12} ${y0} C${A.x - 36} ${y0 + sg * 58} ${A.x + 36} ${y0 + sg * 58} ${A.x + 12} ${y0}`;
      lx = A.x; ly = y0 + sg * (blocked ? 62 : 54);
    } else {
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      let bend = 0;
      if (groups.has(g.t + '\t' + g.f)) bend = 30;
      else {
        for (const c of Object.values(geo)) {
          if (c === A || c === B) continue;
          const t = ((c.x - A.x) * dx + (c.y - A.y) * dy) / (len * len);
          if (t <= 0 || t >= 1) continue;
          const dd = (c.x - A.x) * nx + (c.y - A.y) * ny;
          if (Math.abs(dd) < c.rx + 14) { bend = dd > 0 ? -52 : 52; break; }
        }
      }
      const mx = (A.x + B.x) / 2 + nx * bend, my = (A.y + B.y) / 2 + ny * bend;
      const [x0, y0] = bnd(A, mx, my), [x2, y2] = bnd(B, mx, my);
      d = `M${x0} ${y0} Q${mx} ${my} ${x2} ${y2}`;
      lx = 0.25 * x0 + 0.5 * mx + 0.25 * x2; ly = 0.25 * y0 + 0.5 * my + 0.25 * y2;
      let sx = nx, sy = ny; if (bend < 0 || (bend === 0 && ny > 0)) { sx = -nx; sy = -ny; }
      lx += sx * (10 + Math.abs(sx) * text.length * 3.8); ly += sy * 14;
    }
    edges += `<g class="eg" data-k="${dk}"><path class="hit" d="${d}"/><path class="edge${cls}" marker-end="${mk}" d="${d}"/></g>`;
    labels += `<text class="lb${cls}" data-k="${dk}" x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="central"><title>${esc(full)}</title>${esc(text)}</text>`;
    ext.push([lx - text.length * 4.5, ly - 12], [lx + text.length * 4.5, ly + 12]);
  }
  let nodes = '';
  for (const q of M.states) {
    const n = geo[q], acc = M.accept.includes(q), cls = on.has(q) ? ' on' : '';
    const shape = (rx, ry, extra) => n.rx > NR ? `<rect class="ring" ${extra} x="${-rx}" y="${-ry}" width="${2 * rx}" height="${2 * ry}" rx="${ry}"/>` : `<circle class="ring" ${extra} r="${ry}"/>`;
    let lab = `<text class="st" text-anchor="middle" dominant-baseline="central">`, sh = 0;
    for (const [t, s] of subs(q)) {
      if (s && !sh) { lab += `<tspan dy="5" font-size="13">${esc(t)}</tspan>`; sh = 1; }
      else if (!s && sh) { lab += `<tspan dy="-5">${esc(t)}</tspan>`; sh = 0; }
      else lab += `<tspan${s ? ' font-size="13"' : ''}>${esc(t)}</tspan>`;
    }
    lab += '</text>';
    nodes += `<g class="node${cls}" data-q="${esc(q)}" transform="translate(${n.x} ${n.y})">${shape(n.rx, n.ry, '')}${acc ? shape(n.rx - 4.5, n.ry - 4.5, 'style="fill:none"') : ''}${lab}</g>`;
    if (q === M.start) edges += `<path class="edge" marker-end="url(#${mid}a)" d="M${n.x - n.rx - 40} ${n.y} L${n.x - n.rx - 2} ${n.y}"/>`;
  }
  if (o.temp) edges += `<path class="edge temp" d="M${o.temp.x1} ${o.temp.y1} L${o.temp.x2} ${o.temp.y2}"/>`;
  if (o.fit === false) svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  else {
    const xs = [], ys = [];
    for (const n of Object.values(geo)) { xs.push(n.x - n.rx - 50, n.x + n.rx + 20); ys.push(n.y - NR - 20, n.y + NR + 20); }
    for (const [x, y] of ext) { xs.push(x); ys.push(y); }
    const ms = o.maxScale || 1.25;
    const x0 = Math.min(...xs) - 16, x1 = Math.max(...xs) + 16, y0 = Math.min(...ys) - 14, y1 = Math.max(...ys) + 14;
    const vw = Math.max(x1 - x0, W / ms), vh = Math.max(y1 - y0, H / ms);
    svg.setAttribute('viewBox', [(x0 + x1) / 2 - vw / 2, (y0 + y1) / 2 - vh / 2, vw, vh].join(' '));
  }
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.innerHTML = `<defs><marker id="${mid}a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z" class="ah"/></marker><marker id="${mid}h" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z" class="ahh"/></marker></defs>${edges}${nodes}${labels}`;
}

/* a diagram that redraws itself on resize */
function view(host, M, o = {}) {
  host.classList.add('fig');
  host.innerHTML = '<svg role="img"></svg>';
  const svg = host.firstChild;
  const st = { M, o };
  const draw = () => render(svg, st.M, st.o);
  const ro = new ResizeObserver(draw); ro.observe(host);
  return { svg, set(M2, o2) { st.M = M2 || st.M; st.o = o2 || {}; draw(); }, draw };
}

/* ---------- visual editor ---------- */
const TOOLS = [
  ['move', 'Move', 'Drag states around. Click an arrow label to change it. Double-click a state to make it accepting.'],
  ['state', 'Add state', 'Click an empty spot to add a state. The first state becomes the start state.'],
  ['arrow', 'Add arrow', 'Drag from one state to another, or release on the same state for a loop. Then pick the symbols.'],
  ['start', 'Start', 'Click the state where the machine starts.'],
  ['accept', 'Accept', 'Click a state to make it accepting (double circle), click again to undo.'],
  ['del', 'Delete', 'Click a state or an arrow to remove it.'],
];
class Editor {
  constructor(host, o = {}) {
    this.o = o; this.tool = 'state'; this.undoStack = []; this.view = {};
    this.M = o.machine || F.make(o.name || 'M', o.type || 'dfa');
    if (o.alpha) this.M.alpha = o.alpha.slice();
    host.innerHTML = `<div class="ed"><div class="edbar" role="toolbar" aria-label="Editor tools">${TOOLS.map(([k, l]) => `<button type="button" data-tool="${k}">${l}</button>`).join('')}<span class="sep"></span><button type="button" data-act="undo">Undo</button><button type="button" data-act="tidy">Tidy</button><button type="button" data-act="clear">Clear</button></div><div class="edcanvas"><svg role="img" aria-label="Automaton editor"></svg><div class="pop" hidden></div><div class="edempty"></div></div><p class="edhint"></p></div>`;
    this.root = host.firstChild;
    this.svg = this.root.querySelector('svg'); this.pop = this.root.querySelector('.pop'); this.hint = this.root.querySelector('.edhint');
    this.root.addEventListener('click', e => {
      const b = e.target.closest('[data-tool],[data-act]'); if (!b || !this.root.querySelector('.edbar').contains(b)) return;
      if (b.dataset.tool) this.setTool(b.dataset.tool); else this[b.dataset.act]();
    });
    this.bind();
    new ResizeObserver(() => this.draw()).observe(this.root.querySelector('.edcanvas'));
    this.setTool(this.M.states.length ? 'move' : 'state');
  }
  setTool(t) {
    this.tool = t; this.closePop();
    this.root.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t));
    this.hint.textContent = this.readOnly() ? 'GNFAs are edited with the console commands rip and toregex.' : TOOLS.find(x => x[0] === t)[2];
    this.root.dataset.tool = t;
  }
  readOnly() { return this.M.type === 'gnfa' || !!this.o.readOnly; }
  setMachine(M, keepPos) {
    this.M = M; this.view = {}; this.closePop();
    const c = this.root.querySelector('.edcanvas');
    if (!keepPos) fitInto(M, c.clientWidth || 600, c.clientHeight || 360);
    this.root.querySelector('.edbar').classList.toggle('off', this.readOnly());
    this.setTool(M.states.length ? 'move' : 'state'); this.draw();
  }
  showRun(active, used) { this.view = { active, used }; this.draw(); }
  draw() {
    const c = this.root.querySelector('.edcanvas'), W = c.clientWidth, H = c.clientHeight;
    if (W && this.M.states.length) {
      if (this.M.states.some(q => !this.M.pos || !this.M.pos[q])) fitInto(this.M, W, H);
      for (const q of this.M.states) { const p = this.M.pos[q]; p.x = Math.max(30, Math.min(W - 30, p.x)); p.y = Math.max(30, Math.min(H - 30, p.y)); }
    }
    render(this.svg, this.M, { fit: false, active: this.view.active, used: this.view.used, temp: this.temp });
    this.root.querySelector('.edempty').textContent = this.M.states.length ? '' : this.readOnly() ? '' : 'Empty canvas: click anywhere to add your first state.';
  }
  snap() { this.undoStack.push(JSON.stringify(this.M)); if (this.undoStack.length > 60) this.undoStack.shift(); }
  changed() { this.view = {}; this.draw(); this.o.onChange && this.o.onChange(this.M); }
  undo() {
    if (this.readOnly() || !this.undoStack.length) return;
    const prev = JSON.parse(this.undoStack.pop());
    for (const k of Object.keys(prev)) this.M[k] = prev[k];
    this.closePop(); this.changed();
  }
  tidy() { if (!this.M.states.length) return; this.snap(); layout(this.M, { width: this.svg.clientWidth }); const c = this.root.querySelector('.edcanvas'); fitInto(this.M, c.clientWidth, c.clientHeight); this.changed(); }
  clear() {
    if (this.readOnly() || !this.M.states.length) return;
    this.snap(); Object.assign(this.M, { states: [], edges: [], accept: [], start: null, pos: {}, g: {} });
    this.closePop(); this.setTool('state'); this.changed();
  }
  pt(e) { const r = this.svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  hitState(p) {
    for (const q of this.M.states.slice().reverse()) {
      const c = this.M.pos[q]; if (!c) continue;
      const rx = Math.max(NR, textW(q) / 2 + 13);
      if (((p.x - c.x) / (rx + 4)) ** 2 + ((p.y - c.y) / (NR + 4)) ** 2 <= 1) return q;
    }
    return null;
  }
  freshName() { let i = 1; while (this.M.states.includes('q' + i)) i++; return 'q' + i; }
  bind() {
    const svg = this.svg;
    svg.addEventListener('pointerdown', e => {
      if (this.readOnly()) return;
      const p = this.pt(e), q = this.hitState(p);
      const ek = q ? null : e.target.closest('[data-k]')?.dataset.k;
      const M = this.M;
      if (this.tool !== 'arrow' || !q) this.closePop();
      if (this.tool === 'move') {
        if (q) { this.snap(); this.drag = { q, dx: M.pos[q].x - p.x, dy: M.pos[q].y - p.y, moved: false }; svg.setPointerCapture(e.pointerId); }
        else if (ek) { const [f, t] = ek.split('\t'); this.openPop(f, t); }
      } else if (this.tool === 'state') {
        if (q) { this.snap(); this.drag = { q, dx: M.pos[q].x - p.x, dy: M.pos[q].y - p.y }; svg.setPointerCapture(e.pointerId); return; }
        if (this.o.maxStates && M.states.length >= this.o.maxStates + 3) { this.hint.textContent = 'That is a lot of states: this task can be done with fewer.'; return; }
        this.snap(); const n = this.freshName(); F.addState(M, n); M.pos[n] = p; if (M.start == null) M.start = n; this.changed();
      } else if (this.tool === 'arrow') {
        if (q) { this.link = { f: q }; this.temp = { x1: M.pos[q].x, y1: M.pos[q].y, x2: p.x, y2: p.y }; svg.setPointerCapture(e.pointerId); this.draw(); }
      } else if (this.tool === 'start') {
        if (q) { this.snap(); M.start = q; this.changed(); }
      } else if (this.tool === 'accept') {
        if (q) { this.snap(); M.accept = M.accept.includes(q) ? M.accept.filter(x => x !== q) : [...M.accept, q]; this.changed(); }
      } else if (this.tool === 'del') {
        if (q) {
          this.snap(); M.states = M.states.filter(x => x !== q); M.edges = M.edges.filter(x => x.f !== q && x.t !== q);
          M.accept = M.accept.filter(x => x !== q); if (M.start === q) M.start = M.states[0] ?? null; delete M.pos[q]; this.changed();
        } else if (ek) { const [f, t] = ek.split('\t'); this.snap(); M.edges = M.edges.filter(x => !(x.f === f && x.t === t)); this.changed(); }
      }
    });
    svg.addEventListener('pointermove', e => {
      const p = this.pt(e);
      if (this.drag) { this.M.pos[this.drag.q] = { x: p.x + this.drag.dx, y: p.y + this.drag.dy }; this.drag.moved = true; this.draw(); }
      else if (this.link) { this.temp.x2 = p.x; this.temp.y2 = p.y; this.draw(); }
    });
    const up = e => {
      if (this.drag) { if (!this.drag.moved) this.undoStack.pop(); this.drag = null; this.o.onChange && this.o.onChange(this.M); }
      if (this.link) {
        const t = this.hitState(this.pt(e)), f = this.link.f;
        this.link = null; this.temp = null; this.draw();
        if (t) this.openPop(f, t);
      }
    };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('dblclick', e => {
      if (this.readOnly() || this.tool !== 'move') return;
      const q = this.hitState(this.pt(e)); if (!q) return;
      this.snap(); this.M.accept = this.M.accept.includes(q) ? this.M.accept.filter(x => x !== q) : [...this.M.accept, q]; this.changed();
    });
    this.pop.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const { f, t } = this.popFor; const M = this.M;
      if (b.dataset.sym != null) {
        const a = b.dataset.sym; this.snap();
        const has = M.edges.some(x => x.f === f && x.s === a && x.t === t);
        let msg = '';
        if (has) M.edges = M.edges.filter(x => !(x.f === f && x.s === a && x.t === t));
        else {
          if (M.type === 'dfa') {
            const old = M.edges.find(x => x.f === f && x.s === a);
            if (old) { M.edges = M.edges.filter(x => x !== old); msg = `Moved: ${f} already read ${a} towards ${old.t}, and a DFA has exactly one arrow per symbol.`; }
          }
          M.edges.push({ f, s: a, t });
        }
        this.changed(); this.openPop(f, t, msg);
      } else if (b.dataset.pa === 'done') this.closePop();
      else if (b.dataset.pa === 'remove') { this.snap(); M.edges = M.edges.filter(x => !(x.f === f && x.t === t)); this.changed(); this.closePop(); }
      else if (b.dataset.pa === 'addsym') {
        const inp = this.pop.querySelector('input'); const v = [...inp.value.trim()][0];
        if (v && !'ε,;- '.includes(v) && !M.alpha.includes(v)) { M.alpha.push(v); M.alpha.sort(); this.changed(); }
        this.openPop(f, t);
      }
    });
  }
  openPop(f, t, msg = '') {
    const M = this.M; this.popFor = { f, t };
    const syms = M.alpha.concat(M.type === 'nfa' ? [''] : []);
    const on = a => M.edges.some(x => x.f === f && x.s === a && x.t === t);
    this.pop.innerHTML = `<p class="pt">${nm(f)} → ${nm(t)} reads</p><div class="ps">${syms.map(a => `<button type="button" data-sym="${esc(a)}" aria-pressed="${on(a)}">${a === '' ? 'ε' : esc(a)}</button>`).join('') || '<span>no symbols yet</span>'}</div>` +
      (this.o.alphaEditable ? `<div class="pn"><input aria-label="New symbol" maxlength="1" placeholder="+"><button type="button" data-pa="addsym">Add symbol</button></div>` : '') +
      (msg ? `<p class="pm">${esc(msg)}</p>` : '') + `<div class="pb"><button type="button" data-pa="remove">Remove arrow</button><button type="button" data-pa="done" class="pri">Done</button></div>`;
    const a = M.pos[f], b = M.pos[t], c = this.root.querySelector('.edcanvas');
    let x = (a.x + b.x) / 2, y = (a.y + b.y) / 2 + (f === t ? -70 : 0);
    this.pop.hidden = false;
    const pw = this.pop.offsetWidth, ph = this.pop.offsetHeight;
    x = Math.max(6, Math.min(c.clientWidth - pw - 6, x - pw / 2)); y = Math.max(6, Math.min(c.clientHeight - ph - 6, y + 18));
    this.pop.style.left = x + 'px'; this.pop.style.top = y + 'px';
  }
  closePop() { if (this.pop) this.pop.hidden = true; this.popFor = null; }
}

window.Dg = { esc, subs, nm, setH, mk, layout, fitInto, render, view, Editor, EDGE, symOf, textW };
})();
