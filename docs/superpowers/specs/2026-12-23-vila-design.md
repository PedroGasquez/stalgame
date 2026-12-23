# Vila Retalho

Pedido do usuário (23/12): "criar a vila". Base já aprovada em `2026-12-22-stalgame-design.md`: álbum de cartas, espaços extras de carta (até 4) e forja que melhora a arma inicial de cada classe para sempre; acima de +4 pode falhar e perder um nível, mas nunca destrói a arma; carta repetida vira material. O que está marcado com (*) é decisão de quem escreveu, aberta a mudança.

**Intenção.** A sensação antiga de voltar da caçada para a cidade: música calma, gente conhecida, gastar o que se juntou, ouvir o martelo e torcer para a arma não falhar, e sair pelo portão mais forte. Criação nossa: nada de recriar cidade, morador, loja, janela, som ou frase de outro jogo.

**Seria fracasso:** a vila virar um caminho obrigatório entre o jogador e a próxima partida; um menu com casas atrás; não saber com quem falar para gastar sucata; perder um item sem ter sido avisado do risco.

## O lugar (*)
- Uma praça pequena por onde se anda com o herói, com os mesmos controles da partida. Cabe em cerca de 44 por 32 unidades; de ponta a ponta em menos de 9 s. Sem criaturas e sem perigo.
- Fica no mesmo sótão: casas feitas de coisas esquecidas (máquina de costura, chaleira, caixa de chapéu, livro aberto como telhado), varais de roupa, luzinhas, um carretel como poço. Fim de tarde, mais quente que o campo, janelas acesas.
- Chega-se por **Vila** na tela inicial e por **Voltar para a vila** no fim da partida. **Jogar** e **Jogar de novo** continuam indo direto para a partida.

| Lugar | Quem | O que faz |
|---|---|---|
| Forja | Mestre Dedal | melhora a arma |
| Ateliê | Dona Alfinete | álbum, e costura espaços de carta |
| Banca | Seu Retrós | troca cartas repetidas por retalhos |
| Mural | (quadro) | ranking |
| Portão do Vale | (portão) | começa a partida |

Mais dois ou três moradores só para conversar, entre eles um Bulim manso. As falas são curtas (até 90 letras), com humor, e algumas mudam com o que o jogador fez: primeira visita, Rei derrotado, arma no máximo, a última partida.

Perto de alguém aparece o nome e o botão **Falar** (tecla E, Enter ou Espaço; no celular, um botão grande, ou tocar na pessoa). O Portão pede só um toque: "Partir".

## Forja (*)
- Uma arma por classe (Espada de Alfaiate, Cajado da Lanterna, Arco de Varal), de +0 a +10. O Aprendiz não tem arma. Cada nível dá mais dano (`FORGE.damagePerLevel`) enquanto o herói é daquela classe.
- Até +4 nunca falha e custa só sucata. De +5 em diante custa também retalhos e tem chance de falhar; na falha perde um nível, nunca abaixo de +4 e nunca a arma. A tela mostra a chance, o preço e o que acontece na falha **antes** de martelar.
- Três batidas de martelo e um instante de espera antes do resultado; um toque pula. Sucesso e falha têm som e cena próprios. O resultado já está salvo quando a cena começa.
- A arma mostra o nível na partida: brilho discreto em +5 e em +8, vivo em +10. O nome no alto mostra "+7".

## Cartas (*)
- 2 espaços de início. O 3º e o 4º são costurados por Dona Alfinete, com sucata e retalhos.
- Seu Retrós troca cópias que sobram por retalhos: comum, Dourada e a do Rei valem diferente (`SCRAP`). Nunca aceita uma cópia encaixada nem a última. Botão para trocar uma e para trocar todas as que sobram, com o total antes de confirmar.

## O que se guarda
Além do de hoje: `retalhos`, `slots`, `weapons` (nível por classe), `visits`. Um jogo guardado de hoje abre sem perder nada, com a sucata que já tem.

## Som
Tema da vila, original, calmo e acolhedor, com um motivo que se lembra; entra e sai suave. Sons: martelo, sucesso, falha, costura de espaço, troca, fala dos moradores (murmúrio curto e baixo), portão.

## Metas
- Sem nada comprado o jogo fica como está hoje (mesmas partidas do jogador automático, resultado idêntico).
- A primeira melhoria cabe no que se ganha na primeira partida; +4 em uma classe em 3 a 5 partidas; tudo de uma classe, com os 4 espaços, em 25 a 45 partidas. Números tirados do que o jogador automático ganha de sucata e cartas.
- Com arma +4: 55% a 80% de vitórias por classe. Com +10 e quatro cartas boas: até cerca de 95%.
- Página única de até 9 MB (hoje 7,6). A vila não pesa na partida, nem na memória nem no tempo de desenho, e fora dela não roda. Vila parada não pesa mais que o campo.
- Menos brilho, sem tremor, movimento reduzido, leitor de tela e teclado valem aqui também. Telas: 1280x720, 390x844, 844x390.

## Abordagens
1. **Uma praça por onde se anda, com janelas simples para as compras (escolhida).** É a que traz a nostalgia pedida.
2. Uma tela única de menus. Mais rápida de fazer e de usar, mas sem lugar nem gente. Os atalhos da tela inicial (Jogar, Álbum, Ranking) cobrem quem tem pressa.
3. Vila dentro do mesmo mapa da partida. Misturaria as regras da caçada com as da praça.
