# Stalgame (nome provisório)

Roguelite de sobrevivência contra hordas que roda no navegador. No Vale do Sótão, objetos esquecidos ganham vida: você é um Aprendiz com uma lanterna e precisa resistir por 10 minutos, juntando XP, subindo de nível e vendo o dano ir de dezenas a milhares. Mundo, nomes e arte são originais.

Esta é a primeira etapa: o combate, com formas provisórias. Já existem duas classes (Aprendiz e Acendedora), três criaturas (Bulim, Novelo e Relojim) e quatro skills. Chefe, cartas, vila, som e progresso salvo ainda não existem. O plano completo está em `docs/superpowers/specs/`.

## Como rodar

Precisa do Node.js 22 ou mais novo.

```sh
npm install
npm run dev       # abre em http://localhost:5173
npm run build     # gera a versão final em dist/
```

Para jogar no celular, na mesma rede Wi-Fi: `npm run dev -- --host` e abra no celular o endereço "Network" que aparecer.

## Como jogar

| | PC | Celular |
|---|---|---|
| Andar | WASD ou setas | arraste o polegar na metade esquerda da tela |
| Chuva de Brasas (base 5) | Q | botão da esquerda |
| Círculo de Velas (classe 10) | E | botão da direita |
| Escolher carta | 1 a 5, ou clique | toque |
| Pausar | Esc, ou o botão no canto | botão no canto |

- O ataque básico, Fagulhas e Vagalumes são automáticos. As skills de botão miram sozinhas e só gastam a recarga se houver alvo.
- Criaturas soltam XP (cristais), sucata e, às vezes, uma poção. Passe perto para recolher.
- Cada nível de base dá 1 ponto de atributo. No nível de base 5 o Aprendiz vira Acendedora, que usa Mente: os pontos de Força que você tiver viram Mente.
- Depois disso, cada nível de classe oferece 3 reforços.
- A pausa tem opções para menos números, sem tremor e menos brilho. Trocar de aba pausa o jogo.

## Testes

| Comando | O que faz |
|---|---|
| `npm test` | testa as regras, a entrada e a interface |
| `npm run smoke` | gera o build e joga nele em um navegador de verdade, em 1280x720 e em 390x844 com toque. Leva cerca de um minuto |
| `npm run balance` | um jogador automático joga as sementes 1 a 20 e mostra uma tabela. Outras sementes: `npm run balance -- 21 40` |

O `smoke` precisa do Playwright instalado fora do projeto: `npm install --global playwright && playwright install chromium`. Se ele não for encontrado, rode com `NODE_PATH="$(npm root -g)"`. As capturas vão para `.smoke/`, ou para a pasta em `SMOKE_OUT`.

Com `?teste` no endereço, a página expõe `window.__jogo` (`world`, `spawn(n)` e `fps()`).

### fps: falta medir em aparelho real

As metas são 60 fps com 300 criaturas em um PC comum e 30 fps com 150 em um celular mediano. **Elas ainda não foram comprovadas.** O `smoke` foi rodado em uma máquina sem placa de vídeo, onde o desenho é feito pelo processador e fica em torno de 4 fps, o que não diz nada sobre um aparelho real.

Para medir, abra o jogo com `?teste` no endereço e, no console do navegador:

```js
// Para não morrer nem subir de nível durante a medida:
Object.assign(__jogo.world.player, { hp: 1e9, maxHp: 1e9, baseXp: -1e9, classXp: -1e9 });
__jogo.spawn(300); // 150 no celular
__jogo.fps();      // alguns segundos depois
```

No celular, o console abre pelo PC, com o aparelho ligado por USB (`chrome://inspect` no Chrome).

## Balanceamento

Todos os números ficam em `src/sim/data.ts`. Valores finais desta etapa:

| | Valor |
|---|---|
| Herói | 110 de vida, velocidade 5,1 |
| Bulim (desde o início) | 10 de vida, 4 de dano, 3 de XP |
| Novelo (desde 1 min) | 10 de vida, 4 de dano, 3 de XP |
| Relojim (desde 3 min) | 45 de vida, 10 de dano, 8 de XP |
| Vida das criaturas | x1,38 por minuto |
| Criaturas por segundo | 0,4 no início, +1,2 por minuto, até 300 vivas |
| Dano do herói | 12, x1,2 por nível de base e +10% por ponto do atributo |
| Crítico | 5% +1% por Sorte, dano em dobro |
| XP para subir | base: 25, x1,35 por nível; classe: 15, x1,3 por nível |
| Ímã de itens | 3 un |
| Vagalumes | alcançam 1,4 un além do corpo da criatura |
| Círculo de Velas | empurra 0,4 un por golpe |

O jogador automático foge do grupo mais próximo, recolhe itens quando está livre, escolhe cartas ao acaso e usa as skills assim que ficam prontas:

| | Meta | Sementes 1 a 20 | Sementes 21 a 40 |
|---|---|---|---|
| Base 5 entre 60 e 120 s | todas | 20 de 20 | 20 de 20 |
| Maior golpe acima de 1.000, em partidas de mais de 8 min | todas | 15 de 15 | 19 de 19 |
| Vitórias | 20% a 60% | 9 de 20 (45%) | 6 de 20 (30%) |

Uma pessoa joga diferente do jogador automático, então a dificuldade ainda precisa ser sentida jogando.
