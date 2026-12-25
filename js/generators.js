// Graph families used by the explorer and by the class comparison.
// Every builder returns { G, pos, label, info } where pos is either an array of
// [x, y] world coordinates or null (then a force layout is computed).

import { Graph } from './graph.js';
import { mulberry32, randInt } from './rng.js';

export function gridGraph(w, h, { diagonals = false } = {}) {
  const G = new Graph(w * h);
  const pos = new Array(w * h);
  const id = (i, j) => j * w + i;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      pos[id(i, j)] = [i, j];
      if (i + 1 < w) G.addEdge(id(i, j), id(i + 1, j));
      if (j + 1 < h) G.addEdge(id(i, j), id(i, j + 1));
      if (diagonals && i + 1 < w && j + 1 < h) G.addEdge(id(i, j), id(i + 1, j + 1));
    }
  }
  return { G, pos, label: `${w}×${h} ${diagonals ? 'triangulated ' : ''}grid`, info: {} };
}

export function randomTree(n, seed = 1) {
  const rand = mulberry32(seed);
  const G = new Graph(n);
  for (let v = 1; v < n; v++) G.addEdge(v, randInt(rand, v));
  return { G, pos: null, label: `random tree on ${n} vertices`, info: {} };
}

/**
 * K_k where every edge is replaced by a path with s internal (subdivision) vertices.
 * Vertices 0..k-1 are the principal vertices.
 */
export function subdividedClique(k, s) {
  const n = k + (s * k * (k - 1)) / 2;
  const G = new Graph(n);
  const pos = new Array(n);
  for (let i = 0; i < k; i++) {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / k;
    pos[i] = [Math.cos(a), Math.sin(a)];
  }
  let next = k;
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      let prev = i;
      for (let q = 0; q < s; q++) {
        const v = next++;
        const t = (q + 1) / (s + 1);
        pos[v] = [pos[i][0] * (1 - t) + pos[j][0] * t, pos[i][1] * (1 - t) + pos[j][1] * t];
        G.addEdge(prev, v);
        prev = v;
      }
      G.addEdge(prev, j);
    }
  }
  return {
    G,
    pos,
    label: `K${sub(k)} with ${s} subdivision vertices per edge`,
    info: { principals: k, s },
  };
}

/**
 * Random graph with maximum degree ≤ d and girth ≥ g, built greedily:
 * repeatedly join a random unsaturated vertex u to a random unsaturated vertex
 * at distance ≥ g-1 from u (so no cycle shorter than g appears).
 * g = 3 gives an ordinary random graph of maximum degree d.
 */
export function highGirthGraph(n, d, g, seed = 1) {
  const rand = mulberry32(seed * 104729 + d * 131 + g);
  const G = new Graph(n);
  const live = Array.from({ length: n }, (_, i) => i);
  const where = Int32Array.from(live);
  const mark = new Int32Array(n);
  const dist = new Int32Array(n);
  const queue = new Int32Array(n);
  let stamp = 0;
  const kill = (v) => {
    const i = where[v];
    if (i < 0) return;
    const last = live.pop();
    if (last !== v) {
      live[i] = last;
      where[last] = i;
    }
    where[v] = -1;
  };
  const forbidDepth = Math.max(1, g - 2);
  while (live.length > 1) {
    const u = live[randInt(rand, live.length)];
    stamp++;
    let head = 0;
    let tail = 0;
    queue[tail++] = u;
    mark[u] = stamp;
    dist[u] = 0;
    while (head < tail) {
      const x = queue[head++];
      if (dist[x] >= forbidDepth) continue;
      for (const y of G.adj[x]) {
        if (mark[y] !== stamp) {
          mark[y] = stamp;
          dist[y] = dist[x] + 1;
          queue[tail++] = y;
        }
      }
    }
    const cand = [];
    for (const v of live) if (mark[v] !== stamp) cand.push(v);
    if (cand.length === 0) {
      kill(u);
      continue;
    }
    const v = cand[randInt(rand, cand.length)];
    G.addEdge(u, v);
    if (G.degree(u) >= d) kill(u);
    if (G.degree(v) >= d) kill(v);
  }
  return {
    G,
    pos: null,
    label: g > 3 ? `random graph, Δ ≤ ${d}, girth ≥ ${g}` : `random graph, Δ ≤ ${d}`,
    info: { d, g },
  };
}

function sub(x) {
  const digits = '₀₁₂₃₄₅₆₇₈₉';
  return String(x)
    .split('')
    .map((c) => digits[+c] ?? c)
    .join('');
}

const ceilHalf = (s) => Math.ceil(s / 2);

/**
 * Families shown in the explorer. `params` drive the slider UI;
 * `note(params)` returns a short HTML explanation of what to look for.
 */
