# Stalgame (nome provisório)

Roguelite de sobrevivência contra hordas que roda no navegador. No Vale do Sótão, objetos esquecidos ganham vida: você é um Aprendiz com uma lanterna e precisa resistir por 10 minutos, juntando XP, subindo de nível e vendo o dano ir de dezenas a milhares. Mundo, nomes e arte são originais.

Esta é a primeira etapa: o combate, com o herói (nas quatro classes) e as criaturas do sótão. Você começa como Aprendiz e escolhe entre três classes (Espadachim, Mago e Arqueiro). Já existem 13 skills e seis criaturas (Bulim, Novelo, Relojim, Valete Rasgado, Lebre Remendada e Sopeira de Garfos). Há um campo de dia com criaturas calmas, dois chefes (a marionete Dona Fiapo no meio e o Rei Guarda-Roupa no fim), cartas de monstro, itens que caem em embrulhos, efeitos sonoros, música, ranking de tempo progresso guardado no aparelho e uma vila, a Vila Retalho, onde se gasta o que se juntou. O plano completo está em `docs/superpowers/specs/`.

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

### O baralho rasgado

Três criaturas novas chegam com o tempo, e todo golpe forte delas avisa antes.

| Criatura | Entra | O que faz | Como escapar |
|---|---|---|---|
| Valete Rasgado | 1:30 | marcha numa fileira de 5, para, aponta a agulha e avança reto | saia da linha marcada no chão; depois do avanço a fileira fica parada |
| Lebre Remendada | 2:30 | salta sobre um círculo marcado no chão | não fique parado; ao cair ela descansa |
| Sopeira de Garfos | 4:00 | lenta e muito resistente, deixa poças ferventes | contorne; ela vale muito XP |

A cada 60 a 80 segundos, a partir de 1:00, uma criatura vem **coroada**: maior, com 8 vezes a vida e contorno dourado. Ao cair ela solta uma chuva de sucata e XP, e um embrulho a cada dois campeões.

### Dona Fiapo, a marionete

Aos 4:50 ouve-se uma caixinha de música desafinada: aos 5:00 Dona Fiapo desce pelos fios. A vida dela aparece na mesma linha fina do Rei, no pé da tela, com o rosto dela.

| Golpe | Aviso | Como escapar |
|---|---|---|
| Fios: linhas cortam o chão | as linhas aparecem 1 s antes e as cordas apertam | saia de cima das linhas |
| Boneco puxado: ela é arrancada do chão e cai sobre o herói | uma sombra marcada | saia da sombra |
| Titereira: prende fios em criaturas, que correm mais | os fios aparecem | um golpe forte nela solta todas |

Depois de cair sobre a sombra ela fica 2 s **tonta** e leva 50% a mais de dano. Com metade da vida entra em fúria e os golpes vêm em dupla. Vencida, deixa sucata, um embrulho melhorado e, em 20% das vezes, a carta dela. Se não for vencida até 7:30, os fios a recolhem, sem prêmio.

### Mais recompensa

- **Sequência.** Derrotas com menos de 2,5 s entre si contam. A partir de 5 aparece um contador pequeno na borda direita, sob a sucata. Em 25, 50, 100, 200 e 400 há um degrau, com nome e um som um tom acima do anterior, e +10% de XP por degrau enquanto a sequência durar.
- **Ímã dourado.** Raro no chão: pegue e todo o XP do campo vem de uma vez.
- **Embrulho de sorte.** Alguns embrulhos têm fita dourada: você leva 2 dos 3 itens, e de vez em quando os 3. O laço treme antes de abrir; um toque ou tecla pula a espera.
- **Subir de nível** empurra as criaturas próximas.
- **Fim da partida.** Os números contam para cima, com os recordes batidos marcados. Um toque ou tecla pula a contagem.

### O Rei Guarda-Roupa

