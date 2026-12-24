# Combate jogável: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma partida de 10 minutos no navegador, com formas provisórias, em que matar, ver o dano subir e ganhar XP e itens já é gostoso.

**Architecture:** Uma simulação pura (`src/sim`), sem DOM nem Three.js, avança em passos fixos de 1/60 s e emite eventos. A camada `src/view` lê o estado e os eventos para desenhar; `src/input` produz a intenção do jogador. O acaso vem só de um gerador com semente.

**Tech Stack:** TypeScript (strict), Vite, Three.js, Vitest; Playwright já instalado no ambiente para o teste no navegador.

**Spec:** `docs/superpowers/specs/2026-12-22-stalgame-design.md`

## Escopo e próximos planos
Este plano é a etapa 1 da spec. Usa Aprendiz e Acendedora, e três criaturas: Bulim, Novelo e Relojim.
Depois, cada um com seu plano: (2) teste do Bulim no Tripo; (3) outras classes e criaturas, chefe, cartas, vila e progresso salvo; (4) restante da arte, som e celular; (5) executável de Windows.
Aqui, sobreviver 10 minutos encerra a partida com vitória; o chefe entra no plano 3.

## Global Constraints
- Mundo e nomes originais; nada de nomes, artes ou músicas de outros jogos.
- Nenhuma chamada ao Tripo e nenhum crédito gasto neste plano.
- 300 inimigos a 60 fps num PC comum; 150 a 30 fps num celular mediano.
- Ataque básico e skills menores automáticos; exatamente 2 skills no botão, recarga de 8 a 20 s.
- PC: WASD/setas, Q e E. Celular: direcional virtual e dois botões.
- Textos do jogo em português do Brasil.
- `src/sim` não importa `three`, não usa DOM, `Math.random` nem `Date`.

## Review Focus
1. Aba em segundo plano por minutos: ao voltar, o jogo está pausado, sem salto de tempo (Task 6).
2. Vários níveis ganhos no mesmo golpe: cada escolha aparece, uma por vez, nenhuma se perde (Task 3).
3. Tecla segurada quando a janela perde o foco: o herói para (Task 6).
4. Skill de botão sem inimigos por perto: não dispara e não gasta a recarga (Task 4).
5. Tela cheia de drops: o mais antigo vira XP/sucata coletada, nada de valor some (Task 5).

## Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `src/sim/types.ts` | tipos do estado, eventos e intenção |
| `src/sim/data.ts` | todos os números de balanceamento |
| `src/sim/rng.ts`, `grid.ts` | acaso com semente; busca de vizinhos |
| `src/sim/world.ts` | `createWorld`, `step`: ordem dos sistemas |
| `src/sim/enemies.ts`, `combat.ts`, `progression.ts`, `skills.ts`, `drops.ts` | um sistema cada |
| `src/input/input.ts` | teclado e toque -> `Intent` |
| `src/view/scene.ts`, `numbers.ts`, `hud.ts` | mundo 3D; números de dano; interface |
| `src/main.ts` | laço de tempo fixo e pausa |
| `scripts/smoke.mjs` | teste no navegador e medição de fps |

---

### Task 1: Projeto, mundo e movimento

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/sim/{types,data,rng,world}.ts`; Test `tests/world.test.ts`

**Interfaces (Produces):**
```ts
type Vec = { x: number; z: number };
type Intent = { move: Vec; cast: [boolean, boolean]; };
type Stat = 'forca' | 'agilidade' | 'vigor' | 'mente' | 'sorte';
type SkillId = 'fagulhas' | 'vagalumes' | 'chuvaDeBrasas' | 'circuloDeVelas';
type Choice = { id: string; kind: 'skill' | 'upgrade' | 'stat' | 'class'; label: string };
type Player = { pos: Vec; hp: number; maxHp: number; classId: 'aprendiz' | 'acendedora';
  baseLevel: number; baseXp: number; classLevel: number; classXp: number;
  stats: Record<Stat, number>; skills: Partial<Record<SkillId, number>>; // nível 1..5
  cooldowns: Partial<Record<SkillId, number>>; attackTimer: number; sucata: number };
type EnemyKind = 'bulim' | 'novelo' | 'relojim';
type Enemy = { id: number; kind: EnemyKind; pos: Vec; hp: number; maxHp: number; timer: number };
type Drop = { id: number; kind: 'xp' | 'sucata' | 'pocao'; pos: Vec; value: number };
type GameEvent =
  | { type: 'damage'; enemyId: number; pos: Vec; amount: number; crit: boolean; total?: number }
  | { type: 'kill'; kind: EnemyKind; pos: Vec } | { type: 'levelUp'; track: 'base' | 'class' }
  | { type: 'pickup'; kind: Drop['kind']; value: number } | { type: 'playerHit'; amount: number }
  | { type: 'cast'; skill: SkillId; pos: Vec };
