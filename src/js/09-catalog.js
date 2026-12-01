/* =====================================================================
   MÓDULO 9b · CATÁLOGO DE GRÁFICOS (ensamblado de datos → motor SVG)
   Cada entrada devuelve {title, svg, table, legend, empty, note, sub}.
   Lo usan Inicio, Gráficos, Informes y Modo presentación.
   ===================================================================== */

const Charts = (() => {
  const isN = U.isNum, esc = U.esc, fmt = U.fmt;
  const CO = () => { S.ui.co = S.ui.co || {}; return S.ui.co; };
  const mName = (id) => { const m = Entities.machine(id); return m ? m.name : '—'; };
  const pl = (p) => Entities.problemLabel(p);
  const navP = (p) => 'problem:' + p.id;
  const W = (o) => (o && o.width) || UI.chartWidth(o && o.half ? 'half' : 'full');
  const SRC = { fy26: 'FY26 · min/año', fy27: 'FY27 · ritmo min/sem', campo: 'Campo · min registrados' };
  const stColor = (code) => ({ worse: CFG.SEM.worse, better: CFG.SEM.better, stable: CFG.SEM.stable }[code] || CFG.SEM.stable);

  /** Pérdidas por problema según fuente (unidad coherente). */
  function lossOf(p, src) {
    if (src === 'fy27') return Calc.problemMetrics(p, UI.fPeriods()).A;
    if (src === 'campo') { const r = UI.fRange(); const ev = Calc.events({ problemId: p.id, from: r.from, to: r.to }); return ev.length ? U.sum(ev, (e) => e.minutes) : null; }
    return isN(p.fy26) ? p.fy26 : null;
  }
  const unitOf = (src) => src === 'fy27' ? 'min/sem' : src === 'campo' ? 'min' : 'min/año';

  /* ---------------- 15.1 Pareto ---------------- */
  function pareto(o = {}) {
    const src = o.source || CO().paretoSrc || 'fy26';
    const ps = UI.fProblems();
    const items = ps.map((p) => ({ id: p.id, label: pl(p) + ' · ' + mName(p.machineId), value: lossOf(p, src), p }));
    const nodata = items.filter((x) => !isN(x.value));
    const par = Calc.pareto(items);
    const title = 'Pareto de problemas · ' + SRC[src];
    if (!par.items.length || par.total <= 0) return { title, empty: par.items.length ? 'Todas las pérdidas medidas son cero.' : 'Sin datos de pérdidas en la fuente seleccionada.' };
    const rows = par.items.map((x) => ({
      id: x.id, label: x.label, nav: navP(x.p), faded: !x.inGroup, cum: x.cum,
      segments: [{ value: x.value, color: Entities.machineColor(x.p.machineId), tip: x.label + ': ' + fmt(x.value, 1) + ' ' + unitOf(src) + ' · ' + fmt(x.pct, 1) + ' % · acumulado ' + fmt(x.cum, 1) + ' %' + (x.inGroup ? ' · grupo prioritario 80 %' : '') }]
    }));
    const width = W(o);
    const svg = Chart.hrows(rows, { width, unit: unitOf(src), label: title, panels: [{ title: '% acumulado', render: Chart.cumPanel((r) => r.cum) }], valueLabel: (r, v) => fmt(v, src === 'fy27' ? 1 : 0) + ' · ' + fmt(par.items.find((x) => x.id === r.id).pct, 0) + '%' });
    const table = Chart.table(['Problema', 'Máquina', 'Pérdidas (' + unitOf(src) + ')', '% individual', '% acumulado', 'Grupo 80 %'],
      par.items.map((x) => [{ html: '<a href="#" data-nav="' + navP(x.p) + '">' + esc(pl(x.p)) + '</a>' }, mName(x.p.machineId), fmt(x.value, 1), fmt(x.pct, 1) + ' %', fmt(x.cum, 1) + ' %', x.inGroup ? 'Sí' : 'No']));
    const lg = Chart.legend(UI.fMachines().map((m) => ({ label: m.name, color: m.color })));
    const ng = par.items.filter((x) => x.inGroup).length;
    return { title, svg, table, legend: lg, sub: 'Total ' + fmt(par.total, 1) + ' ' + unitOf(src), note: ng + ' problema(s) concentran ≥ 80 % (incluye el que cruza el umbral); el resto se muestra atenuado.' + (nodata.length ? ' ' + nodata.length + ' problema(s) sin datos en esta fuente no se incluyen.' : '') };
  }

  /* ---------------- 15.2 Por tipo (apiladas, reparto equitativo) ---------------- */
  function groupOthers(list, maxN) {
    // Determinista: ordena por valor desc; conserva los maxN mayores, agrupa el resto en "Otros".
    const sorted = list.slice().sort((a, b) => b.value - a.value || U.cmpStr(a.label, b.label));
    const keep = sorted.slice(0, maxN), rest = sorted.slice(maxN);
    return { keep, rest, restSum: U.sum(rest, (x) => x.value) };
  }
  function byType(o = {}) {
    const src = o.source || CO().typeSrc || 'fy26';
    const ps = UI.fProblems();
    const tot = {}; const contrib = {};
    let analyzed = 0;
    ps.forEach((p) => {
      const v = lossOf(p, src); if (!isN(v) || !p.types.length) return;
      analyzed += v;
      const sp = Calc.splitTypes(v, p.types);
      Object.entries(sp).forEach(([t, m]) => { tot[t] = (tot[t] || 0) + m; (contrib[t] = contrib[t] || []).push({ p, value: m, label: pl(p) }); });
    });
    const title = 'Pérdidas por tipo de problema · ' + SRC[src];
    if (!analyzed) return { title, empty: 'Sin pérdidas con tipo asignado en la fuente seleccionada.' };
    const restInfo = [];
    const groups = CFG.TYPES.map((t) => {
      const g = groupOthers(contrib[t.id] || [], 5);
      const segs = g.keep.map((x) => ({ value: x.value, color: Entities.machineColor(x.p.machineId), tip: t.name + ' · ' + x.label + ' (' + mName(x.p.machineId) + '): ' + fmt(x.value, 1) + ' ' + unitOf(src), nav: navP(x.p) }));
      if (g.rest.length) { segs.push({ value: g.restSum, color: '#5B6B7E', tip: t.name + ' · Otros (' + g.rest.map((x) => x.label).join(', ') + '): ' + fmt(g.restSum, 1) }); restInfo.push(t.name + ': ' + g.rest.map((x) => x.label).join(', ')); }
      return { label: t.name, bars: [{ segments: segs }] };
    });
    const sumT = U.sum(Object.values(tot));
    const check = Math.abs(sumT - analyzed) < 1e-6;
    const svg = Chart.vbars(groups, { width: W(o), unit: unitOf(src), label: title, valueLabels: true, decimals: src === 'fy27' ? 1 : 0, bottom: 52 });
    const table = Chart.table(['Tipo', 'Pérdidas (' + unitOf(src) + ')', '% del total', 'Problemas'], CFG.TYPES.map((t) => [t.name, fmt(tot[t.id] || 0, 1), fmt(sumT ? (tot[t.id] || 0) / sumT * 100 : 0, 1) + ' %', (contrib[t.id] || []).map((x) => x.label).join(', ') || '—']));
    return { title, svg, table, legend: Chart.legend(UI.fMachines().map((m) => ({ label: m.name, color: m.color })).concat(restInfo.length ? [{ label: 'Otros', color: '#5B6B7E' }] : [])), note: 'Problemas con varias categorías: minutos repartidos en partes iguales solo para este análisis. Verificación: total por tipos ' + fmt(sumT, 1) + ' = pérdidas analizadas ' + fmt(analyzed, 1) + (check ? ' ✓' : ' ✗') + '.' + (restInfo.length ? ' Otros → ' + esc(restInfo.join(' · ')) : '') };
  }

  /* ---------------- 15.3 Por máquina (apiladas por problema) ---------------- */
  function byMachine(o = {}) {
    const src = o.source || CO().machSrc || 'fy26';
    const ms = UI.fMachines(); const ps = UI.fProblems();
    const title = 'Pérdidas por máquina · ' + SRC[src];
    let any = false; const restInfo = [];
    const groups = ms.map((m) => {
      const list = ps.filter((p) => p.machineId === m.id).map((p) => ({ p, value: lossOf(p, src), label: pl(p) })).filter((x) => isN(x.value));
      if (list.length) any = true;
      const g = groupOthers(list, 6);
      const segs = g.keep.map((x) => ({ value: x.value, color: Entities.problemColor(x.p), tip: m.name + ' · ' + x.label + ': ' + fmt(x.value, 1) + ' ' + unitOf(src), nav: navP(x.p) }));
      if (g.rest.length) { segs.push({ value: g.restSum, color: '#5B6B7E', tip: m.name + ' · Otros (' + g.rest.map((x) => x.label).join(', ') + '): ' + fmt(g.restSum, 1) }); restInfo.push(m.name + ': ' + g.rest.map((x) => x.label).join(', ')); }
      return { label: m.name, bars: [{ segments: segs }], list };
    });
    if (!any) return { title, empty: 'Sin datos de pérdidas en la fuente seleccionada.' };
    const svg = Chart.vbars(groups, { width: W(o), unit: unitOf(src), label: title, valueLabels: true, decimals: src === 'fy27' ? 1 : 0 });
    const rows = []; groups.forEach((g) => g.list.slice().sort((a, b) => b.value - a.value).forEach((x) => rows.push([g.label, { html: '<a href="#" data-nav="' + navP(x.p) + '">' + esc(x.label) + '</a>' }, fmt(x.value, 1)])));
    const lg = '<div class="legend">' + ps.filter((p) => isN(lossOf(p, src))).slice(0, 24).map((p) => '<span class="lg"><i style="background:' + Entities.problemColor(p) + '"></i>' + esc(pl(p)) + '</span>').join('') + '</div>';
    return { title, svg, table: Chart.table(['Máquina', 'Problema', 'Pérdidas (' + unitOf(src) + ')'], rows), legend: lg, note: 'Excepción de color: cada problema conserva un color propio dentro de la familia cromática de su máquina. Tramos mayores abajo; menores agrupados en “Otros” (gris).' + (restInfo.length ? ' Otros → ' + esc(restInfo.join(' · ')) : '') };
  }

  /* ---------------- 15.4 Partida vs actualidad ---------------- */
  function dumbbell(o = {}) {
    const title = 'Partida FY26 vs actualidad FY27 · min/sem';
    const ms = UI.fProblems().map((p) => Calc.problemMetrics(p, UI.fPeriods())).filter((m) => m.hasB || m.hasA);
    if (!ms.length) return { title, empty: 'Sin datos FY26 ni FY27 para comparar.' };
    ms.sort((a, b) => (b.B || 0) - (a.B || 0));
    const rows = ms.map((m) => ({
      label: pl(m.p), a: m.B, b: m.A, color: Entities.machineColor(m.p.machineId), nav: navP(m.p), stColor: stColor(m.status.code),
      tag: m.status.code === 'nodata' ? 'Sin datos' : m.red.kind === 'fromZero' ? '▲ desde 0' : m.status.sym + ' ' + (isN(m.red.pct) ? U.fmtSigned(-m.red.pct, 0, '%').replace('+', '+').replace('−', '−') : '')
    }));
    const svg = Chart.dumbbell(rows, { width: W(o), unit: 'min/sem · ○ partida  ● actualidad', unitShort: 'min/sem', label: title });
    const table = Chart.table(['Problema', 'Máquina', 'Partida (min/sem)', 'Actualidad (min/sem)', 'Reducción', 'Estado'], ms.map((m) => [pl(m.p), mName(m.p.machineId), fmt(m.B, 1), fmt(m.A, 1), m.red.kind === 'fromZero' ? 'No calculable (base 0)' : U.fmtPct(m.red.pct), m.status.sym + ' ' + m.status.label]));
    return { title, svg, table, legend: Chart.legend([{ label: 'Partida FY26', color: '#93A8BD', hollow: true }, { label: 'Actualidad FY27', color: '#93A8BD' }]), note: 'El texto de la derecha indica la variación de pérdidas (▲ aumento, ▼ disminución). Unidades comparables: ritmo semanal (FY26 anual ÷ semanas operativas).' };
  }

  /* ---------------- 15.5 Evolución semanal de campo ---------------- */
  function weekly(o = {}) {
    const title = 'Evolución semanal · registros de campo (min de parada de máquina)';
    const r = UI.fRange();
    const dates = S.events.map((e) => e.date).concat(S.sessions.map((s) => s.date)).filter(U.isISO).filter((d) => Calc.inRange(d, r.from, r.to)).sort();
    if (!dates.length) return { title, empty: 'Sin eventos ni sesiones de observación registrados.' };
    let weeks = Calc.weeksBetween(dates[0], dates[dates.length - 1]);
    if (weeks.length > 52) weeks = weeks.slice(-52);
    const fp = UI.fProblems(); const fpIds = new Set(fp.map((p) => p.id)); const useP = UI.filtersActive() && (S.filters.problems.length || S.filters.types.length || S.filters.lines.length);
    const series = UI.fMachines().map((m) => ({
      label: m.name, color: m.color,
      values: weeks.map((w) => {
        const to = U.addDays(w, 6);
        const ev = Calc.events({ machineId: m.id, from: w, to }).filter((e) => !useP || fpIds.has(e.problemId));
        const obs = S.sessions.some((s) => s.machineId === m.id && Calc.inRange(s.date, w, to));
        return ev.length ? U.sum(ev, (e) => e.minutes) : obs ? 0 : null;
      }),
      partial: weeks.map((w) => { const to = U.addDays(w, 6); return !S.sessions.some((s) => s.machineId === m.id && Calc.inRange(s.date, w, to)) && Calc.events({ machineId: m.id, from: w, to }).length > 0; })
    }));
    series.forEach((se) => { se.tipFmt = (v, i) => fmt(v, 0) + ' min' + (se.partial[i] ? ' (parcial: sin sesión de observación registrada)' : ''); });
    const labels = weeks.map((w) => U.fmtDate(w).slice(0, 5));
    const svg = Chart.lines(labels, series, { width: W(o), unit: 'min / semana', label: title, cursor: true });
    const table = Chart.table(['Semana (lunes)'].concat(series.map((s) => s.label)), weeks.map((w, i) => [U.fmtDate(w)].concat(series.map((s) => isN(s.values[i]) ? fmt(s.values[i], 0) + (s.partial[i] ? '*' : '') : 'sin dato'))));
    return { title, svg, table, legend: Chart.legend(series.map((s) => ({ label: s.label, color: s.color }))), note: 'No se unen puntos a través de semanas sin datos. 0 = semana observada sin eventos. * = parcial (eventos sin sesión de observación registrada).' };
  }

  /* ---------------- FY27 por período por máquina (tendencia) ---------------- */
  function machinePeriodSeries(m, pers, problems) {
    const ps = problems.filter((p) => p.machineId === m.id);
    return pers.map((per) => {
      const withData = ps.filter((p) => Calc.recordOf(p.id, per.id) !== null);
      if (!withData.length) return { a: null, b: null, partial: false };
      const tot = U.sum(withData, (p) => Calc.recordOf(p.id, per.id));
      const cmpSet = withData.filter((p) => isN(p.fy26));
      const b = cmpSet.length ? U.sum(cmpSet, (p) => Calc.baseWeekly(p.fy26, S.settings.weeksPerYear)) : null;
      return { a: tot / per.W, b, partial: withData.length < ps.length || cmpSet.length < withData.length, n: withData.length, N: ps.length };
    });
  }
  function trend(o = {}) {
    const title = 'Tendencia por período · FY27 (continua) vs FY26 (punteada)';
    const pers = Calc.periods(UI.fPeriods());
    if (!pers.length) return { title, empty: 'Sin períodos FY27 válidos.' };
    const ps = UI.fProblems();
    const series = [];
    const tableRows = [];
    UI.fMachines().forEach((m) => {
      const v = machinePeriodSeries(m, pers, ps);
      if (!v.some((x) => isN(x.a))) return;
      series.push({ label: m.name + ' FY27', color: m.color, values: v.map((x) => x.a), tipFmt: (val, i) => fmt(val, 1) + ' min/sem' + (v[i].partial ? ' (parcial: ' + v[i].n + ' de ' + v[i].N + ' problemas)' : '') });
      series.push({ label: m.name + ' FY26', color: m.color, dash: true, hollow: true, values: v.map((x) => x.b), tipFmt: (val) => fmt(val, 1) + ' min/sem (base de los problemas con dato en el período)' });
      pers.forEach((per, i) => tableRows.push([m.name, per.name || U.fmtDate(per.from), fmt(v[i].b, 1), fmt(v[i].a, 1), v[i].partial ? 'Parcial' : 'Completo']));
    });
    if (!series.length) return { title, empty: 'Sin registros FY27 en los períodos seleccionados.' };
    const svg = Chart.lines(pers.map((p) => p.name || U.fmtDate(p.from)), series, { width: W(o), unit: 'min/sem', label: title, cursor: true });
    return { title, svg, table: Chart.table(['Máquina', 'Período', 'FY26 (min/sem)', 'FY27 (min/sem)', 'Cobertura'], tableRows), legend: Chart.legend(series.filter((s) => !s.dash).map((s) => ({ label: s.label.replace(' FY27', ''), color: s.color })).concat([{ label: 'FY26 (referencia)', color: '#93A8BD', dash: true }])), note: 'Cada punto suma los problemas con dato en ese período; la referencia FY26 usa exactamente el mismo conjunto. Pase el cursor o enfoque una columna para ver todos los valores.' };
  }

  /* ---------------- Evolución de pérdidas (Inicio) ---------------- */
  function evolution(o = {}) {
    const src = o.source || S.dashboard.evoSource || 'fy27';
    const r = src === 'campo' ? weekly(o) : trend(o);
    r.title = 'Evolución de pérdidas · ' + (src === 'campo' ? 'campo semanal' : 'FY27 por período');
    return r;
  }

  /* ---------------- 15.6 Mapa de calor problema × línea ---------------- */
  function heatmap(o = {}) {
    const src = o.source || CO().heatSrc || 'campo';
    const title = 'Mapa de calor problema × línea · ' + ({ campo: 'Campo (eventos por línea)', fy26: 'FY26 desagregado', fy27: 'FY27 desagregado' })[src];
    const ps = UI.fProblems();
    if (!ps.length) return { title, empty: 'Sin problemas identificados.' };
    const ms = UI.fMachines();
    const cols = [];
    ms.forEach((m) => Entities.linesOf(m.id).forEach((l) => cols.push({ id: l.id, label: m.name.replace('Máquina ', 'M.') + ' ' + l.name, machineId: m.id })));
    cols.push({ id: CFG.UNK_LINE, label: 'Sin identificar' });
    const pers = Calc.periods(UI.fPeriods()); const rg = UI.fRange();
    const cell = (row, c) => {
      const p = row.p;
      if (c.machineId && c.machineId !== p.machineId) return null;
      let value = null;
      if (src === 'campo') { const ev = Calc.events({ problemId: p.id, scope: 'linea', from: rg.from, to: rg.to }).filter((e) => e.lineIds.includes(c.id)); if (ev.length) value = U.sum(ev, (e) => e.minutes); }
      else if (src === 'fy26') { const v = p.fy26Lines[c.id]; value = isN(v) ? v : null; }
      else { const lr = S.fy27.lineRecords[p.id] || {}; const vals = pers.map((per) => (lr[per.id] || {})[c.id]).filter(isN); value = vals.length ? U.sum(vals) : null; }
      const presence = p.lineIds.includes(c.id) || S.events.some((e) => e.problemId === p.id && e.lineIds.includes(c.id));
      return { value, presence };
    };
    const rows = ps.map((p) => ({ p, label: pl(p), nav: navP(p) }));
    const svg = Chart.heatmap(rows, cols, cell, { width: W(o), label: title });
    const trows = [];
    rows.forEach((r) => cols.forEach((c) => { const v = cell(r, c); if (v && (isN(v.value) || v.presence)) trows.push([r.label, c.label, isN(v.value) ? fmt(v.value, 0) + ' min' : 'Presencia (sin minutos)']); }));
    return { title, svg, table: Chart.table(['Problema', 'Línea', 'Valor'], trows), note: 'Celda con número: minutos desagregados por línea. ● : presencia registrada sin minutos desagregados. No se reparten artificialmente minutos de máquina entre líneas.' };
  }

  /* ---------------- 15.7 Avance del proyecto ---------------- */
  function progressPhases(o = {}) {
    const title = 'Avance por fase';
    const rows = S.plan.phases.map((ph) => { const pr = Calc.phaseProgress(ph); return { label: ph.name, pr, segments: [{ value: isN(pr.pct) ? pr.pct : 0, color: '#268BDA', tip: ph.name + ': ' + (isN(pr.pct) ? fmt(pr.pct, 0) + ' % (' + pr.done + '/' + pr.total + ')' : 'sin actividades vinculadas') }] }; });
    const svg = Chart.hrows(rows, { width: W(o), unit: '% completado', max: 100, label: title, valueLabel: (r) => isN(r.pr.pct) ? fmt(r.pr.pct, 0) + ' %' : 'sin actividades' });
    return { title, svg, table: Chart.table(['Fase', 'Completado', 'Ítems'], rows.map((r) => [r.label, isN(r.pr.pct) ? fmt(r.pr.pct, 0) + ' %' : '—', r.pr.done + '/' + r.pr.total])), note: 'Avance según pasos de problemas y actividades efectivamente completados; no se calcula por transcurso del tiempo.' };
  }
  function progressProblems(o = {}) {
    const title = 'Avance por problema (pasos completados)';
    const ps = UI.fProblems(); if (!ps.length) return { title, empty: 'Sin problemas identificados.' };
    const rows = ps.map((p) => ({ label: pl(p), nav: navP(p), segments: [{ value: Calc.stepsPct(p), color: Entities.machineColor(p.machineId), tip: pl(p) + ': ' + fmt(Calc.stepsPct(p), 0) + ' %' }] })).sort((a, b) => b.segments[0].value - a.segments[0].value);
    return { title, svg: Chart.hrows(rows, { width: W(o), unit: '%', max: 100, label: title, valueLabel: (r, v) => fmt(v, 0) + ' %' }), table: Chart.table(['Problema', 'Avance'], rows.map((r) => [r.label, fmt(r.segments[0].value, 0) + ' %'])), legend: Chart.legend(UI.fMachines().map((m) => ({ label: m.name, color: m.color }))) };
  }
  function diagHours(o = {}) {
    const title = 'Diagnóstico · horas planificadas vs reales';
    const groups = S.plan.diagDays.map((d) => ({ label: 'D' + d.n, bars: [
      { label: 'Plan', segments: [{ value: d.plannedHours, color: '#3A5A7C', tip: 'Día ' + d.n + ' · planificadas: ' + fmt(d.plannedHours, 1) + ' h' }] },
      { label: 'Real', segments: [{ value: d.realHours, color: '#76C6FA', tip: 'Día ' + d.n + ' · reales: ' + (isN(d.realHours) ? fmt(d.realHours, 1) + ' h' : 'sin registrar') }] }] }));
    const plan = U.sum(S.plan.diagDays, (d) => d.plannedHours), real = U.sum(S.plan.diagDays, (d) => d.realHours);
    return { title, svg: Chart.vbars(groups, { width: W(o), unit: 'horas', label: title, height: 230 }), table: Chart.table(['Día', 'Fecha', 'Planificadas (h)', 'Reales (h)'], S.plan.diagDays.map((d) => ['Día ' + d.n, U.fmtDate(d.date), fmt(d.plannedHours, 1), isN(d.realHours) ? fmt(d.realHours, 1) : 'sin registrar'])), legend: Chart.legend([{ label: 'Planificadas', color: '#3A5A7C' }, { label: 'Reales', color: '#76C6FA' }]), sub: 'Total: ' + fmt(plan, 1) + ' h plan · ' + fmt(real, 1) + ' h reales' };
  }
  function progressEvo(o = {}) {
    const title = 'Evolución del avance general';
    const h = S.plan.progressHistory;
    if (h.length < 1) return { title, empty: 'Aún no hay historial de avance.' };
    const svg = Chart.lines(h.map((x) => U.fmtDate(x.date).slice(0, 5)), [
      { label: 'Avance simple', color: '#268BDA', values: h.map((x) => x.simple), tipFmt: (v) => fmt(v, 1) + ' %' },
      { label: 'Avance ponderado FY26', color: '#76C6FA', dash: true, values: h.map((x) => x.weighted), tipFmt: (v) => fmt(v, 1) + ' %' }], { width: W(o), unit: '%', minMax: 100, label: title });
    return { title, svg, table: Chart.table(['Fecha', 'Simple', 'Ponderado'], h.map((x) => [U.fmtDate(x.date), U.fmtPct(x.simple), U.fmtPct(x.weighted)])), legend: Chart.legend([{ label: 'Avance simple', color: '#268BDA' }, { label: 'Ponderado por pérdidas FY26', color: '#76C6FA', dash: true }]), note: 'Se registra un punto por día con modificaciones. El avance de gestión no equivale a reducción de pérdidas.' };
  }
  function solStatus(o = {}) {
    const title = 'Estado de soluciones';
    const ps = new Set(UI.fProblems().map((p) => p.id));
    const sols = S.solutions.filter((s) => ps.has(s.problemId));
    if (!sols.length) return { title, empty: 'Sin soluciones registradas.' };
    const cols = { propuesta: '#3A5A7C', planificada: '#4A78A8', en_curso: '#268BDA', piloto: '#5FA8D3', implementada: '#76C6FA', descartada: '#5B6B7E' };
    const groups = CFG.EXEC_STATUS.map((x) => { const n = sols.filter((s) => s.execStatus === x.id).length; return { label: x.name, bars: [{ segments: [{ value: n, color: cols[x.id], tip: x.name + ': ' + n }] }] }; });
    const val = CFG.VALIDATION.map((v) => [v.name, sols.filter((s) => s.validation === v.id).length]);
    return { title, svg: Chart.vbars(groups, { width: W(o), unit: 'cantidad', label: title, valueLabels: true, height: 230, bottom: 52, int: true }), table: Chart.table(['Estado de ejecución', 'Cantidad'], groups.map((g) => [g.label, g.bars[0].segments[0].value])) + Chart.table(['Validación', 'Cantidad'], val), sub: sols.length + ' soluciones' };
  }

  /* ---------------- 15.8 FY26 vs FY27 ---------------- */
  function cmpMachine(o = {}) {
    const title = 'Comparación por máquina · FY26 vs FY27 (min/sem)';
    const pers = UI.fPeriods(); const ps = UI.fProblems();
    const data = UI.fMachines().map((m) => ({ m, ag: Calc.aggregate(ps.filter((p) => p.machineId === m.id), pers) }));
    if (!data.some((d) => d.ag.mode !== 'none')) return { title, empty: 'Sin pares comparables FY26–FY27.' };
    const groups = data.map((d) => ({ label: d.m.name, bars: [
      { label: 'FY26', segments: [{ value: d.ag.mode === 'common' ? d.ag.B : null, color: U.mix(d.m.color, '#E8EFF7', 0.55), tip: d.m.name + ' · FY26: ' + fmt(d.ag.B, 1) + ' min/sem' }] },
      { label: 'FY27', segments: [{ value: d.ag.mode === 'common' ? d.ag.A : null, color: d.m.color, tip: d.m.name + ' · FY27: ' + fmt(d.ag.A, 1) + ' min/sem' + (d.ag.partial ? ' (parcial)' : '') }] }] }));
    const svg = Chart.vbars(groups, { width: W(o), unit: 'min/sem', label: title, valueLabels: true, decimals: 1, barLabels: true, bottom: 58 });
    const table = Chart.table(['Máquina', 'FY26 (min/sem)', 'FY27 (min/sem)', 'Reducción', 'Min. evitados', 'Alcance'], data.map((d) => [d.m.name, d.ag.mode === 'common' ? fmt(d.ag.B, 1) : '—', d.ag.mode === 'common' ? fmt(d.ag.A, 1) : 'No calculable', isN(d.ag.red && d.ag.red.pct) ? U.fmtPct(d.ag.red.pct) : '—', U.fmtSigned(d.ag.avoided, 0), scopeText(d.ag)]));
    return { title, svg, table, legend: Chart.legend([{ label: 'FY26 (tono claro)', color: '#B7C6D6' }, { label: 'FY27 (tono intenso)', color: '#438FE3' }]), note: 'Cada máquina se compara sobre sus períodos comunes y problemas con base FY26. Las barras ausentes indican cobertura heterogénea (ver tabla).' };
  }
  function scopeText(ag) {
    if (ag.mode === 'none') return 'Sin pares comparables';
    if (ag.mode === 'pairs') return 'Pares problema-período (sin período común)';
    return ag.included.length + ' problema(s) · ' + ag.common.length + ' período(s) común(es)' + (ag.partial ? ' · parcial' : '');
  }
  function divergent(o = {}) {
    const title = 'Cambio por problema · FY27 − FY26 (min/sem)';
    const ms = UI.fProblems().map((p) => Calc.problemMetrics(p, UI.fPeriods())).filter((m) => isN(m.var.abs));
    if (!ms.length) return { title, empty: 'Sin problemas con FY26 y FY27.' };
    ms.sort((a, b) => b.var.abs - a.var.abs || U.cmpStr(pl(a.p), pl(b.p)));
    const rows = ms.map((m) => ({ label: m.status.sym + ' ' + pl(m.p), nav: navP(m.p), segments: [{ value: m.var.abs, color: stColor(m.status.code), tip: pl(m.p) + ': ' + U.fmtSigned(m.var.abs, 1) + ' min/sem' + (isN(m.var.pct) ? ' (' + U.fmtSigned(m.var.pct, 1) + ' %)' : ' (desde cero)') + ' · ' + m.status.label }] }));
    const svg = Chart.hrows(rows, { width: W(o), unit: 'Δ min/sem (positivo = más pérdidas)', label: title, valueLabel: (r, v) => U.fmtSigned(v, 1) });
    return { title, svg, table: Chart.table(['Problema', 'Máquina', 'Δ min/sem', 'Δ %', 'Estado'], ms.map((m) => [pl(m.p), mName(m.p.machineId), U.fmtSigned(m.var.abs, 1), isN(m.var.pct) ? U.fmtSigned(m.var.pct, 1) + ' %' : 'No calculable', m.status.sym + ' ' + m.status.label])), legend: Chart.legend([{ label: '▲ Empeoró', color: CFG.SEM.worse }, { label: '■ Estable', color: CFG.SEM.stable }, { label: '▼ Mejoró', color: CFG.SEM.better }]), note: 'Ordenado de peor a mejor. Tolerancia de estabilidad: ±' + fmt(S.settings.stableTolerance, 1) + ' %.' };
  }
  function pareto27(o = {}) {
    const title = 'Pareto FY27 con referencia FY26 (min/sem)';
    const ms = UI.fProblems().map((p) => Calc.problemMetrics(p, UI.fPeriods())).filter((m) => m.hasA);
    const par = Calc.pareto(ms.map((m) => ({ id: m.p.id, label: pl(m.p), value: m.A, m })));
    if (!par.items.length || par.total <= 0) return { title, empty: 'Sin pérdidas FY27 registradas.' };
    const rows = par.items.map((x) => ({ id: x.id, label: x.label, nav: navP(x.m.p), faded: !x.inGroup, cum: x.cum,
      segments: [{ value: x.value, color: Entities.machineColor(x.m.p.machineId), tip: x.label + ' · FY27: ' + fmt(x.value, 1) + ' min/sem · acumulado ' + fmt(x.cum, 1) + ' %' }],
      marker: { value: x.m.B, tip: x.label + ' · referencia FY26: ' + fmt(x.m.B, 1) + ' min/sem' }, m: x.m }));
    const svg = Chart.hrows(rows, { width: W(o), unit: 'min/sem', label: title, panels: [{ title: '% acumulado FY27', render: Chart.cumPanel((r) => r.cum) }], valueLabel: (r) => fmt(r.m.A, 1) + (isN(r.m.var.pct) ? ' (' + U.fmtSigned(r.m.var.pct, 0) + '%)' : '') });
    return { title, svg, table: Chart.table(['Problema', 'FY27', 'FY26', 'Variación %', '% acumulado'], par.items.map((x) => [x.label, fmt(x.value, 1), fmt(x.m.B, 1), isN(x.m.var.pct) ? U.fmtSigned(x.m.var.pct, 1) + ' %' : '—', fmt(x.cum, 1) + ' %'])), legend: Chart.legend([{ label: 'FY27 (color de máquina)', color: '#438FE3' }, { label: 'Marca FY26 (contorno contrastante)', color: '#E8EFF7' }]) };
  }
  function scatterFY(o = {}) {
    const title = 'Dispersión FY26 vs FY27 (min/sem)';
    const ms = UI.fProblems().map((p) => Calc.problemMetrics(p, UI.fPeriods())).filter((m) => m.hasA && m.hasB);
    if (!ms.length) return { title, empty: 'Sin problemas con ambos datos.' };
    const pts = ms.map((m) => ({ x: m.B, y: m.A, color: Entities.machineColor(m.p.machineId), nav: navP(m.p), tip: pl(m.p) + ' · FY26 ' + fmt(m.B, 1) + ' → FY27 ' + fmt(m.A, 1) + ' min/sem · ' + m.status.label }));
    return { title, svg: Chart.scatter(pts, { width: Math.min(W(o), 640), xLabel: 'FY26 (min/sem)', yLabel: 'FY27 (min/sem)', label: title }), table: Chart.table(['Problema', 'FY26', 'FY27', 'Estado'], ms.map((m) => [pl(m.p), fmt(m.B, 1), fmt(m.A, 1), m.status.label])), legend: Chart.legend(UI.fMachines().map((m) => ({ label: m.name, color: m.color }))), note: 'Puntos bajo la diagonal: mejora. Sobre la diagonal: deterioro.' };
  }

  /* ---------------- 15.9 Turnos ---------------- */
  function shifts(o = {}) {
    const title = 'Análisis por turno · tasa de parada por hora observada';
    const rg = UI.fRange(); const ms = UI.fMachines();
    const pIds = (S.filters.problems.length || S.filters.types.length || S.filters.lines.length) ? new Set(UI.fProblems().map((p) => p.id)) : null;
    const rows = CFG.SHIFTS.map((sh) => {
      let hours = 0, minutes = 0, n = 0, warn = false;
      ms.forEach((m) => { const ob = Calc.observation(m.id, rg.from, rg.to, sh, pIds); hours += ob.hours; minutes += ob.minutes; n += ob.events; warn = warn || ob.overlapWarn; });
      const allMin = U.sum(Calc.events({ machineIds: ms.map((m) => m.id), shift: sh, from: rg.from, to: rg.to }).filter((e) => !pIds || pIds.has(e.problemId)), (e) => e.minutes);
      return { sh, hours, minutes, n, allMin, rate: hours > 0 ? minutes / hours : null, freq: hours > 0 ? n / hours : null, warn };
    });
    if (!rows.some((r) => r.hours > 0 || r.allMin > 0)) return { title, empty: 'Sin sesiones de observación ni eventos por turno.' };
    const groups = rows.map((r) => ({ label: 'Turno ' + r.sh, bars: [{ segments: [{ value: r.rate, color: '#268BDA', tip: 'Turno ' + r.sh + ': ' + (isN(r.rate) ? fmt(r.rate, 2) + ' min/h observada' : 'sin horas observadas') }] }] }));
    const svg = Chart.vbars(groups, { width: W(o), unit: 'min de parada / hora observada', label: title, valueLabels: true, decimals: 2, height: 240 });
    const table = Chart.table(['Turno', 'Horas observadas', 'Min. en observación', 'Eventos', 'Tasa (min/h)', 'Frecuencia (ev/h)', 'Min. totales registrados'], rows.map((r) => ['Turno ' + r.sh, fmt(r.hours, 1) + (r.warn ? ' ⚠' : ''), fmt(r.minutes, 0), r.n, isN(r.rate) ? fmt(r.rate, 2) : 'Sin horas', isN(r.freq) ? fmt(r.freq, 2) : 'Sin horas', fmt(r.allMin, 0)]));
    return { title, svg, table, note: 'Las diferencias de minutos absolutos no son evidencia suficiente cuando las horas observadas difieren: compare tasas. ⚠ = posible superposición de sesiones sin horario. Desagregue con los filtros globales (máquina, problema, período).' };
  }

  /* ---------------- 15.10 Discrepancias ---------------- */
  function discrepancies(o = {}) {
    const title = 'Discrepancias · registros oficiales vs observación de campo';
    const pers = Calc.periods(UI.fPeriods());
    const rg = pers.length ? { from: pers.map((p) => p.from).sort()[0], to: pers.map((p) => p.to).sort().slice(-1)[0] } : { from: null, to: null };
    const rows = UI.fMachines().map((m) => {
      const ps = UI.fProblems().filter((p) => p.machineId === m.id);
      const ag = Calc.aggregate(ps, UI.fPeriods());
      let offMin = 0, offW = 0; pers.forEach((per) => { const vals = ps.map((p) => Calc.recordOf(p.id, per.id)).filter((v) => v !== null); if (vals.length) { offMin += U.sum(vals); offW += per.W; } });
      const ob = Calc.observation(m.id, rg.from, rg.to);
      const calH = rg.from ? U.daysInclusive(rg.from, rg.to) * 24 : null;
      const opH = isN(m.opHoursWeek) ? m.opHoursWeek : null;
      const offRate = offW > 0 ? offMin / offW : null;
      const fieldWeekEq = isN(ob.rate) && isN(opH) ? ob.rate * opH : null;
      return { m, offRate, offMin, ob, coverage: calH && ob.hours ? ob.hours / calH * 100 : null, fieldWeekEq, diffAbs: isN(fieldWeekEq) && isN(offRate) ? fieldWeekEq - offRate : null, diffPct: isN(fieldWeekEq) && offRate > 0 ? (fieldWeekEq - offRate) / offRate * 100 : null, ag };
    });
    const any = rows.some((r) => isN(r.offRate) || r.ob.hours > 0);
    if (!any) return { title, empty: 'Sin registros oficiales FY27 ni sesiones de observación para comparar.' };
    const conv = rows.filter((r) => isN(r.diffAbs));
    let svg = '';
    if (conv.length) {
      const groups = conv.map((r) => ({ label: r.m.name, bars: [
        { label: 'Oficial', segments: [{ value: r.offRate, color: U.mix(r.m.color, '#E8EFF7', 0.5), tip: r.m.name + ' · oficial: ' + fmt(r.offRate, 1) + ' min/sem' }] },
        { label: 'Campo', segments: [{ value: r.fieldWeekEq, color: r.m.color, tip: r.m.name + ' · campo convertido: ' + fmt(r.fieldWeekEq, 1) + ' min/sem' }] }] }));
      svg = Chart.vbars(groups, { width: W(o), unit: 'min/sem (campo convertido con horas operativas declaradas)', label: title, valueLabels: true, decimals: 1, barLabels: true, bottom: 58 });
    }
    const table = Chart.table(['Máquina', 'Oficial FY27 (min/sem)', 'Oficial período (min)', 'Campo: min observados', 'Horas observadas', 'Campo (min/h)', 'Cobertura calendario', 'Campo convertido (min/sem)', 'Dif. absoluta', 'Dif. normalizada'],
      rows.map((r) => [r.m.name, fmt(r.offRate, 1), fmt(r.offMin, 0), fmt(r.ob.minutes, 0), fmt(r.ob.hours, 1), isN(r.ob.rate) ? fmt(r.ob.rate, 2) : '—', isN(r.coverage) ? fmt(r.coverage, 1) + ' %' : '—', isN(r.fieldWeekEq) ? fmt(r.fieldWeekEq, 1) : 'Requiere horas operativas/sem', isN(r.diffAbs) ? U.fmtSigned(r.diffAbs, 1) : '—', isN(r.diffPct) ? U.fmtSigned(r.diffPct, 1) + ' %' : '—']));
    return { title, svg: svg || '<p class="muted small">Las tasas se muestran por separado: los registros oficiales están en min/semana y la observación en min/hora observada. Para convertirlas legítimamente, declare las horas operativas por semana de cada máquina en Configuración.</p>', table, sub: rg.from ? 'Intervalo ' + U.fmtDate(rg.from) + ' – ' + U.fmtDate(rg.to) : 'Todos los períodos', note: 'No se extrapolan observaciones cortas a toda la semana. La cobertura calendario indica qué fracción del intervalo fue observada.' };
  }

  /* ---------------- 15.11 Control estadístico ---------------- */
  function spcSeriesOptions() {
    const out = [];
    UI.fMachines().forEach((m) => {
      out.push({ id: 'fy27m:' + m.id, name: m.name + ' · FY27 ritmo por período (I-MR)' });
      out.push({ id: 'obs:' + m.id, name: m.name + ' · Campo: min/h por semana observada (I-MR)' });
      out.push({ id: 'xr:' + m.id, name: m.name + ' · Campo: subgrupos semanales de sesiones (X̄-R)' });
      out.push({ id: 'u:' + m.id, name: m.name + ' · Campo: eventos por hora observada (gráfico u)' });
    });
    UI.fProblems().forEach((p) => out.push({ id: 'fy27p:' + p.id, name: pl(p) + ' · FY27 ritmo por período (I-MR)' }));
    return out;
  }
  function spcData(key) {
    const [kind, id] = key.split(':');
    if (kind === 'fy27m' || kind === 'fy27p') {
      const pers = Calc.periods();
      const pts = [];
      pers.forEach((per) => {
        const ps = kind === 'fy27p' ? [Entities.problem(id)].filter(Boolean) : Entities.activeProblems().filter((p) => p.machineId === id);
        const vals = ps.map((p) => Calc.recordOf(p.id, per.id));
        if (ps.length && vals.every((v) => v !== null)) pts.push({ label: per.name || U.fmtDate(per.from), x: U.sum(vals) / per.W });
      });
      return { type: 'imr', unit: 'min/sem', pts, note: kind === 'fy27m' ? 'Solo períodos con dato para todos los problemas de la máquina (comparables).' : '' };
    }
    const dates = S.sessions.filter((s) => s.machineId === id).map((s) => s.date).filter(U.isISO).sort();
    if (!dates.length) return { type: kind === 'u' ? 'u' : kind === 'xr' ? 'xr' : 'imr', pts: [], unit: '' };
    const weeks = Calc.weeksBetween(dates[0], dates[dates.length - 1]);
    if (kind === 'obs') {
      const pts = weeks.map((w) => { const ob = Calc.observation(id, w, U.addDays(w, 6)); return ob.hours > 0 ? { label: U.fmtDate(w).slice(0, 5), x: ob.rate } : null; }).filter(Boolean);
      return { type: 'imr', unit: 'min/h observada', pts };
    }
    if (kind === 'u') {
      const pts = weeks.map((w) => { const ob = Calc.observation(id, w, U.addDays(w, 6)); return ob.hours > 0 ? { label: U.fmtDate(w).slice(0, 5), c: ob.events, n: ob.hours } : null; }).filter(Boolean);
      return { type: 'u', unit: 'eventos/h', pts };
    }
    // X̄-R: cada sesión es una observación (tasa min/h); subgrupo = semana; tamaño constante requerido.
    const groups = weeks.map((w) => {
      const ss = S.sessions.filter((s) => s.machineId === id && Calc.inRange(s.date, w, U.addDays(w, 6)));
      const rates = ss.map((s) => { const h = Calc.sessionHours(s); if (!(h > 0)) return null; const ev = S.events.filter((e) => e.machineId === id && (e.scope || 'maquina') === 'maquina' && e.date === s.date && (!s.from || !e.time || (e.time >= s.from && e.time <= s.to))); return U.sum(ev, (e) => e.minutes) / h; }).filter(isN);
      return { label: U.fmtDate(w).slice(0, 5), g: rates };
    }).filter((x) => x.g.length);
    const sizes = {}; groups.forEach((x) => { sizes[x.g.length] = (sizes[x.g.length] || 0) + 1; });
    const n = Number(Object.keys(sizes).sort((a, b) => sizes[b] - sizes[a] || b - a)[0] || 0);
    return { type: 'xr', unit: 'min/h por sesión', pts: groups.filter((x) => x.g.length === n), n, dropped: groups.length - groups.filter((x) => x.g.length === n).length };
  }
  function spc(o = {}) {
    const key = o.key || CO().spcKey || (spcSeriesOptions()[0] || {}).id;
    const title = 'Control estadístico de procesos';
    if (!key) return { title, empty: 'Sin series disponibles.' };
    const d = spcData(key);
    const base = S.spcBaselines.find((b) => b.key === key);
    let r;
    if (d.type === 'imr') r = SPC.imr(d.pts.map((p) => p.x), base && base.ref);
    else if (d.type === 'u') r = SPC.uChart(d.pts.map((p) => p.c), d.pts.map((p) => p.n), base && base.ref);
    else r = SPC.xbarR(d.pts.map((p) => p.g), base && base.ref);
    const name = (spcSeriesOptions().find((x) => x.id === key) || {}).name || key;
    if (!r.ok) return { title, key, name, empty: 'No se genera el gráfico: ' + r.reason, d };
    let values, ucl, lcl, labels = d.pts.map((p) => p.label);
    if (d.type === 'imr') { values = d.pts.map((p) => p.x); ucl = r.ucl; lcl = r.lcl; }
    else if (d.type === 'u') { values = r.points.map((p) => p.u); ucl = r.points.map((p) => p.ucl); lcl = r.points.map((p) => p.lcl); }
    else { values = r.means; ucl = r.ucl; lcl = r.lcl; }
    const sig = SPC.signals(values, r.cl, ucl, lcl);
    const series = [{ label: d.type === 'xr' ? 'X̄ semanal' : 'Valor', color: '#76C6FA', values, signals: sig.map((s) => s.i), tipFmt: (v) => fmt(v, 2) + ' ' + d.unit }];
    const hl = [{ value: r.cl, label: 'LC ' + fmt(r.cl, 2), cls: 'c-cl' }];
    if (!Array.isArray(ucl)) { hl.push({ value: ucl, label: 'LSC ' + fmt(ucl, 2), cls: 'c-ucl' }); hl.push({ value: lcl, label: 'LIC ' + fmt(lcl, 2) + (r.lclTrunc ? ' (truncado en 0)' : ''), cls: 'c-ucl' }); }
    else { series.push({ label: 'LSC', color: '#E36D78', dash: true, values: ucl }); series.push({ label: 'LIC', color: '#E36D78', dash: true, values: lcl }); }
    const svg = Chart.lines(labels, series, { width: W(o), unit: d.unit, label: title, hlines: hl, height: 270 });
    let svg2 = '';
    if (d.type === 'imr') { const mr = values.map((v, i) => i ? Math.abs(v - values[i - 1]) : null); svg2 = Chart.lines(labels, [{ label: 'Rango móvil', color: '#93A8BD', values: mr }], { width: W(o), unit: 'Rango móvil', height: 170, hlines: [{ value: r.mrbar, label: 'MR̄ ' + fmt(r.mrbar, 2), cls: 'c-cl' }, { value: r.mrUcl, label: 'LSC ' + fmt(r.mrUcl, 2), cls: 'c-ucl' }] }); }
    if (d.type === 'xr') svg2 = Chart.lines(labels, [{ label: 'Rango', color: '#93A8BD', values: r.ranges }], { width: W(o), unit: 'Rango R', height: 170, hlines: [{ value: r.rbar, label: 'R̄ ' + fmt(r.rbar, 2), cls: 'c-cl' }, { value: r.rUcl, label: 'LSC ' + fmt(r.rUcl, 2), cls: 'c-ucl' }] });
    const methodTxt = { imr: 'Individuales y rango móvil (I-MR): observaciones individuales comparables. LSC/LIC = X̄ ± 2,66·MR̄.', u: 'Gráfico u: recuentos de eventos con su exposición (horas observadas). LSC/LIC = ū ± 3·√(ū/n).', xr: 'X̄-R: subgrupos racionales semanales de tamaño constante n=' + d.n + ' (A2=' + (SPC.K[d.n] || {}).A2 + ').' + (d.dropped ? ' Se excluyeron ' + d.dropped + ' semana(s) con tamaño distinto.' : '') }[d.type];
    const table = Chart.table(['Punto', 'Valor', 'LSC', 'LIC', 'Señal'], values.map((v, i) => [labels[i], fmt(v, 3), fmt(Array.isArray(ucl) ? ucl[i] : ucl, 3), fmt(Array.isArray(lcl) ? lcl[i] : lcl, 3), (sig.find((s) => s.i === i) || {}).rule || '—']));
    return { title, key, name, svg: svg + svg2, table, sub: r.method + ' · ' + r.status, base, r, d, sig,
      note: esc(methodTxt) + ' Límites de control (variación del proceso), no de especificación. Referencia: ' + (base ? 'línea base fijada el ' + U.fmtDateTime(base.created) + ' con ' + base.ref.n + ' puntos' : 'todos los puntos actuales (' + (r.ref.n || values.length) + ')') + '. Señales: ' + (sig.length ? sig.map((s) => labels[s.i] + ' – ' + s.rule).join('; ') : 'ninguna') + '.' };
  }

  /* ---------------- Ranking combinado ---------------- */
  function ranking(o = {}) {
    const rk = Score.ranking(UI.fProblems(), { periodIds: UI.fPeriods(), range: UI.fRange() });
    const title = 'Ranking combinado Score + pérdidas';
    if (!rk.combined.length) return { title, empty: rk.weightsValid ? 'Sin problemas con Score completo y pérdidas en la fuente ' + rk.label + '.' : 'Los pesos del ranking no suman 100 %.', rk };
    const list = rk.combined.slice(0, o.limit || 15);
    const rows = list.map((r, i) => ({ label: (i + 1) + '. ' + pl(r.p), nav: navP(r.p), segments: [
      { value: r.cS, color: '#268BDA', tip: pl(r.p) + ' · aporte Score: ' + fmt(r.cS, 1) + ' (Score ' + fmt(r.score, 1) + ')' },
      { value: r.cL, color: '#76C6FA', tip: pl(r.p) + ' · aporte pérdidas: ' + fmt(r.cL, 1) + ' (normalizadas ' + fmt(r.nl, 1) + ')' }] }));
    const svg = Chart.hrows(rows, { width: W(o), unit: 'puntos de prioridad (0–100)', max: 100, label: title, valueLabel: (r, v) => fmt(v, 1) });
    const table = Chart.table(['#', 'Problema', 'Máquina', 'Score', 'Pérdidas', 'Pérd. normalizadas', 'Prioridad'], rk.combined.map((r, i) => [i + 1, { html: '<a href="#" data-nav="' + navP(r.p) + '">' + esc(pl(r.p)) + '</a>' }, mName(r.p.machineId), fmt(r.score, 1), fmt(r.value, 1), fmt(r.nl, 1), fmt(r.priority, 1)]));
    return { title, svg, table, rk, legend: Chart.legend([{ label: 'Aporte Score (' + rk.weights.ws + ' %)', color: '#268BDA' }, { label: 'Aporte pérdidas normalizadas (' + rk.weights.wl + ' %)', color: '#76C6FA' }]), sub: 'Fuente: ' + rk.label, note: 'Las pérdidas influyen dos veces de forma deliberada: como criterio del Score y como componente independiente. Universo de normalización: ' + rk.byLoss.length + ' problema(s) con datos' + (UI.filtersActive() ? ' según filtros activos (los resultados pueden variar por ese motivo)' : '') + '. Desempate: mayores pérdidas, luego Score y nombre. ' + (rk.pending.length ? rk.pending.length + ' problema(s) pendientes de evaluación o sin pérdidas.' : '') };
  }

  const REG = {
    g_pareto: { name: 'Pareto de problemas', f: pareto }, g_types: { name: 'Pérdidas por tipo', f: byType }, g_machines: { name: 'Pérdidas por máquina', f: byMachine },
    g_dumbbell: { name: 'Partida vs actualidad', f: dumbbell }, g_weekly: { name: 'Evolución semanal (campo)', f: weekly }, g_heatmap: { name: 'Mapa de calor problema × línea', f: heatmap },
    g_phases: { name: 'Avance por fase', f: progressPhases }, g_probprog: { name: 'Avance por problema', f: progressProblems }, g_diag: { name: 'Diagnóstico: horas', f: diagHours },
    g_progevo: { name: 'Evolución del avance', f: progressEvo }, g_solstatus: { name: 'Estado de soluciones', f: solStatus },
    g_cmp_machine: { name: 'FY26 vs FY27 por máquina', f: cmpMachine }, g_divergent: { name: 'Cambio por problema (divergente)', f: divergent },
    g_pareto27: { name: 'Pareto FY27 con referencia FY26', f: pareto27 }, g_scatter: { name: 'Dispersión FY26 vs FY27', f: scatterFY }, g_trend: { name: 'Tendencia por período', f: trend },
    g_shift: { name: 'Análisis por turno', f: shifts }, g_discrepancy: { name: 'Discrepancias oficial vs campo', f: discrepancies }, g_spc: { name: 'Control estadístico', f: spc },
    g_ranking: { name: 'Ranking combinado', f: ranking }, g_evolution: { name: 'Evolución de pérdidas', f: evolution }
  };
  function get(id, o) { const r = REG[id]; if (!r) return { title: id, empty: 'Gráfico no disponible' }; try { return r.f(o || {}); } catch (e) { console.error(e); return { title: r.name, empty: 'Error al generar: ' + e.message }; } }
  return { REG, get, lossOf, unitOf, spcSeriesOptions, machinePeriodSeries, scopeText, SRC };
})();
