/* =====================================================================
   PESTAÑA TRABAJO · MÓDULO 14 Registro de trabajo en planta
   Eventos de parada, sesiones de observación, seguimiento semanal,
   checklist diario y bitácora.
   ===================================================================== */
(() => {
  const esc = U.esc, fmt = U.fmt, isN = U.isNum, ic = U.icon;
  const { card, btn, iconBtn, field, opts } = UI;
  const st = UI.st;
  const SUBS = [['registro', 'Registrar parada', 'plus'], ['sesiones', 'Sesiones de observación', 'eye'], ['seguimiento', 'Seguimiento semanal', 'calendar'], ['checklist', 'Checklist diario', 'check'], ['bitacora', 'Bitácora', 'book'], ['ideas', 'Ideas', 'bulb']];

  /* Borrador del formulario (no persiste como dato operativo hasta registrar). */
  const draft = () => (st.evDraft = st.evDraft || { date: U.todayISO(), time: '', machineId: (Entities.machinesSorted()[0] || {}).id, problemId: '', scope: 'maquina', lineIds: [], minutes: '', shift: '', obs: '', cause: '' });

  function registro() {
    const editing = st.sel.editEvent ? U.byId(S.events, st.sel.editEvent) : null;
    const d = editing ? { date: editing.date, time: editing.time, machineId: editing.machineId, problemId: editing.problemId, scope: editing.scope || 'maquina', lineIds: editing.lineIds.slice(), minutes: U.numIn(editing.minutes), shift: String(editing.shift), obs: editing.obs, cause: editing.cause || '' } : draft();
    if (editing && !st.evEditDraft) st.evEditDraft = d;
    const D = editing ? st.evEditDraft : d;
    const m = Entities.machine(D.machineId) || Entities.machinesSorted()[0];
    const probs = S.problems.filter((p) => p.machineId === m.id && !p.archived && Entities.real(p));
    const lines = Entities.linesOf(m.id).concat([{ id: CFG.UNK_LINE, name: 'Sin identificar' }]);
    const form = '<form class="evform" data-form="event" onsubmit="return false">' +
      '<div class="grid3">' +
      '<label class="fld big"><span class="fld-l">Máquina</span><select data-chg="evField" data-f="machineId" data-fk="ev_m">' + opts(Entities.machinesSorted(), m.id) + '</select></label>' +
      '<label class="fld big"><span class="fld-l">Problema</span><select data-chg="evField" data-f="problemId" data-fk="ev_p">' + opts(probs.map((p) => ({ id: p.id, name: Entities.problemLabel(p) })), D.problemId, { empty: 'Elegir problema…' }) + '<option value="__new">+ Crear problema nuevo…</option></select></label>' +
      '<label class="fld big"><span class="fld-l">Duración (min)</span><input type="text" inputmode="decimal" data-inp="evField" data-f="minutes" data-fk="ev_min" value="' + esc(D.minutes) + '" placeholder="Minutos"></label>' +
      '<label class="fld big"><span class="fld-l">Fecha</span><input type="date" data-chg="evField" data-f="date" data-fk="ev_d" value="' + esc(D.date) + '"></label>' +
      '<label class="fld big"><span class="fld-l">Hora</span><input type="time" data-chg="evField" data-f="time" data-fk="ev_t" value="' + esc(D.time) + '"></label>' +
      '<div class="fld big"><span class="fld-l">Turno</span><div class="seg" role="radiogroup" aria-label="Turno">' + CFG.SHIFTS.map((s) => '<button type="button" role="radio" aria-checked="' + (String(D.shift) === String(s)) + '" class="segb' + (String(D.shift) === String(s) ? ' on' : '') + '" data-act="evShift" data-v="' + s + '">' + s + '</button>').join('') + '</div></div></div>' +
      '<div class="grid2"><div class="fld big"><span class="fld-l">Alcance del registro</span><div class="seg">' +
      '<button type="button" class="segb' + (D.scope === 'maquina' ? ' on' : '') + '" data-act="evScope" data-v="maquina">Parada de máquina</button><button type="button" class="segb' + (D.scope === 'linea' ? ' on' : '') + '" data-act="evScope" data-v="linea">Solo de línea</button></div>' +
      '<p class="note">' + (D.scope === 'maquina' ? 'Un único evento: su duración se cuenta una sola vez en la máquina aunque afecte varias líneas.' : 'Registro desagregado por línea: métrica independiente, no se convierte en minutos de máquina.') + '</p></div>' +
      '<fieldset class="fld big"><legend class="fld-l">' + (D.scope === 'linea' ? 'Línea (una)' : 'Líneas afectadas (opcional)') + '</legend><div class="seg wrap">' + lines.map((l) => '<button type="button" class="segb' + (D.lineIds.includes(l.id) ? ' on' : '') + '" aria-pressed="' + D.lineIds.includes(l.id) + '" data-act="evLine" data-v="' + l.id + '">' + esc(l.name) + '</button>').join('') + '</div></fieldset></div>' +
      '<div class="grid2"><label class="fld"><span class="fld-l">Observaciones</span><input type="text" data-inp="evField" data-f="obs" data-fk="ev_o" value="' + esc(D.obs) + '"></label>' +
      '<label class="fld"><span class="fld-l">Originado por parada de (efecto registrado, opcional)</span><select data-chg="evField" data-f="cause" data-fk="ev_c">' + opts(S.machines.filter((x) => x.id !== m.id).map((x) => ({ id: x.id, name: x.name })).concat(S.lines.filter((l) => l.machineId !== m.id).map((l) => ({ id: l.id, name: Entities.lineName(l.id) }))), D.cause, { empty: '—' }) + '</select></label></div>' +
      '<div class="row-ctl">' + (editing ? btn('Guardar cambios', 'evSave', { icon: 'check', cls: 'primary big' }) + btn('Cancelar edición', 'evCancel', { cls: 'ghost big' }) + btn('Eliminar evento', 'evDelete', { icon: 'trash', cls: 'ghost danger-t big', data: { id: editing.id } }) : btn('Registrar evento', 'evSave', { icon: 'plus', cls: 'primary big' })) + '</div></form>';
    const recent = S.events.slice().sort((a, b) => U.cmpStr(b.date + (b.time || ''), a.date + (a.time || '')) || U.cmpStr(b.id, a.id)).slice(0, st.sel.evAll ? 500 : 15);
    const rows = recent.map((e) => '<tr class="' + (e.id === st.sel.editEvent ? 'sel' : '') + '"><td>' + U.fmtDate(e.date) + ' ' + esc(e.time || '') + '</td><td>' + UI.dot(Entities.machineColor(e.machineId)) + esc((Entities.machine(e.machineId) || {}).name) + '</td><td>' + (e.problemId ? '<button type="button" class="linklike" data-nav="problem:' + e.problemId + '">' + esc(Entities.problemLabel(Entities.problem(e.problemId))) + '</button>' : '<em class="muted">sin problema</em>') + '</td><td>' + (e.scope === 'linea' ? 'Línea' : 'Máquina') + '</td><td>' + esc(e.lineIds.map((l) => Entities.lineName(l).split(' · ').pop()).join(', ') || '—') + '</td><td class="num">' + fmt(e.minutes, 0) + '</td><td>' + esc(e.shift) + '</td><td>' + esc(e.obs) + '</td><td>' + iconBtn('edit', 'evEdit', 'Editar', { id: e.id }) + '</td></tr>').join('');
    return card(editing ? 'Editar evento de parada' : 'Registrar evento de parada', form, { icon: 'plus', cls: 'field-card' }) +
      card('Eventos registrados (' + S.events.length + ')', rows ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Máquina</th><th>Problema</th><th>Alcance</th><th>Líneas</th><th class="num">Min</th><th>Turno</th><th>Obs.</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' + (S.events.length > 15 ? btn(st.sel.evAll ? 'Ver menos' : 'Ver todos', 'evAll', { cls: 'sm link' }) : '') : UI.empty('Sin eventos registrados.'), { icon: 'list' });
  }

  function sesiones() {
    const rows = S.sessions.slice().sort((a, b) => U.cmpStr(b.date, a.date)).map((s) => { const k = 'session:' + s.id + ':'; const h = Calc.sessionHours(s); return '<tr><td>' + field('', k + 'machineId', s.machineId, 'select', { bare: true, list: Entities.machinesSorted() }) + '</td><td>' + field('', k + 'date', s.date, 'date', { bare: true }) + '</td><td>' + field('', k + 'shift', s.shift, 'select', { bare: true, list: CFG.SHIFTS.map((x) => ({ id: x, name: 'Turno ' + x })) }) + '</td><td>' + field('', k + 'from', s.from, 'time', { bare: true }) + '</td><td>' + field('', k + 'to', s.to, 'time', { bare: true }) + '</td><td>' + (U.timeToMin(s.from) !== null && U.timeToMin(s.to) !== null ? '<span class="num">' + fmt(h, 2) + ' h</span>' : field('', k + 'hours', s.hours, 'num', { bare: true, ph: 'horas' })) + '</td><td>' + field('', k + 'notes', s.notes, 'text', { bare: true, ph: 'Notas' }) + '</td><td>' + iconBtn('trash', 'delSession', 'Eliminar sesión', { id: s.id }) + '</td></tr>'; }).join('');
    const rg = UI.fRange();
    const summ = UI.fMachines().map((m) => { const o = Calc.observation(m.id, rg.from, rg.to); return '<tr><td>' + UI.dot(m.color) + esc(m.name) + '</td><td class="num">' + o.sessions + '</td><td class="num">' + fmt(o.hours, 2) + (o.overlapHours > 0 ? ' <em class="muted small">(−' + fmt(o.overlapHours, 2) + ' h superpuestas)</em>' : '') + (o.overlapWarn ? ' ⚠' : '') + '</td><td class="num">' + fmt(o.minutes, 0) + '</td><td class="num">' + o.events + '</td><td class="num">' + (isN(o.rate) ? fmt(o.rate, 2) : 'Sin horas') + '</td><td class="num">' + (isN(o.freq) ? fmt(o.freq, 2) : '—') + '</td></tr>'; }).join('');
    return card('Sesiones de observación', '<div class="tbl-wrap"><table class="tbl edit"><thead><tr><th>Máquina</th><th>Fecha</th><th>Turno operarios</th><th>Desde</th><th>Hasta</th><th>Horas</th><th>Notas</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="muted">Sin sesiones registradas.</td></tr>') + '</tbody></table></div>' + btn('Agregar sesión', 'addSession', { icon: 'plus', cls: 'sm' }) + '<p class="note">Con horario, las horas se calculan y las sesiones superpuestas de una misma máquina no duplican exposición. Sin horario, se usan las horas ingresadas (⚠ posible superposición).</p>', { icon: 'eye' }) +
      UI.filterBar() + card('Exposición y tasa de parada observada', '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Máquina</th><th class="num">Sesiones</th><th class="num">Horas observadas</th><th class="num">Min. en observación</th><th class="num">Eventos</th><th class="num">Tasa (min/h)</th><th class="num">Frecuencia (ev/h)</th></tr></thead><tbody>' + summ + '</tbody></table></div><p class="note">Tasa = minutos de parada de máquina observados / horas observadas. Más minutos con más horas observadas no implica peor desempeño.</p>', { icon: 'activity' });
  }

  function seguimiento() {
    const ref = st.sel.weekRef || U.weekStart(U.todayISO());
    const weeks = [3, 2, 1, 0].map((i) => U.addDays(ref, -7 * i));
    const ps = UI.fProblems();
    const rows = ps.map((p) => {
      const cells = weeks.map((w) => { const r = Calc.problemWeek(p, w); return '<td class="num wk-' + r.kind + '" data-tip="' + esc(r.kind === 'none' ? 'Sin observación: no equivale a cero' : r.kind === 'zero' ? 'Observada sin eventos' : r.n + ' evento(s)') + '" tabindex="0">' + (r.kind === 'none' ? '—' : fmt(r.minutes, 0)) + '</td>'; }).join('');
      const w4 = weeks.map((w) => Calc.problemWeek(p, w)).filter((r) => r.kind !== 'none');
      return '<tr><td><button type="button" class="linklike" data-nav="problem:' + p.id + ':seguimiento">' + esc(Entities.problemLabel(p)) + '</button> <em class="muted small">' + esc(Entities.machine(p.machineId).name) + '</em></td>' + cells + '<td class="num">' + (w4.length ? fmt(U.sum(w4, (r) => r.minutes) / w4.length, 1) : '—') + '</td><td class="num">' + fmt(p.manualWeekly, 1) + '</td></tr>';
    }).join('');
    return UI.filterBar('El filtro de períodos no aplica: la ventana se elige con las flechas.') + card('Seguimiento de cuatro semanas por problema', '<div class="row-ctl">' + iconBtn('chevL', 'weekNav', 'Semanas anteriores', { d: -7 }) + '<strong>' + U.fmtDate(weeks[0]) + ' – ' + U.fmtDate(U.addDays(weeks[3], 6)) + '</strong>' + iconBtn('chevR', 'weekNav', 'Semanas siguientes', { d: 7 }) + btn('Semana actual', 'weekNav', { cls: 'sm ghost', data: { d: 0 } }) + '</div>' +
      (rows ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Problema</th>' + weeks.map((w) => '<th class="num">Sem. ' + U.fmtDate(w).slice(0, 5) + '</th>').join('') + '<th class="num">Prom. 4 sem.</th><th class="num">Manual</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : UI.empty('Sin problemas identificados.')) +
      '<p class="note"><span class="wk-none-k">—</span> sin observación · <span class="wk-zero-k">0</span> observada sin eventos · número: suma de minutos registrados. El promedio usa solo semanas con observación. Los registros históricos se conservan.</p>', { icon: 'calendar' });
  }

  function checklist() {
    const days = S.plan.diagDays; if (!days.length) return UI.empty('Sin días de diagnóstico.');
    let i = st.sel.dayIdx;
    if (!isN(i)) { const t = U.todayISO(); i = days.findIndex((d) => d.date === t); if (i < 0) i = Math.max(0, days.findIndex((d) => d.activities.some((a) => !a.done))); st.sel.dayIdx = i; }
    const d = days[i];
    return '<div class="row-ctl daynav">' + btn('Día anterior', 'dayNav', { icon: 'chevL', cls: 'big ghost', data: { d: -1 }, disabled: i === 0 }) + '<strong>Día ' + d.n + ' de ' + days.length + (d.date ? ' · ' + U.fmtDate(d.date) : '') + '</strong>' + btn('Día siguiente', 'dayNav', { icon: 'chevR', cls: 'big ghost', data: { d: 1 }, disabled: i === days.length - 1 }) + '</div>' +
      '<div class="field-card">' + Views.dayCard(d, true) + '</div><p class="note">Los cambios se sincronizan con Plan › Diagnóstico.</p>';
  }

  function bitacora() {
    const f = st.sel.logFilter || '';
    const list = S.log.slice().sort((a, b) => U.cmpStr(b.date, a.date)).filter((x) => !f || JSON.stringify(x).toLowerCase().includes(f.toLowerCase()));
    const entries = list.map((x) => { const k = 'log:' + x.id + ':'; return '<article class="logent"><header>' + field('', k + 'date', x.date, 'date', { bare: true }) + field('', k + 'hours', x.hours, 'num', { bare: true, ph: 'Horas trabajadas' }) + '<span class="grow"></span>' + iconBtn('trash', 'delLog', 'Eliminar entrada', { id: x.id }) + '</header><div class="grid3">' +
      ['activities|Actividades', 'meetings|Reuniones', 'decisions|Decisiones', 'results|Resultados', 'obs|Observaciones', 'next|Próximos pasos'].map((y) => { const [k2, l] = y.split('|'); return field(l, k + k2, x[k2], 'textarea', { rows: 2 }); }).join('') + '</div></article>'; }).join('');
    return card('Bitácora profesional', '<div class="row-ctl">' + btn('Nueva entrada', 'addLog', { icon: 'plus', cls: 'primary' }) + '<label class="srch">' + ic('search') + '<input type="search" placeholder="Filtrar bitácora" data-inp="logFilter" data-fk="logf" value="' + esc(f) + '"></label><span class="muted small">' + list.length + ' de ' + S.log.length + ' entradas · ' + fmt(U.sum(S.log, (x) => x.hours), 1) + ' h registradas</span></div>' + (entries || UI.empty('Sin entradas.', 'book')), { icon: 'book' });
  }

  UI.views.trabajo = () => '<div class="page-h"><div><h1>Trabajo</h1><p>Registro rápido en planta</p></div></div>' + UI.subtabs('trabajo', SUBS) + (st.sub.trabajo === 'ideas' ? Ideas.view() : ({ registro, sesiones, seguimiento, checklist, bitacora }[st.sub.trabajo] || registro)());

  const D = () => (st.sel.editEvent ? st.evEditDraft : draft());
  Object.assign(UI.actions, {
    evField: async (el) => {
      const d = D(); const f = el.dataset.f;
      if (f === 'problemId' && el.value === '__new') {
        const t = await UI.prompt('Nuevo problema en ' + Entities.machine(d.machineId).name, 'Título del problema', '');
        if (t && t.trim()) { const p = Entities.addProblem(d.machineId, t.trim()); d.problemId = p.id; App.commit('Problema'); UI.toast('Problema creado como definitivo.', 'ok'); } else { el.value = d.problemId; }
        return;
      }
      d[f] = el.value;
      if (f === 'machineId') { d.problemId = ''; d.lineIds = []; d.cause = ''; UI.render(); }
      else if (el.tagName === 'SELECT' || el.type === 'date' || el.type === 'time') UI.render();
    },
    evShift: (el) => { D().shift = el.dataset.v; UI.render(); },
    evScope: (el) => { const d = D(); d.scope = el.dataset.v; if (d.scope === 'linea' && d.lineIds.length > 1) d.lineIds = d.lineIds.slice(0, 1); UI.render(); },
    evLine: (el) => { const d = D(); const v = el.dataset.v; if (d.scope === 'linea') d.lineIds = d.lineIds[0] === v ? [] : [v]; else { const i = d.lineIds.indexOf(v); if (i >= 0) d.lineIds.splice(i, 1); else d.lineIds.push(v); } UI.render(); },
    evSave: () => {
      const d = D(); const errs = [];
      const mn = U.parseNum(d.minutes);
      if (!mn.ok) errs.push('Duración: ' + mn.error); else if (mn.value === null) errs.push('Ingrese la duración en minutos.');
      if (!U.isISO(d.date)) errs.push('Fecha inválida.');
      if (d.time && U.timeToMin(d.time) === null) errs.push('Hora inválida.');
      if (!CFG.SHIFTS.map(String).includes(String(d.shift))) errs.push('Seleccione el turno (1 a 4).');
      if (!d.problemId) errs.push('Seleccione o cree el problema.');
      if (d.scope === 'linea' && d.lineIds.length !== 1) errs.push('Un registro de línea requiere exactamente una línea.');
      if (errs.length) { UI.toast(errs.join(' '), 'error', 5000); return; }
      const rec = { date: d.date, time: d.time, machineId: d.machineId, problemId: d.problemId, scope: d.scope, lineIds: d.lineIds.slice(), minutes: mn.value, shift: Number(d.shift), obs: d.obs.trim(), cause: d.cause };
      if (st.sel.editEvent) { Object.assign(U.byId(S.events, st.sel.editEvent), rec); st.sel.editEvent = null; st.evEditDraft = null; UI.toast('Evento actualizado.', 'ok'); }
      else { S.events.push(Object.assign({ id: U.uid('ev') }, rec)); const keep = { date: d.date, machineId: d.machineId, shift: d.shift, problemId: '', scope: d.scope, time: '', lineIds: [], minutes: '', obs: '', cause: '' }; st.evDraft = keep; UI.toast('Evento registrado: ' + fmt(rec.minutes, 0) + ' min.', 'ok'); }
      App.commit('Evento');
    },
    evEdit: (el) => { st.sel.editEvent = el.dataset.id; st.evEditDraft = null; UI.render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    evCancel: () => { st.sel.editEvent = null; st.evEditDraft = null; UI.render(); },
    evDelete: async (el) => { if (!(await UI.confirm('¿Eliminar este evento? Se actualizarán todas las agregaciones.', { danger: true }))) return; S.events = S.events.filter((e) => e.id !== el.dataset.id); st.sel.editEvent = null; st.evEditDraft = null; App.commit('Evento'); UI.toast('Evento eliminado.', 'ok'); },
    evAll: () => { st.sel.evAll = !st.sel.evAll; UI.render(); },
    addSession: () => { S.sessions.push({ id: U.uid('ss'), machineId: (UI.fMachines()[0] || Entities.machinesSorted()[0]).id, date: U.todayISO(), shift: 1, from: '', to: '', hours: null, notes: '' }); App.commit('Sesión'); },
    delSession: async (el) => { if (!(await UI.confirm('¿Eliminar esta sesión de observación?', { danger: true }))) return; S.sessions = S.sessions.filter((s) => s.id !== el.dataset.id); App.commit('Sesión'); },
    dayNav: (el) => { st.sel.dayIdx = U.clamp((st.sel.dayIdx || 0) + Number(el.dataset.d), 0, S.plan.diagDays.length - 1); UI.render(); },
    addLog: () => { S.log.push({ id: U.uid('lg'), date: U.todayISO(), activities: '', hours: null, meetings: '', decisions: '', results: '', obs: '', next: '' }); App.commit('Bitácora'); },
    delLog: async (el) => { if (!(await UI.confirm('¿Eliminar esta entrada de bitácora?', { danger: true }))) return; S.log = S.log.filter((x) => x.id !== el.dataset.id); App.commit('Bitácora'); },
    logFilter: U.debounce((el) => { st.sel.logFilter = el.value; UI.render(); }, 250)
  });
  // Bind de sesiones: el turno se guarda como número.
  UI.hooks.session = (obj, path, val) => { if (path === 'shift') { obj.shift = Number(val); App.commit('Sesión'); return false; } return true; };
})();