type World = { time: number; status: 'playing' | 'choosing' | 'won' | 'lost'; rng: Rng;
  player: Player; enemies: Enemy[]; drops: Drop[]; pending: Choice[][]; events: GameEvent[]; nextId: number };
type Rng = () => number;                       // [0,1)
function createRng(seed: number): Rng;         // mulberry32
function createWorld(seed: number): World;
function step(w: World, intent: Intent, dt: number): void; // zera events no início
```
Valores: velocidade 5 un/s (+2% por Agilidade); HP 100 (+10 por Vigor); atributos começam em 1; arena de raio 60, o herói não sai; partida de 600 s.

- [ ] Criar o projeto com scripts `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`) e instalar dependências.
- [ ] Escrever os testes:
```ts
const still = { move: { x: 0, z: 0 }, cast: [false, false] } as Intent;
it('diagonal não é mais rápida', () => {
  const w = createWorld(1);
  step(w, { ...still, move: { x: 1, z: 1 } }, 1);
  expect(Math.hypot(w.player.pos.x, w.player.pos.z)).toBeCloseTo(5 * 1.02, 2);
});
it('não sai da arena', () => {
  const w = createWorld(1);
  for (let i = 0; i < 30; i++) step(w, { ...still, move: { x: 1, z: 0 } }, 1);
  expect(w.player.pos.x).toBeLessThanOrEqual(60);
});
it('mesma semente, mesma partida', () => {
  const run = () => { const w = createWorld(7); for (let i = 0; i < 600; i++) step(w, still, 1 / 60); return JSON.stringify(w); };
  expect(run()).toBe(run());
});
it('fora de "playing" nada avança', () => {
  const w = createWorld(1); w.status = 'choosing'; step(w, still, 1); expect(w.time).toBe(0);
});
```
- [ ] Rodar `npm test`: falha por módulos ausentes. Implementar. Rodar de novo: 4 passam.
- [ ] Commit: `Add project and deterministic world`.

### Task 2: Criaturas e dano

**Files:** Create `src/sim/{grid,enemies,combat}.ts`; Modify `world.ts`, `data.ts`; Test `tests/combat.test.ts`

**Interfaces (Produces):**
```ts
function spawnRate(t: number): number;                 // 1.5 + 1.5 * t/60 por segundo
function enemyHp(kind: EnemyKind, t: number): number;  // round(base * 1.35 ** (t/60))
function updateEnemies(w: World, dt: number): void;
function damageRoll(w: World, mult: number, stat: Stat): { amount: number; crit: boolean };
function hitEnemy(w: World, e: Enemy, mult: number, stat: Stat): number; // emite damage e kill
function nearestEnemy(w: World, from: Vec, range: number): Enemy | null;
function updateBasicAttack(w: World, dt: number): void;
class Grid { rebuild(items: Enemy[]): void; query(p: Vec, r: number): Enemy[] } // célula de 2 un
```
Dano: `round(12 * mult * 1.12 ** (baseLevel-1) * (1 + 0.1 * (stat-1)) * (0.9 + 0.2*rng))`; crítico x2, chance 5% + 1% por Sorte.
Ataque básico: 1 a cada 0,8 s (-2% por Agilidade, mínimo 0,3), alcance 7, mult 1. Atributo: Força no Aprendiz, Mente na Acendedora.
Criaturas (HP / velocidade / dano por contato / XP): Bulim 20 / 1,6 / 6 / 4; Novelo 10 / 3,6 / 4 / 3; Relojim 45 / 0 parado 1 s, depois 7 por 0,6 s / 10 / 8. Novelo a partir de 60 s, Relojim de 180 s.
Nascem num anel de raio 16 a 20 em volta do herói; máximo de 300 vivos. Contato fere no máximo a cada 0,5 s por criatura. Vizinhos se afastam para não empilhar.

- [ ] Escrever os testes:
  - `dano cresce de dezenas a milhares`: nível 1, mult 1, sem crítico, fica em 11..13; nível 30, Mente 20, mult 4 passa de 2000.
  - `nunca passa de 300 vivos`: `time = 590`, 60 s simulados com HP do herói infinito; máximo 300.
  - `Novelo não aparece antes de 60 s`.
  - `morte emite kill uma vez e remove a criatura`, mesmo com dois golpes no mesmo passo.
  - `contato repetido respeita 0,5 s`: um Bulim encostado por 1 s causa de 12 a 18.
  - `HP em zero vira "lost"` e não fica negativo.
  - `600 s vivo vira "won"`.
  - `step com 300 criaturas fica abaixo de 4 ms em média` em 300 passos.
- [ ] Rodar e ver falhar; implementar; `npm test` passa. Commit: `Add enemies, spawning and damage`.

### Task 3: Níveis e escolhas

**Files:** Create `src/sim/progression.ts`; Modify `combat.ts`, `world.ts`; Test `tests/progression.test.ts`

**Interfaces (Produces):**
```ts
function baseXpToNext(level: number): number;   // round(20 * 1.35 ** (level-1))
function classXpToNext(level: number): number;  // round(15 * 1.3 ** (level-1))
function gainXp(w: World, amount: number): void; // soma nas duas trilhas
function choose(w: World, index: number): void;  // aplica pending[0][index] e avança a fila
```
Nível de base: escolha entre os 5 atributos; cura 20% do HP máximo. No nível de base 5, antes do atributo, entra a escolha de classe (neste plano, só Acendedora), que dá Chuva de Brasas.
Nível de classe, só após virar Acendedora: 3 opções distintas entre skills automáticas, melhorias (até nível 5) e atributos. O Aprendiz acumula XP de classe e recebe as escolhas na troca. No nível de classe 10, ganha Círculo de Velas.
Com `pending` não vazio, `status` é `choosing`; ao esvaziar, volta a `playing`.

- [ ] Escrever os testes:
  - `vários níveis de uma vez`: `gainXp(w, 200)` no nível 1 gera uma entrada em `pending` por nível; escolher todas devolve `playing`.
  - `nível 5 oferece a classe antes do atributo`, e escolher dá `chuvaDeBrasas: 1`.
  - `classe 10 dá circuloDeVelas`.
  - `opções nunca se repetem nem passam do nível 5`: 200 sementes.
  - `sem skills para melhorar, oferece 3 atributos`.
  - `índice inválido em choose não altera nada`.
- [ ] Rodar e ver falhar; implementar; `npm test` passa. Commit: `Add leveling and choices`.

### Task 4: Skills

**Files:** Create `src/sim/skills.ts`; Modify `world.ts`, `data.ts`; Test `tests/skills.test.ts`

**Interfaces (Produces):** `updateSkills(w: World, intent: Intent, dt: number): void`; `densestTarget(w: World, range: number): Vec | null` (posição da criatura com mais vizinhos em raio 3); `World.zones: { skill: SkillId; pos: Vec; radius: number; left: number; tick: number }[]`.

| Skill | Efeito no nível 1 | Por nível |
|---|---|---|
| Fagulhas (auto, 2,5 s) | 3 golpes de 0,7 no mais próximo, um a cada 0,1 s, `total` acumulado | +1 golpe |
| Vagalumes (auto, contínua) | 2 orbitam a 2,5 un, 0,5 a cada 0,5 s por alvo | +1 vagalume |
| Chuva de Brasas (Q, 12 s) | raio 4 por 3 s, mult 1,2 a cada 0,3 s | +0,3 mult |
| Círculo de Velas (E, 16 s) | raio 3,5 no herói por 5 s, 0,8 a cada 0,5 s, empurra 1 un | +0,2 mult |

- [ ] Escrever os testes:
  - `Fagulhas soma o total`: três eventos com `total` crescente; o último é a soma dos `amount`.
  - `Fagulhas troca de alvo se ele morrer` no meio, sem erro.
  - `Chuva mira o grupo`: 1 criatura perto e 5 juntas longe, dentro do alcance 12; cai nas 5.
  - `sem alvo não gasta recarga`: `cast[0]` sem criaturas mantém a recarga em 0 e não emite `cast`.
  - `segurar o botão não dispara antes da recarga`: 13 s segurando geram 2 `cast`.
  - `Aprendiz sem skill ignora Q e E`.
- [ ] Rodar e ver falhar; implementar; `npm test` passa. Commit: `Add automatic and button skills`.

### Task 5: Itens no chão

**Files:** Create `src/sim/drops.ts`; Modify `combat.ts`, `world.ts`; Test `tests/drops.test.ts`

**Interfaces (Produces):** `spawnDrops(w: World, e: Enemy): void`; `updateDrops(w: World, dt: number): void`.
Toda morte solta XP com o valor da criatura; 15% sucata (1 a 3); 1,5% poção (cura 25%). Ímã de raio 2,5 a 12 un/s; coleta a 0,6 un. Máximo de 250 no chão: o excedente mais antigo é coletado na hora. XP só entra na coleta.

- [ ] Escrever os testes:
  - `XP só conta ao coletar`.
  - `item no raio do ímã chega ao herói` em até 1 s; fora do raio, não se move.
  - `limite de 250 preserva o valor`: soma de XP no chão + recebido é igual ao total solto em 400 mortes.
  - `poção não passa do HP máximo`.
  - `sucata perto de 15%` em 5000 mortes (13% a 17%).
- [ ] Rodar e ver falhar; implementar; `npm test` passa. Commit: `Add drops and pickup`.

### Task 6: Tela, controles e laço

**Files:** Create `src/input/input.ts`, `src/view/{scene,numbers,hud}.ts`, `src/main.ts`; Test `tests/input.test.ts`, `tests/numbers.test.ts`

**Interfaces (Produces):**
```ts
function createInput(target: Window, touchRoot: HTMLElement): { read(): Intent; reset(): void };
type NumberItem = { key: number; pos: Vec; text: string; crit: boolean; combo: boolean; age: number };
class DamageNumbers { constructor(max?: number /* 80 */); push(e: GameEvent & { type: 'damage' }): void;
  update(dt: number): NumberItem[] }
