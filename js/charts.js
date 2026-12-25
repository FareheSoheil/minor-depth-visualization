// Minimal SVG line chart: thin 2px lines, ringed markers, recessive grid,
// legend + direct end labels, and a hover layer (crosshair or nearest point).

import { typeset } from './math.js';

const NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

function niceTicks(max, count = 4) {
  if (!(max > 0)) max = 1;
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const top = Math.ceil(max / step - 1e-9) * step;
  const ticks = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(+v.toFixed(10));
  return { ticks, top };
}

function logTicks(x0, x1) {
  const out = [];
  if (!(x0 > 0) || !isFinite(x1)) return out;
  for (let e = Math.floor(Math.log10(x0)); e <= Math.ceil(Math.log10(x1)); e++) {
    for (const m of [1, 3]) {
      const v = m * 10 ** e;
      if (v >= x0 * 0.999 && v <= x1 * 1.001) out.push({ x: v, label: String(v) });
    }
  }
  return out;
}

const fmt = (v) => (v == null ? '–' : Number.isInteger(v) ? String(v) : v.toFixed(2));

export class LineChart {
  /**
   * opts: { height, xScale: 'linear' | 'log', xTicks, xTitle, yTitle, sharedX,
   *         yFormat, yMin (minimum top of y axis), endLabels }
   */
  constructor(container, opts = {}) {
    this.container = container;
    this.opts = { height: 200, xScale: 'linear', sharedX: true, endLabels: false, yFormat: fmt, ...opts };
    this.series = [];
    this.markX = null;
    container.classList.add('chart');
    this.legend = document.createElement('div');
    this.legend.className = 'chart-legend';
    this.plot = document.createElement('div');
    this.plot.className = 'chart-plot';
    this.tooltip = document.createElement('div');
    this.tooltip.className = 'chart-tooltip';
    this.tooltip.hidden = true;
    container.append(this.legend, this.plot);
    this.plot.appendChild(this.tooltip);
    this.lastWidth = 0;
    this.ro = new ResizeObserver(() => {
      const w = Math.round(this.container.clientWidth);
      if (w !== this.lastWidth) {
        this.lastWidth = w;
        this.render();
      }
    });
    this.ro.observe(container);
  }

  setData(series) {
    this.series = series;
    this.render();
  }

  setMarkX(x) {
    this.markX = x;
    this.render();
  }

  render() {
    const o = this.opts;
    const width = this.plot.clientWidth || this.container.clientWidth;
    if (!width) return;
    const height = o.height;
    const showEnd = o.endLabels && this.series.length >= 1 && this.series.length <= 4;
    const m = { l: 40, r: showEnd ? 58 : 14, t: 14, b: o.xTitle ? 40 : 26 };
    const pw = Math.max(10, width - m.l - m.r);
    const ph = height - m.t - m.b;

    // legend (≥ 2 series)
    this.legend.innerHTML = '';
    if (this.series.length >= 2) {
      for (const s of this.series) {
        const item = document.createElement('span');
        item.className = 'legend-item';
        item.innerHTML = `<span class="legend-swatch" style="background:${s.color}"></span>${s.name}`;
        this.legend.appendChild(item);
      }
      typeset(this.legend);
    }

    const pts = this.series.flatMap((s) => s.points.filter((p) => p.y != null));
    const xs = this.series.flatMap((s) => s.points.map((p) => p.x));
    let x0 = Math.min(...xs);
    let x1 = Math.max(...xs);
    if (!isFinite(x0)) [x0, x1] = o.xScale === 'log' ? [1, 10] : [0, 1];
    if (x0 === x1) [x0, x1] = o.xScale === 'log' ? [x0 / 2, x1 * 2] : [x0 - 1, x1 + 1];
    const yMax = Math.max(o.yMin ?? 0, ...pts.map((p) => p.y), 1e-9);
    const { ticks: yt, top } = niceTicks(yMax);
    const X =
      o.xScale === 'log'
        ? (x) => m.l + ((Math.log(x) - Math.log(x0)) / (Math.log(x1) - Math.log(x0))) * pw
        : (x) => m.l + ((x - x0) / (x1 - x0)) * pw;
    const Y = (y) => m.t + ph - (y / top) * ph;
    this.X = X;
    this.Y = Y;

    const root = svg('svg', { width, height, role: 'img' });
    if (o.ariaLabel) root.setAttribute('aria-label', o.ariaLabel);
    for (const v of yt) {
      svg('line', { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), class: v === 0 ? 'axis' : 'gridline' }, root);
      const t = svg('text', { x: m.l - 6, y: Y(v) + 4, 'text-anchor': 'end', class: 'tick' }, root);
      t.textContent = o.yFormat(v);
    }
    const xt = o.xTicks ?? (o.xScale === 'log' ? logTicks(x0, x1) : null);
    if (xt) {
      const every = Math.max(1, Math.ceil((xt.length * 46) / pw));
      xt.forEach((tk, i) => {
        if (i % every) return;
        const t = svg('text', { x: X(tk.x), y: m.t + ph + 16, 'text-anchor': 'middle', class: 'tick' }, root);
        t.textContent = tk.label;
      });
    }
    if (o.xTitle) {
      const t = svg('text', { x: m.l + pw / 2, y: height - 4, 'text-anchor': 'middle', class: 'axis-title' }, root);
      t.textContent = o.xTitle;
    }
    if (o.yTitle) {
      const t = svg('text', { x: 2, y: 10, class: 'axis-title' }, root);
      t.textContent = o.yTitle;
    }
    if (this.markX != null) {
      svg('line', { x1: X(this.markX), x2: X(this.markX), y1: m.t, y2: m.t + ph, class: 'mark-x' }, root);
    }

