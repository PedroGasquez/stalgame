# Itens que caem dos monstros

Pedido do usuário (23/12): "os inimigos podem dropar itens tb que voce vai escolher igual as skills e habilidades". Equipamentos entre os itens que caem já estavam em `2026-12-22-stalgame-design.md`. O que está marcado com (*) é decisão de quem escreveu, aberta a mudança. Começa depois da Vila Retalho, que mexe nos mesmos arquivos.

**Intenção.** Ver algo diferente cair, correr para pegar e escolher: a surpresa do item raro, com a decisão que já existe nas skills. O item muda o herói na hora. Criação nossa: nenhum item, nome ou desenho de outro jogo.

**Seria fracasso:** parar a partida a toda hora; três opções que são só números; pegar um item pior sem perceber que perdeu o antigo.

## Como funciona (*)
- Às vezes uma criatura derrotada deixa um **embrulho** no chão. Não é puxado pelo ímã: o herói vai até ele, como nas cartas. Ele brilha e tem som próprio.
- Ao pegar, abre a mesma janela das skills com **3 itens para escolher 1**. A partida pausa. Uma escolha de nível que chegue junto entra na fila.
- São 4 a 6 embrulhos por partida, o primeiro até cerca de 2:30, com um intervalo mínimo entre eles. Relojim dá mais que Bulim e Novelo. O Rei sempre dá um, melhor.
- **5 lugares:** cabeça, corpo, mãos, pés e amuleto, um item em cada. Escolher de novo o mesmo item o melhora, até o nível 3. Um item de lugar ocupado mostra na carta o que sai: "Troca: Botas de Feltro nv. 2".
- Sempre há ao menos uma opção que não troca nada, enquanto houver lugar livre ou item para melhorar.
- Valem só nesta partida. Cartas, sucata e a arma da forja continuam sendo o que fica guardado.

## Os 15 itens (*)
Cada lugar tem três, e um deles muda o jeito de jogar, não só um número. Os números ficam em `src/sim/data.ts`.

| Lugar | Itens |
|---|---|
| Cabeça | Chapéu de Dedal (menos dano recebido), Touca de Dormir (cura aos poucos), **Óculos de Lupa** (o golpe crítico também fere quem está perto) |
| Corpo | Colete Acolchoado (vida máxima), Capa de Cortina (velocidade), **Avental de Bolsos** (cada poção pega também recarrega as skills) |
| Mãos | Luvas de Forno (dano), Dedeiras (velocidade de ataque), **Luva de Ímã** (alcance para puxar itens bem maior) |
| Pés | Botas de Feltro (velocidade), Meias Grossas (menos dano de contato), **Patins de Carretel** (deixa um rastro que fere) |
| Amuleto | Botão da Sorte (chance de crítico), Relógio de Bolso (skills recarregam antes), **Agulha Dourada** (a cada 10 mortes, um golpe em área) |

## Tela
- A carta mostra desenho, nome, lugar, o que faz e o nível. Teclas e toques iguais aos das skills.
- Os 5 lugares aparecem na pausa, com o que cada item faz. Na partida, só ícones pequenos, se couberem no celular sem tapar o herói.

## Metas
- O jogador automático também escolhe itens. Sem cartas nem forja, as vitórias voltam para 20% a 60% por classe, com até 20 pontos entre classes, ajustando as criaturas se preciso.
- Nenhum item aumenta as vitórias em mais de cerca de 15 pontos sozinho. As metas da vila (+4, +10) são medidas de novo.
- Arte nova de até 100 KB. Sem perda de fluidez com 300 criaturas.

## Abordagens
1. **Embrulho no chão que abre uma escolha de três (escolhida).** Junta o item caindo com a escolha que o usuário pediu.
2. Itens misturados nas escolhas de nível. Mais simples, mas nada cairia dos monstros.
3. Item pronto no chão, com seus atributos, e mochila. Mais fiel aos jogos antigos, mas obriga a parar para comparar no meio da horda.
