# Stalgame (nome provisório)

Roguelite de sobrevivência contra hordas que roda no navegador. No Vale do Sótão, objetos esquecidos ganham vida: você é um Aprendiz com uma lanterna e precisa resistir por 10 minutos, juntando XP, subindo de nível e vendo o dano ir de dezenas a milhares. Mundo, nomes e arte são originais.

Esta é a primeira etapa: o combate, com o herói (nas quatro classes) e as três criaturas em sprites. Você começa como Aprendiz e escolhe entre três classes (Espadachim, Mago e Arqueiro). Já existem 13 skills e três criaturas (Bulim, Novelo e Relojim). Há um campo de dia com criaturas calmas, um chefe no fim da partida (o Rei Guarda-Roupa), cartas de monstro, itens que caem em embrulhos, efeitos sonoros, música, ranking de tempo progresso guardado no aparelho e uma vila, a Vila Retalho, onde se gasta o que se juntou. O plano completo está em `docs/superpowers/specs/`.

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

## A vila

Aperte **Vila** na tela inicial, ou **Voltar para a vila** no fim de uma partida. **Jogar** e **Jogar de novo** continuam indo direto para a partida: a vila é um passeio, não um pedágio. Lá não há criaturas, e a partida não roda enquanto você está nela.

Ande pela praça com os mesmos controles da partida. Perto de alguém aparece o nome e o botão **Falar** (E, Enter ou Espaço). No celular, ou com o mouse, dá para tocar na pessoa: o herói vai até ela. Esc, ou o botão no canto, abre um menu pequeno: continuar, tela inicial e opções.

| Onde | Quem | O que faz |
|---|---|---|
| Forja | Mestre Dedal | melhora a arma de uma classe, de +0 a +10 |
| Ateliê | Dona Alfinete | mostra o álbum e costura o 3º e o 4º lugar de carta |
| Banca | Seu Retrós | troca cartas que sobram por retalhos |
| Mural | um quadro | o ranking |
| Portão do Vale | o portão | começa a partida (**Partir**) |

Botão, Vó Fita e um Bulim Manso só querem conversar. As falas mudam com o que você fez, e na primeira visita cada um explica o seu serviço.

- **Forja.** Cada classe tem a sua arma (Espada de Alfaiate, Cajado da Lanterna, Arco de Varal), e cada nível dá 5% a mais de dano enquanto o herói é daquela classe. O Aprendiz não tem arma. Até o +4 a martelada nunca falha e custa só sucata. Daí em diante custa também retalhos e pode falhar: a arma perde um nível, nunca abaixo de +4, e nunca quebra. A janela mostra a chance, o preço e o que a falha faz antes de você martelar. O resultado é guardado no momento do golpe; um toque ou tecla pula a cena.
- **Cartas.** São 2 lugares de início; o 3º e o 4º são costurados com sucata e retalhos.
- **Retalhos** vêm das cópias que sobram: Seu Retrós nunca leva uma carta encaixada nem a última de cada uma. Uma comum vale 1, uma dourada 5, a do Rei 10.

Na partida, o nome no alto ganha o nível da arma ("+7").

### Experimentar tudo de uma vez

Abra o jogo com `?teste&titulo` no fim do endereço, entre na **Vila** e aperte **Vila rica**, no canto (o botão só aparece lá). Você ganha sucata, retalhos e cartas em uma **cópia** do que está guardado: dá para forjar, costurar e trocar à vontade. Nada do que acontecer depois disso é gravado, nem partidas; recarregue a página para voltar ao seu jogo de verdade.

## Como jogar

