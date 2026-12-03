/* Pruebas del banco de ideas en Chromium real. Datos ficticios solo en un perfil temporal. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '..', 'ppp-empaque.html');
const OUT = path.resolve(__dirname, '..', 'test-output'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const log = [];
const ok = (n, c, i) => { if (c) { pass++; log.push('  ✓ ' + n); } else { fail++; log.push('  ✗ ' + n + (i !== undefined ? ' → ' + JSON.stringify(i).slice(0, 300) : '')); } };
const ev = (page, f, a) => page.evaluate(f, a);
const wait = (p, ms = 150) => p.waitForTimeout(ms);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-AR' });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) requests.push(r.url()); });
  await page.goto(FILE); await page.waitForSelector('html[data-ready="1"]');
  ok('Instalación limpia sin ideas', await ev(page, () => Array.isArray(PPP.S.ideas) && PPP.S.ideas.length === 0));

  // Problemas ficticios
  const ids = await ev(page, () => { const E = PPP.Entities; const a = E.addProblem('m_a', 'Atasco de film'); a.types = ['bloqueo']; const b = E.addProblem('m_b', 'Rotura de cinta'); b.types = ['rotura']; PPP.App.commit('t'); return { a: a.id, b: b.id }; });

  // Captura rápida desde el encabezado
  await page.click('.tb-act [data-act="openQuickIdea"]'); await wait(page);
  ok('Modal de idea rápida con foco en el texto', await ev(page, () => document.activeElement && document.activeElement.dataset.fk === 'idea_text'));
  await page.fill('[data-fk="idea_text"]', 'Instalar guía lateral para centrar el film');
  await page.click('summary:has-text("Datos opcionales")'); await wait(page, 80);
  await page.selectOption('[data-fk="idea_m"]', 'm_a'); await wait(page);
  await page.click('[data-act="ideaLine"][data-v="m_a_l1"]'); await wait(page, 80);
  await page.selectOption('[data-fk="idea_t"]', 'bloqueo');
  await page.selectOption('[data-fk="idea_pr"]', 'alta');
  await page.fill('[data-fk="idea_tags"]', 'Film, guías, film');
  await page.click('[data-act="ideaSaveModal"]'); await wait(page, 250);
  const i1 = await ev(page, () => PPP.S.ideas[0]);
  ok('Idea guardada con máquina, línea, tipo, prioridad, etiquetas sin duplicar y fecha', i1 && i1.machineId === 'm_a' && i1.lineIds[0] === 'm_a_l1' && i1.type === 'bloqueo' && i1.priority === 'alta' && i1.tags.join() === 'film,guías' && i1.date === await ev(page, () => PPP.U.todayISO()), i1);
  ok('Modal cerrado tras guardar', (await page.locator('#modals .modal').count()) === 0);

  // Subsección Trabajo › Ideas: solo texto, Ctrl+Enter
  await page.click('#tab-trabajo'); await page.click('.subtab[data-val="ideas"]'); await wait(page);
  await page.click('[data-act="ideaSave"]'); await wait(page);
  ok('Idea vacía rechazada', await ev(page, () => PPP.S.ideas.length === 1));
  await page.fill('[data-fk="idea_text"]', 'Revisar tensión de la cinta en cada cambio de turno'); await page.press('[data-fk="idea_text"]', 'Control+Enter'); await wait(page, 250);
  await page.fill('[data-fk="idea_text"]', 'Capacitación sobre cambio de formato'); await page.click('[data-act="ideaSave"]'); await wait(page, 250);
  ok('Ideas solo con texto (Ctrl+Enter y botón)', await ev(page, () => PPP.S.ideas.length === 3 && PPP.S.ideas.every((x) => x.text)));
  await page.screenshot({ path: path.join(OUT, 'ideas-banco.png'), fullPage: true });

  // Filtros
  await page.fill('[data-fk="idea_q"]', 'tensión'); await wait(page, 400);
  ok('Búsqueda dentro del banco', (await page.locator('article.idea').count()) === 1);
  await page.fill('[data-fk="idea_q"]', ''); await wait(page, 400);
  await page.click('.idea .pchip:has-text("#film")'); await wait(page);
  ok('Filtro por etiqueta', (await page.locator('article.idea').count()) === 1);
  await page.selectOption('[data-chg="ideaFilterSet"][data-k="tag"]', ''); await wait(page);

  // Vincular a problema
  const id2 = await ev(page, () => PPP.S.ideas.find((x) => x.text.startsWith('Revisar')).id);
  await page.click('#idea_' + id2 + ' [data-act="ideaTarget"][data-mode="link"]'); await wait(page);
  await page.selectOption('#idea_' + id2 + ' [data-chg="ideaPick"]', ids.b); await wait(page);
  await page.click('#idea_' + id2 + ' [data-act="ideaApply"]'); await wait(page, 200);
  ok('Vincular deja estado "vinculada" sin crear solución', await ev(page, (o) => { const x = PPP.Ideas.get(o.id); return PPP.Ideas.status(x) === 'vinculada' && PPP.S.solutions.length === 0 && x.problemIds[0] === o.b; }, { id: id2, b: ids.b }));

  // Usar como solución
  const id1 = i1.id;
  await page.click('#idea_' + id1 + ' [data-act="ideaTarget"][data-mode="sol"]'); await wait(page);
  const firstOpt = await page.$eval('#idea_' + id1 + ' [data-chg="ideaPick"]', (s) => s.options[1].value);
  ok('Problemas de la misma máquina/tipo aparecen primero', firstOpt === ids.a);
  await page.selectOption('#idea_' + id1 + ' [data-chg="ideaPick"]', ids.a); await wait(page);
  await page.click('#idea_' + id1 + ' [data-act="ideaApply"]'); await wait(page, 300);
  const sol = await ev(page, () => PPP.S.solutions[0]);
  ok('Solución creada con el texto y origen de la idea', sol && sol.problemId === ids.a && sol.desc.startsWith('Instalar guía') && sol.ideaId === id1 && /Origen: idea/.test(sol.notes) && sol.validation === 'pendiente', sol);
  ok('Ficha del problema abierta en Soluciones', await page.isVisible('#sol_' + sol.id));
  ok('Idea marcada como usada', await ev(page, (i) => PPP.Ideas.status(PPP.Ideas.get(i)) === 'usada', id1));
  ok('Pérdidas del problema no se modifican', await ev(page, (a) => PPP.Entities.problem(a).fy26 === null, ids.a));
  await page.screenshot({ path: path.join(OUT, 'ideas-ficha.png'), fullPage: false });
  await page.keyboard.press('Escape'); await wait(page);

  // Sugerencias en la ficha
  await ev(page, () => { PPP.Ideas.create({ text: 'Sensor de presencia de film', machineId: 'm_a' }); PPP.Ideas.create({ text: 'Idea de otra máquina', machineId: 'm_c' }); PPP.Ideas.create({ text: 'Revisar atoramientos genéricos', type: 'bloqueo' }); PPP.App.commit('t'); });
  const sug = await ev(page, (a) => PPP.Ideas.suggestions(PPP.Entities.problem(a)).map((x) => x.text), ids.a);
  ok('Sugerencias por misma máquina o tipo (excluye otra máquina y ya usadas)', sug.includes('Sensor de presencia de film') && sug.includes('Revisar atoramientos genéricos') && !sug.includes('Idea de otra máquina') && !sug.some((t) => t.startsWith('Instalar guía')), sug);
  await ev(page, (a) => PPP.Views.openProblem(a, 'soluciones'), ids.a); await wait(page, 250);
  ok('Bloque de ideas visible en la ficha', (await page.textContent('.ptab')).includes('Ideas para este problema'));
  const n0 = await ev(page, () => PPP.S.solutions.length);
  await page.click('.ptab [data-act="ideaQuickSol"] >> nth=1'); await wait(page, 250);
  ok('Usar sugerencia como solución desde la ficha', await ev(page, (n) => PPP.S.solutions.length === n + 1, n0));
  await page.click('.ptab [data-act="ideaQuickLink"] >> nth=0'); await wait(page, 200);
  ok('Vincular sugerencia desde la ficha', await ev(page, (a) => PPP.Ideas.linkedTo(PPP.Entities.problem(a)).length >= 3, ids.a));
  await page.keyboard.press('Escape'); await wait(page);

  // Descartar, búsqueda global, eliminación de solución
  const id3 = await ev(page, () => PPP.S.ideas.find((x) => x.text.startsWith('Capacitación')).id);
  await page.click('#tab-inicio'); await page.click('#tab-trabajo'); await wait(page);
  await page.click('#idea_' + id3 + ' [data-act="ideaDiscard"]'); await wait(page);
  ok('Descartar oculta de activas y de sugerencias', await ev(page, (i) => PPP.Ideas.status(PPP.Ideas.get(i)) === 'descartada', id3) && (await page.locator('#idea_' + id3).count()) === 0);
  await page.fill('#gsearch', 'tensión'); await wait(page);
  ok('Búsqueda global encuentra ideas', (await page.textContent('#gresults')).includes('Idea'));
  await page.click('#gresults .gr'); await wait(page, 250);
  ok('Resultado navega a la idea', await page.isVisible('#idea_' + id2 + '.focus'));
  await ev(page, (s) => { PPP.S.solutions = PPP.S.solutions.filter((x) => x.id !== s); PPP.Ideas.cleanup(); PPP.App.commit('t'); }, sol.id);
  ok('Al eliminar la solución, la idea vuelve a "vinculada"', await ev(page, (i) => PPP.Ideas.status(PPP.Ideas.get(i)) === 'vinculada', id1));
  // Edición
  await page.click('#idea_' + id2 + ' [data-act="ideaEditToggle"]'); await wait(page);
  const k = 'idea:' + id2 + ':tagsText';
  await page.fill('[data-bind="' + k + '"]', 'Cinta, Turnos'); await page.press('[data-bind="' + k + '"]', 'Tab'); await wait(page);
  ok('Editar etiquetas', await ev(page, (i) => PPP.Ideas.get(i).tags.join() === 'cinta,turnos', id2));

  // Persistencia, respaldo y migración
  await ev(page, () => PPP.App.flush()); await page.reload(); await page.waitForSelector('html[data-ready="1"]');
  ok('Ideas persisten tras recargar', await ev(page, () => PPP.S.ideas.length === 6));
  ok('Respaldo incluye ideas y restaura', await ev(page, () => { const r = PPP.Backup.parse(JSON.stringify(PPP.Backup.build(PPP.S))); return r.ok && r.state.ideas.length === 6; }));
  ok('Respaldo anterior sin ideas se migra', await ev(page, () => { const d = JSON.parse(JSON.stringify(PPP.S)); delete d.ideas; const r = PPP.Backup.parse(JSON.stringify(d)); return r.ok && Array.isArray(r.state.ideas) && r.state.ideas.length === 0; }));
  ok('Tabla de ideas disponible en informes', await ev(page, () => { const d = PPP.Reports.fromTemplate('semanal'); d.sections = [{ id: 'x', type: 'table', title: 'Ideas', text: '', hidden: false, opt: { table: 'ideas' } }]; return PPP.Reports.render(d).includes('Sensor de presencia de film'); }));
  ok('Texto de idea escapado (sin inyección)', await ev(page, () => { PPP.Ideas.create({ text: '<img src=x onerror="window.__x=1">' }); PPP.UI.render(); return !window.__x; }));

  // Móvil
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mp = await m.newPage(); mp.on('pageerror', (e) => errors.push(e.message));
  await mp.goto(FILE); await mp.waitForSelector('html[data-ready="1"]');
  await mp.evaluate(() => { PPP.Ideas.create({ text: 'Idea de prueba en celular con un texto algo más largo para revisar el ajuste', machineId: 'm_b', tags: 'cinta' }); PPP.App.commit('t'); });
  await mp.click('#tab-trabajo'); await mp.click('.subtab[data-val="ideas"]'); await mp.waitForTimeout(250);
  ok('Sin desbordamiento horizontal en móvil', await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await mp.screenshot({ path: path.join(OUT, 'ideas-movil.png'), fullPage: true });
  await m.close();

  ok('Sin errores de consola', errors.length === 0, errors);
  ok('Sin solicitudes de red', requests.length === 0, requests);
  await browser.close();
  console.log(log.join('\n')); console.log('\nRESULTADO ideas: ' + pass + ' OK, ' + fail + ' fallidas');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log(log.join('\n')); console.error(e); process.exit(1); });
