# Herói e Bulim em sprite: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Mudança pedida pelo usuário (23/12):** o personagem principal vem primeiro; o Bulim fica para depois dele. O usuário informou 175 créditos disponíveis e autorizou animar o herói.

**Goal:** Provar, com o herói e depois com uma criatura, o caminho modelo do Tripo -> sprite em 8 direções -> jogo, e deixar o usuário comparar com a forma atual.

**Architecture:** Um script abre uma página com Three.js no Chromium, carrega um GLB, anima por código e fotografa cada quadro numa folha PNG com um JSON ao lado. No jogo, um `SpriteBatch` desenha os quadros em lote, sempre de frente para a câmera. A simulação não muda.

**Tech Stack:** o do projeto, mais `GLTFLoader`/`GLTFExporter` do Three.js e o Playwright global.

**Spec:** `docs/superpowers/specs/2026-12-22-stalgame-design.md` (seções "Técnica" e "Produção de arte"; etapa 2 da ordem de construção).

## Global Constraints
- Criatura, nome, forma e cores originais deste jogo.
- Nenhum crédito é gasto sem autorização explícita do usuário. Autorizado e já feito: herói (modelo 25, esqueleto 20, correr 10, atacar 10). O Bulim (25) só é gerado depois de um novo ok do usuário. Refazer qualquer item exige nova autorização.
- 300 inimigos a 60 fps num PC comum; 150 a 30 fps num celular mediano.
- `src/sim` não muda.
- Links assinados, chaves e identificadores do Tripo não entram no repositório nem em relatórios.

## Review Focus
1. Criatura andando em diagonal na divisa entre duas direções: a sprite não fica piscando entre as duas (Task 2).
2. Folha que falha ao carregar: a criatura aparece com a forma 3D atual e o jogo segue (Task 2).
3. Recorte: asa, bico ou salto não são cortados na borda do quadro (Task 1).
4. Borda clara ou escura em volta da sprite por causa da transparência (Task 1).
5. GLB comprimido com Meshopt: o script abre ou explica o erro (Task 1).

### Task 1: Fotografar um modelo em 8 direções

Vale para dois tipos de modelo: **herói**, com esqueleto e animações dentro do GLB (uma folha por animação: `parado`, `correr`, `atacar`), e **criatura**, sem esqueleto, animada por código como descrito abaixo.

**Files:** Create `scripts/bake-sprites.mjs`, `scripts/bake/page.html`, `scripts/bake/layout.mjs`; Test `tests/bake-layout.test.ts`; Modify `package.json` (script `sprites`)

**Interfaces (Produces):** `npm run sprites -- <modelo.glb> <nome> [--clip <animação>] [--yaw <graus>] [--height <unidades>]` grava `src/assets/<nome>.png` e `src/assets/<nome>.json`:
```ts
type Sheet = { frame: number /* 128 px */; directions: 8; frames: number /* 6 */;
  unitsPerFrame: number; anchor: { x: number; y: number } /* pés, 0..1 */ };
function cell(direction: number, frame: number): { x: number; y: number }; // layout.mjs
```
Direções nas linhas, em passos de 45°, começando de frente para a câmera; quadros nas colunas (folha de 768x1024). Câmera ortográfica a 50°, a mesma inclinação do jogo. Fundo transparente, alfa pré-multiplicado, luz de entardecer igual à do jogo. Animação de andar por código: salto, estica e achata, balanço lateral; o ciclo fecha sem tranco.

- [ ] Testes: `cell` não repete nem sai da folha; o quadro 6 equivale ao 0.
- [ ] Implementar. Exportar a forma atual do Bulim para GLB como modelo de teste, no scratchpad, e gerar a folha com ela.
- [ ] Verificar: nenhum pixel opaco a menos de 2 px da borda de um quadro; as 8 direções são diferentes; olhar a folha ampliada sobre fundo claro e escuro.
- [ ] Commit: `Add sprite baking script`.

### Task 2: Sprites no jogo

O herói entra primeiro: `parado`, `correr` e `atacar` conforme o movimento e o ataque básico; a lanterna e o brilho continuam desenhados por código, à frente ou atrás da sprite conforme a direção; ao virar Acendedora, casaco e gorro mudam de cor por código, como hoje. As criaturas usam o mesmo caminho.

**Files:** Create `src/view/sprites.ts`; Modify `src/view/scene.ts`, `scripts/smoke.mjs`; Test `tests/sprites.test.ts`

**Interfaces (Produces):**
```ts
function directionIndex(heading: number, previous: number): number; // 0..7, histerese de 6° na divisa
function frameIndex(age: number, frames: number): number;           // 10 quadros por segundo
class SpriteBatch { begin(): void; add(pos: Vec, direction: number, frame: number, flash: number, scale: number): void; end(): void }
```
Clarão branco ao levar golpe, sombra, entrada e morte continuam como hoje. A folha é carregada sem travar o começo da partida; até lá, ou se falhar, vale a forma 3D. Uma opção de teste no painel de `?teste`/`#teste` alterna entre as formas atuais e as sprites, para comparar.

- [ ] Testes: 8 direções certas; a histerese segura oscilação de 5° na divisa; índice de quadro sempre válido; falha de carga mantém a forma.
- [ ] Implementar com a folha de teste da Task 1. `npm test`, `npm run build` e `npm run smoke` passam; comparar tempo de script com 300 criaturas antes e depois.
- [ ] Commit: `Draw creatures from sprite sheets`.

### Task 3: Os modelos do Tripo

**Herói (primeiro):** modelo v2.5 gerado; esqueleto `biped`; animações prontas `preset:biped:run` e `preset:biped:slash`; exportar um GLB com as duas. `parado` é respiração por código. O azul do gorro e do remendo é puxado para o azul-petróleo do jogo (0x1f6f7c) na hora da foto.

**Bulim (depois do herói):**

Feita na sessão principal, não por subagente, porque gasta créditos. **Só começa com autorização do usuário.**

- [ ] Gerar uma vez: texto para modelo, `family: hd`, textura 2K, sem PBR (15 + 10 = 25 créditos de referência). Versão `v3.1-20260211` em plano pago; `v2.5-20250123` no plano Basic, o único que ele exporta. Texto:
  > A small walking teapot creature: round petrol-blue glazed ceramic body with a cream painted band of dashed stitches, cream domed lid with a small orange knob, curved spout on one side, looped cream handle on the other, two big round dark eyes on the front, four short stubby dark feet. Hand-painted stylized game creature, chunky readable silhouette, single object, neutral pose, no base, no text.
- [ ] Exportar em GLB com textura de 1024, sem custo em créditos. Conferir forma e orientação; girar no script se preciso.
- [ ] Gerar a folha, trocar a de teste, rodar os três comandos e olhar as capturas no PC e no celular.
- [ ] Atualizar a página de jogo e mostrar ao usuário o antes e o depois. Commit: `Add Bulim sprite`. Push.

## Pronto quando
O usuário vê as duas versões lado a lado e escolhe: seguir com sprites para todas as criaturas, ajustar, ou manter as formas atuais. Os créditos do restante da arte só são discutidos depois dessa escolha.