| | PC | Celular |
|---|---|---|
| Andar | WASD ou setas | arraste o polegar na metade esquerda da tela |
| 1ª skill de botão (classe 10) | Q | botão da esquerda |
| 2ª skill de botão (classe 15) | E | botão da direita |
| Escolher um reforço | 1 a 4, ou clique | toque |
| Escolher o item de um embrulho | 1 a 3, ou clique | toque |
| Escolher a classe | 1 a 3, ou clique | toque |
| Pausar | Esc, ou o botão no canto | botão no canto |
| Falar com alguém na vila | E, Enter ou Espaço, ou clique na pessoa | botão **Falar**, ou toque na pessoa |
| Começar, abrir o álbum ou o ranking | Enter ou clique (Tab troca de botão) | toque |
| Ligar e desligar o som na tela inicial | clique no botão de som | toque |
| Encaixar e tirar cartas | Tab e Enter, ou clique; Esc volta | toque |
| Fechar a carta achada | Esc, ou clique | toque |
| Pular a cena da troca de classe | qualquer tecla | toque |

- O ataque básico e as skills automáticas saem sozinhos. As skills de botão miram sozinhas.
- Criaturas soltam XP (cristais), sucata e, às vezes, uma poção. Passe perto para recolher. De vez em quando uma deixa um [embrulho](#itens), que só abre se você chegar perto.
- O mesmo XP enche duas barras. Cada nível de **base** dá 1 ponto de atributo. Cada nível de **classe** dá uma escolha entre 3 reforços: atributos, aprender uma skill ou melhorar uma que você já tem, até o nível 5.
- No nível de classe 10, pouco depois de 2 minutos, você escolhe a classe. Ela vale até o fim da partida.
- A pausa tem opções para menos números, sem tremor, menos brilho, e liga e ajusta separadamente os efeitos e a música. Trocar de aba pausa o jogo e cala tudo.
- No alto, à esquerda, a janela do herói mostra a classe, a vida, a XP de base e de classe com porcentagem e as cartas encaixadas. Logo abaixo aparecem avisos curtos do que você pegou.
- Alguns Bulins só passeiam e não machucam. Se uma dessas criaturas calmas apanha, ela e as da mesma espécie por perto ficam bravas.
- As skills de botão que atacam têm um preparo curto: um círculo marca onde vão cair. Enquanto isso o herói anda mais devagar e não dá o ataque básico.

### Itens

Às vezes uma criatura derrotada deixa um **embrulho** no chão. Ele faz um som próprio, não é puxado pelo ímã e, na primeira vez de cada partida, um aviso explica o que é. Ao pegá-lo a partida para e você escolhe **1 entre 3 itens**, com as mesmas teclas e toques dos reforços. São 4 a 6 embrulhos por partida, o primeiro até cerca de 2:30, e o Rei deixa um com itens um nível acima.

O herói usa um item em cada um de **5 lugares**. Escolher de novo o que já usa melhora o item, até o nível 3, e a carta mostra de que valor para qual. Um item de um lugar já ocupado mostra o que sai ("Troca: Botas de Feltro nv. 2"). A pausa mostra os cinco lugares e o que cada item faz; na partida aparecem só os ícones, embaixo da janela do herói, e o fim da partida lista os que você usava.

| Lugar | Itens |
|---|---|
| Cabeça | Chapéu de Dedal (menos dano recebido), Touca de Dormir (cura aos poucos), Óculos de Lupa (crítico que também fere quem está perto) |
| Corpo | Colete Acolchoado (vida máxima), Capa de Cortina (velocidade), Avental de Bolsos (cada poção encurta a espera das skills) |
| Mãos | Luvas de Forno (dano), Dedeiras (velocidade de ataque), Luva de Ímã (puxa itens de mais longe) |
| Pés | Botas de Feltro (velocidade), Meias Grossas (menos dano de quem encosta), Patins de Carretel (rastro que fere) |
| Amuleto | Botão da Sorte (chance de crítico), Relógio de Bolso (skills voltam antes), Agulha Dourada (a cada 10 derrotas, um golpe em área) |

Os números de cada nível ficam em `src/sim/data.ts`, e o texto do jogo é escrito a partir deles. Os itens **valem só na partida**: cartas, sucata, retalhos e armas continuam sendo o que fica guardado.

Para ver sem esperar, abra o jogo com `?teste` no fim do endereço e aperte **Embrulho**: um cai ao lado do herói. A partida em que o botão foi usado não entra no ranking.

### O Rei Guarda-Roupa

Aos 7:50 o campo escurece um pouco e batem na madeira: o Rei Guarda-Roupa está chegando. Aos 8:00 ele cai do céu perto do herói, em cima da marca que aparece no chão. A barra dele fica no alto, com uma marca na metade, e uma seta na borda mostra para onde ele está quando sai da tela. Enquanto ele vive chegam menos criaturas.

| Golpe | Aviso | Como escapar |
|---|---|---|
| Investida: corre reto até o fim de uma faixa | a faixa no chão, ele se inclina para trás e uma dobradiça range | saia de lado |
| Chuva de cabides | círculos no chão e assobios | não fique no círculo |
| Invocação de Novelos | as portas tremem e rangem | limpe ou corra |

Depois da investida ele fica **tonto** por uns 2 segundos e leva 50% a mais de dano: é a hora de bater. Com metade da vida ele entra em **fúria**, uma vez: os intervalos diminuem, são duas investidas seguidas e mais cabides. Ao ser derrotado ele deixa XP, sucata, uma poção e sempre uma carta. A partida continua até os 10:00, e sobreviver continua sendo vitória. Se o tempo acaba com ele vivo, ele volta para o sótão.

Para enfrentá-lo sem esperar 8 minutos, abra o jogo com `?teste` no fim do endereço (veja [Como medir a fluidez](#como-medir-a-fluidez-fps)) e aperte **Chamar o Rei**: começa uma partida nova, pouco antes do aviso, com um herói de nível 20 e uma classe sorteada (quem já tem classe continua com ela). Essa partida não entra no ranking, mas as cartas achadas nela são guardadas.

### Cartas e álbum

Cada criatura pode, muito de vez em quando, deixar cair uma carta: uma comum ou, ainda mais rara, uma dourada. Ela cai com um feixe de luz e um som próprio, fica no chão e não é puxada: vá buscar. Há 2 espaços de início, e a [vila](#a-vila) costura até 4. Com um espaço livre, a carta encaixa na hora e já vale; senão, vai para o álbum. A mesma carta pode ocupar mais de um espaço se você tiver as cópias.

| Carta | Efeito enquanto encaixada |
|---|---|
| Bulim | +30 de vida máxima |
| Bulim Dourado | recupera 1 de vida a cada 8 criaturas derrotadas |
| Novelo | anda 8% mais rápido |
| Novelo Dourado | ataca 20% mais rápido |
| Relojim | +10% de dano |
| Relojim Dourado | o golpe crítico vale o triplo em vez do dobro |
| Rei Guarda-Roupa | recebe 12% menos dano |

A carta do Rei só cai dele, em 20% das derrotas; nas outras cai uma das comuns.

O **álbum** se abre na tela inicial e no fim de cada partida. Ele mostra as sete cartas (as que faltam, em silhueta, com uma pista), quantas você tem, o efeito, e deixa encaixar ou tirar. O que você mudar vale na próxima partida.

### O que fica guardado

O álbum, as cartas encaixadas, a sucata, os retalhos, os lugares de carta, o nível das armas e o ranking ficam guardados no próprio navegador (`localStorage`, na chave `stalgame.save`), e as opções da pausa em `stalgame.options`. Cada carta é guardada na hora em que é achada, e a sucata conforme é recolhida: morrer ou fechar a página não apaga nada. Não há conta nem servidor, então outro aparelho ou outro navegador começa do zero, e limpar os dados do site apaga o progresso. O endereço também conta: o que foi guardado em `localhost` não aparece no endereço "Network". Se o navegador não deixar guardar (por exemplo, em uma página isolada dentro de outra), o jogo funciona igual, mas o álbum dura só até a página ser fechada, e ele avisa.

### Ranking de tempo

Cada partida terminada entra no ranking guardado no aparelho: os 10 melhores no geral e os 10 de cada classe. Vale o maior tempo de sobrevivência; no empate (toda vitória é 10:00), vem primeiro quem derrotou o Rei, depois mais mortes e depois o maior golpe. A linha de quem o derrotou leva uma coroa; os resultados de antes dele continuam valendo, sem coroa. No fim da partida a sua linha aparece em destaque, com aviso de recorde quando for o caso; o ranking também se abre pela tela inicial. Partidas em que o botão **+150 criaturas**, **Chamar o Rei** ou **Embrulho** do modo de teste foi usado não contam. Não existe ranking entre jogadores pela internet.

### Sons

Todos os sons são sintetizados pelo próprio jogo, sem arquivos: golpe, crítico, itens, poção, carta caindo e carta achada, embrulho caindo, abrindo e item vestido, os efeitos dos Óculos de Lupa, do Avental e da Agulha (baixos e espaçados), subida de nível, troca de classe, preparo, cada skill de botão, dano recebido e os do Rei (as batidas do aviso, a queda, cada golpe, tonto, fúria e derrota). Eles só começam depois do primeiro toque ou tecla, porque os navegadores exigem isso. Há um limite de sons simultâneos, para uma multidão não virar barulho. 
A música também é feita por código, com melodias próprias: um tema calmo na tela inicial, no álbum e no ranking, um tema de campo que ganha camadas conforme a horda cresce, o tema do Rei, da chegada dele até a derrota ou o fim, o tema da vila, que entra e sai suave, e uma vinheta de vitória ou de derrota. A vila tem ainda os seus sons: martelo, sucesso, falha, costura, troca, o portão e o murmúrio de cada morador. Há ainda vento, pássaros e o riacho quando o herói está perto. A música tem volume próprio; vento, pássaros e riacho seguem o volume dos efeitos.

### Classes

| | Aprendiz | Espadachim | Mago | Arqueiro |
|---|---|---|---|---|
| Atributo principal | Força | Força | Mente | Agilidade |
| Ataque básico | luz da lanterna em 1 alvo | corte em leque, de perto, em vários | brasa em 1 alvo | flecha em 1 alvo, de mais longe |
| Automáticas | Lampejo | Redemoinho, Corte de Vento | Fagulhas, Vagalumes | Flecha Perfurante, Leque de Flechas |
| Q | - | Pancada no Chão | Chuva de Brasas | Tempestade de Flechas |
| E | - | Muralha de Pano | Círculo de Velas | Vento a Favor |

- O atributo principal aumenta o dano do ataque básico e de todas as skills da classe. Na troca, os pontos de Força do Aprendiz viram pontos do atributo principal da classe nova.
- Ao escolher a classe você ganha a skill do Q e escolhe uma das duas automáticas. A outra pode aparecer depois, nos níveis de classe. O Lampejo continua com você.
- O Espadachim recebe menos dano que os outros, porque precisa lutar de perto.

| Skill | O que faz |
|---|---|
| Lampejo | clarão que fere tudo em volta |
| Redemoinho | giro que fere e afasta tudo em volta |
| Corte de Vento | meia-lua que voa e atravessa as criaturas |
| Pancada no Chão | onda forte em volta, que empurra |
| Muralha de Pano | por alguns segundos você recebe bem menos dano e quem encosta se machuca |
| Fagulhas | rajada de golpes no mesmo alvo |
| Vagalumes | luzes que giram em volta e queimam quem encosta |
| Chuva de Brasas | fogo no maior grupo de criaturas |
| Círculo de Velas | fogo em volta, que empurra |
| Flecha Perfurante | flecha que atravessa uma fila inteira |
| Leque de Flechas | várias flechas abertas em cone |
| Tempestade de Flechas | chuva de flechas grande e longa no maior grupo |
| Vento a Favor | por alguns segundos você anda e ataca bem mais rápido |

Enquanto Muralha de Pano ou Vento a Favor estão ativos, o botão fica turquesa e mostra os segundos que faltam.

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

Com `?teste` a página vai direto para a partida, sem a tela inicial. Para vê-la assim mesmo, use `?teste&titulo`. As cartas achadas em um teste são guardadas como as outras.

O número não passa do limite da tela, que costuma ser 60. No celular, desligue a economia de bateria antes de medir, porque ela pode reduzir os fps. Para voltar ao jogo normal, abra o endereço sem `?teste`.

Os botões **Herói** e **Bulim**, logo abaixo, trocam o desenho entre a forma feita em código e a sprite, para comparar.

## Para quem programa

`npm run build` confere os tipos e gera a versão final em `dist/`. Ela precisa de um servidor: `npx vite preview` abre uma prévia.

| Comando | O que faz |
|---|---|
| `npm test` | testa as regras, a entrada e a interface |
| `npm run smoke` | gera o build e joga nele em um navegador de verdade, em 1280x720 e em 390x844 com toque, com as três classes: tela inicial, álbum, uma carta, o Rei, o progresso depois de recarregar, o preparo e a troca de classe. Na vila: andar, conversar, forjar com sucesso e com falha, costurar, trocar cartas, recarregar e sair pelo portão. Nos itens: um embrulho cai, é pego, um item é escolhido e outro troca de lugar. Também passa pelo ranking e desenha cada som e cada música fora de tempo real, medindo pico, volume médio e a emenda dos laços. Leva uns 6 minutos em uma máquina sem placa de vídeo, e menos com uma. `SMOKE_ONLY` roda só algumas partes (`pc`, `celular`, `vila-pc`, `vila-celular`, `itens-pc`, `itens-celular`, `normal`, `imagens`, `audio`, `fps`), para dividir o trabalho: `SMOKE_ONLY=vila-pc,vila-celular npm run smoke` |
| `npm run balance` | um jogador automático joga as sementes 1 a 40 com cada uma das três classes e as compara. Outras sementes: `npm run balance -- 41 80`. Uma classe só, com uma linha por partida: `npm run balance -- 1 20 mago` |

O `smoke` precisa do Playwright instalado fora do projeto: `npm install --global playwright && playwright install chromium`. Se ele não for encontrado, rode com `NODE_PATH="$(npm root -g)"`. As capturas vão para `.smoke/`, ou para a pasta em `SMOKE_OUT`. Os fps que ele mostra só valem em uma máquina com placa de vídeo. Em uma máquina lenta ou ocupada ele passa dos dois minutos; aumente a espera com `SMOKE_PATIENCE=60000`.

Com `?teste` no endereço, a página também expõe `window.__jogo` (`world`, `spawn(n)`, `callKing(classe)`, `parcel()`, `dangers()`, `fps()`, `sprites`, `measureSounds()`, `measureMusic()` e, para a vila, `screen`, `village`, `stand(quem)`, `at(x, y)` e `roll`, que fixa o sorteio da forja).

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
| XP para subir | base: 25, x1,35 por nível; classe: 12, x1,34 por nível |
| Ímã de itens | 3 un |
| Vagalumes | alcançam 1,4 un além do corpo da criatura |
| Círculo de Velas | empurra 0,4 un por golpe |
| Rei Guarda-Roupa (às 8:00) | 65.000 de vida, 400 de XP; toque 12, queda 20, investida 30, cabide 18 |
| Invocação do Rei | 6 Novelos, 9 na fúria |
| Carta Rei Guarda-Roupa | 12% menos dano; cai em 20% das derrotas dele |

O jogador automático mantém distância das criaturas (o Espadachim chega perto o bastante para cortar), recolhe itens quando está livre, escolhe os reforços ao acaso e usa as skills assim que ficam prontas. Do Rei, ele sai da faixa e dos círculos depois de um tempo de reação (0,2 a 0,4 s), bate quando ele está tonto e não se afasta além do alcance.

Sem cartas encaixadas, em 80 partidas por classe com sementes que não serviram ao ajuste (2001 a 2080):

| Classe | Vitórias | Chegaram ao Rei | Derrotaram o Rei | Luta vencida (a do meio de cada grupo de 16) |
|---|---|---|---|---|
| Espadachim | 32 de 80 (40%) | 66 | 40 de 66 (61%) | 53 a 60 s |
| Mago | 31 de 80 (39%) | 49 | 37 de 49 (76%) | 57 a 77 s |
| Arqueiro | 27 de 80 (34%) | 60 | 49 de 60 (82%) | 39 a 48 s |

As metas são:

- 20% a 60% de vitórias em cada classe, sem cartas, com no máximo 20 pontos entre elas: cumprida no conjunto (6 pontos). Em grupos de 16 partidas a diferença passa de 20 pontos em três dos cinco.
- derrotar o Rei em 40% a 80% das vezes que o encontra: cumprida com o Espadachim e o Mago; o **Arqueiro passa do teto (82%)**, porque o jogador automático nunca é acertado pela investida e quase nunca pelos cabides, e à distância quase só a horda o ameaça.
- luta de 30 a 80 s: 111 das 126 lutas vencidas, com a do meio em uns 54 s.

O nível de classe 10 chega entre 1:55 e 2:51, e o 15, por volta de 4:10.

Com 2 cartas já encaixadas, nenhuma classe deve passar de cerca de 80% de vitórias. Os pares com a Carta Rei Guarda-Roupa, em 12 partidas por classe (sementes 1101 a 1112, uma amostra pequena):

| Carta Rei com | Espadachim | Mago | Arqueiro |
|---|---|---|---|
| Bulim | 58% | 58% | 50% |
| Bulim Dourado | 58% | 58% | 58% |
| Novelo | 58% | 67% | 17% |
| Novelo Dourado | 50% | 50% | 50% |
| Relojim | 50% | 33% | 33% |
| Relojim Dourado | 33% | 58% | 33% |

Os outros pares foram medidos antes de o Rei existir. Os dois mais fortes, medidos de novo com ele em 32 partidas por classe (1101 a 1132), ficaram em 56%, 50% e 50% (Bulim Dourado e Novelo Dourado) e em 56%, 50% e 44% (Bulim e Novelo Dourado). Os 11 mais fortes, então, em 80 partidas por classe (sementes 1101 a 1180):

| Cartas | Espadachim | Mago | Arqueiro |
|---|---|---|---|
| Bulim Dourado e Novelo Dourado | 79% | 44% | 53% |
| Bulim e Novelo Dourado | 74% | 43% | 51% |
| Bulim Dourado e Relojim | 71% | 53% | 49% |
| Novelo Dourado e Relojim | 71% | 53% | 53% |
| Bulim e Relojim | 70% | 51% | 53% |
| Bulim Dourado e Novelo | 61% | 45% | 38% |
| Bulim e Bulim | 60% | 44% | 53% |
| Bulim Dourado e Relojim Dourado | 59% | 44% | 49% |
| Novelo Dourado e Novelo Dourado | 55% | 53% | 55% |
| Novelo Dourado e Relojim Dourado | 46% | 40% | 35% |
| Relojim e Relojim | 43% | 46% | 36% |

Bulim Dourado repetido, em outras 80 partidas das mesmas sementes: 73%, 45% e 55%. Os outros pares foram vistos só em uma busca curta (8 partidas por classe), sem sinal de passar do limite. O Relojim Dourado é a dourada mais fraca: o par com o Novelo Dourado fica abaixo de vários pares comuns.

Para repetir: `npm run balance -- 801 840`, ou com cartas, `npm run balance -- 1101 1120 cartas=bulim,relojim`.

Uma pessoa joga diferente do jogador automático, então a dificuldade ainda precisa ser sentida jogando.

### A vila: preços e força

Sem nada comprado a partida é a mesma de antes da vila, passo a passo (`tests/gear.test.ts` compara com números tirados antes dela).

Cada nível de arma dá 5% a mais de dano. Uma partida rende ao jogador automático entre 500 e 1.000 de sucata (mais com arma melhor; o Mago é o que menos junta) e, em cartas repetidas, uns 4 a 7 retalhos.

| Arma | Chance | Sucata | Retalhos | Tentativas, em média | Sucata esperada | Retalhos esperados | Sucata somada | Retalhos somados |
|---|---|---|---|---|---|---|---|---|
| +1 | 100% | 200 | 0 | 1 | 200 | 0 | 200 | 0 |
| +2 | 100% | 400 | 0 | 1 | 400 | 0 | 600 | 0 |
| +3 | 100% | 600 | 0 | 1 | 600 | 0 | 1.200 | 0 |
| +4 | 100% | 800 | 0 | 1 | 800 | 0 | 2.000 | 0 |
| +5 | 80% | 800 | 1 | 1,3 | 1.000 | 1,3 | 3.000 | 1,3 |
| +6 | 70% | 800 | 1 | 2 | 1.571 | 2 | 4.571 | 3 |
| +7 | 60% | 850 | 2 | 3 | 2.464 | 5 | 7.036 | 8 |
| +8 | 50% | 850 | 2 | 5 | 4.164 | 9 | 11.200 | 17 |
| +9 | 45% | 900 | 3 | 8 | 7.090 | 17 | 18.290 | 34 |
| +10 | 40% | 900 | 4 | 15 | 12.885 | 36 | 31.174 | 70 |

"Esperado" conta as falhas: o preço é pago do mesmo jeito e o nível perdido precisa ser refeito. Com os dois lugares de carta (2.400 de sucata e 25 retalhos), uma classe completa sai em média por 33.600 de sucata e 95 retalhos, o que dá de 34 a 42 partidas conforme a classe. A primeira melhoria cabe na primeira partida e o +4 leva 3 ou 4. Os retalhos sobram antes da sucata. A sorte pesa: em cada dez jogadores, um chega ao +10 gastando até 10.400 de sucata, a metade com até 24.200 e nove com até 61.450 (mais de 70 partidas), sem contar os lugares.

Vitórias medidas com sementes que não serviram ao ajuste:

| Condição | Espadachim | Mago | Arqueiro | Meta |
|---|---|---|---|---|
| +0, sem cartas (3001 a 3024) | 33% | 29% | 25% | 20% a 60% |
| +4, sem cartas (2001 a 2024 e 3101 a 3124) | 60% | 67% | 69% | 55% a 80% |
| +4, com Bulim e Relojim (3301 a 3320) | **90%** | 60% | 55% | 55% a 80% |
| +10, Bulim Dourado, Novelo Dourado, Relojim Dourado e Rei (2101 a 2120 e 3201 a 3224) | **98%** | 84% | 93% | até uns 95% |
| +10, Bulim, Novelo, Relojim e Relojim Dourado (3401 a 3420) | 90% | 75% | 85% | até uns 95% |

O que não se cumpre: o **Espadachim passa das metas com cartas de defesa**. Ele já vence 95% com +0 e as quatro melhores cartas (20 partidas), então não é o nível da arma que o leva lá; mudar as cartas mudaria também o jogo sem a vila. E com arma melhor o jogador automático derrota o Rei quase sempre (de 80% a 100%).

Para repetir: `npm run balance -- 3101 3124 armas=4`, ou `npm run balance -- 3201 3224 armas=10 espacos=4 cartas=bulimDourado,noveloDourado,relojimDourado,rei`.

## Créditos

Os modelos 3D do Aprendiz e do Bulim foram gerados com o [Tripo](https://www.tripo3d.ai), no plano gratuito, a partir de descrições próprias deste jogo. Todo o resto é feito por código, em `scripts/bake/`: as roupas do Espadachim, do Mago e do Arqueiro, o Novelo, o Relojim, os movimentos, o balanço dos panos e as cores.

As sprites são fotos desses modelos em 8 direções, com a mesma luz do jogo. Para refazê-las são precisos o Playwright instalado e uma pasta com `aprendiz-animado.glb` e `bulim-pintado.glb`, que não ficam no repositório:

```bash
npm run sprites -- pasta-dos-modelos
```

Leva uns 6 minutos. Para refazer só alguns, diga os nomes: `npm run sprites -- pasta-dos-modelos mago relojim`. Os nomes são `aprendiz`, `espadachim`, `mago`, `arqueiro`, `bulim`, `novelo`, `relojim` e `rei` (as cinco folhas dele, feitas por código em `scripts/bake/rei.mjs`; sozinho leva cerca de 1 minuto). Se a luz mudar em `src/view/light.ts`, refaça todos.

As páginas do Tripo indicam que modelos do plano gratuito são públicos e não podem ter uso comercial. Antes de ganhar dinheiro com o jogo, refaça essa arte num plano pago ou confirme com o Tripo.