export const FAMILIES = {
  subclique: {
    name: 'Subdivided clique (Kₖ, s vertices per edge)',
    params: [
      { key: 'k', label: 'k (clique size)', min: 3, max: 14, value: 6 },
      { key: 's', label: 's (subdivision vertices per edge)', min: 0, max: 8, value: 2 },
    ],
    build: (p) => subdividedClique(p.k, p.s),
    note: (p) =>
      `Each edge of K<sub>${p.k}</sub> became a path with ${p.s} internal vertices. ` +
      `Contracting the radius-<i>r</i> ball around every principal vertex swallows ` +
      `all subdivision vertices once 2<i>r</i> ≥ s, so K<sub>${p.k}</sub> is a depth-<i>r</i> minor for ` +
      `<b><i>r</i> ≥ ${ceilHalf(p.s)}</b> and then ∇<sub><i>r</i></sub> ≥ (k−1)/2 = ${((p.k - 1) / 2).toFixed(1)}. ` +
      `Below that radius the graph looks almost like a tree (density close to 1). ` +
      `Fixing s and letting k grow gives a <b>somewhere dense</b> class; letting s grow with k gives ` +
      `a class of <b>bounded expansion</b>.`,
  },
  grid: {
    name: 'Grid (planar)',
    params: [
      { key: 'w', label: 'width', min: 3, max: 30, value: 10 },
      { key: 'h', label: 'height', min: 3, max: 30, value: 10 },
    ],
    build: (p) => gridGraph(p.w, p.h),
    note: () =>
      `Grids are planar and every minor of a planar graph is planar, with fewer than 3|V| edges. ` +
      `So ∇<sub><i>r</i></sub>(G) &lt; 3 for <i>every</i> radius: planar graphs have <b>bounded expansion</b>, ` +
      `in fact even bounded ∇<sub>∞</sub>. Watch the profile chart level off below 3.`,
  },
  trigrid: {
    name: 'Triangulated grid (planar)',
    params: [
      { key: 'w', label: 'width', min: 3, max: 30, value: 10 },
      { key: 'h', label: 'height', min: 3, max: 30, value: 10 },
    ],
    build: (p) => gridGraph(p.w, p.h, { diagonals: true }),
    note: () =>
      `A grid with one diagonal per square: still planar, but already close to 3|V| edges, ` +
      `so ∇<sub>0</sub> is near the planar ceiling and contracting cannot push it past 3.`,
  },
  tree: {
    name: 'Random tree',
    params: [
      { key: 'n', label: 'n (vertices)', min: 5, max: 400, value: 80 },
      { key: 'seed', label: 'seed', min: 1, max: 50, value: 1 },
    ],
    build: (p) => randomTree(p.n, p.seed),
    note: () =>
      `Every minor of a forest is a forest, which has fewer than |V| edges, so ∇<sub><i>r</i></sub> &lt; 1 for all <i>r</i>.`,
  },
  bdeg: {
    name: 'Random bounded-degree graph',
    params: [
      { key: 'n', label: 'n (vertices)', min: 10, max: 800, value: 150 },
      { key: 'd', label: 'Δ (max degree)', min: 2, max: 8, value: 3 },
      { key: 'seed', label: 'seed', min: 1, max: 50, value: 1 },
    ],
    build: (p) => highGirthGraph(p.n, p.d, 3, p.seed),
    note: (p) =>
      `A branch set of radius <i>r</i> has at most 1+Δ+…+Δ<sup><i>r</i></sup> vertices, each with ≤ Δ edges, ` +
      `so ∇<sub><i>r</i></sub> ≤ Δ<sup><i>r</i>+1</sup> = ${p.d}<sup><i>r</i>+1</sup>. That bound depends only on <i>r</i>: ` +
      `graphs of bounded degree form a class of <b>bounded expansion</b>, although ∇<sub><i>r</i></sub> may grow ` +
      `exponentially in <i>r</i>.`,
  },
  highgirth: {
    name: 'High girth, growing degree',
    params: [
      { key: 'd', label: 'Δ (max degree)', min: 3, max: 8, value: 5 },
      { key: 'g', label: 'g (minimum girth)', min: 3, max: 10, value: 5 },
      { key: 'n', label: 'n (vertices)', min: 10, max: 1500, value: 160 },
      { key: 'seed', label: 'seed', min: 1, max: 50, value: 1 },
    ],
    build: (p) => highGirthGraph(p.n, p.d, p.g, p.seed),
    note: (p) =>
      `A cycle of length ℓ in a depth-<i>r</i> minor comes from a cycle of length ≤ ℓ(2<i>r</i>+1) in G, ` +
      `so every depth-<i>r</i> minor has girth ≥ g/(2<i>r</i>+1); once g &gt; 3(2<i>r</i>+1) = ${3 * 2 + 3} (for <i>r</i>=1) ` +
      `it contains no triangle, let alone a big clique. Yet ∇<sub>0</sub> ≈ Δ/2 already. ` +
      `The class {G : girth(G) ≥ Δ(G)} is therefore <b>nowhere dense but not of bounded expansion</b>.`,
  },
};
