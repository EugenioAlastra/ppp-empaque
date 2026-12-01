/* =====================================================================
   MÓDULO 7 · SCORE DE CRITICIDAD Y PRIORIZACIÓN
   MÓDULO 8 · ESTADÍSTICA Y CONTROL DE PROCESOS
   ===================================================================== */

const Score = (() => {
  const isN = U.isNum;
  function weightsTotal(criteria) { return U.sum(criteria || S.score.criteria, (c) => c.weight); }
  function weightsValid(criteria) { return Math.abs(weightsTotal(criteria) - 100) < 1e-6; }
  /** Normalización 0–100 según escala y sentido. */
  function normalize(v, c) {
    if (!isN(v) || !isN(c.min) || !isN(c.max) || c.max === c.min) return null;
    const x = U.clamp(v, Math.min(c.min, c.max), Math.max(c.min, c.max));
    const n = 100 * (x - c.min) / (c.max - c.min);
    return c.dir === 'desc' ? 100 - n : n;
  }
  /** Score = Σ normalizada × peso (0–1). Un criterio con peso > 0 sin evaluar deja el Score pendiente. */
  function compute(values, criteria) {
    const crit = criteria || S.score.criteria;
    const out = { score: null, pending: [], contributions: [], invalidWeights: !weightsValid(crit) };
    let s = 0;
    crit.forEach((c) => {
      const v = values ? values[c.id] : undefined;
      const n = normalize(isN(v) ? v : null, c);
      if (c.weight > 0 && n === null) out.pending.push(c.name);
      const contrib = n === null ? null : n * c.weight / 100;
      out.contributions.push({ id: c.id, name: c.name, value: isN(v) ? v : null, norm: n, weight: c.weight, contrib });
      if (isN(contrib)) s += contrib;
    });
    if (!out.pending.length && !out.invalidWeights) out.score = s;
    return out;
  }
  function of(p) { return compute(p.evalValues); }
  /** Confirma una evaluación con instantánea inmutable de configuración. */
  function confirm(p, comment) {
    const r = of(p);
    if (r.score === null) return null;
    const ev = {
      id: U.uid('ev'), date: Date.now(), criteria: U.clone(S.score.criteria), values: U.clone(p.evalValues),
      score: r.score, comment: comment || ''
    };
    p.evals.push(ev);
    return ev;
  }
  /** Universo de pérdidas por fuente coherente (unidad y período únicos). */
  function lossValue(p, source, periodIds, range) {
    if (source === 'fy27') return Calc.problemMetrics(p, periodIds).A;
    if (source === 'campo') {
      const ev = Calc.events({ problemId: p.id, from: range && range.from, to: range && range.to });
      return ev.length ? U.sum(ev, (e) => e.minutes) : null;
    }
    return isN(p.fy26) ? p.fy26 : null;
  }
  const SOURCE_LABEL = { fy26: 'FY26 · minutos anuales', fy27: 'FY27 · ritmo min/sem', campo: 'Campo · minutos registrados' };
  /** Ranking combinado con desempate determinista: prioridad, pérdidas, score, nombre, id. */
  function ranking(problems, opts = {}) {
    const source = opts.source || S.settings.rankSource;
    const ws = S.settings.rankWeights.score, wl = S.settings.rankWeights.loss;
    const rows = problems.map((p) => ({ p, id: p.id, value: lossValue(p, source, opts.periodIds, opts.range), sc: of(p) }));
    const nl = Calc.normLosses(rows);
    rows.forEach((r) => {
      r.score = r.sc.score; r.nl = nl[r.id];
      r.priority = Math.abs(ws + wl - 100) < 1e-6 ? Calc.priority(r.score, r.nl, ws, wl) : null;
      r.cS = isN(r.score) ? ws / 100 * r.score : null; r.cL = isN(r.nl) ? wl / 100 * r.nl : null;
    });
    const cmp = (k) => (a, b) => {
      const av = a[k], bv = b[k];
      if (isN(av) && !isN(bv)) return -1; if (!isN(av) && isN(bv)) return 1;
      if (isN(av) && isN(bv) && bv !== av) return bv - av;
      const lv = (isN(b.value) ? b.value : -1) - (isN(a.value) ? a.value : -1);
      if (lv) return lv;
      return U.cmpStr(Entities.problemLabel(a.p), Entities.problemLabel(b.p)) || U.cmpStr(a.id, b.id);
    };
    return {
      source, label: SOURCE_LABEL[source], weights: { ws, wl }, weightsValid: Math.abs(ws + wl - 100) < 1e-6,
      combined: rows.filter((r) => isN(r.priority)).sort(cmp('priority')),
      byScore: rows.filter((r) => isN(r.score)).sort(cmp('score')),
      byLoss: rows.filter((r) => isN(r.value)).sort(cmp('value')),
      pending: rows.filter((r) => !isN(r.priority)),
      all: rows
    };
  }
  return { weightsTotal, weightsValid, normalize, compute, of, confirm, lossValue, ranking, SOURCE_LABEL };
})();

