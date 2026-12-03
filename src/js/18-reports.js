/* =====================================================================
   MÓDULO 16 · GENERADOR DE INFORMES Y MODO PRESENTACIÓN
   Impresión / PDF mediante el navegador. Informes históricos inmutables
   (se guarda el HTML renderizado y una copia de los datos utilizados).
   ===================================================================== */
const Reports = (() => {
  const esc = U.esc, fmt = U.fmt, isN = U.isNum, ic = U.icon;
  const { btn, iconBtn, opts } = UI;
  const st = UI.st;
  const TEMPLATES = [
    { id: 'semanal', name: 'Informe semanal' }, { id: 'mensual', name: 'Informe mensual' }, { id: 'problema', name: 'Análisis de problema' },
    { id: 'propuesta', name: 'Propuesta de solución' }, { id: 'final', name: 'Informe final' }
  ];
  const SEC_TYPES = [
    { id: 'text', name: 'Texto' }, { id: 'kpis', name: 'Indicadores (KPIs)' }, { id: 'chart', name: 'Gráfico' }, { id: 'table', name: 'Tabla' },
    { id: 'layout', name: 'Layout de planta' }, { id: 'log', name: 'Bitácora' }, { id: 'problem', name: 'Problema (análisis)' }, { id: 'solutions', name: 'Soluciones' }
  ];
  const TABLES = [{ id: 'acciones', name: '¿Las acciones funcionan?' }, { id: 'problemas', name: 'Listado de problemas' }, { id: 'soluciones', name: 'Listado de soluciones' }, { id: 'eventos', name: 'Eventos de campo del período' }, { id: 'pendientes', name: 'Pendientes' }, { id: 'ideas', name: 'Banco de ideas' }];
  const sec = (type, title, o = {}) => Object.assign({ id: U.uid('sec'), type, title, text: '', hidden: false, opt: {} }, o);

  function fromTemplate(t) {
    const today = U.todayISO();
    const wk = U.addDays(today, -6), mo = U.addDays(today, -30);
    const first = Entities.activeProblems()[0];
    const base = { id: U.uid('rep'), template: t, title: TEMPLATES.find((x) => x.id === t).name, cover: { title: TEMPLATES.find((x) => x.id === t).name, subtitle: 'Proyecto PPP Empaque · Mejora continua', author: '', date: today, logo: true }, sections: [] };
    const S1 = base.sections;
    if (t === 'semanal') S1.push(sec('text', 'Resumen de la semana'), sec('kpis', 'Indicadores', { opt: { kpis: ['fy26Weekly', 'fy27Weekly', 'reduction', 'avoided', 'progress', 'nOverdue'] } }), sec('chart', 'Evolución semanal', { opt: { chart: 'g_weekly' } }), sec('chart', 'Pareto', { opt: { chart: 'g_pareto' } }), sec('log', 'Bitácora de la semana', { opt: { from: wk, to: today } }), sec('table', 'Eventos de la semana', { opt: { table: 'eventos', from: wk, to: today } }), sec('table', 'Pendientes', { opt: { table: 'pendientes' } }), sec('text', 'Próximos pasos'));
    if (t === 'mensual') S1.push(sec('text', 'Resumen ejecutivo'), sec('kpis', 'Indicadores', { opt: { kpis: KPI_DEFS.slice(0, 8).map((k) => k[0]) } }), sec('chart', 'Comparación FY26 vs FY27', { opt: { chart: 'g_cmp_machine' } }), sec('chart', 'Cambio por problema', { opt: { chart: 'g_divergent' } }), sec('chart', 'Tendencia por período', { opt: { chart: 'g_trend' } }), sec('table', '¿Las acciones funcionan?', { opt: { table: 'acciones' } }), sec('chart', 'Avance por fase', { opt: { chart: 'g_phases' } }), sec('log', 'Bitácora del mes', { opt: { from: mo, to: today } }), sec('text', 'Conclusiones'));
    if (t === 'problema') S1.push(sec('problem', 'Análisis del problema', { opt: { problemId: first ? first.id : '' } }), sec('chart', 'Pareto', { opt: { chart: 'g_pareto' } }), sec('text', 'Conclusiones del análisis'));
    if (t === 'propuesta') S1.push(sec('text', 'Contexto'), sec('problem', 'Problema', { opt: { problemId: first ? first.id : '' } }), sec('solutions', 'Soluciones propuestas', { opt: { problemId: first ? first.id : '' } }), sec('text', 'Beneficios esperados (estimaciones)'), sec('text', 'Solicitud de aprobación'));
    if (t === 'final') S1.push(sec('text', 'Resumen ejecutivo'), sec('kpis', 'Resultados', { opt: { kpis: ['fy26Annual', 'fy26Weekly', 'fy27Weekly', 'reduction', 'avoided', 'projection', 'nResolved', 'nSolImpl'] } }), sec('layout', 'Layout del sector'), sec('chart', 'Pareto de problemas', { opt: { chart: 'g_pareto' } }), sec('chart', 'Partida vs actualidad', { opt: { chart: 'g_dumbbell' } }), sec('chart', 'Comparación por máquina', { opt: { chart: 'g_cmp_machine' } }), sec('table', '¿Las acciones funcionan?', { opt: { table: 'acciones' } }), sec('solutions', 'Soluciones implementadas', { opt: { problemId: '' } }), sec('text', 'Estandarización y lecciones aprendidas'), sec('text', 'Conclusiones'));
    return base;
  }

  /* ---------- Renderizado (tema claro de impresión) ---------- */
  function kpiBlock(ids) {
    const ps = UI.fProblems(); const ag = Calc.aggregate(ps, UI.fPeriods()); const pr = Calc.progress(ps);
    const ms = ps.map((p) => Calc.problemMetrics(p, UI.fPeriods()));
    const pid = new Set(ps.map((p) => p.id)); const sols = S.solutions.filter((s) => pid.has(s.problemId));
    const eco = isN(ag.avoided) ? Calc.economic(ag.avoided) : null;
    const v = {
      fy26Annual: ps.some((p) => isN(p.fy26)) ? fmt(U.sum(ps, (p) => p.fy26), 0) + ' min/año' : '—',
      fy26Weekly: ps.some((p) => isN(p.fy26)) ? fmt(U.sum(ps.filter((p) => isN(p.fy26)), (p) => p.fy26 / S.settings.weeksPerYear), 1) + ' min/sem' : '—',
      fy27Weekly: ag.mode === 'common' ? fmt(ag.A, 1) + ' min/sem' : '—', reduction: ag.red && isN(ag.red.pct) ? U.fmtPct(ag.red.pct) : '—',
      avoided: isN(ag.avoided) ? U.fmtSigned(ag.avoided, 0) + ' min' : '—', progress: isN(pr.simple) ? fmt(pr.simple, 0) + ' %' + (isN(pr.weighted) ? ' (pond. ' + fmt(pr.weighted, 0) + ' %)' : '') : '—',
      nProblems: String(ps.length), nResolved: String(ps.filter((p) => p.status === 'resuelto').length), nReopened: String(ps.filter((p) => p.status === 'reabierto').length),
      nWorse: String(ms.filter((m) => m.status.code === 'worse').length), nSolImpl: String(sols.filter((s) => s.execStatus === 'implementada').length),
      nSolPending: String(sols.filter((s) => s.execStatus === 'implementada' && s.validation === 'pendiente').length), nOverdue: String(Sol.overdue().length), nUpcoming: String(Sol.upcoming(7).length),
      projection: isN(ag.projection) ? fmt(ag.projection, 0) + ' min/año (estimación)' : '—', economic: eco && isN(eco.saving) ? fmt(eco.saving, 0) + ' ' + esc(eco.currency) + ' (estimación)' : '—'
    };
    const names = new Map(KPI_DEFS);
    return '<div class="r-kpis">' + (ids || []).map((k) => '<div class="r-kpi"><span>' + esc(names.get(k)) + '</span><strong>' + v[k] + '</strong></div>').join('') + '</div><p class="r-note">Alcance de la comparación: ' + esc(Charts.scopeText(ag)) + '.</p>';
  }
  function tableBlock(o) {
    if (o.table === 'acciones') return Views.actionsTable();
    if (o.table === 'problemas') return Chart.table(['Problema', 'Máquina', 'Estado', 'Responsable', 'FY26 (min/año)', 'FY27 (min/sem)', 'Score', 'Avance'], UI.fProblems().map((p) => { const m = Calc.problemMetrics(p, UI.fPeriods()); const s = Score.of(p).score; return [Entities.problemLabel(p), Entities.machine(p.machineId).name, UI.probStatusName(p.status), p.owner || '—', fmt(p.fy26, 0), fmt(m.A, 1), s === null ? 'Pendiente' : fmt(s, 1), fmt(m.steps, 0) + ' %']; }));
    if (o.table === 'soluciones') return Chart.table(['Solución', 'Problema', 'Responsable', 'Ejecución', 'Aprobación', 'Validación'], S.solutions.map((s) => [s.desc || '—', Entities.problemLabel(Entities.problem(s.problemId)), s.owner || '—', UI.nameOf(CFG.EXEC_STATUS, s.execStatus), UI.nameOf(CFG.APPROVAL, s.approval.status), UI.nameOf(CFG.VALIDATION, s.validation)]));
    if (o.table === 'eventos') return Chart.table(['Fecha', 'Máquina', 'Problema', 'Alcance', 'Turno', 'Minutos', 'Observaciones'], S.events.filter((e) => Calc.inRange(e.date, o.from, o.to)).sort((a, b) => U.cmpStr(a.date + a.time, b.date + b.time)).map((e) => [U.fmtDate(e.date) + ' ' + (e.time || ''), Entities.machine(e.machineId).name, Entities.problemLabel(Entities.problem(e.problemId)), e.scope === 'linea' ? 'Línea' : 'Máquina', String(e.shift), fmt(e.minutes, 0), e.obs || '']));
    if (o.table === 'pendientes') return Chart.table(['Actividad', 'Responsable', 'Prioridad', 'Fecha límite', 'Estado'], S.plan.todos.map((t) => [t.text, t.owner || '—', UI.nameOf(CFG.PRIORITY, t.priority), U.fmtDate(t.due), UI.nameOf(CFG.TODO_STATUS, t.status)]));
    if (o.table === 'ideas') return Chart.table(['Fecha', 'Idea', 'Máquina', 'Tipo', 'Etiquetas', 'Prioridad', 'Estado'], (S.ideas || []).filter((x) => !x.discarded).map((x) => [U.fmtDate(x.date), x.text, x.machineId ? Entities.machine(x.machineId).name : '—', x.type ? UI.nameOf(CFG.TYPES, x.type) : '—', x.tags.join(', ') || '—', UI.nameOf(CFG.PRIORITY, x.priority), UI.nameOf(Ideas.STATUS, Ideas.status(x))]), { leftAll: true });
    return '';
  }
  function problemBlock(id) {
    const p = Entities.problem(id); if (!p) return '<p class="r-note">Seleccione un problema.</p>';
    const m = Calc.problemMetrics(p, UI.fPeriods()); const sc = Score.of(p);
    const ish = p.ishikawa.branches.filter((b) => b.causes.length).map((b) => '<li><strong>' + esc(b.name) + ':</strong> ' + b.causes.map((c) => esc(c.text) + ' (' + esc(c.state || 'sospechada') + ')').join('; ') + '</li>').join('');
    return '<h3>' + esc(Entities.problemLabel(p)) + ' · ' + esc(Entities.machine(p.machineId).name) + '</h3><p>' + esc(p.desc) + '</p>' +
      Chart.table(['Indicador', 'Valor'], [['Estado', UI.probStatusName(p.status)], ['Responsable', p.owner || '—'], ['Líneas', p.lineIds.map(Entities.lineName).join(', ') || '—'], ['Tipos', p.types.map((t) => UI.nameOf(CFG.TYPES, t)).join(', ') || '—'], ['FY26', fmt(p.fy26, 0) + ' min/año (' + fmt(m.B, 1) + ' min/sem)'], ['FY27', fmt(m.A, 1) + ' min/sem'], ['Reducción', m.red.kind === 'fromZero' ? 'No calculable (base 0)' : U.fmtPct(m.red.pct)], ['Estado vs FY26', m.status.sym + ' ' + m.status.label], ['Score', sc.score === null ? 'Pendiente' : fmt(sc.score, 1)], ['Avance', fmt(m.steps, 0) + ' %']], { leftAll: true }) +
      (p.whys.some(Boolean) ? '<h4>Cinco porqués</h4><ol>' + p.whys.filter(Boolean).map((w) => '<li>' + esc(w) + '</li>').join('') + '</ol>' : '') +
      '<p><strong>Causa raíz:</strong> ' + esc(p.rootCause || '—') + ' (' + (p.rootVerified ? 'verificada' : 'sospechada') + ')</p>' + (ish ? '<h4>Ishikawa</h4><ul>' + ish + '</ul>' : '') +
      (p.evidence.length ? '<h4>Evidencias</h4>' + Chart.table(['Fecha', 'Origen', 'Observación', 'Conclusión'], p.evidence.map((e) => [U.fmtDate(e.date), e.origin, e.obs, e.concl]), { leftAll: true }) : '');
  }
  function solutionsBlock(pid) {
    const sols = S.solutions.filter((s) => !pid || s.problemId === pid);
    if (!sols.length) return '<p class="r-note">Sin soluciones.</p>';
    return sols.map((s) => { const v = Sol.validate(s); return '<div class="r-sol"><h4>' + esc(s.desc || '(sin descripción)') + '</h4><p>Problema: ' + esc(Entities.problemLabel(Entities.problem(s.problemId))) + ' · Responsable: ' + esc(s.owner || '—') + ' · Ejecución: ' + esc(UI.nameOf(CFG.EXEC_STATUS, s.execStatus)) + ' · Aprobación: ' + esc(UI.nameOf(CFG.APPROVAL, s.approval.status)) + (s.approval.by ? ' (' + esc(s.approval.by) + ')' : '') + ' · Validación: ' + esc(UI.nameOf(CFG.VALIDATION, s.validation)) + '</p>' + (isN(s.expectedRed) ? '<p>Reducción esperada: ' + fmt(s.expectedRed, 0) + ' % (estimación)</p>' : '') + (v.ok ? '<p>Antes ' + fmt(v.before, 2) + ' → después ' + fmt(v.after, 2) + ' ' + esc(v.unit) + ' (' + U.fmtPct(v.pct) + ')' + (v.concurrent.length ? ' · efecto conjunto con otras soluciones' : '') + '</p>' : '') + (s.std.procedure ? '<p><strong>Estandarización:</strong> ' + esc(s.std.procedure) + '</p>' : '') + '</div>'; }).join('');
  }
  /** Secciones imprimibles: las de texto vacías se omiten. */
  function printable(d) { return d.sections.filter((s) => !s.hidden && !(s.type === 'text' && !String(s.text || '').trim())); }
  const para = (t) => esc(t).split(/\n{2,}/).map((x) => '<p>' + x.replace(/\n/g, '<br>') + '</p>').join('');
  function sectionHtml(s, n) {
    const o = s.opt || {};
    let body = '', cls = 'rs-' + s.type;
    if (s.type === 'text') body = '<div class="r-text' + (String(s.text).length > 700 ? ' r-cols' : '') + '">' + para(s.text) + '</div>';
    else if (s.type === 'kpis') body = kpiBlock(o.kpis);
    else if (s.type === 'chart') {
      const ch = Charts.get(o.chart, { width: 860, key: o.key });
      body = ch.empty ? '<p class="r-note">' + esc(ch.empty) + '</p>' :
        '<figure class="r-fig"><figcaption class="r-figcap">' + esc(ch.title || '') + (ch.sub ? ' <span>· ' + esc(ch.sub) + '</span>' : '') + '</figcaption>' + (ch.legend || '') + '<div class="r-svg">' + ch.svg + '</div>' + (ch.note ? '<p class="r-note">' + ch.note + '</p>' : '') + '</figure>' + (o.withTable ? '<div class="r-table">' + ch.table + '</div>' : '');
    }
    else if (s.type === 'table') body = tableBlock(o);
    else if (s.type === 'layout') body = '<figure class="r-fig">' + Layout.staticSvg() + '</figure>';
    else if (s.type === 'log') { const ls = S.log.filter((x) => Calc.inRange(x.date, o.from, o.to)).sort((a, b) => U.cmpStr(a.date, b.date)); body = ls.length ? ls.map((x) => '<div class="r-log"><strong>' + U.fmtDate(x.date) + (isN(x.hours) ? ' · ' + fmt(x.hours, 1) + ' h' : '') + '</strong>' + ['activities|Actividades', 'meetings|Reuniones', 'decisions|Decisiones', 'results|Resultados', 'obs|Observaciones', 'next|Próximos pasos'].map((y) => { const [k, l] = y.split('|'); return x[k] ? '<p><em>' + l + ':</em> ' + esc(x[k]) + '</p>' : ''; }).join('') + '</div>').join('') : '<p class="r-note">Sin entradas de bitácora en el intervalo.</p>'; }
    else if (s.type === 'problem') body = problemBlock(o.problemId);
    else if (s.type === 'solutions') body = solutionsBlock(o.problemId);
    const intro = s.type !== 'text' && s.text ? '<div class="r-text r-intro">' + para(s.text) + '</div>' : '';
    return '<section class="r-sec ' + cls + '"><header class="r-sh"><span class="r-num">' + String(n).padStart(2, '0') + '</span><h2>' + twoTone(s.title || UI.nameOf(SEC_TYPES, s.type)) + '</h2></header>' + intro + body + '</section>';
  }
  function filtersText() {
    const f = S.filters; const parts = [];
    if (f.machines.length) parts.push('Máquinas: ' + f.machines.map((id) => (Entities.machine(id) || {}).name).join(', '));
    if (f.periods.length) parts.push('Períodos: ' + f.periods.map((id) => (U.byId(S.fy27.periods, id) || {}).name).join(', '));
    if (f.types.length) parts.push('Tipos: ' + f.types.map((t) => UI.nameOf(CFG.TYPES, t)).join(', '));
    if (f.problems.length) parts.push(f.problems.length + ' problema(s) seleccionados');
    if (f.lines.length) parts.push(f.lines.length + ' línea(s)');
    return parts.join(' · ');
  }
  /** Título en dos tonos: primera palabra en azul, resto en tinta (estilo editorial). */
  function twoTone(t) {
    const w = String(t || '').trim().split(/\s+/);
    if (w.length < 2) return '<span class="r-acc">' + esc(t) + '</span>';
    return '<span class="r-acc">' + esc(w[0]) + '</span> ' + esc(w.slice(1).join(' '));
  }
  /** Cifras clave para el índice (calculadas con el mismo módulo que la app). */
  function keyStats() {
    const ps = UI.fProblems(); const ag = Calc.aggregate(ps, UI.fPeriods()); const pr = Calc.progress(ps);
    const withB = ps.filter((p) => isN(p.fy26));
    const out = [];
    out.push([withB.length ? fmt(U.sum(withB, (p) => p.fy26 / S.settings.weeksPerYear), 0) : '—', 'min/sem de partida (FY26)']);
    out.push([ag.mode === 'common' ? fmt(ag.A, 0) : '—', 'min/sem actuales (FY27)']);
    out.push([ag.red && isN(ag.red.pct) ? fmt(ag.red.pct, 1) + '%' : '—', 'reducción sobre pérdidas comparables']);
    out.push([String(ps.length), 'problemas identificados' + (isN(pr.simple) ? ' · avance ' + fmt(pr.simple, 0) + '%' : '')]);
    return out;
  }
  /** Ilustración técnica abstracta para la portada (sin fotografías ni planos reales). */
  function coverArt() {
    let g = '<svg class="r-art" viewBox="0 0 600 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
      '<linearGradient id="rgA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E2034"/><stop offset="1" stop-color="#050C16"/></linearGradient>' +
      '<linearGradient id="rgB" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#268BDA" stop-opacity="0"/><stop offset=".5" stop-color="#76C6FA"/><stop offset="1" stop-color="#268BDA" stop-opacity="0"/></linearGradient>' +
      '<radialGradient id="rgC" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#268BDA" stop-opacity=".5"/><stop offset="1" stop-color="#268BDA" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="rgF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".22" stop-color="#fff"/><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<mask id="rgM"><rect width="600" height="340" fill="url(#rgF)"/></mask></defs><g mask="url(#rgM)">' +
      '<rect width="600" height="340" fill="url(#rgC)"/>';
    for (let i = 0; i <= 24; i++) { const x = -300 + i * 50; g += '<line x1="300" y1="120" x2="' + x + '" y2="340" stroke="#76C6FA" stroke-opacity=".12"/>'; }
    for (let j = 0; j < 9; j++) { const y = 140 + j * j * 3.2 + j * 6; g += '<line x1="0" y1="' + y + '" x2="600" y2="' + y + '" stroke="#76C6FA" stroke-opacity="' + (0.05 + j * 0.012) + '"/>'; }
    const bars = [[120, 150, 70], [205, 120, 100], [300, 95, 125], [395, 120, 100], [480, 150, 70]];
    bars.forEach(([x, y, h], i) => {
      g += '<rect x="' + (x - 26) + '" y="' + y + '" width="52" height="' + h + '" rx="5" fill="#0E2034" stroke="#268BDA" stroke-opacity=".8"/>';
      for (let k = 0; k < 5; k++) g += '<line x1="' + (x - 18) + '" x2="' + (x + 18) + '" y1="' + (y + 14 + k * (h - 22) / 5) + '" y2="' + (y + 14 + k * (h - 22) / 5) + '" stroke="#76C6FA" stroke-opacity=".35"/>';
      g += '<rect x="' + (x - 20) + '" y="' + (y + 5) + '" width="40" height="5" rx="2" fill="' + (i === 2 ? '#F1C51B' : '#76C6FA') + '" fill-opacity=".85"/>';
    });
    g += '<path d="M60 300 C 180 250, 260 290, 330 240 S 500 210, 560 160" fill="none" stroke="url(#rgB)" stroke-width="3"/>';
    [[60, 300], [330, 240], [560, 160]].forEach(([x, y]) => { g += '<circle cx="' + x + '" cy="' + y + '" r="4" fill="#76C6FA"/><circle cx="' + x + '" cy="' + y + '" r="10" fill="none" stroke="#76C6FA" stroke-opacity=".35"/>'; });
    return g + '</g></svg>';
  }
  function render(d) {
    const c = d.cover; const secs = printable(d);
    const pers = Calc.periods(UI.fPeriods());
    const meta = [['Fecha', U.fmtDate(c.date)]];
    if (c.author) meta.push(['Elaborado por', esc(c.author)]);
    if (pers.length) meta.push(['Datos FY27', U.fmtDate(pers[0].from) + ' – ' + U.fmtDate(pers[pers.length - 1].to)]);
    if (filtersText()) meta.push(['Alcance', esc(filtersText())]);
    const year = (U.isISO(c.date) ? c.date : U.todayISO()).slice(0, 4);
    const cover = '<header class="r-cover">' +
      '<div class="r-cover-top">' + (c.logo ? '<span class="r-logo-chip"><img class="r-logo" src="' + LOGO + '" alt="Simplot Argentina"></span>' : '') + '<span class="r-kicker">PPP EMPAQUE<br>MEJORA CONTINUA</span></div>' +
      '<div class="r-cover-title"><span class="r-year">' + esc(year) + '</span><h1>' + esc(c.title) + '</h1>' + (c.subtitle ? '<p class="r-sub">' + esc(c.subtitle) + '</p>' : '') + '</div>' +
      '<div class="r-cover-art">' + coverArt() + '</div>' +
      '<div class="r-cover-foot"><p class="r-tagline">Reducción de minutos de parada<br>en el sector de empaque.</p><dl class="r-meta">' + meta.map((m) => '<div><dt>' + m[0] + '</dt><dd>' + m[1] + '</dd></div>').join('') + '</dl></div></header>';
    const toc = secs.length > 2 ? '<section class="r-toc-page"><div class="r-toc"><h3>Contenido</h3><ol>' + secs.map((s, i) => '<li><span>' + String(i + 1).padStart(2, '0') + '</span>' + esc(s.title || UI.nameOf(SEC_TYPES, s.type)) + '</li>').join('') + '</ol><p class="r-conf">Documento interno. Las proyecciones y estimaciones se identifican como tales.</p></div>' +
      '<div class="r-toc-side"><span class="r-eyebrow">Resumen</span><h2 class="r-big">' + twoTone('Cifras clave') + '</h2><div class="r-stats">' + keyStats().map((k) => '<div class="r-stat"><strong>' + esc(k[0]) + '</strong><span>' + esc(k[1]) + '</span></div>').join('') + '</div>' +
      '<p class="r-note">Valores calculados sobre los datos cargados' + (filtersText() ? ' con el alcance indicado en la portada' : '') + '. La reducción se calcula sobre pérdidas totales comparables FY26–FY27.</p>' +
      '<div class="r-guide"><span class="r-eyebrow">Cómo leer este informe</span><dl>' +
      '<div><dt class="g-w">▲</dt><dd>Empeoró: más minutos de parada que la base FY26.</dd></div><div><dt class="g-b">▼</dt><dd>Mejoró: menos minutos de parada que la base FY26.</dd></div><div><dt class="g-s">■</dt><dd>Estable dentro de la tolerancia configurada.</dd></div>' +
      '<div><dt>FY26</dt><dd>Base histórica oficial (minutos anuales ÷ semanas operativas).</dd></div><div><dt>FY27</dt><dd>Registros oficiales del ejercicio, normalizados a minutos por semana.</dd></div><div><dt>Campo</dt><dd>Observaciones propias en planta; se informan por separado.</dd></div></dl></div></div></section>' : '';
    return '<article class="report">' + cover + toc + '<div class="r-body">' + secs.map((s, i) => sectionHtml(s, i + 1)).join('') + '</div></article>';
  }

  /* ---------- Editor ---------- */
  function editor() {
    const d = U.byId(S.reports.drafts, st.sel.draft);
    if (!d) return list();
    const k = 'draft:' + d.id + ':';
    const secs = d.sections.map((s, i) => {
      const o = s.opt || {}; const sk = k + 'sections.' + i + '.';
      let extra = '';
      if (s.type === 'chart') extra = UI.field('Gráfico', sk + 'opt.chart', o.chart, 'select', { list: Object.entries(Charts.REG).map(([id, r]) => ({ id, name: r.name })) }) + UI.field('Incluir tabla equivalente', sk + 'opt.withTable', o.withTable, 'bool');
      if (s.type === 'table') extra = UI.field('Tabla', sk + 'opt.table', o.table, 'select', { list: TABLES }) + (o.table === 'eventos' ? '<div class="grid2 tight">' + UI.field('Desde', sk + 'opt.from', o.from, 'date') + UI.field('Hasta', sk + 'opt.to', o.to, 'date') + '</div>' : '');
      if (s.type === 'log') extra = '<div class="grid2 tight">' + UI.field('Desde', sk + 'opt.from', o.from, 'date') + UI.field('Hasta', sk + 'opt.to', o.to, 'date') + '</div>';
      if (s.type === 'problem' || s.type === 'solutions') extra = UI.field('Problema', sk + 'opt.problemId', o.problemId, 'select', { list: Entities.activeProblems().map((p) => ({ id: p.id, name: Entities.machine(p.machineId).name + ' · ' + Entities.problemLabel(p) })), empty: s.type === 'solutions' ? 'Todos' : 'Elegir…' });
      if (s.type === 'kpis') extra = '<div class="fopts">' + KPI_DEFS.map((x) => '<label class="chk"><input type="checkbox" data-act="repKpi" data-d="' + d.id + '" data-i="' + i + '" data-k="' + x[0] + '"' + ((o.kpis || []).includes(x[0]) ? ' checked' : '') + '><span>' + esc(x[1]) + '</span></label>').join('') + '</div>';
      return '<li class="rsec' + (s.hidden ? ' off' : '') + '" draggable="true" data-rsec="' + i + '"><header><span class="grip" title="Arrastrar para reordenar">⋮⋮</span><em>' + esc(UI.nameOf(SEC_TYPES, s.type)) + '</em>' + UI.field('', sk + 'title', s.title, 'text', { bare: true, aria: 'Título de la sección' }) +
        iconBtn('chevU', 'repMove', 'Subir', { d: d.id, i, m: -1 }) + iconBtn('chevD', 'repMove', 'Bajar', { d: d.id, i, m: 1 }) + iconBtn(s.hidden ? 'eyeOff' : 'eye', 'repHide', s.hidden ? 'Mostrar' : 'Ocultar', { d: d.id, i }) + iconBtn('trash', 'repDel', 'Quitar sección', { d: d.id, i }) + '</header>' +
        '<div class="rsec-b">' + UI.field(s.type === 'text' ? 'Texto' : 'Texto introductorio (opcional)', sk + 'text', s.text, 'textarea', { rows: s.type === 'text' ? 4 : 2 }) + extra + '</div></li>';
    }).join('');
    return '<div class="row-ctl">' + btn('Volver', 'repBack', { icon: 'chevL', cls: 'ghost sm' }) + '<strong>' + esc(d.title) + '</strong><span class="muted small">' + esc(UI.nameOf(TEMPLATES, d.template)) + '</span></div>' +
      '<fieldset class="fgroup"><legend>Portada</legend><div class="grid3">' + UI.field('Título', k + 'cover.title', d.cover.title, 'text') + UI.field('Subtítulo', k + 'cover.subtitle', d.cover.subtitle, 'text') + UI.field('Autor', k + 'cover.author', d.cover.author, 'person') + UI.field('Fecha', k + 'cover.date', d.cover.date, 'date') + UI.field('Nombre del borrador', k + 'title', d.title, 'text') + UI.field('Incluir logo', k + 'cover.logo', d.cover.logo, 'bool') + '</div></fieldset>' +
      '<ol class="rsecs">' + secs + '</ol><div class="row-ctl"><select id="rep-add" aria-label="Tipo de sección">' + opts(SEC_TYPES, 'text') + '</select>' + btn('Agregar sección', 'repAdd', { icon: 'plus', cls: 'sm', data: { d: d.id } }) + '</div>' +
      '<p class="note">' + (filtersText() ? 'Los gráficos, tablas e indicadores usan los filtros globales activos: ' + esc(filtersText()) + '.' : 'Los gráficos, tablas e indicadores usan todos los datos cargados (sin filtros globales).') + ' Las secciones de texto vacías no se imprimen.</p>';
  }
  function list() {
    const drafts = S.reports.drafts.map((d) => '<li><button type="button" class="lst-i" data-act="repOpen" data-id="' + d.id + '"><span class="lst-t">' + esc(d.title) + '<em>' + esc(UI.nameOf(TEMPLATES, d.template)) + ' · ' + d.sections.length + ' secciones</em></span></button>' + iconBtn('copy', 'repDup', 'Duplicar', { id: d.id }) + iconBtn('trash', 'repDelDraft', 'Eliminar borrador', { id: d.id }) + '</li>').join('');
    const hist = S.reports.history.slice().reverse().map((h) => '<li><button type="button" class="lst-i" data-act="repView" data-id="' + h.id + '"><span class="lst-t">' + esc(h.title) + '<em>Guardado ' + U.fmtDateTime(h.date) + ' · inmutable</em></span></button>' + iconBtn('copy', 'repFromHist', 'Duplicar como nueva versión editable', { id: h.id }) + iconBtn('trash', 'repDelHist', 'Eliminar informe histórico', { id: h.id }) + '</li>').join('');
    return '<h4>Nuevo informe desde plantilla</h4><div class="tpls">' + TEMPLATES.map((t) => btn(t.name, 'repNew', { icon: 'report', cls: 'tpl', data: { t: t.id } })).join('') + '</div>' +
      '<div class="grid2"><div><h4>Borradores editables</h4>' + (drafts ? '<ul class="lst">' + drafts + '</ul>' : UI.empty('Sin borradores.')) + '</div><div><h4>Informes históricos</h4>' + (hist ? '<ul class="lst">' + hist + '</ul>' : UI.empty('Sin informes guardados.')) + '<p class="note">Un informe histórico conserva el contenido y los datos usados al guardarlo; no cambia aunque se modifiquen los registros.</p></div></div>';
  }
  function foot() {
    const d = U.byId(S.reports.drafts, st.sel.draft);
    return d ? btn('Vista previa', 'repPreview', { icon: 'eye', cls: 'ghost' }) + btn('Imprimir / PDF', 'repPrint', { icon: 'print', cls: 'ghost' }) + btn('Guardar como histórico', 'repSave', { icon: 'save', cls: 'primary' }) : btn('Cerrar', 'closeModal', { cls: 'primary' });
  }
  function open() { UI.modal({ kind: 'reports', title: 'Generador de informes', icon: 'report', xl: true, noFocus: true, render: editor, foot }); }

  /** Imprime con pie de página propio (título y número de página). En Chrome/Edge 131+ definir
      cajas de margen reemplaza los encabezados del navegador (fecha, URL del archivo). */
  function printHtml(html, title) {
    const root = document.getElementById('print-root');
    const cssStr = (t) => '"' + String(t || '').replace(/[\\"]/g, '').replace(/[\r\n]+/g, ' ').slice(0, 90) + '"';
    const t = title || 'Informe';
    let style = document.getElementById('print-page-style');
    if (!style) { style = document.createElement('style'); style.id = 'print-page-style'; document.head.appendChild(style); }
    style.textContent = '@page { size: A4; margin: 15mm 0 17mm 0; @bottom-left { content: ' + cssStr('PPP EMPAQUE  |  ' + t) + '; font: 7.5pt sans-serif; color: #5b6b7e; letter-spacing: .4pt; padding-left: 15mm; } @bottom-right { content: counter(page, decimal-leading-zero); font: bold 8pt sans-serif; color: #268BDA; padding-right: 15mm; } @top-left { content: ""; } } @page :first { margin: 0; @bottom-left { content: ""; } @bottom-right { content: ""; } }';
    const prevTitle = document.title;
    root.innerHTML = html; document.body.classList.add('printing'); document.title = t;
    const done = () => { document.body.classList.remove('printing'); root.innerHTML = ''; document.title = prevTitle; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => { try { window.print(); } catch (e) { UI.toast('La impresión no está disponible en este navegador.', 'error'); done(); } }, 60);
  }
  function preview(html, title, extraFoot) {
    UI.modal({ title, icon: 'eye', xl: true, noFocus: true, render: () => '<div class="preview-wrap">' + html + '</div>', foot: (extraFoot || '') + btn('Imprimir / PDF', '__printPreview', { icon: 'print', cls: 'ghost' }) + btn('Cerrar', 'closeModal', { cls: 'primary' }) });
    UI.actions.__printPreview = () => printHtml(html, title.replace(/ \((histórico)\)$/, '').replace(/^Vista previa · /, ''));
  }

  Object.assign(UI.actions, {
    openReports: () => { st.sel.draft = null; open(); },
    repNew: (el) => { const d = fromTemplate(el.dataset.t); S.reports.drafts.push(d); st.sel.draft = d.id; App.commit('Informe'); },
    repOpen: (el) => { st.sel.draft = el.dataset.id; UI.renderModals(); },
    repBack: () => { st.sel.draft = null; UI.renderModals(); },
    repDup: (el) => { const d = U.clone(U.byId(S.reports.drafts, el.dataset.id)); d.id = U.uid('rep'); d.title += ' (copia)'; d.sections.forEach((s) => { s.id = U.uid('sec'); }); S.reports.drafts.push(d); App.commit('Informe'); },
    repDelDraft: async (el) => { if (!(await UI.confirm('¿Eliminar este borrador?', { danger: true }))) return; S.reports.drafts = S.reports.drafts.filter((d) => d.id !== el.dataset.id); App.commit('Informe'); },
    repAdd: (el) => { const d = U.byId(S.reports.drafts, el.dataset.d); const t = document.getElementById('rep-add').value; const o = t === 'chart' ? { chart: 'g_pareto' } : t === 'table' ? { table: 'problemas' } : t === 'kpis' ? { kpis: S.dashboard.kpis.slice() } : t === 'log' ? { from: U.addDays(U.todayISO(), -7), to: U.todayISO() } : {}; d.sections.push(sec(t, UI.nameOf(SEC_TYPES, t), { opt: o })); App.commit('Informe'); },
    repMove: (el) => { const d = U.byId(S.reports.drafts, el.dataset.d); const i = Number(el.dataset.i), j = i + Number(el.dataset.m); if (j < 0 || j >= d.sections.length) return; const t = d.sections[i]; d.sections[i] = d.sections[j]; d.sections[j] = t; App.commit('Informe'); },
    repHide: (el) => { const d = U.byId(S.reports.drafts, el.dataset.d); d.sections[Number(el.dataset.i)].hidden = !d.sections[Number(el.dataset.i)].hidden; App.commit('Informe'); },
    repDel: async (el) => { if (!(await UI.confirm('¿Quitar esta sección del informe?', { danger: true }))) return; const d = U.byId(S.reports.drafts, el.dataset.d); d.sections.splice(Number(el.dataset.i), 1); App.commit('Informe'); },
    repKpi: (el) => { const d = U.byId(S.reports.drafts, el.dataset.d); const o = d.sections[Number(el.dataset.i)].opt; o.kpis = o.kpis || []; const i = o.kpis.indexOf(el.dataset.k); if (i >= 0) o.kpis.splice(i, 1); else o.kpis.push(el.dataset.k); App.commit('Informe'); },
    repPreview: () => { const d = U.byId(S.reports.drafts, st.sel.draft); preview(render(d), 'Vista previa · ' + d.title); },
    repPrint: () => { const d = U.byId(S.reports.drafts, st.sel.draft); printHtml(render(d), d.cover.title || d.title); },
    repSave: () => {
      const d = U.byId(S.reports.drafts, st.sel.draft);
      const html = render(d);
      const ag = Calc.aggregate(UI.fProblems(), UI.fPeriods());
      S.reports.history.push({ id: U.uid('rh'), date: Date.now(), title: d.title + ' · ' + U.fmtDate(U.todayISO()), template: d.template, html,
        data: { draft: U.clone(d), filters: U.clone(S.filters), settings: U.clone(S.settings), indicators: { B: ag.B, A: ag.A, red: ag.red, avoided: ag.avoided, scope: Charts.scopeText(ag) }, problems: U.clone(UI.fProblems().map((p) => ({ id: p.id, title: p.title, fy26: p.fy26, status: p.status }))), fy27: U.clone(S.fy27), layout: S.reports && d.sections.some((s) => s.type === 'layout') ? Layout.capture() : null } });
      App.commit('Informe histórico', { immediate: true }); UI.toast('Informe histórico guardado (inmutable).', 'ok');
    },
    repView: (el) => { const h = U.byId(S.reports.history, el.dataset.id); preview(h.html, h.title + ' (histórico)'); },
    repFromHist: (el) => { const h = U.byId(S.reports.history, el.dataset.id); const d = U.clone(h.data.draft); d.id = U.uid('rep'); d.title = d.title + ' (nueva versión)'; d.sections.forEach((s) => { s.id = U.uid('sec'); }); S.reports.drafts.push(d); st.sel.draft = d.id; App.commit('Informe'); UI.toast('Se creó un borrador editable a partir del histórico.', 'ok'); },
    repDelHist: async (el) => { if (!(await UI.confirm('¿Eliminar definitivamente este informe histórico?', { danger: true, detail: 'Se crea una versión previa.' }))) return; await App.snapshot('Antes de eliminar informe histórico', 'Informes'); S.reports.history = S.reports.history.filter((h) => h.id !== el.dataset.id); App.commit('Informe'); }
  });
  // Reordenamiento de secciones por arrastre (alternativa accesible: flechas).
  let dragI = null;
  document.addEventListener('dragstart', (ev) => { const li = ev.target.closest && ev.target.closest('[data-rsec]'); if (li) { dragI = Number(li.dataset.rsec); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', 'rsec'); } });
  document.addEventListener('dragover', (ev) => { if (dragI !== null && ev.target.closest && ev.target.closest('[data-rsec]')) ev.preventDefault(); });
  document.addEventListener('drop', (ev) => {
    const li = ev.target.closest && ev.target.closest('[data-rsec]'); if (dragI === null || !li) return; ev.preventDefault();
    const d = U.byId(S.reports.drafts, st.sel.draft); const j = Number(li.dataset.rsec);
    if (d && j !== dragI) { const [x] = d.sections.splice(dragI, 1); d.sections.splice(j, 0, x); App.commit('Informe'); }
    dragI = null;
  });

  /* ---------- Modo presentación ---------- */
  const PRES_ITEMS = () => [{ id: 'kpis', name: 'Indicadores principales' }, { id: 'acciones', name: 'Tabla ¿Las acciones funcionan?' }, { id: 'layout', name: 'Layout de planta' }].concat(Object.entries(Charts.REG).map(([id, r]) => ({ id, name: r.name })));
  function slide(id) {
    if (id === 'kpis') return { title: 'Indicadores principales', html: kpiBlock(S.dashboard.kpis) };
    if (id === 'acciones') return { title: '¿Las acciones funcionan?', html: Views.actionsTable() };
    if (id === 'layout') return { title: 'Layout de planta', html: Layout.staticSvg() };
    const ch = Charts.get(id, { width: Math.min(1300, window.innerWidth - 80) });
    return { title: ch.title, html: ch.empty ? Chart.empty(ch.empty) : (ch.legend || '') + ch.svg + (ch.note ? '<p class="note">' + ch.note + '</p>' : ''), sub: ch.sub };
  }
  function renderPres() {
    const el = document.getElementById('pres'); const p = st.presentation; if (!el || !p) return;
    const items = S.presentation.items; if (!items.length) { el.innerHTML = '<div class="pres-in"><p>Sin visualizaciones seleccionadas.</p>' + btn('Salir', 'exitPresentation', { cls: 'primary' }) + '</div>'; return; }
    p.i = U.clamp(p.i, 0, items.length - 1);
    const s = slide(items[p.i]);
    el.innerHTML = '<div class="pres-in"><header><img src="' + LOGO + '" alt="Simplot Argentina" class="pres-logo"><div><h2>' + esc(s.title) + '</h2><p>' + esc([s.sub, filtersText()].filter(Boolean).join(' · ')) + '</p></div><span class="grow"></span><span class="muted">' + (p.i + 1) + ' / ' + items.length + '</span>' + iconBtn('chevL', 'presPrev', 'Anterior (←)') + iconBtn('chevR', 'presNext', 'Siguiente (→)') + iconBtn('x', 'exitPresentation', 'Salir (Esc)') + '</header><div class="pres-body">' + s.html + '</div></div>';
  }
  Object.assign(UI.actions, {
    openPresentation: () => {
      UI.modal({ title: 'Modo presentación', icon: 'present', wide: true, render: () => '<p class="muted small">Elija y ordene las visualizaciones. Navegación con ← → y salida con Esc.</p><ul class="sortlist">' + S.presentation.items.map((id, i) => '<li><span>' + (i + 1) + '. ' + esc((PRES_ITEMS().find((x) => x.id === id) || {}).name || id) + '</span>' + iconBtn('chevU', 'presMove', 'Subir', { i, d: -1 }) + iconBtn('chevD', 'presMove', 'Bajar', { i, d: 1 }) + iconBtn('x', 'presToggle', 'Quitar', { id }) + '</li>').join('') + '</ul><h4>Agregar</h4><div class="fopts">' + PRES_ITEMS().filter((x) => !S.presentation.items.includes(x.id)).map((x) => '<button type="button" class="pchip" data-act="presToggle" data-id="' + x.id + '">+ ' + esc(x.name) + '</button>').join('') + '</div>', foot: btn('Cancelar', 'closeModal', { cls: 'ghost' }) + btn('Iniciar presentación', 'startPresentation', { icon: 'present', cls: 'primary' }) });
    },
    presToggle: (el) => { const a = S.presentation.items; const i = a.indexOf(el.dataset.id); if (i >= 0) a.splice(i, 1); else a.push(el.dataset.id); App.commit('Presentación'); },
    presMove: (el) => { const a = S.presentation.items; const i = Number(el.dataset.i), j = i + Number(el.dataset.d); if (j < 0 || j >= a.length) return; const t = a[i]; a[i] = a[j]; a[j] = t; App.commit('Presentación'); },
    startPresentation: () => {
      UI.closeModal(); st.presentation = { i: 0 }; document.body.classList.add('presenting');
      const el = document.getElementById('pres'); el.hidden = false; renderPres();
      try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => { /* vista dentro de la página */ }); } catch (e) { /* sin pantalla completa */ }
    },
    presNext: () => { if (!st.presentation) return; st.presentation.i++; renderPres(); },
    presPrev: () => { if (!st.presentation) return; st.presentation.i--; renderPres(); },
    exitPresentation: () => { st.presentation = null; document.body.classList.remove('presenting'); const el = document.getElementById('pres'); el.hidden = true; el.innerHTML = ''; try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* nada */ } }
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && st.presentation) { /* se mantiene la vista en página */ } });

  return { fromTemplate, render, TEMPLATES, renderPres, printHtml };
})();
