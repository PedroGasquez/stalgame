# Stalgame (nome provisório): design da primeira versão

Status: aguardando aprovação.

## Intenção
Roguelite de sobrevivência contra hordas que devolve a sensação dos MMORPGs dos
anos 2000: matar monstros, ganhar XP e itens, usar uma skill e ver o dano subir.
Projeto pessoal, sem fins comerciais.

**Mundo original.** O pedido inicial era a temática de Ragnarok Online. O jogo
mantém a sensação, mas não usa nem recria nomes, personagens, mapas, artes ou
músicas de lá. Tudo abaixo é proposta nova, aberta a mudanças.

## Decidido na conversa
- Ataque básico e skills menores automáticos; 2 skills fortes no botão.
- Cartas e dinheiro são permanentes; nível, skills e equipamentos zeram.
- Sprites e mundo 3D criados com o Tripo.

## Objetivos
- Cada morte recompensa: número de dano, XP e item no chão.
- O dano cresce de dezenas a milhares na mesma partida.
- 300 inimigos a 60 fps num PC comum; 150 a 30 fps num celular mediano.

Fora da primeira versão: multijogador, segunda evolução de classe, elementos,
evolução suprema de armas, contas online.

O que seria fracasso: tela poluída, skill sem impacto, drop sem graça.

## Mundo
No Vale do Sótão, objetos esquecidos ganham vida. O jogador é um Aprendiz da
Vila Retalho que recupera as memórias presas neles. Paleta de entardecer:
âmbar, azul-petróleo e tecido remendado.

| Criatura | Ideia | Comportamento |
|---|---|---|
| Bulim | bule que anda e solta vapor | lento, em grupo |
| Novelo | bola de lã que se desenrola | rápido, frágil |
| Relojim | besouro de corda | anda, para, dispara |
| Botilha | caracol que mora numa bota | resistente |
| Morcela | guarda-chuva que voa como morcego | cerca pelos lados |
| Pipaia | pipa em forma de arraia | ataca de longe |
| **Rei Guarda-Roupa** (chefe) | armário gigante que cospe roupas | investida, invocação e chuva de cabides |

## Partida
- 10 minutos em um mapa; o chefe aparece no fim. Morrer encerra a partida, mas
  tudo que é permanente fica guardado.
- Nível de Base: +1 ponto em Força, Agilidade, Vigor, Mente ou Sorte.
- Nível de Classe: escolher 1 de 3 skills ou melhorias.
- No nível de base 5, o Aprendiz escolhe a classe e ganha a 1ª skill de botão.
  A 2ª vem no nível de classe 10.

| Classe | Automáticas | No botão |
|---|---|---|
| Sineiro (martelo-sino, perto) | Badalada, Eco | Grande Toque (onda em área), Chamado (atrai e protege) |
| Acendedora (lanterna, magia) | Fagulhas (vários golpes), Vagalumes | Chuva de Brasas, Círculo de Velas |
| Linheiro (arco de pipa, longe) | Flecha Dupla, Agulha Perfurante | Tempestade de Linhas, Vento a Favor (velocidade) |

A skill de botão mira sozinha no grupo mais próximo. Recarga de 8 a 20 s.

## Dano, itens e cartas
- Números saltam do alvo; crítico é maior; golpes múltiplos somam um total.
  Danos pequenos são agrupados quando a tela enche.
- Drops: sucata (vendida ou usada na forja), poções, equipamentos, cartas.
- Uma carta por criatura, com efeito que muda a build. Chance inicial de 0,1%
  por morte e 5% no chefe, a ajustar jogando. Repetida vira material.
- 2 espaços de carta por partida, até 4 comprando na vila.

## Vila Retalho
Uma tela simples com álbum de cartas, espaços extras e forja. A forja melhora a
arma inicial de cada classe para sempre. Acima de +4 pode falhar e perder um
nível, mas nunca destrói a arma.

## Controles
PC: WASD/setas, Q e E. Celular: direcional virtual e dois botões. Pausa sempre
disponível e opções para reduzir números, tremor e brilho.

## Abordagens
1. **Sprites 2D em mundo 3D (escolhida).** Nostalgia e hordas grandes; exige
   converter modelos em sprites.
2. Tudo em 2D. Mais rápido, porém menos nostálgico e usa pouco o Tripo.
3. Tudo em 3D. Usa os modelos direto, porém pesa com hordas grandes.

Plataforma: **web primeiro, executável de Windows com o mesmo código**. Só
executável dificultaria testar e tiraria o celular; só web deixaria de fora quem
quer jogar offline com ícone próprio.

## Técnica (decisões minhas)
- TypeScript, Vite, Three.js; Vitest nas regras; Electron para o executável.
- Regras do jogo separadas do desenho na tela, para testar sem abrir o jogo.
- Inimigos desenhados em lote, com limite de números e drops na tela.
- Progresso salvo no aparelho, com exportar/importar para passar da web ao PC.
- Sons e músicas originais ou de licença livre, com créditos registrados.

## Produção de arte
Modelo no Tripo -> GLB -> captura em 8 direções -> folha de sprites.
Criaturas e chefe não são humanoides: a animação (pular, esticar, girar) é feita
por código, sem pagar esqueleto. Heróis usam as animações prontas do Tripo;
já confirmadas: `idle`, `run`, `slash`, `shoot`, `hurt`.

| Item | Conta de referência | Créditos |
|---|---|---|
| 4 heróis | 25 modelo + 20 esqueleto + 40 (4 animações) | 340 |
| 6 criaturas e chefe | 7 x 25 | 175 |
| Cenário | 8 objetos x 25 | 200 |
| **Total, sem refazer nada** | | **cerca de 715** |

São estimativas da tabela de referência do Tripo; o saldo e o plano da conta não
foram verificados. O plano Basic pode limitar exportações (HD v2.5, 15/mês).
Nenhum crédito é gasto sem autorização.

## Ordem de construção
1. Combate com formas provisórias, até matar ficar gostoso. Zero créditos.
2. Teste do Bulim, do Tripo até o jogo: cerca de 25 créditos.
3. Classes, criaturas, chefe, cartas e vila.
4. Restante da arte, som e ajuste no celular.
5. Executável de Windows.

## Pronto quando
Dá para jogar do Aprendiz ao chefe com as 3 classes, no navegador e no
executável, manter cartas e dinheiro ao fechar, e cumprir as metas de fps.
