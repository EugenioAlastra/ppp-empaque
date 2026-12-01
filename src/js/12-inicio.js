/* =====================================================================
   PESTAÑA INICIO · Dashboard ejecutivo personalizable
   ===================================================================== */
(() => {
  const esc = U.esc, fmt = U.fmt, isN = U.isNum, ic = U.icon;
  const { card, kpi, btn, iconBtn, chartCard } = UI;

  function kpiData() {
    const ps = UI.fProblems();
    const ag = Calc.aggregate(ps, UI.fPeriods());
    const withB = ps.filter((p) => isN(p.fy26));
    const pr = Calc.progress(ps);
    const metr = ps.map((p) => Calc.problemMetrics(p, UI.fPeriods()));
    const pid = new Set(ps.map((p) => p.id));
    const sols = S.solutions.filter((s) => pid.has(s.problemId));
    const od = Sol.overdue(), up = Sol.upcoming(7);
    const eco = isN(ag.avoided) ? Calc.economic(ag.avoided) : null;
    const scope = Charts.scopeText(ag);
    return {
      fy26Annual: { v: withB.length ? fmt(U.sum(withB, (p) => p.fy26), 0) : '—', foot: 'min/año · ' + withB.length + ' de ' + ps.length + ' problemas con base', icon: 'history', nav: 'tab:carga:fy26' },
      fy26Weekly: { v: withB.length ? fmt(U.sum(withB, (p) => Calc.baseWeekly(p.fy26, S.settings.weeksPerYear)), 1) : '—', foot: 'min/sem · FY26 ÷ ' + S.settings.weeksPerYear + ' sem. operativas', icon: 'clock', nav: 'tab:carga:fy26' },
      fy27Weekly: { v: ag.mode === 'common' ? fmt(ag.A, 1) : '—', foot: ag.mode === 'common' ? 'min/sem · base comparable ' + fmt(ag.B, 1) + (ag.partial ? ' · parcial' : '') : ag.mode === 'pairs' ? 'Sin período común (ver Gráficos)' : 'Sin pares comparables', icon: 'activity', nav: 'tab:graficos:fy', tip: 'Alcance: ' + scope },
      reduction: { v: ag.red && isN(ag.red.pct) ? U.fmtPct(ag.red.pct) : ag.red && ag.red.kind === 'fromZero' ? '▲ desde 0' : '—', cls: ag.red && isN(ag.red.pct) ? (ag.red.pct > 0 ? 'good' : ag.red.pct < 0 ? 'bad' : '') : '', foot: ag.red && isN(ag.red.pct) ? (ag.red.pct > 0 ? '▼ menos pérdidas' : ag.red.pct < 0 ? '▲ más pérdidas' : '■ sin cambio') + ' · sobre pérdidas totales comparables' : 'Requiere FY26 y FY27', icon: 'trendDown', nav: 'tab:graficos:fy', tip: 'Alcance: ' + scope },
      avoided: { v: isN(ag.avoided) ? U.fmtSigned(ag.avoided, 0) : '—', cls: isN(ag.avoided) ? (ag.avoided > 0 ? 'good' : ag.avoided < 0 ? 'bad' : '') : '', foot: isN(ag.avoided) ? (ag.avoided >= 0 ? 'min evitados' : 'min adicionales de parada') + ' · períodos comparables' : 'Sin pares comparables', icon: 'target', nav: 'tab:graficos:fy' },
      progress: { v: isN(pr.simple) ? fmt(pr.simple, 0) + ' %' : '—', foot: 'Simple' + (isN(pr.weighted) ? ' · ponderado FY26 ' + fmt(pr.weighted, 0) + ' %' + (pr.partial ? ' (' + pr.coverage + '/' + pr.n + ')' : '') : ''), icon: 'check', nav: 'tab:plan:resumen' },
      nProblems: { v: String(ps.length), foot: 'identificados (activos)', icon: 'list', nav: 'tab:plan:problemas' },
      nResolved: { v: String(ps.filter((p) => p.status === 'resuelto').length), foot: 'resueltos', icon: 'check', nav: 'tab:plan:kanban' },
      nReopened: { v: String(ps.filter((p) => p.status === 'reabierto').length), foot: 'reabiertos', icon: 'restore', nav: 'tab:plan:kanban' },
      nWorse: { v: String(metr.filter((m) => m.status.code === 'worse').length), cls: metr.some((m) => m.status.code === 'worse') ? 'bad' : '', foot: '▲ empeoraron vs FY26', icon: 'trendUp', nav: 'tab:graficos:fy' },
      nSolImpl: { v: String(sols.filter((s) => s.execStatus === 'implementada').length), foot: 'soluciones implementadas', icon: 'tool', nav: 'tab:plan:soluciones' },
      nSolPending: { v: String(sols.filter((s) => s.execStatus === 'implementada' && s.validation === 'pendiente').length), foot: 'implementadas, pendientes de validación', icon: 'clock', nav: 'tab:plan:soluciones' },
      nOverdue: { v: String(od.length), cls: od.length ? 'bad' : '', foot: 'acciones vencidas', icon: 'alert', nav: 'tab:plan:soluciones' },
      nUpcoming: { v: String(up.length), foot: 'próximos 7 días', icon: 'calendar', nav: 'tab:plan:soluciones' },
      projection: { v: isN(ag.projection) ? fmt(ag.projection, 0) : '—', foot: 'min/año · estimación (ritmo × ' + S.settings.weeksPerYear + ' sem.)', icon: 'sim', nav: 'tab:graficos:fy' },
      economic: { v: eco && isN(eco.saving) ? fmt(eco.saving, 0) + ' ' + esc(eco.currency) : '—', cls: eco && isN(eco.saving) ? (eco.saving >= 0 ? 'good' : 'bad') : '', foot: eco && isN(eco.saving) ? 'estimación, no ahorro realizado' : 'Configure costo por minuto', icon: 'money', nav: 'tab:plan:escenarios' }
    };
  }

  function list(rows, emptyMsg) {
    return rows.length ? '<ul class="lst">' + rows.join('') + '</ul>' : UI.empty(emptyMsg);
  }
  function pRow(p, right, sub) {
    return '<li><button type="button" class="lst-i" data-nav="problem:' + p.id + '">' + UI.dot(Entities.machineColor(p.machineId)) + '<span class="lst-t">' + esc(Entities.problemLabel(p)) + '<em>' + esc(sub || Entities.machine(p.machineId).name) + '</em></span><span class="lst-r">' + right + '</span></button></li>';
  }

  const W = {
    evolution: () => chartCard('home_evo', '', Charts.get('g_evolution'), { controls: '<label class="inline">Fuente <select data-chg="evoSrc">' + UI.opts([{ id: 'fy27', name: 'FY27 oficial por período' }, { id: 'campo', name: 'Campo semanal' }], S.dashboard.evoSource) + '</select></label>', cls: 'hero' }),
    ranking: () => chartCard('home_rank', '', Charts.get('g_ranking', { half: true, limit: 8 })),
    priorities: () => {
      const rk = Score.ranking(UI.fProblems(), { periodIds: UI.fPeriods(), range: UI.fRange() });
      const top = rk.combined.slice(0, 6);
      return card('Problemas prioritarios', list(top.map((r, i) => pRow(r.p, '<strong>' + fmt(r.priority, 1) + '</strong><em>#' + (i + 1) + '</em>', 'Score ' + fmt(r.score, 1) + ' · pérdidas norm. ' + fmt(r.nl, 0))), 'Sin problemas con Score completo y pérdidas.') + (rk.pending.length ? '<p class="note">' + rk.pending.length + ' problema(s) con Score pendiente o sin pérdidas en la fuente ' + esc(rk.label) + '.</p>' : ''), { icon: 'star', actions: btn('Ver ranking', 'navTo', { cls: 'sm link', data: { nav: 'tab:plan:score' } }) });
    },
    worst: () => {
      const ms = UI.fProblems().map((p) => Calc.problemMetrics(p, UI.fPeriods())).filter((m) => m.status.code === 'worse').sort((a, b) => b.var.abs - a.var.abs).slice(0, 6);
      return card('Mayores deterioros', list(ms.map((m) => pRow(m.p, '<strong class="bad">▲ ' + U.fmtSigned(m.var.abs, 1) + '</strong><em>' + (isN(m.var.pct) ? U.fmtSigned(m.var.pct, 0) + ' %' : 'desde 0') + '</em>')), 'Sin deterioros detectados.'), { icon: 'trendUp' });
    },
    best: () => {
      const ms = UI.fProblems().map((p) => Calc.problemMetrics(p, UI.fPeriods())).filter((m) => m.status.code === 'better').sort((a, b) => a.var.abs - b.var.abs).slice(0, 6);
      return card('Mayores mejoras', list(ms.map((m) => pRow(m.p, '<strong class="good">▼ ' + U.fmtSigned(m.var.abs, 1) + '</strong><em>' + U.fmtSigned(m.var.pct, 0) + ' %</em>')), 'Sin mejoras detectadas.'), { icon: 'trendDown' });
    },
    alerts: () => {
      const ms = UI.fProblems().map((p) => Calc.problemMetrics(p, UI.fPeriods())).filter((m) => m.status.alert).sort((a, b) => b.var.abs - a.var.abs);
      return card('Alertas de desvío', list(ms.map((m) => pRow(m.p, '<strong class="bad">' + U.fmtSigned(m.var.abs, 1) + ' min/sem</strong><em>' + (isN(m.var.pct) ? U.fmtSigned(m.var.pct, 1) + ' %' : 'incremento desde 0') + '</em>')), 'Ningún problema supera el umbral de ' + fmt(S.settings.deviationThreshold, 0) + ' %.'), { icon: 'alert', sub: 'Umbral ' + fmt(S.settings.deviationThreshold, 0) + ' %' });
    },
    relapse: () => {
      const r = Sol.relapses();
      return card('Alertas de reincidencia', list(r.map((x) => pRow(x.p, '<strong class="bad">⚠</strong>', x.msg)), 'Sin reincidencias confirmadas sobre referencias validadas.'), { icon: 'restore' });
    },
    next: () => {
      const od = Sol.overdue(), up = Sol.upcoming(7);
      const row = (x, cls) => '<li><button type="button" class="lst-i" data-nav="' + esc(x.nav) + '"><span class="badge ' + cls + '">' + esc(x.kind) + '</span><span class="lst-t">' + esc(x.label) + '<em>' + esc(x.owner || '') + '</em></span><span class="lst-r"><strong>' + U.fmtDate(x.due) + '</strong></span></button></li>';
      return card('Próximas acciones', (od.length ? '<h4 class="bad">Vencidas (' + od.length + ')</h4><ul class="lst">' + od.slice(0, 6).map((x) => row(x, 'b-worse')).join('') + '</ul>' : '') + '<h4>Próximos 7 días</h4>' + list(up.slice(0, 8).map((x) => row(x, 'b-st')), 'Sin actividades próximas.'), { icon: 'calendar' });
    },
    machines: () => {
      const ps = UI.fProblems();
      return card('Resumen por máquina', '<div class="mgrid">' + UI.fMachines().map((m) => {
        const mp = ps.filter((p) => p.machineId === m.id);
        const ag = Calc.aggregate(mp, UI.fPeriods());
        const alerts = mp.map((p) => Calc.problemMetrics(p, UI.fPeriods())).filter((x) => x.status.alert).length;
        return '<button type="button" class="mcard" style="--mc:' + m.color + '" data-nav="machine:' + m.id + '"><strong>' + esc(m.name) + '</strong><span>' + mp.length + ' problema(s) · ' + Entities.linesOf(m.id).length + ' líneas</span>' +
          '<span>FY26 ' + (ag.mode === 'common' ? fmt(ag.B, 1) : '—') + ' → FY27 ' + (ag.mode === 'common' ? fmt(ag.A, 1) : '—') + ' min/sem</span>' +
          '<span class="' + (ag.red && ag.red.pct > 0 ? 'good' : ag.red && ag.red.pct < 0 ? 'bad' : '') + '">Reducción ' + (ag.red && isN(ag.red.pct) ? U.fmtPct(ag.red.pct) : '—') + '</span>' + (alerts ? '<span class="bad">⚠ ' + alerts + ' alerta(s)</span>' : '') + '</button>';
      }).join('') + '</div>', { icon: 'plant' });
    },
    project: () => {
      const cw = Calc.currentWeek(); const pr = Calc.progress(UI.fProblems());
      return card('Estado general del proyecto', '<p class="muted small">' + (cw === null ? 'Defina la fecha de inicio del proyecto en Configuración o Plan.' : cw === 0 ? 'El proyecto aún no comenzó.' : 'Semana ' + Math.min(cw, 12) + ' de 12' + (cw > 12 ? ' (cronograma finalizado)' : '')) + '</p>' +
        S.plan.phases.map((ph) => { const p = Calc.phaseProgress(ph); const d = Calc.phaseDates(ph); const late = d.to && d.to < U.todayISO() && (p.pct || 0) < 100; return '<div class="pbar"><span>' + esc(ph.name) + (late ? ' <em class="bad">atrasada</em>' : '') + '</span><span class="cbar"><i style="width:' + (p.pct || 0) + '%"></i></span><strong>' + (isN(p.pct) ? fmt(p.pct, 0) + ' %' : '—') + '</strong></div>'; }).join('') +
        '<p class="note">Avance simple ' + (isN(pr.simple) ? fmt(pr.simple, 0) + ' %' : '—') + (isN(pr.weighted) ? ' · ponderado por pérdidas FY26 ' + fmt(pr.weighted, 0) + ' %' : '') + '. El avance de gestión no equivale a reducción de pérdidas.</p>', { icon: 'plan', actions: btn('Ver Plan', 'navTo', { cls: 'sm link', data: { nav: 'tab:plan:cronograma' } }) });
    }
  };

  UI.views.inicio = () => {
    const kd = kpiData();
    const kdefs = new Map(KPI_DEFS);
    const kpis = S.dashboard.kpis.filter((k) => kd[k]).map((k) => kpi(kdefs.get(k), kd[k].v, { foot: kd[k].foot, icon: kd[k].icon, nav: kd[k].nav, cls: kd[k].cls, tip: kd[k].tip })).join('');
    const wid = S.dashboard.widgets.filter((w) => w.visible);
    const hero = [], rest = [];
    wid.forEach((w) => { if (w.id === 'kpis') hero.push('<div class="kpis">' + (kpis || UI.empty('Sin indicadores seleccionados.')) + '</div>'); else if (w.id === 'evolution') hero.push(W.evolution()); else if (W[w.id]) rest.push(W[w.id]()); });
    return '<div class="page-h"><div><h1>Resumen ejecutivo</h1><p>Proyecto de reducción de minutos de parada · ' + Entities.activeProblems().length + ' problemas identificados</p></div><div class="page-act">' + btn('Personalizar', 'customizeDash', { icon: 'gear', cls: 'ghost sm' }) + '</div></div>' +
      UI.filterBar() + hero.join('') + '<div class="grid2 dash">' + rest.join('') + '</div>';
  };

  function customize() {
    const kd = KPI_DEFS; const wd = new Map(WIDGET_DEFS);
    const kp = S.dashboard.kpis;
    const orderedK = kp.map((k) => kd.find((x) => x[0] === k)).filter(Boolean).concat(kd.filter((x) => !kp.includes(x[0])));
    return '<div class="grid2"><div><h4>Indicadores (KPIs)</h4><ul class="sortlist">' + orderedK.map((k) => { const on = kp.includes(k[0]); return '<li><label class="chk"><input type="checkbox" data-act="dashKpi" data-id="' + k[0] + '"' + (on ? ' checked' : '') + '><span>' + esc(k[1]) + '</span></label>' + (on ? iconBtn('chevU', 'dashMove', 'Subir', { list: 'kpis', id: k[0], d: -1 }) + iconBtn('chevD', 'dashMove', 'Bajar', { list: 'kpis', id: k[0], d: 1 }) : '') + '</li>'; }).join('') + '</ul></div>' +
      '<div><h4>Componentes</h4><ul class="sortlist">' + S.dashboard.widgets.map((w) => '<li><label class="chk"><input type="checkbox" data-act="dashWidget" data-id="' + w.id + '"' + (w.visible ? ' checked' : '') + '><span>' + esc(wd.get(w.id)) + '</span></label>' + iconBtn('chevU', 'dashMove', 'Subir', { list: 'widgets', id: w.id, d: -1 }) + iconBtn('chevD', 'dashMove', 'Bajar', { list: 'widgets', id: w.id, d: 1 }) + '</li>').join('') + '</ul></div></div><p class="note">La configuración se guarda automáticamente.</p>';
  }
  Object.assign(UI.actions, {
    customizeDash: () => UI.modal({ title: 'Personalizar Inicio', icon: 'gear', wide: true, render: customize, foot: btn('Listo', 'closeModal', { cls: 'primary' }) }),
    dashKpi: (el) => { const k = S.dashboard.kpis; const i = k.indexOf(el.dataset.id); if (i >= 0) k.splice(i, 1); else k.push(el.dataset.id); App.commit('Dashboard'); },
    dashWidget: (el) => { const w = S.dashboard.widgets.find((x) => x.id === el.dataset.id); w.visible = !w.visible; App.commit('Dashboard'); },
    dashMove: (el) => {
      const arr = S.dashboard[el.dataset.list]; const d = Number(el.dataset.d);
      const i = arr.findIndex((x) => (x.id || x) === el.dataset.id); const j = i + d;
      if (i < 0 || j < 0 || j >= arr.length) return; const t = arr[i]; arr[i] = arr[j]; arr[j] = t; App.commit('Dashboard');
    },
    evoSrc: (el) => { S.dashboard.evoSource = el.value; App.commit('Dashboard'); }
  });
})();
