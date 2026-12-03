/* =====================================================================
   MÓDULO 9 · MOTOR DE GRÁFICOS SVG PROPIO
   Primitivas: barras horizontales por filas, barras verticales agrupadas/apiladas,
   líneas con huecos, mancuernas, dispersión, mapa de calor y control.
   Cada marca lleva data-tip (tooltip mouse/teclado/táctil) y opcionalmente data-nav.
   ===================================================================== */

const Chart = (() => {
  const esc = U.esc, isN = U.isNum;
  const INK = 'c-ink', SUB = 'c-sub';

  function nice(min, max, n = 5) {
    if (!isN(min) || !isN(max)) return { min: 0, max: 1, step: 0.2, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] };
    if (min === max) { if (max === 0) max = 1; else if (max > 0) min = 0; else max = 0; }
    const span = max - min;
    const raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || 10 * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const ticks = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.abs(v) < step / 1e6 ? 0 : v);
    return { min: lo, max: hi, step, ticks };
  }
  function tickFmt(v, step) { const d = step < 1 ? (step < 0.1 ? 2 : 1) : 0; return U.fmt(v, d); }
  /** Divide un texto en líneas (máximo maxLines); la última se abrevia y el texto completo queda en el tooltip. */
  function wrap(text, maxChars, maxLines = 2) {
    const words = String(text || '').split(/\s+/); const lines = []; let cur = '';
    words.forEach((w) => {
      if ((cur + ' ' + w).trim().length <= maxChars) cur = (cur + ' ' + w).trim();
      else { if (cur) lines.push(cur); cur = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w; }
    });
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { const l = lines.slice(0, maxLines); l[maxLines - 1] = l[maxLines - 1].slice(0, maxChars - 1).replace(/\s+\S*$/, '') + '…'; return l; }
    return lines;
  }
  function textLines(x, y, lines, cls, anchor, lh = 13) {
    const y0 = y - ((lines.length - 1) * lh) / 2;
    return '<text class="' + cls + '" x="' + x + '" y="' + y0 + '" text-anchor="' + (anchor || 'end') + '" dominant-baseline="middle">' +
      lines.map((l, i) => '<tspan x="' + x + '" dy="' + (i ? lh : 0) + '">' + esc(l) + '</tspan>').join('') + '</text>';
  }
  function tipAttrs(tip, nav, label) {
    return ' tabindex="0" data-tip="' + esc(tip) + '"' + (nav ? ' data-nav="' + esc(nav) + '"' : '') + ' aria-label="' + esc(label || tip) + '"';
  }
  function svgOpen(w, h, label) {
    return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" width="100%" role="group" aria-label="' + esc(label || 'Gráfico') + '" preserveAspectRatio="xMidYMin meet">';
  }
  function rbar(x, y, w, h, fill, attrs, r = 4, extra = '') {
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    return '<rect class="mark ' + extra + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(0.5, w).toFixed(1) + '" height="' + Math.max(0.5, h).toFixed(1) + '" rx="' + rr.toFixed(1) + '" fill="' + fill + '"' + (attrs || '') + '/>';
  }
  function empty(msg) { return '<div class="chart-empty">' + U.icon('chart') + '<span>' + esc(msg || 'Sin datos cargados') + '</span></div>'; }
  function legend(items) {
    if (!items || items.length < 2) return '';
    return '<div class="legend">' + items.map((i) => '<span class="lg"><i style="' + (i.dash ? 'border-top:2px dashed ' + i.color + ';background:none;height:0;' : i.hollow ? 'background:none;border:2px solid ' + i.color + ';border-radius:50%;' : 'background:' + i.color) + '"></i>' + esc(i.label) + '</span>').join('') + '</div>';
  }
  function table(head, rows, opts = {}) {
    if (!rows.length) return '<p class="muted small">Sin filas.</p>';
    return '<div class="tbl-wrap"><table class="tbl' + (opts.cls ? ' ' + opts.cls : '') + '"><thead><tr>' + head.map((h, i) => '<th' + (i && !opts.leftAll ? ' class="num"' : '') + '>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map((r) => '<tr>' + r.map((c, i) => '<td' + (i && !opts.leftAll ? ' class="num"' : '') + '>' + (c && c.html !== undefined ? c.html : esc(c)) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }

  /**
   * Barras horizontales por filas con paneles alineados.
   * rows: [{id,label,nav,segments:[{value,color,tip}], faded}] ; panels extra: [{title, render(row,i,x0,w,y,h)}]
   */
  function hrows(rows, o = {}) {
    const W = o.width || 700, labelW = Math.min(o.labelW || 200, W * 0.36), rowH = o.rowH || 30, top = 26, bottom = 26;
    const panels = o.panels || [];
    const panelW = panels.length ? Math.min(o.panelW || 180, (W - labelW) * 0.36) : 0;
    const gap = panels.length ? 36 : 0;
    const mainW = W - labelW - 12 - panels.length * (panelW + gap) - 8 - (o.valueLabel && panels.length ? 58 : 0);
    const H = top + rows.length * rowH + bottom;
    const tot = rows.map((r) => U.sum(r.segments.filter((s) => s.value > 0), (s) => s.value));
    const neg = rows.map((r) => U.sum(r.segments.filter((s) => s.value < 0), (s) => s.value));
    const sc = nice(Math.min(0, ...neg, o.min !== undefined ? o.min : 0), Math.max(0, ...tot, o.max || 0), Math.max(3, Math.floor(mainW / 90)));
    const x0 = labelW + 12;
    const X = (v) => x0 + (v - sc.min) / (sc.max - sc.min) * mainW;
    let s = svgOpen(W, H, o.label);
    sc.ticks.forEach((t) => { const x = X(t); s += '<line class="c-grid' + (t === 0 ? ' c-zero' : '') + '" x1="' + x + '" x2="' + x + '" y1="' + (top - 6) + '" y2="' + (H - bottom + 4) + '"/><text class="' + SUB + '" x="' + x + '" y="' + (H - 8) + '" text-anchor="middle">' + tickFmt(t, sc.step) + '</text>'; });
    if (o.unit) s += '<text class="' + SUB + '" x="' + (x0 + mainW) + '" y="12" text-anchor="end">' + esc(o.unit) + '</text>';
    if (o.mainTitle) s += '<text class="' + SUB + '" x="' + x0 + '" y="12">' + esc(o.mainTitle) + '</text>';
    rows.forEach((r, i) => {
      const y = top + i * rowH, bh = Math.min(rowH - 10, 18), by = y + (rowH - bh) / 2;
      const maxC = Math.floor(labelW / 6.6);
      s += '<g class="row' + (r.faded ? ' faded' : '') + '">' + textLines(labelW, y + rowH / 2, wrap(r.label, maxC, 2), INK + ' c-label', 'end', 12);
      let pos = 0, negPos = 0;
      r.segments.forEach((seg) => {
        if (!isN(seg.value) || seg.value === 0) return;
        let a, b;
        if (seg.value >= 0) { a = X(pos); b = X(pos + seg.value); pos += seg.value; } else { b = X(negPos); a = X(negPos + seg.value); negPos += seg.value; }
        s += rbar(a, by, b - a, bh, seg.color, tipAttrs(seg.tip, r.nav, seg.tip) + (r.segments.length > 1 ? ' stroke="var(--card)" stroke-width="1"' : ''), 4, seg.cls || '');
      });
      if (o.valueLabel) {
        const v = tot[i] + neg[i];
        const mk = r.marker && isN(r.marker.value) ? X(r.marker.value) + 4 : -Infinity;
        const xx = v >= 0 ? Math.max(X(tot[i]), mk) + 5 : X(neg[i]) - 5;
        s += '<text class="' + INK + ' c-val" x="' + xx + '" y="' + (y + rowH / 2) + '" dominant-baseline="middle" text-anchor="' + (v >= 0 ? 'start' : 'end') + '">' + esc(o.valueLabel(r, v)) + '</text>';
      }
      if (r.marker && isN(r.marker.value)) {
        const mx = X(r.marker.value);
        s += '<rect class="mark ref-mark" x="' + (mx - 2.5) + '" y="' + (by - 4) + '" width="5" height="' + (bh + 8) + '" rx="1.5"' + tipAttrs(r.marker.tip, r.nav) + '/>';
      }
      s += '</g>';
    });
    // Paneles adicionales alineados por fila (por ejemplo, % acumulado del Pareto).
    panels.forEach((p, k) => {
      const px = x0 + mainW + 8 + gap + k * (panelW + gap);
      s += '<line class="c-axis" x1="' + (px - gap / 2) + '" x2="' + (px - gap / 2) + '" y1="' + (top - 6) + '" y2="' + (H - bottom) + '"/>';
      s += '<text class="' + SUB + '" x="' + px + '" y="12">' + esc(p.title) + '</text>';
      s += p.render(rows, px, panelW, top, rowH, H - bottom);
    });
    return s + '</svg>';
  }

  /** Panel de porcentaje acumulado (0–100 %) alineado con las filas. */
  function cumPanel(getCum, threshold = 80) {
    return (rows, px, pw, top, rowH, bottomY) => {
      const X = (v) => px + v / 100 * pw;
      let s = '';
      [0, 50, 100].forEach((t) => { s += '<line class="c-grid" x1="' + X(t) + '" x2="' + X(t) + '" y1="' + (top - 6) + '" y2="' + bottomY + '"/><text class="' + SUB + '" x="' + X(t) + '" y="' + (bottomY + 18) + '" text-anchor="middle">' + t + ' %</text>'; });
      s += '<line class="c-thr" x1="' + X(threshold) + '" x2="' + X(threshold) + '" y1="' + (top - 6) + '" y2="' + bottomY + '"/>';
      let path = '';
      rows.forEach((r, i) => { const c = getCum(r); const x = X(c), y = top + i * rowH + rowH / 2; path += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); });
      s += '<path class="c-cumline" d="' + path + '"/>';
      rows.forEach((r, i) => {
        const c = getCum(r); const x = X(c), y = top + i * rowH + rowH / 2;
        s += '<circle class="mark c-cumdot' + (r.faded ? ' faded' : '') + '" cx="' + x + '" cy="' + y + '" r="4"' + tipAttrs(r.label + ': ' + U.fmt(c, 1) + ' % acumulado', r.nav) + '/>';
        const left = c > 70;
        s += '<text class="' + INK + ' c-val" x="' + (left ? x - 7 : x + 7) + '" y="' + (y - 7) + '" text-anchor="' + (left ? 'end' : 'start') + '" dominant-baseline="middle">' + U.fmt(c, 0) + '%</text>';
      });
      return s;
    };
  }

  /**
   * Barras verticales. groups: [{label, bars:[{segments:[{value,color,tip,nav}], label}]}]
   */
  function vbars(groups, o = {}) {
    const W = o.width || 700, H = o.height || 280, left = 48, right = 12, top = 22, bottom = o.bottom || 44;
    const tots = groups.flatMap((g) => g.bars.map((b) => U.sum(b.segments.filter((s) => s.value > 0), (s) => s.value)));
    const negs = groups.flatMap((g) => g.bars.map((b) => U.sum(b.segments.filter((s) => s.value < 0), (s) => s.value)));
    const sc = nice(Math.min(0, ...negs), Math.max(0, ...tots, o.max || 0, o.int ? 4 : 0), 5);
    const pw = W - left - right, ph = H - top - bottom;
    const Y = (v) => top + ph - (v - sc.min) / (sc.max - sc.min) * ph;
    let s = svgOpen(W, H, o.label);
    sc.ticks.forEach((t) => { s += '<line class="c-grid' + (t === 0 ? ' c-zero' : '') + '" x1="' + left + '" x2="' + (W - right) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text class="' + SUB + '" x="' + (left - 6) + '" y="' + Y(t) + '" text-anchor="end" dominant-baseline="middle">' + tickFmt(t, sc.step) + '</text>'; });
    if (o.unit) s += '<text class="' + SUB + '" x="' + left + '" y="12">' + esc(o.unit) + '</text>';
    const gw = pw / Math.max(1, groups.length);
    groups.forEach((g, gi) => {
      const nb = g.bars.length, inner = gw * 0.72, bw = Math.min(46, inner / Math.max(1, nb)), gx = left + gi * gw + (gw - bw * nb) / 2;
      g.bars.forEach((b, bi) => {
        const x = gx + bi * bw + 2, w = bw - 4;
        let pos = 0, negp = 0;
        b.segments.forEach((seg) => {
          if (!isN(seg.value) || seg.value === 0) return;
          let y1, y2;
          if (seg.value > 0) { y1 = Y(pos + seg.value); y2 = Y(pos); pos += seg.value; } else { y1 = Y(negp); y2 = Y(negp + seg.value); negp += seg.value; }
          s += rbar(x, y1, w, y2 - y1, seg.color, tipAttrs(seg.tip, seg.nav) + (b.segments.length > 1 ? ' stroke="var(--card)" stroke-width="1"' : '') + (seg.pattern ? ' stroke-dasharray="3 2"' : ''), 4, seg.cls || '');
        });
        if (o.valueLabels) { const v = pos + negp; if (b.segments.some((x) => isN(x.value))) s += '<text class="' + INK + ' c-val" x="' + (x + w / 2) + '" y="' + (Y(pos) - 5) + '" text-anchor="middle">' + U.fmt(v, o.decimals || 0) + '</text>'; }
        if (b.label && nb > 1 && o.barLabels) s += '<text class="' + SUB + ' c-small" x="' + (x + w / 2) + '" y="' + (H - bottom + 13) + '" text-anchor="middle">' + esc(b.label) + '</text>';
      });
      const ly = H - bottom + (o.barLabels && g.bars.length > 1 ? 28 : 16);
      s += textLines(left + gi * gw + gw / 2, ly, wrap(g.label, Math.max(6, Math.floor(gw / 6.5)), 2), INK + ' c-label', 'middle', 12);
    });
    return s + '</svg>';
  }

  /**
   * Líneas. xLabels: [..], series: [{label,color,values:[num|null],dash,tipFmt}]. No une puntos a través de huecos.
   */
  function lines(xLabels, series, o = {}) {
    const W = o.width || 700, H = o.height || 260, left = 50, right = 14, top = 22, bottom = 40;
    const vals = series.flatMap((s) => s.values).filter(isN);
    const sc = nice(Math.min(0, ...(vals.length ? vals : [0])), Math.max(...(vals.length ? vals : [1]), o.minMax || 0), 5);
    const pw = W - left - right, ph = H - top - bottom, n = xLabels.length;
    const X = (i) => left + (n <= 1 ? pw / 2 : i / (n - 1) * pw);
    const Y = (v) => top + ph - (v - sc.min) / (sc.max - sc.min) * ph;
    let s = svgOpen(W, H, o.label);
    sc.ticks.forEach((t) => { s += '<line class="c-grid" x1="' + left + '" x2="' + (W - right) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text class="' + SUB + '" x="' + (left - 6) + '" y="' + Y(t) + '" text-anchor="end" dominant-baseline="middle">' + tickFmt(t, sc.step) + '</text>'; });
    if (o.unit) s += '<text class="' + SUB + '" x="' + left + '" y="12">' + esc(o.unit) + '</text>';
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 70))));
    xLabels.forEach((l, i) => { if (i % every === 0 || i === n - 1) s += '<text class="' + SUB + '" x="' + X(i) + '" y="' + (H - bottom + 16) + '" text-anchor="' + (n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle') + '">' + esc(l) + '</text>'; });
    (o.hlines || []).forEach((h) => { if (isN(h.value)) s += '<line class="' + (h.cls || 'c-thr') + '" x1="' + left + '" x2="' + (W - right) + '" y1="' + Y(h.value) + '" y2="' + Y(h.value) + '"/><text class="' + SUB + ' c-small" x="' + (W - right) + '" y="' + (Y(h.value) - 4) + '" text-anchor="end">' + esc(h.label) + '</text>'; });
    series.forEach((se) => {
      let d = '', pen = false;
      se.values.forEach((v, i) => { if (isN(v)) { d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; } else pen = false; });
      s += '<path d="' + d + '" fill="none" stroke="' + se.color + '" stroke-width="2"' + (se.dash ? ' stroke-dasharray="5 4"' : '') + ' stroke-linejoin="round" stroke-linecap="round"/>';
      se.values.forEach((v, i) => {
        if (!isN(v)) return;
        const sig = se.signals && se.signals.includes(i);
        s += '<circle class="mark' + (sig ? ' c-signal' : '') + '" cx="' + X(i) + '" cy="' + Y(v) + '" r="' + (sig ? 5 : 3.5) + '" fill="' + (se.hollow ? 'var(--card)' : sig ? CFG.SEM.worse : se.color) + '" stroke="' + (sig ? CFG.SEM.worse : se.color) + '" stroke-width="2"' + tipAttrs(se.label + ' · ' + xLabels[i] + ': ' + (se.tipFmt ? se.tipFmt(v, i) : U.fmt(v, 1))) + '/>';
      });
    });
    if (o.cursor) {
      // Cursor vertical interactivo: columnas invisibles que muestran todos los valores de ese punto.
      const cw = n > 1 ? pw / (n - 1) : pw;
      xLabels.forEach((l, i) => {
        const tip = l + ' — ' + series.map((se) => se.label + ': ' + (isN(se.values[i]) ? U.fmt(se.values[i], 1) : 'sin dato')).join(' · ');
        s += '<rect class="c-cursor" x="' + (X(i) - cw / 2) + '" y="' + top + '" width="' + cw + '" height="' + ph + '"' + tipAttrs(tip) + '/>';
      });
    }
    return s + '</svg>';
  }

  /** Mancuernas: partida (círculo vacío) → actualidad (círculo lleno). */
  function dumbbell(rows, o = {}) {
    const W = o.width || 700, labelW = Math.min(200, W * 0.34), rowH = 30, top = 24, bottom = 26, right = 70;
    const vals = rows.flatMap((r) => [r.a, r.b]).filter(isN);
    const sc = nice(0, Math.max(1, ...vals), 5);
    const x0 = labelW + 12, pw = W - x0 - right, H = top + rows.length * rowH + bottom;
    const X = (v) => x0 + (v - sc.min) / (sc.max - sc.min) * pw;
    let s = svgOpen(W, H, o.label);
    sc.ticks.forEach((t) => { s += '<line class="c-grid" x1="' + X(t) + '" x2="' + X(t) + '" y1="' + (top - 6) + '" y2="' + (H - bottom) + '"/><text class="' + SUB + '" x="' + X(t) + '" y="' + (H - 8) + '" text-anchor="middle">' + tickFmt(t, sc.step) + '</text>'; });
    if (o.unit) s += '<text class="' + SUB + '" x="' + x0 + '" y="12">' + esc(o.unit) + '</text>';
    rows.forEach((r, i) => {
      const y = top + i * rowH + rowH / 2;
      s += textLines(labelW, y, wrap(r.label, Math.floor(labelW / 6.6), 2), INK + ' c-label', 'end', 12);
      if (isN(r.a) && isN(r.b)) s += '<line x1="' + X(r.a) + '" x2="' + X(r.b) + '" y1="' + y + '" y2="' + y + '" stroke="' + r.color + '" stroke-width="3" stroke-opacity=".55"/>';
      if (isN(r.a)) s += '<circle class="mark" cx="' + X(r.a) + '" cy="' + y + '" r="6" fill="var(--card)" stroke="' + r.color + '" stroke-width="2.2"' + tipAttrs(r.label + ' · Partida: ' + U.fmt(r.a, 1) + ' ' + (o.unitShort || ''), r.nav) + '/>';
      if (isN(r.b)) s += '<circle class="mark" cx="' + X(r.b) + '" cy="' + y + '" r="6" fill="' + r.color + '"' + tipAttrs(r.label + ' · Actualidad: ' + U.fmt(r.b, 1) + ' ' + (o.unitShort || ''), r.nav) + '/>';
      s += '<text class="' + INK + ' c-val" x="' + (W - 4) + '" y="' + y + '" text-anchor="end" dominant-baseline="middle" fill="' + (r.stColor || 'currentColor') + '">' + esc(r.tag || '') + '</text>';
    });
    return s + '</svg>';
  }

  /** Dispersión FY26 vs FY27 con diagonal y regiones. */
  function scatter(points, o = {}) {
    const W = o.width || 520, H = o.height || 340, left = 56, right = 16, top = 20, bottom = 44;
    const vals = points.flatMap((p) => [p.x, p.y]).filter(isN);
    const sc = nice(0, Math.max(1, ...vals), 5);
    const pw = W - left - right, ph = H - top - bottom;
    const X = (v) => left + v / sc.max * pw, Y = (v) => top + ph - v / sc.max * ph;
    let s = svgOpen(W, H, o.label);
    s += '<path d="M' + X(0) + ' ' + Y(0) + 'L' + X(sc.max) + ' ' + Y(sc.max) + 'L' + X(sc.max) + ' ' + Y(0) + 'Z" fill="' + CFG.SEM.better + '" fill-opacity=".07"/>';
    s += '<path d="M' + X(0) + ' ' + Y(0) + 'L' + X(sc.max) + ' ' + Y(sc.max) + 'L' + X(0) + ' ' + Y(sc.max) + 'Z" fill="' + CFG.SEM.worse + '" fill-opacity=".07"/>';
    sc.ticks.forEach((t) => {
      s += '<line class="c-grid" x1="' + left + '" x2="' + (W - right) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text class="' + SUB + '" x="' + (left - 6) + '" y="' + Y(t) + '" text-anchor="end" dominant-baseline="middle">' + tickFmt(t, sc.step) + '</text>';
      s += '<line class="c-grid" x1="' + X(t) + '" x2="' + X(t) + '" y1="' + top + '" y2="' + (top + ph) + '"/><text class="' + SUB + '" x="' + X(t) + '" y="' + (H - bottom + 16) + '" text-anchor="middle">' + tickFmt(t, sc.step) + '</text>';
    });
    s += '<line class="c-diag" x1="' + X(0) + '" y1="' + Y(0) + '" x2="' + X(sc.max) + '" y2="' + Y(sc.max) + '"/>';
    s += '<text class="' + SUB + ' c-small" x="' + (X(sc.max) - 6) + '" y="' + (Y(0) - 8) + '" text-anchor="end">▼ Región de mejora</text>';
    s += '<text class="' + SUB + ' c-small" x="' + (X(0) + 6) + '" y="' + (Y(sc.max) + 14) + '">▲ Región de deterioro</text>';
    s += '<text class="' + SUB + '" x="' + (left + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(o.xLabel || 'FY26') + '</text>';
    s += '<text class="' + SUB + '" x="12" y="' + (top + ph / 2) + '" text-anchor="middle" transform="rotate(-90 12 ' + (top + ph / 2) + ')">' + esc(o.yLabel || 'FY27') + '</text>';
    points.forEach((p) => { if (isN(p.x) && isN(p.y)) s += '<circle class="mark" cx="' + X(p.x) + '" cy="' + Y(p.y) + '" r="5.5" fill="' + p.color + '" fill-opacity=".9" stroke="var(--card)" stroke-width="1.5"' + tipAttrs(p.tip, p.nav) + '/>'; });
    return s + '</svg>';
  }

  /** Mapa de calor: filas × columnas; celdas {value, presence}. */
  function heatmap(rowsL, colsL, cell, o = {}) {
    const W = o.width || 700, labelW = Math.min(190, W * 0.3), top = 46, cellH = 28;
    const cw = Math.max(34, (W - labelW - 10) / Math.max(1, colsL.length));
    const Wt = labelW + 10 + cw * colsL.length, H = top + rowsL.length * cellH + 8;
    let max = 0; rowsL.forEach((r) => colsL.forEach((c) => { const v = cell(r, c); if (v && isN(v.value)) max = Math.max(max, v.value); }));
    let s = svgOpen(Wt, H, o.label);
    colsL.forEach((c, j) => { s += textLines(labelW + 10 + j * cw + cw / 2, 22, wrap(c.label, Math.max(4, Math.floor(cw / 6.2)), 2), SUB + ' c-small', 'middle', 11); });
    rowsL.forEach((r, i) => {
      const y = top + i * cellH;
      s += textLines(labelW, y + cellH / 2, wrap(r.label, Math.floor(labelW / 6.6), 1), INK + ' c-label', 'end');
      colsL.forEach((c, j) => {
        const v = cell(r, c), x = labelW + 10 + j * cw;
        if (!v) { s += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (cw - 2) + '" height="' + (cellH - 2) + '" rx="3" class="c-cell-empty"/>'; return; }
        if (isN(v.value)) {
          const t = max > 0 ? v.value / max : 0;
          s += '<rect class="mark" x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (cw - 2) + '" height="' + (cellH - 2) + '" rx="3" fill="' + U.mix('#12304F', '#76C6FA', 0.15 + 0.85 * t) + '"' + tipAttrs(r.label + ' · ' + c.label + ': ' + U.fmt(v.value, 0) + ' min', r.nav) + '/>';
          s += '<text class="c-cellv" x="' + (x + cw / 2) + '" y="' + (y + cellH / 2) + '" text-anchor="middle" dominant-baseline="middle" fill="' + (t > 0.55 ? '#06121F' : '#E8EFF7') + '">' + U.fmt(v.value, 0) + '</text>';
        } else if (v.presence) {
          s += '<rect class="mark c-presence" x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (cw - 2) + '" height="' + (cellH - 2) + '" rx="3"' + tipAttrs(r.label + ' · ' + c.label + ': presencia registrada (sin minutos desagregados)', r.nav) + '/><text class="c-cellv" x="' + (x + cw / 2) + '" y="' + (y + cellH / 2) + '" text-anchor="middle" dominant-baseline="middle" fill="#76C6FA">●</text>';
        }
      });
    });
    return s + '</svg>';
  }

  return { nice, wrap, hrows, cumPanel, vbars, lines, dumbbell, scatter, heatmap, empty, legend, table, tipAttrs, svgOpen, rbar, textLines };
})();
