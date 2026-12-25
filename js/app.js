import { FAMILIES } from './generators.js';
import { girth } from './graph.js';
import { forceLayout } from './layout.js';
import { searchDenseMinor, evaluateCenters, degeneracy } from './minor.js';
import { GraphCanvas, drawGraphScene, drawMinorScene } from './render.js';
import { LineChart } from './charts.js';
import { mountClassComparison } from './classes.js';
import { typeset, setMath } from './math.js';

const R_MAX = 6;
const $ = (id) => document.getElementById(id);

const state = {
  familyId: 'subclique',
  params: {},
  graph: null, // { G, pos, label, info, stats }
  r: 1,
  manual: null, // array of centre vertices when the user picks centres by hand
  highlight: 'dense',
  search: null,
  hoverSet: -1,
  profile: { density: [], clique: [] },
};

// ---------- views ----------

const tooltip = $('canvasTooltip');

function showTooltip(e, html) {
  if (!e || !html) {
    tooltip.hidden = true;
    return;
  }
  setMath(tooltip, html);
  tooltip.hidden = false;
  const pad = 14;
  const tw = tooltip.offsetWidth;
  const th = tooltip.offsetHeight;
  let x = e.clientX + pad;
  let y = e.clientY + pad;
  if (x + tw > window.innerWidth - 8) x = e.clientX - pad - tw;
  if (y + th > window.innerHeight - 8) y = e.clientY - pad - th;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
}

function currentWitness() {
  const res = state.highlight === 'dense' ? state.search.best : state.search.bestClique;
  const witness = new Set(state.highlight === 'dense' ? res.dense.vertices : res.clique);
  return { res, witness };
}

function setInfo(M, i) {
  return `$B_{${i}}$: $|B_{${i}}| = ${M.sets[i].length}$, $\\operatorname{rad} = ${M.radius[i]}$`;
}

const gView = new GraphCanvas($('gCanvas'), {
  onHover(v, e) {
    if (!state.search) return;
    const { res, witness } = currentWitness();
    const M = res.minor;
    state.hoverSet = v >= 0 ? M.owner[v] : -1;
    drawViews();
    if (v < 0) return showTooltip(null);
    const o = M.owner[v];
    showTooltip(e, `$v_{${v}}$, $\\deg = ${state.graph.G.degree(v)}$<br>${setInfo(M, o)}${witness.has(o) ? ' ✓' : ''}`);
  },
  onClick(v) {
    if (!state.search || state.r === 0) return;
    if (!state.manual) state.manual = currentWitness().res.centers.slice();
    const i = state.manual.indexOf(v);
    if (i >= 0) state.manual.splice(i, 1);
    else state.manual.push(v);
    recompute();
  },
});

const hView = new GraphCanvas($('hCanvas'), {
  onHover(i, e) {
    if (!state.search) return;
    const { res, witness } = currentWitness();
    state.hoverSet = i;
    drawViews();
    if (i < 0) return showTooltip(null);
    showTooltip(e, `${setInfo(res.minor, i)}${witness.has(i) ? ' ✓' : ''}<br>$\\deg_H = ${res.minor.H.degree(i)}$`);
  },
});

function drawViews() {
  if (!state.search) return;
  const { res, witness } = currentWitness();
  const scene = {
    G: state.graph.G,
    pos: state.graph.pos,
    res,
    witness,
    hoverSet: state.hoverSet,
    manualCenters: state.manual ? new Set(state.manual) : null,
  };
  gView.drawFn = (ctx, T) => drawGraphScene(ctx, T, scene);
  hView.drawFn = (ctx, T) => drawMinorScene(ctx, T, scene);
  hView.setPoints(res.minor.centerOf.map((c) => state.graph.pos[c]));
  gView.draw();
  hView.draw();
}

// ---------- controls ----------