function createScene(canvas: HTMLCanvasElement): { render(w: World, numbers: NumberItem[]): void; resize(): void };
function createHud(root: HTMLElement, on: { choose(i: number): void; restart(): void; pause(): void }): { update(w: World, paused: boolean): void };
```
Visual: câmera perspectiva inclinada a 50°, chão âmbar e luz de entardecer. Criaturas em `InstancedMesh`, uma por tipo, com forma e cor distintas, pulando e esticando por código; piscam em branco ao levar golpe. Sombra simples em disco.
Números: comuns creme, críticos laranja e maiores, total de vários golpes em turquesa, maior, atualizado no lugar. Formato `1.248`. Acima de 80, os comuns do mesmo alvo se somam; crítico e total nunca são descartados antes dos comuns.
Interface: HP, barras de Base e Classe, tempo, sucata, 2 botões com recarga, cartões de escolha (clique ou 1/2/3/4/5), pausa (Esc ou botão), tela final com tempo, mortes, maior golpe e "Jogar de novo". Opções na pausa: menos números, sem tremor, menos brilho.
Laço: passo fixo de 1/60, no máximo 5 passos por quadro. `visibilitychange` oculto pausa; `blur` chama `reset()`.

- [ ] Escrever os testes (ambiente `jsdom`):
  - `perder o foco solta as teclas`: `keydown KeyW`, `blur`, `read().move` é zero.
  - `setas e WASD opostas se anulam`.
  - `81º número comum soma no mesmo alvo` e o total de dano exibido é preservado.
  - `crítico sobrevive ao limite`.
  - `combo atualiza um único número`.
  - `1248 aparece como 1.248`.
- [ ] Rodar e ver falhar; implementar; `npm test` e `npm run build` passam. Commit: `Add playable view, input and loop`.

### Task 7: Prova no navegador e ajuste

**Files:** Create `scripts/smoke.mjs`; Modify `src/main.ts`, `src/sim/data.ts`, `README.md`

**Interfaces (Produces):** com `?teste` na URL, `window.__jogo = { world, spawn(n: number): void, fps(): number }`; sem o parâmetro, não existe.

- [ ] `smoke.mjs` serve o build e, com o Playwright instalado, verifica em paralelo em 1280x720 e em 390x844 com toque: o jogo abre sem erro no console; o herói anda; uma criatura morre e aparece um número; uma escolha de nível funciona; ocultar a aba pausa. Salva capturas no scratchpad. Deve terminar em cerca de um minuto.
- [ ] Medir fps com 300 e com 150 criaturas. O ambiente não tem placa de vídeo: registrar como referência e pedir ao usuário a medida real no PC e no celular.
- [ ] Simular 20 partidas com um jogador automático que foge do grupo mais próximo e escolhe ao acaso, com sementes 1 a 20. Ajustar `data.ts` até: nível 5 entre 60 e 120 s; maior golpe acima de 1000 em partidas que passam de 8 min; de 20% a 60% de vitórias. Registrar os valores finais no `README.md`.
- [ ] Olhar as capturas: números legíveis, criaturas distinguíveis, nada coberto pela interface no celular.
- [ ] `README.md`: como rodar, testar e jogar. Rodar `npm test`, `npm run build` e `node scripts/smoke.mjs`; todos passam. Commit: `Add browser smoke test and tune balance`. Push do branch.

## Pronto quando
Os três comandos acima passam e o usuário joga uma partida e diz se matar está gostoso. Só então começa o plano 2, que gasta os primeiros créditos.
