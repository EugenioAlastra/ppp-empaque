/* Genera un PDF con el flujo real de impresión (window.print interceptado) y verifica su estructura. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '..', 'ppp-empaque.html');
const OUT = path.resolve(__dirname, '..', 'test-output', 'pdf'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(FILE); await page.waitForSelector('html[data-ready="1"]');
  const tpl = process.argv[2] || 'final';
  const info = await page.evaluate((tpl) => {
    window.print = () => {};
    const S = PPP.S, E = PPP.Entities;
    ['Equipo Uno', 'Equipo Dos', 'Equipo Tres', 'Equipo Cuatro'].forEach((n, i) => { S.machines[i].name = n; });
    const names = ['Ajustes y regulaciones', 'Cuchillas', 'Pinzas de agarre', 'Compactadores', 'Coordenadas de receta', 'Guías de film', 'Sensores', 'Cintas', 'Sellado', 'Mordazas'];
    for (let i = 0; i < 29; i++) { const p = E.addProblem(S.machines[i % 4].id, names[i % 10] + (i >= 10 ? ' ' + (Math.floor(i / 10) + 1) : '')); p.fy26 = Math.round(600 - i * 18); p.types = [PPP.CFG.TYPES[i % 5].id]; for (let c = 1; c <= 5; c++) p.evalValues['c' + c] = (i + c) % 6; }
    S.fy27.periods.push({ id: 'pp1', name: 'Septiembre 2026', from: '2026-09-01', to: '2026-09-30' });
    E.activeProblems().forEach((p, i) => { S.fy27.records[p.id] = { pp1: Math.round(p.fy26 / 52 * 30 / 7 * (0.7 + (i % 5) * 0.12)) }; });
    const d = PPP.Reports.fromTemplate(tpl); d.cover.author = 'Pasante de Ingeniería'; d.sections[0].text = 'Resumen de prueba.\n\nSegundo párrafo.'; S.reports.drafts.push(d); PPP.UI.st.sel.draft = d.id;
    PPP.UI.actions.repPrint();
    return { title: d.cover.title };
  }, tpl);
  await page.waitForTimeout(400);
  const txt = await page.textContent('#print-root');
  const pdf = path.join(OUT, 'informe-' + tpl + '.pdf');
  await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
  console.log('title', await page.title(), '| sin filtros:', /Sin filtros/i.test(txt), '| errores:', errs.length);
  await b.close();
})();
