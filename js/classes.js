// The "bounded expansion vs nowhere dense" comparison: four graph classes, each a
// sequence of growing members, measured at radii r = 0..R_CLASS.

import { LineChart } from './charts.js';

export const R_CLASS = 3;
const SERIES_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'];

export const CLASSES = [
  {
    id: 'grid',
    title: 'Planar grids',
    plain: 'Planar grids',
    nested: true,
    verdict: 'Bounded expansion',
    tone: 'be',
    color: 'var(--series-1)',
    members: [4, 6, 9, 13, 18, 24].map((w) => ({ label: `${w}×${w}`, family: 'grid', params: { w, h: w } })),
    explain:
      'Every line flattens out below 3 (planar graphs have fewer than 3|V| edges and planarity survives contraction). ' +
      'The bound does not even depend on r. Clique minors stay at most 4, because K<sub>5</sub> is not planar. ' +
      '(Each grid contains the previous one, so values are carried forward as a running maximum over members.)',
  },
  {
    id: 'growsub',
    title: 'K<sub>k</sub> with k subdivision vertices per edge',
    plain: 'Kₖ, k subdivisions per edge',
    verdict: 'Bounded expansion',
    tone: 'be',
    color: 'var(--series-2)',
    members: [3, 4, 5, 6, 7, 8, 9].map((k) => ({ label: `k=${k}`, family: 'subclique', params: { k, s: k } })),
    explain:
      'K<sub>k</sub> appears as a depth-r minor only while k ≤ 2r, so for a fixed r only the first few members are dense: ' +
      'each line rises, peaks, and falls back towards 1. Every ∇<sub>r</sub> is bounded, but the bound f(r) ≈ r grows with r ' +
      '(take faster subdivisions and f grows as fast as you like). Bounded expansion only asks for <i>some</i> f.',
  },
  {
    id: 'girth',
    title: 'Girth ≥ maximum degree',
    plain: 'Girth ≥ max degree',
    verdict: 'Nowhere dense, not bounded expansion',
    tone: 'nd',
    color: 'var(--series-3)',
    members: [
      { d: 3, n: 24 },
      { d: 4, n: 50 },
      { d: 5, n: 150 },
      { d: 6, n: 400 },
      { d: 7, n: 1100 },
    ].map(({ d, n }) => ({ label: `Δ=${d}`, family: 'highgirth', params: { d, g: d, n, seed: 1 } })),
    explain:
      'Already at r = 0 the density is about Δ/2 and grows without bound, so this is <b>not</b> bounded expansion. ' +
      'But a triangle in a depth-r minor needs a cycle of length ≤ 3(2r+1) in G, so once girth &gt; 6r+3 every depth-r minor ' +
      'is triangle-free: for each fixed r the clique minors are bounded, which is exactly nowhere density. ' +
      'At r = 0 you see ω = 2 throughout and at r = 1 it stalls around 5. For r ≥ 2 the members a browser can build ' +
      '(girth ≤ 7) are still below the threshold 6r+3, so their cliques keep growing here; they stop only for much larger members. ' +
      'The growth of ∇<sub>r</sub> is also slow: about log n / log log n, i.e. n<sup>o(1)</sup>.',
  },
  {
    id: 'sub2',
    title: 'K<sub>k</sub> with 2 subdivision vertices per edge',
    plain: 'Kₖ, 2 subdivisions per edge',
    nested: true,
    verdict: 'Somewhere dense',
    tone: 'sd',
    color: 'var(--series-4)',
    members: [3, 5, 7, 9, 11, 13].map((k) => ({ label: `k=${k}`, family: 'subclique', params: { k, s: 2 } })),
    explain:
      'At r = 0 these graphs are barely denser than a tree (density &lt; 1.5). But at r = 1 contracting the ball around each ' +
      'principal vertex gives the whole clique K<sub>k</sub>: ∇<sub>1</sub> = (k−1)/2 ≈ √n/2 and ω = k grow without bound. ' +
      'One radius is enough to see every clique, so the class is somewhere dense.',
  },
];

function emptyResults(cls) {
  return cls.members.map(() => ({ n: null, m: null, girth: null, maxDeg: null, density: [], clique: [] }));
}

/**
 * Builds the summary charts and one card per class inside `root`, then measures
 * every member asynchronously (round-robin so all cards fill in together).
 */