    const ends = [];
    for (const s of this.series) {
      let d = '';
      let pen = false;
      for (const p of s.points) {
        if (p.y == null) {
          pen = false;
          continue;
        }
        d += `${pen ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`;
        pen = true;
      }
      svg('path', { d, class: 'series-line', style: `stroke:${s.color}` }, root);
      for (const p of s.points) {
        if (p.y == null) continue;
        svg('circle', { cx: X(p.x), cy: Y(p.y), r: 4, class: 'series-dot', style: `fill:${s.color}` }, root);
      }
      const last = [...s.points].reverse().find((p) => p.y != null);
      if (last) ends.push({ name: s.shortName ?? s.name, x: X(last.x), y: Y(last.y) });
    }
    if (showEnd) {
      ends.sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 12) ends[i].y = ends[i - 1].y + 12;
      for (const e of ends) {
        const t = svg('text', { x: m.l + pw + 8, y: e.y + 4, class: 'end-label' }, root);
        t.textContent = e.name;
      }
    }

    // hover layer
    const hoverG = svg('g', {}, root);
    const overlay = svg('rect', { x: m.l, y: 0, width: pw, height: m.t + ph, fill: 'transparent' }, root);
    overlay.addEventListener('mousemove', (e) => this.hover(e, root, hoverG, m, ph));
    overlay.addEventListener('mouseleave', () => {
      hoverG.innerHTML = '';
      this.tooltip.hidden = true;
    });

    const old = this.plot.querySelector('svg');
    if (old) old.replaceWith(root);
    else this.plot.insertBefore(root, this.tooltip);
  }

  hover(e, root, g, m, ph) {
    const rect = root.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    g.innerHTML = '';
    let html = '';
    if (this.opts.sharedX) {
      const xs = [...new Set(this.series.flatMap((s) => s.points.map((p) => p.x)))];
      if (!xs.length) return;
      const x = xs.reduce((a, b) => (Math.abs(this.X(b) - mx) < Math.abs(this.X(a) - mx) ? b : a));
      svg('line', { x1: this.X(x), x2: this.X(x), y1: m.t, y2: m.t + ph, class: 'crosshair' }, g);
      let title = null;
      const rows = [];
      for (const s of this.series) {
        const p = s.points.find((q) => q.x === x);
        if (!p) continue;
        title = title ?? p.label ?? String(x);
        if (p.y != null) svg('circle', { cx: this.X(x), cy: this.Y(p.y), r: 5.5, class: 'series-dot', style: `fill:${s.color}` }, g);
        rows.push(`<div class="tt-row"><span class="legend-swatch" style="background:${s.color}"></span>${s.name}<b>${this.opts.yFormat(p.y)}</b></div>`);
      }
      const detail = this.series.map((s) => s.points.find((q) => q.x === x)?.detail).find(Boolean);
      html = `<div class="tt-title">${title}</div>${detail ? `<div class="tt-detail">${detail}</div>` : ''}${rows.join('')}`;
    } else {
      let best = null;
      let bd = 30 * 30;
      for (const s of this.series) {
        for (const p of s.points) {
          if (p.y == null) continue;
          const d = (this.X(p.x) - mx) ** 2 + (this.Y(p.y) - my) ** 2;
          if (d < bd) {
            bd = d;
            best = { s, p };
          }
        }
      }
      if (!best) {
        this.tooltip.hidden = true;
        return;
      }
      const { s, p } = best;
      svg('circle', { cx: this.X(p.x), cy: this.Y(p.y), r: 6, class: 'series-dot', style: `fill:${s.color}` }, g);
      html =
        `<div class="tt-title"><span class="legend-swatch" style="background:${s.color}"></span>${s.name}</div>` +
        `<div class="tt-detail">${p.label ?? ''}${p.detail ? ' · ' + p.detail : ''}</div>` +
        `<div class="tt-row">${this.opts.yName ?? 'value'}<b>${this.opts.yFormat(p.y)}</b></div>`;
    }
    this.tooltip.innerHTML = html;
    typeset(this.tooltip);
    this.tooltip.hidden = false;
    const tw = this.tooltip.offsetWidth;
    const left = mx + 14 + tw > rect.width ? mx - 14 - tw : mx + 14;
    this.tooltip.style.left = `${Math.max(0, left)}px`;
    this.tooltip.style.top = `${Math.max(0, my - 10)}px`;
  }
}
