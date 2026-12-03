/* =====================================================================
   MÓDULO 11 · INTERFAZ Y NAVEGACIÓN
   MÓDULO 12 · FILTROS GLOBALES Y BÚSQUEDA
   Render por cadenas + delegación de eventos (data-act, data-bind, data-nav).
   ===================================================================== */

const UI = (() => {
  const esc = U.esc, ic = U.icon, isN = U.isNum;
  const TABS = [
    { id: 'inicio', name: 'Inicio', icon: 'home' }, { id: 'planta', name: 'Planta', icon: 'plant' },
    { id: 'plan', name: 'Plan', icon: 'plan' }, { id: 'trabajo', name: 'Trabajo', icon: 'work' },
    { id: 'graficos', name: 'Gráficos', icon: 'chart' }, { id: 'carga', name: 'Carga de datos', icon: 'data' }
  ];
  const views = {};
  const actions = {};
  const PREFS = 'ppp-empaque:prefs';
  const st = { tab: 'inicio', sub: { plan: 'resumen', trabajo: 'registro', graficos: 'pareto', carga: 'fy27' }, tables: {}, sel: {}, modal: [], presentation: null };
  try { const p = JSON.parse(localStorage.getItem(PREFS) || 'null'); if (p && p.sub) Object.assign(st.sub, p.sub); if (p && p.tab) st.tab = p.tab; } catch (e) { /* sin preferencias */ }
  function savePrefs() { try { localStorage.setItem(PREFS, JSON.stringify({ tab: st.tab, sub: st.sub })); } catch (e) { /* opcional */ } }

  /* ---------------- Componentes ---------------- */
  function card(title, body, o = {}) {
    return '<section class="card ' + (o.cls || '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '>' +
      (title ? '<header class="card-h"><h3>' + (o.icon ? ic(o.icon) : '') + '<span>' + esc(title) + '</span></h3>' + (o.sub ? '<span class="card-sub">' + o.sub + '</span>' : '') + '<div class="card-act">' + (o.actions || '') + '</div></header>' : '') +
      '<div class="card-b">' + body + '</div></section>';
  }
  function kpi(label, value, o = {}) {
    return '<div class="kpi' + (o.nav ? ' clickable' : '') + '"' + (o.nav ? ' data-nav="' + esc(o.nav) + '" tabindex="0" role="button"' : '') + (o.tip ? ' data-tip="' + esc(o.tip) + '"' : '') + '>' +
      '<div class="kpi-h">' + ic(o.icon || 'activity') + '<span>' + esc(label) + '</span></div>' +
      '<div class="kpi-v' + (o.cls ? ' ' + o.cls : '') + '">' + value + '</div>' +
      '<div class="kpi-f">' + (o.foot || '&nbsp;') + '</div>' + (o.spark || '') + '</div>';
  }
  function btn(label, act, o = {}) {
    const attrs = Object.entries(o.data || {}).map(([k, v]) => ' data-' + k + '="' + esc(v) + '"').join('');
    return '<button type="button" class="btn ' + (o.cls || '') + '" data-act="' + act + '"' + attrs + (o.title ? ' title="' + esc(o.title) + '" aria-label="' + esc(o.title) + '"' : '') + (o.disabled ? ' disabled' : '') + '>' + (o.icon ? ic(o.icon) : '') + (label ? '<span>' + esc(label) + '</span>' : '') + '</button>';
  }
  function iconBtn(iconName, act, title, data, cls) { return btn('', act, { icon: iconName, title, data, cls: 'icon-btn ' + (cls || '') }); }
  function subtabs(key, list) {
    const cur = st.sub[key];
    return '<nav class="subtabs" role="tablist" aria-label="Subsecciones">' + list.map((x) => '<button type="button" role="tab" aria-selected="' + (cur === x[0]) + '" class="subtab' + (cur === x[0] ? ' on' : '') + '" data-act="sub" data-key="' + key + '" data-val="' + x[0] + '">' + (x[2] ? ic(x[2]) : '') + esc(x[1]) + '</button>').join('') + '</nav>';
  }
  function opts(list, cur, o = {}) {
    return (o.empty !== undefined ? '<option value="">' + esc(o.empty) + '</option>' : '') + list.map((x) => '<option value="' + esc(x.id) + '"' + (String(cur) === String(x.id) ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('');
  }
  /** Campo enlazado al modelo. type: text|num|int|pct|date|time|textarea|select|bool|person */
  function field(label, bind, value, type = 'text', o = {}) {
    const id = 'f_' + bind.replace(/[^a-z0-9]/gi, '_');
    const common = ' id="' + id + '" data-bind="' + esc(bind) + '" data-type="' + type + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.dis ? ' disabled' : '') + (o.aria ? ' aria-label="' + esc(o.aria) + '"' : '');
    let input;
    if (type === 'textarea') input = '<textarea' + common + ' rows="' + (o.rows || 3) + '">' + esc(value) + '</textarea>';
    else if (type === 'select') input = '<select' + common + '>' + opts(o.list || [], value, { empty: o.empty }) + '</select>';
    else if (type === 'bool') return '<label class="chk"><input type="checkbox"' + common + (value ? ' checked' : '') + '><span>' + esc(label) + '</span></label>';
    else {
      const t = type === 'date' ? 'date' : type === 'time' ? 'time' : 'text';
      const v = ['num', 'int', 'pct', 'numneg'].includes(type) ? U.numIn(value) : value || '';
      input = '<input type="' + t + '"' + common + ' value="' + esc(v) + '"' + (['num', 'int', 'pct'].includes(type) ? ' inputmode="decimal"' : '') + (type === 'person' ? ' list="dl-people" autocomplete="off"' : '') + '>';
    }
    if (o.bare) return input;
    return '<label class="fld' + (o.cls ? ' ' + o.cls : '') + '" for="' + id + '"><span class="fld-l">' + esc(label) + (o.hint ? ' <em class="hint">' + esc(o.hint) + '</em>' : '') + '</span>' + input + '</label>';
  }
  function badge(text, cls) { return '<span class="badge ' + (cls || '') + '">' + esc(text) + '</span>'; }
  function statusBadge(st2) {
    if (!st2) return '';
    const col = { worse: 'b-worse', better: 'b-better', stable: 'b-stable', nodata: 'b-none' }[st2.code];
    return '<span class="badge ' + col + '" title="' + esc(st2.label) + '">' + st2.sym + ' ' + esc(st2.label) + '</span>';
  }
  function empty(msg, icon) { return '<div class="empty">' + ic(icon || 'dot') + '<span>' + esc(msg) + '</span></div>'; }
  function dot(color) { return '<i class="dot" style="background:' + color + '"></i>'; }
  function probStatusName(id) { const x = CFG.STATUSES.find((s) => s.id === id); return x ? x.name : id; }
  function nameOf(list, id) { const x = list.find((s) => s.id === id); return x ? x.name : '—'; }

  /** Tarjeta de gráfico con alternancia a tabla equivalente. */
  function chartCard(id, title, ch, o = {}) {
    const showT = !!st.tables[id];
    const body = ch.empty ? Chart.empty(ch.empty) :
      '<div class="chart-box' + (showT ? ' hidden' : '') + '">' + (ch.legend || '') + ch.svg + '</div>' +
      '<div class="chart-table' + (showT ? '' : ' hidden') + '">' + (ch.table || '') + '</div>';
    const acts = (ch.empty ? '' : iconBtn(showT ? 'chart' : 'table', 'toggleTable', showT ? 'Ver gráfico' : 'Ver tabla equivalente', { id })) + (o.actions || '');
    return card(title || ch.title, (o.controls ? '<div class="chart-ctl">' + o.controls + '</div>' : '') + body + (ch.note ? '<p class="note">' + ch.note + '</p>' : ''), { icon: o.icon || 'chart', sub: ch.sub || o.sub, actions: acts, cls: 'chart-card ' + (o.cls || ''), id: 'cc_' + id });
  }
  function chartWidth(kind) {
    const vw = (typeof window !== 'undefined' && window.innerWidth) || 1200;
    const full = Math.min(1120, vw) - (vw < 700 ? 34 : 66);
    if (kind === 'half') return vw > 900 ? Math.floor(full / 2 - 14) : full;
    return full;
  }

  /* ---------------- Filtros globales ---------------- */
  function fProblems(o = {}) {
    const f = S.filters;
    return S.problems.filter((p) => Entities.real(p) && (o.archived || !p.archived)
      && (!f.machines.length || f.machines.includes(p.machineId))
      && (!f.problems.length || f.problems.includes(p.id))
      && (!f.types.length || p.types.some((t) => f.types.includes(t)))
      && (!f.lines.length || p.lineIds.some((l) => f.lines.includes(l))));
  }
  function fMachines() { const f = S.filters.machines; return Entities.machinesSorted().filter((m) => !f.length || f.includes(m.id)); }
  function fPeriods() { return S.filters.periods.length ? S.filters.periods.slice() : null; }
  /** Rango de fechas de campo derivado del filtro de períodos (si existe). */
  function fRange() {
    const ps = Calc.periods(fPeriods());
    if (!S.filters.periods.length || !ps.length) return { from: null, to: null };
    return { from: ps.map((p) => p.from).sort()[0], to: ps.map((p) => p.to).sort().slice(-1)[0] };
  }
  function filtersActive() { const f = S.filters; return f.machines.length + f.lines.length + f.problems.length + f.types.length + f.periods.length; }
  function filterBar(note) {
    const f = S.filters; const chips = [];
    f.machines.forEach((id) => { const m = Entities.machine(id); if (m) chips.push(dot(m.color) + esc(m.name)); });
    f.lines.forEach((id) => chips.push(esc(Entities.lineName(id))));
    f.problems.forEach((id) => chips.push(esc(Entities.problemLabel(Entities.problem(id)))));
    f.types.forEach((id) => chips.push(esc(nameOf(CFG.TYPES, id))));
    f.periods.forEach((id) => { const p = U.byId(S.fy27.periods, id); if (p) chips.push(esc(p.name || U.fmtDate(p.from))); });
    return '<div class="filterbar">' + btn('Filtros' + (chips.length ? ' (' + chips.length + ')' : ''), 'openFilters', { icon: 'filter', cls: 'sm ghost' }) +
      (chips.length ? chips.map((c) => '<span class="chip">' + c + '</span>').join('') + btn('Restablecer', 'resetFilters', { cls: 'sm link' }) : '<span class="muted small">Sin filtros: se muestran todos los datos.</span>') +
      (note ? '<span class="muted small fb-note">' + note + '</span>' : '') + '</div>';
  }
  function openFilters() {
    const f = S.filters;
    const grp = (title, key, list) => '<fieldset class="fgroup"><legend>' + esc(title) + '</legend><div class="fopts">' + (list.length ? list.map((x) => '<label class="chk"><input type="checkbox" data-act="toggleFilter" data-key="' + key + '" data-val="' + esc(x.id) + '"' + (f[key].includes(x.id) ? ' checked' : '') + '><span>' + (x.color ? dot(x.color) : '') + esc(x.name) + '</span></label>').join('') : '<span class="muted small">Sin elementos.</span>') + '</div></fieldset>';
    modal({
      title: 'Filtros globales', icon: 'filter', wide: true,
      render: () => '<p class="muted small">Se aplican de forma consistente a los indicadores, gráficos y tablas donde son relevantes. Cada vista indica cuándo un filtro no aplica. Al filtrar se recalcula el universo de normalización del ranking.</p>' +
        '<div class="grid2">' + grp('Máquinas', 'machines', Entities.machinesSorted().map((m) => ({ id: m.id, name: m.name, color: m.color }))) +
        grp('Tipos de problema', 'types', CFG.TYPES) +
        grp('Líneas (presencia del problema)', 'lines', S.lines.map((l) => ({ id: l.id, name: Entities.lineName(l.id) }))) +
        grp('Períodos FY27', 'periods', S.fy27.periods.map((p) => ({ id: p.id, name: (p.name || 'Período') + ' · ' + U.fmtDate(p.from) + '–' + U.fmtDate(p.to) }))) +
        '</div>' + grp('Problemas', 'problems', Entities.activeProblems().map((p) => ({ id: p.id, name: Entities.machine(p.machineId).name + ' · ' + Entities.problemLabel(p), color: Entities.machineColor(p.machineId) }))),
      foot: btn('Restablecer filtros', 'resetFilters', { cls: 'ghost' }) + btn('Listo', 'closeModal', { cls: 'primary' })
    });
  }

  /* ---------------- Modales, confirmaciones, avisos ---------------- */
  function modal(m) { st.modal.push(m); renderModals(); setTimeout(() => { const el = document.querySelector('.modal:last-child [autofocus], .modal:last-child .modal-b input, .modal:last-child .modal-b select, .modal:last-child .modal-b textarea, .modal:last-child .modal-b button'); if (el && !m.noFocus) el.focus(); }, 30); }
  function closeModal() { const m = st.modal.pop(); if (m && m.onClose) m.onClose(); renderModals(); }
  function renderModals() {
    const root = document.getElementById('modals'); if (!root) return;
    root.innerHTML = st.modal.map((m, i) => '<div class="modal-bg" data-idx="' + i + '"><div class="modal' + (m.wide ? ' wide' : '') + (m.xl ? ' xl' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(m.title) + '">' +
      '<header class="modal-h"><h2>' + (m.icon ? ic(m.icon) : '') + esc(m.title) + '</h2>' + iconBtn('x', 'closeModal', 'Cerrar') + '</header>' +
      '<div class="modal-b">' + (m.render ? m.render() : m.body || '') + '</div>' + (m.foot ? '<footer class="modal-f">' + (typeof m.foot === 'function' ? m.foot() : m.foot) + '</footer>' : '') + '</div></div>').join('');
    document.body.classList.toggle('has-modal', st.modal.length > 0);
  }
  function confirm(message, o = {}) {
    return new Promise((res) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; res(v); };
      actions.__confirmYes = () => { finish(true); closeModal(); };
      modal({
        title: o.title || 'Confirmar', icon: o.danger ? 'alert' : 'check', render: () => '<p>' + esc(message) + '</p>' + (o.detail ? '<p class="muted small">' + esc(o.detail) + '</p>' : ''),
        foot: btn('Cancelar', 'closeModal', { cls: 'ghost' }) + btn(o.ok || 'Confirmar', '__confirmYes', { cls: o.danger ? 'danger' : 'primary' }),
        onClose: () => finish(false)
      });
    });
  }
  function prompt(title, label, value) {
    return new Promise((res) => {
      let done = false;
      actions.__promptOk = () => { const v = document.getElementById('prompt-in').value; done = true; st.modal.pop(); renderModals(); res(v); };
      modal({ title, render: () => '<label class="fld"><span class="fld-l">' + esc(label) + '</span><input id="prompt-in" type="text" value="' + esc(value || '') + '" autofocus></label>', foot: btn('Cancelar', 'closeModal', { cls: 'ghost' }) + btn('Aceptar', '__promptOk', { cls: 'primary' }), onClose: () => { if (!done) res(null); } });
    });
  }
  function toast(msg, kind = 'info', ms = 3200) {
    const root = document.getElementById('toasts'); if (!root) return;
    const el = document.createElement('div'); el.className = 'toast t-' + kind; el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    el.innerHTML = ic(kind === 'error' ? 'alert' : kind === 'ok' ? 'check' : 'dot') + '<span>' + esc(msg) + '</span>';
    root.appendChild(el); setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
  }
  let storageErrShown = 0;
  function storageError() {
    if (Date.now() - storageErrShown < 15000) return;
    storageErrShown = Date.now();
    modal({
      title: 'No se pudo guardar', icon: 'alert',
      render: () => '<p>' + esc(Store.error || 'Error de almacenamiento.') + '</p><p>Los datos permanecen en memoria mientras la página siga abierta. Descargue ahora un respaldo JSON completo para no perder información.</p>',
      foot: btn('Cerrar', 'closeModal', { cls: 'ghost' }) + btn('Descargar respaldo', 'exportBackup', { cls: 'primary', icon: 'backup' })
    });
  }

  /* ---------------- Encabezado y estado de guardado ---------------- */
  function saveIndicator() {
    const el = document.getElementById('save-state'); if (!el) return;
    const s = Store.status;
    const map = {
      idle: ['Listo', 'st-ok'], saving: ['Guardando…', 'st-busy'], saved: ['Guardado', 'st-ok'], error: ['No se pudo guardar', 'st-err'],
      temp: ['Modo temporal', 'st-warn'], conflict: ['Conflicto entre pestañas', 'st-err']
    };
    const [t, c] = map[s] || map.idle;
    const modeName = { idb: 'IndexedDB', ls: 'localStorage', memory: 'memoria temporal' }[Store.mode];
    el.className = 'save-state ' + c;
    el.innerHTML = '<i></i><span>' + t + '</span>';
    el.title = 'Offline · almacenamiento: ' + modeName + (Store.error ? ' · ' + Store.error : '');
    const tb = document.getElementById('temp-banner');
    if (tb) {
      tb.hidden = !(Store.mode === 'memory' || s === 'conflict' || s === 'error');
      tb.innerHTML = Store.mode === 'memory' ? ic('alert') + '<span>Sin almacenamiento persistente disponible: los datos se perderán al cerrar. Descargue respaldos JSON.</span>' + btn('Descargar respaldo', 'exportBackup', { cls: 'sm' }) :
        s === 'conflict' ? ic('alert') + '<span>Los datos fueron modificados en otra pestaña. Elija cómo continuar.</span>' + btn('Recargar datos guardados', 'reloadExternal', { cls: 'sm' }) + btn('Conservar los de esta pestaña', 'forceSave', { cls: 'sm ghost' }) :
          s === 'error' ? ic('alert') + '<span>' + esc(Store.error) + '</span>' + btn('Reintentar', 'retrySave', { cls: 'sm' }) + btn('Descargar respaldo', 'exportBackup', { cls: 'sm ghost' }) : '';
    }
  }
  function shell() {
    document.getElementById('app').innerHTML =
      '<header class="topbar"><div class="tb-in">' +
      '<div class="brand"><span class="logo-box"><img src="' + LOGO + '" alt="Simplot Argentina"></span><div class="brand-t"><strong>PPP EMPAQUE</strong><small>MEJORA CONTINUA</small></div></div>' +
      '<div class="tb-search"><span class="srch">' + ic('search') + '<input id="gsearch" type="search" placeholder="Buscar máquinas, líneas, problemas, responsables…" aria-label="Búsqueda global" autocomplete="off"></span><div id="gresults" class="gresults" hidden></div></div>' +
      '<div class="tb-act"><span class="offline-pill" title="Funciona sin conexión. No se realizan solicitudes de red.">' + ic('shield') + 'Offline</span><span id="save-state" class="save-state"></span>' +
      iconBtn('bulb', 'openQuickIdea', 'Idea rápida') + iconBtn('filter', 'openFilters', 'Filtros globales') + iconBtn('report', 'openReports', 'Generador de informes') + iconBtn('present', 'openPresentation', 'Modo presentación') +
      iconBtn('backup', 'openBackups', 'Respaldos y versiones') + iconBtn('gear', 'openSettings', 'Configuración') + '</div></div>' +
      '<nav class="tabs" role="tablist" aria-label="Secciones principales"><div class="tabs-in">' + TABS.map((t) => '<button type="button" role="tab" class="tab" data-act="tab" data-val="' + t.id + '" id="tab-' + t.id + '">' + ic(t.icon) + '<span>' + t.name + '</span></button>').join('') + '</div></nav></header>' +
      '<div id="temp-banner" class="temp-banner" hidden></div>' +
      '<main id="main" class="main" tabindex="-1"></main>' +
      '<datalist id="dl-people"></datalist>';
  }

  /* ---------------- Render con preservación de foco ---------------- */
  function focusKey(el) {
    if (!el || el === document.body) return null;
    if (el.dataset && el.dataset.bind) return '[data-bind="' + CSS.escape(el.dataset.bind) + '"]';
    if (el.id) return '#' + CSS.escape(el.id);
    if (el.dataset && el.dataset.fk) return '[data-fk="' + CSS.escape(el.dataset.fk) + '"]';
    return null;
  }
  function render() {
    const main = document.getElementById('main'); if (!main) return;
    const ae = document.activeElement; const key = focusKey(ae);
    let sel = null; try { if (ae && 'selectionStart' in ae && ae.type === 'text') sel = [ae.selectionStart, ae.selectionEnd]; } catch (e) { sel = null; }
    const scrollers = {}; document.querySelectorAll('[data-keep-scroll]').forEach((el) => { scrollers[el.dataset.keepScroll] = [el.scrollLeft, el.scrollTop]; });
    document.querySelectorAll('.tab').forEach((b) => { const on = b.dataset.val === st.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    const v = views[st.tab];
    try { main.innerHTML = v ? v() : ''; } catch (e) { main.innerHTML = '<div class="card"><div class="card-b"><p class="err">Error al mostrar la sección: ' + esc(e.message) + '</p></div></div>'; console.error(e); }
    renderModals();
    const dl = document.getElementById('dl-people'); if (dl) dl.innerHTML = S.people.map((n) => '<option value="' + esc(n) + '">').join('');
    document.querySelectorAll('[data-keep-scroll]').forEach((el) => { const s = scrollers[el.dataset.keepScroll]; if (s) { el.scrollLeft = s[0]; el.scrollTop = s[1]; } });
    if (key) { const el = document.querySelector(key); if (el && el !== document.activeElement) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange && el.type === 'text') try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* no aplica */ } } }
    document.querySelectorAll('.subtabs, .tabs-in').forEach((bar) => { const on = bar.querySelector('.on'); if (on && (on.offsetLeft < bar.scrollLeft || on.offsetLeft + on.offsetWidth > bar.scrollLeft + bar.clientWidth)) bar.scrollLeft = on.offsetLeft - 12; });
    if (st.tab === 'planta' && typeof Layout !== 'undefined') Layout.mount();
    saveIndicator();
  }
  function go(tab, sub) {
    if (sub) st.sub[tab] = sub;
    st.tab = tab; savePrefs(); render();
    const m = document.getElementById('main'); if (m) { window.scrollTo({ top: 0 }); }
  }

  /* ---------------- Navegación cruzada ---------------- */
  function nav(target) {
    const [kind, id, extra] = String(target).split(':');
    hideTip();
    if (kind === 'problem') return Views.openProblem(id, extra);
    if (kind === 'solution') { const s = Entities.solution(id); if (s) return Views.openProblem(s.problemId, 'soluciones', id); return; }
    if (kind === 'machine' || kind === 'line') { st.sel.planta = { kind, id }; st.modal = []; return go('planta'); }
    if (kind === 'tab') { st.modal = []; return go(id, extra); }
    if (kind === 'period') { st.sel.period = id; st.modal = []; return go('carga', 'fy27'); }
    if (kind === 'idea') { UI.st.modal = []; UI.st.ideaFilter = { q: '', status: 'todas', machineId: '', tag: '' }; go('trabajo', 'ideas'); setTimeout(() => { const el = document.getElementById('idea_' + id); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('focus'); } }, 60); return; }
    if (kind === 'event') { st.sel.editEvent = id; st.modal = []; return go('trabajo', 'registro'); }
  }

  /* ---------------- Tooltips accesibles ---------------- */
  let tipEl = null, tipFor = null;
  function showTip(el) {
    const t = el.getAttribute('data-tip'); if (!t) return;
    tipEl = tipEl || document.getElementById('tip'); tipFor = el;
    tipEl.textContent = t; tipEl.hidden = false;
    const r = el.getBoundingClientRect(); const tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 8;
    if (y < 4) y = r.bottom + 8;
    x = U.clamp(x, 6, window.innerWidth - tw - 6);
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
  }
  function hideTip() { if (tipEl) tipEl.hidden = true; tipFor = null; }

  /* ---------------- Búsqueda global ---------------- */
  function search(q) {
    const box = document.getElementById('gresults'); if (!box) return;
    q = q.trim().toLowerCase();
    if (q.length < 2) { box.hidden = true; return; }
    const res = [];
    const m = (s) => String(s || '').toLowerCase().includes(q);
    S.machines.forEach((x) => { if (m(x.name)) res.push(['Máquina', x.name, 'machine:' + x.id]); });
    S.lines.forEach((x) => { if (m(x.name) || m(Entities.lineName(x.id))) res.push(['Línea', Entities.lineName(x.id), 'line:' + x.id]); });
    S.problems.forEach((x) => { if (Entities.real(x) && (m(x.title) || m(x.desc))) res.push(['Problema' + (x.archived ? ' (archivado)' : ''), Entities.problemLabel(x) + ' · ' + Entities.machine(x.machineId).name, 'problem:' + x.id]); });
    (S.ideas || []).forEach((x) => { if (m(x.text) || m(x.notes) || x.tags.some(m)) res.push(['Idea', x.text.slice(0, 90), 'idea:' + x.id]); });
    S.solutions.forEach((x) => { if (m(x.desc) || m(x.owner)) res.push(['Solución', (x.desc || '(sin descripción)') + (x.owner ? ' · ' + x.owner : ''), 'solution:' + x.id]); });
    S.people.forEach((n) => { if (m(n)) { S.problems.filter((p) => p.owner === n && Entities.real(p)).forEach((p) => res.push(['Responsable', n + ' → ' + Entities.problemLabel(p), 'problem:' + p.id])); } });
    box.innerHTML = res.length ? res.slice(0, 30).map((r, i) => '<button type="button" class="gr" data-nav="' + esc(r[2]) + '" data-fk="gr' + i + '"><em>' + esc(r[0]) + '</em><span>' + esc(r[1]) + '</span></button>').join('') : '<div class="gr none">Sin resultados para “' + esc(q) + '”.</div>';
    box.hidden = false;
  }

  /* ---------------- Enlace de datos ---------------- */
  function applyBind(el) {
    const [kind, id, ...rest] = el.dataset.bind.split(':');
    const path = rest.join(':');
    const obj = Entities.resolve(kind, id);
    if (!obj) return;
    const type = el.dataset.type;
    let val;
    if (type === 'bool') val = el.checked;
    else if (['num', 'int', 'pct', 'numneg'].includes(type)) {
      const lim = type === 'pct' ? { min: 0, max: 100 } : type === 'numneg' ? { allowNeg: true } : {};
      if (el.dataset.max) lim.max = Number(el.dataset.max);
      if (el.dataset.min) lim.min = Number(el.dataset.min);
      const r = U.parseNum(el.value, lim);
      if (!r.ok) { el.classList.add('invalid'); el.setAttribute('aria-invalid', 'true'); el.title = r.error; toast(r.error + '. No se guardó el cambio.', 'error'); return; }
      if (type === 'int' && r.value !== null && !Number.isInteger(r.value)) { el.classList.add('invalid'); toast('Se requiere un número entero.', 'error'); return; }
      val = r.value;
      if (el.dataset.required && val === null) { el.classList.add('invalid'); toast('Este valor es obligatorio.', 'error'); return; }
    } else if (type === 'date') { val = el.value && U.isISO(el.value) ? el.value : ''; }
    else val = el.value;
    el.classList.remove('invalid'); el.removeAttribute('aria-invalid'); el.title = '';
    if (type === 'person') Entities.rememberPerson(val);
    const hook = Hooks[kind];
    if (hook && hook(obj, path, val, el) === false) return;
    Entities.setPath(obj, path, val);
    App.commit('Edición ' + kind);
  }
  /** Validaciones específicas al editar ciertos campos. */
  const Hooks = {
    settings(obj, path, val) {
      if (path === 'weeksPerYear' && (!isN(val) || val <= 0 || val > 52)) { toast('Las semanas operativas deben ser mayores que 0 y no superiores a 52.', 'error'); render(); return false; }
      if (path === 'projectStart' && U.isISO(val)) {
        S.plan.diagDays.forEach((d, i) => { if (!d.date) d.date = U.addDays(val, Math.floor(i / 4) * 7 + (i % 4)); });
      }
      return true;
    },
    crit(obj, path, val) {
      if ((path === 'min' || path === 'max') && !isN(val)) { toast('La escala requiere mínimo y máximo.', 'error'); render(); return false; }
      return true;
    },
    problem(obj, path, val) {
      if (path === 'status') { Entities.setStatus(obj, val); App.commit('Estado'); return false; }
      if (path === 'machineId') {
        obj.lineIds = obj.lineIds.filter((l) => l === CFG.UNK_LINE || (Entities.line(l) && Entities.line(l).machineId === val));
        obj.colorIdx = S.problems.filter((x) => x.machineId === val && x !== obj).length;
      }
      return true;
    }
  };

  /* ---------------- Eventos globales ---------------- */
  function wire() {
    document.addEventListener('click', async (ev) => {
      const a = ev.target.closest('[data-act]');
      if (a && !a.disabled) {
        const f = actions[a.dataset.act];
        if (f) { if (a.tagName !== 'INPUT') ev.preventDefault(); try { await f(a, ev); } catch (e) { console.error(e); toast('Error: ' + e.message, 'error'); } }
        return;
      }
      const n = ev.target.closest('[data-nav]');
      if (n) { ev.preventDefault(); const gr = document.getElementById('gresults'); if (gr) gr.hidden = true; nav(n.dataset.nav); return; }
      const bg = ev.target.classList && ev.target.classList.contains('modal-bg') ? ev.target : null;
      if (bg && Number(bg.dataset.idx) === st.modal.length - 1) closeModal();
      if (!ev.target.closest('.tb-search')) { const gr = document.getElementById('gresults'); if (gr) gr.hidden = true; }
      const tipT = ev.target.closest('[data-tip]');
      if (tipT && ev.pointerType !== 'mouse') showTip(tipT);
    });
    document.addEventListener('change', (ev) => {
      const el = ev.target;
      if (el.dataset && el.dataset.bind) applyBind(el);
      else if (el.dataset && el.dataset.chg && actions[el.dataset.chg]) actions[el.dataset.chg](el, ev);
    });
    document.addEventListener('input', (ev) => {
      if (ev.target.id === 'gsearch') search(ev.target.value);
      else if (ev.target.dataset && ev.target.dataset.inp && actions[ev.target.dataset.inp]) actions[ev.target.dataset.inp](ev.target, ev);
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (st.presentation) return actions.exitPresentation();
        if (st.modal.length) { closeModal(); return; }
        hideTip();
      }
      const t = ev.target;
      if (ev.key === 'Enter' && t.matches && t.matches('[data-nav]') && t.tagName !== 'BUTTON') { ev.preventDefault(); nav(t.dataset.nav); }
      if ((ev.key === 'Enter' || ev.key === ' ') && t.matches && t.matches('[data-act]') && !['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A'].includes(t.tagName)) { ev.preventDefault(); t.click(); }
      // Carga tipo planilla: Enter/flechas mueven entre celdas.
      if (t.dataset && t.dataset.grid && ['Enter', 'ArrowDown', 'ArrowUp'].includes(ev.key) && !ev.altKey) {
        const cells = Array.from(document.querySelectorAll('[data-grid="' + t.dataset.grid + '"]'));
        const i = cells.indexOf(t); const n = ev.key === 'ArrowUp' ? i - 1 : i + 1;
        if (cells[n]) { ev.preventDefault(); t.blur(); setTimeout(() => { const c2 = document.querySelector('[data-bind="' + CSS.escape(cells[n].dataset.bind) + '"]'); if (c2) { c2.focus(); c2.select && c2.select(); } }, 30); }
      }
      if (st.presentation) { if (ev.key === 'ArrowRight' || ev.key === 'PageDown') actions.presNext(); if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') actions.presPrev(); }
    });
    document.addEventListener('mouseover', (ev) => { const t = ev.target.closest && ev.target.closest('[data-tip]'); if (t) showTip(t); });
    document.addEventListener('mouseout', (ev) => { const t = ev.target.closest && ev.target.closest('[data-tip]'); if (t && t === tipFor) hideTip(); });
    document.addEventListener('focusin', (ev) => { const t = ev.target.closest && ev.target.closest('[data-tip]'); if (t) showTip(t); });
    document.addEventListener('focusout', () => hideTip());
    window.addEventListener('scroll', () => { if (tipFor && tipFor === document.activeElement) showTip(tipFor); else hideTip(); }, { passive: true, capture: true });
    window.addEventListener('resize', U.debounce(() => render(), 250));
    window.addEventListener('beforeunload', (e) => { if (App.dirty) { App.flush(); e.preventDefault(); e.returnValue = ''; } });
    // Acciones base
    Object.assign(actions, {
      tab: (el) => go(el.dataset.val),
      sub: (el) => { st.sub[el.dataset.key] = el.dataset.val; savePrefs(); render(); },
      closeModal: () => closeModal(),
      toggleTable: (el) => { st.tables[el.dataset.id] = !st.tables[el.dataset.id]; render(); },
      openFilters: () => openFilters(),
      toggleFilter: (el) => { const arr = S.filters[el.dataset.key]; const v = el.dataset.val; const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); App.commit('Filtros'); },
      resetFilters: () => { Object.keys(S.filters).forEach((k) => { S.filters[k] = []; }); App.commit('Filtros'); toast('Filtros restablecidos.', 'ok'); },
      retrySave: () => { App.dirty = true; App.flush(); },
      reloadExternal: async () => { const s2 = await Store.reloadExternal(); if (s2) { S = s2; Store.setBaseRev(S.meta.rev || 0); toast('Datos recargados desde el almacenamiento.', 'ok'); } Store.onStatus && saveIndicator(); render(); },
      forceSave: async () => { const ok = await Store.forceSave(S); toast(ok ? 'Datos de esta pestaña guardados.' : 'No se pudo guardar.', ok ? 'ok' : 'error'); saveIndicator(); }
    });
  }

  return {
    st, views, actions, TABS, card, kpi, btn, iconBtn, subtabs, opts, field, badge, statusBadge, empty, dot, probStatusName, nameOf,
    chartCard, chartWidth, fProblems, fMachines, fPeriods, fRange, filtersActive, filterBar, modal, closeModal, renderModals, confirm, prompt, toast,
    storageError, saveIndicator, shell, render, go, nav, wire, showTip, hideTip, savePrefs, hooks: Hooks
  };
})();