export function mountClassComparison(root, { onOpen, summaryRoot, rSelect, progressEl }) {
  const state = CLASSES.map((cls) => ({ cls, results: emptyResults(cls) }));

  const summaryDensity = new LineChart(summaryRoot.querySelector('[data-chart=density]'), {
    height: 240,
    xScale: 'log',
    xTitle: 'number of vertices n (log scale)',
    sharedX: false,
    endLabels: false,
    yName: 'best density found',
  });
  const summaryClique = new LineChart(summaryRoot.querySelector('[data-chart=clique]'), {
    height: 240,
    xScale: 'log',
    xTitle: 'number of vertices n (log scale)',
    sharedX: false,
    endLabels: false,
    yName: 'largest clique minor found',
  });

  const cards = state.map(({ cls }) => {
    const card = document.createElement('article');
    card.className = `card class-card tone-${cls.tone}`;
    card.innerHTML = `
      <header class="class-head">
        <h3>${cls.title}</h3>
        <span class="badge tone-${cls.tone}">${cls.verdict}</span>
      </header>
      <div class="class-charts">
        <div><div class="chart-title">Best density found, ∇̃<sub>r</sub></div><div data-chart="density"></div></div>
        <div><div class="chart-title">Largest clique minor found, ω̃<sub>r</sub></div><div data-chart="clique"></div></div>
      </div>
      <p class="class-explain">${cls.explain}</p>
      <div class="member-chips"><span class="chips-label">Open a member in the explorer:</span></div>
      <details class="table-view"><summary>Table view</summary><div class="table-wrap"></div></details>`;
    root.appendChild(card);
    const chips = card.querySelector('.member-chips');
    cls.members.forEach((mem) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = mem.label;
      b.addEventListener('click', () => onOpen(mem.family, mem.params));
      chips.appendChild(b);
    });
    const ticks = cls.members.map((mem, i) => ({ x: i, label: mem.label }));
    const opts = { height: 190, xTicks: ticks, sharedX: true };
    return {
      card,
      density: new LineChart(card.querySelector('[data-chart=density]'), opts),
      clique: new LineChart(card.querySelector('[data-chart=clique]'), opts),
      table: card.querySelector('.table-wrap'),
    };
  });

  const detailOf = (res) =>
    res.n == null
      ? ''
      : `n = ${res.n}, m = ${res.m}, Δ = ${res.maxDeg}, girth = ${res.girth === Infinity ? '∞' : res.girth}`;

  function renderClass(i) {
    const { cls, results } = state[i];
    const c = cards[i];
    const mk = (key) =>
      Array.from({ length: R_CLASS + 1 }, (_, r) => ({
        name: `r = ${r}`,
        color: SERIES_COLORS[r],
        points: cls.members.map((mem, j) => ({
          x: j,
          y: results[j][key][r] ?? null,
          label: mem.label,
          detail: detailOf(results[j]),
        })),
      }));
    c.density.setData(mk('density'));
    c.clique.setData(mk('clique'));
    const head = `<tr><th>member</th><th>n</th><th>m</th><th>Δ</th><th>girth</th>${[...Array(R_CLASS + 1).keys()]
      .map((r) => `<th>∇̃<sub>${r}</sub></th>`)
      .join('')}${[...Array(R_CLASS + 1).keys()].map((r) => `<th>ω̃<sub>${r}</sub></th>`).join('')}</tr>`;
    const rows = cls.members
      .map((mem, j) => {
        const res = results[j];
        const cell = (v) => `<td>${v == null ? '…' : Number.isInteger(v) ? v : v.toFixed(2)}</td>`;
        return `<tr><td>${mem.label}</td>${cell(res.n)}${cell(res.m)}${cell(res.maxDeg)}<td>${
          res.girth == null ? '…' : res.girth === Infinity ? '∞' : res.girth
        }</td>${[...Array(R_CLASS + 1).keys()].map((r) => cell(res.density[r])).join('')}${[
          ...Array(R_CLASS + 1).keys(),
        ]
          .map((r) => cell(res.clique[r]))
          .join('')}</tr>`;
      })
      .join('');
    c.table.innerHTML = `<table><thead>${head}</thead><tbody>${rows}</tbody></table>`;
  }

  function renderSummary() {
    const r = +rSelect.value;
    const mk = (key) =>
      state.map(({ cls, results }) => ({
        name: cls.plain,
        color: cls.color,
        points: cls.members.map((mem, j) => ({
          x: results[j].n ?? 1,
          y: results[j][key][r] ?? null,
          label: mem.label,
          detail: detailOf(results[j]),
        })).filter((p) => p.y != null),
      }));
    summaryDensity.setData(mk('density'));
    summaryClique.setData(mk('clique'));
  }
  rSelect.addEventListener('input', () => {
    summaryRoot.querySelectorAll('[data-r-label]').forEach((el) => (el.textContent = rSelect.value));
    renderSummary();
  });

  state.forEach((_, i) => renderClass(i));
  renderSummary();

  // Measure in a worker, member by member, round-robin over classes so all cards fill in together.
  const jobs = [];
  const maxLen = Math.max(...CLASSES.map((c) => c.members.length));
  for (let j = 0; j < maxLen; j++) {
    CLASSES.forEach((cls, i) => {
      if (j < cls.members.length) jobs.push({ i, j, family: cls.members[j].family, params: cls.members[j].params });
    });
  }
  let done = 0;
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === 'member') {
      Object.assign(state[msg.i].results[msg.j], { n: msg.n, m: msg.m, maxDeg: msg.maxDeg, girth: msg.girth });
    } else if (msg.type === 'classResult') {
      const res = state[msg.i].results[msg.j];
      const r = msg.r;
      // a depth-(r-1) minor is also a depth-r minor, so keep the running maximum
      res.density[r] = Math.max(msg.density, r ? res.density[r - 1] : 0);
      res.clique[r] = Math.max(msg.clique, r ? res.clique[r - 1] : 0);
      // in a nested class each member contains the previous one as a subgraph
      const prev = state[msg.i].results[msg.j - 1];
      if (CLASSES[msg.i].nested && prev && prev.density[r] != null) {
        res.density[r] = Math.max(res.density[r], prev.density[r]);
        res.clique[r] = Math.max(res.clique[r], prev.clique[r]);
      }
      renderClass(msg.i);
      if (r === R_CLASS) {
        done++;
        progressEl.textContent = `Measuring members… ${done}/${jobs.length}`;
        renderSummary();
      }
    } else if (msg.type === 'classesDone') {
      progressEl.textContent = 'All members measured.';
      worker.terminate();
    }
  };
  worker.postMessage({ type: 'classes', jobs, rMax: R_CLASS });
}
