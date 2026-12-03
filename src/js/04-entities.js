/* =====================================================================
   MÓDULO 5 · GESTIÓN DE ENTIDADES
   Fuente única de datos (S). Toda mutación pasa por commit().
   ===================================================================== */

let S = defaultState();

const App = {
  renderers: [],
  dirty: false,
  saveTimer: null,
  /** Registra cambio, programa guardado y re-render de todas las vistas. */
  commit(desc, opts = {}) {
    S.meta.updated = Date.now();
    App.dirty = true;
    clearTimeout(App.saveTimer);
    App.saveTimer = setTimeout(App.flush, opts.immediate ? 0 : 350);
    if (!opts.silent) App.requestRender();
  },
  async flush() {
    clearTimeout(App.saveTimer);
    if (!App.dirty) return true;
    App.dirty = false;
    const ok = await Store.save(S);
    if (!ok && Store.status === 'error' && typeof UI !== 'undefined') UI.storageError();
    return ok;
  },
  _raf: 0,
  requestRender() {
    if (App._raf) return;
    const f = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb) => setTimeout(cb, 16);
    App._raf = f(() => { App._raf = 0; if (typeof UI !== 'undefined') UI.render(); });
  },
  /** Crea una versión histórica antes de cambios estructurales o destructivos. */
  async snapshot(desc, scope, manual) {
    try { await Store.addVersion(S, desc, scope, manual); return true; } catch (e) { return false; }
  }
};

