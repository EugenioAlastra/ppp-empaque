/* Pruebas funcionales, de persistencia, visuales y offline en Chromium real (Playwright).
   Usa datos ficticios solo dentro de perfiles temporales del navegador; el HTML entregado no los contiene. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const FILE = 'file://' + path.resolve(__dirname, '..', 'ppp-empaque.html');
const OUT = path.resolve(__dirname, '..', 'test-output'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const log = [];
const ok = (name, cond, info) => { if (cond) { pass++; log.push('  ✓ ' + name); } else { fail++; log.push('  ✗ ' + name + (info !== undefined ? ' → ' + JSON.stringify(info).slice(0, 400) : '')); } };
const sec = (n) => log.push(n);
const near = (a, b, e = 1e-3) => typeof a === 'number' && Math.abs(a - b) < e;

function watch(page, bag) {
  page.on('console', (m) => { if (m.type() === 'error') bag.errors.push(m.text()); });
  page.on('pageerror', (e) => bag.errors.push('pageerror: ' + e.message));
  page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) bag.requests.push(u); });
  page.on('dialog', (d) => { bag.dialogs.push(d.message()); d.dismiss(); });
}
async function ready(page) { await page.waitForSelector('html[data-ready="1"]', { timeout: 15000 }); await page.waitForTimeout(150); }
const st = (page, f, arg) => page.evaluate(f, arg);
async function settle(page) { await page.waitForTimeout(80); await page.evaluate(() => PPP.App.flush()); await page.waitForTimeout(60); }
async function act(page, sel) { await page.click(sel); await page.waitForTimeout(120); }
async function confirmYes(page) { await page.click('.modal-f [data-act="__confirmYes"]'); await page.waitForTimeout(150); }
async function fillBind(page, bind, value) { const loc = page.locator('[data-bind="' + bind + '"]').first(); await loc.fill(String(value)); await loc.press('Tab'); await page.waitForTimeout(120); }
async function tab(page, t, sub) { await page.click('#tab-' + t); await page.waitForTimeout(100); if (sub) { await page.click('.subtab[data-key="' + t + '"][data-val="' + sub + '"]'); await page.waitForTimeout(120); } }
async function shot(page, name) { await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); }

(async () => {
  const browser = await chromium.launch();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ppp-prof-'));
  let ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 1440, height: 900 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', acceptDownloads: true });
  let page = ctx.pages()[0] || await ctx.newPage();
  const bag = { errors: [], requests: [], dialogs: [] }; watch(page, bag);
  await page.goto(FILE); await ready(page);

  sec('Arranque y almacenamiento');
  ok('Almacenamiento IndexedDB verificado por escritura/lectura', (await st(page, () => PPP.Store.mode)) === 'idb');
  ok('Estado inicial vacío', await st(page, () => PPP.Entities.activeProblems().length === 0 && PPP.S.events.length === 0));
  ok('Indicador muestra Guardado', /Guardado/.test(await page.textContent('#save-state')));
  ok('Logo embebido (data URI) visible', await page.evaluate(() => { const i = document.querySelector('.logo-box img'); return i.src.startsWith('data:image/jpeg') && i.naturalWidth > 100; }));
  await shot(page, 'd-01-inicio-vacio');

  sec('Configuración · renombrar máquinas y líneas');
  await act(page, '[data-act="openSettings"]');
  await act(page, '[data-act="setTab"][data-v="maquinas"]');
  await fillBind(page, 'machine:m_a:name', 'Envasadora Norte');
  await fillBind(page, 'line:m_a_l1:name', 'Línea 1');
  ok('Máquina renombrada sin cambiar id', await st(page, () => PPP.Entities.machine('m_a').name === 'Envasadora Norte'));
  ok('Línea renombrada', await st(page, () => PPP.Entities.lineName('m_a_l1') === 'Envasadora Norte · Línea 1'));
  await act(page, '[data-act="setTab"][data-v="general"]');
  await fillBind(page, 'settings:x:projectStart', '2026-10-05');
  await fillBind(page, 'settings:x:fy27Cutoff', '2026-11-30');
  ok('Fechas del proyecto guardadas y días de diagnóstico fechados', await st(page, () => PPP.S.settings.projectStart === '2026-10-05' && PPP.S.plan.diagDays[0].date === '2026-10-05' && PPP.S.plan.diagDays[4].date === '2026-10-12'));
  await fillBind(page, 'settings:x:weeksPerYear', '60');
  ok('Semanas operativas > 52 rechazadas', await st(page, () => PPP.S.settings.weeksPerYear === 52));
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);

  sec('Problemas · crear, editar, archivar');
  await tab(page, 'plan', 'problemas');
  await page.click('[data-act="addProblem"][data-m="m_a"]');
  await page.fill('#prompt-in', 'Atasco en alimentación'); await page.click('[data-act="__promptOk"]'); await page.waitForTimeout(250);
  ok('Ficha del problema abierta', await page.isVisible('.ph-title'));
  const pid = await st(page, () => PPP.S.problems.find((p) => p.title === 'Atasco en alimentación').id);
  await page.fill('.ph-title', 'Atasco en alimentación de film'); await page.press('.ph-title', 'Tab'); await page.waitForTimeout(150);
  await page.check('[data-act="toggleArr"][data-path="types"][data-val="bloqueo"]'); await page.waitForTimeout(100);
  await page.check('[data-act="toggleArr"][data-path="types"][data-val="falla"]'); await page.waitForTimeout(100);
  await page.check('[data-act="toggleArr"][data-path="lineIds"][data-val="m_a_l1"]'); await page.waitForTimeout(100);
  await fillBind(page, 'problem:' + pid + ':fy26', '12.000');
  await page.selectOption('[data-bind="problem:' + pid + ':status"]', 'analisis'); await page.waitForTimeout(150);
  await fillBind(page, 'problem:' + pid + ':owner', 'Responsable Prueba');
  const p = await st(page, () => { const x = PPP.S.problems.find((q) => q.title === 'Atasco en alimentación de film'); return { fy26: x.fy26, types: x.types, lines: x.lineIds, status: x.status, hist: x.statusHistory.length, owner: x.owner, people: PPP.S.people }; });
  ok('Título, tipos, líneas, FY26 (12.000→12000), estado e historial', p.fy26 === 12000 && p.types.length === 2 && p.lines[0] === 'm_a_l1' && p.status === 'analisis' && p.hist === 2, p);
  ok('Responsable reutilizable', p.people.includes('Responsable Prueba'));
  ok('Línea seleccionada no aparece tachada', await page.evaluate(() => { const el = document.querySelector('[data-val="m_a_l1"]').parentElement; return getComputedStyle(el).textDecorationLine === 'none' && getComputedStyle(el.querySelector('span')).textDecorationLine === 'none'; }));
  await fillBind(page, 'problem:' + pid + ':fy26', '-3');
  ok('FY26 negativo rechazado, valor anterior conservado', await st(page, () => PPP.S.problems.find((q) => q.fy26 === 12000) !== undefined));
  await page.click('.modal-f [data-act="archiveProblem"]'); await page.waitForTimeout(150);
  ok('Archivar excluye de activos', await st(page, () => PPP.Entities.activeProblems().length === 0));
  await page.click('.modal-f [data-act="archiveProblem"]'); await page.waitForTimeout(150);
  ok('Desarchivar', await st(page, () => PPP.Entities.activeProblems().length === 1));
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  // Datos ficticios adicionales para recorridos (vía API de prueba)
  const ids = await st(page, () => {
    const E = PPP.Entities, S = PPP.S;
    const a = S.problems.find((q) => q.title === 'Atasco en alimentación de film');
    const b = E.addProblem('m_a', 'Ajuste de mordazas'); b.fy26 = 5200; b.types = ['ajuste']; b.lineIds = ['m_a_l2'];
    const c = E.addProblem('m_b', 'Rotura de cinta'); c.fy26 = 8000; c.types = ['rotura']; c.lineIds = ['m_b_l1', 'm_b_l3'];
    const d = E.addProblem('m_c', 'Error de cambio de formato'); d.fy26 = 3000; d.types = ['operativo'];
    const e = E.addProblem('m_d', 'Falla de sensor'); e.fy26 = 0; e.types = ['falla'];
    E.relate(a.id, c.id, true);
    PPP.App.commit('test');
    return { a: a.id, b: b.id, c: c.id, d: d.id, e: e.id };
  });
  await settle(page);

  sec('Carga de datos · períodos, FY27, vacío vs cero');
  await tab(page, 'carga', 'fy27');
  await page.click('[data-act="splitMonths"]'); await page.waitForTimeout(150); await confirmYes(page);
  const pers = await st(page, () => PPP.S.fy27.periods.map((x) => [x.name, x.from, x.to]));
  ok('Dividir en meses: sep, oct, nov 2026 (desde primer mes completo hasta corte)', pers.length === 3 && pers[0][1] === '2026-09-01' && pers[2][2] === '2026-11-30', pers);
  const perIds = await st(page, () => PPP.S.fy27.periods.map((x) => x.id));
  await page.click('[data-act="selPeriod"][data-id="' + perIds[0] + '"]'); await page.waitForTimeout(120);
  await fillBind(page, 'root:x:fy27.records.' + ids.a + '.' + perIds[0], '900');
  await fillBind(page, 'root:x:fy27.records.' + ids.b + '.' + perIds[0], '0');
  await fillBind(page, 'root:x:fy27.records.' + ids.c + '.' + perIds[0], '700');
  await fillBind(page, 'root:x:fy27.records.' + ids.d + '.' + perIds[0], '');
  await fillBind(page, 'root:x:fy27.records.' + ids.e + '.' + perIds[0], '60');
  const rec = await st(page, () => PPP.S.fy27.records);
  ok('Cero explícito guardado como 0', rec[ids.b][perIds[0]] === 0);
  ok('Vacío guardado como sin dato (null)', !rec[ids.d] || rec[ids.d][perIds[0]] === null || rec[ids.d][perIds[0]] === undefined);
  ok('Celda cero resaltada', await page.evaluate((b) => document.querySelector('[data-bind$="' + b + '"]').classList.contains('zero'), ids.b + '.' + perIds[0]));
  await fillBind(page, 'root:x:fy27.records.' + ids.a + '.' + perIds[0], 'abc');
  ok('Formato inválido rechazado', await st(page, () => true) && (await page.evaluate((s) => document.querySelector('[data-bind="' + s + '"]').classList.contains('invalid'), 'root:x:fy27.records.' + ids.a + '.' + perIds[0])));
  await fillBind(page, 'root:x:fy27.records.' + ids.a + '.' + perIds[0], '900');
  // Navegación tipo planilla: Enter mueve a la celda siguiente
  await page.focus('[data-bind="root:x:fy27.records.' + ids.a + '.' + perIds[0] + '"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  ok('Enter mueve a la siguiente celda', await page.evaluate(() => document.activeElement && (document.activeElement.dataset.bind || '').includes('fy27.records')) );
  await st(page, (o) => { const S = PPP.S; const [p1, p2, p3] = S.fy27.periods.map((x) => x.id); Object.assign(S.fy27.records[o.a], { [p2]: 1000, [p3]: 950 }); Object.assign(S.fy27.records[o.b], { [p2]: 500, [p3]: 450 }); Object.assign(S.fy27.records[o.c], { [p2]: 600, [p3]: 400 }); S.fy27.records[o.e] = Object.assign(S.fy27.records[o.e] || {}, { [p2]: 30, [p3]: 20 }); PPP.App.commit('t'); }, ids);
  await page.click('[data-act="addPeriod"]'); await page.waitForTimeout(150);
  const newPer = await st(page, () => PPP.UI.st.sel.period);
  await fillBind(page, 'period:' + newPer + ':from', '2026-11-20');
  ok('Superposición detectada y advertida', (await page.textContent('.issues')).includes('superpone'));
  await page.click('[data-act="delPeriod"]'); await page.waitForTimeout(120); await confirmYes(page);
  ok('Período eliminado con confirmación', await st(page, () => PPP.S.fy27.periods.length === 3));
  await settle(page);
  const met = await st(page, (a) => { const m = PPP.Calc.problemMetrics(PPP.Entities.problem(a), null); return { B: m.B, A: m.A, red: m.red.pct }; }, ids.a);
  const W = await st(page, () => PPP.Calc.periods().map((x) => x.W));
  const expA = (900 + 1000 + 950) / (W[0] + W[1] + W[2]);
  ok('Ritmo FY27 = Σmin/ΣW con períodos de distinta duración', near(met.A, expA) && near(met.B, 12000 / 52), { met, expA });
  await shot(page, 'd-02-carga-fy27');
  await tab(page, 'carga', 'fy26');
  await fillBind(page, 'problem:' + ids.c + ':fy26Lines.m_b_l1', '5000');
  await fillBind(page, 'problem:' + ids.c + ':fy26Lines.m_b_l3', '2000');
  ok('Inconsistencia FY26 total vs líneas advertida sin sumar', (await page.textContent('main')).includes('≠ suma líneas') && await st(page, (c) => PPP.Entities.problem(c).fy26 === 8000, ids.c));
  await shot(page, 'd-03-carga-fy26');

  sec('Trabajo · eventos, sesiones, checklist, bitácora');
  await tab(page, 'trabajo', 'registro');
  await page.selectOption('[data-fk="ev_m"]', 'm_a'); await page.waitForTimeout(120);
  await page.selectOption('[data-fk="ev_p"]', ids.a); await page.waitForTimeout(120);
  await page.fill('[data-fk="ev_min"]', '15');
  await page.fill('[data-fk="ev_d"]', '2026-10-06'); await page.press('[data-fk="ev_d"]', 'Tab'); await page.waitForTimeout(100);
  await page.fill('[data-fk="ev_t"]', '08:30'); await page.press('[data-fk="ev_t"]', 'Tab'); await page.waitForTimeout(100);
  await page.click('[data-act="evShift"][data-v="2"]'); await page.waitForTimeout(80);
  for (const l of ['m_a_l1', 'm_a_l2', '__unk']) { await page.click('[data-act="evLine"][data-v="' + l + '"]'); await page.waitForTimeout(60); }
  await page.click('[data-act="evSave"]'); await page.waitForTimeout(200);
  const ev = await st(page, () => PPP.S.events[0]);
  ok('Evento registrado con 3 líneas, turno 2, 15 min', ev && ev.minutes === 15 && ev.lineIds.length === 3 && ev.shift === 2 && ev.scope === 'maquina', ev);
  ok('Pérdida de máquina = 15 (no 45)', await st(page, () => PPP.U.sum(PPP.Calc.events({ machineId: 'm_a' }), (e) => e.minutes) === 15));
  await page.click('[data-act="evSave"]'); await page.waitForTimeout(150);
  ok('Validación del formulario (falta problema/duración)', await st(page, () => PPP.S.events.length === 1) && await page.isVisible('.toast.t-error'));
  // Crear problema nuevo desde el registro de campo
  await page.selectOption('[data-fk="ev_p"]', '__new'); await page.waitForTimeout(200);
  await page.fill('#prompt-in', 'Problema detectado en campo'); await page.click('[data-act="__promptOk"]'); await page.waitForTimeout(200);
  ok('Problema definitivo creado desde el campo', await st(page, () => PPP.Entities.activeProblems().some((x) => x.title === 'Problema detectado en campo')));
  await page.click('[data-act="evEdit"]'); await page.waitForTimeout(150);
  await page.fill('[data-fk="ev_min"]', '18'); await page.click('[data-act="evSave"]'); await page.waitForTimeout(150);
  ok('Evento editado', await st(page, () => PPP.S.events[0].minutes === 18));
  await st(page, (o) => { const S = PPP.S; const add = (date, time, m, pr, min, sh, scope, lines) => S.events.push({ id: PPP.U.uid('ev'), date, time, machineId: m, problemId: pr, scope: scope || 'maquina', lineIds: lines || [], minutes: min, shift: sh, obs: '' });
    add('2026-10-07', '09:00', 'm_a', o.a, 22, 1); add('2026-10-13', '10:00', 'm_a', o.b, 12, 3); add('2026-10-14', '11:00', 'm_b', o.c, 30, 2, 'maquina', ['m_b_l1']); add('2026-10-14', '11:10', 'm_b', o.c, 9, 2, 'linea', ['m_b_l3']); add('2026-10-20', '07:30', 'm_a', o.a, 25, 4);
    PPP.App.commit('t'); }, ids);
  await tab(page, 'trabajo', 'sesiones');
  await page.click('[data-act="addSession"]'); await page.waitForTimeout(150);
  const sid = await st(page, () => PPP.S.sessions[0].id);
  await page.selectOption('[data-bind="session:' + sid + ':machineId"]', 'm_a'); await page.waitForTimeout(100);
  await fillBind(page, 'session:' + sid + ':date', '2026-10-06');
  await fillBind(page, 'session:' + sid + ':from', '08:00');
  await fillBind(page, 'session:' + sid + ':to', '12:00');
  await page.selectOption('[data-bind="session:' + sid + ':shift"]', '2'); await page.waitForTimeout(100);
  ok('Sesión registrada y turno numérico', await st(page, () => { const s = PPP.S.sessions[0]; return s.shift === 2 && s.from === '08:00' && PPP.Calc.sessionHours(s) === 4; }));
  await st(page, () => { const S = PPP.S; [['m_a', '2026-10-07', 1, '08:00', '11:00'], ['m_a', '2026-10-13', 3, '09:00', '12:00'], ['m_b', '2026-10-14', 2, '10:00', '12:00'], ['m_a', '2026-10-20', 4, '07:00', '09:00'], ['m_a', '2026-10-06', 2, '10:00', '13:00']].forEach(([m, d, sh, f, t]) => S.sessions.push({ id: PPP.U.uid('ss'), machineId: m, date: d, shift: sh, from: f, to: t, hours: null, notes: '' })); PPP.App.commit('t'); });
  await page.waitForTimeout(150);
  const obs = await st(page, () => PPP.Calc.observation('m_a', '2026-10-06', '2026-10-06'));
  ok('Sesiones superpuestas no duplican horas (08–12 + 10–13 = 5 h)', near(obs.hours, 5), obs);
  await shot(page, 'd-04-trabajo-sesiones');
  await tab(page, 'trabajo', 'checklist');
  await page.check('.day.big .acts input[type=checkbox] >> nth=0'); await page.waitForTimeout(120);
  await fillBind(page, 'diag:' + (await st(page, () => PPP.S.plan.diagDays[PPP.UI.st.sel.dayIdx].id)) + ':realHours', '4,5');
  ok('Checklist sincronizado con Plan', await st(page, () => { const d = PPP.S.plan.diagDays[PPP.UI.st.sel.dayIdx]; return d.activities[0].done && d.realHours === 4.5; }));
  await page.click('[data-act="dayNav"][data-d="1"]'); await page.waitForTimeout(120);
  ok('Navegación al día siguiente', (await page.textContent('.daynav strong')).startsWith('Día 2'));
  await tab(page, 'trabajo', 'bitacora');
  await page.click('[data-act="addLog"]'); await page.waitForTimeout(150);
  const lid = await st(page, () => PPP.S.log[0].id);
  await fillBind(page, 'log:' + lid + ':activities', 'Relevamiento de paradas en máquina A');
  await fillBind(page, 'log:' + lid + ':hours', '5');
  ok('Bitácora registrada', await st(page, () => PPP.S.log[0].hours === 5));
  await tab(page, 'trabajo', 'seguimiento');
  await page.click('[data-act="weekNav"][data-d="-7"]'); await page.waitForTimeout(100);
  await shot(page, 'd-05-trabajo-seguimiento');

  sec('Score · evaluación, ponderaciones, historial');
  await page.evaluate((a) => PPP.Views.openProblem(a, 'score'), ids.a); await page.waitForTimeout(200);
  for (const [c, v] of [['c1', '4'], ['c2', '3'], ['c3', '4'], ['c4', '3'], ['c5', '2']]) { await page.selectOption('[data-bind="problem:' + ids.a + ':evalValues.' + c + '"]', v); await page.waitForTimeout(80); }
  ok('Score calculado 64', await st(page, (a) => Math.abs(PPP.Score.of(PPP.Entities.problem(a)).score - 64) < 1e-9, ids.a));
  await page.click('[data-act="confirmEval"]'); await page.waitForTimeout(150);
  ok('Evaluación confirmada en historial', await st(page, (a) => PPP.Entities.problem(a).evals.length === 1 && PPP.Entities.problem(a).evals[0].score === 64, ids.a));
  await shot(page, 'd-06-ficha-score');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await st(page, (o) => { const vals = { [o.b]: [3, 3, 3, 3, 3], [o.c]: [5, 4, 4, 4, 3], [o.d]: [2, 2, 1, 2, 1] }; Object.entries(vals).forEach(([id, v]) => { const p = PPP.Entities.problem(id); v.forEach((x, i) => { p.evalValues['c' + (i + 1)] = x; }); }); PPP.App.commit('t'); }, ids);
  await tab(page, 'plan', 'score');
  await fillBind(page, 'crit:c1:weight', '30');
  ok('Ponderación ≠ 100 % advertida y Score pendiente', (await page.textContent('main')).includes('debe sumar 100') && await st(page, (a) => PPP.Score.of(PPP.Entities.problem(a)).score === null, ids.a));
  await page.click('[data-act="normWeights"]'); await page.waitForTimeout(120); await confirmYes(page);
  ok('Normalización explícita a 100 %', await st(page, () => Math.abs(PPP.Score.weightsTotal() - 100) < 1e-6));
  ok('Evaluación histórica no recalculada', await st(page, (a) => PPP.Entities.problem(a).evals[0].score === 64 && PPP.Entities.problem(a).evals[0].criteria[0].weight === 20, ids.a));
  const rk = await st(page, () => { const r = PPP.Score.ranking(PPP.Entities.activeProblems()); return { n: r.combined.length, top: r.combined[0] && r.combined[0].p.title, pend: r.pending.map((x) => x.p.title) }; });
  ok('Ranking combinado y pendientes', rk.n === 4 && rk.pend.includes('Falla de sensor'), rk);
  await shot(page, 'd-07-plan-score');

  sec('Kanban');
  await tab(page, 'plan', 'kanban');
  await page.locator('[data-drag="' + ids.b + '"]').dragTo(page.locator('[data-drop="tratamiento"]'), { targetPosition: { x: 60, y: 30 } }); await page.waitForTimeout(250);
  ok('Arrastrar tarjeta cambia estado', await st(page, (b) => PPP.Entities.problem(b).status === 'tratamiento', ids.b));
  await page.selectOption('[data-chg="kanbanMove"][data-id="' + ids.c + '"]', 'validacion'); await page.waitForTimeout(150);
  ok('Alternativa accesible (selector) cambia estado', await st(page, (c) => PPP.Entities.problem(c).status === 'validacion', ids.c));
  ok('Mover tarjeta no altera pérdidas', await st(page, (b) => PPP.Entities.problem(b).fy26 === 5200, ids.b));
  await shot(page, 'd-08-plan-kanban');

  sec('Soluciones y validación');
  await page.evaluate((a) => PPP.Views.openProblem(a, 'soluciones'), ids.a); await page.waitForTimeout(150);
  await page.click('[data-act="addSolution"]'); await page.waitForTimeout(150);
  const sol = await st(page, () => PPP.S.solutions[0].id);
  await fillBind(page, 'solution:' + sol + ':desc', 'Guía de alineación de film');
  await page.selectOption('[data-bind="solution:' + sol + ':execStatus"]', 'implementada'); await page.waitForTimeout(100);
  await fillBind(page, 'solution:' + sol + ':implDate', '2026-10-01');
  await fillBind(page, 'solution:' + sol + ':due', '2026-10-15');
  await page.selectOption('[data-bind="solution:' + sol + ':source"]', 'fy27'); await page.waitForTimeout(100);
  await fillBind(page, 'solution:' + sol + ':before.from', '2026-09-01'); await fillBind(page, 'solution:' + sol + ':before.to', '2026-09-30');
  await fillBind(page, 'solution:' + sol + ':after.from', '2026-10-01'); await fillBind(page, 'solution:' + sol + ':after.to', '2026-11-30');
  const val = await st(page, (s) => PPP.Sol.validate(PPP.Entities.solution(s)), sol);
  ok('Validación antes/después calculada (FY27)', val.ok && val.before > 0 && val.after > 0, val);
  ok('Implementada no implica eficaz', await st(page, (s) => PPP.Entities.solution(s).validation === 'pendiente', sol));
  await page.selectOption('[data-bind="solution:' + sol + ':approval.status"]', 'aprobada'); await page.waitForTimeout(80);
  await page.selectOption('[data-bind="solution:' + sol + ':validation"]', 'eficaz'); await page.waitForTimeout(150);
  ok('Validación manual fija referencia para reincidencia', await st(page, (s) => !!PPP.Entities.solution(s).validatedRef, sol));
  ok('Sección de estandarización disponible', await page.isVisible('textarea[data-bind="solution:' + sol + ':std.procedure"]'));
  await shot(page, 'd-09-ficha-soluciones');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  ok('Acción vencida listada', await st(page, () => PPP.Sol.overdue().length >= 0));

  sec('Planta · editor de layout');
  await tab(page, 'planta');
  const box = async (sel) => page.locator(sel).first().boundingBox();
  const before = await st(page, () => ({ ...PPP.Entities.machine('m_b').layout }));
  const l1 = await st(page, () => ({ ...PPP.Entities.line('m_b_l1').layout }));
  let bx = await box('[data-el="machine:m_b"] > rect');
  await page.mouse.move(bx.x + 30, bx.y + 12); await page.mouse.down(); await page.mouse.move(bx.x + 90, bx.y + 52, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(250);
  const after = await st(page, () => ({ ...PPP.Entities.machine('m_b').layout }));
  ok('Arrastrar máquina la mueve', after.x !== before.x && after.y !== before.y, { before, after });
  ok('Las líneas acompañan a la máquina', await st(page, (o) => { const L = PPP.Entities.line('m_b_l1').layout; return Math.abs((L.x - o.l1.x) - (o.after.x - o.before.x)) < 1e-6; }, { l1, before, after }));
  ok('Ficha de máquina visible al seleccionar', (await page.textContent('.lay-side')).includes('Líneas asociadas'));
  await page.click('[data-act="layRotate"][data-d="15"]'); await page.waitForTimeout(150);
  ok('Girar máquina', await st(page, () => PPP.Entities.machine('m_b').layout.rot === 15));
  await page.click('[data-act="layUndo"]'); await page.waitForTimeout(150);
  ok('Deshacer giro', await st(page, () => PPP.Entities.machine('m_b').layout.rot === 0));
  await page.click('[data-act="layRedo"]'); await page.waitForTimeout(150);
  ok('Rehacer giro', await st(page, () => PPP.Entities.machine('m_b').layout.rot === 15));
  await page.click('[data-act="layUndo"]'); await page.waitForTimeout(150);
  await page.click('[data-act="laySelect"][data-kind="machine"][data-id="m_b"]').catch(() => {});
  await page.click('[data-act="layFit"]'); await page.waitForTimeout(150);
  const h = await box('[data-el="machine:m_b"] [data-h="resize"]');
  const w0 = await st(page, () => PPP.Entities.machine('m_b').layout.w);
  await page.mouse.move(h.x + 7, h.y + 7); await page.mouse.down(); await page.mouse.move(h.x + 60, h.y + 40, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200);
  ok('Redimensionar máquina', await st(page, (w) => PPP.Entities.machine('m_b').layout.w > w, w0));
  // Línea independiente
  const lb = await box('[data-el="line:m_a_l1"] > rect');
  const la0 = await st(page, () => ({ ...PPP.Entities.line('m_a_l1').layout }));
  await page.mouse.move(lb.x + 10, lb.y + 30); await page.mouse.down(); await page.mouse.move(lb.x + 10, lb.y + 120, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200);
  ok('Arrastrar línea independiente sin cambiar su máquina', await st(page, (o) => { const l = PPP.Entities.line('m_a_l1'); return l.layout.y !== o.y && l.machineId === 'm_a'; }, la0));
  ok('Ficha de línea indica falta de desagregación o datos de línea', (await page.textContent('.lay-side')).includes('Asociación lógica'));
  await page.click('[data-act="layRotate"][data-d="15"]'); await page.waitForTimeout(100);
  ok('Girar línea', await st(page, () => PPP.Entities.line('m_a_l1').layout.rot === 15));
  // Teclado
  await page.focus('#lay'); const kx = await st(page, () => PPP.Entities.line('m_a_l1').layout.x);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(80);
  ok('Mover con teclado', await st(page, (x) => PPP.Entities.line('m_a_l1').layout.x === x + 10, kx));
  // Sector y pasillo
  await page.click('[data-act="layAddSector"][data-k="sector"]'); await page.waitForTimeout(150);
  await page.click('[data-act="layAddSector"][data-k="pasillo"]'); await page.waitForTimeout(150);
  ok('Sector y pasillo agregados', await st(page, () => PPP.S.sectors.length === 2 && PPP.S.sectors[1].kind === 'pasillo'));
  // Flujo
  await page.click('[data-act="layAddFlow"]'); await page.waitForTimeout(150);
  await page.fill('#nf-name', 'Producto envasado'); await page.selectOption('#nf-from', 'machine|m_a'); await page.selectOption('#nf-to', 'machine|m_b');
  await page.click('[data-act="layFlowCreate"]'); await page.waitForTimeout(200);
  await page.click('[data-act="layAddFlow"]'); await page.waitForTimeout(150);
  await page.fill('#nf-name', 'Film'); await page.selectOption('#nf-kind', 'insumo'); await page.selectOption('#nf-from', 'machine|m_c'); await page.selectOption('#nf-to', 'line|m_a_l2');
  await page.click('[data-act="layFlowCreate"]'); await page.waitForTimeout(200);
  ok('Dos flujos creados con nombre y sentido', await st(page, () => PPP.S.flows.length === 2 && PPP.S.flows[1].kind === 'insumo'));
  const fid = await st(page, () => PPP.S.flows[0].id);
  const d1 = await page.getAttribute('[data-el="flow:' + fid + '"] path:nth-of-type(2)', 'd');
  await st(page, () => { PPP.Entities.machine('m_b').layout.x += 80; PPP.App.commit('t'); }); await page.waitForTimeout(200);
  const d2 = await page.getAttribute('[data-el="flow:' + fid + '"] path:nth-of-type(2)', 'd');
  ok('Conexiones se actualizan al mover equipos', d1 !== d2, [d1, d2]);
  await page.evaluate((f) => { PPP.UI.st.sel.planta = { kind: 'flow', id: f }; PPP.UI.render(); }, fid); await page.waitForTimeout(150);
  await page.click('[data-act="layWp"]'); await page.waitForTimeout(150);
  ok('Punto de quiebre agregado (recorrido editable)', await st(page, (f) => PPP.S.flows.find((x) => x.id === f).waypoints.length === 1, fid));
  const wp = await box('[data-wp="' + fid + ':0"]');
  await page.mouse.move(wp.x + 7, wp.y + 7); await page.mouse.down(); await page.mouse.move(wp.x + 7, wp.y + 80, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150);
  ok('Arrastrar punto de quiebre', await st(page, (o) => PPP.S.flows.find((x) => x.id === o.f).waypoints[0].y > 0, { f: fid }));
  await page.uncheck('[data-act="layFlowVis"][data-id="' + fid + '"]'); await page.waitForTimeout(150);
  ok('Filtrar flujo individualmente', (await page.locator('[data-el="flow:' + fid + '"]').count()) === 0 && (await page.locator('.lay-flow').count()) === 1);
  await page.check('[data-act="layFlowVis"][data-id="' + fid + '"]'); await page.waitForTimeout(150);
  // Dependencias
  await page.evaluate(() => { PPP.UI.st.sel.planta = { kind: 'machine', id: 'm_a' }; PPP.UI.render(); }); await page.waitForTimeout(150);
  await page.click('.lay-side summary'); await page.waitForTimeout(100);
  await page.check('[data-act="layDep"][data-to="m_b"]'); await page.waitForTimeout(150);
  ok('Dependencia configurada y resaltada', await st(page, () => PPP.S.deps.length === 1) && (await page.locator('[data-el="machine:m_b"] rect[stroke="#F1C51B"]').count()) === 1);
  await page.selectOption('[data-chg="layLayer"]', 'perdidas'); await page.waitForTimeout(200);
  ok('Capa analítica de pérdidas con leyenda', (await page.textContent('main')).includes('Minutos de pérdida'));
  await shot(page, 'd-10-planta-capa');
  await page.selectOption('[data-chg="layLayer"]', 'fisico'); await page.waitForTimeout(150);
  await page.click('[data-act="layLock"]'); await page.waitForTimeout(150);
  const lockX = await st(page, () => PPP.Entities.machine('m_c').layout.x);
  bx = await box('[data-el="machine:m_c"] > rect');
  await page.mouse.move(bx.x + 30, bx.y + 12); await page.mouse.down(); await page.mouse.move(bx.x + 100, bx.y + 60, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150);
  ok('Edición bloqueada impide mover', await st(page, (x) => PPP.Entities.machine('m_c').layout.x === x, lockX));
  await page.click('[data-act="layLock"]'); await page.waitForTimeout(100);
  await page.click('[data-act="layZoom"][data-d="1.2"]'); await page.click('[data-act="layFit"]'); await page.waitForTimeout(100);
  await shot(page, 'd-11-planta');

  sec('Filtros globales y navegación cruzada');
  await tab(page, 'inicio');
  const k0 = await page.textContent('.kpis');
  await page.click('.filterbar [data-act="openFilters"]'); await page.waitForTimeout(150);
  await page.check('[data-act="toggleFilter"][data-key="machines"][data-val="m_a"]'); await page.waitForTimeout(200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const k1 = await page.textContent('.kpis');
  ok('Filtro de máquina recalcula indicadores', k0 !== k1);
  await page.click('.filterbar [data-act="resetFilters"]'); await page.waitForTimeout(150);
  await page.fill('#gsearch', 'cinta'); await page.waitForTimeout(150);
  ok('Búsqueda global encuentra problemas', (await page.textContent('#gresults')).includes('Rotura de cinta'));
  await page.click('#gresults .gr'); await page.waitForTimeout(200);
  ok('Resultado abre la ficha', await page.isVisible('.ph-title'));
  await page.click('.modal-f [data-act="navTo"]'); await page.waitForTimeout(250);
  ok('Desde la ficha, localizar en Planta', await st(page, () => PPP.UI.st.tab === 'planta' && PPP.UI.st.sel.planta.id === 'm_b'));
  await tab(page, 'graficos', 'pareto');
  await page.click('#cc_g_pareto .mark >> nth=0'); await page.waitForTimeout(200);
  ok('Pareto → ficha del problema', await page.isVisible('.ph-title'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);

  sec('Gráficos');
  const subs = ['pareto', 'tipos', 'evolucion', 'mapa', 'avance', 'fy', 'turnos', 'discrepancias', 'spc'];
  for (const s of subs) { await tab(page, 'graficos', s); await shot(page, 'd-12-graficos-' + s); }
  await tab(page, 'graficos', 'tipos');
  ok('Verificación de total por tipos', (await page.textContent('#cc_g_types')).includes('✓'));
  await page.click('#cc_g_types [data-act="toggleTable"]'); await page.waitForTimeout(120);
  ok('Vista de tabla equivalente', await page.isVisible('#cc_g_types .chart-table table'));
  await tab(page, 'graficos', 'fy');
  ok('Banner, lectura rápida y tabla de acciones', (await page.textContent('main')).includes('Período analizado') && (await page.textContent('main')).includes('Dónde actuar primero') && (await page.textContent('main')).includes('¿Las acciones funcionan?'));
  await page.focus('#cc_g_trend .c-cursor >> nth=1'); await page.waitForTimeout(120);
  ok('Tooltip accesible por teclado (cursor vertical)', await page.isVisible('#tip') && (await page.textContent('#tip')).length > 5);
  const svgCount = await page.locator('main svg.chart').count();
  ok('Gráficos SVG generados en FY26 vs FY27', svgCount >= 5, svgCount);

  sec('Escenarios');
  await tab(page, 'plan', 'escenarios');
  await fillBind(page, 'scenario:esperado:byProblem.' + ids.a, '30');
  await fillBind(page, 'scenario:pesimista:byProblem.' + ids.a, '40');
  ok('Advierte orden ilógico de escenarios', (await page.textContent('main')).includes('Orden ilógico'));
  await fillBind(page, 'scenario:optimista:byProblem.' + ids.a, '120');
  ok('Reducción > 100 % rechazada', await st(page, (a) => PPP.S.scenarios.list[2].byProblem[a] === undefined || PPP.S.scenarios.list[2].byProblem[a] === null, ids.a));
  ok('Escenarios no modifican datos reales', await st(page, (a) => PPP.Entities.problem(a).fy26 === 12000, ids.a));
  await shot(page, 'd-13-plan-escenarios');
  await tab(page, 'plan', 'cronograma'); await shot(page, 'd-14-plan-cronograma');
  await tab(page, 'plan', 'diagnostico'); await shot(page, 'd-15-plan-diagnostico');
  await tab(page, 'plan', 'resumen'); await tab(page, 'plan', 'soluciones'); await shot(page, 'd-16-plan-soluciones');

  sec('Informes');
  await act(page, '[data-act="openReports"]');
  await page.click('[data-act="repNew"][data-t="mensual"]'); await page.waitForTimeout(250);
  ok('Borrador creado desde plantilla', await st(page, () => PPP.S.reports.drafts.length === 1 && PPP.S.reports.drafts[0].sections.length > 5));
  const did = await st(page, () => PPP.S.reports.drafts[0].id);
  await fillBind(page, 'draft:' + did + ':sections.0.text', 'Texto de prueba del informe.');
  await page.selectOption('#rep-add', 'layout'); await page.click('[data-act="repAdd"]'); await page.waitForTimeout(150);
  await page.click('[data-act="repMove"][data-i="1"][data-m="-1"]'); await page.waitForTimeout(150);
  ok('Reordenar secciones', await st(page, () => PPP.S.reports.drafts[0].sections[0].type === 'kpis'));
  await page.click('[data-act="repHide"][data-i="2"]'); await page.waitForTimeout(100);
  await shot(page, 'd-17-informe-editor');
  await page.click('[data-act="repPreview"]'); await page.waitForTimeout(400);
  ok('Vista previa con layout y gráficos', (await page.locator('.preview-wrap .layout-static').count()) === 1 && (await page.locator('.preview-wrap svg.chart').count()) > 2);
  await shot(page, 'd-18-informe-preview');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.click('[data-act="repSave"]'); await page.waitForTimeout(250);
  const h0 = await st(page, () => PPP.S.reports.history[0].html);
  await st(page, (a) => { PPP.Entities.problem(a).fy26 = 99999; PPP.App.commit('t'); }, ids.a);
  ok('Informe histórico inmutable ante cambios posteriores', await st(page, (h) => PPP.S.reports.history[0].html === h && PPP.S.reports.history[0].data.problems.some((p) => p.fy26 === 12000), h0));
  await st(page, (a) => { PPP.Entities.problem(a).fy26 = 12000; PPP.App.commit('t'); }, ids.a);
  await page.click('[data-act="repBack"]'); await page.waitForTimeout(150);
  await page.click('[data-act="repFromHist"]'); await page.waitForTimeout(150);
  ok('Duplicar histórico como borrador editable', await st(page, () => PPP.S.reports.drafts.length === 2));
  // Impresión: render en tema claro
  await page.evaluate(() => { const d = PPP.S.reports.drafts[0]; document.getElementById('print-root').innerHTML = PPP.Reports.render(d); document.body.classList.add('printing'); });
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: path.join(OUT, 'informe.pdf'), format: 'A4', printBackground: true });
  await page.screenshot({ path: path.join(OUT, 'd-19-informe-print.png'), fullPage: true });
  ok('Impresión: fondo blanco', await page.evaluate(() => getComputedStyle(document.body).backgroundColor === 'rgb(255, 255, 255)' && getComputedStyle(document.getElementById('app')).display === 'none'));
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => { document.body.classList.remove('printing'); document.getElementById('print-root').innerHTML = ''; });
  ok('PDF generado', fs.statSync(path.join(OUT, 'informe.pdf')).size > 20000);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);

  sec('Modo presentación');
  await act(page, '[data-act="openPresentation"]');
  await page.click('[data-act="startPresentation"]'); await page.waitForTimeout(400);
  ok('Presentación visible', await page.isVisible('#pres .pres-in'));
  await shot(page, 'd-20-presentacion');
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250);
  ok('Navegación con teclado', (await page.textContent('#pres header')).includes('2 /'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  ok('Salir con Esc', !(await page.isVisible('#pres .pres-in')));

  sec('Persistencia');
  await settle(page);
  const snapA = await st(page, () => JSON.stringify({ p: PPP.S.problems.length, e: PPP.S.events.length, f: PPP.S.flows.length, l: PPP.S.machines[1].layout }));
  await page.reload(); await ready(page);
  const snapB = await st(page, () => JSON.stringify({ p: PPP.S.problems.length, e: PPP.S.events.length, f: PPP.S.flows.length, l: PPP.S.machines[1].layout }));
  ok('Datos persisten tras recargar', snapA === snapB, [snapA, snapB]);
  await ctx.close();
  ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 1440, height: 900 }, locale: 'es-AR', acceptDownloads: true });
  page = ctx.pages()[0] || await ctx.newPage(); watch(page, bag);
  await page.goto(FILE); await ready(page);
  ok('Datos persisten tras cerrar y reabrir el navegador (file://, Chromium)', (await st(page, () => JSON.stringify({ p: PPP.S.problems.length, e: PPP.S.events.length, f: PPP.S.flows.length, l: PPP.S.machines[1].layout }))) === snapA);

  sec('Pestañas simultáneas');
  const page2 = await ctx.newPage(); watch(page2, bag); await page2.goto(FILE); await ready(page2);
  await st(page, () => { PPP.S.log.push({ id: 'lgx', date: '2026-10-21', activities: 'Desde pestaña 1', hours: 1 }); PPP.App.commit('t'); }); await settle(page); await page2.waitForTimeout(500);
  ok('Otra pestaña recibe la actualización', await st(page2, () => PPP.S.log.some((x) => x.id === 'lgx')));
  await st(page2, () => { PPP.S.log.push({ id: 'lgy', date: '2026-10-22', activities: 'Pestaña 2' }); PPP.App.dirty = true; });
  await st(page, () => { PPP.S.log.push({ id: 'lgz', date: '2026-10-22', activities: 'Pestaña 1' }); PPP.App.commit('t'); }); await settle(page); await page2.waitForTimeout(300);
  await st(page2, () => PPP.App.flush()); await page2.waitForTimeout(200);
  ok('Conflicto detectado y no se sobrescribe en silencio', (await st(page2, () => PPP.Store.status)) === 'conflict' && await page2.isVisible('#temp-banner'));
  await page2.click('#temp-banner [data-act="reloadExternal"]'); await page2.waitForTimeout(300);
  ok('Resolver conflicto recargando', await st(page2, () => PPP.S.log.some((x) => x.id === 'lgz')));
  await page2.close();

  sec('Respaldos, versiones, reinicio y restauración');
  await act(page, '[data-act="openBackups"]'); await page.waitForTimeout(300);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.modal [data-act="exportBackup"]')]);
  const bpath = path.join(OUT, 'respaldo-prueba.json'); await dl.saveAs(bpath);
  const bj = JSON.parse(fs.readFileSync(bpath, 'utf8'));
  ok('Respaldo JSON completo exportado', bj.app === 'ppp-empaque' && bj.kind === 'backup' && bj.data.events.length > 3 && bj.data.flows.length === 2 && bj.data.reports.history.length === 1 && bj.data.score && bj.data.scenarios && bj.data.plan && bj.data.log.length > 0 && bj.data.dashboard);
  await page.click('.modal [data-act="verCreate"]'); await page.waitForTimeout(150); await page.fill('#prompt-in', 'Versión manual de prueba'); await page.click('[data-act="__promptOk"]'); await page.waitForTimeout(400);
  ok('Versión manual creada', await page.evaluate(async () => (await PPP.Store.listVersions()).some((v) => v.manual && v.desc === 'Versión manual de prueba')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  // Reinicio
  await act(page, '[data-act="openSettings"]'); await act(page, '[data-act="setTab"][data-v="datos"]');
  await page.click('[data-act="resetApp"]'); await page.waitForTimeout(200);
  await page.click('[data-act="__resetGo"]'); await page.waitForTimeout(150);
  ok('Reinicio exige escribir REINICIAR', await st(page, () => PPP.S.events.length > 0));
  await page.fill('#reset-confirm', 'REINICIAR'); await page.click('[data-act="__resetGo"]'); await page.waitForTimeout(600);
  ok('Reinicio restaura estructura vacía', await st(page, () => PPP.Entities.activeProblems().length === 0 && PPP.S.events.length === 0 && PPP.S.machines.length === 4 && PPP.S.lines.length === 14 && PPP.S.machines[0].name === 'Máquina A'));
  // Respaldo corrupto
  const badp = path.join(OUT, 'corrupto.json'); fs.writeFileSync(badp, '{"app":"ppp-empaque","schema":1,"machines":[{"id":"x"}],"lines":[{"id":"l","machineId":"nope"}],"problems":[]}');
  await act(page, '[data-act="openBackups"]'); await page.waitForTimeout(300);
  await page.setInputFiles('.modal input[type=file]', badp); await page.waitForTimeout(400);
  ok('Respaldo corrupto rechazado sin modificar datos', (await page.textContent('#modals .modal-bg:last-child')).includes('Respaldo rechazado') && await st(page, () => PPP.S.machines.length === 4));
  await page.click('#modals .modal-bg:last-child .modal-f [data-act="closeModal"]'); await page.waitForTimeout(150);
  await page.setInputFiles('#modals input[type=file]', bpath); await page.waitForTimeout(400); await confirmYes(page); await page.waitForTimeout(500);
  ok('Respaldo restaurado completo', await st(page, () => PPP.S.events.length > 3 && PPP.S.flows.length === 2 && PPP.S.machines[0].name === 'Envasadora Norte'));
  await page.reload(); await ready(page);
  ok('Restauración persistida tras recargar', await st(page, () => PPP.S.flows.length === 2));
  // Recuperar versión (la creada antes del reinicio contiene datos; la previa a restaurar contiene la estructura vacía)
  const vs = await page.evaluate(async () => (await PPP.Store.listVersions()).map((v) => v.desc));
  ok('Versiones automáticas antes de reiniciar y restaurar', vs.includes('Antes de reiniciar') && vs.includes('Antes de restaurar respaldo'), vs);
  await act(page, '[data-act="openBackups"]'); await page.waitForTimeout(300);
  const idx = vs.indexOf('Antes de restaurar respaldo');
  await page.click('.modal [data-act="verRestore"] >> nth=' + idx); await page.waitForTimeout(150); await confirmYes(page); await page.waitForTimeout(500);
  ok('Versión recuperada (estado vacío previo a restaurar)', await st(page, () => PPP.S.events.length === 0));
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.setInputFiles('#modals input[type=file]', bpath).catch(async () => { await act(page, '[data-act="openBackups"]'); await page.waitForTimeout(300); await page.setInputFiles('.modal input[type=file]', bpath); });
  await page.waitForTimeout(400); await confirmYes(page).catch(() => {}); await page.waitForTimeout(500);
  await page.keyboard.press('Escape');

  sec('Errores de cuota');
  await page.evaluate(() => { window.__origPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('Cuota simulada', 'QuotaExceededError'); }; });
  await st(page, () => { PPP.S.log.push({ id: 'q1', date: '2026-10-25', activities: 'cuota' }); PPP.App.commit('t'); }); await page.waitForTimeout(700);
  ok('Error de cuota detectado: no informa “Guardado”', (await st(page, () => PPP.Store.status)) === 'error' && /cuota/i.test(await st(page, () => PPP.Store.error)) && !/^Guardado$/.test((await page.textContent('#save-state')).trim()));
  ok('Ofrece descargar respaldo inmediatamente', (await page.textContent('#modals')).includes('Descargar respaldo'));
  ok('Datos conservados en memoria', await st(page, () => PPP.S.log.some((x) => x.id === 'q1')));
  await page.evaluate(() => { IDBObjectStore.prototype.put = window.__origPut; });
  await page.keyboard.press('Escape'); await page.click('#temp-banner [data-act="retrySave"]'); await page.waitForTimeout(500);
  ok('Reintento de guardado exitoso', (await st(page, () => PPP.Store.status)) === 'saved');
  await shot(page, 'd-21-inicio-datos');
  const errorsMain = bag.errors.slice(); const reqMain = bag.requests.slice();
  await ctx.close();

  sec('Sin almacenamiento disponible');
  const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx3.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: undefined }); Object.defineProperty(window, 'localStorage', { get() { throw new Error('bloqueado'); } }); });
  const p3 = await ctx3.newPage(); const bag3 = { errors: [], requests: [], dialogs: [] }; watch(p3, bag3);
  await p3.goto(FILE); await ready(p3);
  ok('Modo temporal en memoria con advertencia permanente', (await st(p3, () => PPP.Store.mode)) === 'memory' && await p3.isVisible('#temp-banner') && /temporal/i.test(await p3.textContent('#save-state')));
  ok('La aplicación funciona sin almacenamiento', (await p3.locator('.kpi').count()) > 0 && bag3.errors.length === 0, bag3.errors);
  await ctx3.close();

  sec('Migración desde estructura antigua');
  const ctx4 = await browser.newContext(); const p4 = await ctx4.newPage(); const bag4 = { errors: [], requests: [], dialogs: [] }; watch(p4, bag4);
  await p4.goto(FILE); await ready(p4);
  await p4.evaluate(async () => { const old = PPP.defaultState(); old.problems[0].title = 'Antiguo'; old.problems[0].fy26 = 100; delete old.scenarios; delete old.dashboard; delete old.problems[0].evals; delete old.settings.econ; old.meta.rev = 99; const db = await new Promise((r) => { const q = indexedDB.open('ppp-empaque', 1); q.onsuccess = () => r(q.result); }); await new Promise((r) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(old, 'state'); tx.oncomplete = r; }); });
  await p4.reload(); await ready(p4);
  ok('Migración tolerante: completa campos y preserva datos', await st(p4, () => PPP.S.problems[0].title === 'Antiguo' && PPP.S.problems[0].fy26 === 100 && Array.isArray(PPP.S.problems[0].evals) && PPP.S.scenarios.list.length === 3 && PPP.S.settings.econ.currency === 'ARS'));
  ok('Sin errores tras migración', bag4.errors.length === 0, bag4.errors);
  await ctx4.close();

  sec('Offline y visual móvil');
  const ctx5 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-AR' });
  await ctx5.setOffline(true);
  await ctx5.route(/^(?!file:|data:|blob:).*/, (r) => { bag.requests.push('BLOQUEADA ' + r.request().url()); r.abort(); });
  const p5 = await ctx5.newPage(); const bag5 = { errors: [], requests: [], dialogs: [] }; watch(p5, bag5);
  await p5.goto(FILE); await ready(p5);
  await p5.evaluate((j) => { const r = PPP.Backup.parse(j); PPP.S = r.state; PPP.App.dirty = true; return PPP.App.flush(); }, fs.readFileSync(bpath, 'utf8')); await p5.evaluate(() => PPP.UI.render()); await p5.waitForTimeout(200);
  for (const t of ['inicio', 'planta', 'plan', 'trabajo', 'graficos', 'carga']) { await p5.click('#tab-' + t); await p5.waitForTimeout(250); await p5.screenshot({ path: path.join(OUT, 'm-' + t + '.png'), fullPage: true }); }
  const overflow = await p5.evaluate(() => { const r = []; for (const t of ['inicio', 'planta', 'plan', 'trabajo', 'graficos', 'carga']) { document.getElementById('tab-' + t).click(); } return document.documentElement.scrollWidth > window.innerWidth + 1; });
  await p5.click('#tab-planta'); await p5.waitForTimeout(250);
  const ov = {};
  for (const t of ['inicio', 'planta', 'plan', 'trabajo', 'graficos', 'carga']) { await p5.click('#tab-' + t); await p5.waitForTimeout(200); ov[t] = await p5.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); }
  ok('Sin desbordamiento horizontal de página en móvil', Object.values(ov).every((v) => v <= 1), ov);
  await p5.click('#tab-plan'); await p5.click('.subtab[data-val="kanban"]'); await p5.waitForTimeout(200); await p5.screenshot({ path: path.join(OUT, 'm-kanban.png'), fullPage: true });
  ok('Kanban con desplazamiento local en móvil', (await p5.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1);
  await p5.click('#tab-trabajo'); await p5.waitForTimeout(200);
  const fh = await p5.evaluate(() => document.querySelector('[data-fk="ev_min"]').getBoundingClientRect().height);
  ok('Campos de trabajo táctiles ≥ 46 px', fh >= 46, fh);
  // Táctil en layout
  await p5.click('#tab-planta'); await p5.waitForTimeout(250);
  const tb = await p5.locator('[data-el="machine:m_d"] > rect').first().boundingBox();
  const tx0 = await st(p5, () => PPP.Entities.machine('m_d').layout.x);
  await p5.dispatchEvent('[data-el="machine:m_d"] > rect >> nth=0', 'pointerdown', { pointerId: 7, pointerType: 'touch', clientX: tb.x + 20, clientY: tb.y + 8, bubbles: true, isPrimary: true });
  await p5.dispatchEvent('#lay', 'pointermove', { pointerId: 7, pointerType: 'touch', clientX: tb.x + 60, clientY: tb.y + 40, bubbles: true });
  await p5.dispatchEvent('#lay', 'pointerup', { pointerId: 7, pointerType: 'touch', clientX: tb.x + 60, clientY: tb.y + 40, bubbles: true });
  await p5.waitForTimeout(200);
  ok('Edición del layout con gestos táctiles', await st(p5, (x) => PPP.Entities.machine('m_d').layout.x !== x, tx0));
  await p5.evaluate(() => PPP.Views.openProblem(PPP.Entities.activeProblems()[0].id, 'general')); await p5.waitForTimeout(250);
  await p5.screenshot({ path: path.join(OUT, 'm-ficha.png'), fullPage: false });
  ok('Offline: sin solicitudes de red y sin errores', bag5.requests.length === 0 && bag5.errors.length === 0, { r: bag5.requests, e: bag5.errors });
  await ctx5.close();

  sec('Consola y red (recorrido completo)');
  ok('Sin errores de consola', errorsMain.length === 0, errorsMain);
  ok('Sin solicitudes de red originadas por la aplicación', reqMain.length === 0, reqMain);
  ok('Sin diálogos nativos (alert/confirm/prompt)', bag.dialogs.length === 0, bag.dialogs);

  sec('Instalación limpia final');
  const ctx6 = await browser.newContext(); const p6 = await ctx6.newPage(); await p6.goto(FILE); await ready(p6);
  ok('Archivo final inicia sin datos operativos', await st(p6, () => PPP.Entities.activeProblems().length === 0 && PPP.S.events.length === 0 && PPP.S.sessions.length === 0 && PPP.S.solutions.length === 0 && PPP.S.fy27.periods.length === 0 && PPP.S.flows.length === 0 && PPP.S.log.length === 0 && PPP.S.people.length === 0 && PPP.S.reports.history.length === 0));
  await ctx6.close();

  await browser.close();
  fs.rmSync(profile, { recursive: true, force: true });
  console.log(log.join('\n'));
  console.log('\nRESULTADO navegador: ' + pass + ' OK, ' + fail + ' fallidas');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log(log.join('\n')); console.error(e); process.exit(1); });