Aos 7:50 o campo escurece um pouco e batem na madeira: o Rei Guarda-Roupa está chegando. Aos 8:00 ele cai do céu perto do herói, em cima da marca que aparece no chão. A vida dele aparece numa linha fina no pé da tela, com o rosto dele e uma marca na metade, e uma seta na borda mostra para onde ele está quando sai da tela. Enquanto ele vive chegam menos criaturas.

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
| Valete Rasgado | +6% de chance de golpe crítico |
| Valete Rasgado Dourado | recebe 25% menos dano de quem encosta |
| Lebre Remendada | recupera 0,6 de vida por segundo |
| Lebre Remendada Dourada | skills esperam 14% menos |
| Sopeira de Garfos | +10% de XP |
| Sopeira de Garfos Dourada | +12% de dano e anda 5% mais rápido |
| Dona Fiapo | ataca 12% e anda 6% mais rápido |
| Rei Guarda-Roupa | recebe 12% menos dano |

A carta do Rei só cai dele, em 20% das derrotas; nas outras cai uma das comuns.

O **álbum** se abre na tela inicial e no fim de cada partida. Ele mostra as 14 cartas (as que faltam, em silhueta, com uma pista), quantas você tem, o efeito, e deixa encaixar ou tirar. O que você mudar vale na próxima partida.

### O que fica guardado

O álbum, as cartas encaixadas, a sucata, os retalhos, os lugares de carta, o nível das armas e o ranking ficam guardados no próprio navegador (`localStorage`, na chave `stalgame.save`), e as opções da pausa em `stalgame.options`. Cada carta é guardada na hora em que é achada, e a sucata conforme é recolhida: morrer ou fechar a página não apaga nada. Não há conta nem servidor, então outro aparelho ou outro navegador começa do zero, e limpar os dados do site apaga o progresso. O endereço também conta: o que foi guardado em `localhost` não aparece no endereço "Network". Se o navegador não deixar guardar (por exemplo, em uma página isolada dentro de outra), o jogo funciona igual, mas o álbum dura só até a página ser fechada, e ele avisa.

### Ranking de tempo

Cada partida terminada entra no ranking guardado no aparelho: os 10 melhores no geral e os 10 de cada classe. Vale o maior tempo de sobrevivência; no empate (toda vitória é 10:00), vem primeiro quem derrotou o Rei, depois mais mortes e depois o maior golpe. A linha de quem o derrotou leva uma coroa; os resultados de antes dele continuam valendo, sem coroa. No fim da partida a sua linha aparece em destaque, com aviso de recorde quando for o caso; o ranking também se abre pela tela inicial. Partidas em que o botão **+150 criaturas**, **Chamar o Rei**, **Embrulho** ou um dos de **Novidades** (Dona Fiapo, Campeão, Valetes, Ímã, Sorte) do modo de teste foi usado não contam. Não existe ranking entre jogadores pela internet.

### Sons

