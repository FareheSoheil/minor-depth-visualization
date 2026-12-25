// Depth-r minors: building them from a list of centres, measuring their density,
// and a randomized search for dense / clique-like depth-r minors.
//
// A depth-r minor H of G is given by disjoint connected branch sets B_1..B_k of G,
// each of radius ≤ r (there is a centre c_i with every vertex of B_i within distance
// r of c_i inside G[B_i]); H has an edge ij whenever some edge of G joins B_i and B_j.
// ∇_r(G) is the maximum of |E(H)|/|V(H)| over all depth-r minors H.
//
// Computing ∇_r exactly is NP-hard, so everything here produces *lower bounds*,
// each witnessed by an explicit minor that the UI can draw.

import { Graph } from './graph.js';
import { mulberry32, randInt, shuffleInPlace } from './rng.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Grow BFS balls of radius ≤ r around the given centres simultaneously
 * (a radius-capped Voronoi partition). Each cell is connected and has radius ≤ r
 * because every vertex joins the cell of its BFS parent. Vertices reached by no
 * ball become singleton branch sets (radius 0). Earlier centres win ties.
 */
export function voronoiMinor(G, centers, r) {
  const n = G.n;
  const owner = new Int32Array(n).fill(-1);
  const depth = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  const centerOf = [];
  let head = 0;
  let tail = 0;
  for (const c of centers) {
    if (c < 0 || c >= n || owner[c] !== -1) continue;
    owner[c] = centerOf.length;
    depth[c] = 0;
    centerOf.push(c);
    queue[tail++] = c;
  }
  const numCenters = centerOf.length;
  while (head < tail) {
    const u = queue[head++];
    if (depth[u] >= r) continue;
    for (const w of G.adj[u]) {
      if (owner[w] === -1) {
        owner[w] = owner[u];
        depth[w] = depth[u] + 1;
        queue[tail++] = w;
      }
    }
  }
  for (let v = 0; v < n; v++) {
    if (owner[v] === -1) {
      owner[v] = centerOf.length;
      depth[v] = 0;
      centerOf.push(v);
    }
  }
  const k = centerOf.length;
  const sets = Array.from({ length: k }, () => []);
  const radius = new Int32Array(k);
  for (let v = 0; v < n; v++) {
    const o = owner[v];
    sets[o].push(v);
    if (depth[v] > radius[o]) radius[o] = depth[v];
  }
  const H = new Graph(k);
  for (let u = 0; u < n; u++) {
    for (const w of G.adj[u]) {
      if (u < w && owner[u] !== owner[w]) H.addEdge(owner[u], owner[w]);
    }
  }
  return { owner, depth, centerOf, sets, radius, H, r, numCenters };
}

class MinHeap {
  constructor() {
    this.keys = [];
    this.vals = [];
  }
  get size() {
    return this.keys.length;
  }
  push(key, val) {
    const K = this.keys;
    const V = this.vals;
    let i = K.length;
    K.push(key);
    V.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (K[p] <= key) break;
      K[i] = K[p];
      V[i] = V[p];
      i = p;
    }
    K[i] = key;
    V[i] = val;
  }
  pop() {
    const K = this.keys;
    const V = this.vals;
    const topK = K[0];
    const topV = V[0];
    const lastK = K.pop();
    const lastV = V.pop();
    if (K.length > 0) {
      let i = 0;
      const n = K.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && K[c + 1] < K[c]) c++;
        if (K[c] >= lastK) break;
        K[i] = K[c];
        V[i] = V[c];
        i = c;
      }
      K[i] = lastK;
      V[i] = lastV;
    }
    this.lastKey = topK;
    return topV;
  }
}

/**
 * Densest subgraph (max |E(S)|/|S|) via Greedy++ (Boob et al. 2020): repeated
 * load-weighted peeling. One pass is Charikar's 1/2-approximation; more passes
 * converge to the optimum. Returns an actual vertex set, so the value is a
 * certified lower bound.
 */
