import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Graph, girth } from '../js/graph.js';
import { gridGraph, highGirthGraph, subdividedClique, randomTree } from '../js/generators.js';
import {
  voronoiMinor,
  densestSubgraph,
  maxClique,
  degeneracy,
  searchDenseMinor,
} from '../js/minor.js';

function complete(k) {
  const G = new Graph(k);
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) G.addEdge(i, j);
  return G;
}

/** Check that a minor really is a depth-r minor of G. */
function assertValidMinor(G, M, r) {
  const { owner, sets, centerOf } = M;
  for (let i = 0; i < sets.length; i++) {
    const inSet = new Set(sets[i]);
    // BFS inside G[B_i] from the centre: connected and radius ≤ r.
    const dist = new Map([[centerOf[i], 0]]);
    const queue = [centerOf[i]];
    while (queue.length) {
      const u = queue.shift();
      for (const w of G.adj[u]) {
        if (inSet.has(w) && !dist.has(w)) {
          dist.set(w, dist.get(u) + 1);
          queue.push(w);
        }
      }
    }
    assert.equal(dist.size, sets[i].length, `branch set ${i} is connected`);
    for (const d of dist.values()) assert.ok(d <= r, `branch set ${i} has radius ≤ ${r}`);
  }
  for (let a = 0; a < M.H.n; a++) {
    for (const b of M.H.adj[a]) {
      const ok = sets[a].some((u) => G.adj[u].some((w) => owner[w] === b));
      assert.ok(ok, `minor edge ${a}-${b} is realised in G`);
    }
  }
}

test('densest subgraph of K_5 has density 2', () => {
  assert.equal(densestSubgraph(complete(5)).density, 2);
});

test('max clique and degeneracy of K_6', () => {
  const G = complete(6);
  assert.equal(maxClique(G).length, 6);
  assert.equal(degeneracy(G).k, 5);
});

test('contracting balls around principal vertices of K_5^(2) gives K_5 at r = 1', () => {
  const { G } = subdividedClique(5, 2);
  const M = voronoiMinor(G, [0, 1, 2, 3, 4], 1);
  assertValidMinor(G, M, 1);
  assert.equal(M.H.n, 5);
  assert.equal(M.H.m, 10);
});

test('search finds K_k in K_k^(s) exactly when r ≥ ceil(s/2)', () => {
  const { G } = subdividedClique(6, 3);
  const r1 = searchDenseMinor(G, 1, { timeBudget: 100 });
  const r2 = searchDenseMinor(G, 2, { timeBudget: 100 });
  assert.ok(r1.bestClique.clique.length < 6);
  assert.equal(r2.bestClique.clique.length, 6);
  assertValidMinor(G, r2.bestClique.minor, 2);
});

test('every witness minor is a valid depth-r minor', () => {
  const { G } = highGirthGraph(120, 4, 5, 3);
  for (const r of [0, 1, 2]) {
    const res = searchDenseMinor(G, r, { timeBudget: 60 });
    assertValidMinor(G, res.best.minor, r);
    assertValidMinor(G, res.bestClique.minor, r);
  }
});

test('planar grids stay below density 3; trees below 1', () => {
  const { G } = gridGraph(12, 12);
  const { G: T } = randomTree(100, 2);
  for (const r of [1, 2, 3]) {
    assert.ok(searchDenseMinor(G, r, { timeBudget: 60 }).best.density < 3);
    assert.ok(searchDenseMinor(T, r, { timeBudget: 60 }).best.density < 1);
  }
});

test('high-girth generator respects degree and girth bounds', () => {
  const { G } = highGirthGraph(300, 5, 6, 1);
  assert.ok(G.maxDegree() <= 5);
  assert.ok(girth(G) >= 6);
});