function initControls() {
  const sel = $('family');
  for (const [id, fam] of Object.entries(FAMILIES)) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = fam.name;
    sel.appendChild(opt);
  }
  sel.value = state.familyId;
  sel.addEventListener('change', () => loadFamily(sel.value));

  const rIn = $('radius');
  rIn.max = R_MAX;
  rIn.value = state.r;
  rIn.addEventListener('input', () => {
    state.r = +rIn.value;
    updateRadiusLabels();
    profileChart.setMarkX(state.r);
    setMath($('minorLabel'), `$H \\preccurlyeq_{${state.r}} G$`);
    debounce('recompute', recompute, 120);
  });
  updateRadiusLabels();

  $('optimize').addEventListener('click', () => {
    state.manual = null;
    recompute({ budget: 1500 });
  });
  for (const el of document.querySelectorAll('input[name=highlight]')) {
    el.addEventListener('change', () => {
      state.highlight = el.value;
      updateStats();
      drawViews();
    });
  }
  typeset(document.body);
  setMath($('minorLabel'), `$H \\preccurlyeq_{${state.r}} G$`);
}

function updateRadiusLabels() {
  document.querySelectorAll('[data-r]').forEach((el) => (el.textContent = state.r));
}

function renderParams() {
  const fam = FAMILIES[state.familyId];
  const box = $('params');
  box.innerHTML = '';
  for (const p of fam.params) {
    const row = document.createElement('label');
    row.className = 'param';
    row.title = p.title ?? '';
    const out = document.createElement('output');
    out.textContent = state.params[p.key];
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = p.min;
    inp.max = p.max;
    inp.step = 1;
    inp.value = state.params[p.key];
    inp.addEventListener('input', () => {
      state.params[p.key] = +inp.value;
      out.textContent = inp.value;
      debounce('regen', regenerate, 300);
    });
    const name = document.createElement('span');
    setMath(name, p.label);
    row.append(name, inp, out);
    box.appendChild(row);
  }
}

const timers = {};
function debounce(key, fn, ms) {
  clearTimeout(timers[key]);
  timers[key] = setTimeout(fn, ms);
}

function setStatus(html) {
  setMath($('status'), html);
}

// ---------- graph & search ----------

function loadFamily(familyId, params = null) {
  state.familyId = familyId;
  $('family').value = familyId;
  const fam = FAMILIES[familyId];
  state.params = {};
  for (const p of fam.params) state.params[p.key] = params?.[p.key] ?? p.value;
  renderParams();
  regenerate();
}

function regenerate() {
  setStatus('building graph…');
  setTimeout(() => {
    const fam = FAMILIES[state.familyId];
    const built = fam.build(state.params);
    const pos = built.pos ?? forceLayout(built.G, { seed: state.params.seed ?? 1 });
    const G = built.G;
    state.graph = {
      ...built,
      pos,
      stats: { n: G.n, m: G.m, maxDeg: G.maxDegree(), degen: degeneracy(G).k, girth: G.n <= 3000 ? girth(G) : null },
    };
    state.manual = null;
    state.hoverSet = -1;
    state.profile = { density: Array(R_MAX + 1).fill(null), clique: Array(R_MAX + 1).fill(null) };
    gView.setBounds(pos);
    hView.setBounds(pos);
    gView.setPoints(pos);
    setMath($('graphLabel'), `$G$ = ${built.label}`);
    setMath($('familyNote'), fam.note(state.params));
    recompute();
    computeProfile();
  }, 10);
}

function recompute({ budget } = {}) {
  if (!state.graph) return;
  setStatus('searching…');
  setTimeout(() => {
    const { G } = state.graph;
    if (state.manual) {
      state.search = evaluateCenters(G, state.manual, state.r);
      setStatus(`your ${state.manual.length} centres · click vertices to toggle · Optimize to search again`);
    } else {
      state.search = searchDenseMinor(G, state.r, { timeBudget: budget ?? (G.n > 500 ? 600 : 350), maxStall: budget ? 3000 : 500 });
      setStatus(`best of ${state.search.trials} minors · hover to match branch sets · click vertices to pick centres`);
    }
    mergeProfile(state.r, state.search);
    updateStats();
    drawViews();
  }, 10);
}

