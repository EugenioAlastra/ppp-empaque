/* =====================================================================
   MÓDULO 10 · EDITOR DE LAYOUT INDUSTRIAL 2D (pestaña Planta)
   Mover, girar, redimensionar, sectores/pasillos, flujos con recorrido
   editable, dependencias, capas analíticas, zoom/pan, deshacer/rehacer.
   ===================================================================== */
const Layout = (() => {
  const esc = U.esc, fmt = U.fmt, isN = U.isNum, ic = U.icon;
  const st = UI.st;
  const V = () => (st.lay = st.lay || { x: -20, y: -20, k: 1, w: 900, h: 620, locked: false, layer: 'fisico', hidden: {} });
  const undo = [], redo = [];
  let drag = null; const pointers = new Map();

  /* ---------- Geometría ---------- */
  function center(L) { return { x: L.x + L.w / 2, y: L.y + L.h / 2 }; }
  function rotPt(p, c, deg) { const r = deg * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r); const dx = p.x - c.x, dy = p.y - c.y; return { x: c.x + dx * cs - dy * sn, y: c.y + dx * sn + dy * cs }; }
  function snap(v) { const g = S.settings.gridSize || 10; return S.settings.snap ? Math.round(v / g) * g : Math.round(v); }
  function elOf(kind, id) { return kind === 'machine' ? Entities.machine(id) : kind === 'line' ? Entities.line(id) : kind === 'sector' ? U.byId(S.sectors, id) : kind === 'flow' ? U.byId(S.flows, id) : null; }
  function layOf(kind, id) { const e = elOf(kind, id); return e ? (kind === 'sector' ? e : e.layout) : null; }
  function endpoint(ref) { const L = ref && layOf(ref.type, ref.id); return L ? center(L) : null; }
  function bounds() {
    const items = S.machines.map((m) => m.layout).concat(S.lines.map((l) => l.layout), S.sectors);
    if (!items.length) return { x: 0, y: 0, w: 800, h: 600 };
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    items.forEach((L) => { const c = center(L); const r = Math.hypot(L.w, L.h) / 2; x1 = Math.min(x1, c.x - r); y1 = Math.min(y1, c.y - r); x2 = Math.max(x2, c.x + r); y2 = Math.max(y2, c.y + r); });
    S.flows.forEach((f) => (f.waypoints || []).forEach((p) => { x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y); x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y); }));
    return { x: x1 - 30, y: y1 - 30, w: x2 - x1 + 60, h: y2 - y1 + 60 };
  }

  /* ---------- Capas analíticas ---------- */
  function layerValues() {
    const layer = V().layer; const out = {};
    if (layer === 'fisico') return { out, label: '', unit: '' };
    Entities.machinesSorted().forEach((m) => {
      const ps = Entities.activeProblems().filter((p) => p.machineId === m.id);
      let v = null;
      if (layer === 'perdidas') { const ag = Calc.aggregate(ps, UI.fPeriods()); v = ag.mode === 'common' ? ag.A : (ps.some((p) => isN(p.fy26)) ? U.sum(ps, (p) => Calc.baseWeekly(p.fy26, S.settings.weeksPerYear)) : null); out[m.id] = { v, txt: isN(v) ? fmt(v, 1) + ' min/sem' + (ag.mode === 'common' ? ' FY27' : ' FY26') : 'sin datos' }; return; }
      if (layer === 'criticidad') { const sc = ps.map((p) => Score.of(p).score).filter(isN); v = sc.length ? Math.max(...sc) : null; out[m.id] = { v, txt: isN(v) ? 'Score máx. ' + fmt(v, 0) : 'sin evaluar' }; return; }
      if (layer === 'reduccion') { const ag = Calc.aggregate(ps, UI.fPeriods()); v = ag.red && isN(ag.red.pct) ? ag.red.pct : null; out[m.id] = { v, txt: isN(v) ? (v >= 0 ? '▼ ' : '▲ ') + U.fmtPct(v) : 'sin datos' }; return; }
      if (layer === 'problemas') { v = ps.length; out[m.id] = { v, txt: v + ' problema(s)' }; return; }
      if (layer === 'soluciones') { const sols = S.solutions.filter((s) => ps.some((p) => p.id === s.problemId)); v = sols.length ? sols.filter((s) => s.execStatus === 'implementada').length / sols.length * 100 : null; out[m.id] = { v, txt: isN(v) ? fmt(v, 0) + ' % implementadas (' + sols.length + ')' : 'sin soluciones' }; }
    });
    const labels = { perdidas: ['Minutos de pérdida', 'min/sem'], criticidad: ['Criticidad (Score máx.)', '0–100'], reduccion: ['Reducción lograda', '%'], problemas: ['Problemas activos', 'cantidad'], soluciones: ['Avance de soluciones', '% implementadas'] }[layer];
    return { out, label: labels[0], unit: labels[1], layer };
  }
  function layerColor(layer, v, vals) {
    if (!isN(v)) return '#5B6B7E';
    if (layer === 'reduccion') return v > 0 ? CFG.SEM.better : v < 0 ? CFG.SEM.worse : CFG.SEM.stable;
    const max = Math.max(1e-9, ...vals.filter(isN));
    const t = layer === 'soluciones' ? v / 100 : v / max;
    return layer === 'soluciones' ? U.mix('#5B6B7E', CFG.SEM.better, t) : U.mix('#E5BD40', '#E36D78', t);
  }

  /* ---------- Dibujo SVG ---------- */
  function machineShape(m, sel, lv, layer, vals, depHl) {
    const L = m.layout, c = center(L);
    const lc = lv ? layerColor(layer, lv.v, vals) : null;
    let s = '<g class="lay-el' + (sel ? ' sel' : '') + '" data-el="machine:' + m.id + '" transform="translate(' + c.x + ' ' + c.y + ') rotate(' + (L.rot || 0) + ')" tabindex="0" role="button" aria-label="' + esc(m.name) + '">';
    s += '<rect x="' + (-L.w / 2) + '" y="' + (-L.h / 2) + '" width="' + L.w + '" height="' + L.h + '" rx="8" fill="' + U.mix('#0A1A2C', m.color, 0.12) + '" stroke="' + m.color + '" stroke-width="' + (sel ? 2.6 : 1.6) + '"/>';
    if (lc) s += '<rect x="' + (-L.w / 2 - 5) + '" y="' + (-L.h / 2 - 5) + '" width="' + (L.w + 10) + '" height="' + (L.h + 10) + '" rx="11" fill="none" stroke="' + lc + '" stroke-width="3" stroke-dasharray="7 4"/>';
    if (depHl) s += '<rect x="' + (-L.w / 2 - 9) + '" y="' + (-L.h / 2 - 9) + '" width="' + (L.w + 18) + '" height="' + (L.h + 18) + '" rx="13" fill="none" stroke="#F1C51B" stroke-width="2" stroke-dasharray="3 3"/>';
    // Detalles geométricos genéricos: barra de cabecera, tablero, rieles.
    s += '<rect x="' + (-L.w / 2 + 6) + '" y="' + (-L.h / 2 + 6) + '" width="' + (L.w - 12) + '" height="22" rx="4" fill="' + U.mix('#0E2034', m.color, 0.28) + '"/>';
    s += '<rect x="' + (L.w / 2 - 26) + '" y="' + (-L.h / 2 + 10) + '" width="14" height="14" rx="2" fill="none" stroke="' + m.color + '" stroke-opacity=".7"/>';
    s += '<line x1="' + (-L.w / 2 + 8) + '" x2="' + (L.w / 2 - 8) + '" y1="' + (L.h / 2 - 10) + '" y2="' + (L.h / 2 - 10) + '" stroke="' + m.color + '" stroke-opacity=".35" stroke-dasharray="2 4"/>';
    s += '<text class="lay-t" x="' + (-L.w / 2 + 12) + '" y="' + (-L.h / 2 + 21) + '">' + esc(m.name) + '</text>';
    if (lv) s += '<text class="lay-v" x="0" y="' + (L.h / 2 + 18) + '" text-anchor="middle" fill="' + lc + '">' + esc(lv.txt) + '</text>';
    if (sel && !V().locked) s += handles(L);
    return s + '</g>';
  }
  function lineShape(l, sel, depHl) {
    const L = l.layout, c = center(L); const m = Entities.machine(l.machineId); const col = m ? m.color : '#93A8BD';
    let s = '<g class="lay-el line' + (sel ? ' sel' : '') + '" data-el="line:' + l.id + '" transform="translate(' + c.x + ' ' + c.y + ') rotate(' + (L.rot || 0) + ')" tabindex="0" role="button" aria-label="' + esc(Entities.lineName(l.id)) + '">';
    s += '<rect x="' + (-L.w / 2) + '" y="' + (-L.h / 2) + '" width="' + L.w + '" height="' + L.h + '" rx="4" fill="' + U.mix('#0B1B2E', col, 0.2) + '" stroke="' + col + '" stroke-width="' + (sel ? 2.4 : 1.2) + '"/>';
    if (depHl) s += '<rect x="' + (-L.w / 2 - 6) + '" y="' + (-L.h / 2 - 6) + '" width="' + (L.w + 12) + '" height="' + (L.h + 12) + '" rx="6" fill="none" stroke="#F1C51B" stroke-width="2" stroke-dasharray="3 3"/>';
    // Rodillos de transportador genéricos.
    const n = Math.max(2, Math.floor((L.h - 34) / 12));
    for (let i = 0; i < n; i++) { const y = -L.h / 2 + 8 + i * ((L.h - 34) / n); s += '<line x1="' + (-L.w / 2 + 6) + '" x2="' + (L.w / 2 - 6) + '" y1="' + y + '" y2="' + y + '" stroke="' + col + '" stroke-opacity=".35"/>'; }
    s += '<rect x="' + (-L.w / 2 + 5) + '" y="' + (-L.h / 2 + 5) + '" width="' + (L.w - 10) + '" height="10" rx="2" fill="' + col + '" fill-opacity=".55"/>';
    s += '<text class="lay-l" x="0" y="' + (L.h / 2 - 8) + '" text-anchor="middle">' + esc(l.name) + '</text>';
    if (sel && !V().locked) s += handles(L);
    return s + '</g>';
  }
  function sectorShape(x, sel) {
    const c = center(x); const aisle = x.kind === 'pasillo';
    let s = '<g class="lay-el sector' + (sel ? ' sel' : '') + '" data-el="sector:' + x.id + '" transform="translate(' + c.x + ' ' + c.y + ') rotate(' + (x.rot || 0) + ')" tabindex="0" role="button" aria-label="' + esc(x.name) + '">';
    s += '<rect x="' + (-x.w / 2) + '" y="' + (-x.h / 2) + '" width="' + x.w + '" height="' + x.h + '" rx="' + (aisle ? 2 : 10) + '" fill="' + (aisle ? 'url(#hatch)' : 'rgba(118,198,250,.035)') + '" stroke="' + (aisle ? '#3E5872' : '#2E5C86') + '" stroke-dasharray="' + (aisle ? '0' : '8 5') + '" stroke-width="' + (sel ? 2 : 1.2) + '"/>';
    s += '<text class="lay-s" x="' + (-x.w / 2 + 8) + '" y="' + (-x.h / 2 + 16) + '">' + esc(x.name) + '</text>';
    if (sel && !V().locked) s += handles(x);
    return s + '</g>';
  }
  function handles(L) {
    return '<circle class="h-rot" data-h="rotate" cx="0" cy="' + (-L.h / 2 - 22) + '" r="7"/><line x1="0" x2="0" y1="' + (-L.h / 2) + '" y2="' + (-L.h / 2 - 15) + '" stroke="#76C6FA" stroke-width="1"/>' +
      '<rect class="h-res" data-h="resize" x="' + (L.w / 2 - 7) + '" y="' + (L.h / 2 - 7) + '" width="14" height="14" rx="3"/>';
  }
  /** Recorta el extremo de un segmento al borde del equipo para que la flecha quede visible. */
  function clipTo(ref, center, from) {
    const L = layOf(ref.type, ref.id); if (!L) return center;
    const dx = center.x - from.x, dy = center.y - from.y; if (!dx && !dy) return center;
    const r = ((L.rot || 0) % 180 + 180) % 180; const swap = r > 45 && r < 135;
    const hw = (swap ? L.h : L.w) / 2 + 3, hh = (swap ? L.w : L.h) / 2 + 3;
    const s = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
    return s >= 1 ? center : { x: center.x - dx * s, y: center.y - dy * s };
  }
  function flowPath(f) {
    const a = endpoint(f.from), b = endpoint(f.to); if (!a || !b) return null;
    const wp = f.waypoints || [];
    const a2 = clipTo(f.from, a, wp[0] || b), b2 = clipTo(f.to, b, wp[wp.length - 1] || a);
    return [a2].concat(wp, [b2]);
  }
  function flowShape(f, sel) {
    const pts = flowPath(f); if (!pts) return '';
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('');
    const mid = pts[Math.floor((pts.length - 1) / 2)], mid2 = pts[Math.floor((pts.length - 1) / 2) + 1];
    const mx = (mid.x + mid2.x) / 2, my = (mid.y + mid2.y) / 2;
    let s = '<g class="lay-flow' + (sel ? ' sel' : '') + '" data-el="flow:' + f.id + '" tabindex="0" role="button" aria-label="Flujo ' + esc(f.name) + '">';
    s += '<path d="' + d + '" fill="none" stroke="transparent" stroke-width="14"/>';
    s += '<path d="' + d + '" fill="none" stroke="' + f.color + '" stroke-width="' + (sel ? 3.4 : 2.4) + '" stroke-dasharray="' + (f.kind === 'insumo' ? '7 4' : f.kind === 'otro' ? '2 4' : '0') + '" marker-end="url(#arr_' + f.id + ')" stroke-linejoin="round"/>';
    s += '<text class="lay-f" x="' + mx + '" y="' + (my - 6) + '" text-anchor="middle" fill="' + f.color + '">' + esc(f.name) + '</text>';
    if (sel && !V().locked) (f.waypoints || []).forEach((p, i) => { s += '<circle class="h-wp" data-wp="' + f.id + ':' + i + '" cx="' + p.x + '" cy="' + p.y + '" r="7"/>'; });
    return s + '</g>';
  }
  function content(o = {}) {
    const sel = o.static ? null : st.sel.planta;
    const hidden = V().hidden || {};
    const lv = o.static && !o.layer ? { out: {} } : layerValues();
    const vals = Object.values(lv.out).map((x) => x.v);
    const affected = new Set();
    if (sel && (sel.kind === 'machine' || sel.kind === 'line')) S.deps.filter((d) => d.fromId === sel.id).forEach((d) => affected.add(d.toId));
    let s = '<defs><pattern id="grid" width="' + (S.settings.gridSize || 10) * 2 + '" height="' + (S.settings.gridSize || 10) * 2 + '" patternUnits="userSpaceOnUse"><path d="M ' + (S.settings.gridSize || 10) * 2 + ' 0 L 0 0 0 ' + (S.settings.gridSize || 10) * 2 + '" fill="none" stroke="rgba(118,198,250,.07)" stroke-width="1"/></pattern>' +
      '<pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="rgba(147,168,189,.18)" stroke-width="3"/></pattern>' +
      S.flows.map((f) => '<marker id="arr_' + f.id + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="' + f.color + '"/></marker>').join('') + '</defs>';
    if (!o.static) s += '<rect class="lay-bg" x="-5000" y="-5000" width="10000" height="10000" fill="url(#grid)"/>';
    S.sectors.forEach((x) => { s += sectorShape(x, sel && sel.kind === 'sector' && sel.id === x.id); });
    Entities.machinesSorted().forEach((m) => { s += machineShape(m, sel && sel.kind === 'machine' && sel.id === m.id, lv.out[m.id], lv.layer, vals, affected.has(m.id)); });
    S.lines.forEach((l) => { s += lineShape(l, sel && sel.kind === 'line' && sel.id === l.id, affected.has(l.id)); });
    S.flows.forEach((f) => { if (!hidden[f.id]) s += flowShape(f, sel && sel.kind === 'flow' && sel.id === f.id); });
    return s;
  }
  /** SVG estático para informes (sin controles), ajustado al contenido. */
  function staticSvg() {
    const b = bounds();
    const legend = S.flows.length ? '<div class="legend">' + S.flows.map((f) => '<span class="lg"><i style="background:' + f.color + '"></i>' + esc(f.name) + ' (' + esc(UI.nameOf(CFG.FLOW_KINDS, f.kind)) + ')</span>').join('') + '</div>' : '';
    const mlg = '<div class="legend">' + Entities.machinesSorted().map((m) => '<span class="lg"><i style="background:' + m.color + '"></i>' + esc(m.name) + '</span>').join('') + '</div>';
    return mlg + legend + '<svg class="chart layout-static" viewBox="' + b.x + ' ' + b.y + ' ' + b.w + ' ' + b.h + '" width="100%" role="img" aria-label="Layout de planta">' + content({ static: true }) + '</svg>';
  }

  /* ---------- Vista de la pestaña ---------- */
  function view() {
    const v = V(); const sel = st.sel.planta;
    const lv = layerValues();
    const tb = '<div class="lay-tb">' +
      '<label class="inline">Capa <select data-chg="layLayer">' + UI.opts([{ id: 'fisico', name: 'Distribución física' }, { id: 'perdidas', name: 'Minutos de pérdida' }, { id: 'criticidad', name: 'Criticidad' }, { id: 'reduccion', name: 'Reducción lograda' }, { id: 'problemas', name: 'Problemas' }, { id: 'soluciones', name: 'Avance de soluciones' }], v.layer) + '</select></label>' +
      UI.btn(v.locked ? 'Edición bloqueada' : 'Edición activa', 'layLock', { icon: v.locked ? 'lock' : 'unlock', cls: 'sm ' + (v.locked ? 'ghost' : 'on') }) +
      UI.iconBtn('undo', 'layUndo', 'Deshacer (Ctrl+Z)', null, undo.length ? '' : 'dim') + UI.iconBtn('redo', 'layRedo', 'Rehacer (Ctrl+Y)', null, redo.length ? '' : 'dim') +
      UI.iconBtn('zoomIn', 'layZoom', 'Acercar', { d: 1.2 }) + UI.iconBtn('zoomOut', 'layZoom', 'Alejar', { d: 1 / 1.2 }) + UI.iconBtn('fit', 'layFit', 'Ajustar a pantalla') +
      '<label class="chk sm"><input type="checkbox" data-act="laySnap"' + (S.settings.snap ? ' checked' : '') + '><span>Cuadrícula</span></label>' +
      (v.locked ? '' : UI.btn('Sector', 'layAddSector', { icon: 'plus', cls: 'sm ghost', data: { k: 'sector' } }) + UI.btn('Pasillo', 'layAddSector', { icon: 'plus', cls: 'sm ghost', data: { k: 'pasillo' } }) + UI.btn('Flujo', 'layAddFlow', { icon: 'flow', cls: 'sm ghost' }) + UI.btn('Línea', 'layAddLine', { icon: 'plus', cls: 'sm ghost' }) + UI.btn('Máquina', 'layAddMachine', { icon: 'plus', cls: 'sm ghost' })) +
      (sel && !v.locked && sel.kind !== 'flow' ? UI.iconBtn('rotate', 'layRotate', 'Girar 15° (R)', { d: 15 }) + UI.iconBtn('restore', 'layRotate', 'Girar −15° (Shift+R)', { d: -15 }) : '') + '</div>';
    const flowLg = S.flows.length ? '<div class="legend flows">' + S.flows.map((f) => '<label class="lg chk"><input type="checkbox" data-act="layFlowVis" data-id="' + f.id + '"' + (v.hidden[f.id] ? '' : ' checked') + '><i style="background:' + f.color + '"></i>' + esc(f.name) + ' <em>' + esc(UI.nameOf(CFG.FLOW_KINDS, f.kind)) + ' · ' + esc(endName(f.from)) + ' → ' + esc(endName(f.to)) + '</em></label>').join('') + '</div>' : '';
    const layerLg = lv.layer ? '<div class="legend"><span class="lg"><strong>' + esc(lv.label) + '</strong> (' + esc(lv.unit) + '):</span>' + (lv.layer === 'reduccion' ? '<span class="lg"><i style="background:' + CFG.SEM.better + '"></i>▼ mejora</span><span class="lg"><i style="background:' + CFG.SEM.worse + '"></i>▲ deterioro</span><span class="lg"><i style="background:' + CFG.SEM.stable + '"></i>■ estable</span>' : '<span class="lg"><i style="background:' + (lv.layer === 'soluciones' ? '#5B6B7E' : '#E5BD40') + '"></i>menor</span><span class="lg"><i style="background:' + (lv.layer === 'soluciones' ? CFG.SEM.better : '#E36D78') + '"></i>mayor</span>') + '<span class="lg"><i style="background:#5B6B7E"></i>sin datos</span><span class="muted small">El borde punteado indica la capa; el color sólido identifica la máquina.</span></div>' : '';
    return '<div class="page-h"><div><h1>Planta</h1><p>Layout técnico 2D genérico · no representa el plano real</p></div></div>' + tb + flowLg + layerLg +
      '<div class="lay-wrap"><div class="lay-canvas"><svg id="lay" tabindex="0" aria-label="Lienzo del layout. Flechas mueven el elemento seleccionado; R gira; Supr elimina sectores o flujos; + y − aplican zoom." viewBox="' + v.x + ' ' + v.y + ' ' + (v.w / v.k) + ' ' + (v.h / v.k) + '" preserveAspectRatio="xMidYMid meet">' + content() + '</svg>' +
      '<div class="lay-hint">' + (v.locked ? 'Edición bloqueada: seleccione para consultar.' : 'Arrastre para mover · ◯ girar · ▢ redimensionar · fondo: desplazar · rueda/pellizco: zoom') + '</div></div>' +
      '<aside class="lay-side">' + side() + '</aside></div>';
  }
  function endName(ref) { if (!ref) return '—'; const e = elOf(ref.type, ref.id); if (!e) return '—'; return ref.type === 'line' ? Entities.lineName(e.id) : e.name; }
  function endOptions() {
    return Entities.machinesSorted().map((m) => ({ id: 'machine|' + m.id, name: m.name })).concat(S.lines.map((l) => ({ id: 'line|' + l.id, name: Entities.lineName(l.id) })), S.sectors.map((x) => ({ id: 'sector|' + x.id, name: (x.kind === 'pasillo' ? 'Pasillo · ' : 'Sector · ') + x.name })));
  }

  /* ---------- Ficha lateral ---------- */
  function depsBlock(id) {
    const targets = S.machines.filter((m) => m.id !== id).map((m) => ({ id: m.id, name: m.name })).concat(S.lines.filter((l) => l.id !== id && l.machineId !== id).map((l) => ({ id: l.id, name: Entities.lineName(l.id) })));
    const outD = S.deps.filter((d) => d.fromId === id), inD = S.deps.filter((d) => d.toId === id);
    const nm = (x) => { const m = Entities.machine(x); return m ? m.name : Entities.lineName(x); };
    const eff = S.events.filter((e) => e.cause === id);
    return '<details' + (outD.length ? ' open' : '') + '><summary>Dependencias</summary><p class="muted small">Una parada aquí podría afectar a (configurado, teórico):</p><div class="fopts scroll">' + targets.map((t) => '<label class="chk"><input type="checkbox" data-act="layDep" data-from="' + id + '" data-to="' + t.id + '"' + (outD.some((d) => d.toId === t.id) ? ' checked' : '') + '><span>' + esc(t.name) + '</span></label>').join('') + '</div>' +
      (inD.length ? '<p class="small">Podría verse afectado por: ' + inD.map((d) => esc(nm(d.fromId))).join(', ') + '</p>' : '') +
      '<p class="small"><strong>Efectos registrados:</strong> ' + (eff.length ? eff.length + ' evento(s) originados aquí · ' + fmt(U.sum(eff, (e) => e.minutes), 0) + ' min en ' + Array.from(new Set(eff.map((e) => Entities.machine(e.machineId).name))).join(', ') : 'ninguno') + '</p><p class="note">Una conexión física no implica dependencia operativa. Las dependencias teóricas no suman pérdidas.</p></details>';
  }
  function miniPareto(items, unit) {
    const par = Calc.pareto(items);
    if (!par.items.length || par.total <= 0) return '<p class="muted small">Sin pérdidas cargadas.</p>';
    return Chart.hrows(par.items.slice(0, 8).map((x) => ({ label: x.label, nav: 'problem:' + x.id, faded: !x.inGroup, segments: [{ value: x.value, color: x.color, tip: x.label + ': ' + fmt(x.value, 1) + ' ' + unit + ' (' + fmt(x.pct, 0) + ' %)' }] })), { width: 320, labelW: 120, rowH: 24, unit, valueLabel: (r, v) => fmt(v, 0) });
  }
  function side() {
    const sel = st.sel.planta;
    if (!sel) return '<div class="side-empty">' + ic('plant') + '<p>Seleccione una máquina, línea, sector o flujo para ver su ficha.</p><ul class="lst small">' + Entities.machinesSorted().map((m) => '<li><button type="button" class="lst-i" data-act="laySelect" data-kind="machine" data-id="' + m.id + '">' + UI.dot(m.color) + '<span class="lst-t">' + esc(m.name) + '<em>' + Entities.linesOf(m.id).length + ' líneas</em></span></button></li>').join('') + '</ul></div>';
    const e = elOf(sel.kind, sel.id); if (!e) { st.sel.planta = null; return ''; }
    if (sel.kind === 'machine') {
      const m = e; const ps = Entities.activeProblems().filter((p) => p.machineId === m.id);
      const ag = Calc.aggregate(ps, UI.fPeriods());
      const fev = Calc.events({ machineId: m.id });
      const sc = ps.map((p) => ({ p, s: Score.of(p).score })).filter((x) => isN(x.s)).sort((a, b) => b.s - a.s);
      const sols = S.solutions.filter((s) => ps.some((p) => p.id === s.problemId));
      const ser = Charts.machinePeriodSeries(m, Calc.periods(UI.fPeriods()), ps);
      const trend = ser.some((x) => isN(x.a)) ? Chart.lines(Calc.periods(UI.fPeriods()).map((p) => p.name || U.fmtDate(p.from)), [{ label: 'FY27', color: m.color, values: ser.map((x) => x.a) }, { label: 'FY26', color: m.color, dash: true, values: ser.map((x) => x.b) }], { width: 320, height: 160, unit: 'min/sem' }) : '<p class="muted small">Sin registros FY27.</p>';
      const hist = ps.flatMap((p) => p.statusHistory.slice(1).map((h) => ({ p, h }))).sort((a, b) => b.h.date - a.h.date).slice(0, 6);
      return '<div class="side-h" style="--mc:' + m.color + '">' + UI.dot(m.color) + UI.field('', 'machine:' + m.id + ':name', m.name, 'text', { bare: true, aria: 'Nombre de la máquina' }) + '</div>' +
        UI.field('Descripción', 'machine:' + m.id + ':desc', m.desc, 'text', { ph: 'opcional' }) +
        '<div class="mini-grid"><div class="mini"><span>FY26</span><strong>' + (ps.some((p) => isN(p.fy26)) ? fmt(U.sum(ps, (p) => p.fy26), 0) : '—') + '</strong><em>min/año</em></div><div class="mini"><span>FY27</span><strong>' + (ag.mode === 'common' ? fmt(ag.A, 1) : '—') + '</strong><em>min/sem</em></div><div class="mini"><span>Reducción</span><strong>' + (ag.red && isN(ag.red.pct) ? U.fmtPct(ag.red.pct) : '—') + '</strong><em>' + esc(ag.mode === 'common' ? 'comparable' : '') + '</em></div><div class="mini"><span>Campo</span><strong>' + fmt(U.sum(fev, (x) => x.minutes), 0) + '</strong><em>' + fev.length + ' eventos</em></div></div>' +
        '<h4>Líneas asociadas</h4><div class="chips">' + Entities.linesOf(m.id).map((l) => '<button type="button" class="pchip" data-act="laySelect" data-kind="line" data-id="' + l.id + '">' + esc(l.name) + '</button>').join('') + '</div>' +
        '<h4>Pareto FY26</h4>' + miniPareto(ps.map((p) => ({ id: p.id, label: Entities.problemLabel(p), value: isN(p.fy26) ? p.fy26 : null, color: Entities.problemColor(p) })), 'min/año') +
        '<h4>Tendencia FY27 vs FY26</h4>' + trend +
        '<h4>Problemas (' + ps.length + ')</h4><ul class="lst small">' + ps.map((p) => { const mt = Calc.problemMetrics(p, UI.fPeriods()); return '<li><button type="button" class="lst-i" data-nav="problem:' + p.id + '"><span class="lst-t">' + esc(Entities.problemLabel(p)) + '<em>' + esc(UI.probStatusName(p.status)) + '</em></span><span class="lst-r">' + UI.statusBadge(mt.status) + '</span></button></li>'; }).join('') + '</ul>' + UI.btn('Agregar problema', 'addProblem', { icon: 'plus', cls: 'sm ghost', data: { m: m.id } }) +
        '<h4>Score</h4>' + (sc.length ? '<ul class="lst small">' + sc.slice(0, 5).map((x) => '<li><button type="button" class="lst-i" data-nav="problem:' + x.p.id + ':score"><span class="lst-t">' + esc(Entities.problemLabel(x.p)) + '</span><span class="lst-r"><strong>' + fmt(x.s, 1) + '</strong></span></button></li>').join('') + '</ul>' : '<p class="muted small">Sin evaluaciones completas.</p>') +
        '<h4>Soluciones (' + sols.length + ')</h4>' + (sols.length ? '<ul class="lst small">' + sols.map((s) => '<li><button type="button" class="lst-i" data-nav="solution:' + s.id + '"><span class="lst-t">' + esc(s.desc || '(sin descripción)') + '<em>' + esc(UI.nameOf(CFG.EXEC_STATUS, s.execStatus)) + ' · ' + esc(UI.nameOf(CFG.VALIDATION, s.validation)) + '</em></span></button></li>').join('') + '</ul>' : '<p class="muted small">Sin soluciones.</p>') +
        '<h4>Historial</h4>' + (hist.length ? '<ul class="lst small">' + hist.map((x) => '<li>' + U.fmtDateTime(x.h.date) + ' · ' + esc(Entities.problemLabel(x.p)) + ': ' + esc(UI.probStatusName(x.h.from)) + ' → ' + esc(UI.probStatusName(x.h.to)) + '</li>').join('') + '</ul>' : '<p class="muted small">Sin cambios de estado.</p>') +
        depsBlock(m.id) + '<div class="row-ctl">' + UI.btn('Ver gráficos', 'navTo', { cls: 'sm ghost', icon: 'chart', data: { nav: 'tab:graficos:pareto' } }) + UI.btn('Registrar parada', 'layRegister', { cls: 'sm', icon: 'plus', data: { m: m.id } }) + '</div>';
    }
    if (sel.kind === 'line') {
      const l = e; const m = Entities.machine(l.machineId);
      const ps = Entities.activeProblems().filter((p) => p.lineIds.includes(l.id));
      const fy26 = Entities.activeProblems().filter((p) => isN(p.fy26Lines[l.id]));
      const pers = Calc.periods(UI.fPeriods());
      const fy27 = Entities.activeProblems().map((p) => { const lr = S.fy27.lineRecords[p.id] || {}; const vals = pers.map((x) => (lr[x.id] || {})[l.id]).filter(isN); return vals.length ? { p, v: U.sum(vals) } : null; }).filter(Boolean);
      const lev = S.events.filter((x) => x.scope === 'linea' && x.lineIds.includes(l.id));
      const pres = S.events.filter((x) => (x.scope || 'maquina') === 'maquina' && x.lineIds.includes(l.id));
      const noData = !fy26.length && !fy27.length && !lev.length;
      return '<div class="side-h" style="--mc:' + m.color + '">' + UI.dot(m.color) + UI.field('', 'line:' + l.id + ':name', l.name, 'text', { bare: true, aria: 'Nombre de la línea' }) + '</div>' +
        '<p class="small">Asociación lógica: <button type="button" class="linklike" data-act="laySelect" data-kind="machine" data-id="' + m.id + '">' + esc(m.name) + '</button>. Mover la línea en el plano no cambia esta asociación.</p>' +
        (noData ? '<p class="warn">' + ic('alert') + 'Sin datos desagregados por línea. No se distribuyen artificialmente las pérdidas de la máquina.</p>' : '') +
        '<div class="mini-grid"><div class="mini"><span>FY26 línea</span><strong>' + (fy26.length ? fmt(U.sum(fy26, (p) => p.fy26Lines[l.id]), 0) : '—') + '</strong><em>min/año desagregados</em></div><div class="mini"><span>FY27 línea</span><strong>' + (fy27.length ? fmt(U.sum(fy27, (x) => x.v), 0) : '—') + '</strong><em>min en períodos</em></div><div class="mini"><span>Campo (línea)</span><strong>' + fmt(U.sum(lev, (x) => x.minutes), 0) + '</strong><em>' + lev.length + ' registros de línea</em></div><div class="mini"><span>Presencia</span><strong>' + pres.length + '</strong><em>paradas de máquina con esta línea</em></div></div>' +
        '<h4>Pareto de la línea (campo)</h4>' + miniPareto(Entities.activeProblems().map((p) => { const ev = lev.filter((x) => x.problemId === p.id); return { id: p.id, label: Entities.problemLabel(p), value: ev.length ? U.sum(ev, (x) => x.minutes) : null, color: Entities.problemColor(p) }; }), 'min') +
        '<h4>Problemas que ocurren en esta línea (' + ps.length + ')</h4>' + (ps.length ? '<ul class="lst small">' + ps.map((p) => '<li><button type="button" class="lst-i" data-nav="problem:' + p.id + '"><span class="lst-t">' + esc(Entities.problemLabel(p)) + '<em>' + esc(UI.probStatusName(p.status)) + '</em></span></button></li>').join('') + '</ul>' : '<p class="muted small">Ninguno marcado.</p>') +
        '<h4>Soluciones</h4>' + (() => { const sols = S.solutions.filter((s) => ps.some((p) => p.id === s.problemId)); return sols.length ? '<ul class="lst small">' + sols.map((s) => '<li><button type="button" class="lst-i" data-nav="solution:' + s.id + '"><span class="lst-t">' + esc(s.desc || '(sin descripción)') + '</span></button></li>').join('') + '</ul>' : '<p class="muted small">Sin soluciones asociadas.</p>'; })() +
        depsBlock(l.id) + (V().locked ? '' : '<div class="row-ctl">' + UI.btn('Eliminar línea', 'layDelLine', { icon: 'trash', cls: 'sm ghost danger-t', data: { id: l.id } }) + '</div>');
    }
    if (sel.kind === 'sector') {
      const x = e;
      return '<div class="side-h">' + ic('grid') + UI.field('', 'sector:' + x.id + ':name', x.name, 'text', { bare: true, aria: 'Nombre' }) + '</div>' + UI.field('Tipo', 'sector:' + x.id + ':kind', x.kind, 'select', { list: [{ id: 'sector', name: 'Sector' }, { id: 'pasillo', name: 'Pasillo' }] }) + (V().locked ? '' : UI.btn('Eliminar', 'layDelete', { icon: 'trash', cls: 'sm ghost danger-t' }));
    }
    if (sel.kind === 'flow') {
      const f = e; const k = 'flow:' + f.id + ':';
      return '<div class="side-h">' + ic('flow') + UI.field('', k + 'name', f.name, 'text', { bare: true, aria: 'Nombre del producto o insumo' }) + '</div>' +
        UI.field('Tipo de flujo', k + 'kind', f.kind, 'select', { list: CFG.FLOW_KINDS }) +
        '<label class="fld"><span class="fld-l">Origen</span><select data-chg="layFlowEnd" data-id="' + f.id + '" data-end="from">' + UI.opts(endOptions(), f.from.type + '|' + f.from.id) + '</select></label>' +
        '<label class="fld"><span class="fld-l">Destino</span><select data-chg="layFlowEnd" data-id="' + f.id + '" data-end="to">' + UI.opts(endOptions(), f.to.type + '|' + f.to.id) + '</select></label>' +
        '<div class="fld"><span class="fld-l">Color</span><div class="seg wrap">' + CFG.FLOW_COLORS.map((c) => '<button type="button" class="swatch' + (f.color === c ? ' on' : '') + '" style="background:' + c + '" data-act="layFlowColor" data-id="' + f.id + '" data-c="' + c + '" aria-label="Color ' + c + '"></button>').join('') + '</div></div>' +
        '<p class="small">Sentido: ' + esc(endName(f.from)) + ' → ' + esc(endName(f.to)) + ' ' + UI.btn('Invertir', 'layFlowRev', { cls: 'sm link', data: { id: f.id } }) + '</p>' +
        (V().locked ? '' : '<div class="row-ctl">' + UI.btn('Punto de quiebre', 'layWp', { icon: 'plus', cls: 'sm ghost', data: { id: f.id } }) + UI.btn('Recto', 'layWpClear', { cls: 'sm ghost', data: { id: f.id } }) + UI.btn('Eliminar', 'layDelete', { icon: 'trash', cls: 'sm ghost danger-t' }) + '</div><p class="note">Arrastre los puntos de quiebre para evitar cruces. Las conexiones siguen a los equipos al moverlos. Sin campos cuantitativos de caudal.</p>');
    }
    return '';
  }

  /* ---------- Interacción ---------- */
  function capture() { return JSON.stringify({ m: S.machines.map((m) => [m.id, m.layout]), l: S.lines.map((l) => [l.id, l.layout]), s: S.sectors, f: S.flows }); }
  function applyCap(txt) {
    const c = JSON.parse(txt);
    c.m.forEach(([id, L]) => { const m = Entities.machine(id); if (m) m.layout = L; });
    c.l.forEach(([id, L]) => { const l = Entities.line(id); if (l) l.layout = L; });
    S.sectors = c.s; S.flows = c.f;
  }
  function pushUndo(prev) { undo.push(prev); if (undo.length > 60) undo.shift(); redo.length = 0; }
  function world(svg, ev) { const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const m = svg.getScreenCTM(); return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 }; }
  function redrawCanvas() { const svg = document.getElementById('lay'); if (svg) svg.innerHTML = content(); }
  function setViewBox() { const v = V(); const svg = document.getElementById('lay'); if (svg) svg.setAttribute('viewBox', v.x + ' ' + v.y + ' ' + (v.w / v.k) + ' ' + (v.h / v.k)); }

  function mount() {
    const svg = document.getElementById('lay'); if (!svg || svg.dataset.wired) return;
    svg.dataset.wired = '1';
    const r = svg.getBoundingClientRect(); const v = V();
    if (r.width > 0) { v.w = r.width; v.h = r.height; setViewBox(); }
    if (!v.fitted) { v.fitted = true; fit(); }
    svg.addEventListener('pointerdown', down);
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    svg.addEventListener('wheel', (ev) => { ev.preventDefault(); zoomAt(ev.deltaY < 0 ? 1.12 : 1 / 1.12, world(svg, ev)); }, { passive: false });
    svg.addEventListener('keydown', key);
  }
  function down(ev) {
    const svg = ev.currentTarget; const w = world(svg, ev);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2) { const [a, b] = Array.from(pointers.values()); drag = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), k0: V().k }; return; }
    const h = ev.target.closest('[data-h]'), wp = ev.target.closest('[data-wp]'), el = ev.target.closest('[data-el]');
    try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* evento sin puntero activo */ }
    const locked = V().locked;
    if (wp && !locked) { const [fid, i] = wp.dataset.wp.split(':'); drag = { type: 'wp', fid, i: Number(i), prev: capture() }; return; }
    if (h && !locked && st.sel.planta) { const L = layOf(st.sel.planta.kind, st.sel.planta.id); drag = { type: h.dataset.h, prev: capture(), L, start: w, orig: U.clone(L), c: center(L) }; return; }
    if (el) {
      const [kind, id] = el.dataset.el.split(':');
      const changed = !st.sel.planta || st.sel.planta.id !== id;
      st.sel.planta = { kind, id };
      if (changed) redrawCanvas();
      if (!locked && kind !== 'flow') {
        const L = layOf(kind, id);
        const kids = kind === 'machine' ? Entities.linesOf(id).map((l) => ({ L: l.layout, o: { x: l.layout.x, y: l.layout.y } })) : [];
        drag = { type: 'move', kind, id, prev: capture(), L, start: w, o: { x: L.x, y: L.y }, kids, moved: false, rerender: changed };
      } else if (changed) drag = { type: 'select', rerender: true };
      return;
    }
    // Fondo: desplazamiento del lienzo.
    const had = !!st.sel.planta;
    if (had) { st.sel.planta = null; redrawCanvas(); }
    drag = { type: 'pan', sx: ev.clientX, sy: ev.clientY, vx: V().x, vy: V().y, rerender: had };
  }
  function move(ev) {
    if (!drag || drag.type === 'select') return;
    const svg = document.getElementById('lay'); if (!svg) return;
    if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (drag.type === 'pinch') { if (pointers.size === 2) { const [a, b] = Array.from(pointers.values()); const d = Math.hypot(a.x - b.x, a.y - b.y); V().k = U.clamp(drag.k0 * d / drag.d0, 0.2, 5); setViewBox(); } return; }
    if (drag.type === 'pan') { const v = V(); const sc = (v.w / v.k) / svg.getBoundingClientRect().width; v.x = drag.vx - (ev.clientX - drag.sx) * sc; v.y = drag.vy - (ev.clientY - drag.sy) * sc; setViewBox(); return; }
    const w = world(svg, ev);
    if (drag.type === 'move') {
      const dx = w.x - drag.start.x, dy = w.y - drag.start.y;
      if (Math.abs(dx) + Math.abs(dy) > 1) drag.moved = true;
      drag.L.x = snap(drag.o.x + dx); drag.L.y = snap(drag.o.y + dy);
      const rdx = drag.L.x - drag.o.x, rdy = drag.L.y - drag.o.y;
      drag.kids.forEach((k) => { k.L.x = k.o.x + rdx; k.L.y = k.o.y + rdy; });
    } else if (drag.type === 'resize') {
      // Redimensión en el marco local rotado, manteniendo la esquina opuesta.
      const lp = rotPt(w, drag.c, -(drag.L.rot || 0)); const o = drag.orig;
      const nx1 = o.x, ny1 = o.y; const nw = Math.max(30, snap(lp.x - nx1)), nh = Math.max(30, snap(lp.y - ny1));
      drag.L.w = nw; drag.L.h = nh; drag.moved = true;
    } else if (drag.type === 'rotate') {
      const a = Math.atan2(w.y - drag.c.y, w.x - drag.c.x) * 180 / Math.PI + 90;
      let rot = ev.shiftKey ? a : Math.round(a / 15) * 15; rot = ((rot % 360) + 360) % 360;
      const delta = rot - (drag.L.rot || 0);
      drag.L.rot = rot; drag.moved = true;
      if (st.sel.planta.kind === 'machine') Entities.linesOf(st.sel.planta.id).forEach((l) => { const c = center(l.layout); const nc = rotPt(c, drag.c, delta); l.layout.x = nc.x - l.layout.w / 2; l.layout.y = nc.y - l.layout.h / 2; l.layout.rot = (((l.layout.rot || 0) + delta) % 360 + 360) % 360; });
    } else if (drag.type === 'wp') {
      const f = U.byId(S.flows, drag.fid); f.waypoints[drag.i] = { x: snap(w.x), y: snap(w.y) }; drag.moved = true;
    }
    redrawCanvas();
  }
  function up(ev) {
    pointers.delete(ev.pointerId);
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved) { pushUndo(d.prev); App.commit('Layout'); return; }
    if (d.rerender) UI.render();
  }
  function key(ev) {
    const sel = st.sel.planta;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); return UI.actions.layUndo(); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') { ev.preventDefault(); return UI.actions.layRedo(); }
    if (ev.key === '+' || ev.key === '=') return zoomAt(1.2);
    if (ev.key === '-') return zoomAt(1 / 1.2);
    if (ev.key === 'Enter' || ev.key === ' ') {
      const t = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-el]');
      if (t) { ev.preventDefault(); const [kind, id] = t.dataset.el.split(':'); st.sel.planta = { kind, id }; UI.render(); setTimeout(() => { const s = document.getElementById('lay'); if (s) s.focus(); }, 30); }
      return;
    }
    if (ev.key === 'Tab') return;
    if (!sel || V().locked) return;
    const L = sel.kind !== 'flow' ? layOf(sel.kind, sel.id) : null;
    const step = ev.shiftKey ? 10 : (S.settings.snap ? S.settings.gridSize : 1);
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
    if (mv && L) {
      ev.preventDefault(); pushUndo(capture());
      L.x += mv[0]; L.y += mv[1];
      if (sel.kind === 'machine') Entities.linesOf(sel.id).forEach((l) => { l.layout.x += mv[0]; l.layout.y += mv[1]; });
      App.commit('Layout', { silent: true }); redrawCanvas(); return;
    }
    if (ev.key.toLowerCase() === 'r' && L) { ev.preventDefault(); rotateSel(ev.shiftKey ? -15 : 15); return; }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && (sel.kind === 'sector' || sel.kind === 'flow')) { ev.preventDefault(); UI.actions.layDelete(); }
  }
  function rotateSel(d) {
    const sel = st.sel.planta; if (!sel || sel.kind === 'flow') return;
    const L = layOf(sel.kind, sel.id); pushUndo(capture());
    const c = center(L); L.rot = (((L.rot || 0) + d) % 360 + 360) % 360;
    if (sel.kind === 'machine') Entities.linesOf(sel.id).forEach((l) => { const lc = center(l.layout); const nc = rotPt(lc, c, d); l.layout.x = nc.x - l.layout.w / 2; l.layout.y = nc.y - l.layout.h / 2; l.layout.rot = (((l.layout.rot || 0) + d) % 360 + 360) % 360; });
    App.commit('Girar');
  }
  function zoomAt(f, p) {
    const v = V(); const k2 = U.clamp(v.k * f, 0.2, 5);
    const cx = p ? p.x : v.x + v.w / v.k / 2, cy = p ? p.y : v.y + v.h / v.k / 2;
    v.x = cx - (cx - v.x) * v.k / k2; v.y = cy - (cy - v.y) * v.k / k2; v.k = k2; setViewBox();
  }
  function fit() { const v = V(); const b = bounds(); v.k = Math.min(v.w / b.w, v.h / b.h); v.x = b.x - (v.w / v.k - b.w) / 2; v.y = b.y - (v.h / v.k - b.h) / 2; setViewBox(); }

  Object.assign(UI.actions, {
    layLayer: (el) => { V().layer = el.value; UI.render(); },
    layLock: () => { V().locked = !V().locked; UI.render(); },
    laySnap: () => { S.settings.snap = !S.settings.snap; App.commit('Cuadrícula'); },
    layUndo: () => { if (!undo.length) return; redo.push(capture()); applyCap(undo.pop()); App.commit('Deshacer'); },
    layRedo: () => { if (!redo.length) return; undo.push(capture()); applyCap(redo.pop()); App.commit('Rehacer'); },
    layZoom: (el) => zoomAt(Number(el.dataset.d)),
    layFit: () => fit(),
    laySelect: (el) => { st.sel.planta = { kind: el.dataset.kind, id: el.dataset.id }; UI.render(); },
    layRotate: (el) => rotateSel(Number(el.dataset.d)),
    layAddSector: (el) => { pushUndo(capture()); const v = V(); const x = { id: U.uid('sec'), kind: el.dataset.k, name: el.dataset.k === 'pasillo' ? 'Pasillo' : 'Sector', x: snap(v.x + 40 / v.k), y: snap(v.y + 40 / v.k), w: el.dataset.k === 'pasillo' ? 300 : 260, h: el.dataset.k === 'pasillo' ? 40 : 200, rot: 0 }; S.sectors.push(x); st.sel.planta = { kind: 'sector', id: x.id }; App.commit('Sector'); },
    layAddLine: () => { const sel = st.sel.planta; const mid = sel && sel.kind === 'machine' ? sel.id : sel && sel.kind === 'line' ? Entities.line(sel.id).machineId : null; if (!mid) return UI.toast('Seleccione primero la máquina a la que pertenecerá la línea.', 'error'); pushUndo(capture()); const l = Entities.addLine(mid); st.sel.planta = { kind: 'line', id: l.id }; App.commit('Línea'); UI.toast('Línea agregada a ' + Entities.machine(mid).name + '.', 'ok'); },
    layAddMachine: async () => { if (!(await UI.confirm('¿Agregar una máquina nueva al alcance del proyecto?', { detail: 'La estructura inicial del alcance es de 4 máquinas y 14 líneas. Se crea una versión previa.' }))) return; await App.snapshot('Antes de agregar máquina', 'Estructura'); const m = Entities.addMachine(); st.sel.planta = { kind: 'machine', id: m.id }; App.commit('Máquina'); },
    layDelLine: async (el) => {
      const l = Entities.line(el.dataset.id); const used = S.problems.filter((p) => p.lineIds.includes(l.id)).length + S.events.filter((e) => e.lineIds.includes(l.id)).length;
      if (!(await UI.confirm('¿Eliminar la línea ' + Entities.lineName(l.id) + '?', { danger: true, detail: used ? 'Está referenciada en ' + used + ' problema(s)/evento(s); esas referencias se quitarán. Se crea una versión previa.' : 'Se crea una versión previa.' }))) return;
      await App.snapshot('Antes de eliminar línea ' + Entities.lineName(l.id), 'Estructura');
      S.lines = S.lines.filter((x) => x.id !== l.id); S.problems.forEach((p) => { p.lineIds = p.lineIds.filter((x) => x !== l.id); delete p.fy26Lines[l.id]; }); S.events.forEach((e) => { e.lineIds = e.lineIds.filter((x) => x !== l.id); });
      S.flows = S.flows.filter((f) => f.from.id !== l.id && f.to.id !== l.id); S.deps = S.deps.filter((d) => d.fromId !== l.id && d.toId !== l.id); st.sel.planta = null; App.commit('Línea');
    },
    layDelete: async () => {
      const sel = st.sel.planta; if (!sel) return;
      if (sel.kind === 'sector') { const x = U.byId(S.sectors, sel.id); if (!(await UI.confirm('¿Eliminar “' + x.name + '”?', { danger: true }))) return; pushUndo(capture()); S.sectors = S.sectors.filter((s) => s.id !== sel.id); S.flows = S.flows.filter((f) => f.from.id !== sel.id && f.to.id !== sel.id); }
      else if (sel.kind === 'flow') { const f = U.byId(S.flows, sel.id); if (!(await UI.confirm('¿Eliminar el flujo “' + f.name + '”?', { danger: true }))) return; pushUndo(capture()); S.flows = S.flows.filter((x) => x.id !== sel.id); }
      else return;
      st.sel.planta = null; App.commit('Eliminar');
    },
    layAddFlow: () => {
      const eo = endOptions();
      UI.modal({ title: 'Nuevo flujo', icon: 'flow', render: () => '<label class="fld"><span class="fld-l">Producto o insumo</span><input id="nf-name" type="text" placeholder="Nombre"></label><label class="fld"><span class="fld-l">Tipo</span><select id="nf-kind">' + UI.opts(CFG.FLOW_KINDS, 'producto') + '</select></label><label class="fld"><span class="fld-l">Origen</span><select id="nf-from">' + UI.opts(eo, eo[0] && eo[0].id) + '</select></label><label class="fld"><span class="fld-l">Destino</span><select id="nf-to">' + UI.opts(eo, eo[1] && eo[1].id) + '</select></label>', foot: UI.btn('Cancelar', 'closeModal', { cls: 'ghost' }) + UI.btn('Crear flujo', 'layFlowCreate', { cls: 'primary' }) });
    },
    layFlowCreate: () => {
      const name = document.getElementById('nf-name').value.trim(); const fr = document.getElementById('nf-from').value.split('|'), to = document.getElementById('nf-to').value.split('|');
      if (!name) return UI.toast('Indique el nombre del producto o insumo.', 'error');
      if (fr.join() === to.join()) return UI.toast('Origen y destino deben ser distintos.', 'error');
      pushUndo(capture());
      const f = { id: U.uid('fl'), name, kind: document.getElementById('nf-kind').value, color: CFG.FLOW_COLORS[S.flows.length % CFG.FLOW_COLORS.length], from: { type: fr[0], id: fr[1] }, to: { type: to[0], id: to[1] }, waypoints: [] };
      S.flows.push(f); UI.closeModal(); st.sel.planta = { kind: 'flow', id: f.id }; App.commit('Flujo');
    },
    layFlowEnd: (el) => { const f = U.byId(S.flows, el.dataset.id); const [type, id] = el.value.split('|'); const other = el.dataset.end === 'from' ? f.to : f.from; if (other.type === type && other.id === id) { UI.toast('Origen y destino deben ser distintos.', 'error'); return UI.render(); } pushUndo(capture()); f[el.dataset.end] = { type, id }; App.commit('Flujo'); },
    layFlowColor: (el) => { U.byId(S.flows, el.dataset.id).color = el.dataset.c; App.commit('Flujo'); },
    layFlowRev: (el) => { pushUndo(capture()); const f = U.byId(S.flows, el.dataset.id); const t = f.from; f.from = f.to; f.to = t; f.waypoints = (f.waypoints || []).slice().reverse(); App.commit('Flujo'); },
    layFlowVis: (el) => { const h = V().hidden; h[el.dataset.id] = !el.checked; UI.render(); },
    layWp: (el) => {
      const f = U.byId(S.flows, el.dataset.id); const pts = flowPath(f); if (!pts) return;
      let best = 0, bl = -1; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); if (l > bl) { bl = l; best = i; } }
      pushUndo(capture()); f.waypoints = f.waypoints || []; f.waypoints.splice(best, 0, { x: snap((pts[best].x + pts[best + 1].x) / 2), y: snap((pts[best].y + pts[best + 1].y) / 2) }); App.commit('Flujo');
    },
    layWpClear: (el) => { pushUndo(capture()); U.byId(S.flows, el.dataset.id).waypoints = []; App.commit('Flujo'); },
    layDep: (el) => { if (el.checked) S.deps.push({ id: U.uid('dep'), fromId: el.dataset.from, toId: el.dataset.to }); else S.deps = S.deps.filter((d) => !(d.fromId === el.dataset.from && d.toId === el.dataset.to)); App.commit('Dependencia'); },
    layRegister: (el) => { st.evDraft = null; const d = (st.evDraft = { date: U.todayISO(), time: '', machineId: el.dataset.m, problemId: '', scope: 'maquina', lineIds: [], minutes: '', shift: '', obs: '', cause: '' }); UI.go('trabajo', 'registro'); return d; }
  });

  UI.views.planta = view;
  return { mount, staticSvg, content, bounds, fit, undo, redo, capture };
})();
