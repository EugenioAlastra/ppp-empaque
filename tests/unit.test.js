/* Pruebas unitarias y matemáticas (jsdom). Datos ficticios solo en memoria de prueba. */
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'ppp-empaque.html'), 'utf8');
let pass = 0, fail = 0; const out = [];
const near = (a, b, eps = 1e-4) => typeof a === 'number' && Math.abs(a - b) < eps;
function t(name, cond, info) { if (cond) { pass++; out.push('  ✓ ' + name); } else { fail++; out.push('  ✗ ' + name + (info !== undefined ? '  → ' + JSON.stringify(info) : '')); } }

(async () => {
  const errors = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost/ppp-empaque.html', pretendToBeVisual: true,
    beforeParse(w) { w.console.error = (...a) => errors.push(a.join(' ')); w.scrollTo = () => {}; w.print = () => {}; } });
  const w = dom.window;
  await new Promise((r) => { const iv = setInterval(() => { if (w.document.documentElement.dataset.ready) { clearInterval(iv); r(); } }, 20); setTimeout(() => { clearInterval(iv); r(); }, 8000); });
  const P = w.PPP;
  t('Arranque en jsdom sin errores', !!P && errors.length === 0, errors);
  t('jsdom sin IndexedDB usa localStorage verificado', P.Store.mode === 'ls', P.Store.mode);
  const { Calc, Score, SPC, U, Entities, Backup, Valid, CFG } = P;

  out.push('Estructura inicial');
  const S0 = P.S;
  t('4 máquinas', S0.machines.length === 4);
  t('14 líneas (2+4+4+4)', S0.lines.length === 14 && [2, 4, 4, 4].every((n, i) => S0.lines.filter((l) => l.machineId === S0.machines[i].id).length === n));
  t('Una estructura de problema vacía por máquina', S0.problems.length === 4 && S0.problems.every((p) => p.title === '' && p.fy26 === null));
  t('Problemas sin título no se contabilizan', Entities.activeProblems().length === 0);
  t('Sin eventos, sesiones, soluciones, períodos', !S0.events.length && !S0.sessions.length && !S0.solutions.length && !S0.fy27.periods.length);
  t('Inicio FY27 30/08/2026, umbral 10 %, 52 semanas', S0.settings.fy27Start === '2026-08-30' && S0.settings.deviationThreshold === 10 && S0.settings.weeksPerYear === 52);
  t('Score: 5 criterios con 20 % y escala 0–5', S0.score.criteria.length === 5 && S0.score.criteria.every((c) => c.weight === 20 && c.min === 0 && c.max === 5));
  t('Ranking 50/50', S0.settings.rankWeights.score === 50 && S0.settings.rankWeights.loss === 50);
  t('12 días de diagnóstico, 60 h', S0.plan.diagDays.length === 12 && U.sum(S0.plan.diagDays, (d) => d.plannedHours) === 60);
  t('5 fases con semanas 1-3,4-5,6-7,8-10,11-12', JSON.stringify(S0.plan.phases.map((p) => [p.start, p.end])) === '[[1,3],[4,5],[6,7],[8,10],[11,12]]');
  t('Colores permanentes de máquinas', S0.machines.map((m) => m.color).join() === '#438FE3,#27B8BC,#969FE8,#C5A56A');

  out.push('Caso de comparación fiscal');
  const B = Calc.baseWeekly(12000, 52);
  t('Base semanal 230,7692', near(B, 230.7692));
  const A = Calc.rate([{ m: 1800, W: 10 }]);
  t('Ritmo FY27 180', near(A, 180));
  t('Reducción 22 %', near(Calc.reduction(B, A).pct, 22, 1e-9));
  t('Minutos evitados 507,6923', near(Calc.avoided(B, [{ m: 1800, W: 10 }]), 507.6923));
  t('Proyección anual 9.360', near(Calc.projection(A, 52), 9360));
  t('Variación −22 % (signo opuesto a reducción)', near(Calc.variation(B, A).pct, -22, 1e-9));

  out.push('Caso Score y ranking');
  t('Prioridad 0,5×75 + 0,5×90 = 82,5', near(Calc.priority(75, 90, 50, 50), 82.5));
  const crit = S0.score.criteria;
  t('Score completo 5,5,5,5,5 = 100', near(Score.compute({ c1: 5, c2: 5, c3: 5, c4: 5, c5: 5 }, crit).score, 100));
  t('Score 0,1,2,3,4 = 40', near(Score.compute({ c1: 0, c2: 1, c3: 2, c4: 3, c5: 4 }, crit).score, 40));
  const inc = Score.compute({ c1: 5, c2: 5 }, crit);
  t('Score incompleto queda pendiente (no usa cero)', inc.score === null && inc.pending.length === 3, inc);
  const crit2 = crit.map((c) => Object.assign({}, c, { weight: c.id === 'c1' ? 30 : 20 }));
  t('Pesos que no suman 100 → pendiente y advertencia', Score.compute({ c1: 5, c2: 5, c3: 5, c4: 5, c5: 5 }, crit2).invalidWeights && Score.compute({ c1: 5, c2: 5, c3: 5, c4: 5, c5: 5 }, crit2).score === null);
  t('Criterio inverso', near(Score.normalize(1, { min: 0, max: 5, dir: 'desc' }), 80));
  t('Escala normalizada 0–100', near(Score.normalize(2.5, { min: 0, max: 5, dir: 'asc' }), 50));
  const nl = Calc.normLosses([{ id: 'a', value: 200 }, { id: 'b', value: 50 }, { id: 'c', value: null }]);
  t('Pérdidas normalizadas: mayor=100, proporcional, sin dato=null', nl.a === 100 && nl.b === 25 && nl.c === null);
  const nl0 = Calc.normLosses([{ id: 'a', value: 0 }, { id: 'b', value: 0 }]);
  t('Todas las pérdidas cero → componente cero', nl0.a === 0 && nl0.b === 0);

  out.push('Clasificación múltiple');
  const sp = Calc.splitTypes(120, ['falla', 'rotura', 'ajuste']);
  t('120 min en 3 categorías → 40 c/u', sp.falla === 40 && sp.rotura === 40 && sp.ajuste === 40);
  t('Total permanece 120', U.sum(Object.values(sp)) === 120);

  out.push('Pareto');
  const par = Calc.pareto([{ id: 'p1', value: 50 }, { id: 'p2', value: 30 }, { id: 'p3', value: 20 }, { id: 'p4', value: 0 }]);
  t('Acumulados 50, 80, 100, 100', par.items.map((x) => Math.round(x.cum)).join() === '50,80,100,100', par.items.map((x) => x.cum));
  t('Grupo 80 %: primeros dos', par.items.filter((x) => x.inGroup).map((x) => x.id).join() === 'p1,p2');
  const par2 = Calc.pareto([{ id: 'a', value: 60 }, { id: 'b', value: 25 }, { id: 'c', value: 15 }]);
  t('Incluye el problema que cruza el 80 %', par2.items.filter((x) => x.inGroup).map((x) => x.id).join() === 'a,b');
  t('Pareto sin pérdidas: total 0 y sin grupo', Calc.pareto([{ id: 'a', value: 0 }]).items.every((x) => !x.inGroup));

  out.push('Períodos y ritmo combinado');
  t('Ritmo combinado (100/1 + 300/2) = 133,3333', near(Calc.rate([{ m: 100, W: 1 }, { m: 300, W: 2 }]), 133.3333));
  t('Período vacío fuera del denominador', near(Calc.rate([{ m: 100, W: 1 }, { m: null, W: 5 }]), 100));
  t('Cero explícito dentro del denominador', near(Calc.rate([{ m: 100, W: 1 }, { m: 0, W: 1 }]), 50));
  t('Sin datos → null', Calc.rate([{ m: null, W: 1 }]) === null);
  t('Semanas equivalentes: 7 días, 52 sem → 1', near(Calc.periodWeeks('2026-09-01', '2026-09-07', 52), 1));
  t('Semanas equivalentes con 48 sem. operativas', near(Calc.periodWeeks('2026-09-01', '2026-09-07', 48), 48 / 52));
  t('Intervalo inclusivo 01/09–30/09 = 30 días', U.daysInclusive('2026-09-01', '2026-09-30') === 30);
  t('Semanas operativas > 52 inválidas', Calc.periodWeeks('2026-09-01', '2026-09-07', 60) === null);

  out.push('Casos especiales');
  t('Base 0 y actual 0 → estable', Calc.reduction(0, 0).kind === 'zero' && Calc.status(0, 0, 0, 10).code === 'stable');
  const fz = Calc.status(0, 30, 0, 10);
  t('Base 0 y actual > 0 → incremento desde cero sin %', Calc.reduction(0, 30).pct === null && fz.fromZero && fz.v.abs === 30 && fz.v.pct === null);
  t('Base > 0 y actual 0 → reducción 100 %', Calc.reduction(100, 0).pct === 100);
  t('Datos faltantes → sin datos', Calc.status(null, 10, 0, 10).code === 'nodata' && Calc.reduction(100, null).pct === null);
  t('Estado: +5 % con umbral 10 → empeoró sin alerta', Calc.status(100, 105, 0, 10).code === 'worse' && !Calc.status(100, 105, 0, 10).alert);
  t('Estado: +12 % → alerta de desvío', Calc.status(100, 112, 0, 10).alert);
  t('Tolerancia de estabilidad explícita ±2 %', Calc.status(100, 101.5, 2, 10).code === 'stable');
  t('Mejoró', Calc.status(100, 80, 0, 10).code === 'better');

  out.push('Formato y validación de entradas');
  t('Vacío ≠ cero', U.parseNum('').value === null && U.parseNum('0').value === 0);
  t('Formato argentino 1.234,5', U.parseNum('1.234,5').value === 1234.5);
  t('Miles 12.000', U.parseNum('12.000').value === 12000);
  t('Rechaza negativos', !U.parseNum('-5').ok);
  t('Rechaza texto e infinitos', !U.parseNum('abc').ok && !U.parseNum('1e999').ok);
  t('Escapado HTML', U.esc('<img src=x onerror=alert(1)>') === '&lt;img src=x onerror=alert(1)&gt;');

  out.push('Escenario de datos ficticios (modelo integrado)');
  const S = P.S;
  const [mA, mB] = S.machines;
  const p1 = Entities.addProblem(mA.id, 'Prueba atasco'); p1.fy26 = 12000; p1.types = ['bloqueo'];
  const p2 = Entities.addProblem(mA.id, 'Prueba ajuste'); p2.fy26 = 5200;
  const p3 = Entities.addProblem(mB.id, 'Prueba nuevo'); p3.fy26 = 0;
  S.fy27.periods.push({ id: 'per1', name: 'P1', from: '2026-09-01', to: '2026-09-07' }, { id: 'per2', name: 'P2', from: '2026-09-08', to: '2026-09-21' }, { id: 'per3', name: 'P3', from: '2026-09-22', to: '2026-09-28' });
  S.fy27.records[p1.id] = { per1: 100, per2: 300, per3: null };
  S.fy27.records[p2.id] = { per1: 0, per2: 200, per3: 50 };
  S.fy27.records[p3.id] = { per1: 10, per2: 20 };
  const m1 = Calc.problemMetrics(p1, null);
  t('Problema: ritmo 133,3333 excluyendo período vacío', near(m1.A, 133.3333), m1.A);
  t('Problema: minutos evitados B·W − m', near(m1.avoided, 230.7692 * 3 - 400));
  const m3 = Calc.problemMetrics(p3, null);
  t('Problema nuevo con base 0: desde cero', m3.status.fromZero && m3.red.pct === null);
  const ag = Calc.aggregate([p1, p2], null);
  t('Agregado sobre períodos comunes (per1, per2)', ag.mode === 'common' && ag.common.map((x) => x.id).join() === 'per1,per2', ag.mode);
  t('Agregado: reducción sobre totales, no promedio de %', near(ag.red.pct, (ag.E - ag.M) / ag.E * 100) && near(ag.M, 600) && near(ag.E, (230.7692 + 100) * 3, 1e-3), [ag.E, ag.M]);
  t('Agregado parcial identificado', ag.partial === true);
  S.fy27.periods.push({ id: 'per4', name: 'Sup', from: '2026-09-05', to: '2026-09-10' });
  const iss = Calc.periodIssues();
  t('Detecta superposición', iss.per4.some((x) => /superpone/.test(x.msg)) && iss.per1.some((x) => /superpone/.test(x.msg)));
  t('Períodos superpuestos excluidos de agregaciones', !Calc.periods().some((p) => p.id === 'per4' || p.id === 'per1'));
  S.fy27.periods.pop();
  S.fy27.periods.push({ id: 'per5', name: 'Inv', from: '2026-10-10', to: '2026-10-01' }, { id: 'per6', name: 'Fuera', from: '2025-01-01', to: '2025-01-07' }, { id: 'per7', name: 'Mal', from: '2026-13-01', to: '2026-10-01' });
  const iss2 = Calc.periodIssues();
  t('Detecta período invertido', iss2.per5.some((x) => /invertido/.test(x.msg)));
  t('Detecta fuera de intervalo fiscal', iss2.per6.some((x) => /fiscal/.test(x.msg)));
  t('Detecta fecha inválida', iss2.per7.some((x) => /inválidas/.test(x.msg)));
  S.fy27.periods = S.fy27.periods.filter((p) => !['per5', 'per6', 'per7'].includes(p.id));

  out.push('Eventos de campo y observación');
  const la = Entities.linesOf(mA.id);
  S.events.push({ id: 'e1', date: '2026-10-05', time: '08:30', machineId: mA.id, problemId: p1.id, scope: 'maquina', lineIds: [la[0].id, la[1].id, CFG.UNK_LINE], minutes: 15, shift: 1, obs: '' });
  t('Evento simultáneo en 3 líneas cuenta 15 min una vez', U.sum(Calc.events({ machineId: mA.id }), (e) => e.minutes) === 15);
  S.events.push({ id: 'e2', date: '2026-10-05', time: '09:00', machineId: mA.id, problemId: p1.id, scope: 'linea', lineIds: [la[0].id], minutes: 7, shift: 1, obs: '' });
  t('Evento de línea no suma a minutos de máquina', U.sum(Calc.events({ machineId: mA.id }), (e) => e.minutes) === 15);
  S.sessions.push({ id: 's1', machineId: mA.id, date: '2026-10-05', shift: 1, from: '08:00', to: '10:00', hours: null, notes: '' }, { id: 's2', machineId: mA.id, date: '2026-10-05', shift: 1, from: '09:00', to: '11:00', hours: null, notes: '' });
  const ob = Calc.observation(mA.id);
  t('Sesiones superpuestas: 3 h de exposición (no 4)', near(ob.hours, 3) && near(ob.overlapHours, 1), ob);
  t('Tasa observada = 15 min / 3 h = 5 min/h', near(ob.rate, 5));
  t('Frecuencia por hora observada', near(ob.freq, 1 / 3));
  t('Sin horas observadas → tasa no calculable', Calc.observation(mB.id).rate === null);
  const wk = Calc.problemWeek(p1, U.weekStart('2026-10-05'));
  t('Semana con eventos', wk.kind === 'events' && wk.minutes === 15);
  t('Semana sin observación ≠ cero', Calc.problemWeek(p1, U.weekStart('2026-11-02')).kind === 'none');
  S.sessions.push({ id: 's3', machineId: mA.id, date: '2026-10-14', shift: 2, from: '', to: '', hours: 2, notes: '' });
  t('Semana observada sin eventos → 0', Calc.problemWeek(p1, U.weekStart('2026-10-14')).kind === 'zero');
  t('Separación oficial/campo: eventos no alteran FY27', near(Calc.problemMetrics(p1, null).A, 133.3333));

  out.push('Simulación');
  const sc = S.scenarios.list[1];
  sc.byProblem[p1.id] = 0; t('Reducción 0 % → 0 recuperados', Calc.simulate(100, 0).rec === 0);
  t('Reducción 100 % → pérdidas proyectadas 0', Calc.simulate(100, 100).after === 0);
  t('Reducción > 100 % rechazada', Calc.simulate(100, 120) === null);
  sc.byProblem[p1.id] = 50; sc.byProblem[p2.id] = 10; sc.machineMode[mA.id] = 'machine'; sc.byMachine[mA.id] = 20;
  const r = Calc.scenario(sc, [p1, p2], 'fy26');
  const ref = 12000 / 52 + 5200 / 52;
  t('Modo máquina: sin doble conteo (usa solo 20 % del total)', near(r.machines[0].rec, ref * 0.2) && near(r.rec, ref * 0.2));
  t('Simulación no modifica registros reales', p1.fy26 === 12000 && S.fy27.records[p1.id].per1 === 100);

  out.push('SPC');
  const vals = [10, 12, 11, 13, 12, 11, 10, 12, 11, 30];
  const imr = SPC.imr(vals);
  t('I-MR con 10 puntos: límites provisionales', imr.ok && /provisionales/.test(imr.status));
  t('Señal fuera de límites detectada', SPC.signals(vals, imr.cl, imr.ucl, imr.lcl).some((s) => s.i === 9));
  t('I-MR con < 8 puntos no se genera', !SPC.imr([1, 2, 3]).ok);
  t('X̄-R exige tamaño constante', !SPC.xbarR([[1, 2], [1, 2, 3]]).ok);
  t('Gráfico u calcula límites variables', SPC.uChart([2, 3, 1, 4, 2, 3, 2, 1], [2, 3, 1, 4, 2, 2, 2, 1]).ok);

  out.push('Respaldos y validación');
  const bk = JSON.stringify(Backup.build(S));
  const pr = Backup.parse(bk);
  t('Respaldo válido se restaura', pr.ok && pr.state.problems.length === S.problems.length);
  t('Respaldo corrupto rechazado', !Backup.parse('{ roto').ok);
  t('Respaldo de otra app rechazado', !Backup.parse(JSON.stringify({ app: 'otra', schema: 1, machines: [], lines: [], problems: [] })).ok);
  const bad = JSON.parse(bk); bad.data.lines[0].machineId = 'inexistente';
  t('Referencias inválidas rechazadas', !Backup.parse(JSON.stringify(bad)).ok);
  const neg = JSON.parse(bk); neg.data.problems[4].fy26 = -5;
  t('Valores negativos rechazados', !Backup.parse(JSON.stringify(neg)).ok);
  const old = JSON.parse(bk).data; delete old.scenarios; delete old.reports; delete old.settings.rankWeights; old.schema = 1; delete old.problems[0].ishikawa;
  const mg = Backup.parse(JSON.stringify(old));
  t('Migración completa campos faltantes sin perder datos', mg.ok && mg.state.scenarios.list.length === 3 && mg.state.settings.rankWeights.score === 50 && mg.state.problems[0].ishikawa && mg.state.problems.find((p) => p.title === 'Prueba atasco').fy26 === 12000);
  t('Migración preserva identificadores', mg.state.problems.map((p) => p.id).join() === S.problems.map((p) => p.id).join());
  const newer = JSON.parse(bk); newer.data.schema = 99;
  t('Esquema más nuevo rechazado', !Backup.parse(JSON.stringify(newer)).ok);
  const inj = JSON.parse(bk); inj.data.problems[4].title = '<script>window.__pwn=1</script><img src=x onerror="window.__pwn=1">';
  t('Contenido de respaldo no ejecuta código', Backup.parse(JSON.stringify(inj)).ok && !w.__pwn);

  out.push('Renombrar no rompe relaciones');
  const idA = mA.id; mA.name = 'Envasadora X';
  t('Problema sigue vinculado por id', Entities.problem(p1.id).machineId === idA && Entities.lineName(la[0].id).startsWith('Envasadora X'));

  console.log(out.join('\n'));
  console.log('\nRESULTADO unit: ' + pass + ' OK, ' + fail + ' fallidas');
  w.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
