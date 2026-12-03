/* =====================================================================
   MÓDULO 18 · ARRANQUE, HISTORIAL DE AVANCE Y UTILIDADES DE PRUEBA
   ===================================================================== */
(() => {
  /* Historial de avance: un punto por día con modificaciones (para el gráfico de evolución). */
  const baseCommit = App.commit;
  App.commit = function (desc, opts) {
    try {
      const pr = Calc.progress();
      const t = U.todayISO(); const h = S.plan.progressHistory;
      const last = h[h.length - 1];
      if (U.isNum(pr.simple)) {
        const pt = { date: t, simple: Math.round(pr.simple * 100) / 100, weighted: U.isNum(pr.weighted) ? Math.round(pr.weighted * 100) / 100 : null };
        if (last && last.date === t) Object.assign(last, pt); else if (!last || last.simple !== pt.simple || last.weighted !== pt.weighted) h.push(pt);
        if (h.length > 400) h.splice(0, h.length - 400);
      }
    } catch (e) { /* el historial no debe impedir guardar */ }
    return baseCommit.call(App, desc, opts);
  };
  let blocked = false;
  const baseFlush = App.flush;
  App.flush = function () { if (blocked) return Promise.resolve(false); return baseFlush.call(App); };

  async function boot() {
    UI.shell();
    UI.wire();
    Store.onStatus(() => UI.saveIndicator());
    await Store.init();
    const r = await Store.load();
    if (r.state) S = r.state;
    else if (r.errors.length) {
      blocked = true;
      UI.st.tab = 'inicio';
      UI.modal({
        title: 'Datos guardados no válidos', icon: 'alert',
        render: () => '<p>Los datos almacenados en este navegador no superaron la validación y no se cargaron. No se modificaron.</p><ul class="issues">' + r.errors.map((e) => '<li class="error">' + U.esc(e) + '</li>').join('') + '</ul><p>Puede restaurar un respaldo JSON o iniciar con la estructura vacía (los datos dañados se conservan como versión).</p>',
        foot: UI.btn('Restaurar respaldo…', 'openBackups', { cls: 'ghost' }) + UI.btn('Iniciar estructura vacía', '__startFresh', { cls: 'primary' })
      });
      UI.actions.__startFresh = async () => { blocked = false; UI.closeModal(); App.dirty = true; await App.flush(); UI.render(); };
    } else {
      // Instalación nueva: estructura inicial vacía.
      App.dirty = true; await App.flush();
    }
    Store.onExternal(async () => {
      if (App.dirty) { UI.saveIndicator(); return; }
      const s2 = await Store.reloadExternal();
      if (s2) { S = s2; Store.setBaseRev(S.meta.rev || 0); UI.render(); UI.toast('Datos actualizados desde otra pestaña.', 'info'); }
    });
    if (!UI.TABS.some((t) => t.id === UI.st.tab)) UI.st.tab = 'inicio';
    UI.render();
    document.documentElement.dataset.ready = '1';
  }

  /* Exposición controlada para pruebas automatizadas (no modifica datos por sí misma). */
  window.PPP = { get S() { return S; }, set S(v) { S = v; }, U, CFG, Calc, Score, SPC, Store, Backup, Valid, Migrate, Entities, App, UI, Charts, Chart, Layout, Reports, Views, Sol, Ideas, defaultState, newProblem, boot };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
