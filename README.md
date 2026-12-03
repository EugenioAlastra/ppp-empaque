# PPP Empaque

Aplicación offline de mejora continua para la reducción de minutos de parada (sector empaque).

**Entregable:** `ppp-empaque.html` — archivo único (HTML + CSS + JavaScript vanilla, logo embebido). Se abre directamente en Chrome/Edge sin instalación, servidor ni conexión.

El funcionamiento offline no implica cifrado: los datos se guardan localmente en el navegador (IndexedDB, con alternativa localStorage) y los respaldos JSON deben gestionarse conforme a las políticas de la empresa.

## Desarrollo (opcional, no requerido para usar la aplicación)
- `src/` fuentes por módulo; `node tools/build.js` regenera `ppp-empaque.html`.
- `npm install` (jsdom) y luego `node tests/unit.test.js` (pruebas matemáticas/modelo) y `node tests/browser.test.js` y `node tests/ideas.test.js` (Chromium con Playwright).
