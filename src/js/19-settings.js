/* =====================================================================
   MÓDULO 17 · RESPALDOS Y VERSIONES · CONFIGURACIÓN · REINICIO
   ===================================================================== */
(() => {
  const esc = U.esc, fmt = U.fmt, ic = U.icon;
  const { btn, iconBtn, field } = UI;
  const st = UI.st;

  function settingsBody() {
    const tab = st.sel.setTab || 'general';
    const tabs = [['general', 'General'], ['maquinas', 'Máquinas y líneas'], ['economia', 'Economía'], ['datos', 'Datos y privacidad']];
    let b = '';
    if (tab === 'general') b = '<div class="grid3">' + field('Semanas operativas por año', 'settings:x:weeksPerYear', S.settings.weeksPerYear, 'num', { hint: '> 0 y ≤ 52' }) + field('Fecha de inicio del proyecto', 'settings:x:projectStart', S.settings.projectStart, 'date') +
      field('Inicio FY27', 'settings:x:fy27Start', S.settings.fy27Start, 'date') + field('Fecha de corte FY27', 'settings:x:fy27Cutoff', S.settings.fy27Cutoff, 'date', { hint: 'vacío = hoy' }) +
      field('Umbral de desvío FY27 (%)', 'settings:x:deviationThreshold', S.settings.deviationThreshold, 'pct', { hint: 'alerta de deterioro' }) + field('Tolerancia de estabilidad (± %)', 'settings:x:stableTolerance', S.settings.stableTolerance, 'pct', { hint: '0 = estabilidad exacta' }) +
      field('Fuente de valor actual (campo)', 'settings:x:currentSource', S.settings.currentSource, 'select', { list: [{ id: 'manual', name: 'Valor actual manual' }, { id: 'last', name: 'Última semana observada' }, { id: 'avg4', name: 'Promedio de 4 semanas' }] }) +
      field('Fuente de pérdidas del ranking', 'settings:x:rankSource', S.settings.rankSource, 'select', { list: [{ id: 'fy26', name: 'FY26' }, { id: 'fy27', name: 'FY27' }, { id: 'campo', name: 'Campo' }] }) + field('Tamaño de cuadrícula del layout', 'settings:x:gridSize', S.settings.gridSize, 'int') + '</div>' +
      '<p class="note">La tolerancia de estabilidad define cuándo un cambio se considera estable; el umbral de desvío define la alerta de deterioro. Son parámetros distintos: una variación menor al umbral puede igualmente ser un deterioro (▲) y se muestra su magnitud absoluta. La matriz multicriterio, el ranking y las fases se configuran en Plan.</p>' +
      '<div class="row-ctl">' + btn('Configurar Score', 'navTo', { cls: 'sm ghost', data: { nav: 'tab:plan:score' } }) + btn('Configurar cronograma y pasos', 'navTo', { cls: 'sm ghost', data: { nav: 'tab:plan:cronograma' } }) + btn('Personalizar Inicio', 'customizeDash', { cls: 'sm ghost' }) + '</div>';
    if (tab === 'maquinas') b = Entities.machinesSorted().map((m) => '<fieldset class="fgroup mborder" style="--mc:' + m.color + '"><legend>' + UI.dot(m.color) + esc(m.name) + ' <em class="muted small">color permanente ' + m.color + '</em></legend><div class="grid4">' + field('Nombre', 'machine:' + m.id + ':name', m.name, 'text') + field('Descripción', 'machine:' + m.id + ':desc', m.desc, 'text') + field('Horas operativas/semana', 'machine:' + m.id + ':opHoursWeek', m.opHoursWeek, 'num', { hint: 'opcional' }) + field('Costo por minuto (override)', 'machine:' + m.id + ':econ.costPerMin', m.econ.costPerMin, 'num', { hint: 'opcional' }) + '</div><div class="chips">' + Entities.linesOf(m.id).map((l) => '<label class="fld inline-f"><span class="fld-l">Línea</span>' + field('', 'line:' + l.id + ':name', l.name, 'text', { bare: true, aria: 'Nombre de línea' }) + '</label>').join('') + btn('Línea', 'setAddLine', { icon: 'plus', cls: 'sm ghost', data: { m: m.id } }) + '</div></fieldset>').join('') + '<p class="note">Renombrar no altera identificadores internos, relaciones ni historial. Para mover o eliminar elementos use la pestaña Planta.</p>';
    if (tab === 'economia') b = '<div class="grid4">' + field('Moneda', 'settings:x:econ.currency', S.settings.econ.currency, 'text') + field('Costo evitable por minuto', 'settings:x:econ.costPerMin', S.settings.econ.costPerMin, 'num') + field('Producción recuperable por minuto', 'settings:x:econ.prodRate', S.settings.econ.prodRate, 'num') + field('Unidad de producción', 'settings:x:econ.prodUnit', S.settings.econ.prodUnit, 'text') + '</div><p class="note">Módulo opcional. No se exigen datos económicos. Una sola moneda para todos los cálculos.</p>';
    if (tab === 'datos') b = '<p class="warn">' + ic('shield') + esc(CFG.STORAGE_NOTE) + '</p><p>La aplicación no realiza solicitudes de red, no usa telemetría ni servicios externos. Almacenamiento activo: <strong>' + esc({ idb: 'IndexedDB', ls: 'localStorage', memory: 'memoria temporal (sin persistencia)' }[Store.mode]) + '</strong>.</p>' +
      '<div class="row-ctl">' + btn('Respaldos y versiones', 'openBackups', { icon: 'backup', cls: 'ghost' }) + btn('Reiniciar…', 'resetApp', { icon: 'restore', cls: 'danger' }) + '</div><p class="note">Reiniciar restaura la estructura inicial vacía (4 máquinas genéricas, 14 líneas, fases y plantillas). Antes se crea una versión y se ofrece descargar un respaldo.</p>';
    return '<nav class="subtabs">' + tabs.map((t) => '<button type="button" class="subtab' + (tab === t[0] ? ' on' : '') + '" data-act="setTab" data-v="' + t[0] + '">' + esc(t[1]) + '</button>').join('') + '</nav>' + b;
  }

  async function backupsBody() {
    const vs = await Store.listVersions();
    const est = await Store.estimate();
    const modeName = { idb: 'IndexedDB (principal)', ls: 'localStorage (alternativa)', memory: 'Memoria temporal — sin persistencia' }[Store.mode];
    const rows = vs.map((v) => '<tr><td>' + U.fmtDateTime(v.date) + '</td><td>' + esc(v.desc) + '</td><td>' + esc(v.scope) + (v.manual ? ' · manual' : ' · automática') + '</td><td class="num">' + fmt(v.size / 1024, 1) + ' KB</td><td>' + btn('Recuperar', 'verRestore', { cls: 'sm', data: { id: v.id } }) + iconBtn('trash', 'verDelete', 'Eliminar versión', { id: v.id }) + '</td></tr>').join('');
    return '<div class="grid3"><div class="mini"><span>Almacenamiento</span><strong>' + esc(modeName) + '</strong><em>' + esc({ saved: 'Guardado', saving: 'Guardando…', error: 'No se pudo guardar', temp: 'Modo temporal', conflict: 'Conflicto', idle: 'Listo' }[Store.status] || '') + '</em></div>' +
      '<div class="mini"><span>Último respaldo descargado</span><strong>' + (S.meta.lastBackup ? U.fmtDateTime(S.meta.lastBackup) : 'Nunca') + '</strong><em>JSON completo</em></div>' +
      '<div class="mini"><span>Uso estimado del navegador</span><strong>' + (est ? fmt(est.usage / 1048576, 1) + ' MB' : '—') + '</strong><em>' + (est && est.quota ? 'de ' + fmt(est.quota / 1048576, 0) + ' MB disponibles' : 'no informado') + '</em></div></div>' +
      '<div class="row-ctl">' + btn('Exportar respaldo JSON completo', 'exportBackup', { icon: 'backup', cls: 'primary' }) + '<label class="btn ghost file-btn">' + ic('upload') + '<span>Restaurar respaldo JSON…</span><input type="file" accept=".json,application/json" data-chg="importBackup" hidden></label>' + btn('Crear versión manual', 'verCreate', { icon: 'save', cls: 'ghost' }) + '</div>' +
      '<p class="note">' + esc(CFG.STORAGE_NOTE) + ' El respaldo incluye todos los datos y configuraciones (máquinas, layout, flujos, problemas, registros, eventos, Score, soluciones, bitácora, cronograma, simulaciones, informes, historial y preferencias). La restauración no depende del nombre ni de la ubicación del archivo HTML.</p>' +
      '<h4>Versiones históricas</h4><p class="muted small">Se crean automáticamente antes de eliminaciones, cambios estructurales, restauraciones y reinicios. Política: se conservan las ' + CFG.MAX_AUTO_VERSIONS + ' versiones automáticas más recientes; las versiones manuales nunca se eliminan automáticamente.</p>' +
      (rows ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Descripción</th><th>Alcance</th><th class="num">Tamaño</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : UI.empty('Sin versiones guardadas.'));
  }
  let backupsHtml = '';
  async function openBackups() { backupsHtml = await backupsBody(); UI.st.modal = UI.st.modal.filter((m) => m.kind !== 'backups'); UI.modal({ kind: 'backups', title: 'Respaldos y versiones', icon: 'backup', wide: true, noFocus: true, render: () => backupsHtml, foot: btn('Cerrar', 'closeModal', { cls: 'primary' }) }); }
  async function refreshBackups() { if (UI.st.modal.some((m) => m.kind === 'backups')) { backupsHtml = await backupsBody(); UI.renderModals(); } }

  /** Reemplaza el estado completo (restauración, versión, reinicio) y lo guarda. */
  async function replaceState(next, desc) {
    S = next; S.meta = S.meta || {};
    UI.st.sel = {}; UI.st.evDraft = null; UI.st.evEditDraft = null; if (UI.st.lay) UI.st.lay.fitted = false;
    App.dirty = true; const ok = await App.flush();
    UI.render();
    UI.toast(desc + (ok ? '' : ' (no se pudo guardar: descargue un respaldo)'), ok ? 'ok' : 'error', 4500);
  }

  Object.assign(UI.actions, {
    openSettings: () => { UI.st.modal = UI.st.modal.filter((m) => m.kind !== 'settings'); UI.modal({ kind: 'settings', title: 'Configuración', icon: 'gear', xl: true, noFocus: true, render: settingsBody, foot: btn('Cerrar', 'closeModal', { cls: 'primary' }) }); },
    setTab: (el) => { st.sel.setTab = el.dataset.v; UI.renderModals(); },
    setAddLine: (el) => { Entities.addLine(el.dataset.m); App.commit('Línea'); },
    openBackups: () => openBackups(),
    exportBackup: () => {
      const data = Backup.build(S);
      const name = 'ppp-empaque-respaldo-' + U.todayISO() + '.json';
      try { U.download(name, JSON.stringify(data, null, 1)); S.meta.lastBackup = Date.now(); App.commit('Respaldo', { silent: true }); UI.toast('Respaldo descargado: ' + name, 'ok'); refreshBackups(); }
      catch (e) { UI.toast('No se pudo generar el respaldo: ' + e.message, 'error'); }
    },
    importBackup: (el) => {
      const f = el.files && el.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onerror = () => UI.toast('No se pudo leer el archivo.', 'error');
      rd.onload = async () => {
        el.value = '';
        const r = Backup.parse(String(rd.result || ''));
        if (!r.ok) { UI.modal({ title: 'Respaldo rechazado', icon: 'alert', render: () => '<p>El archivo no se restauró y los datos actuales no se modificaron.</p><ul class="issues">' + r.errors.map((e) => '<li class="error">' + esc(e) + '</li>').join('') + '</ul>', foot: btn('Cerrar', 'closeModal', { cls: 'primary' }) }); return; }
        const n = r.state.problems.filter(Entities.real).length;
        if (!(await UI.confirm('¿Restaurar este respaldo? Reemplazará todos los datos actuales.', { danger: true, ok: 'Restaurar', detail: 'Contiene ' + r.state.machines.length + ' máquinas, ' + n + ' problemas identificados, ' + r.state.events.length + ' eventos. Antes se crea una versión de los datos actuales.' }))) return;
        await App.snapshot('Antes de restaurar respaldo', 'Completo');
        await replaceState(r.state, 'Respaldo restaurado.');
        refreshBackups();
      };
      rd.readAsText(f);
    },
    verCreate: async () => { const d = await UI.prompt('Nueva versión manual', 'Descripción', 'Versión manual ' + U.fmtDate(U.todayISO())); if (d === null) return; const ok = await App.snapshot(d || 'Versión manual', 'Completo', true); UI.toast(ok ? 'Versión creada.' : 'No se pudo crear la versión (espacio insuficiente).', ok ? 'ok' : 'error'); refreshBackups(); },
    verRestore: async (el) => {
      const v = (await Store.listVersions()).find((x) => x.id === el.dataset.id); if (!v) return;
      if (!(await UI.confirm('¿Recuperar la versión “' + v.desc + '” del ' + U.fmtDateTime(v.date) + '?', { danger: true, ok: 'Recuperar', detail: 'Se crea antes una versión de los datos actuales.' }))) return;
      const errs = Valid.state(v.data); if (errs.length) return UI.toast('La versión está dañada: ' + errs[0], 'error');
      await App.snapshot('Antes de recuperar versión', 'Completo');
      await replaceState(Migrate.run(U.clone(v.data)), 'Versión recuperada.');
      refreshBackups();
    },
    verDelete: async (el) => { if (!(await UI.confirm('¿Eliminar esta versión histórica? No se puede deshacer.', { danger: true }))) return; await Store.deleteVersion(el.dataset.id); refreshBackups(); },
    resetApp: async () => {
      UI.actions.__resetBackup = () => UI.actions.exportBackup();
      const ok = await new Promise((res) => {
        let done = false;
        UI.actions.__resetGo = () => { const v = (document.getElementById('reset-confirm') || {}).value; if (String(v).trim().toUpperCase() !== 'REINICIAR') return UI.toast('Escriba REINICIAR para confirmar.', 'error'); done = true; UI.closeModal(); res(true); };
        UI.modal({ title: 'Reiniciar aplicación', icon: 'alert', render: () => '<p>Se eliminarán todos los datos operativos y se restaurará la estructura inicial vacía.</p><p>Se recomienda descargar un respaldo antes. También se crea una versión histórica recuperable.</p>' + btn('Descargar respaldo ahora', '__resetBackup', { icon: 'backup', cls: 'ghost' }) + '<label class="fld"><span class="fld-l">Escriba REINICIAR para confirmar</span><input id="reset-confirm" type="text" autocomplete="off"></label>', foot: btn('Cancelar', 'closeModal', { cls: 'ghost' }) + btn('Reiniciar', '__resetGo', { cls: 'danger' }), onClose: () => { if (!done) res(false); } });
      });
      if (!ok) return;
      await App.snapshot('Antes de reiniciar', 'Completo');
      const fresh = defaultState(); fresh.meta.lastBackup = S.meta.lastBackup;
      UI.st.modal = [];
      await replaceState(fresh, 'Aplicación reiniciada a la estructura inicial vacía.');
    }
  });
  Views.replaceState = replaceState;
})();
