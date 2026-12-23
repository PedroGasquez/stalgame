# Stalgame (nome provisório)

Roguelite de sobrevivência contra hordas que roda no navegador. No Vale do Sótão, objetos esquecidos ganham vida: você é um Aprendiz com uma lanterna e precisa resistir por 10 minutos, juntando XP, subindo de nível e vendo o dano ir de dezenas a milhares. Mundo, nomes e arte são originais.

Esta é a primeira etapa: o combate, com o herói e o Bulim em sprite e as outras criaturas em formas provisórias. Já existem duas classes (Aprendiz e Acendedora), três criaturas (Bulim, Novelo e Relojim) e quatro skills. Chefe, cartas, vila, som e progresso salvo ainda não existem. O plano completo está em `docs/superpowers/specs/`.

## Como abrir o jogo no PC

Não é preciso saber programar. Os passos 1 a 4 são feitos uma vez só.

1. **Instale o Node.js.** Entre em [nodejs.org](https://nodejs.org), baixe a versão marcada como **LTS** e instale com as opções que já vêm marcadas. Se você já tem o Node.js, ele precisa ser 22.22.2 ou mais novo na versão 22, 24.15 ou mais novo na versão 24, ou 26 em diante.

2. **Baixe o jogo.** Use [este arquivo ZIP](https://github.com/PedroGasquez/stalgame/archive/refs/heads/claude/admiring-gates-vy8o2s.zip). Depois extraia tudo: no Windows, clique com o botão direito no arquivo e escolha **Extrair tudo**.

3. **Abra um terminal na pasta do jogo**, que é a pasta onde está o arquivo `package.json`.
   - No Windows: abra essa pasta no Explorador de Arquivos, clique na barra de endereço no alto da janela, apague o que está escrito, digite `cmd` e aperte Enter. Uma janela preta se abre.
   - No Mac: abra o aplicativo Terminal, digite `cd` e um espaço, arraste a pasta para dentro da janela e aperte Enter.

4. **Instale as peças do jogo.** Digite o comando abaixo, aperte Enter e espere terminar. Precisa de internet.

   ```sh
   npm install
   ```

5. **Ligue o jogo.**

   ```sh
   npm run dev
   ```

6. **Abra no navegador o endereço que aparecer** ao lado de "Local". Normalmente é `http://localhost:5173/`.

7. **Para desligar**, volte ao terminal e aperte Ctrl+C. Se ele perguntar se deseja finalizar, responda `S` e aperte Enter.

Para jogar outro dia, repita só os passos 3, 5 e 6. O terminal precisa ficar aberto enquanto você joga.

Se aparecer que `npm` não foi reconhecido, feche o terminal e abra outro. Se continuar, reinicie o PC.

## Como jogar no celular

O jogo roda no PC e o celular abre pelo Wi-Fi. Faça antes os passos 1 a 4 acima.

1. Conecte o PC e o celular na **mesma rede Wi-Fi**.

2. Se o jogo já estiver ligado no PC, desligue antes com Ctrl+C. Depois, no terminal, na pasta do jogo, use este comando no lugar de `npm run dev`:

   ```sh
   npm run celular
   ```

   Com ele, o jogo também continua abrindo no PC, no endereço "Local".

3. Se o Windows mostrar um aviso do firewall sobre o Node.js, marque **Redes privadas** e clique em **Permitir acesso**.

4. No navegador do celular, digite o endereço que aparecer ao lado de "Network", inteiro, com `http://` e o número do final. Ele se parece com `http://192.168.0.10:5173/`. Se aparecer mais de um, tente cada um.

Se a página não abrir no celular:

- No Windows, procure por **Permitir um aplicativo pelo Firewall do Windows** no menu Iniciar, clique em **Alterar configurações** e marque **Privada** na linha do Node.js. Se ele não estiver na lista, use **Permitir outro aplicativo** e escolha `C:\Program Files\nodejs\node.exe`.
- Nas configurações de Wi-Fi do Windows, confira se a rede está como **Rede privada**.
- Redes de visitantes costumam impedir que um aparelho veja o outro. Use a rede principal da casa.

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

## Como medir a fluidez (fps)

fps é quantas imagens o jogo desenha por segundo: quanto mais, mais suave. As metas são:

| Aparelho | Criaturas | Meta |
|---|---|---|
| PC comum | 300 | 60 fps |
| Celular mediano | 150 | 30 fps |

**Elas ainda não foram comprovadas em aparelhos reais**, e a sua medida ajuda. Não precisa instalar nada:

1. Abra o jogo com `?teste` no fim do endereço: `http://localhost:5173/?teste` no PC, ou o endereço "Network" com `?teste` no celular. Em um link do claude.ai, use `#teste` no lugar de `?teste`.
2. Embaixo das barras, no canto esquerdo, aparecem os fps, o número de criaturas e o botão **+150 criaturas**.
3. Aperte o botão uma vez no celular, ou duas vezes no PC. A partir daí o herói tem vida de sobra e não sobe de nível, para nada interromper a medida.
4. Espere uns 5 segundos e anote os fps e o número de criaturas. Se muitas já tiverem morrido, aperte o botão de novo. O máximo é 300.

O número não passa do limite da tela, que costuma ser 60. No celular, desligue a economia de bateria antes de medir, porque ela pode reduzir os fps. Para voltar ao jogo normal, abra o endereço sem `?teste`.

Os botões **Herói** e **Bulim**, logo abaixo, trocam o desenho entre a forma feita em código e a sprite, para comparar.

## Para quem programa

`npm run build` confere os tipos e gera a versão final em `dist/`. Ela precisa de um servidor: `npx vite preview` abre uma prévia.

| Comando | O que faz |
|---|---|
| `npm test` | testa as regras, a entrada e a interface |
| `npm run smoke` | gera o build e joga nele em um navegador de verdade, em 1280x720 e em 390x844 com toque. Leva cerca de um minuto |
| `npm run balance` | um jogador automático joga as sementes 1 a 20 e mostra uma tabela. Outras sementes: `npm run balance -- 21 40` |

O `smoke` precisa do Playwright instalado fora do projeto: `npm install --global playwright && playwright install chromium`. Se ele não for encontrado, rode com `NODE_PATH="$(npm root -g)"`. As capturas vão para `.smoke/`, ou para a pasta em `SMOKE_OUT`. Os fps que ele mostra só valem em uma máquina com placa de vídeo.

Com `?teste` no endereço, a página também expõe `window.__jogo` (`world`, `spawn(n)`, `fps()` e `sprites`).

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
| Maior golpe acima de 1.000, em partidas de mais de 8 min | todas | 15 de 15 | 18 de 18 |
| Vitórias | 20% a 60% | 9 de 20 (45%) | 8 de 20 (40%) |

Uma pessoa joga diferente do jogador automático, então a dificuldade ainda precisa ser sentida jogando.

## Créditos

Os modelos 3D do Aprendiz e do Bulim foram gerados com o [Tripo](https://www.tripo3d.ai), no plano gratuito, a partir de descrições próprias deste jogo. As cores do Bulim foram repintadas por código, e as sprites são feitas com `npm run sprites`.

Para refazer as sprites são precisos os arquivos dos modelos, que não ficam no repositório, e o Playwright instalado:

```bash
npm run sprites -- aprendiz-animado.glb heroi-parado --clip slash --from 0 --motion idle --yaw -90 --height 1.9 --units-per-frame 2.11 --petrol
```

```bash
npm run sprites -- aprendiz-animado.glb heroi-correr --clip run --from 0 --to 0.5806 --frames 12 --straighten Waist:25 --yaw -90 --height 1.9 --units-per-frame 2.11 --petrol
```

```bash
npm run sprites -- aprendiz-animado.glb heroi-atacar --clip slash --from 1.5 --to 2.05 --yaw -90 --height 1.9 --units-per-frame 2.11 --petrol
```

```bash
npm run sprites -- bulim-pintado.glb bulim --yaw -90 --height 1.3
```

Se os quadros do herói mudarem, a posição da lanterna (`LANTERN_AT`, em `src/view/sprites.ts`) precisa ser refeita com os números que `--joint R_Hand` mostra.

As páginas do Tripo indicam que modelos do plano gratuito são públicos e não podem ter uso comercial. Antes de ganhar dinheiro com o jogo, refaça essa arte num plano pago ou confirme com o Tripo.
