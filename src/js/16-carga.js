/* =====================================================================
   PESTAÑA CARGA DE DATOS · FY26 (base anual) y FY27 (períodos)
   Carga manual tipo planilla. Vacío = no medido; 0 = medición válida.
   ===================================================================== */
(() => {
  const esc = U.esc, fmt = U.fmt, isN = U.isNum, ic = U.icon;
  const { card, btn, iconBtn, field, statusBadge } = UI;
  const st = UI.st;
  const SUBS = [['fy27', 'FY27 por períodos', 'calendar'], ['fy26', 'FY26 base histórica', 'history']];

  function cellInput(bind, value, grid, aria) {
    return '<input type="text" inputmode="decimal" class="cell' + (value === 0 ? ' zero' : '') + '" data-bind="' + esc(bind) + '" data-type="num" data-grid="' + grid + '" value="' + U.numIn(value) + '" placeholder="sin dato" aria-label="' + esc(aria) + '">';
  }

  function fy27() {
    const iss = Calc.periodIssues();
    const pers = S.fy27.periods.slice().sort((a, b) => U.cmpStr(a.from, b.from));
    let sel = st.sel.period && U.byId(S.fy27.periods, st.sel.period) ? st.sel.period : (pers[pers.length - 1] || {}).id;
    st.sel.period = sel;
    const per = U.byId(S.fy27.periods, sel);
    const chips = pers.map((p) => { const bad = (iss[p.id] || []).some((x) => x.level === 'error'); return '<button type="button" class="pchip' + (p.id === sel ? ' on' : '') + (bad ? ' bad' : '') + '" data-act="selPeriod" data-id="' + p.id + '">' + (bad ? '⚠ ' : '') + esc(p.name || 'Período') + '<em>' + U.fmtDate(p.from).slice(0, 5) + '–' + U.fmtDate(p.to).slice(0, 5) + '</em></button>'; }).join('');
    const params = '<div class="grid4">' + field('Inicio FY27', 'settings:x:fy27Start', S.settings.fy27Start, 'date') + field('Fecha de corte de datos', 'settings:x:fy27Cutoff', S.settings.fy27Cutoff, 'date', { hint: 'vacío = hoy (' + U.fmtDate(U.todayISO()) + ')' }) +
      field('Semanas operativas por año', 'settings:x:weeksPerYear', S.settings.weeksPerYear, 'num') + '<div class="mini"><span>Intervalo fiscal</span><strong>' + U.fmtDate(S.settings.fy27Start) + '</strong><em>al ' + U.fmtDate(Calc.fiscalEnd()) + '</em></div></div>';
    let editor = '';
    if (per) {
      const d = U.daysInclusive(per.from, per.to); const Wv = Calc.periodWeeks(per.from, per.to, S.settings.weeksPerYear);
      editor = '<div class="grid5">' + field('Nombre', 'period:' + per.id + ':name', per.name, 'text') + field('Desde', 'period:' + per.id + ':from', per.from, 'date') + field('Hasta', 'period:' + per.id + ':to', per.to, 'date') +
        '<div class="mini"><span>Días (inclusivos)</span><strong>' + (isN(d) && d > 0 ? fmt(d, 0) : '—') + '</strong><em>ambos extremos</em></div><div class="mini"><span>Semanas operativas eq.</span><strong>' + fmt(Wv, 3) + '</strong><em>(días/7)×(' + S.settings.weeksPerYear + '/52)</em></div></div>' +
        ((iss[per.id] || []).length ? '<ul class="issues">' + iss[per.id].map((x) => '<li class="' + x.level + '">' + ic('alert') + esc(x.msg) + (x.level === 'error' ? ' — excluido de las agregaciones' : '') + '</li>').join('') + '</ul>' : '');
    }
    const valid = per && !(iss[per.id] || []).some((x) => x.level === 'error');
    let table = '';
    if (per) {
      const rows = Entities.machinesSorted().map((m) => {
        const ps = S.problems.filter((p) => p.machineId === m.id && Entities.real(p) && !p.archived);
        const head = '<tr class="mrow"><td colspan="8">' + UI.dot(m.color) + '<strong>' + esc(m.name) + '</strong> ' + btn('Problema', 'addProblem', { icon: 'plus', cls: 'sm link', data: { m: m.id } }) + '</td></tr>';
        const body = ps.map((p) => {
          const mt = Calc.problemMetrics(p, null);
          const v = Calc.recordOf(p.id, per.id);
          const exp = st.sel.expLine === p.id + per.id;
          const lr = (S.fy27.lineRecords[p.id] || {})[per.id] || {};
          const lsum = Object.values(lr).filter(isN); const lTot = lsum.length ? U.sum(lsum) : null;
          const incons = isN(v) && isN(lTot) && Math.abs(lTot - v) > 1e-6;
          let row = '<tr><td class="ind"><button type="button" class="linklike" data-nav="problem:' + p.id + '">' + esc(Entities.problemLabel(p)) + '</button></td><td>' + cellInput('root:x:fy27.records.' + p.id + '.' + per.id, v, 'fy27', 'Minutos de ' + Entities.problemLabel(p)) + '</td>' +
            '<td class="num">' + fmt(mt.B, 1) + '</td><td class="num">' + fmt(mt.A, 1) + '</td><td class="num">' + U.fmtSigned(mt.var.abs, 1) + '</td><td class="num">' + (isN(mt.var.pct) ? U.fmtSigned(mt.var.pct, 1) + ' %' : mt.var.kind === 'fromZero' ? 'desde 0' : '—') + '</td><td>' + statusBadge(mt.status) + '</td><td>' + iconBtn(exp ? 'chevU' : 'split', 'expLine', 'Desagregación por línea', { k: p.id + per.id }) + (incons ? '<span class="badge b-warn" title="La suma por líneas (' + fmt(lTot, 1) + ') difiere del total de máquina (' + fmt(v, 1) + '). No se suman ambos valores.">≠ líneas</span>' : '') + '</td></tr>';
          if (exp) row += '<tr class="sub"><td colspan="8"><div class="linegrid">' + Entities.linesOf(m.id).concat([{ id: CFG.UNK_LINE, name: 'Sin identificar' }]).map((l) => '<label class="fld"><span class="fld-l">' + esc(l.name) + '</span>' + cellInput('root:x:fy27.lineRecords.' + p.id + '.' + per.id + '.' + l.id, lr[l.id], 'fy27l', 'Minutos ' + l.name) + '</label>').join('') + '<div class="mini"><span>Suma por líneas</span><strong>' + fmt(lTot, 1) + '</strong><em>métrica independiente del total de máquina</em></div></div></td></tr>';
          return row;
        }).join('');
        return head + (body || '<tr><td colspan="8" class="muted ind">Sin problemas identificados. Agregue uno para cargar datos.</td></tr>');
      }).join('');
      table = '<div class="tbl-wrap sheet" data-keep-scroll="fy27t"><table class="tbl edit"><thead><tr><th>Máquina / problema</th><th>Minutos del período</th><th class="num">Base FY26 (min/sem)</th><th class="num">Ritmo FY27 (min/sem)</th><th class="num">Var. abs.</th><th class="num">Var. %</th><th>Estado</th><th>Líneas</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<p class="note">Enter / ↓ / ↑ para moverse entre celdas. Campo vacío = no medido (no entra en el denominador); 0 = medición válida de cero minutos (resaltada). Ritmo FY27 = Σ minutos / Σ semanas equivalentes de los períodos con dato. ' + (valid ? '' : '<strong class="bad">Este período tiene errores y no se usa en los cálculos.</strong>') + '</p>';
    }
    return card('Parámetros FY27', params, { icon: 'gear' }) +
      card('Períodos', '<div class="chips">' + (chips || '<span class="muted small">Sin períodos. Cree uno o divida en meses.</span>') + '</div><div class="row-ctl">' + btn('+ Período', 'addPeriod', { cls: 'sm' }) + btn('Dividir en meses', 'splitMonths', { icon: 'split', cls: 'sm ghost' }) + (per ? btn('Eliminar', 'delPeriod', { icon: 'trash', cls: 'sm ghost danger-t', data: { id: per.id } }) : '') + '</div>' + editor, { icon: 'calendar' }) +
      (per ? card('Carga FY27 · ' + (per.name || 'período'), table, { icon: 'table' }) : '');
  }

  function fy26() {
    const rows = Entities.machinesSorted().map((m) => {
      const ls = Entities.linesOf(m.id);
      const ps = S.problems.filter((p) => p.machineId === m.id && Entities.real(p) && !p.archived);
      const head = '<tr class="mrow"><td colspan="' + (4 + ls.length) + '">' + UI.dot(m.color) + '<strong>' + esc(m.name) + '</strong> ' + btn('Problema', 'addProblem', { icon: 'plus', cls: 'sm link', data: { m: m.id } }) + '</td></tr>' +
        '<tr class="subh"><td></td><td>Total máquina (oficial)</td><td class="num">Base min/sem</td>' + ls.map((l) => '<td>' + esc(l.name) + '</td>').join('') + '<td>Control</td></tr>';
      const body = ps.map((p) => {
        const lv = ls.map((l) => p.fy26Lines[l.id]).filter(isN);
        const lTot = lv.length ? U.sum(lv) : null;
        const incons = isN(p.fy26) && isN(lTot) && Math.abs(lTot - p.fy26) > 1e-6;
        return '<tr><td class="ind"><button type="button" class="linklike" data-nav="problem:' + p.id + '">' + esc(Entities.problemLabel(p)) + '</button></td><td>' + cellInput('problem:' + p.id + ':fy26', p.fy26, 'fy26', 'FY26 ' + Entities.problemLabel(p)) + '</td><td class="num">' + fmt(Calc.baseWeekly(p.fy26, S.settings.weeksPerYear), 1) + '</td>' +
          ls.map((l) => '<td>' + cellInput('problem:' + p.id + ':fy26Lines.' + l.id, p.fy26Lines[l.id], 'fy26l', 'FY26 ' + l.name) + '</td>').join('') +
          '<td>' + (incons ? '<span class="badge b-warn">≠ suma líneas ' + fmt(lTot, 0) + '</span>' : isN(lTot) ? '<span class="muted small">líneas: ' + fmt(lTot, 0) + '</span>' : '<span class="muted small">sin desagregar</span>') + '</td></tr>';
      }).join('');
      return head + (body || '<tr><td colspan="' + (4 + ls.length) + '" class="muted ind">Sin problemas identificados.</td></tr>');
    }).join('');
    const tot = Entities.activeProblems().filter((p) => isN(p.fy26));
    return card('FY26 · minutos anuales de partida por máquina y problema', '<div class="tbl-wrap sheet" data-keep-scroll="fy26t"><table class="tbl edit"><tbody>' + rows + '</tbody></table></div>' +
      '<p class="note">El total de máquina es el registro oficial (el mismo que muestra Plan y la ficha del problema). La desagregación por línea es opcional y explícita: no se reparte automáticamente y nunca se suma al total. Si ambos existen y difieren, se advierte. Total cargado: ' + fmt(U.sum(tot, (p) => p.fy26), 0) + ' min/año en ' + tot.length + ' problema(s). Base semanal = FY26 / ' + S.settings.weeksPerYear + '.</p>', { icon: 'history' });
  }

  UI.views.carga = () => '<div class="page-h"><div><h1>Carga de datos</h1><p>Registros oficiales cargados manualmente · separados de las observaciones de campo</p></div></div>' + UI.subtabs('carga', SUBS) + (st.sub.carga === 'fy26' ? fy26() : fy27());

  /** 13.3 Genera meses calendario desde el primer mes completo posterior al inicio fiscal hasta el mes de corte (último parcial). */
  function monthPeriods(start, cutoff) {
    if (!U.isISO(start) || !U.isISO(cutoff) || cutoff < start) return [];
    let [y, m] = start.split('-').map(Number);
    if (Number(start.slice(8)) !== 1) { m++; if (m > 12) { m = 1; y++; } }
    const out = [];
    for (let i = 0; i < 24; i++) {
      const from = y + '-' + U.pad(m) + '-01';
      if (from > cutoff) break;
      const end = U.monthEnd(y, m);
      const to = end > cutoff ? cutoff : end;
      out.push({ name: U.MONTHS[m - 1][0].toUpperCase() + U.MONTHS[m - 1].slice(1) + ' ' + y + (to < end ? ' (parcial)' : ''), from, to });
      m++; if (m > 12) { m = 1; y++; }
    }
    return out;
  }
  Views.monthPeriods = monthPeriods;
  function recordsInPeriod(id) {
    let n = 0;
    Object.values(S.fy27.records).forEach((r) => { if (r && isN(r[id])) n++; });
    Object.values(S.fy27.lineRecords).forEach((r) => { if (r && r[id]) n += Object.values(r[id]).filter(isN).length; });
    return n;
  }
  function removePeriodData(id) {
    Object.values(S.fy27.records).forEach((r) => { if (r) delete r[id]; });
    Object.values(S.fy27.lineRecords).forEach((r) => { if (r) delete r[id]; });
    S.filters.periods = S.filters.periods.filter((x) => x !== id);
  }
  Object.assign(UI.actions, {
    selPeriod: (el) => { st.sel.period = el.dataset.id; UI.render(); },
    expLine: (el) => { st.sel.expLine = st.sel.expLine === el.dataset.k ? null : el.dataset.k; UI.render(); },
    addPeriod: () => {
      const last = S.fy27.periods.slice().sort((a, b) => U.cmpStr(a.from, b.from)).pop();
      const from = last && U.isISO(last.to) ? U.addDays(last.to, 1) : S.settings.fy27Start || U.todayISO();
      const p = { id: U.uid('per'), name: 'Período ' + (S.fy27.periods.length + 1), from, to: U.addDays(from, 6) };
      S.fy27.periods.push(p); st.sel.period = p.id; App.commit('Período');
    },
    delPeriod: async (el) => {
      const p = U.byId(S.fy27.periods, el.dataset.id); const n = recordsInPeriod(p.id);
      if (!(await UI.confirm('¿Eliminar el período “' + (p.name || '') + '”?', { danger: true, ok: 'Eliminar', detail: n ? 'Tiene ' + n + ' registro(s) asociados que también se eliminarán. Se crea una versión previa.' : 'No tiene registros asociados.' }))) return;
      if (n) await App.snapshot('Antes de eliminar período ' + (p.name || ''), 'FY27');
      removePeriodData(p.id); S.fy27.periods = S.fy27.periods.filter((x) => x.id !== p.id); st.sel.period = null; App.commit('Período');
    },
    splitMonths: async () => {
      const gen = monthPeriods(S.settings.fy27Start, Calc.cutoff());
      if (!gen.length) return UI.toast('No hay meses completos entre el inicio FY27 y la fecha de corte.', 'error');
      const keep = S.fy27.periods.filter((p) => gen.some((g) => g.from === p.from && g.to === p.to));
      const drop = S.fy27.periods.filter((p) => !keep.includes(p));
      const n = U.sum(drop, (p) => recordsInPeriod(p.id));
      const ok = await UI.confirm('Se generarán ' + gen.length + ' período(s) mensuales (' + gen[0].name + ' a ' + gen[gen.length - 1].name + ').', { ok: 'Generar', danger: n > 0, detail: (drop.length ? drop.length + ' período(s) existentes con fechas distintas serán reemplazados' + (n ? ' y se eliminarán ' + n + ' registro(s) asociados (se crea una versión previa)' : '') + '. ' : '') + (keep.length ? keep.length + ' período(s) idénticos conservan sus registros. ' : '') + 'El tramo inicial parcial (si lo hay) puede agregarse manualmente con “+ Período”.' });
      if (!ok) return;
      if (drop.length) await App.snapshot('Antes de dividir en meses', 'FY27');
      drop.forEach((p) => removePeriodData(p.id));
      S.fy27.periods = gen.map((g) => { const k = keep.find((p) => p.from === g.from && p.to === g.to); return k ? Object.assign(k, { name: k.name || g.name }) : { id: U.uid('per'), name: g.name, from: g.from, to: g.to }; });
      st.sel.period = S.fy27.periods[S.fy27.periods.length - 1].id; App.commit('Períodos'); UI.toast(gen.length + ' períodos mensuales generados.', 'ok');
    }
  });
})();