export function densestSubgraph(H, passes = 4) {
  const n = H.n;
  if (n === 0) return { density: 0, vertices: [] };
  const load = new Float64Array(n);
  const deg = new Int32Array(n);
  const removed = new Uint8Array(n);
  const order = new Int32Array(n);
  let bestDensity = -1;
  let bestVertices = [];
  for (let p = 0; p < passes; p++) {
    removed.fill(0);
    const heap = new MinHeap();
    for (let v = 0; v < n; v++) {
      deg[v] = H.adj[v].length;
      heap.push(load[v] + deg[v], v);
    }
    let m = H.m;
    let remaining = n;
    let oi = 0;
    let passBest = -1;
    let passBestIdx = 0;
    while (remaining > 0) {
      const dens = m / remaining;
      if (dens > passBest) {
        passBest = dens;
        passBestIdx = oi;
      }
      let v;
      do {
        v = heap.pop();
      } while (removed[v] || heap.lastKey !== load[v] + deg[v]);
      removed[v] = 1;
      load[v] += deg[v];
      order[oi++] = v;
      remaining--;
      for (const w of H.adj[v]) {
        if (!removed[w]) {
          deg[w]--;
          m--;
          heap.push(load[w] + deg[w], w);
        }
      }
    }
    if (passBest > bestDensity + 1e-12) {
      bestDensity = passBest;
      bestVertices = Array.from(order.subarray(passBestIdx));
    }
  }
  return { density: bestDensity, vertices: bestVertices };
}

/** Degeneracy (max over the peeling of the min degree) and a degeneracy order. */
export function degeneracy(H) {
  const n = H.n;
  const deg = new Int32Array(n);
  const removed = new Uint8Array(n);
  const heap = new MinHeap();
  for (let v = 0; v < n; v++) {
    deg[v] = H.adj[v].length;
    heap.push(deg[v], v);
  }
  const order = [];
  let k = 0;
  while (order.length < n) {
    let v;
    do {
      v = heap.pop();
    } while (removed[v] || heap.lastKey !== deg[v]);
    removed[v] = 1;
    if (deg[v] > k) k = deg[v];
    order.push(v);
    for (const w of H.adj[v]) {
      if (!removed[w]) {
        deg[w]--;
        heap.push(deg[w], w);
      }
    }
  }
  return { k, order };
}

/**
 * Maximum clique by Bron–Kerbosch with pivoting over a degeneracy order,
 * with a step budget (then it returns the best clique found so far).
 */
export function maxClique(H, budget = 50000) {
  const n = H.n;
  if (n === 0) return [];
  let best = [0];
  if (H.m > 0) {
    for (let u = 0; u < n; u++) {
      if (H.adj[u].length) {
        best = [u, H.adj[u][0]];
        break;
      }
    }
  }
  const N = H.nbrSet;
  let steps = 0;
  function expand(R, P, X) {
    if (++steps > budget) return;
    if (R.length > best.length) best = R.slice();
    if (R.length + P.length <= best.length) return;
    if (P.length === 0) return;
    let pivot = -1;
    let pc = -1;
    for (const u of P.concat(X)) {
      let c = 0;
      for (const w of P) if (N[u].has(w)) c++;
      if (c > pc) {
        pc = c;
        pivot = u;
      }
    }
    const cand = P.filter((v) => !N[pivot].has(v));
    for (const v of cand) {
      expand(
        R.concat(v),
        P.filter((w) => N[v].has(w)),
        X.filter((w) => N[v].has(w))
      );
      P = P.filter((w) => w !== v);
      X = X.concat(v);
      if (steps > budget || R.length + P.length <= best.length) return;
    }
  }
  const { order } = degeneracy(H);
  const pos = new Int32Array(n);
  order.forEach((v, i) => (pos[v] = i));
  for (let i = n - 1; i >= 0 && steps <= budget; i--) {
    const v = order[i];
    const P = H.adj[v].filter((w) => pos[w] > i);
    if (P.length + 1 <= best.length) continue;
    const X = H.adj[v].filter((w) => pos[w] < i);
    expand([v], P, X);
  }
  return best;
}

/** Greedily pick centres in the given order, keeping them pairwise ≥ sep apart. */
export function pickCenters(G, order, sep) {
  const n = G.n;
  const blocked = new Uint8Array(n);
  const dist = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  const centers = [];
  for (const v of order) {
    if (blocked[v]) continue;
    centers.push(v);
    let head = 0;
    let tail = 0;
    queue[tail++] = v;
    dist[v] = 0;
    blocked[v] = 1;
    while (head < tail) {
      const u = queue[head++];
      if (dist[u] >= sep - 1) continue;
      for (const w of G.adj[u]) {
        if (dist[w] < 0) {
          dist[w] = dist[u] + 1;
          blocked[w] = 1;
          queue[tail++] = w;
        }
      }
    }
    for (let i = 0; i < tail; i++) dist[queue[i]] = -1;
  }
  return centers;
}

