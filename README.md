# Depth-r minors and graph density

An interactive web page about **shallow (depth-r) minors** in structural sparsity theory. It shows
how contracting connected pieces of radius ≤ r can make a sparse-looking graph dense, and uses
that to compare **bounded expansion**, **nowhere dense** and **somewhere dense** graph classes.

**Live page:** <https://farehesoheil.github.io/minor-depth-visualization/>

No build step: plain HTML, CSS and ES modules. Math is typeset with [KaTeX](https://katex.org), loaded from a CDN.

## Run it

ES modules need to be served over HTTP (opening `index.html` as a file will not work):

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Run the algorithm tests with `npm test` (Node ≥ 18).

## What is on the page

### 1. Explorer

Pick a graph family and its parameters, then move the **radius r** slider.

* **Left:** the graph G. The branch sets of the depth-r minor that was found are coloured, and each centre is ringed.
* **Right:** the minor H, with every branch set contracted to one vertex placed at its centre.
* **Highlight:** either the densest subgraph of H (this gives the lower bound on ∇_r) or the largest clique in H.
* **Hover** a vertex to link a branch set in G with its vertex in H.
* **Click** vertices of G to add or remove centres yourself. *Optimize harder* goes back to the automatic search.
* **Profile charts:** the best density ∇̃_r and the largest clique minor ω̃_r found for r = 0…6.

Families: subdivided cliques K_k^(s), grids, triangulated grids, random trees, random graphs of bounded
degree, and random graphs of high girth with growing degree.

### 2. Bounded expansion vs nowhere dense

Four classes, each a sequence of growing members, measured at r = 0…3:

| Class | Type | What the charts show |
| --- | --- | --- |
| Planar grids | bounded expansion | ∇̃_r levels off below 3 for every r |
| K_k with k subdivision vertices per edge | bounded expansion | for a fixed r, ∇̃_r peaks and then falls back; the bound f(r) grows with r |
| Girth ≥ maximum degree | nowhere dense, not bounded expansion | ∇̃_0 ≈ Δ/2 is unbounded, but clique minors at a fixed depth stop growing once girth > 6r+3 |
| K_k with 2 subdivision vertices per edge | somewhere dense | at r = 1 every K_k appears: ∇̃_1 = (k−1)/2 and ω̃_1 = k |

A summary chart plots all four against n (log scale) at a chosen radius.

## Definitions used

* **H is a depth-r minor of G** (H ≼_r G) if there are disjoint sets B_v ⊆ V(G), one for each v ∈ V(H),
  each inducing a connected subgraph of radius ≤ r, and for each edge uv ∈ E(H) some edge of G joins B_u and B_v.
* **Grad:** ∇_r(G) = max { |E(H)| / |V(H)| : H ≼_r G }.
* **Bounded expansion:** there is f with ∇_r(G) ≤ f(r) for all G in the class and all r.
* **Nowhere dense:** for every r there is t with K_t not a depth-r minor of any member.
  For subgraph-closed classes this is equivalent to ∇_r(G) ≤ |V(G)|^{o(1)}.

## How the numbers are computed

Computing ∇_r exactly is NP-hard, so every number on the page is a **lower bound** witnessed by an explicit minor
(`js/minor.js`):

1. **Branch sets.** Centres are chosen, then BFS balls grow from all of them at once, capped at radius r
   (a radius-capped Voronoi partition). Each cell is connected with radius ≤ r. Vertices reached by no ball stay as
   singletons.
2. **Density.** The densest subgraph of the contracted graph H is found with Greedy++ (iterated load-weighted
   peeling; Boob et al. 2020).
3. **Cliques.** Bron–Kerbosch with pivoting over a degeneracy order, with a step budget.
4. **Search.** Structured seeds come first: centres by degree or at random, kept pairwise ≥ s apart, for every
   s ≤ 2ρ+2 and every ρ ≤ r. A mutation-based local search on the centre list then runs until a time budget runs out
   or the search stalls.

Profiles are made monotone in r, because a depth-(r−1) minor is also a depth-r minor. The background
measurements run in Web Workers (`js/worker.js`).

## Project layout

```
index.html          page structure and text
css/style.css       styles (light and dark)
js/app.js           explorer: controls, state, stats, profile charts
js/classes.js       class comparison: definitions, cards, summary charts
js/worker.js        background measurements (profile, classes)
js/minor.js         depth-r minors, densest subgraph, max clique, search
js/generators.js    graph families and their explanations
js/graph.js         graph data structure, BFS, girth
js/layout.js        force-directed layout
js/render.js        canvas drawing of G and H
js/charts.js        small SVG line-chart component
js/math.js          KaTeX auto-render helper
tests/              node:test unit tests for the algorithms
```

## Reference

J. Nešetřil and P. Ossona de Mendez, *Sparsity: Graphs, Structures, and Algorithms*, Springer, 2012.
