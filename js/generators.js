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
  return { G, pos, label: `$${w} \\times ${h}$ ${diagonals ? 'triangulated ' : ''}grid`, info: {} };
}

export function randomTree(n, seed = 1) {
  const rand = mulberry32(seed);
  const G = new Graph(n);
  for (let v = 1; v < n; v++) G.addEdge(v, randInt(rand, v));
  return { G, pos: null, label: `random tree, $n = ${n}$`, info: {} };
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
    label: `$K_{${k}}^{(${s})}$`,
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
    label: g > 3 ? `random, $\\Delta \\le ${d}$, $\\operatorname{girth} \\ge ${g}$` : `random, $\\Delta \\le ${d}$`,
    info: { d, g },
  };
}

const ceilHalf = (s) => Math.ceil(s / 2);

/**
 * Families shown in the explorer. `params` drive the slider UI (labels are TeX);
 * `note(params)` is a one-line formula about what to look for.
 */
export const FAMILIES = {
  subclique: {
    name: 'Subdivided clique',
    params: [
      { key: 'k', label: '$k$', title: 'clique size', min: 3, max: 14, value: 6 },
      { key: 's', label: '$s$', title: 'subdivision vertices per edge', min: 0, max: 8, value: 2 },
    ],
    build: (p) => subdividedClique(p.k, p.s),
    note: (p) =>
      `$K_{${p.k}}^{(${p.s})}$: each edge of $K_{${p.k}}$ subdivided ${p.s} times. ` +
      `$K_{${p.k}} \\preccurlyeq_r G$ for $r \\ge \\lceil s/2 \\rceil = ${ceilHalf(p.s)}$, ` +
      `so $\\nabla_r(G) \\ge \\frac{k-1}{2} = ${((p.k - 1) / 2).toFixed(1)}$.`,
  },
  grid: {
    name: 'Grid',
    params: [
      { key: 'w', label: '$w$', title: 'width', min: 3, max: 30, value: 10 },
      { key: 'h', label: '$h$', title: 'height', min: 3, max: 30, value: 10 },
    ],
    build: (p) => gridGraph(p.w, p.h),
    note: () => `Planar, and minors of planar graphs are planar: $\\nabla_r(G) < 3$ for all $r$.`,
  },
  trigrid: {
    name: 'Triangulated grid',
    params: [
      { key: 'w', label: '$w$', title: 'width', min: 3, max: 30, value: 10 },
      { key: 'h', label: '$h$', title: 'height', min: 3, max: 30, value: 10 },
    ],
    build: (p) => gridGraph(p.w, p.h, { diagonals: true }),
    note: () => `Planar with $|E| \\approx 3|V|$: $\\nabla_0$ is already close to the ceiling $\\nabla_r < 3$.`,
  },
  tree: {
    name: 'Random tree',
    params: [
      { key: 'n', label: '$n$', title: 'number of vertices', min: 5, max: 400, value: 80 },
      { key: 'seed', label: 'seed', title: 'random seed', min: 1, max: 50, value: 1 },
    ],
    build: (p) => randomTree(p.n, p.seed),
    note: () => `Minors of forests are forests: $\\nabla_r(G) < 1$ for all $r$.`,
  },
  bdeg: {
    name: 'Bounded degree',
    params: [
      { key: 'n', label: '$n$', title: 'number of vertices', min: 10, max: 800, value: 150 },
      { key: 'd', label: '$\\Delta$', title: 'maximum degree', min: 2, max: 8, value: 3 },
      { key: 'seed', label: 'seed', title: 'random seed', min: 1, max: 50, value: 1 },
    ],
    build: (p) => highGirthGraph(p.n, p.d, 3, p.seed),
    note: (p) => `$\\nabla_r(G) \\le \\Delta^{r+1} = ${p.d}^{r+1}$: depends on $r$ only, so bounded expansion.`,
  },
  highgirth: {
    name: 'High girth',
    params: [
      { key: 'd', label: '$\\Delta$', title: 'maximum degree', min: 3, max: 8, value: 5 },
      { key: 'g', label: '$g$', title: 'minimum girth', min: 3, max: 10, value: 5 },
      { key: 'n', label: '$n$', title: 'number of vertices', min: 10, max: 1500, value: 160 },
      { key: 'seed', label: 'seed', title: 'random seed', min: 1, max: 50, value: 1 },
    ],
    build: (p) => highGirthGraph(p.n, p.d, p.g, p.seed),
    note: () =>
      `$H \\preccurlyeq_r G \\Rightarrow \\operatorname{girth}(H) \\ge \\frac{\\operatorname{girth}(G)}{2r+1}$, ` +
      `while $\\nabla_0(G) \\approx \\Delta/2$.`,
  },
};
