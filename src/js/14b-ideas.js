/* =====================================================================
   MÓDULO 14b · BANCO DE IDEAS
   Captura rápida de ideas para no memorizarlas; luego se vinculan a
   problemas como referencia o se convierten en soluciones formales.
   ===================================================================== */
const Ideas = (() => {
  const esc = U.esc, ic = U.icon;
  const { card, btn, iconBtn, opts } = UI;
  const st = UI.st;
  const STATUS = [
    { id: 'nueva', name: 'Nueva' }, { id: 'vinculada', name: 'Vinculada a problema' },
    { id: 'usada', name: 'Usada como solución' }, { id: 'descartada', name: 'Descartada' }
  ];
  const ST_CLS = { nueva: 'b-st', vinculada: 'b-warn', usada: 'b-better', descartada: 'b-none' };

  function list() { return S.ideas || (S.ideas = []); }
  function get(id) { return U.byId(list(), id); }
  /** Estado derivado de las relaciones (no se carga a mano, salvo el descarte). */
  function status(x) {
    if (x.discarded) return 'descartada';
    const sols = x.solutionIds.filter((id) => Entities.solution(id));
    if (sols.length) return 'usada';
    if (x.problemIds.some((id) => Entities.problem(id))) return 'vinculada';
    return 'nueva';
  }
  function parseTags(t) { return Array.from(new Set(String(t || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))); }
  function create(d) {
    const text = String(d.text || '').trim(); if (!text) return null;
    const x = { id: U.uid('idea'), text, date: U.isISO(d.date) ? d.date : U.todayISO(), created: Date.now(), machineId: d.machineId || '', lineIds: (d.lineIds || []).slice(), type: d.type || '', tags: parseTags(d.tags), priority: d.priority || 'media', problemIds: [], solutionIds: [], discarded: false, notes: '' };
    list().unshift(x); return x;
  }
  /** Ideas sugeridas para un problema: misma máquina o mismo tipo; excluye descartadas y ya relacionadas. */
  function suggestions(p) {
    return list().filter((x) => !x.discarded && !x.problemIds.includes(p.id) && !x.solutionIds.some((sid) => { const s = Entities.solution(sid); return s && s.problemId === p.id; })
      && ((x.machineId && x.machineId === p.machineId) || (x.type && p.types.includes(x.type))));
  }
  function linkedTo(p) { return list().filter((x) => x.problemIds.includes(p.id) || x.solutionIds.some((sid) => { const s = Entities.solution(sid); return s && s.problemId === p.id; })); }
  function link(x, pid) { if (!x.problemIds.includes(pid)) x.problemIds.push(pid); }
  /** Crea una solución formal a partir de la idea, conservando el vínculo. */
  function toSolution(x, pid) {
    const s = Entities.addSolution(pid);
    s.desc = x.text.length > 160 ? x.text.slice(0, 157) + '…' : x.text;
    s.notes = 'Origen: idea registrada el ' + U.fmtDate(x.date) + (x.text.length > 160 ? '.\n' + x.text : '.') + (x.notes ? '\n' + x.notes : '');
    s.ideaId = x.id;
    if (!x.solutionIds.includes(s.id)) x.solutionIds.push(s.id);
    link(x, pid);
    return s;
  }
  /** Limpieza de referencias al eliminar soluciones o problemas. */
  function cleanup() {
    list().forEach((x) => {
      x.solutionIds = x.solutionIds.filter((id) => Entities.solution(id));
      x.problemIds = x.problemIds.filter((id) => Entities.problem(id));
    });
  }
  function meta(x) {
    const parts = [];
    if (x.machineId) { const m = Entities.machine(x.machineId); if (m) parts.push(UI.dot(m.color) + esc(m.name)); }
    if (x.lineIds.length) parts.push(esc(x.lineIds.map((l) => Entities.lineName(l).split(' · ').pop()).join(', ')));
    if (x.type) parts.push(esc(UI.nameOf(CFG.TYPES, x.type)));
    return parts.join(' · ');
  }
  function problemOptions(x) {
    return Entities.activeProblems().slice().sort((a, b) => {
      const sa = (x.machineId && a.machineId === x.machineId ? 2 : 0) + (x.type && a.types.includes(x.type) ? 1 : 0);
      const sb = (x.machineId && b.machineId === x.machineId ? 2 : 0) + (x.type && b.types.includes(x.type) ? 1 : 0);
      return sb - sa || U.cmpStr(Entities.problemLabel(a), Entities.problemLabel(b));
    }).map((p) => ({ id: p.id, name: Entities.machine(p.machineId).name + ' · ' + Entities.problemLabel(p) }));
  }

  /* ---------- Formulario de captura (subsección y modal rápido) ---------- */
  const draft = () => (st.ideaDraft = st.ideaDraft || { text: '', date: U.todayISO(), machineId: '', lineIds: [], type: '', tags: '', priority: 'media' });
  function form(compact) {
    const d = draft();
    const lines = d.machineId ? Entities.linesOf(d.machineId).concat([{ id: CFG.UNK_LINE, name: 'Sin identificar' }]) : [];
    return '<div class="ideaform">' +
      '<label class="fld big"><span class="fld-l">Idea</span><textarea data-inp="ideaField" data-f="text" data-fk="idea_text" rows="' + (compact ? 4 : 3) + '" placeholder="Escribí la idea tal como surge…">' + esc(d.text) + '</textarea></label>' +
      '<details' + (!compact || d.machineId || d.type || d.tags || d.lineIds.length ? ' open' : '') + '><summary>Datos opcionales</summary><div class="grid4">' +
      '<label class="fld"><span class="fld-l">Fecha</span><input type="date" data-chg="ideaField" data-f="date" data-fk="idea_date" value="' + esc(d.date) + '"></label>' +
      '<label class="fld"><span class="fld-l">Máquina</span><select data-chg="ideaField" data-f="machineId" data-fk="idea_m">' + opts(Entities.machinesSorted(), d.machineId, { empty: 'Sin asignar' }) + '</select></label>' +
      '<label class="fld"><span class="fld-l">Tipo de problema</span><select data-chg="ideaField" data-f="type" data-fk="idea_t">' + opts(CFG.TYPES, d.type, { empty: 'Sin tipo' }) + '</select></label>' +
      '<label class="fld"><span class="fld-l">Prioridad</span><select data-chg="ideaField" data-f="priority" data-fk="idea_pr">' + opts(CFG.PRIORITY, d.priority) + '</select></label></div>' +
      (lines.length ? '<div class="fld"><span class="fld-l">Líneas (opcional)</span><div class="seg wrap">' + lines.map((l) => '<button type="button" class="segb' + (d.lineIds.includes(l.id) ? ' on' : '') + '" aria-pressed="' + d.lineIds.includes(l.id) + '" data-act="ideaLine" data-v="' + l.id + '">' + esc(l.name) + '</button>').join('') + '</div></div>' : '') +
      '<label class="fld"><span class="fld-l">Etiquetas <em class="hint">separadas por coma</em></span><input type="text" data-inp="ideaField" data-f="tags" data-fk="idea_tags" value="' + esc(d.tags) + '" placeholder="sensores, capacitación"></label></details>' +
      (compact ? '' : '<div class="row-ctl">' + btn('Guardar idea', 'ideaSave', { icon: 'plus', cls: 'primary big' }) + '<span class="muted small">Ctrl+Enter guarda desde el texto.</span></div>') + '</div>';
  }

  function ideaCard(x) {
    const s = status(x);
    const k = 'idea:' + x.id + ':';
    const probs = x.problemIds.map((id) => Entities.problem(id)).filter(Boolean);
    const sols = x.solutionIds.map((id) => Entities.solution(id)).filter(Boolean);
    const sel = st.sel.ideaTarget && st.sel.ideaTarget.id === x.id ? st.sel.ideaTarget : null;
    const target = sel ? '<div class="idea-target"><select data-chg="ideaPick" data-id="' + x.id + '" aria-label="Problema">' + opts(problemOptions(x), sel.pid, { empty: 'Elegir problema…' }) + '</select>' +
      btn(sel.mode === 'sol' ? 'Crear solución' : 'Vincular', 'ideaApply', { cls: 'sm primary', data: { id: x.id }, disabled: !sel.pid }) + btn('Cancelar', 'ideaCancel', { cls: 'sm ghost' }) + '</div>' : '';
    return '<article class="idea' + (x.discarded ? ' off' : '') + '" id="idea_' + x.id + '"><header><span class="badge ' + ST_CLS[s] + '">' + esc(UI.nameOf(STATUS, s)) + '</span><span class="badge ' + (x.priority === 'alta' ? 'b-worse' : 'b-none') + '">' + esc(UI.nameOf(CFG.PRIORITY, x.priority)) + '</span><span class="muted small">' + U.fmtDate(x.date) + '</span><span class="small">' + meta(x) + '</span><span class="grow"></span>' +
      iconBtn(st.sel.ideaEdit === x.id ? 'check' : 'edit', 'ideaEditToggle', st.sel.ideaEdit === x.id ? 'Terminar edición' : 'Editar', { id: x.id }) + iconBtn(x.discarded ? 'restore' : 'archive', 'ideaDiscard', x.discarded ? 'Reactivar' : 'Descartar', { id: x.id }) + iconBtn('trash', 'ideaDelete', 'Eliminar', { id: x.id }) + '</header>' +
      (st.sel.ideaEdit === x.id ? '<div class="grid2 tight">' + UI.field('Texto', k + 'text', x.text, 'textarea', { rows: 3 }) + UI.field('Notas', k + 'notes', x.notes, 'textarea', { rows: 3 }) + '</div><div class="grid4">' +
        UI.field('Fecha', k + 'date', x.date, 'date') + UI.field('Máquina', k + 'machineId', x.machineId, 'select', { list: Entities.machinesSorted(), empty: 'Sin asignar' }) + UI.field('Tipo', k + 'type', x.type, 'select', { list: CFG.TYPES, empty: 'Sin tipo' }) + UI.field('Prioridad', k + 'priority', x.priority, 'select', { list: CFG.PRIORITY }) + '</div>' +
        UI.field('Etiquetas (separadas por coma)', k + 'tagsText', x.tags.join(', '), 'text') :
        '<p class="idea-text">' + esc(x.text).replace(/\n/g, '<br>') + '</p>' + (x.notes ? '<p class="muted small">' + esc(x.notes) + '</p>' : '')) +
      (x.tags.length ? '<div class="chips">' + x.tags.map((t) => '<button type="button" class="pchip" data-act="ideaTagFilter" data-v="' + esc(t) + '">#' + esc(t) + '</button>').join('') + '</div>' : '') +
      (probs.length || sols.length ? '<p class="small">' + (probs.length ? 'Problemas: ' + probs.map((p) => '<button type="button" class="linklike" data-nav="problem:' + p.id + '">' + esc(Entities.problemLabel(p)) + '</button>' + iconBtn('x', 'ideaUnlink', 'Quitar vínculo', { id: x.id, p: p.id })).join(' ') : '') + (sols.length ? '<br>Soluciones: ' + sols.map((so) => '<button type="button" class="linklike" data-nav="solution:' + so.id + '">' + esc(so.desc || '(sin descripción)') + '</button>').join(', ') : '') + '</p>' : '') +
      (x.discarded ? '' : target || '<div class="row-ctl">' + btn('Vincular a problema', 'ideaTarget', { icon: 'link', cls: 'sm ghost', data: { id: x.id, mode: 'link' } }) + btn('Usar como solución', 'ideaTarget', { icon: 'bulb', cls: 'sm', data: { id: x.id, mode: 'sol' } }) + '</div>') + '</article>';
  }

  function filtered() {
    const f = st.ideaFilter || (st.ideaFilter = { q: '', status: 'activas', machineId: '', tag: '' });
    const q = f.q.trim().toLowerCase();
    return list().filter((x) => {
      const s = status(x);
      if (f.status === 'activas' && s === 'descartada') return false;
      if (f.status !== 'activas' && f.status !== 'todas' && s !== f.status) return false;
      if (f.machineId && x.machineId !== f.machineId) return false;
      if (f.tag && !x.tags.includes(f.tag)) return false;
      if (q && !(x.text + ' ' + x.notes + ' ' + x.tags.join(' ')).toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => ({ alta: 0, media: 1, baja: 2 }[a.priority] - { alta: 0, media: 1, baja: 2 }[b.priority]) || U.cmpStr(b.date, a.date) || b.created - a.created);
  }

  function view() {
    const f = st.ideaFilter || (st.ideaFilter = { q: '', status: 'activas', machineId: '', tag: '' });
    const all = list(); const items = filtered();
    const count = (s) => all.filter((x) => status(x) === s).length;
    const tags = Array.from(new Set(all.flatMap((x) => x.tags))).sort(U.cmpStr);
    return card('Nueva idea', form(false), { icon: 'bulb', cls: 'field-card' }) +
      card('Banco de ideas (' + all.length + ')', '<div class="row-ctl">' +
        '<label class="srch">' + ic('search') + '<input type="search" placeholder="Buscar en ideas" data-inp="ideaQ" data-fk="idea_q" value="' + esc(f.q) + '"></label>' +
        '<select data-chg="ideaFilterSet" data-k="status" aria-label="Estado">' + opts([{ id: 'activas', name: 'Activas (' + (all.length - count('descartada')) + ')' }, { id: 'nueva', name: 'Nuevas (' + count('nueva') + ')' }, { id: 'vinculada', name: 'Vinculadas (' + count('vinculada') + ')' }, { id: 'usada', name: 'Usadas (' + count('usada') + ')' }, { id: 'descartada', name: 'Descartadas (' + count('descartada') + ')' }, { id: 'todas', name: 'Todas' }], f.status) + '</select>' +
        '<select data-chg="ideaFilterSet" data-k="machineId" aria-label="Máquina">' + opts(Entities.machinesSorted(), f.machineId, { empty: 'Todas las máquinas' }) + '</select>' +
        (tags.length ? '<select data-chg="ideaFilterSet" data-k="tag" aria-label="Etiqueta">' + opts(tags.map((t) => ({ id: t, name: '#' + t })), f.tag, { empty: 'Todas las etiquetas' }) + '</select>' : '') + '</div>' +
        (items.length ? items.map(ideaCard).join('') : UI.empty(all.length ? 'Ninguna idea coincide con los filtros.' : 'Todavía no hay ideas. Anotá la primera arriba o con el botón de idea rápida del encabezado.', 'bulb')) +
        '<p class="note">Vincular deja la idea como referencia en la ficha del problema; “Usar como solución” crea una solución formal con el texto de la idea, sin modificar pérdidas ni validar nada.</p>', { icon: 'list' });
  }

  /** Bloque para la ficha del problema (pestaña Soluciones). */
  function problemBlock(p) {
    const linked = linkedTo(p), sug = suggestions(p);
    const row = (x, linkedFlag) => '<li><div class="lst-i"><span class="lst-t">' + esc(x.text.length > 140 ? x.text.slice(0, 137) + '…' : x.text) + '<em>' + U.fmtDate(x.date) + (meta(x) ? ' · ' + meta(x) : '') + (x.tags.length ? ' · #' + esc(x.tags.join(' #')) : '') + '</em></span></div>' +
      (linkedFlag ? '' : btn('Vincular', 'ideaQuickLink', { cls: 'sm ghost', data: { id: x.id, p: p.id } })) +
      (x.solutionIds.some((sid) => { const s = Entities.solution(sid); return s && s.problemId === p.id; }) ? UI.badge('Ya usada', 'b-better') : btn('Usar como solución', 'ideaQuickSol', { cls: 'sm', icon: 'bulb', data: { id: x.id, p: p.id } })) + '</li>';
    return card('Ideas para este problema', (linked.length ? '<h4>Vinculadas</h4><ul class="lst">' + linked.map((x) => row(x, true)).join('') + '</ul>' : '') +
      '<h4>Sugeridas</h4>' + (sug.length ? '<ul class="lst">' + sug.map((x) => row(x, false)).join('') + '</ul>' : '<p class="muted small">Sin ideas pendientes de la misma máquina o tipo de problema.</p>') +
      '<p class="note">Sugerencia por regla simple: ideas no descartadas con la misma máquina o un tipo de problema en común. ' + btn('Ir al banco de ideas', 'navTo', { cls: 'sm link', data: { nav: 'tab:trabajo:ideas' } }) + '</p>', { icon: 'bulb' });
  }

  function save(fromModal) {
    const d = draft();
    const x = create(d);
    if (!x) { UI.toast('Escribí el texto de la idea.', 'error'); return false; }
    st.ideaDraft = null;
    App.commit('Idea');
    UI.toast('Idea guardada.', 'ok');
    if (fromModal) UI.closeModal();
    return true;
  }

  Object.assign(UI.actions, {
    ideaField: (el) => {
      const d = draft(); const f = el.dataset.f; d[f] = el.value;
      if (f === 'machineId') { d.lineIds = []; rerender(); }
    },
    ideaLine: (el) => { const d = draft(); const v = el.dataset.v; const i = d.lineIds.indexOf(v); if (i >= 0) d.lineIds.splice(i, 1); else d.lineIds.push(v); rerender(); },
    ideaSave: () => save(false),
    ideaSaveModal: () => save(true),
    openQuickIdea: () => { UI.modal({ kind: 'idea', title: 'Idea rápida', icon: 'bulb', wide: true, render: () => form(true), foot: btn('Cancelar', 'closeModal', { cls: 'ghost' }) + btn('Guardar idea', 'ideaSaveModal', { icon: 'check', cls: 'primary' }) }); setTimeout(() => { const t = document.querySelector('[data-fk="idea_text"]'); if (t) t.focus(); }, 40); },
    ideaQ: U.debounce((el) => { st.ideaFilter.q = el.value; UI.render(); }, 200),
    ideaFilterSet: (el) => { st.ideaFilter[el.dataset.k] = el.value; UI.render(); },
    ideaTagFilter: (el) => { st.ideaFilter = st.ideaFilter || { q: '', status: 'activas', machineId: '', tag: '' }; st.ideaFilter.tag = el.dataset.v; UI.render(); },
    ideaEditToggle: (el) => { st.sel.ideaEdit = st.sel.ideaEdit === el.dataset.id ? null : el.dataset.id; UI.render(); },
    ideaDiscard: (el) => { const x = get(el.dataset.id); x.discarded = !x.discarded; App.commit('Idea'); },
    ideaDelete: async (el) => { const x = get(el.dataset.id); if (!(await UI.confirm('¿Eliminar esta idea?', { danger: true, detail: x.solutionIds.length ? 'Las soluciones creadas a partir de ella se conservan.' : 'Puede descartarla en lugar de eliminarla.' }))) return; S.ideas = list().filter((i) => i.id !== x.id); App.commit('Idea'); },
    ideaTarget: (el) => { st.sel.ideaTarget = { id: el.dataset.id, mode: el.dataset.mode, pid: '' }; UI.render(); },
    ideaPick: (el) => { st.sel.ideaTarget.pid = el.value; UI.render(); },
    ideaCancel: () => { st.sel.ideaTarget = null; UI.render(); },
    ideaApply: (el) => {
      const t = st.sel.ideaTarget; const x = get(el.dataset.id); if (!t || !t.pid || !x) return;
      st.sel.ideaTarget = null;
      if (t.mode === 'sol') { const s = toSolution(x, t.pid); App.commit('Idea → solución'); UI.toast('Solución creada a partir de la idea.', 'ok'); Views.openProblem(t.pid, 'soluciones', s.id); }
      else { link(x, t.pid); App.commit('Idea vinculada'); UI.toast('Idea vinculada al problema.', 'ok'); }
    },
    ideaUnlink: (el) => { const x = get(el.dataset.id); x.problemIds = x.problemIds.filter((p) => p !== el.dataset.p); App.commit('Idea'); },
    ideaQuickLink: (el) => { link(get(el.dataset.id), el.dataset.p); App.commit('Idea vinculada'); },
    ideaQuickSol: (el) => { const s = toSolution(get(el.dataset.id), el.dataset.p); UI.st.sel.focusSol = s.id; App.commit('Idea → solución'); UI.toast('Solución creada a partir de la idea.', 'ok'); }
  });
  function rerender() { if (UI.st.modal.some((m) => m.kind === 'idea')) UI.renderModals(); else UI.render(); }
  UI.hooks.idea = (x, path, val) => { if (path === 'tagsText') { x.tags = parseTags(val); App.commit('Idea'); return false; } if (path === 'text' && !String(val).trim()) { UI.toast('La idea no puede quedar vacía.', 'error'); UI.render(); return false; } if (path === 'machineId') x.lineIds = []; return true; };
  document.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.fk === 'idea_text') { ev.preventDefault(); save(UI.st.modal.some((m) => m.kind === 'idea')); }
  });

  return { list, get, status, create, suggestions, linkedTo, link, toSolution, cleanup, view, problemBlock, STATUS };
})();
