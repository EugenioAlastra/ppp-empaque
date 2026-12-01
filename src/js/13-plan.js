/* =====================================================================
   PESTAÑA PLAN · Indicadores, cronograma, diagnóstico, problemas, Kanban,
   Score, soluciones, escenarios (MÓDULO 15) y pendientes.
   ===================================================================== */
(() => {
  const esc = U.esc, fmt = U.fmt, isN = U.isNum, ic = U.icon;
  const { card, kpi, btn, iconBtn, field, badge, statusBadge, opts, chartCard } = UI;
  const st = UI.st;
  const SUBS = [['resumen', 'Resumen', 'activity'], ['cronograma', 'Cronograma', 'calendar'], ['diagnostico', 'Diagnóstico', 'clock'], ['problemas', 'Problemas', 'list'], ['kanban', 'Kanban', 'kanban'], ['score', 'Score y ranking', 'star'], ['soluciones', 'Soluciones', 'bulb'], ['escenarios', 'Escenarios e impacto', 'sim'], ['pendientes', 'Pendientes', 'check']];

  /* ---------------- Resumen ---------------- */
  function resumen() {
    const ps = Entities.activeProblems();
    const pr = Calc.progress(ps);
    const ag = Calc.aggregate(ps, null);
    const acts = S.plan.diagDays.flatMap((d) => d.activities);
    const stepsDone = U.sum(ps, (p) => p.steps.filter(Boolean).length), stepsTot = ps.length * 8;
    const todosDone = S.plan.todos.filter((t) => t.status === 'hecha').length;
    const done = acts.filter((a) => a.done).length + stepsDone + todosDone, tot = acts.length + stepsTot + S.plan.todos.length;
    const late = S.plan.phases.filter((ph) => { const d = Calc.phaseDates(ph); const p = Calc.phaseProgress(ph); return d.to && d.to < U.todayISO() && (p.pct === null || p.pct < 100); });
    const od = Sol.overdue();
    const hp = U.sum(S.plan.diagDays, (d) => d.plannedHours), hr = U.sum(S.plan.diagDays, (d) => d.realHours);
    return '<div class="kpis">' +
      kpi('Avance general', isN(pr.simple) ? fmt(pr.simple, 0) + ' %' : '—', { icon: 'check', foot: isN(pr.weighted) ? 'Ponderado por pérdidas FY26: ' + fmt(pr.weighted, 0) + ' %' + (pr.partial ? ' (' + pr.coverage + '/' + pr.n + ' con base)' : '') : 'Ponderado: requiere FY26' }) +
      kpi('Minutos anuales de partida', ps.some((p) => isN(p.fy26)) ? fmt(U.sum(ps, (p) => p.fy26), 0) : '—', { icon: 'history', foot: 'FY26 · min/año', nav: 'tab:carga:fy26' }) +
      kpi('Minutos semanales actuales', ag.mode === 'common' ? fmt(ag.A, 1) : '—', { icon: 'activity', foot: 'Ritmo oficial FY27 · min/sem' }) +
      kpi('Reducción lograda', ag.red && isN(ag.red.pct) ? U.fmtPct(ag.red.pct) : '—', { icon: 'trendDown', cls: ag.red && ag.red.pct > 0 ? 'good' : ag.red && ag.red.pct < 0 ? 'bad' : '', foot: 'Pérdidas totales comparables' }) +
      kpi('Actividades completadas', done + ' / ' + tot, { icon: 'check', foot: 'Diagnóstico + pasos + pendientes' }) +
      kpi('Actividades pendientes', String(tot - done), { icon: 'clock', foot: 'por completar' }) +
      kpi('Atrasos', String(late.length + od.length), { icon: 'alert', cls: late.length + od.length ? 'bad' : '', foot: late.length + ' fase(s) · ' + od.length + ' acción(es) vencida(s)' }) +
      kpi('Horas planificadas / reales', fmt(hp, 0) + ' / ' + fmt(hr, 1), { icon: 'clock', foot: 'Diagnóstico' }) + '</div>' +
      '<div class="grid2">' + chartCard('plan_phases', '', Charts.get('g_phases', { half: true })) + chartCard('plan_probprog', '', Charts.get('g_probprog', { half: true })) + '</div>';
  }

  /* ---------------- Gantt ---------------- */
  function gantt() {
    const W = Math.max(720, UI.chartWidth('full')), labelW = 190, top = 40, rowH = 40, weeks = 12;
    const pw = W - labelW - 20, cw = pw / weeks, H = top + S.plan.phases.length * rowH + 30;
    const st0 = S.settings.projectStart, cur = Calc.currentWeek();
    let s = '<svg class="chart gantt" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" role="img" aria-label="Cronograma de 12 semanas">';
    for (let w = 0; w < weeks; w++) {
      const x = labelW + w * cw;
      s += '<rect x="' + x + '" y="' + (top - 6) + '" width="' + cw + '" height="' + (H - top - 18) + '" fill="' + (w % 2 ? 'rgba(118,198,250,.03)' : 'transparent') + '"/><line class="c-grid" x1="' + x + '" x2="' + x + '" y1="' + (top - 6) + '" y2="' + (H - 24) + '"/>';
      s += '<text class="c-sub" x="' + (x + cw / 2) + '" y="14" text-anchor="middle">S' + (w + 1) + '</text>';
      if (U.isISO(st0)) s += '<text class="c-sub c-small" x="' + (x + cw / 2) + '" y="28" text-anchor="middle">' + U.fmtDate(U.addDays(st0, w * 7)).slice(0, 5) + '</text>';
    }
    const X = (wk) => labelW + (wk - 1) * cw;
    const dayX = (d) => labelW + (U.diffDays(st0, d) / 7) * cw;
    S.plan.phases.forEach((ph, i) => {
      const y = top + i * rowH; const pr = Calc.phaseProgress(ph); const d = Calc.phaseDates(ph);
      const late = d.to && d.to < U.todayISO() && (pr.pct === null || pr.pct < 100);
      s += Chart.textLines(labelW - 10, y + rowH / 2, Chart.wrap(ph.name, 26, 2), 'c-ink c-label', 'end', 12);
      const x1 = X(ph.start), x2 = X(ph.end + 1);
      const tip = ph.name + ' · semanas ' + ph.start + '–' + ph.end + (d.from ? ' (' + U.fmtDate(d.from) + ' – ' + U.fmtDate(d.to) + ')' : '') + ' · avance ' + (isN(pr.pct) ? fmt(pr.pct, 0) + ' %' : 'sin actividades') + (ph.owner ? ' · ' + ph.owner : '') + (late ? ' · ATRASADA' : '');
      s += '<rect class="mark" x="' + x1 + '" y="' + (y + 8) + '" width="' + (x2 - x1 - 2) + '" height="18" rx="4" fill="#163A5E" stroke="' + (late ? CFG.SEM.worse : '#268BDA') + '"' + Chart.tipAttrs(tip) + '/>';
      if (isN(pr.pct) && pr.pct > 0) s += '<rect x="' + x1 + '" y="' + (y + 8) + '" width="' + ((x2 - x1 - 2) * pr.pct / 100) + '" height="18" rx="4" fill="#268BDA" pointer-events="none"/>';
      s += '<text class="c-ink c-small" x="' + (x1 + 6) + '" y="' + (y + 18) + '" dominant-baseline="middle" pointer-events="none">' + (isN(pr.pct) ? fmt(pr.pct, 0) + ' %' : '') + (late ? ' ⚠' : '') + '</text>';
      if (U.isISO(st0) && U.isISO(ph.actualStart)) {
        const a = dayX(ph.actualStart), b = U.isISO(ph.actualEnd) ? dayX(U.addDays(ph.actualEnd, 1)) : dayX(U.todayISO());
        s += '<rect class="mark" x="' + Math.max(labelW, a) + '" y="' + (y + 29) + '" width="' + Math.max(2, Math.min(labelW + pw, b) - Math.max(labelW, a)) + '" height="5" rx="2" fill="#F1C51B"' + Chart.tipAttrs(ph.name + ' · real: ' + U.fmtDate(ph.actualStart) + ' – ' + (U.isISO(ph.actualEnd) ? U.fmtDate(ph.actualEnd) : 'en curso')) + '/>';
      }
    });
    if (cur && cur >= 1 && cur <= weeks && U.isISO(st0)) { const x = dayX(U.todayISO()); s += '<line x1="' + x + '" x2="' + x + '" y1="' + (top - 10) + '" y2="' + (H - 20) + '" stroke="#F1C51B" stroke-width="1.5" stroke-dasharray="3 3"/><text x="' + x + '" y="' + (H - 6) + '" text-anchor="middle" class="c-small" fill="#F1C51B">Hoy · S' + cur + '</text>'; }
    return s + '</svg>';
  }
  function cronograma() {
    const rows = S.plan.phases.map((ph) => { const k = 'phase:' + ph.id + ':'; const pr = Calc.phaseProgress(ph); const d = Calc.phaseDates(ph); return '<tr><td>' + field('', k + 'name', ph.name, 'text', { bare: true }) + '</td><td>' + field('', k + 'start', ph.start, 'int', { bare: true }) + '</td><td>' + field('', k + 'end', ph.end, 'int', { bare: true }) + '</td><td>' + (d.from ? U.fmtDate(d.from) + ' – ' + U.fmtDate(d.to) : '—') + '</td><td>' + field('', k + 'owner', ph.owner, 'person', { bare: true }) + '</td><td>' + field('', k + 'actualStart', ph.actualStart, 'date', { bare: true }) + '</td><td>' + field('', k + 'actualEnd', ph.actualEnd, 'date', { bare: true }) + '</td><td class="num">' + (isN(pr.pct) ? fmt(pr.pct, 0) + ' %' : '—') + '</td></tr>'; }).join('');
    const steps = S.plan.steps.map((s, i) => '<tr><td>' + (i + 1) + '</td><td>' + field('', 'step:' + s.id + ':name', s.name, 'text', { bare: true }) + '</td><td>' + field('', 'step:' + s.id + ':phaseId', s.phaseId, 'select', { bare: true, list: S.plan.phases }) + '</td></tr>').join('');
    return card('Cronograma de 12 semanas', '<div class="row-ctl">' + field('Fecha de inicio del proyecto', 'settings:x:projectStart', S.settings.projectStart, 'date') + '<span class="muted small">Barra azul: planificado y avance real · barra amarilla: fechas reales · línea punteada: semana actual.</span></div><div class="hscroll" data-keep-scroll="gantt">' + gantt() + '</div>', { icon: 'calendar' }) +
      card('Fases', '<div class="tbl-wrap"><table class="tbl edit"><thead><tr><th>Fase</th><th>Sem. inicio</th><th>Sem. fin</th><th>Fechas planificadas</th><th>Responsable</th><th>Inicio real</th><th>Fin real</th><th class="num">Avance</th></tr></thead><tbody>' + rows + '</tbody></table></div><p class="note">El avance de cada fase se vincula a los pasos de los problemas asignados a esa fase (y, en la primera fase, a las actividades del diagnóstico). No se calcula por transcurso del tiempo.</p>', { icon: 'list' }) +
      card('Ocho pasos de seguimiento y su fase', '<div class="tbl-wrap"><table class="tbl edit"><thead><tr><th>#</th><th>Paso</th><th>Fase asociada</th></tr></thead><tbody>' + steps + '</tbody></table></div>', { icon: 'check' });
  }

  /* ---------------- Diagnóstico ---------------- */
  function dayCard(d, compact) {
    const k = 'diag:' + d.id + ':';
    const acts = d.activities.map((a, i) => '<li class="act' + (a.done ? ' done' : '') + '"><input type="checkbox" aria-label="Completada" data-bind="' + k + 'activities.' + i + '.done" data-type="bool"' + (a.done ? ' checked' : '') + '><input type="text" data-bind="' + k + 'activities.' + i + '.text" data-type="text" value="' + esc(a.text) + '" aria-label="Actividad">' + iconBtn('x', 'delAct', 'Quitar actividad', { id: d.id, a: a.id }) + '</li>').join('');
    return '<article class="day' + (compact ? ' big' : '') + '"><header><strong>Día ' + d.n + '</strong><span class="muted">Semana ' + d.week + (d.week === 2 ? ' · incluye cruce de problemas por línea' : '') + '</span>' + field('', k + 'date', d.date, 'date', { bare: true, aria: 'Fecha del día ' + d.n }) + '</header>' +
      '<ul class="acts">' + acts + '</ul>' + btn('Actividad', 'addAct', { icon: 'plus', cls: 'sm ghost', data: { id: d.id } }) +
      '<div class="grid2 tight">' + field('Horas planificadas', k + 'plannedHours', d.plannedHours, 'num') + field('Horas reales', k + 'realHours', d.realHours, 'num', { ph: 'sin registrar' }) + '</div>' +
      field('Notas', k + 'notes', d.notes, 'textarea', { rows: 2 }) + field('Resultados', k + 'results', d.results, 'textarea', { rows: 2 }) + '</article>';
  }
  Views.dayCard = dayCard;
  function diagnostico() {
    const hp = U.sum(S.plan.diagDays, (d) => d.plannedHours), hr = U.sum(S.plan.diagDays, (d) => d.realHours);
    return '<p class="muted">Diagnóstico de 3 semanas · 4 días por semana · ' + S.plan.diagDays.length + ' días · ' + fmt(hp, 0) + ' h planificadas · ' + fmt(hr, 1) + ' h reales. ' + btn('Abrir checklist diario', 'navTo', { cls: 'sm link', data: { nav: 'tab:trabajo:checklist' } }) + '</p>' +
      [1, 2, 3].map((w) => '<h3 class="sec">Semana ' + w + '</h3><div class="days">' + S.plan.diagDays.filter((d) => d.week === w).map((d) => dayCard(d)).join('') + '</div>').join('') +
      chartCard('plan_diag', '', Charts.get('g_diag'));
  }

  /* ---------------- Problemas ---------------- */
  function problemas() {
    const showArch = !!st.sel.showArchived;
    return '<div class="row-ctl">' + '<label class="chk"><input type="checkbox" data-act="toggleArchived"' + (showArch ? ' checked' : '') + '><span>Mostrar archivados</span></label></div>' +
      Entities.machinesSorted().map((m) => {
        const ps = S.problems.filter((p) => p.machineId === m.id && (showArch || !p.archived));
        const rows = ps.map((p) => {
          const mt = Calc.problemMetrics(p, null); const sc = Score.of(p); const ns = S.solutions.filter((s) => s.problemId === p.id).length;
          return '<tr class="' + (p.archived ? 'arch' : '') + (Entities.real(p) ? '' : ' placeholder') + '"><td><button type="button" class="linklike" data-nav="problem:' + p.id + '">' + esc(Entities.problemLabel(p)) + '</button>' + (Entities.real(p) ? '' : ' <em class="muted small">sin identificar: no se contabiliza</em>') + '</td><td>' + esc(UI.probStatusName(p.status)) + '</td><td>' + esc(p.owner || '—') + '</td><td class="num">' + fmt(p.fy26, 0) + '</td><td class="num">' + fmt(mt.A, 1) + '</td><td>' + statusBadge(mt.status) + '</td><td class="num">' + (sc.score !== null ? fmt(sc.score, 1) : 'Pend.') + '</td><td class="num">' + fmt(mt.steps, 0) + ' %</td><td class="num">' + ns + '</td></tr>';
        }).join('');
        return card(m.name, '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Problema</th><th>Estado</th><th>Responsable</th><th class="num">FY26 min/año</th><th class="num">FY27 min/sem</th><th>Estado vs FY26</th><th class="num">Score</th><th class="num">Avance</th><th class="num">Soluc.</th></tr></thead><tbody>' + (rows || '<tr><td colspan="9" class="muted">Sin problemas.</td></tr>') + '</tbody></table></div>', { icon: 'list', actions: btn('Agregar problema', 'addProblem', { icon: 'plus', cls: 'sm', data: { m: m.id } }), cls: 'mborder', sub: UI.dot(m.color) });
      }).join('');
  }

  /* ---------------- Kanban ---------------- */
  function kanban() {
    const ps = UI.fProblems();
    return UI.filterBar('El filtro de períodos no aplica al estado de gestión.') + '<div class="kanban" data-keep-scroll="kanban">' + CFG.STATUSES.map((stt) => {
      const cards = ps.filter((p) => p.status === stt.id).map((p) => {
        const mt = Calc.problemMetrics(p, null); const sc = Score.of(p);
        const sols = S.solutions.filter((s) => s.problemId === p.id);
        return '<article class="kcard" draggable="true" data-drag="' + p.id + '" style="--mc:' + Entities.machineColor(p.machineId) + '"><button type="button" class="linklike kt" data-nav="problem:' + p.id + '">' + esc(Entities.problemLabel(p)) + '</button>' +
          '<div class="km"><span>' + esc(Entities.machine(p.machineId).name) + '</span>' + (p.owner ? '<span>' + ic('user') + esc(p.owner) + '</span>' : '') + '</div>' +
          '<div class="km"><span>Score ' + (sc.score !== null ? fmt(sc.score, 0) : '—') + '</span><span>' + (isN(p.fy26) ? fmt(p.fy26, 0) + ' min/año' : 'sin FY26') + '</span><span>' + fmt(mt.steps, 0) + ' %</span></div>' +
          '<div class="km">' + (p.due ? '<span' + (p.due < U.todayISO() && p.status !== 'resuelto' ? ' class="bad"' : '') + '>' + ic('calendar') + U.fmtDate(p.due) + '</span>' : '') + (sols.length ? '<span>' + sols.filter((s) => s.execStatus === 'implementada').length + '/' + sols.length + ' soluc. impl.</span>' : '') + '</div>' +
          '<select class="ksel" data-chg="kanbanMove" data-id="' + p.id + '" aria-label="Mover a estado">' + opts(CFG.STATUSES, p.status) + '</select></article>';
      }).join('');
      return '<section class="kcol" data-drop="' + stt.id + '"><header>' + esc(stt.name) + '<span>' + ps.filter((p) => p.status === stt.id).length + '</span></header>' + (cards || '<p class="muted small kempty">Arrastre aquí</p>') + '</section>';
    }).join('') + '</div><p class="note">Mover una tarjeta cambia solo el estado de gestión (queda en el historial); no modifica pérdidas ni valida soluciones.</p>';
  }

  /* ---------------- Score ---------------- */
  function score() {
    const tot = Score.weightsTotal();
    const crit = S.score.criteria.map((c) => { const k = 'crit:' + c.id + ':'; return '<tr><td>' + field('', k + 'name', c.name, 'text', { bare: true }) + '</td><td>' + field('', k + 'weight', c.weight, 'num', { bare: true }) + '</td><td>' + field('', k + 'min', c.min, 'numneg', { bare: true }) + '</td><td>' + field('', k + 'max', c.max, 'numneg', { bare: true }) + '</td><td>' + field('', k + 'dir', c.dir, 'select', { bare: true, list: [{ id: 'asc', name: 'Creciente (mayor = más crítico)' }, { id: 'desc', name: 'Inverso (mayor = menos crítico)' }] }) + '</td><td>' + iconBtn('trash', 'delCrit', 'Eliminar criterio', { id: c.id }) + '</td></tr>'; }).join('');
    const rk = Score.ranking(UI.fProblems(), { periodIds: UI.fPeriods(), range: UI.fRange() });
    const rtable = (rows, cols) => rows.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Problema</th>' + cols.map((c) => '<th class="num">' + c[0] + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r, i) => '<tr><td>' + (i + 1) + '</td><td><button type="button" class="linklike" data-nav="problem:' + r.p.id + '">' + esc(Entities.problemLabel(r.p)) + '</button> <em class="muted small">' + esc(Entities.machine(r.p.machineId).name) + '</em></td>' + cols.map((c) => '<td class="num">' + c[1](r) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' : UI.empty('Sin datos.');
    return card('Matriz multicriterio · configuración', '<div class="tbl-wrap"><table class="tbl edit"><thead><tr><th>Criterio</th><th>Peso (%)</th><th>Mínimo</th><th>Máximo</th><th>Sentido</th><th></th></tr></thead><tbody>' + crit + '</tbody></table></div>' +
      '<div class="row-ctl">' + btn('Agregar criterio', 'addCrit', { icon: 'plus', cls: 'sm' }) + '<span class="' + (Math.abs(tot - 100) < 1e-6 ? 'good' : 'bad') + '">Total de ponderaciones: ' + fmt(tot, 1) + ' %' + (Math.abs(tot - 100) < 1e-6 ? ' ✓' : ' ✗ debe sumar 100 %') + '</span>' + (Math.abs(tot - 100) < 1e-6 ? '' : btn('Normalizar a 100 %', 'normWeights', { cls: 'sm' })) + '</div>' +
      '<p class="note">Escalas normalizadas internamente a 0–100: creciente = 100·(v−mín)/(máx−mín); inverso = 100 − creciente. Score = Σ normalizada × peso/100. Un criterio con peso sin evaluar deja el Score pendiente (no se usa cero). Las evaluaciones confirmadas conservan su configuración histórica.</p>', { icon: 'gear' }) +
      card('Ranking combinado · configuración', '<div class="grid4">' + field('Peso del Score (%)', 'settings:x:rankWeights.score', S.settings.rankWeights.score, 'pct') + field('Peso de pérdidas normalizadas (%)', 'settings:x:rankWeights.loss', S.settings.rankWeights.loss, 'pct') +
        field('Fuente de pérdidas', 'settings:x:rankSource', S.settings.rankSource, 'select', { list: [{ id: 'fy26', name: 'FY26 · minutos anuales' }, { id: 'fy27', name: 'FY27 · ritmo min/sem' }, { id: 'campo', name: 'Campo · minutos registrados' }] }) + '<div class="mini"><span>Suma</span><strong class="' + (rk.weightsValid ? 'good' : 'bad') + '">' + fmt(rk.weights.ws + rk.weights.wl, 0) + ' %</strong><em>' + (rk.weightsValid ? 'válida' : 'debe ser 100 %') + '</em></div></div>' +
        '<p class="note">Prioridad = peso Score × Score + peso pérdidas × pérdidas normalizadas (100 × pérdidas / máximo del universo). Las pérdidas influyen dos veces deliberadamente: como criterio del Score y como componente independiente. Universo actual: ' + rk.byLoss.length + ' problema(s) con datos en ' + esc(rk.label) + (UI.filtersActive() ? ' según los filtros activos; al cambiar los filtros se recalcula la normalización.' : '.') + ' Desempate determinista: mayores pérdidas, Score y nombre.</p>', { icon: 'star' }) +
      UI.filterBar() +
      chartCard('plan_rank', '', Charts.get('g_ranking')) +
      '<div class="grid3">' + card('Ranking por Score', rtable(rk.byScore, [['Score', (r) => fmt(r.score, 1)]]), { icon: 'star' }) +
      card('Ranking por pérdidas', rtable(rk.byLoss, [['Pérdidas', (r) => fmt(r.value, 1)], ['Norm.', (r) => fmt(r.nl, 0)]]), { icon: 'chart' }) +
      card('Pendientes de evaluación', rk.pending.length ? '<ul class="lst">' + rk.pending.map((r) => '<li><button type="button" class="lst-i" data-nav="problem:' + r.p.id + ':score"><span class="lst-t">' + esc(Entities.problemLabel(r.p)) + '<em>' + (r.score === null ? 'Score pendiente' + (r.sc.pending.length ? ': ' + esc(r.sc.pending.join(', ')) : '') : '') + (r.value === null || r.value === undefined ? ' · sin pérdidas en la fuente' : '') + '</em></span></button></li>').join('') + '</ul><p class="note">Excluidos del ranking combinado; siguen apareciendo en Pareto y listados.</p>' : UI.empty('Todos los problemas están evaluados.'), { icon: 'clock' }) + '</div>';
  }

  /* ---------------- Soluciones ---------------- */
  function soluciones() {
    const t = U.todayISO();
    const rows = S.solutions.map((s) => { const p = Entities.problem(s.problemId); const over = U.isISO(s.due) && s.due < t && !['implementada', 'descartada'].includes(s.execStatus); return '<tr class="' + (over ? 'over' : '') + '"><td><button type="button" class="linklike" data-nav="solution:' + s.id + '">' + esc(s.desc || '(sin descripción)') + '</button></td><td>' + esc(Entities.problemLabel(p)) + '</td><td>' + esc(s.owner || '—') + '</td><td>' + U.fmtDate(s.due) + (over ? ' <span class="badge b-worse">Vencida</span>' : '') + '</td><td>' + esc(UI.nameOf(CFG.EXEC_STATUS, s.execStatus)) + '</td><td>' + esc(UI.nameOf(CFG.APPROVAL, s.approval.status)) + '</td><td>' + esc(UI.nameOf(CFG.VALIDATION, s.validation)) + '</td><td class="num">' + (isN(s.expectedRed) ? fmt(s.expectedRed, 0) + ' %' : '—') + '</td></tr>'; }).join('');
    return '<div class="grid2">' + card('Acciones vencidas', listItems(Sol.overdue(), 'b-worse', 'Sin acciones vencidas.'), { icon: 'alert' }) + card('Próximos 14 días', listItems(Sol.upcoming(14), 'b-st', 'Sin vencimientos próximos.'), { icon: 'calendar' }) + '</div>' +
      card('Todas las soluciones', rows ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Solución</th><th>Problema</th><th>Responsable</th><th>Fecha límite</th><th>Ejecución</th><th>Aprobación</th><th>Validación</th><th class="num">Red. esperada</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : UI.empty('Sin soluciones. Agréguelas desde la ficha de cada problema.', 'bulb'), { icon: 'bulb' }) +
      card('Calendario interno', calendar(), { icon: 'calendar', actions: iconBtn('chevL', 'calNav', 'Mes anterior', { d: -1 }) + iconBtn('chevR', 'calNav', 'Mes siguiente', { d: 1 }) }) +
      chartCard('plan_solst', '', Charts.get('g_solstatus'));
  }
  function listItems(items, cls, emptyMsg) { return items.length ? '<ul class="lst">' + items.map((x) => '<li><button type="button" class="lst-i" data-nav="' + esc(x.nav) + '"><span class="badge ' + cls + '">' + esc(x.kind) + '</span><span class="lst-t">' + esc(x.label) + '<em>' + esc(x.owner || '') + '</em></span><span class="lst-r"><strong>' + U.fmtDate(x.due) + '</strong></span></button></li>').join('') + '</ul>' : UI.empty(emptyMsg); }
  function calendar() {
    const base = st.sel.calMonth || U.todayISO().slice(0, 7);
    const [y, m] = base.split('-').map(Number);
    const first = base + '-01', last = U.monthEnd(y, m);
    const start = U.weekStart(first);
    const items = [];
    S.solutions.forEach((s) => { if (U.isISO(s.due)) items.push({ d: s.due, t: 'Vence: ' + (s.desc || 'solución'), nav: 'solution:' + s.id, cls: 'ev-due' }); if (U.isISO(s.implDate)) items.push({ d: s.implDate, t: 'Implementación: ' + (s.desc || 'solución'), nav: 'solution:' + s.id, cls: 'ev-impl' }); });
    S.plan.todos.forEach((x) => { if (U.isISO(x.due)) items.push({ d: x.due, t: 'Pendiente: ' + x.text, nav: 'tab:plan:pendientes', cls: 'ev-todo' }); });
    S.plan.diagDays.forEach((d) => { if (U.isISO(d.date)) items.push({ d: d.date, t: 'Diagnóstico día ' + d.n, nav: 'tab:trabajo:checklist', cls: 'ev-diag' }); });
    let h = '<div class="cal-h">' + U.MONTHS[m - 1] + ' ' + y + '</div><div class="cal">' + ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => '<div class="cal-dn">' + d + '</div>').join('');
    for (let d = start; d <= last || U.diffDays(start, d) % 7 !== 0; d = U.addDays(d, 1)) {
      const its = items.filter((x) => x.d === d);
      h += '<div class="cal-d' + (d.slice(0, 7) !== base ? ' out' : '') + (d === U.todayISO() ? ' today' : '') + '"><span>' + Number(d.slice(8)) + '</span>' + its.map((x) => '<button type="button" class="cal-ev ' + x.cls + '" data-nav="' + esc(x.nav) + '" title="' + esc(x.t) + '">' + esc(x.t) + '</button>').join('') + '</div>';
      if (U.diffDays(start, d) > 42) break;
    }
    return h + '</div>';
  }

  /* ---------------- Escenarios (17) e impacto económico (18) ---------------- */
  function escenarios() {
    const src = S.scenarios.refSource;
    const ps = Entities.activeProblems();
    const unit = src === 'fy26' ? 'min/sem (base FY26)' : src === 'fy27' ? 'min/sem (FY27)' : 'min/sem (manual)';
    const res = S.scenarios.list.map((sc) => ({ sc, r: Calc.scenario(sc, ps, src) }));
    // Orden lógico: pesimista ≤ esperado ≤ optimista (por problema y por máquina).
    const warns = [];
    const [pe, es, op] = S.scenarios.list;
    ps.forEach((p) => { const a = pe.byProblem[p.id], b = es.byProblem[p.id], c = op.byProblem[p.id]; if ([a, b, c].filter(isN).length >= 2 && ((isN(a) && isN(b) && a > b) || (isN(b) && isN(c) && b > c) || (isN(a) && isN(c) && a > c))) warns.push(Entities.problemLabel(p)); });
    Entities.machinesSorted().forEach((m) => { const v = [pe, es, op].map((s) => s.byMachine[m.id]); if ((isN(v[0]) && isN(v[1]) && v[0] > v[1]) || (isN(v[1]) && isN(v[2]) && v[1] > v[2])) warns.push(m.name); });
    const machinesHtml = Entities.machinesSorted().map((m) => {
      const mp = ps.filter((p) => p.machineId === m.id);
      const head = '<tr class="mrow"><td>' + UI.dot(m.color) + '<strong>' + esc(m.name) + '</strong></td><td class="num">' + fmt(res[0].r.machines.find((x) => x.machineId === m.id) ? res[0].r.machines.find((x) => x.machineId === m.id).ref : null, 1) + '</td>' +
        S.scenarios.list.map((sc) => { const mode = sc.machineMode[m.id] || 'problem'; return '<td><select data-chg="scMode" data-sc="' + sc.id + '" data-m="' + m.id + '" aria-label="Modo">' + opts([{ id: 'problem', name: 'Por problema' }, { id: 'machine', name: 'Total máquina' }], mode) + '</select>' + (mode === 'machine' ? field('', 'scenario:' + sc.id + ':byMachine.' + m.id, sc.byMachine[m.id], 'pct', { bare: true, ph: '%' }) : '') + '</td>'; }).join('') + '</tr>';
      const rows = mp.map((p) => '<tr><td class="ind">' + esc(Entities.problemLabel(p)) + '</td><td class="num">' + fmt(Calc.scenarioRef(p, src), 1) + '</td>' + S.scenarios.list.map((sc) => '<td>' + ((sc.machineMode[m.id] || 'problem') === 'problem' ? field('', 'scenario:' + sc.id + ':byProblem.' + p.id, sc.byProblem[p.id], 'pct', { bare: true, ph: '%' }) : '<span class="muted small">usa total</span>') + '</td>').join('') + '</tr>').join('');
      return head + rows;
    }).join('');
    const summary = res.map(({ sc, r }) => '<div class="scn"><h4>' + esc(sc.name) + '</h4>' +
      '<div class="mini"><span>Pérdidas de referencia</span><strong>' + fmt(r.ref, 1) + '</strong><em>' + unit + '</em></div><div class="mini"><span>Minutos recuperados estimados</span><strong class="good">' + fmt(r.rec, 1) + '</strong><em>min/sem · ' + U.fmtPct(r.pct) + '</em></div><div class="mini"><span>Pérdidas proyectadas</span><strong>' + fmt(r.after, 1) + '</strong><em>min/sem</em></div>' +
      '<div class="mini"><span>Recuperado anual estimado</span><strong>' + fmt(r.rec * S.settings.weeksPerYear, 0) + '</strong><em>min/año</em></div>' + econLine(r.rec * S.settings.weeksPerYear) +
      '<ul class="lst small">' + r.machines.map((x) => '<li>' + UI.dot(Entities.machineColor(x.machineId)) + esc(Entities.machine(x.machineId).name) + ': ' + fmt(x.ref, 1) + ' → ' + fmt(x.after, 1) + ' (' + (isN(x.pct) ? U.fmtPct(x.pct, 0) : '—') + ')</li>').join('') + '</ul></div>').join('');
    const groups = Entities.machinesSorted().map((m) => ({ label: m.name, bars: [{ label: 'Actual', segments: [{ value: (res[0].r.machines.find((x) => x.machineId === m.id) || {}).ref, color: U.mix(m.color, '#E8EFF7', 0.5), tip: m.name + ' referencia' }] }].concat(res.map(({ sc, r }) => { const x = r.machines.find((y) => y.machineId === m.id) || {}; return { label: sc.name.slice(0, 4) + '.', segments: [{ value: x.after, color: m.color, tip: m.name + ' · ' + sc.name + ': ' + fmt(x.after, 1) + ' min/sem proyectados' }] }; })) }));
    const chart = { svg: Chart.vbars(groups, { width: UI.chartWidth('full'), unit: 'min/sem proyectados', valueLabels: true, decimals: 0, barLabels: true, bottom: 58 }), table: Chart.table(['Escenario', 'Referencia', 'Recuperado', 'Proyectado', '%'], res.map(({ sc, r }) => [sc.name, fmt(r.ref, 1), fmt(r.rec, 1), fmt(r.after, 1), U.fmtPct(r.pct)])) };
    return '<p class="warn">' + ic('sim') + 'Estimaciones hipotéticas: no modifican registros reales, indicadores históricos ni resultados validados.</p>' +
      card('Simulador de mejoras', '<div class="row-ctl">' + field('Pérdidas de referencia', 'scenarios:x:refSource', src, 'select', { list: [{ id: 'fy26', name: 'Base FY26 (min/sem)' }, { id: 'fy27', name: 'Ritmo FY27 (min/sem)' }, { id: 'manual', name: 'Valor actual manual (min/sem)' }] }) + '</div>' +
        (warns.length ? '<p class="warn">' + ic('alert') + 'Orden ilógico (pesimista ≤ esperado ≤ optimista) en: ' + esc(warns.join(', ')) + '.</p>' : '') +
        '<div class="tbl-wrap" data-keep-scroll="scn"><table class="tbl edit"><thead><tr><th>Máquina / problema</th><th class="num">Referencia</th>' + S.scenarios.list.map((s) => '<th>' + esc(s.name) + ' (reducción %)</th>').join('') + '</tr></thead><tbody>' + machinesHtml + '</tbody></table></div>' +
        '<p class="note">Minutos recuperados = referencia × reducción. Proyectadas = referencia − recuperados. Por máquina se usa la suma por problema o una reducción total de la máquina, nunca ambas (sin doble conteo).</p>', { icon: 'sim' }) +
      '<div class="scns">' + summary + '</div>' + chartCard('plan_scn', 'Comparación entre escenarios', chart) +
      card('Impacto económico y productivo (opcional)', '<div class="grid4">' + field('Moneda', 'settings:x:econ.currency', S.settings.econ.currency, 'text') + field('Costo evitable por minuto', 'settings:x:econ.costPerMin', S.settings.econ.costPerMin, 'num', { ph: 'opcional' }) + field('Tasa de producción recuperable (por min)', 'settings:x:econ.prodRate', S.settings.econ.prodRate, 'num', { ph: 'opcional' }) + field('Unidad de producción', 'settings:x:econ.prodUnit', S.settings.econ.prodUnit, 'text', { ph: 'p. ej. unidades' }) + '</div>' +
        econReal() + '<p class="note">Producción potencialmente recuperada = minutos × tasa; ahorro estimado = minutos × costo; impacto neto = ahorro − costo de implementación. Son estimaciones: no representan producción fabricada ni ahorros realizados. Una sola moneda; no se suman monedas distintas. No se suman pérdidas de equipos dependientes para evitar doble contabilización.</p>', { icon: 'money' });
  }
  function econLine(minYear) {
    const e = Calc.economic(minYear); if (!e) return '';
    return (isN(e.saving) ? '<div class="mini"><span>Ahorro anual estimado</span><strong>' + fmt(e.saving, 0) + ' ' + esc(e.currency) + '</strong><em>hipotético</em></div>' : '') + (isN(e.production) ? '<div class="mini"><span>Producción potencial</span><strong>' + fmt(e.production, 0) + '</strong><em>' + esc(e.unit || 'unidades') + '/año</em></div>' : '');
  }
  function econReal() {
    const ag = Calc.aggregate(Entities.activeProblems(), null);
    if (!isN(ag.avoided)) return '<p class="muted small">Sin minutos evitados comparables FY26–FY27 para estimar impacto.</p>';
    const e = Calc.economic(ag.avoided);
    const cost = U.sum(S.solutions.filter((s) => s.execStatus === 'implementada'), (s) => s.cost);
    return '<div class="valbox"><div class="mini"><span>Minutos evitados (comparables)</span><strong>' + U.fmtSigned(ag.avoided, 0) + '</strong><em>' + fmt(e.hours, 1) + ' h</em></div>' +
      '<div class="mini"><span>Producción potencialmente recuperada</span><strong>' + (isN(e.production) ? fmt(e.production, 0) : '—') + '</strong><em>' + esc(e.unit || 'configure tasa') + '</em></div>' +
      '<div class="mini"><span>Ahorro estimado</span><strong>' + (isN(e.saving) ? fmt(e.saving, 0) + ' ' + esc(e.currency) : '—') + '</strong><em>estimación</em></div>' +
      '<div class="mini"><span>Impacto neto estimado</span><strong>' + (isN(e.saving) ? fmt(e.saving - cost, 0) + ' ' + esc(e.currency) : '—') + '</strong><em>costos de soluciones implementadas: ' + fmt(cost, 0) + '</em></div></div>';
  }

  /* ---------------- Pendientes ---------------- */
  function pendientes() {
    const rows = S.plan.todos.map((x, i) => { const k = 'todo:' + x.id + ':'; const over = U.isISO(x.due) && x.due < U.todayISO() && x.status !== 'hecha'; return '<tr class="' + (over ? 'over' : '') + '"><td>' + field('', k + 'text', x.text, 'text', { bare: true, ph: 'Actividad' }) + '</td><td>' + field('', k + 'owner', x.owner, 'person', { bare: true }) + '</td><td>' + field('', k + 'priority', x.priority, 'select', { bare: true, list: CFG.PRIORITY }) + '</td><td>' + field('', k + 'due', x.due, 'date', { bare: true }) + (over ? ' <span class="badge b-worse">Vencida</span>' : '') + '</td><td>' + field('', k + 'status', x.status, 'select', { bare: true, list: CFG.TODO_STATUS }) + '</td><td>' + field('', k + 'obs', x.obs, 'text', { bare: true, ph: 'Observaciones' }) + '</td><td>' + iconBtn('trash', 'delTodo', 'Eliminar', { id: x.id }) + '</td></tr>'; }).join('');
    return card('Lista de pendientes', '<div class="tbl-wrap"><table class="tbl edit"><thead><tr><th>Actividad</th><th>Responsable</th><th>Prioridad</th><th>Fecha límite</th><th>Estado</th><th>Observaciones</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="7" class="muted">Sin pendientes.</td></tr>') + '</tbody></table></div>' + btn('Agregar pendiente', 'addTodo', { icon: 'plus', cls: 'sm' }), { icon: 'check' });
  }

  UI.views.plan = () => {
    const sub = st.sub.plan;
    const body = { resumen, cronograma, diagnostico, problemas, kanban, score, soluciones, escenarios, pendientes }[sub] || resumen;
    return '<div class="page-h"><div><h1>Plan</h1><p>Gestión del proyecto de mejora continua</p></div></div>' + UI.subtabs('plan', SUBS) + body();
  };

  /* ---------------- Acciones ---------------- */
  Object.assign(UI.actions, {
    addAct: (el) => { const d = U.byId(S.plan.diagDays, el.dataset.id); d.activities.push({ id: U.uid('a'), text: '', done: false }); App.commit('Actividad'); },
    delAct: async (el) => { const d = U.byId(S.plan.diagDays, el.dataset.id); const a = U.byId(d.activities, el.dataset.a); if (a.text && !(await UI.confirm('¿Quitar la actividad “' + a.text + '”?', { danger: true }))) return; d.activities = d.activities.filter((x) => x.id !== a.id); App.commit('Actividad'); },
    toggleArchived: () => { st.sel.showArchived = !st.sel.showArchived; UI.render(); },
    addProblem: async (el) => { const t = await UI.prompt('Nuevo problema', 'Título del problema', ''); if (t === null) return; const p = Entities.addProblem(el.dataset.m, t.trim()); App.commit('Problema'); Views.openProblem(p.id, 'general'); },
    kanbanMove: (el) => { const p = Entities.problem(el.dataset.id); if (Entities.setStatus(p, el.value)) { App.commit('Kanban'); UI.toast('Estado: ' + UI.probStatusName(el.value), 'ok'); } },
    addCrit: () => { S.score.criteria.push({ id: U.uid('c'), name: 'Nuevo criterio', weight: 0, min: 0, max: 5, dir: 'asc' }); App.commit('Criterio'); },
    delCrit: async (el) => { const c = U.byId(S.score.criteria, el.dataset.id); if (!(await UI.confirm('¿Eliminar el criterio “' + c.name + '”?', { danger: true, detail: 'Las evaluaciones históricas confirmadas no cambian. Ajuste luego las ponderaciones para que sumen 100 %.' }))) return; S.score.criteria = S.score.criteria.filter((x) => x.id !== c.id); App.commit('Criterio'); },
    normWeights: async () => { const tot = Score.weightsTotal(); if (!(tot > 0)) return UI.toast('No se puede normalizar: todos los pesos son cero.', 'error'); if (!(await UI.confirm('¿Normalizar las ponderaciones proporcionalmente para que sumen 100 %?'))) return; S.score.criteria.forEach((c) => { c.weight = Math.round(c.weight / tot * 100 * 100) / 100; }); const diff = 100 - Score.weightsTotal(); S.score.criteria[0].weight = Math.round((S.score.criteria[0].weight + diff) * 100) / 100; App.commit('Pesos'); },
    calNav: (el) => { const base = st.sel.calMonth || U.todayISO().slice(0, 7); let [y, m] = base.split('-').map(Number); m += Number(el.dataset.d); if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } st.sel.calMonth = y + '-' + U.pad(m); UI.render(); },
    scMode: (el) => { const sc = U.byId(S.scenarios.list, el.dataset.sc); sc.machineMode[el.dataset.m] = el.value; App.commit('Escenario'); },
    addTodo: () => { S.plan.todos.push({ id: U.uid('t'), text: '', owner: '', priority: 'media', due: '', status: 'pendiente', obs: '' }); App.commit('Pendiente'); },
    delTodo: async (el) => { if (!(await UI.confirm('¿Eliminar este pendiente?', { danger: true }))) return; S.plan.todos = S.plan.todos.filter((x) => x.id !== el.dataset.id); App.commit('Pendiente'); }
  });

  /* Arrastre Kanban (mouse). Alternativa accesible: selector en cada tarjeta. */
  document.addEventListener('dragstart', (ev) => { const c = ev.target.closest && ev.target.closest('[data-drag]'); if (c) { ev.dataTransfer.setData('text/plain', c.dataset.drag); ev.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); } });
  document.addEventListener('dragend', (ev) => { const c = ev.target.closest && ev.target.closest('[data-drag]'); if (c) c.classList.remove('dragging'); });
  document.addEventListener('dragover', (ev) => { const z = ev.target.closest && ev.target.closest('[data-drop]'); if (z) { ev.preventDefault(); z.classList.add('over'); } });
  document.addEventListener('dragleave', (ev) => { const z = ev.target.closest && ev.target.closest('[data-drop]'); if (z) z.classList.remove('over'); });
  document.addEventListener('drop', (ev) => {
    const z = ev.target.closest && ev.target.closest('[data-drop]'); if (!z) return; ev.preventDefault(); z.classList.remove('over');
    const p = Entities.problem(ev.dataTransfer.getData('text/plain'));
    if (p && Entities.setStatus(p, z.dataset.drop)) { App.commit('Kanban'); UI.toast('Estado: ' + UI.probStatusName(z.dataset.drop), 'ok'); }
  });
})();
