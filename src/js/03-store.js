/* =====================================================================
   MÓDULO 3 · VALIDACIONES DE ESTRUCTURA
   MÓDULO 4 · PERSISTENCIA, MIGRACIONES, RESPALDOS Y VERSIONES
   IndexedDB principal → localStorage alternativo → memoria (advertencia).
   ===================================================================== */

const Valid = (() => {
  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  /** Verifica estructura y referencias de un estado completo. Devuelve lista de errores. */
  function state(d) {
    const errs = [];
    if (!isObj(d)) return ['El contenido no es un objeto JSON válido.'];
    if (d.app && d.app !== CFG.APP) errs.push('El archivo no corresponde a PPP Empaque.');
    if (typeof d.schema !== 'number' || d.schema < 1) errs.push('Versión de esquema ausente o inválida.');
    if (d.schema > CFG.SCHEMA) errs.push('El respaldo proviene de una versión más nueva de la aplicación (esquema ' + d.schema + ').');
    const arrays = ['machines', 'lines', 'problems'];
    arrays.forEach((k) => { if (!Array.isArray(d[k])) errs.push('Falta la colección "' + k + '".'); });
    if (errs.length) return errs;
    const ids = new Set();
    const chk = (list, name) => (list || []).forEach((x) => {
      if (!isObj(x) || typeof x.id !== 'string' || !x.id) errs.push('Elemento sin identificador en ' + name + '.');
      else if (ids.has(x.id)) errs.push('Identificador duplicado: ' + x.id);
      else ids.add(x.id);
    });
    chk(d.machines, 'máquinas'); chk(d.lines, 'líneas'); chk(d.problems, 'problemas');
    chk(d.solutions, 'soluciones'); chk(d.ideas, 'ideas'); chk(d.events, 'eventos'); chk(d.sessions, 'sesiones');
    const mIds = new Set((d.machines || []).map((m) => m.id));
    const pIds = new Set((d.problems || []).map((p) => p.id));
    (d.lines || []).forEach((l) => { if (!mIds.has(l.machineId)) errs.push('Línea ' + l.id + ' referencia una máquina inexistente.'); });
    (d.problems || []).forEach((p) => { if (!mIds.has(p.machineId)) errs.push('Problema ' + p.id + ' referencia una máquina inexistente.'); });
    (d.solutions || []).forEach((s) => { if (!pIds.has(s.problemId)) errs.push('Solución ' + s.id + ' referencia un problema inexistente.'); });
    (d.events || []).forEach((e) => {
      if (!mIds.has(e.machineId)) errs.push('Evento ' + e.id + ' referencia una máquina inexistente.');
      if (e.problemId && !pIds.has(e.problemId)) errs.push('Evento ' + e.id + ' referencia un problema inexistente.');
      if (!(typeof e.minutes === 'number' && Number.isFinite(e.minutes) && e.minutes >= 0)) errs.push('Evento ' + e.id + ' con duración inválida.');
    });
    const numOk = (v) => v === null || v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 0);
    (d.problems || []).forEach((p) => { if (!numOk(p.fy26)) errs.push('Problema ' + p.id + ' con FY26 inválido.'); });
    if (d.fy27 && isObj(d.fy27.records)) {
      Object.entries(d.fy27.records).forEach(([pid, recs]) => {
        if (!isObj(recs)) { errs.push('Registros FY27 inválidos.'); return; }
        Object.values(recs).forEach((v) => { if (!numOk(v)) errs.push('Registro FY27 inválido en ' + pid + '.'); });
      });
    }
    return errs.slice(0, 30);
  }
  return { state };
})();

