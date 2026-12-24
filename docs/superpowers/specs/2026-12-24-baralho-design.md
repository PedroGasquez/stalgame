# O Baralho Rasgado: inimigos novos, a marionete e mais recompensa

Pedido: inimigos variados feitos no Tripo, no clima de "Alice" sombrio (cartas de baralho vivas), um chefe
marionete tenebrosa, jogo mais difícil ("o jogo está fácil") e que ele entregue mais dopamina.

As imagens enviadas servem só de clima. Todo desenho, nome, som e golpe daqui é nosso: nada de olho em bule,
xícara de chapéu, foice de guizo ou qualquer outra figura reconhecível de jogo, livro ou filme.
O tom é o do sótão que apodrece: porcelana trincada, costura grossa, papelão velho, luz âmbar. Sombrio, sem sangue.

## Criaturas

| Id | Nome | Entra | Como age | Como se vence |
|---|---|---|---|---|
| `valete` | Valete Rasgado | 1:30 | Vem em fileira de 5 que marcha junta. A 6 passos para, aponta a agulha (0,7 s, linha marcada no chão) e avança reto | Sair da linha; a fileira fica parada 1 s depois do avanço |
| `lebre` | Lebre Remendada | 2:30 | Salta: um círculo no chão mostra onde cai 0,8 s antes | Não ficar parado; ao cair ela descansa 0,6 s |
| `sopeira` | Sopeira de Garfos | 4:00 | Lenta e muito resistente. De tempos em tempos deixa uma poça fervente que fere por 4 s | Contornar; vale muito XP |
| `marionete` | Dona Fiapo | chefe, 5:00 | ver abaixo | |

Cada uma tem carta comum e dourada no álbum, com efeito próprio. O save antigo continua valendo.

**Campeões.** A cada 60 a 80 s, a partir de 1:00, uma criatura vem coroada: maior, 8x a vida, contorno dourado.
Ao cair solta uma chuva de sucata e XP, e um embrulho a cada dois campeões.

## Dona Fiapo, a marionete

Aviso às 4:50, chega às 5:00 descendo por fios. Vida própria, menor que a do Rei. Usa a mesma linha fina de vida, no
pé da tela, com o rosto dela. Se não for vencida até 7:30, os fios a recolhem, sem prêmio, e o Rei chega às 8:00.

1. **Fios.** Linhas retas cruzam o chão (aviso de 1 s) e depois esticam e cortam.
2. **Boneco puxado.** Ela é arrancada do chão pelos fios e cai sobre uma sombra marcada (1,1 s).
3. **Titereira.** Prende fios em até 6 criaturas próximas: elas correm mais e brilham até ela levar um golpe forte ou 5 s.
4. **Fúria a 50%.** Um fio arrebenta, um braço passa a arrastar, os golpes vêm em dupla.

Depois de cair sobre a sombra, os fios se enroscam e ela fica 2 s tonta, levando 1,5x de dano.
Prêmio: 30 de sucata, um embrulho melhorado e 20% de chance da carta dela.

## Dificuldade

Alvo do jogador automático, sementes novas, arma sem melhoria e sem cartas: 20 a 30% de vitórias por classe
(hoje 35/54/54). Com +4: 45 a 55%. Com +10 e quatro cartas: no máximo 90%.
Primeira derrota típica depois de 4:00: o começo continua amigável. Mais difícil vem de decisões (sair da linha, do
círculo, da poça), não só de vida e dano maiores. Todo golpe forte avisa antes.

## Mais recompensa

1. **Sequência.** Derrotas com menos de 2,5 s entre si contam. Em 25, 50, 100, 200 e 400 há um degrau: som que sobe
   um tom, nome do degrau, e +10% de XP por degrau enquanto durar. O contador é pequeno, na borda direita, sob a sucata.
2. **Ímã dourado.** Raro no chão (1 a cada 90 s em média): puxa todo o XP do campo de uma vez, com os cristais em
   espiral e uma escala de notas.
3. **Embrulho de sorte.** 10% dos embrulhos têm fita dourada: você leva 2 dos 3 itens. 2%: os 3. O laço treme antes
   de abrir, e tocar ou apertar pula a espera.
4. **Subir de nível** empurra as criaturas próximas para trás, com um anel de luz (0,4 s).
5. **Derrota com peso.** Cada criatura nova se desfaz à sua maneira (papel picado, enchimento, cacos), em lote.
6. **Fim da partida.** Os números contam para cima, com destaque para recorde batido.

Sem dinheiro real, sem espera forçada, sem punir quem para de jogar.

## Limites

- Nada por cima da luta. Tudo o que é novo na tela fica pequeno e nas bordas, fora da linha de vida do chefe no pé da
  tela. Conferir em 1280x720, 900x640, 390x844 e 844x390.
- O andar precisa parecer natural: contato do pé com o chão, peso, sem deslizar. O balanço vem dos sprites, não só de
  inclinar uma figura.
- "Menos brilho", "Sem tremor" e movimento reduzido valem para tudo daqui.
- 300 criaturas sem perda de fluidez diante da versão de hoje; no máximo 2 lotes de desenho por criatura nova.
- A página inteira continua com 9,5 MB ou menos.
- Regras puras e determinísticas em `src/sim`.
- Os modelos (GLB) não entram no repositório. Tripo: uma geração por modelo; quem gasta crédito é só o coordenador.
