/* =====================================================================
   MÓDULO 13 · GESTIÓN DEL PROYECTO — Ficha de problema, soluciones,
   validación, estandarización y reincidencia.
   ===================================================================== */

const Views = {};

const Sol = (() => {
  const isN = U.isNum;
  /** 10.8 Compara pérdidas antes/después con fuente y exposición equivalentes. */
  function validate(s) {
    const p = Entities.problem(s.problemId); if (!p) return { ok: false, msg: 'Problema inexistente' };
    const b = s.before, a = s.after;
    if (![b.from, b.to, a.from, a.to].every(U.isISO)) return { ok: false, msg: 'Defina los períodos anterior y posterior.' };
    if (b.to < b.from || a.to < a.from) return { ok: false, msg: 'Período invertido.' };
    if (a.from <= b.to) return { ok: false, msg: 'El período posterior debe comenzar después del anterior.' };
    let before, after, unit, detail = '';
    if (s.source === 'fy27') {
      const r = (f, t) => { const pairs = Calc.periods().filter((x) => x.from >= f && x.to <= t).map((x) => ({ m: Calc.recordOf(p.id, x.id), W: x.W })).filter((x) => x.m !== null); return { v: Calc.rate(pairs), n: pairs.length }; };
      const rb = r(b.from, b.to), ra = r(a.from, a.to);
      before = rb.v; after = ra.v; unit = 'min/sem (FY27 oficial)'; detail = rb.n + ' y ' + ra.n + ' período(s) FY27 completamente incluidos';
    } else {
      const ids = new Set([p.id]);
      const ob = Calc.observation(p.machineId, b.from, b.to, null, ids), oa = Calc.observation(p.machineId, a.from, a.to, null, ids);
      before = ob.rate; after = oa.rate; unit = 'min/h observada (campo)'; detail = U.fmt(ob.hours, 1) + ' h y ' + U.fmt(oa.hours, 1) + ' h observadas';
    }
    if (!isN(before) || !isN(after)) return { ok: false, msg: 'Datos insuficientes en alguno de los períodos (' + detail + ').', before, after, unit };
    const abs = after - before;
    const pct = before > 0 ? (before - after) / before * 100 : null;
    const others = S.solutions.filter((o) => o.id !== s.id && o.problemId === s.problemId && U.isISO(o.implDate) && o.implDate >= b.from && o.implDate <= a.to);
    return { ok: true, before, after, abs, pct, unit, detail, concurrent: others };
  }
  /** 10.9 Reincidencia: requiere al menos dos datos posteriores consecutivos por encima de la referencia validada. */
  function relapse(s) {
    const ref = s.validatedRef; const p = Entities.problem(s.problemId);
    if (!ref || !isN(ref.value) || !p || !U.isISO(ref.date)) return null;
    const thr = 1 + (S.settings.deviationThreshold || 0) / 100;
    let vals = [];
    if (ref.source === 'fy27') vals = Calc.periods().filter((x) => x.from > ref.date).map((x) => ({ label: x.name || U.fmtDate(x.from), v: Calc.recordOf(p.id, x.id) === null ? null : Calc.recordOf(p.id, x.id) / x.W })).filter((x) => x.v !== null);
    else {
      const ws = Calc.weeksBetween(U.addDays(ref.date, 1), U.todayISO());
      vals = ws.map((w) => { const ob = Calc.observation(p.machineId, w, U.addDays(w, 6), null, new Set([p.id])); return ob.hours > 0 ? { label: 'sem. ' + U.fmtDate(w), v: ob.rate } : null; }).filter(Boolean);
    }
    if (!vals.length) return { level: 'none', msg: 'Sin datos posteriores a la validación.' };
    const lim = ref.value * thr;
    const last2 = vals.slice(-2);
    if (last2.length === 2 && last2.every((x) => x.v > lim && x.v > ref.value)) return { level: 'alert', msg: 'Reincidencia probable: ' + last2.map((x) => x.label + ' ' + U.fmt(x.v, 2)).join(' y ') + ' superan la referencia validada (' + U.fmt(ref.value, 2) + ' ' + ref.unit + ') en más de ' + S.settings.deviationThreshold + ' %.', p, s };
    if (vals[vals.length - 1].v > lim) return { level: 'signal', msg: 'Señal aislada no confirmada: ' + vals[vals.length - 1].label + ' supera la referencia.', p, s };
    return { level: 'ok', msg: 'Sin indicios de reincidencia.' };
  }
  function relapses() { return S.solutions.filter((s) => s.validation === 'eficaz').map((s) => relapse(s)).filter((r) => r && r.level === 'alert'); }
  function overdue() {
    const t = U.todayISO(); const out = [];
    S.solutions.forEach((s) => { if (U.isISO(s.due) && s.due < t && !['implementada', 'descartada'].includes(s.execStatus)) out.push({ kind: 'Solución', label: s.desc || '(sin descripción)', due: s.due, nav: 'solution:' + s.id, owner: s.owner }); });
    S.plan.todos.forEach((x) => { if (U.isISO(x.due) && x.due < t && x.status !== 'hecha') out.push({ kind: 'Pendiente', label: x.text || '(sin texto)', due: x.due, nav: 'tab:plan:pendientes', owner: x.owner }); });
    Entities.activeProblems().forEach((p) => { if (U.isISO(p.due) && p.due < t && p.status !== 'resuelto') out.push({ kind: 'Problema', label: Entities.problemLabel(p), due: p.due, nav: 'problem:' + p.id, owner: p.owner }); });
    return out.sort((a, b) => U.cmpStr(a.due, b.due));
  }
  function upcoming(days = 7) {
    const t = U.todayISO(), lim = U.addDays(t, days); const out = [];
    S.solutions.forEach((s) => { if (U.isISO(s.due) && s.due >= t && s.due <= lim && !['implementada', 'descartada'].includes(s.execStatus)) out.push({ kind: 'Solución', label: s.desc || '(sin descripción)', due: s.due, nav: 'solution:' + s.id, owner: s.owner }); });
    S.plan.todos.forEach((x) => { if (U.isISO(x.due) && x.due >= t && x.due <= lim && x.status !== 'hecha') out.push({ kind: 'Pendiente', label: x.text, due: x.due, nav: 'tab:plan:pendientes', owner: x.owner }); });
    S.plan.diagDays.forEach((d) => { if (U.isISO(d.date) && d.date >= t && d.date <= lim && d.activities.some((a) => !a.done)) out.push({ kind: 'Diagnóstico', label: 'Día ' + d.n + ': ' + d.activities.filter((a) => !a.done).length + ' actividad(es)', due: d.date, nav: 'tab:trabajo:checklist' }); });
    S.plan.phases.forEach((ph) => { const d = Calc.phaseDates(ph); if (d.from && d.from >= t && d.from <= lim) out.push({ kind: 'Fase', label: 'Inicio: ' + ph.name, due: d.from, nav: 'tab:plan:cronograma' }); });
    return out.sort((a, b) => U.cmpStr(a.due, b.due));
  }
  return { validate, relapse, relapses, overdue, upcoming };
})();

