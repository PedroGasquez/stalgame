// Joins a build into one HTML file, for the page of the game: node scripts/pagina.mjs dist <out>/index.html
import fs from 'node:fs';
const [dist, out] = process.argv.slice(2);
let html = fs.readFileSync(`${dist}/index.html`, 'utf8');
const js = fs.readdirSync(`${dist}/assets`).find((f) => f.endsWith('.js'));
const css = fs.readdirSync(`${dist}/assets`).find((f) => f.endsWith('.css'));
const pictures = fs.readdirSync(`${dist}/assets`).filter((f) => /\.(png|webp)$/.test(f));
const read = (f) => {
  let text = fs.readFileSync(`${dist}/assets/${f}`, 'utf8');
  if (f.endsWith('.js')) for (const name of pictures) {
    if (!text.includes(name)) throw new Error(`${name} is not referenced`);
    text = text.replaceAll(name, () => `data:image/${name.split('.').pop()};base64,${fs.readFileSync(`${dist}/assets/${name}`).toString('base64')}`);
  }
  return text;
};
html = html.replace(/\s*<script type="module"[^>]*><\/script>/, '').replace(/\s*<link rel="stylesheet"[^>]*>/, () => `\n    <style>${read(css)}</style>`);
html = html.replace('<title>Stalgame</title>', `<title>Stalgame</title>\n    <meta name="claude:search" content="Jogo de sobrevivência contra hordas no navegador, um roguelite de ação original em 3D. O jogador anda com teclado ou toque por um campo ensolarado, derrota bules, relógios, cartas de baralho vivas e uma lebre de pano, junta XP e cartas de monstro, escolhe entre Espadachim, Mago e Arqueiro e tenta resistir 15 minutos, com dois chefes: a marionete Dona Fiapo e o Rei Guarda-Roupa. Os monstros soltam embrulhos com itens para escolher. Entre as partidas passeia pela Vila Retalho, e melhora a arma na forja. Tem álbum de cartas, ranking de tempo, música e sons.">`);
html = html.replace('</body>', () => `  <script type="module">${read(js).replace(/<\/script/gi, '<\\/script')}</script>\n  </body>`);
fs.writeFileSync(out, html);
