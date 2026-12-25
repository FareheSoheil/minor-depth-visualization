// Fruchterman–Reingold force layout with grid-bucketed (cut-off) repulsion,
// so it stays fast for a few thousand vertices.

import { mulberry32 } from './rng.js';

export function forceLayout(G, { seed = 1, iterations } = {}) {
  const n = G.n;
  const rand = mulberry32(seed * 977 + n);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = rand();
    y[i] = rand();
  }
  if (n <= 1) return Array.from({ length: n }, () => [0.5, 0.5]);

  const iters = iterations ?? (n < 200 ? 400 : n < 600 ? 250 : 150);
  const k = Math.sqrt(1 / n);
  const cutoff = 4 * k;
  const cols = Math.max(1, Math.ceil(1 / cutoff));
  const dx = new Float64Array(n);
  const dy = new Float64Array(n);
  const edges = G.edgeList();
  let t = 0.1;
  const cool = Math.pow(0.002 / 0.1, 1 / iters);
  const buckets = Array.from({ length: cols * cols }, () => []);

  for (let it = 0; it < iters; it++) {
    dx.fill(0);
    dy.fill(0);
    for (const b of buckets) b.length = 0;
    const cell = (v) => Math.min(cols - 1, Math.max(0, Math.floor(v / cutoff)));
    for (let i = 0; i < n; i++) buckets[cell(y[i]) * cols + cell(x[i])].push(i);

    for (let cy = 0; cy < cols; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const A = buckets[cy * cols + cx];
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = cx + ox;
            const ny = cy + oy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= cols) continue;
            const B = buckets[ny * cols + nx];
            for (const i of A) {
              for (const j of B) {
                if (j <= i) continue;
                let ddx = x[i] - x[j];
                let ddy = y[i] - y[j];
                let d2 = ddx * ddx + ddy * ddy;
                if (d2 > cutoff * cutoff) continue;
                if (d2 < 1e-12) {
                  ddx = (rand() - 0.5) * 1e-3;
                  ddy = (rand() - 0.5) * 1e-3;
                  d2 = ddx * ddx + ddy * ddy;
                }
                const f = (k * k) / d2; // (k²/d) / d
                dx[i] += ddx * f;
                dy[i] += ddy * f;
                dx[j] -= ddx * f;
                dy[j] -= ddy * f;
              }
            }
          }
        }
      }
    }
    for (const [u, v] of edges) {
      const ddx = x[u] - x[v];
      const ddy = y[u] - y[v];
      const d = Math.sqrt(ddx * ddx + ddy * ddy) || 1e-6;
      const f = d / k; // (d²/k) / d
      dx[u] -= ddx * f;
      dy[u] -= ddy * f;
      dx[v] += ddx * f;
      dy[v] += ddy * f;
    }
    // weak gravity keeps components together
    for (let i = 0; i < n; i++) {
      dx[i] += (0.5 - x[i]) * 0.05 * k * n * 0.02;
      dy[i] += (0.5 - y[i]) * 0.05 * k * n * 0.02;
      const d = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) || 1;
      const step = Math.min(d, t);
      x[i] = Math.min(1, Math.max(0, x[i] + (dx[i] / d) * step));
      y[i] = Math.min(1, Math.max(0, y[i] + (dy[i] / d) * step));
    }
    t *= cool;
  }
  return Array.from({ length: n }, (_, i) => [x[i], y[i]]);
}
