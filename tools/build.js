/* Construye ppp-empaque.html a partir de src/ (herramienta de desarrollo; el archivo final no depende de ella). */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const js = fs.readdirSync(path.join(root, 'src/js')).filter((f) => f.endsWith('.js')).sort()
  .map((f) => '\n/* ===== ' + f + ' ===== */\n' + fs.readFileSync(path.join(root, 'src/js', f), 'utf8')).join('\n');
const css = fs.readFileSync(path.join(root, 'src/css/app.css'), 'utf8');
const logo = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(root, 'assets/simplot-argentina-logo.jpg')).toString('base64');
let html = fs.readFileSync(path.join(root, 'src/template.html'), 'utf8');
html = html.replace('/*{{CSS}}*/', () => css).replace('{{LOGO}}', () => logo).replace('/*{{JS}}*/', () => js);
if (/<\/script>/i.test(js)) throw new Error('El JS contiene </script>');
fs.writeFileSync(path.join(root, 'ppp-empaque.html'), html);
console.log('ppp-empaque.html', (html.length / 1024).toFixed(1) + ' KB');
