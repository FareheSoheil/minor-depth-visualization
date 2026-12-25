// Canvas views for the graph G (with its branch sets) and for the minor H.

/** Read the theme colours from CSS custom properties. */
export function themeColors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name) => cs.getPropertyValue(name).trim();
  return {
    dark: v('--is-dark') === '1',
    ink: v('--ink'),
    ink2: v('--ink-2'),
    surface: v('--surface'),
    edgeFaint: v('--edge-faint'),
    edgeMid: v('--edge-mid'),
    edgeStrong: v('--edge-strong'),
    nodeFaint: v('--node-faint'),
    focus: v('--focus'),
  };
}

/** Branch-set colour, keyed by the centre vertex so it is stable across searches. */
export function setColor(center, theme, alpha = 1) {
  const h = (center * 137.508) % 360;
  const s = theme.dark ? 62 : 68;
  const l = theme.dark ? 62 : 46;
  return `hsla(${h.toFixed(1)}, ${s}%, ${l}%, ${alpha})`;
}

/**
 * A canvas that fits world coordinates into its box (aspect preserved),
 * handles device pixel ratio, resizing, hover and click hit-testing.
 */
export class GraphCanvas {
  constructor(canvas, { onHover, onClick } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.points = [];
    this.bounds = null;
    this.drawFn = null;
    this.onHover = onHover;
    this.onClick = onClick;
    this.hoverIndex = -1;
    this.lastSize = '';
    this.ro = new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      const key = `${Math.round(r.width)}x${Math.round(r.height)}`;
      if (key !== this.lastSize) {
        this.lastSize = key;
        this.draw();
      }
    });
    this.ro.observe(canvas);
    canvas.addEventListener('mousemove', (e) => this.handleMove(e));
    canvas.addEventListener('mouseleave', () => this.setHover(-1, null));
    canvas.addEventListener('click', (e) => {
      const i = this.hit(e);
      if (i >= 0 && this.onClick) this.onClick(i, e);
    });
  }

  setBounds(points) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of points) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    if (!isFinite(x0)) [x0, y0, x1, y1] = [0, 0, 1, 1];
    this.bounds = { x0, y0, x1, y1 };
  }

  setPoints(points) {
    this.points = points;
  }

  transform() {
    const { width, height } = this.canvas.getBoundingClientRect();
    const pad = 18;
    const b = this.bounds ?? { x0: 0, y0: 0, x1: 1, y1: 1 };
    const bw = Math.max(b.x1 - b.x0, 1e-9);
    const bh = Math.max(b.y1 - b.y0, 1e-9);
    const s = Math.min((width - 2 * pad) / bw, (height - 2 * pad) / bh);
    const ox = (width - s * bw) / 2 - s * b.x0;
    const oy = (height - s * bh) / 2 - s * b.y0;
    return { s, ox, oy, width, height, X: (x) => ox + s * x, Y: (y) => oy + s * y };
  }

  draw() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    if (this.drawFn) this.drawFn(ctx, this.transform());
  }

  hit(e) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const T = this.transform();
    let best = -1;
    let bestD = 14 * 14;
    this.points.forEach((p, i) => {
      if (!p) return;
      const dx = T.X(p[0]) - mx;
      const dy = T.Y(p[1]) - my;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }

  handleMove(e) {
    this.setHover(this.hit(e), e);
  }

  setHover(i, e) {
    if (i === this.hoverIndex && i < 0) return;
    this.hoverIndex = i;
    this.canvas.style.cursor = i >= 0 && this.onClick ? 'pointer' : 'default';
    if (this.onHover) this.onHover(i, e);
  }
}

export function nodeRadius(n) {
  if (n <= 40) return 5.5;
  if (n <= 150) return 4.5;
  if (n <= 400) return 3.5;
  if (n <= 900) return 2.8;
  return 2.2;
}

/**
 * Draw G, colouring the branch sets that belong to the witness (densest part or
 * clique) of the minor, fading the rest.
 */
