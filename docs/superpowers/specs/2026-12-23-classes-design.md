# Três classes: Espadachim, Mago e Arqueiro

Pedido do usuário (23/12): no nível de classe 10, escolher entre Espadachim, Mago e Arqueiro, cada um com skills únicas. Substitui a tabela de classes e a regra "classe no nível de base 5" do design de 22/12. O Mago é a antiga Acendedora. Nomes de skills, efeitos e visual são próprios deste jogo.

## Progressão
- Nível de classe 1 a 9: Aprendiz. Cada nível de classe oferece 3 opções entre atributos e a skill automática dele, **Lampejo** (aprender ou melhorar).
- Nível de classe 10: a tela mostra as 3 classes, sempre na ordem Espadachim, Mago, Arqueiro. Escolher dá a 1ª skill de botão (Q) no nível 1 e, em seguida, a escolha entre as 2 skills automáticas da classe.
- Nível de classe 11 em diante: 3 opções entre atributos, aprender a automática que falta, e melhorar qualquer skill que já tem (até nível 5). Lampejo continua com o herói.
- Nível de classe 15: 2ª skill de botão (E), sem gastar a escolha.
- Vários níveis de uma vez: nada se perde e a ordem é a natural (9, 10 e classe, automática, 11...).

## Atributos
Cada classe tem um atributo principal, que aumenta o dano do ataque básico e de todas as skills dela: Aprendiz e Espadachim **Força**, Mago **Mente**, Arqueiro **Agilidade** (que também anda e ataca mais rápido). Força só é oferecida ao Aprendiz e ao Espadachim; Mente, só ao Mago. Na troca, os pontos de Força e de Mente acima do inicial que não servem à classe nova viram pontos do atributo principal.

## Classes
| | Ataque básico | Automáticas | Botão Q | Botão E (classe 15) |
|---|---|---|---|---|
| Aprendiz | luz da lanterna, 1 alvo, alcance 7 | Lampejo: clarão em volta | - | - |
| Espadachim | corte em leque, vários alvos, alcance curto, recebe menos dano | Redemoinho: giro em volta. Corte de Vento: meia-lua que atravessa | Pancada no Chão: onda forte em volta que empurra | Muralha de Pano: por alguns segundos recebe bem menos dano e quem encosta se machuca |
| Mago | brasa, 1 alvo, alcance 7 | Fagulhas: rajada no mesmo alvo. Vagalumes: luzes em volta | Chuva de Brasas: zona no maior grupo | Círculo de Velas: zona em volta que empurra |
| Arqueiro | flecha, 1 alvo, alcance longo | Flecha Perfurante: atravessa em linha. Leque de Flechas: várias em cone | Tempestade de Flechas: zona grande e longa no maior grupo | Vento a Favor: por alguns segundos anda e ataca bem mais rápido |

## Visual
Mesma sprite do Aprendiz, sem gastar créditos do Tripo: cores do gorro e do cachecol por classe e arma desenhada por código (espada, cajado com a lanterna, arco). Espadachim: gorro vinho escuro, cachecol creme. Mago: gorro vinho, cachecol brasa (como hoje). Arqueiro: gorro musgo, cachecol âmbar. Cada skill tem um efeito próprio, legível no meio de 300 criaturas.

## Metas
- Cada classe vence entre 20% e 60% das partidas do jogador automático, e nenhuma fica mais de 20 pontos acima de outra (40 partidas por classe).
- Nível de classe 10 entre 90 e 180 s em pelo menos 90% das partidas que chegam lá.
- 300 criaturas sem aumento perceptível do tempo de script por quadro.
