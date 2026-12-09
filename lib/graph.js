// Lightweight force-directed node graph on <canvas>. No dependencies.
//
// const g = mountGraph(canvas, { nodes, links }, opts)   opts.autoFit: frame the graph while it settles
//   nodes: [{ id, label, color, hub?: bool, r?: number, data?: any }]
//   links: [{ source: id, target: id, weak?: bool }]
//   opts:  { pos?: {}, view?: {x,y,k}, selected?: id, onSelect(node|null), onOpen(node) }
//   returns { setData(data), zoom(factor), fit(), select(id), destroy() }
//
// Pass the same `pos` / `view` objects on remount to keep the layout stable.

const BG = "#090b10";
const RM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function mountGraph(canvas, data, o = {}) {
  const ctx = canvas.getContext("2d");
  const pos = o.pos || {};
  const view = o.view || { x: 0, y: 0, k: 1 };
  let nodes = [], links = [], byId = {}, adj = {};
  let alpha = 1, hover = null, sel = o.selected || null, drag = null, pan = null, down = null;
  let W = 0, H = 0, dpr = 1, raf = 0, dirty = true, dead = false, follow = !!o.autoFit;
  const takeOver = () => { follow = false; fitting = 0; };

  function setData(d) {
    const fresh = [];
    nodes = d.nodes.map((n) => {
      const p = pos[n.id];
      const node = { ...n, x: p ? p.x : 0, y: p ? p.y : 0, vx: 0, vy: 0, deg: 0 };
      if (!p) fresh.push(node);
      return node;
    });
    byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
    links = d.links.filter((l) => byId[l.source] && byId[l.target])
      .map((l) => ({ ...l, s: byId[l.source], t: byId[l.target] }));
    adj = {};
    for (const n of nodes) adj[n.id] = new Set([n.id]);
    for (const l of links) { adj[l.s.id].add(l.t.id); adj[l.t.id].add(l.s.id); l.s.deg++; l.t.deg++; }
    for (const n of nodes) n.r = n.r || (n.hub ? 7 + Math.sqrt(n.deg) * 2.6 : 5);
    // place new nodes near an already-placed neighbour, or in a small cluster (they "bloom" outward)
    for (const n of fresh) {
      const nb = [...adj[n.id]].map((id) => byId[id]).find((m) => m !== n && pos[m.id]);
      const a = Math.random() * Math.PI * 2, d0 = nb ? 30 : 20 + Math.random() * 40;
      n.x = (nb ? nb.x : 0) + Math.cos(a) * d0;
      n.y = (nb ? nb.y : 0) + Math.sin(a) * d0;
    }
    for (const n of nodes) pos[n.id] = n;
    if (sel && !byId[sel]) sel = null;
    alpha = fresh.length ? Math.max(alpha, fresh.length === nodes.length ? 1 : 0.5) : Math.max(alpha, 0.08);
    if (RM) { for (let i = 0; i < 300 && alpha > 0.005; i++) tick(); }
    dirty = true;
  }

  function tick() {
    const n = nodes.length;
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
        const d = Math.sqrt(d2), f = (2600 * alpha) / Math.max(d2, 64);
        const fx = (dx / d) * f, fy = (dy / d) * f;
        a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
      }
    }
    for (const l of links) {
      const a = l.s, b = l.t, dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const L = l.weak ? 110 : a.hub && b.hub ? 140 : 75, k = (l.weak ? 0.015 : 0.06) * alpha;
      const f = ((d - L) / d) * k;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    }
    for (const p of nodes) {
      p.vx -= p.x * 0.004 * alpha; p.vy -= p.y * 0.004 * alpha;
      if (p === drag) { p.vx = p.vy = 0; continue; }
      p.vx *= 0.6; p.vy *= 0.6; p.x += p.vx; p.y += p.vy;
    }
    alpha *= 0.985;
  }

  const sx = (x) => x * view.k + view.x + W / 2;
  const sy = (y) => y * view.k + view.y + H / 2;
  const wx = (x) => (x - W / 2 - view.x) / view.k;
  const wy = (y) => (y - H / 2 - view.y) / view.k;
  const rad = (n) => n.r * Math.min(Math.max(view.k, 0.6), 2.2);

  function rgba(hex, a) {
    const h = hex.replace("#", ""), v = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
    return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    // faint dot grid that moves with the view
    const g = 28 * view.k;
    if (g > 10) {
      ctx.fillStyle = "rgba(255,255,255,.045)";
      const ox = ((view.x + W / 2) % g + g) % g, oy = ((view.y + H / 2) % g + g) % g;
      for (let x = ox; x < W; x += g) for (let y = oy; y < H; y += g) ctx.fillRect(x, y, 1.2, 1.2);
    }
    const f = hover || sel, near = f ? adj[f] : null;
    // edges
    for (const l of links) {
      const on = near && (l.s.id === f || l.t.id === f);
      ctx.strokeStyle = on ? rgba((byId[f].hub ? byId[f] : l.s.id === f ? l.t : l.s).color, 0.85)
        : near ? "rgba(255,255,255,.035)" : l.weak ? "rgba(255,255,255,.07)" : "rgba(255,255,255,.14)";
      ctx.lineWidth = on ? 1.6 : 1;
      ctx.setLineDash(l.weak ? [3, 4] : []);
      ctx.beginPath(); ctx.moveTo(sx(l.s.x), sy(l.s.y)); ctx.lineTo(sx(l.t.x), sy(l.t.y)); ctx.stroke();
    }
    ctx.setLineDash([]);
    // nodes
    for (const n of nodes) {
      const x = sx(n.x), y = sy(n.y), r = rad(n), dim = near && !near.has(n.id);
      if (x < -40 || y < -40 || x > W + 40 || y > H + 40) continue;
      ctx.globalAlpha = dim ? 0.18 : 1;
      if (n.hub || n.id === f) {
        const gr = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.6);
        gr.addColorStop(0, rgba(n.color, n.id === f ? 0.45 : 0.22)); gr.addColorStop(1, rgba(n.color, 0));
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, 7); ctx.fill();
      }
      ctx.fillStyle = n.hub ? BG : n.color;
      ctx.strokeStyle = n.color; ctx.lineWidth = n.hub ? 2 : 0;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      if (n.hub) { ctx.stroke(); ctx.fillStyle = n.color; ctx.beginPath(); ctx.arc(x, y, r * 0.38, 0, 7); ctx.fill(); }
      if (n.id === sel) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 7); ctx.stroke(); }
    }
    // labels on top, in screen space so they stay crisp at any zoom
    ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.lineJoin = "round";
    // priority: focused node, its neighbours, then hubs by size, then the rest.
    // A label is skipped if it would overlap one already drawn, so text never piles up.
    const pri = (n) => (n.id === f ? 1e6 : near && near.has(n.id) ? 1e5 : 0) + (n.hub ? 1e3 + n.deg : 0);
    const cand = nodes.filter((n) => (n.hub || n.id === f || (near && near.has(n.id)) || view.k > 1.5) && !(near && !near.has(n.id)))
      .sort((a, b) => pri(b) - pri(a));
    const placed = [];
    for (const n of cand) {
      const x = sx(n.x), y = sy(n.y) + rad(n) + 5, t = n.label.length > 32 ? n.label.slice(0, 31) + "…" : n.label;
      ctx.font = `${n.hub || n.id === f ? 600 : 500} ${n.hub ? 12 : 11}px Inter, system-ui, sans-serif`;
      const w = ctx.measureText(t).width, box = [x - w / 2 - 2, y - 1, x + w / 2 + 2, y + 15];
      if (n.id !== f && placed.some((p) => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])) continue;
      placed.push(box);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = BG; ctx.lineWidth = 4; ctx.strokeText(t, x, y);
      ctx.fillStyle = n.hub ? n.color : n.id === f ? "#fff" : "rgba(236,236,241,.8)";
      ctx.fillText(t, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function loop() {
    if (dead || !canvas.isConnected) return destroy();
    if (alpha > 0.005 && !RM) { tick(); dirty = true; }
    // autoFit: the camera follows the layout while it blooms, until the person takes over
    if (follow) { if (alpha > 0.02 && !RM) stepFit(); else { follow = false; fitting = RM ? 1 : 24; } }
    if (fitting > 0) { fitting--; if (RM) { const t = fitTarget(); Object.assign(view, t); dirty = true; } else stepFit(); }
    if (dirty) { draw(); dirty = false; }
    raf = requestAnimationFrame(loop);
  }

  function resize() {
    dpr = window.devicePixelRatio || 1;
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    dirty = true;
  }

  function hit(mx, my) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i], dx = sx(n.x) - mx, dy = sy(n.y) - my, r = rad(n) + 5;
      if (dx * dx + dy * dy < r * r) return n;
    }
    return null;
  }
  const pt = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };

  function onDown(e) {
    takeOver();
    const [mx, my] = pt(e), n = hit(mx, my);
    canvas.setPointerCapture(e.pointerId);
    down = { mx, my, n, moved: false };
    if (n) drag = n; else pan = { x: view.x - mx, y: view.y - my };
  }
  function onMove(e) {
    const [mx, my] = pt(e);
    if (down && Math.hypot(mx - down.mx, my - down.my) > 4) down.moved = true;
    if (drag && down.moved) { drag.x = wx(mx); drag.y = wy(my); alpha = Math.max(alpha, 0.25); dirty = true; }
    else if (pan) { view.x = pan.x + mx; view.y = pan.y + my; dirty = true; }
    else {
      const n = hit(mx, my), id = n ? n.id : null;
      if (id !== hover) { hover = id; dirty = true; canvas.style.cursor = n ? "pointer" : "grab"; }
    }
  }
  function onUp() {
    if (down && !down.moved) {
      sel = down.n && down.n.id !== sel ? down.n.id : null;
      o.onSelect && o.onSelect(sel ? byId[sel] : null);
      dirty = true;
    }
    drag = pan = down = null;
  }
  function onLeave() { if (hover) { hover = null; dirty = true; } }
  function onWheel(e) {
    takeOver();
    e.preventDefault();
    const [mx, my] = pt(e);
    zoomAt(Math.exp(-e.deltaY * 0.0015), mx, my);
  }
  function onDbl(e) { const [mx, my] = pt(e), n = hit(mx, my); if (n && o.onOpen) o.onOpen(n); }

  function zoomAt(f, mx = W / 2, my = H / 2) {
    const k = Math.min(4, Math.max(0.3, view.k * f)), x = wx(mx), y = wy(my);
    view.k = k; view.x = mx - W / 2 - x * k; view.y = my - H / 2 - y * k; dirty = true;
  }
  function fitTarget() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of nodes) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y); }
    const k = Math.min(2, Math.max(0.3, Math.min((W - 140) / (x1 - x0 || 1), (H - 120) / (y1 - y0 || 1))));
    return { k, x: -((x0 + x1) / 2) * k, y: -((y0 + y1) / 2) * k - 10 };
  }
  // ease the view toward the fitted framing over a few frames
  let fitting = 0;
  function fit() { if (nodes.length) { fitting = 24; dirty = true; } }
  function stepFit() {
    const t = fitTarget(), e = 0.18;
    view.k += (t.k - view.k) * e; view.x += (t.x - view.x) * e; view.y += (t.y - view.y) * e;
    dirty = true;
  }

  const ro = new ResizeObserver(resize);
  function destroy() {
    dead = true; cancelAnimationFrame(raf); ro.disconnect();
    canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerup", onUp); canvas.removeEventListener("pointerleave", onLeave);
    canvas.removeEventListener("wheel", onWheel); canvas.removeEventListener("dblclick", onDbl);
  }

  canvas.style.touchAction = "none"; canvas.style.cursor = "grab";
  canvas.addEventListener("pointerdown", onDown); canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp); canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false }); canvas.addEventListener("dblclick", onDbl);
  ro.observe(canvas); resize(); setData(data);
  raf = requestAnimationFrame(loop);

  return {
    setData, fit, destroy,
    zoom: (f) => { takeOver(); zoomAt(f); },
    select: (id) => { sel = id; dirty = true; },
  };
}
