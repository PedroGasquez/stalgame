// Plays the single page inside a sandboxed frame like the real one: title, match, sound, save, ranking.
// Usage: node scripts/pagina-testar.cjs <folder with index.html>; the pictures are saved in it.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs');
const dir = process.argv[2]; const page = fs.readFileSync(dir + '/index.html');
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8');
  if (q.url.startsWith('/game')) { r.setHeader('content-security-policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'"); r.end(page); }
  else r.end(`<body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" src="/game" style="border:0;width:100vw;height:100vh"></iframe>`); });
srv.listen(0, async () => { const base = `http://localhost:${srv.address().port}`; const b = await chromium.launch();
  await Promise.all([['pc', { viewport: { width: 1280, height: 720 } }], ['cel', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['deitado', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }]].map(async ([n, o]) => {
    const p = await (await b.newContext(o)).newPage(); const errs = [];
    await p.addInitScript(() => { const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); (window.__ac ??= []).push(this); } }; });
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(base + '/'); await p.waitForTimeout(2500); const f = p.frames()[1];
    await p.screenshot({ path: `${dir}/${n}-titulo.png` });
    await f.getByRole('button', { name: 'Ranking' }).click({ timeout: 60000 }); await p.screenshot({ path: `${dir}/${n}-ranking.png` });
    await f.getByRole('button', { name: 'Voltar' }).click({ timeout: 60000 });
    await f.getByRole('button', { name: 'Jogar' }).click({ timeout: 60000 }); await p.waitForTimeout(12000);
    await p.screenshot({ path: `${dir}/${n}-jogo.png` });
    console.log(n, 'erros:', errs, await f.evaluate(() => ({ audio: (window.__ac ?? []).map((c) => c.state), save: localStorage.getItem('stalgame.save'), hud: document.querySelector('#hud').innerText.replace(/\s+/g, ' ').slice(0, 120) }))); }));
  await b.close(); srv.close(); });