const Entities = (() => {
  const real = (p) => !!(p && String(p.title || '').trim());
  function machine(id) { return U.byId(S.machines, id); }
  function line(id) { return U.byId(S.lines, id); }
  function problem(id) { return U.byId(S.problems, id); }
  function solution(id) { return U.byId(S.solutions, id); }
  function machinesSorted() { return S.machines.slice().sort((a, b) => (a.order || 0) - (b.order || 0)); }
  function linesOf(mid) { return S.lines.filter((l) => l.machineId === mid).sort((a, b) => (a.order || 0) - (b.order || 0)); }
  function problemsOf(mid, { archived = false, all = false } = {}) {
    return S.problems.filter((p) => p.machineId === mid && (all || (archived ? p.archived : !p.archived)));
  }
  /** Problemas reales (con título) y no archivados. */
  function activeProblems() { return S.problems.filter((p) => real(p) && !p.archived); }
  function lineName(id) {
    if (id === CFG.UNK_LINE) return 'Sin identificar';
    const l = line(id); if (!l) return '—';
    const m = machine(l.machineId);
    return (m ? m.name + ' · ' : '') + l.name;
  }
  function problemLabel(p) { return p ? (String(p.title || '').trim() || '(problema sin título)') : '—'; }
  function machineColor(id) { const m = machine(id); return m ? m.color : '#94A3B8'; }
  function problemColor(p) {
    const m = machine(p.machineId); const i = S.machines.indexOf(m);
    const base = (i >= 0 ? i : 0) % 4;
    // Color propio y persistente por problema dentro de la familia de su máquina.
    const fam = [CFG.PROBLEM_PALETTE[base], CFG.PROBLEM_PALETTE[base + 4], CFG.PROBLEM_PALETTE[base + 8]];
    const idx = p.colorIdx || 0;
    const c = fam[idx % 3];
    return idx >= 3 ? U.mix(c, '#E8EFF7', Math.min(0.5, 0.15 * Math.floor(idx / 3))) : c;
  }

  function rememberPerson(name) {
    const n = String(name || '').trim();
    if (n && !S.people.some((x) => x.toLowerCase() === n.toLowerCase())) S.people.push(n);
  }

  function addProblem(machineId, title) {
    const idx = S.problems.filter((p) => p.machineId === machineId).length;
    const p = newProblem(machineId, idx);
    p.title = title || '';
    S.problems.push(p);
    return p;
  }
  function setStatus(p, st) {
    if (!p || p.status === st || !CFG.STATUSES.some((s) => s.id === st)) return false;
    p.statusHistory.push({ date: Date.now(), from: p.status, to: st });
    p.status = st;
    return true;
  }
  /** Relación bidireccional de problemas equivalentes. */
  function relate(aId, bId, on) {
    const a = problem(aId), b = problem(bId); if (!a || !b || a === b) return;
    const add = (x, id) => { if (!x.related.includes(id)) x.related.push(id); };
    const rem = (x, id) => { x.related = x.related.filter((r) => r !== id); };
    if (on) { add(a, bId); add(b, aId); } else { rem(a, bId); rem(b, aId); }
  }
  function solutionDefaults() {
    return {
      desc: '', owner: '', proposed: U.todayISO(), due: '', execStatus: 'propuesta', expectedRed: null, cost: null,
      approval: { status: 'pendiente', by: '', date: '', comments: '' }, implDate: '', testFrom: '', testTo: '',
      before: { from: '', to: '' }, after: { from: '', to: '' }, source: 'campo', result: '',
      validation: 'pendiente', validatedRef: null, notes: '',
      std: { procedure: '', training: '', owners: '', controls: '', prevention: '', lessons: '' }, created: Date.now()
    };
  }
  function addSolution(problemId) {
    const s = Object.assign({ id: U.uid('s'), problemId }, solutionDefaults());
    S.solutions.push(s); return s;
  }
  function addLine(machineId) {
    const m = machine(machineId); const ls = linesOf(machineId);
    const l = { id: U.uid('l'), machineId, name: 'L' + (ls.length + 1), order: ls.length,
      layout: { x: m.layout.x + 20 + ls.length * 64, y: m.layout.y + m.layout.h + 20, w: 56, h: 120, rot: 0 } };
    S.lines.push(l); return l;
  }
  function addMachine() {
    const i = S.machines.length;
    const color = i < 4 ? CFG.MACHINE_COLORS[i] : CFG.EXTRA_MACHINE_COLORS[(i - 4) % 4];
    const maxY = Math.max(0, ...S.machines.map((m) => m.layout.y + m.layout.h));
    const m = { id: U.uid('m'), name: 'Máquina ' + String.fromCharCode(65 + (i % 26)), color, desc: '', order: i,
      layout: { x: 40, y: maxY + 60, w: 200, h: 190, rot: 0 }, econ: { costPerMin: null, prodRate: null } };
    S.machines.push(m);
    addLine(m.id).layout = { x: 60, y: maxY + 110, w: 56, h: 120, rot: 0 };
    S.problems.push(newProblem(m.id, 0));
    return m;
  }

  /** Lista de elementos que hacen referencia a una entidad (para confirmar eliminaciones). */
  function refsOfProblem(id) {
    return {
      events: S.events.filter((e) => e.problemId === id).length,
      solutions: S.solutions.filter((s) => s.problemId === id).length,
      fy27: Object.values(S.fy27.records[id] || {}).filter((v) => v !== null && v !== undefined).length
    };
  }
  function deleteProblem(id) {
    S.problems = S.problems.filter((p) => p.id !== id);
    S.problems.forEach((p) => { p.related = p.related.filter((r) => r !== id); });
    S.events.forEach((e) => { if (e.problemId === id) e.problemId = ''; });
    S.solutions = S.solutions.filter((s) => s.problemId !== id);
    delete S.fy27.records[id]; delete S.fy27.lineRecords[id];
    if (typeof Ideas !== 'undefined') Ideas.cleanup();
  }

  /* ---------- Enlace genérico de formularios: data-bind="tipo:id:ruta" ---------- */
  function resolve(kind, id) {
    switch (kind) {
      case 'problem': return problem(id);
      case 'machine': return machine(id);
      case 'line': return line(id);
      case 'solution': return solution(id);
      case 'period': return U.byId(S.fy27.periods, id);
      case 'phase': return U.byId(S.plan.phases, id);
      case 'step': return U.byId(S.plan.steps, id);
      case 'diag': return U.byId(S.plan.diagDays, id);
      case 'todo': return U.byId(S.plan.todos, id);
      case 'log': return U.byId(S.log, id);
      case 'event': return U.byId(S.events, id);
      case 'session': return U.byId(S.sessions, id);
      case 'crit': return U.byId(S.score.criteria, id);
      case 'flow': return U.byId(S.flows, id);
      case 'sector': return U.byId(S.sectors, id);
      case 'settings': return S.settings;
      case 'scenario': return U.byId(S.scenarios.list, id);
      case 'scenarios': return S.scenarios;
      case 'dep': return U.byId(S.deps, id);
      case 'dnote': return U.byId(S.discrepancyNotes, id);
      case 'idea': return U.byId(S.ideas, id);
      case 'draft': return U.byId(S.reports.drafts, id);
      case 'root': return S;
      default: return null;
    }
  }
  function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
  function setPath(obj, path, val) {
    const ks = path.split('.'); let o = obj;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = val;
  }

  return {
    real, machine, line, problem, solution, machinesSorted, linesOf, problemsOf, activeProblems, lineName, problemLabel,
    machineColor, problemColor, rememberPerson, addProblem, setStatus, relate, solutionDefaults, addSolution, addLine,
    addMachine, refsOfProblem, deleteProblem, resolve, getPath, setPath
  };
})();