(() => {
  const esc = U.esc, ic = U.icon, fmt = U.fmt, isN = U.isNum;
  const { card, btn, iconBtn, field, badge, statusBadge, opts } = UI;
  const st = UI.st;

  Views.openProblem = (id, tab, focusSol) => {
    const p = Entities.problem(id); if (!p) return UI.toast('El problema ya no existe.', 'error');
    st.sel.prob = id; st.sel.probTab = tab || st.sel.probTab || 'general'; st.sel.focusSol = focusSol || null;
    if (!['general', 'seguimiento', 'causa', 'score', 'soluciones', 'historial'].includes(st.sel.probTab)) st.sel.probTab = 'general';
    UI.st.modal = UI.st.modal.filter((m) => m.kind !== 'problem');
    UI.modal({ kind: 'problem', xl: true, noFocus: true, title: 'Ficha de problema', icon: 'target', render: () => renderProblem(), foot: () => problemFoot() });
    if (focusSol) setTimeout(() => { const el = document.getElementById('sol_' + focusSol); if (el) el.scrollIntoView({ block: 'start' }); }, 60);
  };

  function problemFoot() {
    const p = Entities.problem(st.sel.prob); if (!p) return '';
    return btn(p.archived ? 'Desarchivar' : 'Archivar', 'archiveProblem', { icon: 'archive', cls: 'ghost', data: { id: p.id } }) +
      btn('Eliminar', 'deleteProblem', { icon: 'trash', cls: 'ghost danger-t', data: { id: p.id } }) +
      btn('Ver en Planta', 'navTo', { icon: 'plant', cls: 'ghost', data: { nav: 'machine:' + p.machineId } }) +
      '<span class="grow"></span>' + btn('Cerrar', 'closeModal', { cls: 'primary' });
  }

  function renderProblem() {
    const p = Entities.problem(st.sel.prob); if (!p) return UI.empty('Problema inexistente.');
    const m = Entities.machine(p.machineId);
    const mt = Calc.problemMetrics(p, UI.fPeriods());
    const sc = Score.of(p);
    const ev = Calc.events({ problemId: p.id });
    const tabs = [['general', 'General', 'edit'], ['seguimiento', 'Seguimiento', 'check'], ['causa', 'Causa raíz', 'fish'], ['score', 'Score', 'star'], ['soluciones', 'Soluciones (' + S.solutions.filter((s) => s.problemId === p.id).length + ')', 'bulb'], ['historial', 'Historial', 'history']];
    const head = '<div class="ph"><div class="ph-t">' + UI.dot(m.color) + '<input class="ph-title" data-bind="problem:' + p.id + ':title" data-type="text" value="' + esc(p.title) + '" placeholder="Título del problema" aria-label="Título del problema"><span class="muted">' + esc(m.name) + '</span>' + (p.archived ? badge('Archivado', 'b-none') : '') + badge(UI.probStatusName(p.status), 'b-st') + '</div>' +
      '<div class="ph-kpis">' +
      mini('Base FY26', fmt(mt.B, 1), 'min/sem') + mini('Ritmo FY27', fmt(mt.A, 1), 'min/sem') +
      mini('Reducción', mt.red.kind === 'fromZero' ? '▲ desde 0' : U.fmtPct(mt.red.pct), statusBadge(mt.status), true) +
      mini('Score', sc.score !== null ? fmt(sc.score, 1) : 'Pendiente', sc.pending.length ? 'faltan ' + sc.pending.length : '/100') +
      mini('Avance', fmt(mt.steps, 0) + ' %', 'pasos') + mini('Campo', fmt(U.sum(ev, (e) => e.minutes), 0), ev.length + ' eventos') + '</div></div>';
    const nav = '<nav class="subtabs" role="tablist">' + tabs.map((t) => '<button type="button" role="tab" class="subtab' + (st.sel.probTab === t[0] ? ' on' : '') + '" aria-selected="' + (st.sel.probTab === t[0]) + '" data-act="probTab" data-val="' + t[0] + '">' + ic(t[2]) + esc(t[1]) + '</button>').join('') + '</nav>';
    const body = { general: tGeneral, seguimiento: tSeg, causa: tCausa, score: tScore, soluciones: tSol, historial: tHist }[st.sel.probTab](p, mt);
    return head + nav + '<div class="ptab">' + body + '</div>';
  }
  function mini(label, value, foot, html) { return '<div class="mini"><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong><em>' + (html ? foot : esc(foot)) + '</em></div>'; }

  function tGeneral(p) {
    const lines = Entities.linesOf(p.machineId).concat([{ id: CFG.UNK_LINE, name: 'Sin identificar' }]);
    const others = Entities.activeProblems().filter((x) => x.id !== p.id && x.machineId !== p.machineId);
    return '<div class="grid2">' +
      '<div>' + field('Descripción', 'problem:' + p.id + ':desc', p.desc, 'textarea') +
      '<div class="grid2 tight">' + field('Máquina', 'problem:' + p.id + ':machineId', p.machineId, 'select', { list: Entities.machinesSorted() }) +
      field('Estado', 'problem:' + p.id + ':status', p.status, 'select', { list: CFG.STATUSES }) +
      field('Responsable principal', 'problem:' + p.id + ':owner', p.owner, 'person', { ph: 'Escribir o elegir' }) +
      field('Fecha de inicio', 'problem:' + p.id + ':start', p.start, 'date') + field('Fecha límite', 'problem:' + p.id + ':due', p.due, 'date') +
      field('Minutos anuales FY26', 'problem:' + p.id + ':fy26', p.fy26, 'num', { hint: 'mismo registro que Carga de datos', ph: 'vacío = sin dato' }) +
      field('Minutos semanales actuales (manual)', 'problem:' + p.id + ':manualWeekly', p.manualWeekly, 'num', { ph: 'vacío = sin dato' }) + '</div></div>' +
      '<div><fieldset class="fgroup"><legend>Líneas donde ocurre</legend><div class="fopts">' + lines.map((l) => '<label class="chk"><input type="checkbox" data-act="toggleArr" data-kind="problem" data-id="' + p.id + '" data-path="lineIds" data-val="' + l.id + '"' + (p.lineIds.includes(l.id) ? ' checked' : '') + '><span>' + esc(l.name) + '</span></label>').join('') + '</div></fieldset>' +
      '<fieldset class="fgroup"><legend>Tipos de problema</legend><div class="fopts">' + CFG.TYPES.map((t) => '<label class="chk"><input type="checkbox" data-act="toggleArr" data-kind="problem" data-id="' + p.id + '" data-path="types" data-val="' + t.id + '"' + (p.types.includes(t.id) ? ' checked' : '') + '><span>' + esc(t.name) + '</span></label>').join('') + '</div>' + (p.types.length > 1 ? '<p class="note">Con ' + p.types.length + ' categorías, los minutos se reparten en partes iguales solo en el análisis por tipo.</p>' : '') + '</fieldset>' +
      '<fieldset class="fgroup"><legend>Problemas equivalentes en otras máquinas</legend><div class="fopts scroll">' + (others.length ? others.map((o) => '<label class="chk"><input type="checkbox" data-act="relate" data-a="' + p.id + '" data-b="' + o.id + '"' + (p.related.includes(o.id) ? ' checked' : '') + '><span>' + UI.dot(Entities.machineColor(o.machineId)) + esc(Entities.problemLabel(o)) + '</span></label>').join('') : '<span class="muted small">No hay problemas en otras máquinas.</span>') + '</div><p class="note">Se conservan registros, análisis y soluciones independientes.</p></fieldset></div></div>' +
      '<div class="grid3">' + field('Notas', 'problem:' + p.id + ':notes', p.notes, 'textarea') + field('Resultados', 'problem:' + p.id + ':results', p.results, 'textarea') + field('Lecciones aprendidas', 'problem:' + p.id + ':lessons', p.lessons, 'textarea') + '</div>';
  }

  function tSeg(p) {
    const steps = S.plan.steps.map((s, i) => '<label class="step' + (p.steps[i] ? ' done' : '') + '"><input type="checkbox" data-act="toggleStep" data-id="' + p.id + '" data-i="' + i + '"' + (p.steps[i] ? ' checked' : '') + '><span class="n">' + (i + 1) + '</span><span class="t">' + esc(s.name) + '</span><em>' + esc(UI.nameOf(S.plan.phases, s.phaseId)) + '</em></label>').join('');
    const ref = st.sel.weekRef || U.weekStart(U.todayISO());
    const weeks = [3, 2, 1, 0].map((i) => U.addDays(ref, -7 * i));
    const rows = weeks.map((w) => {
      const r = Calc.problemWeek(p, w);
      const ev = Calc.events({ problemId: p.id, from: w, to: U.addDays(w, 6) });
      return '<tr><td>' + U.fmtDate(w) + ' – ' + U.fmtDate(U.addDays(w, 6)) + '</td><td>' + (r.kind === 'none' ? '<span class="muted">Sin observación</span>' : r.kind === 'zero' ? 'Observada sin eventos' : 'Con eventos') + '</td><td class="num">' + (r.kind === 'none' ? '—' : fmt(r.minutes, 0)) + '</td><td>' + ev.map((e) => '<a href="#" data-nav="event:' + e.id + '">' + U.fmtDate(e.date).slice(0, 5) + ' ' + esc(e.time || '') + ' · ' + fmt(e.minutes, 0) + ' min</a>').join('<br>') + '</td></tr>';
    }).join('');
    const cur = Calc.currentValue(p);
    return '<div class="grid2"><div>' + card('Ocho pasos de seguimiento', '<div class="steps">' + steps + '</div><p class="note">Avance simple: ' + fmt(Calc.stepsPct(p), 0) + ' % (pasos completados / total × 100). El avance de gestión no equivale a reducción de pérdidas.</p>', { icon: 'check' }) + '</div>' +
      '<div>' + card('Seguimiento de 4 semanas', '<div class="row-ctl">' + iconBtn('chevL', 'weekNav', 'Semanas anteriores', { d: -7 }) + '<span>Hasta semana del ' + U.fmtDate(ref) + '</span>' + iconBtn('chevR', 'weekNav', 'Semanas siguientes', { d: 7 }) + btn('Actual', 'weekNav', { cls: 'sm ghost', data: { d: 0 } }) + '</div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Semana</th><th>Estado</th><th class="num">Minutos</th><th>Eventos</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<p class="note">Una semana sin observación no se interpreta como cero pérdidas.</p>' +
        '<div class="grid2 tight">' + field('Fuente de valor actual (seguimiento de campo)', 'settings:x:currentSource', S.settings.currentSource, 'select', { list: [{ id: 'manual', name: 'Valor actual manual' }, { id: 'last', name: 'Última semana observada' }, { id: 'avg4', name: 'Promedio de 4 semanas' }] }) +
        '<div class="mini"><span>Valor actual</span><strong>' + fmt(cur.value, 1) + '</strong><em>' + esc(cur.source) + '</em></div></div>', { icon: 'calendar' }) + '</div></div>';
  }

  function tCausa(p) {
    const whys = p.whys.map((w, i) => field('¿Por qué? ' + (i + 1), 'problem:' + p.id + ':whys.' + i, w, 'text')).join('');
    const ish = Ishikawa.svg(p);
    const branches = p.ishikawa.branches.map((b) => '<div class="ish-b"><div class="ish-bh">' + field('', 'problem:' + p.id + ':ishikawa.branches.' + p.ishikawa.branches.indexOf(b) + '.name', b.name, 'text', { bare: true }) + iconBtn('plus', 'ishAddCause', 'Agregar causa', { id: p.id, b: b.id }) + iconBtn('trash', 'ishDelBranch', 'Eliminar rama', { id: p.id, b: b.id }) + '</div>' +
      b.causes.map((c, ci) => '<div class="ish-c"><input type="text" data-bind="problem:' + p.id + ':ishikawa.branches.' + p.ishikawa.branches.indexOf(b) + '.causes.' + ci + '.text" data-type="text" value="' + esc(c.text) + '" placeholder="Causa" aria-label="Causa">' +
        '<select data-bind="problem:' + p.id + ':ishikawa.branches.' + p.ishikawa.branches.indexOf(b) + '.causes.' + ci + '.state" data-type="select" aria-label="Estado de la causa">' + opts([{ id: 'sospechada', name: 'Sospechada' }, { id: 'verificada', name: 'Verificada' }, { id: 'descartada', name: 'Descartada' }], c.state || 'sospechada') + '</select>' + iconBtn('x', 'ishDelCause', 'Quitar causa', { id: p.id, b: b.id, c: c.id }) + '</div>').join('') + '</div>').join('');
    const evid = p.evidence.map((e, i) => '<tr><td>' + field('', 'problem:' + p.id + ':evidence.' + i + '.date', e.date, 'date', { bare: true }) + '</td><td>' + field('', 'problem:' + p.id + ':evidence.' + i + '.origin', e.origin, 'text', { bare: true, ph: 'Origen' }) + '</td><td>' + field('', 'problem:' + p.id + ':evidence.' + i + '.obs', e.obs, 'text', { bare: true, ph: 'Observación' }) + '</td><td>' + field('', 'problem:' + p.id + ':evidence.' + i + '.concl', e.concl, 'text', { bare: true, ph: 'Conclusión' }) + '</td><td>' + iconBtn('trash', 'delEvidence', 'Eliminar evidencia', { id: p.id, i }) + '</td></tr>').join('');
    return '<div class="grid2"><div>' + card('Cinco porqués', whys + field('Causa raíz', 'problem:' + p.id + ':rootCause', p.rootCause, 'textarea', { rows: 2 }) + field('Causa raíz verificada con evidencia', 'problem:' + p.id + ':rootVerified', p.rootVerified, 'bool') + '<p class="note">' + (p.rootVerified ? '✓ Verificada' : '○ Sospechada: falta verificación') + '</p>', { icon: 'list' }) + '</div>' +
      '<div>' + card('Diagrama Ishikawa', '<div class="ish-svg" data-keep-scroll="ish">' + ish + '</div><div class="ish-edit">' + branches + '</div>' + btn('Agregar rama', 'ishAddBranch', { icon: 'plus', cls: 'sm ghost', data: { id: p.id } }), { icon: 'fish' }) + '</div></div>' +
      card('Evidencias escritas', '<div class="tbl-wrap"><table class="tbl edit"><thead><tr><th>Fecha</th><th>Origen</th><th>Observación</th><th>Conclusión</th><th></th></tr></thead><tbody>' + (evid || '<tr><td colspan="5" class="muted">Sin evidencias registradas.</td></tr>') + '</tbody></table></div>' + btn('Agregar evidencia', 'addEvidence', { icon: 'plus', cls: 'sm', data: { id: p.id } }), { icon: 'book' });
  }

  function tScore(p) {
    const sc = Score.of(p);
    const rows = S.score.criteria.map((c) => {
      const con = sc.contributions.find((x) => x.id === c.id);
      const scale = []; if (Number.isInteger(c.min) && Number.isInteger(c.max) && Math.abs(c.max - c.min) <= 10) for (let v = Math.min(c.min, c.max); v <= Math.max(c.min, c.max); v++) scale.push({ id: v, name: String(v) });
      const input = scale.length ? '<select data-bind="problem:' + p.id + ':evalValues.' + c.id + '" data-type="num" aria-label="' + esc(c.name) + '">' + opts(scale, isN(p.evalValues[c.id]) ? p.evalValues[c.id] : '', { empty: 'Sin evaluar' }) + '</select>' : '<input type="text" inputmode="decimal" data-bind="problem:' + p.id + ':evalValues.' + c.id + '" data-type="num" data-min="' + Math.min(c.min, c.max) + '" data-max="' + Math.max(c.min, c.max) + '" value="' + U.numIn(p.evalValues[c.id]) + '" aria-label="' + esc(c.name) + '">';
      return '<tr><td>' + esc(c.name) + '<br><em class="muted small">' + fmt(c.min, 1) + '–' + fmt(c.max, 1) + ' · ' + (c.dir === 'desc' ? 'inverso' : 'creciente') + '</em></td><td>' + input + '</td><td class="num">' + fmt(con.norm, 1) + '</td><td class="num">' + fmt(c.weight, 1) + ' %</td><td class="num">' + fmt(con.contrib, 1) + '</td><td><span class="cbar"><i style="width:' + (isN(con.contrib) ? con.contrib : 0) + '%"></i></span></td></tr>';
    }).join('');
    const hist = p.evals.slice().reverse().map((e) => '<tr><td>' + U.fmtDateTime(e.date) + '</td><td class="num">' + fmt(e.score, 1) + '</td><td>' + e.criteria.map((c) => esc(c.name) + ' ' + (isN(e.values[c.id]) ? fmt(e.values[c.id], 1) : '—') + ' (' + fmt(c.weight, 0) + '%)').join(' · ') + '</td><td>' + esc(e.comment) + '</td></tr>').join('');
    return card('Evaluación multicriterio', (sc.invalidWeights ? '<p class="warn">' + ic('alert') + 'Las ponderaciones suman ' + fmt(Score.weightsTotal(), 1) + ' %. Corrija o normalice en Plan › Score.</p>' : '') +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Criterio</th><th>Valor</th><th class="num">Normalizado</th><th class="num">Peso</th><th class="num">Aporte</th><th>Contribución</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="score-tot">Score: <strong>' + (sc.score !== null ? fmt(sc.score, 1) + ' / 100' : 'Pendiente') + '</strong>' + (sc.pending.length ? ' <span class="muted">· sin evaluar: ' + esc(sc.pending.join(', ')) + ' (un faltante no se reemplaza por cero)</span>' : '') + '</div>' +
      field('Comentario de la evaluación', 'problem:' + p.id + ':evalComment', p.evalComment, 'text') + btn('Confirmar evaluación', 'confirmEval', { icon: 'check', cls: 'primary', data: { id: p.id }, disabled: sc.score === null }), { icon: 'star' }) +
      card('Historial de evaluaciones', hist ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th class="num">Score</th><th>Criterios, valores y pesos usados</th><th>Comentario</th></tr></thead><tbody>' + hist + '</tbody></table></div><p class="note">Las evaluaciones confirmadas conservan su configuración y no se recalculan.</p>' : UI.empty('Sin evaluaciones confirmadas.'), { icon: 'history' });
  }

  function solCard(s) {
    const k = 'solution:' + s.id + ':';
    const v = Sol.validate(s);
    const rel = s.validation === 'eficaz' ? Sol.relapse(s) : null;
    const valBox = v.ok ? '<div class="valbox"><div class="mini"><span>Antes</span><strong>' + fmt(v.before, 2) + '</strong><em>' + esc(v.unit) + '</em></div><div class="mini"><span>Después</span><strong>' + fmt(v.after, 2) + '</strong><em>' + esc(v.unit) + '</em></div><div class="mini"><span>Cambio absoluto</span><strong>' + U.fmtSigned(v.abs, 2) + '</strong><em>' + esc(v.unit) + '</em></div><div class="mini"><span>Reducción</span><strong>' + U.fmtPct(v.pct) + '</strong><em>' + esc(v.detail) + '</em></div></div>' +
      (v.concurrent.length ? '<p class="warn">' + ic('alert') + 'Efecto conjunto: también se implementaron ' + v.concurrent.map((o) => '“' + esc(o.desc || 'sin descripción') + '”').join(', ') + ' en el intervalo. No se atribuye el efecto individualmente sin evidencia adicional.</p>' : '') +
      '<p class="note">La implementación no implica eficacia: la validación es manual. Una mejora coincidente en el tiempo no prueba causalidad.</p>' : '<p class="muted small">' + esc(v.msg) + '</p>';
    const std = s.validation === 'eficaz' ? '<details open><summary>Estandarización</summary><div class="grid3">' + ['procedure|Nuevo procedimiento', 'training|Capacitación necesaria', 'owners|Responsables', 'controls|Controles posteriores', 'prevention|Medidas contra reincidencias', 'lessons|Lecciones aprendidas'].map((x) => { const [f, l] = x.split('|'); return field(l, k + 'std.' + f, s.std[f], 'textarea', { rows: 2 }); }).join('') + '</div>' +
      (s.validatedRef ? '<p class="note">Referencia validada: ' + fmt(s.validatedRef.value, 2) + ' ' + esc(s.validatedRef.unit) + ' (' + U.fmtDate(s.validatedRef.date) + ').</p>' : '') + (rel ? '<p class="' + (rel.level === 'alert' ? 'warn' : 'note') + '">' + esc(rel.msg) + '</p>' : '') + '</details>' : '';
    return '<article class="sol' + (st.sel.focusSol === s.id ? ' focus' : '') + '" id="sol_' + s.id + '"><header>' + field('', k + 'desc', s.desc, 'text', { bare: true, ph: 'Descripción de la solución' }) + badge(UI.nameOf(CFG.EXEC_STATUS, s.execStatus), 'b-st') + badge(UI.nameOf(CFG.VALIDATION, s.validation), s.validation === 'eficaz' ? 'b-better' : s.validation === 'no_eficaz' ? 'b-worse' : 'b-none') + iconBtn('trash', 'delSolution', 'Eliminar solución', { id: s.id }) + '</header>' +
      '<div class="grid4">' + field('Responsable', k + 'owner', s.owner, 'person') + field('Fecha de propuesta', k + 'proposed', s.proposed, 'date') + field('Fecha límite', k + 'due', s.due, 'date') + field('Estado de ejecución', k + 'execStatus', s.execStatus, 'select', { list: CFG.EXEC_STATUS }) +
      field('Reducción esperada (%)', k + 'expectedRed', s.expectedRed, 'pct') + field('Costo de implementación (' + S.settings.econ.currency + ')', k + 'cost', s.cost, 'num', { hint: 'opcional' }) + field('Fecha de implementación', k + 'implDate', s.implDate, 'date') + field('Prueba desde', k + 'testFrom', s.testFrom, 'date') +
      field('Prueba hasta', k + 'testTo', s.testTo, 'date') + field('Aprobación', k + 'approval.status', s.approval.status, 'select', { list: CFG.APPROVAL }) + field('Aprobada por', k + 'approval.by', s.approval.by, 'person') + field('Fecha de aprobación', k + 'approval.date', s.approval.date, 'date') + '</div>' +
      field('Comentarios de aprobación', k + 'approval.comments', s.approval.comments, 'text') +
      '<details' + (s.execStatus === 'implementada' || s.execStatus === 'piloto' ? ' open' : '') + '><summary>Validación (antes / después)</summary><div class="grid4">' + field('Fuente', k + 'source', s.source, 'select', { list: [{ id: 'campo', name: 'Campo (min/h observada)' }, { id: 'fy27', name: 'FY27 oficial (min/sem)' }] }) +
      field('Antes desde', k + 'before.from', s.before.from, 'date') + field('Antes hasta', k + 'before.to', s.before.to, 'date') + '<span></span>' + '<span></span>' + field('Después desde', k + 'after.from', s.after.from, 'date') + field('Después hasta', k + 'after.to', s.after.to, 'date') + '</div>' + valBox +
      '<div class="grid2 tight">' + field('Resultado de la prueba', k + 'result', s.result, 'text') + field('Validación manual', k + 'validation', s.validation, 'select', { list: CFG.VALIDATION }) + '</div></details>' + std +
      field('Notas', k + 'notes', s.notes, 'textarea', { rows: 2 }) + '</article>';
  }
  function tSol(p) {
    const sols = S.solutions.filter((s) => s.problemId === p.id);
    return '<div class="row-ctl">' + btn('Agregar solución', 'addSolution', { icon: 'plus', cls: 'primary', data: { id: p.id } }) + '<span class="muted small">Cada solución es independiente. Varias soluciones simultáneas se evalúan como efecto conjunto.</span></div>' + (sols.length ? sols.map(solCard).join('') : UI.empty('Sin soluciones registradas.', 'bulb')) + Ideas.problemBlock(p);
  }
  Views.solCard = solCard;

  function tHist(p) {
    const sh = p.statusHistory.slice().reverse().map((h) => '<tr><td>' + U.fmtDateTime(h.date) + '</td><td>' + (h.from ? esc(UI.probStatusName(h.from)) : '—') + '</td><td>' + esc(UI.probStatusName(h.to)) + '</td></tr>').join('');
    const ev = Calc.events({ problemId: p.id, scope: 'all' }).slice().sort((a, b) => U.cmpStr(b.date + b.time, a.date + a.time));
    return '<div class="grid2">' + card('Cambios de estado', '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>De</th><th>A</th></tr></thead><tbody>' + sh + '</tbody></table></div>', { icon: 'history' }) +
      card('Eventos de campo (' + ev.length + ')', ev.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Turno</th><th>Alcance</th><th class="num">Min</th></tr></thead><tbody>' + ev.map((e) => '<tr><td><a href="#" data-nav="event:' + e.id + '">' + U.fmtDate(e.date) + ' ' + esc(e.time || '') + '</a></td><td>' + esc(e.shift) + '</td><td>' + (e.scope === 'linea' ? 'Línea' : 'Máquina') + '</td><td class="num">' + fmt(e.minutes, 0) + '</td></tr>').join('') + '</tbody></table></div>' : UI.empty('Sin eventos.'), { icon: 'work' }) + '</div>';
  }

  /* ---------- Acciones de la ficha ---------- */
  Object.assign(UI.actions, {
    probTab: (el) => { st.sel.probTab = el.dataset.val; UI.renderModals(); },
    navTo: (el) => UI.nav(el.dataset.nav),
    toggleArr: (el) => { const o = Entities.resolve(el.dataset.kind, el.dataset.id); const arr = Entities.getPath(o, el.dataset.path); const i = arr.indexOf(el.dataset.val); if (i >= 0) arr.splice(i, 1); else arr.push(el.dataset.val); App.commit('Selección'); },
    relate: (el) => { Entities.relate(el.dataset.a, el.dataset.b, el.checked); App.commit('Relación'); },
    toggleStep: (el) => { const p = Entities.problem(el.dataset.id); p.steps[Number(el.dataset.i)] = el.checked; App.commit('Paso'); },
    weekNav: (el) => { const d = Number(el.dataset.d); st.sel.weekRef = d === 0 ? U.weekStart(U.todayISO()) : U.addDays(st.sel.weekRef || U.weekStart(U.todayISO()), d); App.requestRender(); },
    archiveProblem: async (el) => { const p = Entities.problem(el.dataset.id); p.archived = !p.archived; App.commit('Archivo'); UI.toast(p.archived ? 'Problema archivado: se excluye de los análisis activos.' : 'Problema restaurado.', 'ok'); },
    deleteProblem: async (el) => {
      const p = Entities.problem(el.dataset.id); const r = Entities.refsOfProblem(p.id);
      const ok = await UI.confirm('¿Eliminar definitivamente “' + Entities.problemLabel(p) + '”?', { danger: true, ok: 'Eliminar', detail: 'Tiene ' + r.events + ' evento(s), ' + r.solutions + ' solución(es) y ' + r.fy27 + ' registro(s) FY27. Los eventos quedarán sin problema asignado y las soluciones se eliminarán. Se crea una versión previa. Considere archivar en lugar de eliminar.' });
      if (!ok) return;
      await App.snapshot('Antes de eliminar problema: ' + Entities.problemLabel(p), 'Completo');
      Entities.deleteProblem(p.id); UI.st.modal = UI.st.modal.filter((m) => m.kind !== 'problem'); App.commit('Eliminar problema'); UI.toast('Problema eliminado. Puede recuperarlo desde Versiones.', 'ok');
    },
    ishAddBranch: (el) => { const p = Entities.problem(el.dataset.id); p.ishikawa.branches.push({ id: U.uid('b'), name: 'Nueva rama', causes: [] }); App.commit('Ishikawa'); },
    ishDelBranch: async (el) => { const p = Entities.problem(el.dataset.id); const b = U.byId(p.ishikawa.branches, el.dataset.b); if (b.causes.length && !(await UI.confirm('¿Eliminar la rama “' + b.name + '” y sus ' + b.causes.length + ' causa(s)?', { danger: true }))) return; p.ishikawa.branches = p.ishikawa.branches.filter((x) => x.id !== b.id); App.commit('Ishikawa'); },
    ishAddCause: (el) => { const p = Entities.problem(el.dataset.id); U.byId(p.ishikawa.branches, el.dataset.b).causes.push({ id: U.uid('c'), text: '', state: 'sospechada' }); App.commit('Ishikawa'); },
    ishDelCause: (el) => { const p = Entities.problem(el.dataset.id); const b = U.byId(p.ishikawa.branches, el.dataset.b); b.causes = b.causes.filter((c) => c.id !== el.dataset.c); App.commit('Ishikawa'); },
    addEvidence: (el) => { Entities.problem(el.dataset.id).evidence.push({ id: U.uid('e'), date: U.todayISO(), origin: '', obs: '', concl: '' }); App.commit('Evidencia'); },
    delEvidence: async (el) => { if (!(await UI.confirm('¿Eliminar esta evidencia?', { danger: true }))) return; Entities.problem(el.dataset.id).evidence.splice(Number(el.dataset.i), 1); App.commit('Evidencia'); },
    confirmEval: (el) => { const p = Entities.problem(el.dataset.id); const e = Score.confirm(p, p.evalComment); if (e) { p.evalComment = ''; App.commit('Evaluación'); UI.toast('Evaluación confirmada: Score ' + fmt(e.score, 1), 'ok'); } else UI.toast('El Score está pendiente: complete todos los criterios con peso.', 'error'); },
    addSolution: (el) => { const s = Entities.addSolution(el.dataset.id); st.sel.focusSol = s.id; App.commit('Solución'); },
    delSolution: async (el) => { if (!(await UI.confirm('¿Eliminar esta solución?', { danger: true, detail: 'Se crea una versión previa.' }))) return; await App.snapshot('Antes de eliminar solución', 'Soluciones'); S.solutions = S.solutions.filter((s) => s.id !== el.dataset.id); Ideas.cleanup(); App.commit('Solución'); }
  });

  /* Al validar como eficaz, se fija la referencia para detectar reincidencias. */
  UI.hooks.solution = (s, path, val) => {
    if (path === 'validation' && val === 'eficaz') {
      const v = Sol.validate(s);
      s.validatedRef = v.ok ? { value: v.after, unit: v.unit, source: s.source, date: s.after.to } : null;
      if (!v.ok) UI.toast('Marcada como eficaz sin datos comparables: no se podrá evaluar reincidencia hasta completar la validación.', 'info', 5000);
    }
    if (path === 'validation' && val !== 'eficaz') s.validatedRef = null;
    return true;
  };
})();

/* Diagrama Ishikawa (espina de pescado) en SVG. */
const Ishikawa = {
  svg(p) {
    const esc = U.esc;
    const br = p.ishikawa.branches; const half = Math.ceil(br.length / 2);
    const W = Math.max(640, 200 + half * 170), H = 330, midY = H / 2, headX = W - 150;
    let s = '<svg class="chart ish" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" role="img" aria-label="Diagrama Ishikawa">';
    s += '<line x1="20" y1="' + midY + '" x2="' + headX + '" y2="' + midY + '" stroke="#76C6FA" stroke-width="2.5"/>';
    s += '<rect x="' + headX + '" y="' + (midY - 34) + '" width="140" height="68" rx="8" fill="#0E2A46" stroke="#268BDA"/>';
    Chart.wrap(p.title || 'Problema', 20, 3).forEach((l, i, a) => { s += '<text class="c-ink c-label" x="' + (headX + 70) + '" y="' + (midY - (a.length - 1) * 7 + i * 14) + '" text-anchor="middle" dominant-baseline="middle">' + esc(l) + '</text>'; });
    br.forEach((b, i) => {
      const top = i < half, k = top ? i : i - half;
      const x = 70 + k * ((headX - 90) / Math.max(1, half));
      const y1 = top ? 34 : H - 34;
      s += '<line x1="' + x + '" y1="' + y1 + '" x2="' + (x + 60) + '" y2="' + midY + '" stroke="#4A78A8" stroke-width="1.6"/>';
      s += '<text class="c-ink c-label" x="' + x + '" y="' + (top ? 22 : H - 14) + '" text-anchor="middle" font-weight="600">' + esc(b.name) + '</text>';
      b.causes.slice(0, 5).forEach((c, j) => {
        const t = (j + 1) / 6; const cx = x + 60 * t, cy = y1 + (midY - y1) * t;
        const col = c.state === 'verificada' ? CFG.SEM.better : c.state === 'descartada' ? '#5B6B7E' : '#93A8BD';
        s += '<line x1="' + (cx - 8) + '" y1="' + cy + '" x2="' + cx + '" y2="' + cy + '" stroke="' + col + '"/><text x="' + (cx - 10) + '" y="' + cy + '" text-anchor="end" dominant-baseline="middle" class="c-small" fill="' + col + '"' + (c.state === 'descartada' ? ' text-decoration="line-through"' : '') + '>' + (c.state === 'verificada' ? '✓ ' : '') + esc(Chart.wrap(c.text || '…', 22, 1)[0] || '…') + '</text>';
      });
      if (b.causes.length > 5) s += '<text x="' + (x + 30) + '" y="' + (top ? midY - 10 : midY + 18) + '" class="c-small c-sub">+' + (b.causes.length - 5) + ' más</text>';
    });
    return s + '</svg>';
  }
};