Todos os sons são sintetizados pelo próprio jogo, sem arquivos: golpe, crítico, itens, poção, carta caindo e carta achada, embrulho caindo, abrindo e item vestido, os efeitos dos Óculos de Lupa, do Avental e da Agulha (baixos e espaçados), subida de nível, troca de classe, preparo, cada skill de botão, dano recebido os do Rei (as batidas do aviso, a queda, cada golpe, tonto, fúria e derrota), o aviso e a queda de cada criatura nova e do campeão, a voz de madeira e caixinha de música de Dona Fiapo, o degrau da sequência, as notas do ímã dourado e o embrulho de sorte. Eles só começam depois do primeiro toque ou tecla, porque os navegadores exigem isso. Há um limite de sons simultâneos, para uma multidão não virar barulho. 
A música também é feita por código, com melodias próprias: um tema calmo na tela inicial, no álbum e no ranking, um tema de campo que ganha camadas conforme a horda cresce, o tema do Rei, da chegada dele até a derrota ou o fim, o de Dona Fiapo (uma valsa torta de caixinha de música), o tema da vila, que entra e sai suave, e uma vinheta de vitória ou de derrota. A vila tem ainda os seus sons: martelo, sucesso, falha, costura, troca, o portão e o murmúrio de cada morador. Há ainda vento, pássaros e o riacho quando o herói está perto. A música tem volume próprio; vento, pássaros e riacho seguem o volume dos efeitos.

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
| `npm run smoke` | gera o build e joga nele em um navegador de verdade, em 1280x720 e em 390x844 com toque, com as três classes: tela inicial, álbum, uma carta, o Rei, o progresso depois de recarregar, o preparo e a troca de classe. Na vila: andar, conversar, forjar com sucesso e com falha, costurar, trocar cartas, recarregar e sair pelo portão. Nos itens: um embrulho cai, é pego, um item é escolhido e outro troca de lugar. No baralho: a fileira de Valetes, um campeão, a sequência, o ímã dourado e um embrulho de sorte; e a luta com Dona Fiapo até o fim da partida. Também passa pelo ranking e desenha cada som e cada música fora de tempo real, medindo pico, volume médio e a emenda dos laços. Leva uns 6 minutos em uma máquina sem placa de vídeo, e menos com uma. `SMOKE_ONLY` roda só algumas partes (`pc`, `celular`, `vila-pc`, `vila-celular`, `itens-pc`, `itens-celular`, `baralho-pc`, `baralho-celular`, `fiapo-pc`, `fiapo-celular`, `normal`, `imagens`, `audio`, `fps`), para dividir o trabalho: `SMOKE_ONLY=vila-pc,vila-celular npm run smoke` |
| `npm run balance` | um jogador automático joga as sementes 1 a 40 com cada uma das três classes e as compara. Outras sementes: `npm run balance -- 41 80`. Uma classe só, com uma linha por partida: `npm run balance -- 1 20 mago` |

O `smoke` precisa do Playwright instalado fora do projeto: `npm install --global playwright && playwright install chromium`. Se ele não for encontrado, rode com `NODE_PATH="$(npm root -g)"`. As capturas vão para `.smoke/`, ou para a pasta em `SMOKE_OUT`. Os fps que ele mostra só valem em uma máquina com placa de vídeo. Em uma máquina lenta ou ocupada ele passa dos dois minutos; aumente a espera com `SMOKE_PATIENCE=60000`.

Com `?teste` no endereço, a página também expõe `window.__jogo` (`world`, `spawn(n)`, `callKing(classe)`, `parcel()`, `dangers()`, `fps()`, `sprites`, `measureSounds()`, `measureMusic()` e, para a vila, `screen`, `village`, `stand(quem)`, `at(x, y)` e `roll`, que fixa o sorteio da forja).

## Balanceamento

Todos os números ficam em `src/sim/data.ts`. Valores finais desta etapa:

| | Valor |
|---|---|
| Herói | 110 de vida, velocidade 5,1 |
| Bulim (desde o início) | 10 de vida, 4,5 de dano, 3 de XP |
| Novelo (desde 1 min) | 10 de vida, 4,5 de dano, 3 de XP |
| Relojim (desde 3 min) | 45 de vida, 11 de dano, 8 de XP |
| Vida das criaturas | x1,39 por minuto |
| Criaturas por segundo | 0,4 no início, +1,2 por minuto, até 300 vivas |
| Dano do herói | 12, x1,2 por nível de base e +10% por ponto do atributo |
| Crítico | 5% +1% por Sorte, dano em dobro |
| XP para subir | base: 25, x1,35 por nível; classe: 12, x1,34 por nível |
| Ímã de itens | 3 un |
| Vagalumes | alcançam 1,4 un além do corpo da criatura |
| Círculo de Velas | empurra 0,4 un por golpe |
| Rei Guarda-Roupa (às 8:00) | 100.000 de vida, 400 de XP; toque 12, queda 20, investida 30, cabide 18 |
| Invocação do Rei | 6 Novelos, 9 na fúria |
| Carta Rei Guarda-Roupa | 12% menos dano; cai em 20% das derrotas dele |
| Espadachim | recebe 55% do dano de contato |
| Embrulhos | o primeiro entre 1:00 e 2:10, os outros de 105 a 150 s depois do anterior, até 5 da horda, mais 1 do Rei |