const Migrate = (() => {
  /** Completa campos faltantes con valores seguros, sin reemplazar datos existentes. */
  function fill(target, def) {
    if (Array.isArray(def) || def === null || typeof def !== 'object') return target === undefined ? U.clone(def) : target;
    if (target === null || typeof target !== 'object' || Array.isArray(target)) return U.clone(def);
    for (const k of Object.keys(def)) target[k] = fill(target[k], def[k]);
    return target;
  }
  function run(d) {
    const def = defaultState();
    const from = d.schema || 0;
    // Colecciones de nivel superior y configuraciones.
    ['meta', 'settings', 'fy27', 'score', 'plan', 'scenarios', 'reports', 'dashboard', 'filters', 'presentation', 'ui'].forEach((k) => { d[k] = fill(d[k], def[k]); });
    ['sectors', 'flows', 'deps', 'events', 'sessions', 'solutions', 'people', 'log', 'discrepancyNotes', 'spcBaselines', 'ideas'].forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; });
    d.settings.rankWeights = fill(d.settings.rankWeights, def.settings.rankWeights);
    d.settings.econ = fill(d.settings.econ, def.settings.econ);
    // Entidades: completar campos de cada registro.
    const pDef = newProblem('x', 0);
    d.problems.forEach((p) => { Object.keys(pDef).forEach((k) => { if (k !== 'id' && k !== 'machineId' && p[k] === undefined) p[k] = U.clone(pDef[k]); }); });
    d.machines.forEach((m, i) => {
      if (!m.layout) m.layout = { x: 40 + i * 30, y: 40 + i * 30, w: 200, h: 160, rot: 0 };
      if (!m.color) m.color = CFG.MACHINE_COLORS[i] || CFG.EXTRA_MACHINE_COLORS[i % 4];
      if (!m.econ) m.econ = { costPerMin: null, prodRate: null };
    });
    d.lines.forEach((l, i) => { if (!l.layout) l.layout = { x: 60 + i * 10, y: 80, w: 56, h: 120, rot: 0 }; });
    d.solutions.forEach((s) => { const sd = Entities.solutionDefaults(); Object.keys(sd).forEach((k) => { if (s[k] === undefined) s[k] = U.clone(sd[k]); }); });
    d.events.forEach((e) => { if (!Array.isArray(e.lineIds)) e.lineIds = []; if (!e.scope) e.scope = 'maquina'; });
    d.ideas.forEach((x) => { ['lineIds', 'tags', 'problemIds', 'solutionIds'].forEach((k) => { if (!Array.isArray(x[k])) x[k] = []; }); if (typeof x.text !== 'string') x.text = ''; if (!x.priority) x.priority = 'media'; if (x.notes === undefined) x.notes = ''; x.discarded = !!x.discarded; });
    d.dashboard.widgets = (d.dashboard.widgets || []).filter((w) => WIDGET_DEFS.some((x) => x[0] === w.id));
    WIDGET_DEFS.forEach((w) => { if (!d.dashboard.widgets.some((x) => x.id === w[0])) d.dashboard.widgets.push({ id: w[0], visible: true }); });
    if (from < 1) { /* Esquema 0 → 1: sin cambios estructurales adicionales. */ }
    d.schema = CFG.SCHEMA; d.app = CFG.APP;
    return d;
  }
  return { run, fill };
})();

