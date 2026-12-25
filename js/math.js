// Render $…$ (inline) and $$…$$ (display) LaTeX with KaTeX's auto-render,
// loaded from the CDN in index.html. Without KaTeX the raw TeX stays visible.

const DELIMITERS = [
  { left: '$$', right: '$$', display: true },
  { left: '$', right: '$', display: false },
];

export function typeset(el) {
  if (el && typeof window !== 'undefined' && window.renderMathInElement) {
    window.renderMathInElement(el, { delimiters: DELIMITERS, throwOnError: false });
  }
}

/** Set innerHTML and typeset it. */
export function setMath(el, html) {
  el.innerHTML = html;
  typeset(el);
}
