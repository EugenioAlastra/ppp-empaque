/* =====================================================================
   MÓDULO 6 · CÁLCULOS MATEMÁTICOS (fuente única de fórmulas)
   Convenciones:
   - null = dato no medido / no cargado; 0 = medición válida de cero.
   - Intervalos de fechas inclusivos en ambos extremos.
   - B = base semanal FY26; A = ritmo semanal FY27; W = semanas operativas equivalentes.
   ===================================================================== */

const Calc = (() => {
  const isN = U.isNum;

  /* ---------------- Fórmulas puras ---------------- */
  /** 14.1 Base semanal FY26. */
  function baseWeekly(fy26, wpy) { return isN(fy26) && isN(wpy) && wpy > 0 ? fy26 / wpy : null; }
  /** 14.2 Semanas operativas equivalentes de un intervalo inclusivo. */
  function periodWeeks(from, to, wpy) {
    const d = U.daysInclusive(from, to);
    if (!isN(d) || d <= 0 || !isN(wpy) || wpy <= 0 || wpy > 52) return null;
    return (d / 7) * (wpy / 52);
  }
  /** 14.3 Ritmo semanal: Σ minutos / Σ semanas de los períodos con medición válida (incluye cero explícito). */
  function rate(pairs) {
    const v = pairs.filter((x) => isN(x.m) && isN(x.W) && x.W > 0);
    if (!v.length) return null;
    return U.sum(v, (x) => x.m) / U.sum(v, (x) => x.W);
  }
  /** 14.4 Reducción porcentual (positiva = mejora). */
  function reduction(B, A) {
    if (!isN(B) || !isN(A)) return { pct: null, kind: 'nodata' };
    if (B === 0) return A === 0 ? { pct: 0, kind: 'zero' } : { pct: null, kind: 'fromZero' };
    return { pct: (B - A) / B * 100, kind: 'ok' };
  }
  /** 14.5 Variación (positiva = aumento de pérdidas). */
  function variation(B, A) {
    if (!isN(B) || !isN(A)) return { abs: null, pct: null, kind: 'nodata' };
    const abs = A - B;
    if (B === 0) return A === 0 ? { abs: 0, pct: 0, kind: 'zero' } : { abs, pct: null, kind: 'fromZero' };
    return { abs, pct: abs / B * 100, kind: 'ok' };
  }
  /** 14.6 Minutos evitados sobre pares comparables (negativo = minutos adicionales). */
  function avoided(B, pairs) {
    if (!isN(B)) return null;
    const v = pairs.filter((x) => isN(x.m) && isN(x.W));
    if (!v.length) return null;
    return U.sum(v, (x) => B * x.W - x.m);
  }
  /** 14.7 Proyección anual estimada. */
  function projection(A, wpy) { return isN(A) && isN(wpy) ? A * wpy : null; }
  /** 14.11 Estado: compara variación con tolerancia de estabilidad y umbral de alerta. */
  function status(B, A, tol, thr) {
    const v = variation(B, A);
    if (v.kind === 'nodata') return { code: 'nodata', label: 'Sin datos', sym: '—', alert: false, v };
    if (v.kind === 'fromZero') return { code: 'worse', label: 'Incremento desde cero', sym: '▲', alert: true, v, fromZero: true };
    if (v.kind === 'zero') return { code: 'stable', label: 'Estable (sin pérdidas)', sym: '■', alert: false, v };
    const t = isN(tol) ? tol : 0;
    let code = 'stable';
    if (v.pct > t) code = 'worse'; else if (v.pct < -t) code = 'better';
    const label = { worse: 'Empeoró', stable: t > 0 ? 'Estable (±' + U.fmt(t, 1) + ' %)' : 'Estable', better: 'Mejoró' }[code];
    const sym = { worse: '▲', stable: '■', better: '▼' }[code];
    return { code, label, sym, alert: code === 'worse' && isN(thr) && v.pct >= thr, v };
  }
  /** 15.1 Pareto: orden descendente, % individual, % acumulado y grupo prioritario (incluye el que cruza 80 %). */
  function pareto(items) {
    const list = items.filter((x) => isN(x.value) && x.value >= 0).slice()
      .sort((a, b) => b.value - a.value || U.cmpStr(a.label, b.label) || U.cmpStr(a.id, b.id));
    const total = U.sum(list, (x) => x.value);
    let cum = 0;
    return {
      total,
      items: list.map((x) => {
        const prev = cum;
        const pct = total > 0 ? x.value / total * 100 : 0;
        cum += pct;
        return Object.assign({}, x, { pct, cum: total > 0 ? Math.min(100, cum) : 0, inGroup: total > 0 && prev < 80 - 1e-9 });
      })
    };
  }
  /** 7.3 Reparto equitativo entre categorías (solo para análisis por tipo). */
  function splitTypes(minutes, types) {
    const out = {};
    if (!isN(minutes) || !types || !types.length) return out;
    const uniq = Array.from(new Set(types));
    uniq.forEach((t) => { out[t] = minutes / uniq.length; });
    return out;
  }
  /** 11.3 Pérdidas normalizadas: 100 × valor / máximo del universo. Sin datos → null. */
  function normLosses(items) {
    const vals = items.filter((x) => isN(x.value));
    const max = vals.length ? Math.max(...vals.map((x) => x.value)) : null;
    const out = {};
    items.forEach((x) => { out[x.id] = !isN(x.value) ? null : max > 0 ? 100 * x.value / max : 0; });
    return out;
  }
  /** 11.4 Prioridad combinada. Pesos en porcentaje. */
  function priority(score, nl, wS, wL) {
    if (!isN(score) || !isN(nl)) return null;
    return (wS / 100) * score + (wL / 100) * nl;
  }

  /* ---------------- Períodos FY27 ---------------- */
  function cutoff() { return U.isISO(S.settings.fy27Cutoff) ? S.settings.fy27Cutoff : U.todayISO(); }
  function fiscalEnd() { const st = S.settings.fy27Start; return U.isISO(st) ? U.addDays(st, 364) : null; }
  /** Valida períodos: fechas, inversión, duración, fuera de intervalo fiscal y superposición. */
  function periodIssues() {
    const out = {};
    const st = S.settings.fy27Start, fe = fiscalEnd();
    const ps = S.fy27.periods;
    ps.forEach((p) => {
      const iss = [];
      if (!U.isISO(p.from) || !U.isISO(p.to)) iss.push({ level: 'error', msg: 'Fechas inválidas o incompletas' });
      else {
        if (U.diffDays(p.from, p.to) < 0) iss.push({ level: 'error', msg: 'Período invertido (hasta < desde)' });
        if (U.isISO(st) && (p.from < st || (fe && p.to > fe))) iss.push({ level: 'error', msg: 'Fuera del intervalo fiscal FY27' });
        if (p.to > cutoff()) iss.push({ level: 'warn', msg: 'Supera la fecha de corte de datos' });
      }
      out[p.id] = iss;
    });
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      if ([a.from, a.to, b.from, b.to].every(U.isISO) && a.from <= b.to && b.from <= a.to) {
        out[a.id].push({ level: 'error', msg: 'Se superpone con ' + (b.name || 'otro período') });
        out[b.id].push({ level: 'error', msg: 'Se superpone con ' + (a.name || 'otro período') });
      }
    }
    return out;
  }
  /** Períodos válidos (sin errores), ordenados, opcionalmente restringidos a ids. */
  function periods(ids) {
    const iss = periodIssues();
    return S.fy27.periods.filter((p) => !(iss[p.id] || []).some((x) => x.level === 'error') && (!ids || !ids.length || ids.includes(p.id)))
      .slice().sort((a, b) => U.cmpStr(a.from, b.from))
      .map((p) => Object.assign({}, p, { days: U.daysInclusive(p.from, p.to), W: periodWeeks(p.from, p.to, S.settings.weeksPerYear) }));
  }
  function recordOf(pid, perId) { const r = S.fy27.records[pid]; const v = r ? r[perId] : undefined; return isN(v) ? v : null; }

  /* ---------------- Métricas por problema ---------------- */
  function problemFY27(p, periodIds) {
    const pairs = [];
    periods(periodIds).forEach((per) => { const m = recordOf(p.id, per.id); if (m !== null && isN(per.W)) pairs.push({ periodId: per.id, m, W: per.W, per }); });
    return { pairs, A: rate(pairs), total: U.sum(pairs, (x) => x.m), W: U.sum(pairs, (x) => x.W) };
  }
  function stepsPct(p) { const n = p.steps.length || 8; return p.steps.filter(Boolean).length / n * 100; }
  function problemMetrics(p, periodIds) {
    const wpy = S.settings.weeksPerYear;
    const B = baseWeekly(p.fy26, wpy);
    const f = problemFY27(p, periodIds);
    const red = reduction(B, f.A);
    const st = status(B, f.A, S.settings.stableTolerance, S.settings.deviationThreshold);
    return {
      p, fy26: isN(p.fy26) ? p.fy26 : null, B, A: f.A, pairs: f.pairs, fy27Total: f.total, W: f.W,
      red, var: st.v, status: st, avoided: avoided(B, f.pairs), projection: projection(f.A, wpy), steps: stepsPct(p),
      hasB: isN(B), hasA: isN(f.A)
    };
  }
  /**
   * 14.9 Agregación comparable. Usa períodos comunes a todos los problemas incluidos;
   * si no existen, usa pares problema-período comparables solo para totales (sin ritmos).
   */
  function aggregate(problems, periodIds) {
    const wpy = S.settings.weeksPerYear;
    const ms = problems.map((p) => problemMetrics(p, periodIds));
    const excluded = [];
    const cand = ms.filter((m) => {
      if (!m.hasB) { if (m.hasA) excluded.push({ p: m.p, reason: 'Sin base FY26' }); return false; }
      if (!m.pairs.length) { excluded.push({ p: m.p, reason: 'Sin registros FY27' }); return false; }
      return true;
    });
    const res = { mode: 'none', included: cand.map((m) => m.p), excluded, metrics: ms, B: null, A: null, E: null, M: null, red: null, avoided: null, common: [], partial: false };
    if (!cand.length) {
      res.B = ms.filter((m) => m.hasB).length ? U.sum(ms.filter((m) => m.hasB), (m) => m.B) : null;
      return res;
    }
    let common = null;
    cand.forEach((m) => { const s = new Set(m.pairs.map((x) => x.periodId)); common = common ? new Set([...common].filter((x) => s.has(x))) : s; });
    const allPers = periods(periodIds);
    if (common && common.size) {
      const cps = allPers.filter((x) => common.has(x.id));
      const Wc = U.sum(cps, (x) => x.W);
      const M = U.sum(cand, (m) => U.sum(m.pairs.filter((x) => common.has(x.periodId)), (x) => x.m));
      const B = U.sum(cand, (m) => m.B);
      res.mode = 'common'; res.common = cps; res.B = B; res.A = M / Wc; res.M = M; res.E = B * Wc;
      res.W = Wc;
      res.partial = cand.some((m) => m.pairs.length > common.size) || excluded.length > 0;
    } else {
      res.mode = 'pairs';
      res.E = U.sum(cand, (m) => U.sum(m.pairs, (x) => m.B * x.W));
      res.M = U.sum(cand, (m) => m.total);
      res.B = U.sum(cand, (m) => m.B);
      res.partial = true;
    }
    res.avoided = res.E - res.M;
    res.red = res.E > 0 ? { pct: (res.E - res.M) / res.E * 100, kind: 'ok' } : res.M === 0 ? { pct: 0, kind: 'zero' } : { pct: null, kind: 'fromZero' };
    res.variation = res.E > 0 ? { pct: (res.M - res.E) / res.E * 100 } : { pct: null };
    res.projection = isN(res.A) ? res.A * wpy : null;
    return res;
  }

  /* ---------------- Campo: eventos y observación ---------------- */
  function sessionHours(s) {
    const a = U.timeToMin(s.from), b = U.timeToMin(s.to);
    if (a !== null && b !== null) { let d = b - a; if (d <= 0) d += 1440; return d / 60; }
    return isN(s.hours) ? s.hours : null;
  }
  function inRange(date, from, to) { return U.isISO(date) && (!from || date >= from) && (!to || date <= to); }
  /** Eventos filtrados. scope: 'maquina' (default) | 'linea' | 'all'. */
  function events(f = {}) {
    return S.events.filter((e) => (f.scope === 'all' || (e.scope || 'maquina') === (f.scope || 'maquina'))
      && (!f.machineId || e.machineId === f.machineId)
      && (!f.machineIds || !f.machineIds.length || f.machineIds.includes(e.machineId))
      && (!f.problemId || e.problemId === f.problemId)
      && (!f.problemIds || f.problemIds.includes(e.problemId))
      && (!f.shift || Number(e.shift) === Number(f.shift))
      && inRange(e.date, f.from, f.to));
  }
  /**
   * Horas de exposición de una máquina sin duplicar sesiones superpuestas:
   * unión de intervalos con horario; las sesiones sin horario suman sus horas y se advierte posible superposición.
   */
  function observation(machineId, from, to, shift, problemIds) {
    const ss = S.sessions.filter((s) => s.machineId === machineId && inRange(s.date, from, to) && (!shift || Number(s.shift) === Number(shift)));
    const byDate = {};
    ss.forEach((s) => { (byDate[s.date] = byDate[s.date] || []).push(s); });
    let hours = 0, overlapWarn = false, overlapHours = 0;
    Object.values(byDate).forEach((list) => {
      const timed = [], untimed = [];
      list.forEach((s) => { const a = U.timeToMin(s.from), b = U.timeToMin(s.to); if (a !== null && b !== null) { timed.push([a, b > a ? b : b + 1440]); } else untimed.push(s); });
      timed.sort((x, y) => x[0] - y[0]);
      let cur = null, raw = 0, uni = 0;
      timed.forEach(([a, b]) => { raw += b - a; if (!cur) cur = [a, b]; else if (a <= cur[1]) cur[1] = Math.max(cur[1], b); else { uni += cur[1] - cur[0]; cur = [a, b]; } });
      if (cur) uni += cur[1] - cur[0];
      hours += uni / 60; overlapHours += (raw - uni) / 60;
      untimed.forEach((s) => { const h = sessionHours(s); if (isN(h)) hours += h; });
      if (untimed.length > 1 || (untimed.length && timed.length)) overlapWarn = true;
    });
    const evIn = S.events.filter((e) => e.machineId === machineId && (e.scope || 'maquina') === 'maquina' && (!problemIds || problemIds.has(e.problemId)) && (!shift || Number(e.shift) === Number(shift)) && eventInSessions(e, byDate[e.date]));
    const minutes = U.sum(evIn, (e) => e.minutes);
    return {
      sessions: ss.length, hours, overlapHours, overlapWarn, events: evIn.length, minutes,
      rate: hours > 0 ? minutes / hours : null, freq: hours > 0 ? evIn.length / hours : null
    };
  }
  function eventInSessions(e, list) {
    if (!list || !list.length) return false;
    const t = U.timeToMin(e.time);
    return list.some((s) => {
      const a = U.timeToMin(s.from), b = U.timeToMin(s.to);
      if (a === null || b === null || t === null) return true;
      return b > a ? t >= a && t <= b : t >= a || t <= b;
    });
  }
  /** Semanas (lunes) de un rango. */
  function weeksBetween(from, to) { const out = []; if (!U.isISO(from) || !U.isISO(to)) return out; let w = U.weekStart(from); while (w <= to) { out.push(w); w = U.addDays(w, 7); } return out; }
  /** Estado de una semana para un problema: sin observación / observada sin eventos / con eventos. */
  function problemWeek(p, wStart) {
    const wEnd = U.addDays(wStart, 6);
    const ev = events({ problemId: p.id, from: wStart, to: wEnd, scope: 'maquina' });
    const obs = S.sessions.some((s) => s.machineId === p.machineId && inRange(s.date, wStart, wEnd));
    if (ev.length) return { kind: 'events', minutes: U.sum(ev, (e) => e.minutes), n: ev.length, observed: obs };
    if (obs) return { kind: 'zero', minutes: 0, n: 0, observed: true };
    return { kind: 'none', minutes: null, n: 0, observed: false };
  }
  /** 14.8 Valor actual según fuente explícita. */
  function currentValue(p, source, refWeek) {
    const src = source || S.settings.currentSource;
    if (src === 'manual') return { value: isN(p.manualWeekly) ? p.manualWeekly : null, source: 'Valor actual manual' };
    const end = refWeek || U.weekStart(U.todayISO());
    const weeks = [];
    for (let i = 0; i < 26; i++) weeks.push(U.addDays(end, -7 * i));
    const data = weeks.map((w) => ({ w, r: problemWeek(p, w) })).filter((x) => x.r.kind !== 'none');
    if (src === 'last') return data.length ? { value: data[0].r.minutes, source: 'Última semana observada (' + U.fmtDate(data[0].w) + ')' } : { value: null, source: 'Última semana observada' };
    if (src === 'avg4') {
      const w4 = [0, 1, 2, 3].map((i) => problemWeek(p, U.addDays(end, -7 * i))).filter((r) => r.kind !== 'none');
      return w4.length ? { value: U.sum(w4, (r) => r.minutes) / w4.length, source: 'Promedio seguimiento 4 semanas (' + w4.length + ' con datos)' } : { value: null, source: 'Promedio seguimiento 4 semanas' };
    }
    return { value: null, source: '—' };
  }

  /* ---------------- Avance de gestión ---------------- */
  function progress(problems) {
    const ps = problems || Entities.activeProblems();
    if (!ps.length) return { simple: null, weighted: null, coverage: 0, n: 0 };
    const simple = U.sum(ps, stepsPct) / ps.length;
    const withB = ps.filter((p) => isN(p.fy26) && p.fy26 > 0);
    const weighted = withB.length ? U.sum(withB, (p) => stepsPct(p) * p.fy26) / U.sum(withB, (p) => p.fy26) : null;
    return { simple, weighted, coverage: withB.length, n: ps.length, partial: withB.length < ps.length };
  }
  /** Avance de una fase: pasos vinculados en problemas activos + actividades de diagnóstico (fase con días). */
  function phaseProgress(phase) {
    const steps = S.plan.steps.map((s, i) => ({ s, i })).filter((x) => x.s.phaseId === phase.id);
    let done = 0, total = 0;
    Entities.activeProblems().forEach((p) => steps.forEach((x) => { total++; if (p.steps[x.i]) done++; }));
    if (phase.id === S.plan.phases[0].id) S.plan.diagDays.forEach((d) => d.activities.forEach((a) => { total++; if (a.done) done++; }));
    return { done, total, pct: total ? done / total * 100 : null };
  }
  function phaseDates(phase) {
    const st = S.settings.projectStart;
    if (!U.isISO(st)) return { from: null, to: null };
    return { from: U.addDays(st, (phase.start - 1) * 7), to: U.addDays(st, phase.end * 7 - 1) };
  }
  function currentWeek() {
    const st = S.settings.projectStart; if (!U.isISO(st)) return null;
    const d = U.diffDays(st, U.todayISO()); if (d < 0) return 0;
    return Math.floor(d / 7) + 1;
  }

  /* ---------------- Escenarios (17) ---------------- */
  function scenarioRef(p, src) {
    if (src === 'fy27') { const m = problemMetrics(p, S.filters.periods); return m.A; }
    if (src === 'manual') return isN(p.manualWeekly) ? p.manualWeekly : null;
    return baseWeekly(p.fy26, S.settings.weeksPerYear);
  }
  function scenario(sc, problems, src) {
    const ps = problems || Entities.activeProblems();
    const byM = {};
    ps.forEach((p) => {
      const ref = scenarioRef(p, src);
      const r = (byM[p.machineId] = byM[p.machineId] || { machineId: p.machineId, ref: 0, refN: 0, rec: 0, problems: [] });
      const pct = sc.byProblem[p.id];
      r.problems.push({ p, ref, pct: isN(pct) ? pct : null, rec: isN(ref) && isN(pct) ? ref * pct / 100 : null });
      if (isN(ref)) { r.ref += ref; r.refN++; }
    });
    Object.values(byM).forEach((r) => {
      const mode = sc.machineMode[r.machineId] || 'problem';
      r.mode = mode;
      if (mode === 'machine') { const pct = sc.byMachine[r.machineId]; r.pct = isN(pct) ? pct : null; r.rec = isN(pct) ? r.ref * pct / 100 : null; }
      else { r.rec = U.sum(r.problems, (x) => x.rec); r.pct = r.ref > 0 ? r.rec / r.ref * 100 : null; }
      r.after = isN(r.rec) ? r.ref - r.rec : null;
    });
    const ms = Object.values(byM);
    const ref = U.sum(ms, (r) => r.ref), rec = U.sum(ms, (r) => r.rec);
    return { machines: ms, ref, rec, after: ref - rec, pct: ref > 0 ? rec / ref * 100 : null };
  }
  /** Minutos recuperados y proyectados (fórmulas 17). */
  function simulate(ref, pct) {
    if (!isN(ref) || !isN(pct) || pct < 0 || pct > 100) return null;
    const rec = ref * pct / 100; return { rec, after: ref - rec };
  }

  /* ---------------- Impacto económico (18) ---------------- */
  function economic(minutes, machineId) {
    const e = S.settings.econ; const m = machineId ? Entities.machine(machineId) : null;
    const cost = m && isN(m.econ.costPerMin) ? m.econ.costPerMin : e.costPerMin;
    const rate = m && isN(m.econ.prodRate) ? m.econ.prodRate : e.prodRate;
    if (!isN(minutes)) return null;
    return {
      minutes, hours: minutes / 60,
      production: isN(rate) ? minutes * rate : null,
      saving: isN(cost) ? minutes * cost : null,
      currency: e.currency, unit: e.prodUnit
    };
  }

  return {
    baseWeekly, periodWeeks, rate, reduction, variation, avoided, projection, status, pareto, splitTypes, normLosses, priority,
    cutoff, fiscalEnd, periodIssues, periods, recordOf, problemFY27, problemMetrics, aggregate, stepsPct,
    sessionHours, events, observation, weeksBetween, problemWeek, currentValue, progress, phaseProgress, phaseDates,
    currentWeek, scenario, scenarioRef, simulate, economic, inRange
  };
})();
