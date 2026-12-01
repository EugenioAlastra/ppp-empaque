const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [], reqs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message + '\n' + e.stack));
  page.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) reqs.push(r.url()); });
  await page.goto('file://' + path.resolve('ppp-empaque.html'));
  await page.waitForSelector('html[data-ready="1"]', { timeout: 10000 });
  for (const t of ['inicio', 'planta', 'plan', 'trabajo', 'graficos', 'carga']) {
    await page.click('#tab-' + t); await page.waitForTimeout(300);
    await page.screenshot({ path: 'test-output/' + t + '.png', fullPage: false });
  }
  console.log('store mode', await page.evaluate(() => PPP.Store.mode));
  console.log('ERRS', errs.join('\n') || 'none'); console.log('REQS', reqs.join('\n') || 'none');
  await b.close();
})();
