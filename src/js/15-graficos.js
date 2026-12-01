/* =====================================================================
   PESTAÑA GRÁFICOS · Paneles analíticos con filtros y tablas equivalentes
   ===================================================================== */
(() => {
  const esc = U.esc, fmt = U.fmt, isN = U.isNum, ic = U.icon;
  const { card, kpi, btn, iconBtn, field, opts, chartCard } = UI;
  const st = UI.st;
  const SUBS = [['pareto', 'Pareto', 'chart'], ['tipos', 'Tipo y máquina', 'kanban'], ['evolucion', 'Partida y evolución', 'activity'], ['mapa', 'Mapa de calor', 'grid'], ['avance', 'Avance', 'check'], ['fy', 'FY26 vs FY27', 'trendDown'], ['turnos', 'Turnos', 'clock'], ['discrepancias', 'Discrepancias', 'split'], ['spc', 'Control estadístico', 'sim']];
  const CO = () => { S.ui.co = S.ui.co || {}; return S.ui.co; };
  const srcSel = (key, def, list) => '<label class="inline">Fuente <select data-chg="coSet" data-key="' + key + '">' + opts(list || [{ id: 'fy26', name: 'FY26 · min/año' }, { id: 'fy27', name: 'FY27 · ritmo min/sem' }, { id: 'campo', name: 'Campo · min registrados' }], CO()[key] || def) + '</select></label>';

  function fySection() {
    const pers = Calc.periods(UI.fPeriods());
    const ps = UI.fProblems();
    const ag = Calc.aggregate(ps, UI.fPeriods());
    const ms = ps.map((p) => Calc.problemMetrics(p, UI.fPeriods()));
    const days = U.sum(pers, (p) => p.days), Wt = U.sum(pers, (p) => p.W);
    const banner = '<div class="banner">' + ic('calendar') + '<div><strong>Período analizado:</strong> ' + (pers.length ? U.fmtDate(pers[0].from) + ' – ' + U.fmtDate(pers[pers.length - 1].to) + ' (' + pers.length + ' período(s))' : 'sin períodos válidos') +
      ' · <strong>Corte:</strong> ' + U.fmtDate(Calc.cutoff()) + ' · <strong>Días:</strong> ' + fmt(days, 0) + ' · <strong>Semanas operativas equivalentes:</strong> ' + fmt(Wt, 2) +
      '<br><strong>Alcance:</strong> ' + esc(Charts.scopeText(ag)) + (ag.excluded.length ? ' · excluidos: ' + ag.excluded.map((x) => esc(Entities.problemLabel(x.p)) + ' (' + esc(x.reason) + ')').join(', ') : '') + '<br><span class="muted small">Semanas equivalentes = (días/7) × (' + S.settings.weeksPerYear + '/52): normalización temporal estimada.</span></div></div>';
    const k = '<div class="kpis">' + kpi('Minutos semanales FY26', ag.mode === 'common' ? fmt(ag.B, 1) : '—', { icon: 'history', foot: 'base comparable' }) + kpi('Minutos semanales FY27', ag.mode === 'common' ? fmt(ag.A, 1) : '—', { icon: 'activity', foot: 'ritmo oficial' }) +
      kpi('Variación', isN(ag.variation && ag.variation.pct) ? U.fmtSigned(ag.variation.pct, 1) + ' %' : '—', { icon: 'trendUp', cls: ag.variation && ag.variation.pct > 0 ? 'bad' : ag.variation && ag.variation.pct < 0 ? 'good' : '', foot: '(+) aumento de pérdidas' }) +
      kpi('Minutos evitados / adicionales', isN(ag.avoided) ? U.fmtSigned(ag.avoided, 0) : '—', { icon: 'target', cls: ag.avoided > 0 ? 'good' : ag.avoided < 0 ? 'bad' : '', foot: isN(ag.avoided) ? (ag.avoided >= 0 ? 'evitados' : 'adicionales') : '' }) +
      kpi('Proyección anual estimada', isN(ag.projection) ? fmt(ag.projection, 0) : '—', { icon: 'sim', foot: 'min/año · estimación' }) + kpi('Problemas que empeoraron', String(ms.filter((m) => m.status.code === 'worse').length), { icon: 'alert', cls: ms.some((m) => m.status.code === 'worse') ? 'bad' : '' }) + '</div>';
    // Lectura rápida determinista
    const rk = Score.ranking(ps, { periodIds: UI.fPeriods(), range: UI.fRange() });
    const worst = ms.filter((m) => m.status.code === 'worse').sort((a, b) => b.var.abs - a.var.abs)[0];
    const best = ms.filter((m) => m.status.code === 'better').sort((a, b) => a.var.abs - b.var.abs)[0];
    const first = rk.combined[0] ? rk.combined[0].p : worst ? worst.p : null;
    const missing = ms.filter((m) => !m.hasB || !m.hasA || Score.of(m.p).score === null);
    const read = '<ul class="reading">' +
      '<li>' + ic('target') + '<span><strong>Dónde actuar primero:</strong> ' + (first ? '<button type="button" class="linklike" data-nav="problem:' + first.id + '">' + esc(Entities.problemLabel(first)) + '</button> (' + (rk.combined[0] ? 'mayor prioridad combinada' : 'mayor deterioro') + ')' : 'sin datos suficientes') + '</span></li>' +
      '<li>' + ic('trendUp') + '<span><strong>Mayor deterioro:</strong> ' + (worst ? '<button type="button" class="linklike" data-nav="problem:' + worst.p.id + '">' + esc(Entities.problemLabel(worst.p)) + '</button> ▲ ' + U.fmtSigned(worst.var.abs, 1) + ' min/sem' + (isN(worst.var.pct) ? ' (' + U.fmtSigned(worst.var.pct, 1) + ' %)' : ' (desde cero)') : 'ninguno') + '</span></li>' +
      '<li>' + ic('trendDown') + '<span><strong>Mayor mejora:</strong> ' + (best ? '<button type="button" class="linklike" data-nav="problem:' + best.p.id + '">' + esc(Entities.problemLabel(best.p)) + '</button> ▼ ' + U.fmtSigned(best.var.abs, 1) + ' min/sem (' + U.fmtSigned(best.var.pct, 1) + ' %)' : 'ninguna') + '</span></li>' +
      '<li>' + ic('alert') + '<span><strong>Sin evaluación o registros necesarios:</strong> ' + (missing.length ? missing.slice(0, 8).map((m) => '<button type="button" class="linklike" data-nav="problem:' + m.p.id + '">' + esc(Entities.problemLabel(m.p)) + '</button> <em class="muted small">(' + [!m.hasB && 'FY26', !m.hasA && 'FY27', Score.of(m.p).score === null && 'Score'].filter(Boolean).join(', ') + ')</em>').join(', ') + (missing.length > 8 ? ' y ' + (missing.length - 8) + ' más' : '') : 'ninguno') + '</span></li></ul>';
    const alerts = ms.filter((m) => m.status.alert).sort((a, b) => b.var.abs - a.var.abs);
    const alertHtml = alerts.length ? '<ul class="lst">' + alerts.map((m) => '<li><button type="button" class="lst-i" data-nav="problem:' + m.p.id + '">' + UI.dot(Entities.machineColor(m.p.machineId)) + '<span class="lst-t">' + esc(Entities.problemLabel(m.p)) + '<em>' + esc(Entities.machine(m.p.machineId).name) + '</em></span><span class="lst-r"><strong class="bad">▲ ' + U.fmtSigned(m.var.abs, 1) + ' min/sem</strong><em>' + (isN(m.var.pct) ? U.fmtSigned(m.var.pct, 1) + ' %' : 'desde cero') + '</em></span></button></li>').join('') + '</ul>' : UI.empty('Ningún problema supera el umbral.');
    return UI.filterBar() + banner + k + '<div class="grid2">' + card('Lectura rápida', read + '<p class="note">Reglas deterministas sobre los datos cargados; no se usan servicios externos.</p>', { icon: 'bulb' }) + card('Alertas de desvío (umbral ' + fmt(S.settings.deviationThreshold, 0) + ' %)', alertHtml, { icon: 'alert' }) + '</div>' +
      chartCard('g_cmp_machine', '', Charts.get('g_cmp_machine')) + chartCard('g_divergent', '', Charts.get('g_divergent')) + chartCard('g_pareto27', '', Charts.get('g_pareto27')) +
      '<div class="grid2">' + chartCard('g_scatter', '', Charts.get('g_scatter', { half: true })) + chartCard('g_trend', '', Charts.get('g_trend', { half: true })) + '</div>' + actionsTable(ms);
  }
  function reading(m, sols) {
    const impl = sols.filter((s) => s.execStatus === 'implementada');
    const ok = impl.filter((s) => s.validation === 'eficaz' && s.approval.status === 'aprobada');
    const pend = impl.filter((s) => s.validation === 'pendiente');
    if (m.status.code === 'nodata') return 'Faltan registros FY26 o FY27 para evaluar.';
    if (m.status.code === 'worse') return m.steps < 50 ? 'Empeoró y presenta poco avance de acciones: priorizar.' : 'Empeoró pese al avance de acciones: revisar causa raíz y soluciones.';
    if (ok.length && m.status.code === 'better') return 'Mejora verificada y aprobada.';
    if (pend.length && m.status.code === 'better') return 'Presenta reducción de pérdidas después de la implementación: evaluar evidencia de efectividad.';
    if (pend.length) return 'Solución implementada, pendiente de validación.';
    if (m.status.code === 'better') return impl.length ? 'Mejoró; validar si la mejora se sostiene.' : 'Mejoró sin soluciones implementadas: investigar otros factores.';
    return 'Estable: sin cambios relevantes.';
  }
  function actionsTable(ms) {
    if (!ms.length) return '';
    const rows = ms.slice().sort((a, b) => (isN(b.var.abs) ? b.var.abs : -Infinity) - (isN(a.var.abs) ? a.var.abs : -Infinity)).map((m) => {
      const sols = S.solutions.filter((s) => s.problemId === m.p.id); const impl = sols.filter((s) => s.execStatus === 'implementada');
      const val = impl.length ? impl.map((s) => UI.nameOf(CFG.VALIDATION, s.validation)).join(', ') : '—';
      return '<tr><td><button type="button" class="linklike" data-nav="problem:' + m.p.id + '">' + esc(Entities.problemLabel(m.p)) + '</button></td><td>' + esc(Entities.machine(m.p.machineId).name) + '</td><td class="num">' + fmt(m.B, 1) + '</td><td class="num">' + fmt(m.A, 1) + '</td><td class="num">' + U.fmtSigned(m.var.abs, 1) + '</td><td class="num">' + (isN(m.var.pct) ? U.fmtSigned(m.var.pct, 1) + ' %' : m.var.kind === 'fromZero' ? 'desde 0' : '—') + '</td><td class="num">' + fmt(m.steps, 0) + ' %</td><td class="num">' + impl.length + '/' + sols.length + '</td><td>' + esc(val) + '</td><td>' + UI.statusBadge(m.status) + ' ' + esc(reading(m, sols)) + '</td></tr>';
    }).join('');
    return card('¿Las acciones funcionan?', '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Problema</th><th>Máquina</th><th class="num">FY26</th><th class="num">FY27</th><th class="num">Cambio abs.</th><th class="num">Var. %</th><th class="num">Pasos</th><th class="num">Soluc. impl.</th><th>Validación</th><th>Lectura automática</th></tr></thead><tbody>' + rows + '</tbody></table></div><p class="note">Valores en min/sem. La coincidencia temporal entre una acción y una mejora no prueba causalidad: la eficacia se confirma con la validación de cada solución.</p>', { icon: 'table' });
  }
  Views.actionsTable = () => actionsTable(UI.fProblems().map((p) => Calc.problemMetrics(p, UI.fPeriods())));

  function discrepancias() {
    const notes = S.discrepancyNotes.map((n) => { const k = 'dnote:' + n.id + ':'; return '<tr><td>' + field('', k + 'date', n.date, 'date', { bare: true }) + '</td><td>' + field('', k + 'machineId', n.machineId, 'select', { bare: true, list: Entities.machinesSorted() }) + '</td><td>' + field('', k + 'text', n.text, 'text', { bare: true, ph: 'Explicación de la discrepancia' }) + '</td><td>' + iconBtn('trash', 'delDNote', 'Eliminar', { id: n.id }) + '</td></tr>'; }).join('');
    const opH = Entities.machinesSorted().map((m) => field('Horas operativas/semana · ' + m.name, 'machine:' + m.id + ':opHoursWeek', m.opHoursWeek, 'num', { ph: 'no declarado' })).join('');
    return UI.filterBar() + chartCard('g_discrepancy', '', Charts.get('g_discrepancy')) +
      card('Conversión legítima de tasas (opcional)', '<div class="grid4">' + opH + '</div><p class="note">Solo si se declaran las horas operativas semanales de una máquina se convierte la tasa de campo (min/h observada) a min/sem para compararla con el registro oficial.</p>', { icon: 'gear' }) +
      card('Explicaciones de discrepancias', '<div class="tbl-wrap"><table class="tbl edit"><thead><tr><th>Fecha</th><th>Máquina</th><th>Observación escrita</th><th></th></tr></thead><tbody>' + (notes || '<tr><td colspan="4" class="muted">Sin explicaciones registradas.</td></tr>') + '</tbody></table></div>' + btn('Agregar explicación', 'addDNote', { icon: 'plus', cls: 'sm' }), { icon: 'book' });
  }

  function spcSection() {
    const opt = Charts.spcSeriesOptions();
    const key = CO().spcKey || (opt[0] || {}).id;
    const ch = Charts.get('g_spc', { key });
    const base = S.spcBaselines.find((b) => b.key === key);
    const ctl = '<label class="inline">Serie <select data-chg="coSet" data-key="spcKey">' + opts(opt, key) + '</select></label>' +
      (ch.r && ch.r.ok && !base ? btn('Fijar línea base con estos límites', 'spcBase', { icon: 'lock', cls: 'sm', data: { key } }) : '') + (base ? btn('Quitar línea base', 'spcUnbase', { icon: 'unlock', cls: 'sm ghost', data: { key } }) : '');
    return UI.filterBar('El gráfico de control usa la serie completa de la máquina/problema seleccionado.') + chartCard('g_spc', '', ch, { controls: ctl }) +
      '<p class="note">Requisitos: al menos ' + SPC.MIN_PROV + ' puntos o subgrupos comparables para límites provisionales; ' + SPC.MIN_EST + ' o más para límites establecidos. Al fijar una línea base, las observaciones posteriores se evalúan contra límites constantes (no se recalculan para no ocultar cambios).</p>';
  }

  UI.views.graficos = () => {
    const sub = st.sub.graficos; let body = '';
    if (sub === 'pareto') body = UI.filterBar() + chartCard('g_pareto', '', Charts.get('g_pareto'), { controls: srcSel('paretoSrc', 'fy26') });
    else if (sub === 'tipos') body = UI.filterBar() + chartCard('g_types', '', Charts.get('g_types'), { controls: srcSel('typeSrc', 'fy26') }) + chartCard('g_machines', '', Charts.get('g_machines'), { controls: srcSel('machSrc', 'fy26') });
    else if (sub === 'evolucion') body = UI.filterBar() + chartCard('g_dumbbell', '', Charts.get('g_dumbbell')) + chartCard('g_weekly', '', Charts.get('g_weekly'));
    else if (sub === 'mapa') body = UI.filterBar() + chartCard('g_heatmap', '', Charts.get('g_heatmap'), { controls: srcSel('heatSrc', 'campo', [{ id: 'campo', name: 'Campo (eventos de línea)' }, { id: 'fy26', name: 'FY26 desagregado' }, { id: 'fy27', name: 'FY27 desagregado' }]) });
    else if (sub === 'avance') body = UI.filterBar('El filtro de períodos no aplica al avance de gestión.') + '<div class="grid2">' + chartCard('g_phases', '', Charts.get('g_phases', { half: true })) + chartCard('g_probprog', '', Charts.get('g_probprog', { half: true })) + chartCard('g_diag', '', Charts.get('g_diag', { half: true })) + chartCard('g_progevo', '', Charts.get('g_progevo', { half: true })) + '</div>' + chartCard('g_solstatus', '', Charts.get('g_solstatus'));
    else if (sub === 'fy') body = fySection();
    else if (sub === 'turnos') body = UI.filterBar() + chartCard('g_shift', '', Charts.get('g_shift'));
    else if (sub === 'discrepancias') body = discrepancias();
    else if (sub === 'spc') body = spcSection();
    return '<div class="page-h"><div><h1>Gráficos</h1><p>Análisis con fuentes separadas: FY26 oficial · FY27 oficial · campo</p></div></div>' + UI.subtabs('graficos', SUBS) + body;
  };

  Object.assign(UI.actions, {
    coSet: (el) => { CO()[el.dataset.key] = el.value; App.commit('Preferencia'); },
    addDNote: () => { S.discrepancyNotes.push({ id: U.uid('dn'), date: U.todayISO(), machineId: (Entities.machinesSorted()[0] || {}).id, text: '' }); App.commit('Discrepancia'); },
    delDNote: async (el) => { if (!(await UI.confirm('¿Eliminar esta explicación?', { danger: true }))) return; S.discrepancyNotes = S.discrepancyNotes.filter((n) => n.id !== el.dataset.id); App.commit('Discrepancia'); },
    spcBase: (el) => { const ch = Charts.get('g_spc', { key: el.dataset.key }); if (!ch.r || !ch.r.ok) return; S.spcBaselines = S.spcBaselines.filter((b) => b.key !== el.dataset.key); S.spcBaselines.push({ id: U.uid('bl'), key: el.dataset.key, method: ch.r.method, ref: U.clone(ch.r.ref), created: Date.now() }); App.commit('Línea base'); UI.toast('Línea base fijada.', 'ok'); },
    spcUnbase: async (el) => { if (!(await UI.confirm('¿Quitar la línea base? Los límites volverán a calcularse con todos los puntos.'))) return; S.spcBaselines = S.spcBaselines.filter((b) => b.key !== el.dataset.key); App.commit('Línea base'); }
  });
})();