O jogador automático mantém distância das criaturas (o Espadachim chega perto o bastante para cortar), recolhe itens quando está livre, vai atrás de cartas e embrulhos, escolhe o item que mais serve à classe (melhorar o que tem conta), escolhe os reforços ao acaso e usa as skills assim que ficam prontas. Do Rei, ele sai da faixa e dos círculos depois de um tempo de reação (0,2 a 0,4 s), bate quando ele está tonto e não se afasta além do alcance.

Os itens deixam o herói bem mais forte, então as criaturas ficaram mais duras para compensar. Sem cartas nem forja, com os embrulhos, em 48 partidas por classe com sementes que não serviram ao ajuste (12001 a 12048):

| Classe | Vitórias | Chegaram ao Rei | Derrotaram o Rei | Luta vencida (a do meio) |
|---|---|---|---|---|
| Espadachim | 17 de 48 (35%) | 41 | 19 de 41 (46%) | 77 s |
| Mago | 26 de 48 (54%) | 38 | 25 de 38 (66%) | 81 s |
| Arqueiro | 26 de 48 (54%) | 37 | 29 de 37 (78%) | 57 s |

- 20% a 60% de vitórias em cada classe, com no máximo 20 pontos entre elas: cumprida (19 pontos, no limite).
- derrotar o Rei em 40% a 80% das vezes que o encontra: cumprida.
- luta de 30 a 80 s: **não se cumpre por inteiro**. Só 48 das 73 lutas vencidas ficam nesse intervalo, a do meio dura 74 s e a mais longa, 114 s. O Rei ganhou vida para não cair sempre diante de um herói com itens.
- embrulhos: 4,4 caem por partida (5 ou 6 nas vitórias), o primeiro entre 1:00 e 2:10, e nenhuma partida ficou sem.

O nível de classe 10 chega entre 1:58 e 2:59, e o 15, por volta de 4:10.

**Cada item sozinho.** A meta é nenhum somar mais de cerca de 15 pontos de vitórias. Cada um foi posto no herói no nível 2 desde o começo, sem embrulhos e com armas +6 (para a base não ficar perto de zero), em 30 partidas por classe (14001 a 14030). Base sem item: 49%.

| Item | Pontos a mais | Item | Pontos a mais |
|---|---|---|---|
| Chapéu de Dedal | +10 | Dedeiras | +7 |
| Touca de Dormir | +11 | Luva de Ímã | +17 |
| Óculos de Lupa | +11 | Botas de Feltro | +7 |
| Colete Acolchoado | +17 | Meias Grossas | +17 |
| Capa de Cortina | +5 | Patins de Carretel | +14 |
| Avental de Bolsos | +13 | Botão da Sorte | +2 |
| Luvas de Forno | +7 | Relógio de Bolso | +17 |
| | | Agulha Dourada | +10 |

Com 90 partidas de cada lado, a margem é de uns 10 pontos. O nível 3 não foi medido sozinho.

Com 2 cartas já encaixadas, nenhuma classe deve passar de cerca de 80% de vitórias. Os pares mais fortes de antes, medidos de novo com os itens em 30 partidas por classe (15001 a 15030):

| Cartas | Espadachim | Mago | Arqueiro |
|---|---|---|---|
| Bulim Dourado e Novelo Dourado | 60% | 50% | 77% |
| Bulim e Novelo Dourado | 57% | 50% | 73% |
| Bulim Dourado e Relojim | 47% | 40% | 57% |
| Novelo Dourado e Relojim | 40% | 60% | 57% |
| Bulim e Relojim | 43% | 40% | 50% |
| Rei e Bulim | 70% | 43% | 73% |
| Rei e Bulim Dourado | 70% | 43% | 73% |

