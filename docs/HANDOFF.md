# Passagem de bastão

Estado em 24/12/2026. Leia isto, o `README.md` e os desenhos em `docs/superpowers/specs/` antes de mexer.

## O jogo

Roguelite de sobrevivência em português, no navegador, com a nostalgia dos MMORPGs antigos. Three.js e TypeScript.
Pronto e na página: três classes, vila com forja e ateliê, cartas, 15 itens por embrulho, seis criaturas, campeões,
sequência de derrotas, ímã dourado, chefes vencidos que voltam menores na mesma partida, dois chefes (Dona Fiapo aos 5 min, Rei Guarda-Roupa aos 8), ranking local, sons e música.
Nada está pela metade. Todo o código está na branch `claude/admiring-gates-vy8o2s`; os pull requests 1 e 2 já foram juntados, e a partida de 15 minutos veio depois deles.

## O que a pessoa pediu e vale sempre

- Responder em português, sem linguagem de programador.
- Jogo original: o clima de jogos antigos e de Alice sombrio, nunca personagens, nomes, mapas, arte ou música de outros.
  Imagens enviadas e referências da web servem só de inspiração.
- Nada por cima da luta. Já houve reclamação da vida do Rei no meio da tela. O que é novo fica pequeno e na borda,
  conferido em 1280x720, 900x640, 390x844 e 844x390.
- O andar tem de parecer natural (houve reclamação do primeiro herói): pé apoiado que não escorrega.
- Quer jogo difícil e com muita recompensa.
- Pediu Opus 5.6 no máximo para personagens e visual, Sonnet 5.6 médio para código, e gosta de equipe de agentes.
- Pull request só quando pedir.

## Tripo

- Os modelos foram feitos no plano gratuito: pelas páginas de ajuda do Tripo, são públicos e sem uso comercial.
  Refazer ou licenciar a arte antes de vender o jogo.
- Pela tabela de preços devem restar cerca de 10 créditos; o saldo real não foi visto. Cada modelo com textura custa
  cerca de 25. Os créditos foram liberados pedido a pedido.
- Os GLB não estão no repositório. Sem eles o jogo funciona, mas não dá para refazer os sprites do herói, do Bulim, do
  Valete, da Lebre, da Sopeira e da Dona Fiapo. Foram entregues à pessoa num arquivo zip, e também estão na conta dela no Tripo
  (lá, sem a pintura do Bulim, que foi feita à parte).
- Refazer: `npm run sprites -- <pasta dos GLB> [personagens]`.

## Trabalhar

- `npm ci`, `npm test` (1013 testes), `npm run build`.
- `npm run smoke` joga tudo no navegador. É longo: depois do build, rode `node scripts/smoke.mjs` em partes com
  `SMOKE_ONLY` (lista no topo do arquivo), poucas ao mesmo tempo. Sem placa de vídeo, `SMOKE_PATIENCE=45000` evita falhas por lentidão.
- `npm run balance` mede a dificuldade com o jogador automático. Use sementes novas para os números finais.
- `src/sim` é puro e determinístico; os números ficam em `src/sim/data.ts`.
- `?teste` ou `#teste` no endereço abre os botões de teste (chamar chefes, embrulhos, ímã).

## Atualizar a página do jogo

A página é um artefato do Claude, um único arquivo HTML, e é pública. O endereço está com a pessoa.

1. `npm run build`
2. `node scripts/pagina.mjs dist <pasta>/index.html`
3. `node scripts/pagina-testar.cjs <pasta>` (o aviso `focus-without-user-activation` é esperado)
4. Publicar por cima do mesmo artefato, para não perder o endereço nem o progresso salvo de quem joga.

O arquivo está com 9,85 MB, acima dos 9,5 MB que o desenho queria. O limite do artefato é 16 MB.

## Dificuldade medida, ainda com partida de 10 minutos (jogador automático, sem cartas, 192 partidas por classe)

| Classe | Vence, arma +0 | Vence, arma +4 | Vence Dona Fiapo |
|---|---|---|---|
| Espadachim | 24% | 57% | 75% |
| Mago | 24% | 48% | 80% |
| Arqueiro | 31% | 44% | 74% |

A partida dura 15 minutos. Depois de 8:00 a horda cresce a 42% da velocidade de antes (`LATE`, em `src/sim/data.ts`), e o
Espadachim recebe 45% do dano, não 40%. 96 partidas por classe (sementes 620001 a 620096), Espadachim/Mago/Arqueiro:
arma +0 27/33/26%, arma +4 60/57/44%. O +10 não foi medido com 15 minutos. Entre o Rei (8:00) e o fim não há chefe novo:
só os que voltam.

## Em aberto

- Ninguém confirmou ter ouvido os sons e as músicas; foram só medidos.
- Fluidez em celular de verdade não medida. Safari e Firefox não testados.
- Falta a pessoa dizer se a dificuldade passou do ponto. Parado perto de Dona Fiapo, um Mago cai em menos de 7 segundos.
- Espadachim com arma +10 e as quatro melhores cartas vence de 96 a 100%; três ajustes não mudaram isso, e ficou aceito.
  Medido de novo depois do último ajuste: 46 de 48 (96%).
- Contra Dona Fiapo, o Arqueiro causa 55% do dano e o Mago 88%. A pessoa foi avisada e não respondeu.
- Itens valem só na partida. A pergunta sobre guardá-los ficou sem resposta.
- Ideias já citadas, só se pedir: segundo mapa, conquistas, ranking online, executável para Windows.