function evaluate(G, centers, rho, cliqueBudget) {
  const minor = voronoiMinor(G, centers, rho);
  const dense = densestSubgraph(minor.H);
  const clique = maxClique(minor.H, cliqueBudget);
  return { centers, rho, minor, dense, density: dense.density, clique };
}

/** Evaluate one user-chosen list of centres at radius r. */
export function evaluateCenters(G, centers, r, { cliqueBudget = 50000 } = {}) {
  const res = evaluate(G, centers, r, cliqueBudget);
  return { best: res, bestClique: res, trials: 1, ms: 0 };
}

/**
 * Randomized search for depth-r minors that are dense (best) and that contain a
 * large clique (bestClique). Structured seeds first (hubs / random orders with
 * every centre separation and every radius ≤ r), then a mutation-based local
 * search on the centre list until the time budget or stall limit is reached.
 */
export function searchDenseMinor(G, r, opts = {}) {
  const { seed = 1, timeBudget = 300, maxStall = 400, cliqueBudget = 20000 } = opts;
  const rand = mulberry32(seed * 7919 + r * 31 + G.n);
  const start = now();
  let best = null;
  let bestClique = null;
  let trials = 0;

  const consider = (centers, rho) => {
    trials++;
    const res = evaluate(G, centers, rho, cliqueBudget);
    let improved = false;
    if (!best || res.density > best.density + 1e-9) {
      best = res;
      improved = true;
    }
    if (!bestClique || res.clique.length > bestClique.clique.length) {
      bestClique = res;
      improved = true;
    }
    return improved;
  };

  const all = Array.from({ length: G.n }, (_, i) => i);
  consider(all, 0); // the graph itself (depth-0 minors are subgraphs)
  if (r === 0 || G.n === 0) return { best, bestClique, trials, ms: now() - start };

  const hubOrder = all.slice().sort((a, b) => G.degree(b) - G.degree(a) || a - b);
  const noisyHubOrder = () => {
    const key = all.map((v) => G.degree(v) + 2 * rand());
    return all.slice().sort((a, b) => key[b] - key[a]);
  };
  for (let rho = 1; rho <= r; rho++) {
    for (let sep = 2; sep <= 2 * rho + 2; sep++) {
      consider(pickCenters(G, hubOrder, sep), rho);
      consider(pickCenters(G, noisyHubOrder(), sep), rho);
      consider(pickCenters(G, shuffleInPlace(all.slice(), rand), sep), rho);
    }
  }

  const mutate = (centers) => {
    const c = centers.slice();
    const ops = 1 + randInt(rand, 3);
    for (let i = 0; i < ops; i++) {
      const x = rand();
      if (x < 0.45 && c.length > 1) {
        c.splice(randInt(rand, c.length), 1);
      } else if (x < 0.8) {
        const v = randInt(rand, G.n);
        if (!c.includes(v)) c.splice(randInt(rand, c.length + 1), 0, v);
      } else if (c.length > 1) {
        const a = randInt(rand, c.length);
        const b = randInt(rand, c.length);
        const t = c[a];
        c[a] = c[b];
        c[b] = t;
      }
    }
    return c;
  };

  let stall = 0;
  while (now() - start < timeBudget && stall < maxStall) {
    const x = rand();
    let improved;
    if (x < 0.65) {
      improved = consider(mutate(best.centers), rand() < 0.75 ? Math.max(best.rho, 1) : 1 + randInt(rand, r));
    } else if (x < 0.9) {
      improved = consider(mutate(bestClique.centers), Math.max(bestClique.rho, 1));
    } else {
      const rho = 1 + randInt(rand, r);
      improved = consider(pickCenters(G, noisyHubOrder(), 2 + randInt(rand, 2 * rho + 1)), rho);
    }
    stall = improved ? 0 : stall + 1;
  }
  return { best, bestClique, trials, ms: now() - start };
}
