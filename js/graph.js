// Simple undirected graph on vertices 0..n-1 (no loops, no multi-edges).

export class Graph {
  constructor(n) {
    this.n = n;
    this.adj = Array.from({ length: n }, () => []);
    this.nbrSet = Array.from({ length: n }, () => new Set());
    this.m = 0;
  }

  addEdge(u, v) {
    if (u === v || this.nbrSet[u].has(v)) return false;
    this.nbrSet[u].add(v);
    this.nbrSet[v].add(u);
    this.adj[u].push(v);
    this.adj[v].push(u);
    this.m++;
    return true;
  }

  hasEdge(u, v) {
    return this.nbrSet[u].has(v);
  }

  degree(v) {
    return this.adj[v].length;
  }

  maxDegree() {
    let d = 0;
    for (const a of this.adj) if (a.length > d) d = a.length;
    return d;
  }

  /** |E| / |V|, the density measure used for the grad ∇_r. */
  density() {
    return this.n ? this.m / this.n : 0;
  }

  edgeList() {
    const out = [];
    for (let u = 0; u < this.n; u++) for (const v of this.adj[u]) if (u < v) out.push([u, v]);
    return out;
  }
}

/** Multi-source BFS distances, -1 for unreached; stops expanding at maxDepth. */
export function bfs(G, sources, maxDepth = Infinity) {
  const dist = new Int32Array(G.n).fill(-1);
  const queue = new Int32Array(G.n);
  let head = 0;
  let tail = 0;
  for (const s of sources) {
    if (dist[s] < 0) {
      dist[s] = 0;
      queue[tail++] = s;
    }
  }
  while (head < tail) {
    const u = queue[head++];
    if (dist[u] >= maxDepth) continue;
    for (const w of G.adj[u]) {
      if (dist[w] < 0) {
        dist[w] = dist[u] + 1;
        queue[tail++] = w;
      }
    }
  }
  return dist;
}

/** Length of a shortest cycle (Infinity for forests). O(n·m) with early cut-off. */
export function girth(G) {
  let best = Infinity;
  const dist = new Int32Array(G.n);
  const parent = new Int32Array(G.n);
  const queue = new Int32Array(G.n);
  for (let s = 0; s < G.n; s++) {
    dist.fill(-1);
    dist[s] = 0;
    parent[s] = -1;
    let head = 0;
    let tail = 0;
    queue[tail++] = s;
    while (head < tail) {
      const u = queue[head++];
      if (2 * dist[u] + 1 >= best) break;
      for (const w of G.adj[u]) {
        if (dist[w] < 0) {
          dist[w] = dist[u] + 1;
          parent[w] = u;
          queue[tail++] = w;
        } else if (w !== parent[u]) {
          const len = dist[u] + dist[w] + 1;
          if (len < best) best = len;
        }
      }
    }
  }
  return best;
}
