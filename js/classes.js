// "Bounded expansion vs nowhere dense": four graph classes, each a sequence of
// growing members, measured at radii r = 0..R_CLASS in a worker. Shown as tabs:
// a comparison of all four, then one tab per class.

import { LineChart } from './charts.js';
import { setMath, typeset } from './math.js';

export const R_CLASS = 3;
const R_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'];

export const CLASSES = [
  {
    id: 'grid',
    tab: 'Grids',
    nested: true,
    verdict: 'bounded expansion',
    tone: 'be',
    color: 'var(--series-1)',
    members: [4, 6, 9, 13, 18, 24].map((w) => ({
      tick: `${w}×${w}`,
      label: `$${w} \\times ${w}$`,
      family: 'grid',
      params: { w, h: w },
    })),
    text: 'Planar: $\\nabla_r(G) < 3$ and $K_5 \\not\\preccurlyeq_r G$ for every $r$.',
  },
  {
    id: 'growsub',
    tab: '$K_k^{(k)}$',
    verdict: 'bounded expansion',
    tone: 'be',
    color: 'var(--series-2)',
    members: [3, 4, 5, 6, 7, 8, 9].map((k) => ({
      tick: `k=${k}`,
      label: `$K_{${k}}^{(${k})}$`,
      family: 'subclique',
      params: { k, s: k },
    })),
    text:
      '$K_k \\preccurlyeq_r K_k^{(k)}$ once $k \\le 2r$; for fixed $r$ the larger members are sparse, ' +
      'so $\\sup_k \\nabla_r\\big(K_k^{(k)}\\big) = f(r) < \\infty$, with $f$ growing in $r$.',
  },
  {
    id: 'girth',
    tab: '$\\operatorname{girth} \\ge \\Delta$',
    verdict: 'nowhere dense, not bounded expansion',
    tone: 'nd',
    color: 'var(--series-3)',
    members: [
      { d: 3, n: 24 },
      { d: 4, n: 50 },
      { d: 5, n: 150 },
      { d: 6, n: 400 },
      { d: 7, n: 1100 },
    ].map(({ d, n }) => ({
      tick: `Δ=${d}`,
      label: `$\\Delta = ${d}$`,
      family: 'highgirth',
      params: { d, g: d, n, seed: 1 },
    })),
    text:
      '$\\nabla_0(G) \\approx \\Delta/2 \\to \\infty$, but $\\operatorname{girth}(G) > 6r+3 \\Rightarrow K_3 \\not\\preccurlyeq_r G$. ' +
      'Here $\\operatorname{girth} \\le 7$, so the bound on $\\tilde\\omega_r$ shows only for $r \\le 1$.',
  },
  {
    id: 'sub2',
    tab: '$K_k^{(2)}$',
    nested: true,
    verdict: 'somewhere dense',
    tone: 'sd',
    color: 'var(--series-4)',
    members: [3, 5, 7, 9, 11, 13].map((k) => ({
      tick: `k=${k}`,
      label: `$K_{${k}}^{(2)}$`,
      family: 'subclique',
      params: { k, s: 2 },
    })),
    text: '$K_k \\preccurlyeq_1 K_k^{(2)}$ for every $k$: $\\nabla_1 = \\frac{k-1}{2}$ and $\\omega_1 = k$ are unbounded.',
  },
];

const fmt = (v) => (v == null ? '…' : Number.isInteger(v) ? String(v) : v.toFixed(2));