const Store = (() => {
  const DB = 'ppp-empaque', OS = 'kv', KEY = 'state', VKEY = 'versions', LS = 'ppp-empaque:state', LSV = 'ppp-empaque:versions';
  let mode = 'memory'; // 'idb' | 'ls' | 'memory'
  let db = null;
  let status = 'idle'; // 'saving' | 'saved' | 'error' | 'temp' | 'conflict'
  let lastError = '';
  let baseRev = 0;
  let pending = null;
  let channel = null;
  const listeners = new Set();
  const tabId = U.uid('tab');

  function setStatus(s, err) { status = s; lastError = err || ''; listeners.forEach((f) => f(status, lastError)); }

  function idbOpen() {
    return new Promise((res, rej) => {
      if (typeof indexedDB === 'undefined' || !indexedDB) return rej(new Error('IndexedDB no disponible'));
      let req;
      try { req = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
      req.onupgradeneeded = () => { const d = req.result; if (!d.objectStoreNames.contains(OS)) d.createObjectStore(OS); };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error || new Error('Error al abrir IndexedDB'));
      req.onblocked = () => rej(new Error('IndexedDB bloqueado'));
      setTimeout(() => rej(new Error('Tiempo de espera agotado al abrir IndexedDB')), 4000);
    });
  }
  function idbGet(k) {
    return new Promise((res, rej) => {
      const tx = db.transaction(OS, 'readonly'); const r = tx.objectStore(OS).get(k);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  function idbPut(k, v) {
    return new Promise((res, rej) => {
      const tx = db.transaction(OS, 'readwrite'); tx.objectStore(OS).put(v, k);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Transacción abortada'));
    });
  }
  function idbDel(k) {
    return new Promise((res, rej) => { const tx = db.transaction(OS, 'readwrite'); tx.objectStore(OS).delete(k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  }

  async function get(k) {
    if (mode === 'idb') { const v = await idbGet(k); return v === undefined ? null : v; }
    if (mode === 'ls') { const t = localStorage.getItem(k === KEY ? LS : k === VKEY ? LSV : 'ppp-empaque:' + k); return t ? JSON.parse(t) : null; }
    return memory[k] === undefined ? null : U.clone(memory[k]);
  }
  async function put(k, v) {
    if (mode === 'idb') return idbPut(k, v);
    if (mode === 'ls') return localStorage.setItem(k === KEY ? LS : k === VKEY ? LSV : 'ppp-empaque:' + k, JSON.stringify(v));
    memory[k] = U.clone(v);
  }
  const memory = {};

  /** Detecta almacenamiento real mediante escritura y lectura de prueba. */
  async function init() {
    try {
      db = await idbOpen();
      mode = 'idb';
      const probe = { t: Date.now(), r: Math.random() };
      await idbPut('__probe', probe);
      const back = await idbGet('__probe');
      if (!back || back.r !== probe.r) throw new Error('Lectura de verificación fallida');
      await idbDel('__probe');
    } catch (e) {
      db = null; mode = 'memory';
      try {
        const v = String(Math.random());
        localStorage.setItem('ppp-empaque:__probe', v);
        if (localStorage.getItem('ppp-empaque:__probe') !== v) throw new Error('Lectura fallida');
        localStorage.removeItem('ppp-empaque:__probe');
        mode = 'ls';
      } catch (e2) { mode = 'memory'; }
    }
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('ppp-empaque');
        channel.onmessage = (ev) => { if (ev.data && ev.data.type === 'saved' && ev.data.tab !== tabId) onExternalChange(ev.data.rev); };
      }
    } catch (e) { channel = null; }
    if (mode === 'memory') setStatus('temp');
    return mode;
  }

  let externalHandler = null;
  function onExternalChange(rev) { if (rev > baseRev && externalHandler) externalHandler(rev); }

  async function load() {
    let d = null;
    try { d = await get(KEY); } catch (e) { d = null; lastError = String(e && e.message || e); }
    if (d && typeof d === 'object') {
      const errs = Valid.state(d);
      if (errs.length && d.schema <= CFG.SCHEMA) {
        // Se intenta migrar estructuras antiguas antes de descartar.
        try { Migrate.run(d); } catch (e) { /* se informa abajo */ }
      }
      const errs2 = Valid.state(d);
      if (errs2.length) return { state: null, errors: errs2 };
      Migrate.run(d);
      baseRev = d.meta.rev || 0;
      return { state: d, errors: [] };
    }
    return { state: null, errors: [] };
  }

  function isQuota(e) {
    return e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014 || /quota/i.test(String(e.message || e)));
  }

  /** Guarda el estado; nunca informa éxito si la operación falla. */
  async function save(state) {
    if (mode === 'memory') { memory[KEY] = U.clone(state); setStatus('temp'); return false; }
    setStatus('saving');
    try {
      const cur = await get(KEY);
      const curRev = cur && cur.meta ? cur.meta.rev || 0 : 0;
      if (curRev > baseRev) { setStatus('conflict', 'Los datos fueron modificados en otra pestaña o ventana.'); return false; }
      state.meta.rev = baseRev + 1;
      state.meta.updated = Date.now();
      await put(KEY, state);
      const check = await get(KEY);
      if (!check || !check.meta || check.meta.rev !== state.meta.rev) throw new Error('La verificación posterior al guardado falló.');
      baseRev = state.meta.rev;
      if (channel) try { channel.postMessage({ type: 'saved', rev: baseRev, tab: tabId }); } catch (e) { /* sin canal */ }
      setStatus('saved');
      return true;
    } catch (e) {
      setStatus('error', isQuota(e) ? 'Espacio de almacenamiento agotado (cuota excedida).' : 'Error de almacenamiento: ' + (e && e.message || e));
      return false;
    }
  }
  /** Fuerza sobrescritura tras conflicto (decisión explícita del usuario). */
  async function forceSave(state) { const cur = await get(KEY).catch(() => null); baseRev = cur && cur.meta ? cur.meta.rev || 0 : baseRev; return save(state); }
  async function reloadExternal() { const r = await load(); return r.state; }

  /* ---------- Versiones históricas ---------- */
  async function listVersions() { try { return (await get(VKEY)) || []; } catch (e) { return []; } }
  async function addVersion(state, desc, scope, manual) {
    if (mode === 'memory') { memory[VKEY] = memory[VKEY] || []; }
    const list = await listVersions();
    const v = { id: U.uid('v'), date: Date.now(), desc, scope: scope || 'Completo', manual: !!manual, size: 0, data: U.clone(state) };
    v.size = JSON.stringify(v.data).length;
    list.unshift(v);
    // Política visible: se conservan las últimas N versiones automáticas; las manuales nunca se eliminan solas.
    let autos = 0;
    const kept = list.filter((x) => x.manual || ++autos <= CFG.MAX_AUTO_VERSIONS);
    try { await put(VKEY, kept); return v; } catch (e) {
      if (isQuota(e)) {
        setStatus('error', 'No se pudo crear la versión: cuota de almacenamiento excedida. Descargue un respaldo.');
      }
      throw e;
    }
  }
  async function deleteVersion(id) { const list = await listVersions(); await put(VKEY, list.filter((v) => v.id !== id)); }

  async function estimate() {
    try { if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate(); } catch (e) { /* no disponible */ }
    return null;
  }

  return {
    init, load, save, forceSave, reloadExternal, listVersions, addVersion, deleteVersion, estimate,
    get mode() { return mode; }, get status() { return status; }, get error() { return lastError; },
    onStatus(f) { listeners.add(f); }, onExternal(f) { externalHandler = f; },
    setBaseRev(r) { baseRev = r; }, isQuota, _memory: memory
  };
})();

/** Respaldos JSON completos. */
const Backup = {
  build(state) { return { app: CFG.APP, kind: 'backup', schema: CFG.SCHEMA, exportedAt: new Date().toISOString(), data: state }; },
  /** Analiza un texto JSON; no ejecuta código. Devuelve {ok, state, errors}. */
  parse(text) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, errors: ['El archivo no es JSON válido o está dañado.'] }; }
    if (!obj || typeof obj !== 'object') return { ok: false, errors: ['Estructura no reconocida.'] };
    const data = obj.kind === 'backup' ? obj.data : obj;
    if (obj.app && obj.app !== CFG.APP) return { ok: false, errors: ['El archivo no corresponde a PPP Empaque.'] };
    const pre = Valid.state(data);
    if (pre.length) return { ok: false, errors: pre };
    const migrated = Migrate.run(U.clone(data));
    const post = Valid.state(migrated);
    if (post.length) return { ok: false, errors: post };
    return { ok: true, state: migrated, errors: [] };
  }
};