Os outros pares não foram medidos de novo.

O custo: com 300 criaturas vivas, os cinco itens especiais ao mesmo tempo (um em cada lugar) levam o passo da simulação de cerca de 0,31 para 0,37 ms, em média, numa máquina sem placa de vídeo.

Para repetir: `npm run balance -- 12001 12048`, com um item só `npm run balance -- 14001 14030 armas=6 itens=meiasGrossas:2`, sem embrulhos `embrulhos=nao`, ou com cartas, `npm run balance -- 15001 15030 cartas=bulim,relojim`.

Uma pessoa joga diferente do jogador automático, então a dificuldade ainda precisa ser sentida jogando.

### A vila: preços e força

Sem nada comprado e sem pegar embrulho, os itens não mudam a partida: isso foi conferido passo a passo com os números de antes deles, e `tests/gear.test.ts` guarda agora os das criaturas atuais.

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

"Esperado" conta as falhas: o preço é pago do mesmo jeito e o nível perdido precisa ser refeito. Com os dois lugares de carta (2.400 de sucata e 25 retalhos), uma classe completa sai em média por 33.600 de sucata e 95 retalhos, o que dá de 35 a 47 partidas conforme a classe e a arma. A primeira melhoria cabe na primeira partida e o +4 leva 3 ou 4. Os retalhos sobram antes da sucata. A sorte pesa: em cada dez jogadores, um chega ao +10 gastando até 10.400 de sucata, a metade com até 24.200 e nove com até 61.450 (mais de 70 partidas), sem contar os lugares.

Vitórias medidas com os itens, em 40 partidas por classe com sementes que não serviram ao ajuste (13001 a 13040):

| Condição | Espadachim | Mago | Arqueiro | Meta |
|---|---|---|---|---|
| +4, sem cartas | 60% | 57% | 65% | 55% a 80% |
| +4, com Bulim e Relojim | 70% | 60% | **83%** | 55% a 80% |
| +0, Bulim Dourado, Novelo Dourado, Relojim Dourado e Rei | 78% | 55% | 75% | até uns 90% |
| +10, as mesmas quatro cartas | **98%** | 68% | 88% | até uns 95% |

O que não se cumpre: o Espadachim com +10 e as quatro melhores cartas quase sempre vence (39 de 40), e o Arqueiro com +4 e duas cartas passa um pouco do teto.

Para repetir: `npm run balance -- 13001 13040 armas=4`, ou `npm run balance -- 13001 13040 armas=10 espacos=4 cartas=bulimDourado,noveloDourado,relojimDourado,rei`.

## Créditos

Os modelos 3D do Aprendiz e do Bulim foram gerados com o [Tripo](https://www.tripo3d.ai), no plano gratuito, a partir de descrições próprias deste jogo. Todo o resto é feito por código, em `scripts/bake/`: as roupas do Espadachim, do Mago e do Arqueiro, o Novelo, o Relojim, os movimentos, o balanço dos panos e as cores.

As sprites são fotos desses modelos em 8 direções, com a mesma luz do jogo. Para refazê-las são precisos o Playwright instalado e uma pasta com `aprendiz-animado.glb` e `bulim-pintado.glb`, que não ficam no repositório:

```bash
npm run sprites -- pasta-dos-modelos
```

Leva uns 6 minutos. Para refazer só alguns, diga os nomes: `npm run sprites -- pasta-dos-modelos mago relojim`. Os nomes são `aprendiz`, `espadachim`, `mago`, `arqueiro`, `bulim`, `novelo`, `relojim` e `rei` (as cinco folhas dele, feitas por código em `scripts/bake/rei.mjs`; sozinho leva cerca de 1 minuto). Se a luz mudar em `src/view/light.ts`, refaça todos.

As páginas do Tripo indicam que modelos do plano gratuito são públicos e não podem ter uso comercial. Antes de ganhar dinheiro com o jogo, refaça essa arte num plano pago ou confirme com o Tripo.