export function mountClassComparison({ tabsEl, panelsEl, progressEl, onOpen }) {
  const state = CLASSES.map((cls) => ({
    cls,
    results: cls.members.map(() => ({ n: null, m: null, girth: null, maxDeg: null, density: [], clique: [] })),
  }));
  const detailOf = (res) =>
    res.n == null ? '' : `$n = ${res.n}$, $\\operatorname{girth} = ${res.girth === Infinity ? '\\infty' : res.girth}$`;

  // ----- tabs -----
  const panels = [];
  const addTab = (labelTex, build) => {
    const i = panels.length;
    const btn = document.createElement('button');
    btn.className = 'tab';
    btn.setAttribute('role', 'tab');
    setMath(btn, labelTex);
    btn.addEventListener('click', () => select(i));
    tabsEl.appendChild(btn);
    const panel = document.createElement('div');
    panel.className = 'tab-panel';
    panel.hidden = true;
    panelsEl.appendChild(panel);
    panels.push({ btn, panel, ...build(panel) });
  };
  const select = (i) => {
    panels.forEach((p, j) => {
      p.panel.hidden = i !== j;
      p.btn.setAttribute('aria-selected', String(i === j));
    });
    panels[i].render();
  };

  // ----- comparison tab -----
  addTab('Compare', (panel) => {
    panel.innerHTML = `
      <div class="panel-head">
        <p class="panel-text">Flat $\\tilde\\nabla_r$: bounded expansion. Growth $n^{o(1)}$ with bounded $\\tilde\\omega_r$: nowhere dense.
          Unbounded $\\tilde\\omega_r$: somewhere dense.</p>
        <label class="param radius"><span>$r$</span><input type="range" min="0" max="${R_CLASS}" value="1"><output>1</output></label>
      </div>
      <div class="two-charts">
        <div><div class="chart-title">$\\tilde\\nabla_r$ against $n$</div><div data-chart="density"></div></div>
        <div><div class="chart-title">$\\tilde\\omega_r$ against $n$</div><div data-chart="clique"></div></div>
      </div>`;
    typeset(panel);
    const slider = panel.querySelector('input');
    const out = panel.querySelector('output');
    const common = { height: 230, xScale: 'log', xTitle: 'n (log scale)', sharedX: false };
    const dChart = new LineChart(panel.querySelector('[data-chart=density]'), { ...common, yName: '$\\tilde\\nabla_r$' });
    const cChart = new LineChart(panel.querySelector('[data-chart=clique]'), { ...common, yName: '$\\tilde\\omega_r$' });
    const render = () => {
      const r = +slider.value;
      const mk = (key) =>
        state.map(({ cls, results }) => ({
          name: cls.tab,
          color: cls.color,
          points: cls.members
            .map((mem, j) => ({ x: results[j].n ?? 1, y: results[j][key][r] ?? null, label: mem.label, detail: detailOf(results[j]) }))
            .filter((p) => p.y != null),
        }));
      dChart.setData(mk('density'));
      cChart.setData(mk('clique'));
    };
    slider.addEventListener('input', () => {
      out.textContent = slider.value;
      render();
    });
    return { render };
  });

  // ----- one tab per class -----
  CLASSES.forEach((cls, i) => {
    addTab(cls.tab, (panel) => {
      panel.innerHTML = `
        <div class="panel-head">
          <span class="badge tone-${cls.tone}">${cls.verdict}</span>
          <p class="panel-text">${cls.text}</p>
        </div>
        <div class="two-charts">
          <div><div class="chart-title">$\\tilde\\nabla_r$</div><div data-chart="density"></div></div>
          <div><div class="chart-title">$\\tilde\\omega_r$</div><div data-chart="clique"></div></div>
        </div>
        <div class="member-chips"><span class="muted">open in explorer:</span></div>
        <details class="more-inline"><summary>table</summary><div class="table-wrap"></div></details>`;
      const chips = panel.querySelector('.member-chips');
      cls.members.forEach((mem) => {
        const b = document.createElement('button');
        b.className = 'chip';
        b.innerHTML = mem.label;
        b.addEventListener('click', () => onOpen(mem.family, mem.params));
        chips.appendChild(b);
      });
      typeset(panel);
      const opts = { height: 210, xTicks: cls.members.map((m, j) => ({ x: j, label: m.tick })), sharedX: true };
      const dChart = new LineChart(panel.querySelector('[data-chart=density]'), opts);
      const cChart = new LineChart(panel.querySelector('[data-chart=clique]'), opts);
      const table = panel.querySelector('.table-wrap');
      const render = () => {
        const { results } = state[i];
        const mk = (key) =>
          Array.from({ length: R_CLASS + 1 }, (_, r) => ({
            name: `$r = ${r}$`,
            color: R_COLORS[r],
            points: cls.members.map((mem, j) => ({
              x: j,
              y: results[j][key][r] ?? null,
              label: mem.label,
              detail: detailOf(results[j]),
            })),
          }));
        dChart.setData(mk('density'));
        cChart.setData(mk('clique'));
        const rs = [...Array(R_CLASS + 1).keys()];
        setMath(
          table,
          `<table><thead><tr><th></th><th>$n$</th>${rs.map((r) => `<th>$\\tilde\\nabla_${r}$</th>`).join('')}` +
            `${rs.map((r) => `<th>$\\tilde\\omega_${r}$</th>`).join('')}</tr></thead><tbody>` +
            cls.members
              .map((mem, j) => {
                const res = results[j];
                return `<tr><td>${mem.label}</td><td>${fmt(res.n)}</td>${rs.map((r) => `<td>${fmt(res.density[r])}</td>`).join('')}` +
                  `${rs.map((r) => `<td>${fmt(res.clique[r])}</td>`).join('')}</tr>`;
              })
              .join('') +
            `</tbody></table>`
        );
      };
      return { render };
    });
  });

  select(0);

  // ----- measurements in a worker, round-robin over classes -----
  const jobs = [];
  const maxLen = Math.max(...CLASSES.map((c) => c.members.length));
  for (let j = 0; j < maxLen; j++) {
    CLASSES.forEach((cls, i) => {
      if (j < cls.members.length) jobs.push({ i, j, family: cls.members[j].family, params: cls.members[j].params });
    });
  }
  let done = 0;
  const visible = () => panels.find((p) => !p.panel.hidden);
  progressEl.textContent = `measuring 0/${jobs.length}`;
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === 'member') {
      Object.assign(state[msg.i].results[msg.j], { n: msg.n, m: msg.m, maxDeg: msg.maxDeg, girth: msg.girth });
    } else if (msg.type === 'classResult') {
      const res = state[msg.i].results[msg.j];
      const r = msg.r;
      // a depth-(r-1) minor is also a depth-r minor: running maximum over r
      res.density[r] = Math.max(msg.density, r ? res.density[r - 1] : 0);
      res.clique[r] = Math.max(msg.clique, r ? res.clique[r - 1] : 0);
      // nested classes: each member contains the previous one as a subgraph
      const prev = state[msg.i].results[msg.j - 1];
      if (CLASSES[msg.i].nested && prev && prev.density[r] != null) {
        res.density[r] = Math.max(res.density[r], prev.density[r]);
        res.clique[r] = Math.max(res.clique[r], prev.clique[r]);
      }
      if (r === R_CLASS) {
        done++;
        progressEl.textContent = `measuring ${done}/${jobs.length}`;
      }
      visible()?.render();
    } else if (msg.type === 'classesDone') {
      progressEl.textContent = '';
      worker.terminate();
    }
  };
  worker.postMessage({ type: 'classes', jobs, rMax: R_CLASS });
}