export function drawGraphScene(ctx, T, { G, pos, res, witness, hoverSet, manualCenters }) {
  const theme = themeColors();
  const M = res.minor;
  const W = witness;
  const rad = nodeRadius(G.n);
  const faint = new Path2D();
  const mid = new Path2D();
  const inner = new Map();
  for (let u = 0; u < G.n; u++) {
    for (const v of G.adj[u]) {
      if (u > v) continue;
      const ou = M.owner[u];
      const ov = M.owner[v];
      const a = [T.X(pos[u][0]), T.Y(pos[u][1])];
      const b = [T.X(pos[v][0]), T.Y(pos[v][1])];
      let path;
      if (ou === ov) {
        if (!inner.has(ou)) inner.set(ou, new Path2D());
        path = inner.get(ou);
      } else if (W.has(ou) && W.has(ov)) path = mid;
      else path = faint;
      path.moveTo(a[0], a[1]);
      path.lineTo(b[0], b[1]);
    }
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 1;
  ctx.strokeStyle = theme.edgeFaint;
  ctx.stroke(faint);
  ctx.strokeStyle = theme.edgeMid;
  ctx.lineWidth = 1.2;
  ctx.stroke(mid);
  for (const [o, path] of inner) {
    const inW = W.has(o);
    ctx.strokeStyle = setColor(M.centerOf[o], theme, inW ? 0.95 : 0.35);
    ctx.lineWidth = inW ? 3 : 2;
    ctx.stroke(path);
  }

  for (let v = 0; v < G.n; v++) {
    const o = M.owner[v];
    const big = M.sets[o].length > 1;
    const inW = W.has(o);
    let fill;
    if (inW) fill = setColor(M.centerOf[o], theme, 1);
    else if (big) fill = setColor(M.centerOf[o], theme, 0.35);
    else fill = theme.nodeFaint;
    const x = T.X(pos[v][0]);
    const y = T.Y(pos[v][1]);
    const isCenter = M.centerOf[o] === v && big;
    ctx.beginPath();
    ctx.arc(x, y, isCenter ? rad + 1.5 : rad, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = theme.surface;
    ctx.stroke();
    if (isCenter || (manualCenters && manualCenters.has(v))) {
      ctx.beginPath();
      ctx.arc(x, y, rad + 3.5, 0, 2 * Math.PI);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = theme.ink;
      ctx.stroke();
    }
  }

  if (hoverSet >= 0 && hoverSet < M.sets.length) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = theme.focus;
    for (const v of M.sets[hoverSet]) {
      ctx.beginPath();
      ctx.arc(T.X(pos[v][0]), T.Y(pos[v][1]), rad + 5, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
}

/** Draw the minor H, each node placed at its branch set's centre. */
export function drawMinorScene(ctx, T, { G, pos, res, witness, hoverSet }) {
  const theme = themeColors();
  const M = res.minor;
  const H = M.H;
  const W = witness;
  const P = M.centerOf.map((c) => pos[c]);
  const base = nodeRadius(G.n);
  const faint = new Path2D();
  const strong = new Path2D();
  for (let a = 0; a < H.n; a++) {
    for (const b of H.adj[a]) {
      if (a > b) continue;
      const path = W.has(a) && W.has(b) ? strong : faint;
      path.moveTo(T.X(P[a][0]), T.Y(P[a][1]));
      path.lineTo(T.X(P[b][0]), T.Y(P[b][1]));
    }
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 1;
  ctx.strokeStyle = theme.edgeFaint;
  ctx.stroke(faint);
  ctx.lineWidth = H.n > 200 ? 1.1 : 1.6;
  ctx.strokeStyle = theme.edgeStrong;
  ctx.stroke(strong);

  const order = [...Array(H.n).keys()].sort((a, b) => W.has(a) - W.has(b));
  for (const i of order) {
    const size = M.sets[i].length;
    const inW = W.has(i);
    const r = inW ? Math.min(base + 1.6 * Math.sqrt(size), 18) : Math.max(base - 0.5, 1.8);
    const x = T.X(P[i][0]);
    const y = T.Y(P[i][1]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = inW ? setColor(M.centerOf[i], theme, 1) : size > 1 ? setColor(M.centerOf[i], theme, 0.3) : theme.nodeFaint;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = theme.surface;
    ctx.stroke();
    if (i === hoverSet) {
      ctx.beginPath();
      ctx.arc(x, y, r + 4, 0, 2 * Math.PI);
      ctx.lineWidth = 2;
      ctx.strokeStyle = theme.focus;
      ctx.stroke();
    }
  }
}
