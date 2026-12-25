// Background measurements, off the main thread.
//
// { type: 'profile', family, params, rMax }      → posts { type: 'profile', r, density, clique } per radius
// { type: 'classes', jobs: [{ i, j, family, params }], rMax }
//                                                → posts { type: 'member', i, j, n, m, maxDeg, girth }
//                                                  and   { type: 'classResult', i, j, r, density, clique }

import { FAMILIES } from './generators.js';
import { girth } from './graph.js';
import { searchDenseMinor } from './minor.js';

self.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'profile') {
    const { G } = FAMILIES[msg.family].build(msg.params);
    for (let r = 0; r <= msg.rMax; r++) {
      const res = searchDenseMinor(G, r, { timeBudget: G.n > 500 ? 400 : 250, maxStall: 400, seed: 2 });
      self.postMessage({ type: 'profile', r, density: res.best.density, clique: res.bestClique.clique.length });
    }
  } else if (msg.type === 'classes') {
    for (const { i, j, family, params } of msg.jobs) {
      const { G } = FAMILIES[family].build(params);
      const g = girth(G);
      self.postMessage({ type: 'member', i, j, n: G.n, m: G.m, maxDeg: G.maxDegree(), girth: g });
      for (let r = 0; r <= msg.rMax; r++) {
        const out = searchDenseMinor(G, r, { timeBudget: 160, maxStall: 200 });
        self.postMessage({ type: 'classResult', i, j, r, density: out.best.density, clique: out.bestClique.clique.length });
      }
    }
    self.postMessage({ type: 'classesDone' });
  }
};
