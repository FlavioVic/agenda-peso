# A mesa e a luz

O fundo do produto não é vídeo nem foto de banco de imagem. É uma mesa modelada no Blender por código, renderizada em camadas e revelada no navegador por um shader. Escolher 17h30 muda o ângulo do sol, a cor, o comprimento da sombra e o desenho da janela sobre a mesa.

|                                                                                        |                                                                                              |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| ![A mesa só com a luz do céu, sem sombra de sol](images/cena-ceu.webp)                 | ![A mesa só com o sol das 17h30, com a sombra do peso para a esquerda](images/cena-sol.webp) |
| **Céu.** A luz que sobra na sombra. Uma por cena.                                      | **Sol.** Só a luz direta, sem janela e sem cor. Uma a cada meia hora.                        |
| ![O mapa de altura, com o peso em branco e a mesa em preto](images/cena-altura.webp)   | ![O quadro final das 17h30, com a sombra da janela e o tom quente](images/cena-pronta.webp)  |
| **Altura.** Diz quanto cada objeto sobe, para a sombra da janela passar por cima dele. | **O quadro revelado.** Cor da hora, janela, folhas, película e grão entram na conta.         |

## Por que em camadas

Uma imagem pronta para cada hora obrigaria a dissolver de uma para a outra, e no meio do caminho apareceriam duas sombras. Com o sol separado do céu, o navegador gira a sombra entre dois quadros e desenha a janela no ângulo exato daquele instante.

A janela não é renderizada. É uma função do ponto da mesa e da direção do sol, escrita duas vezes: em Python, em [`compose.py`](../art/lib/compose.py), que serve de referência, e em GLSL, em [`shader.ts`](../src/features/stage/shader.ts). Direção, altura e cor do sol de cada meia hora ficam em [`light.json`](../art/light.json). Mudar o tom do fim da tarde não custa nenhum render.

## Do arquivo à tela

```
art/objects + art/scenes ──farm.py──> EXR por camada ──export.py──> public/scenes ──> src/features/stage
```

1. Cada objeto é um arquivo Python que devolve uma malha. Não há modelo nem textura baixada.
2. `farm.py` renderiza só o que mudou e retoma de onde parou.
3. `export.py` converte para AVIF, grava o pôster e os dados que o shader lê.
4. `check.py` mede o contraste do texto sobre a mesa em seis tamanhos de tela.

O passo a passo para fazer um objeto ou uma cena está em [`art/README.md`](../art/README.md).

## No navegador

- [`engine.ts`](../src/features/stage/engine.ts) tem um canvas, um contexto WebGL e um laço que para quando nada se move.
- [`director.ts`](../src/features/stage/director.ts) decide o que mostrar em cada instante. Não toca em tela, rede nem relógio, e por isso [tem teste](../tests/unit/stage/director.test.ts) sem navegador.
- [`painter.ts`](../src/features/stage/painter.ts) desenha. As texturas são fixas: trocar de cena escreve por cima e não cria outra.
- [`pace.ts`](../src/features/stage/pace.ts) mede os quadros. Aparelho que não acompanha perde primeiro definição, depois movimento.

Sem WebGL, a tela mostra o pôster daquela hora. Com movimento reduzido no sistema, a hora troca sem o sol andar.

## O que isso custa

Mudar um objeto pede render de novo, com um ou dois minutos por quadro em máquina sem placa de vídeo. A cena de marcar tem 24 horas em duas orientações. E a mesma conta em Python e GLSL precisa mudar nos dois lugares.