const SPC = (() => {
  const isN = U.isNum;
  const K = { // constantes para subgrupos n=2..10
    2: { A2: 1.880, D3: 0, D4: 3.267 }, 3: { A2: 1.023, D3: 0, D4: 2.574 }, 4: { A2: 0.729, D3: 0, D4: 2.282 },
    5: { A2: 0.577, D3: 0, D4: 2.114 }, 6: { A2: 0.483, D3: 0, D4: 2.004 }, 7: { A2: 0.419, D3: 0.076, D4: 1.924 },
    8: { A2: 0.373, D3: 0.136, D4: 1.864 }, 9: { A2: 0.337, D3: 0.184, D4: 1.816 }, 10: { A2: 0.308, D3: 0.223, D4: 1.777 }
  };
  const MIN_PROV = 8, MIN_EST = 20;
  /** Individuales y rango móvil (I-MR). */
  function imr(values, base) {
    const x = values.filter(isN);
    if (x.length < MIN_PROV && !base) return { ok: false, reason: 'Se requieren al menos ' + MIN_PROV + ' observaciones comparables (hay ' + x.length + ').' };
    const ref = base || (() => {
      const mr = []; for (let i = 1; i < x.length; i++) mr.push(Math.abs(x[i] - x[i - 1]));
      const cl = U.sum(x) / x.length, mrbar = U.sum(mr) / mr.length;
      return { cl, mrbar, ucl: cl + 2.66 * mrbar, lclRaw: cl - 2.66 * mrbar, n: x.length };
    })();
    const lcl = Math.max(0, ref.lclRaw);
    return { ok: true, method: 'I-MR', cl: ref.cl, ucl: ref.ucl, lcl, lclTrunc: ref.lclRaw < 0, mrbar: ref.mrbar, mrUcl: 3.267 * ref.mrbar, ref, status: (base ? 'Línea base fija' : (ref.n >= MIN_EST ? 'Límites establecidos' : 'Límites provisionales')) };
  }
  /** X̄-R para subgrupos racionales de tamaño constante 2–10. */
  function xbarR(groups, base) {
    const n = groups.length ? groups[0].length : 0;
    if (!groups.length || groups.some((g) => g.length !== n)) return { ok: false, reason: 'Los subgrupos deben tener tamaño constante.' };
    if (n < 2 || n > 10) return { ok: false, reason: 'X̄-R requiere subgrupos de 2 a 10 observaciones (tamaño actual: ' + n + ').' };
    if (groups.length < MIN_PROV && !base) return { ok: false, reason: 'Se requieren al menos ' + MIN_PROV + ' subgrupos (hay ' + groups.length + ').' };
    const means = groups.map((g) => U.sum(g) / n), ranges = groups.map((g) => Math.max(...g) - Math.min(...g));
    const ref = base || { cl: U.sum(means) / means.length, rbar: U.sum(ranges) / ranges.length, n: groups.length, size: n };
    const k = K[n];
    return { ok: true, method: 'X̄-R', means, ranges, cl: ref.cl, ucl: ref.cl + k.A2 * ref.rbar, lcl: Math.max(0, ref.cl - k.A2 * ref.rbar), rbar: ref.rbar, rUcl: k.D4 * ref.rbar, rLcl: k.D3 * ref.rbar, ref, size: n, status: base ? 'Línea base fija' : (ref.n >= MIN_EST ? 'Límites establecidos' : 'Límites provisionales') };
  }
  /** Gráfico u: recuentos por unidad de exposición (eventos por hora observada). */
  function uChart(counts, exposures, base) {
    const v = counts.map((c, i) => ({ c, n: exposures[i] })).filter((x) => isN(x.c) && isN(x.n) && x.n > 0);
    if (v.length < MIN_PROV && !base) return { ok: false, reason: 'Se requieren al menos ' + MIN_PROV + ' subgrupos con recuento y horas observadas (hay ' + v.length + ').' };
    const ubar = base ? base.cl : U.sum(v, (x) => x.c) / U.sum(v, (x) => x.n);
    return {
      ok: true, method: 'u', cl: ubar, ref: base || { cl: ubar, n: v.length },
      points: v.map((x) => ({ u: x.c / x.n, ucl: ubar + 3 * Math.sqrt(ubar / x.n), lcl: Math.max(0, ubar - 3 * Math.sqrt(ubar / x.n)) })),
      status: base ? 'Línea base fija' : (v.length >= MIN_EST ? 'Límites establecidos' : 'Límites provisionales')
    };
  }
  /** Señales: regla 1 (fuera de límites) y regla 2 (8 puntos consecutivos del mismo lado). */
  function signals(values, cl, ucl, lcl) {
    const out = [];
    values.forEach((v, i) => {
      const u = Array.isArray(ucl) ? ucl[i] : ucl, l = Array.isArray(lcl) ? lcl[i] : lcl;
      if (isN(v) && (v > u + 1e-12 || v < l - 1e-12)) out.push({ i, rule: 'Fuera de límites' });
    });
    let run = 0, side = 0;
    values.forEach((v, i) => {
      const s = v > cl ? 1 : v < cl ? -1 : 0;
      if (s !== 0 && s === side) run++; else { run = s ? 1 : 0; side = s; }
      if (run >= 8 && !out.some((x) => x.i === i)) out.push({ i, rule: '8 puntos consecutivos del mismo lado' });
    });
    return out.sort((a, b) => a.i - b.i);
  }
  return { imr, xbarR, uChart, signals, MIN_PROV, MIN_EST, K };
})();