function mergeProfile(r, search) {
  const P = state.profile;
  P.density[r] = Math.max(P.density[r] ?? 0, search.best.density);
  P.clique[r] = Math.max(P.clique[r] ?? 0, search.bestClique.clique.length);
  // a depth-(r-1) minor is also a depth-r minor: keep the profile monotone
  for (let i = 1; i <= R_MAX; i++) {
    if (P.density[i] == null || P.density[i - 1] == null) continue;
    P.density[i] = Math.max(P.density[i], P.density[i - 1]);
    P.clique[i] = Math.max(P.clique[i], P.clique[i - 1]);
  }
  renderProfile();
}

let profileWorker = null;

/** Measure the whole r-profile of the current graph in a worker (restarted for every new graph). */
function computeProfile() {
  if (profileWorker) profileWorker.terminate();
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  profileWorker = worker;
  worker.onmessage = (e) => {
    const { r, density, clique } = e.data;
    if (worker !== profileWorker) return;
    mergeProfile(r, { best: { density }, bestClique: { clique: { length: clique } } });
    if (r === R_MAX) {
      worker.terminate();
      profileWorker = null;
    }
  };
  worker.postMessage({ type: 'profile', family: state.familyId, params: { ...state.params }, rMax: R_MAX });
}

// ---------- stats & profile ----------

const fmt = (v) => (v == null ? '–' : Number.isInteger(v) ? String(v) : v.toFixed(2));

function updateStats() {
  const s = state.graph.stats;
  const { res, witness } = currentWitness();
  const M = res.minor;
  const big = M.sets.filter((b) => b.length > 1).length;
  const girthTex = s.girth == null ? '?' : s.girth === Infinity ? '\\infty' : s.girth;
  const stat = (tex) => `<span>${tex}</span>`;
  setMath(
    $('statsG'),
    [
      `$|V| = ${s.n}$`,
      `$|E| = ${s.m}$`,
      `$\\Delta = ${s.maxDeg}$`,
      `$\\operatorname{degen} = ${s.degen}$`,
      `$\\operatorname{girth} = ${girthTex}$`,
    ].map(stat).join('')
  );
  setMath(
    $('statsH'),
    [
      `$|V| = ${M.H.n}$`,
      `$|E| = ${M.H.m}$`,
      `${big} contracted sets`,
      `$\\max \\operatorname{rad} = ${Math.max(0, ...M.radius)}$`,
      `witness: $${witness.size}$ vertices`,
    ].map(stat).join('')
  );
  $('heroDensity').textContent = fmt(state.search.best.density);
  $('heroClique').textContent = state.search.bestClique.clique.length;
  $('heroBase').textContent = fmt(s.m / Math.max(s.n, 1));
}

const profileChart = new LineChart($('profileChart'), {
  height: 200,
  xTicks: Array.from({ length: R_MAX + 1 }, (_, r) => ({ x: r, label: String(r) })),
  xTitle: 'r',
  sharedX: true,
  ariaLabel: 'Best density of a depth-r minor found, for r = 0 to 6',
});

function renderProfile() {
  const P = state.profile;
  profileChart.markX = state.r;
  profileChart.setData([
    {
      name: '$\\tilde\\nabla_r$',
      color: 'var(--series-1)',
      points: P.density.map((y, r) => ({ x: r, y, label: `$r = ${r}$`, detail: `$\\tilde\\omega_r = ${fmt(P.clique[r])}$` })),
    },
  ]);
  setMath(
    $('profileTable'),
    `<table><thead><tr><th>$r$</th>${P.density.map((_, r) => `<th>${r}</th>`).join('')}</tr></thead><tbody>` +
      `<tr><th>$\\tilde\\nabla_r$</th>${P.density.map((v) => `<td>${fmt(v)}</td>`).join('')}</tr>` +
      `<tr><th>$\\tilde\\omega_r$</th>${P.clique.map((v) => `<td>${fmt(v)}</td>`).join('')}</tr></tbody></table>`
  );
}

// ---------- boot ----------

initControls();
loadFamily(state.familyId);

mountClassComparison({
  tabsEl: $('classTabs'),
  panelsEl: $('classPanels'),
  progressEl: $('classProgress'),
  onOpen(family, params) {
    loadFamily(family, params);
    $('explorer').scrollIntoView({ behavior: 'smooth' });
  },
});
