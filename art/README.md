# A mesa e a luz

Tudo o que aparece atrás da interface é renderizado aqui, no Blender (módulo `bpy`), sem textura nem modelo baixado. A janela não é renderizada: é uma conta, feita no navegador e repetida em `lib/compose.py`.

```
objects/ + scenes/ ──farm.py──> EXR por camada de luz ──export.py──> public/scenes + *.generated.ts ──> palco
```

| Arquivo | O que decide |
|---|---|
| `camera.json` | tamanho dos quadros, centímetros que cada um mostra, área do texto |
| `light.json` | direção, altura e cor do sol a cada meia hora, abajur (`dusk` às 18h30, `lamp` da noite em diante), vela, inclinação da borda da sombra, e quanto de janela (`veil`) e de céu (`lift`) sobra atrás do texto |
| `lib/stone.py` | a pedra, pintada em três mapas: cor, brilho e relevo |
| `lib/lights.py`, `lib/passes.py` | uma luz por camada: `amb`, `key-<minutos>`, `key-lamp`, `glow`, `height` |
| `lib/compose.py` | janela, folhagem, vidro, curva de tom, teto atrás do texto e grão. É a referência do shader |
| `farm.py` | fila de render, com retomada |
| `export.py` | EXR para AVIF, pôster e dados do palco |
| `check.py` | texto e nome legíveis em seis telas, luz atrás do texto, sombra do peso inteira no celular |

Precisa de Python 3.13 com `bpy`, `numpy`, `opencv-python`, `scipy` e `pillow`. Renders e caches ficam fora do repositório, em `/home/user/render`.

## Medidas
- 1 unidade do Blender = **10 cm**. Escreva sempre em centímetros e multiplique por `CM` (`lib/camera.py`).
- `(0, 0)` é o meio da parte iluminada da mesa, nas duas orientações. Paisagem mostra 56 x 35 cm; retrato, 34 x 60,4 cm.
- Luz útil em volta de `(0, 0)`: paisagem, x de -8 a 16 e y de -17 a 17; retrato, x de -13 a 13 e y de -8 a 9. Acima disso, no retrato, é a sombra da verga, onde fica o nome.
- Um prato de 26 cm ocupa 74% da altura na paisagem e 76% da largura no retrato.
- A câmera olha reto para baixo, de 112 cm. Longe do centro o objeto mostra um pouco da lateral.

## Fazer um objeto
Um arquivo por objeto, com `build(collection, **opções)` que devolve a raiz, com a origem no ponto que toca a mesa. O exemplo mais curto é `objects/hard/weights.py`: um perfil de raio e altura em cm, girado, com o material de `objects/hard/metals.py`.

- `lib/shapes.py`: `lathe`, `rounded_box`, `put(obj, x_cm, y_cm, z_cm, turn_deg)`.
- Metal em `objects/hard/metals.py`; madeira, plástico, couro e tinta em `objects/hard/finish.py`. Os dois leem o gasto da curvatura da malha. Comida e papel: `objects/soft/_kit.py`. Não misture dois latões na mesma mesa.

## Ver um objeto na luz certa
Rode de dentro de `art/`.

**A trava `/tmp/render.lock` é tomada sozinha, quadro a quadro. Não rode nada daqui dentro de `flock`: o comando espera por ele mesmo e nunca termina.**

```python
from lib import preview
from lib.shapes import put
from objects.hard import weights


def table(scene):
    put(weights.build(scene.collection), 0, 0, turn_deg=20)


preview.picture(table, "/home/user/render/objetos/weights.png", when=540)  # quadro inteiro, 480 px
preview.picture(table, "...", when=1050, crop=((0, 0), (600, 600)), samples=32)  # pedaço em 100%
preview.picture(table, "...", windowed=False)  # sol sem janela
```
`when` é a hora em minutos (540 = 9h) ou `"lamp"`.

## Fazer uma cena, passo a passo
O retrato e a paisagem são arranjos diferentes, não o mesmo cortado. Um ponto de atenção e um respiro bastam.

1. **Escreva a frase.** Copie `scenes/_template.py` para `scenes/<nome>.py` (`day-morning` vira `day_morning.py`). A primeira linha diz qual é a pergunta e por que o objeto é dela.
2. **Escolha a hora** em `KEYS`: uma, em minutos, ou `LAMP`. O sol só existe de meia em meia hora, das 7h às 18h. Cada hora a mais são dois quadros. Sombra para a direita antes do meio-dia, para a esquerda depois, sempre para baixo.
3. **Ponha os objetos** em `LAYOUT`, em cm e graus, com `put` ou com `rest` e `dish` de `scenes/_served.py`. Retrato: tudo o que importa com y de -8 a 9 e x de -13 a 13, sombra junto; nada na sombra da verga. Paisagem: x de -8 a 16; uma beirada ou sombra entra na coluna do texto.
4. **O que a cena pede a mais**, só se pedir:
   - objeto que aparece com a resposta: `VARIANTS = ("base", "full")` e `CELLS` com meio, largura e altura do retângulo, sombra inteira dentro e folga de 1 cm;
   - vela: `GLOW = True` e `lights.place_flame` em `build`, depois de `view_layer.update()`;
   - janela quase fechada: `OPENING = 0.1`;
   - objeto com `FOOT`: o `check.py` cobra a sombra inteira no celular.
5. **Prévia:** `python3 art/farm.py --preview <nome>`. Abra `render/preview/<nome>/sheet.png` e tape o título: a pergunta tem que ser adivinhada.
6. **Números antes do render caro:** `python3 art/check.py --from preview <nome>`. Contraste baixo quase sempre é objeto claro dentro da coluna do texto: mova o objeto, não mexa em `light.json`, que é de todas as cenas.
7. **100% antes do final:** `preview.picture(..., crop=...)` no pedaço mais difícil. Defeito de malha custa um minuto aqui e uma hora depois.
8. **Final:** `python3 art/farm.py --minutes 9 <nome>`, repetido até aparecer `done`. Um quadro leva de 1 a 2 minutos com a máquina livre e mais de 4 com ela cheia.
9. **Publique:** `python3 art/export.py <nome>` e `python3 art/check.py <nome>`. O primeiro grava `public/scenes/<nome>` e os `*.generated.ts`; o segundo lê o que foi publicado.

```
python3 art/farm.py --status booking      # o que falta ou ficou velho
python3 art/farm.py --main booking        # tamanho final, só as horas principais
python3 art/farm.py --recheck booking     # mudou um objeto ou a lib: refaz um quadro por orientação e, se nenhum pixel mexeu, mantém os outros
python3 art/export.py --posters           # mudou uma cor em light.json: refaz todos os pôsteres, sem EXR
python3 art/export.py --data              # só os *.generated.ts, sem tocar em imagem
```
- Um quadro só é refeito se mudar algo que aparece nele: cena, objetos, pedra, câmera ou ângulo da hora. Comentário e formatação não contam.
- **Quadro velho não é publicado.** Mudou a cena e só parte das horas foi refeita: o exportador grava as prontas e diz quantas faltam. Se a camada `amb` ou `height` está velha, ele para com `NotReady` e o que estava publicado fica como estava. O mesmo vale quando passa do teto (`TooBig`).
- A pasta é montada em `render/export` e trocada de uma vez no fim: nenhuma tela lê meia cena.
- Cor e força da luz ficam em `light.json` e entram depois do render: mudar o tom do fim da tarde não custa nenhum quadro. Só o pôster leva a cor gravada: rode `--posters` e `check.py`.
- Há um pôster por hora. O da primeira hora da lista é `poster.webp`; os outros, `poster-<hora>.webp`.
- `booked` é a mesma mesa de `booking`: chama `booking.set_table` e só muda o lugar do peso e a fita. Mexeu na agenda ou no lápis de uma, mexeu nas duas.
- `GNOMON` só existe em cena com o dia inteiro: é ele que faz o palco girar a sombra entre dois quadros.
- O peso é o relógio: `ANCHOR_CM`, em `lib/compose.py`, fica no pé dele em `booking`, e a grade da janela sai de lá. Mudou o peso de lugar, mude os dois.
- `--minutes` para antes do limite, nunca no meio de um quadro. Interromper à força também não estraga nada.

## A conta do quadro
O que `compose.picture` faz com as camadas, ponto por ponto, em luz linear. O shader do palco é a mesma lista.

1. `p` é o ponto da mesa em cm; `raio` é a direção do sol na mesa; `h` é a altura do objeto em cm.
2. `além = p · normal - distância` da borda inclinada, que livra os quatro cantos do texto. `aberta = suave(fadeCm, além)`: 0 atrás do texto, 1 nos objetos. No retrato, vezes a sombra da verga.
3. `presa = 1 - suave(holdFadeCm, distância até o lado reto do texto)`: onde vale o teto. No retrato, também na verga.
4. `p -= raio * h * espalha * bend`: acompanha o raio de luz só em parte; inteiro, desenha um segundo contorno.
5. A grade gira em volta de `anchorCm`: barras ao longo do raio, a cada `paneAcrossCm`, e travessas na direção `wall`, a cada `paneAlongCm`. Quanto mais longe do centro, mais macia.
6. `janela = (veil + (1 - veil) * aberta) * barras * vidro * folhas`. As folhas só existem onde `aberta` passa de 0. Com o abajur, no lugar da grade entra um clarão redondo com borda.
7. `cor = amb * sky * (lift + (1 - lift) * aberta)`.
8. `cor += key * mistura(fraca, sun, aberta) * janela`, com `fraca = mistura(cinza do sol, sun, veilColor)`.
9. `cor += glow * flame`, se houver vela.
10. Película AgX: matriz, logaritmo, polinômio, `contrast`, `gain`, `saturation`, matriz.
11. Teto: onde `presa`, a claridade acima de `ceiling[0]` se curva e nunca passa de `ceiling[1]` (`#262b31`).
12. Grão que se repete a cada 128 pontos, mais um passo de 8 bits por canal.

`python3 art/export.py booking --references <pasta>` grava as horas principais como o navegador tem que mostrar.

## O que aprendemos
- **Meio-dia branco parece foto em preto e branco.** O sol das 12h é tão alto quanto o de verdade, mas a cor é a de uma mesa que também existe às 17h: o papel tem 28 pontos entre vermelho e azul, contra 48 às 17h.
- **Relevo é o inimigo.** Pedra polida é quase plana. O que se lê como pedra é cor, brilho desigual e risco fino. Com relevo ela vira reboco no sol rasante e couro no reflexo do abajur.
- **Branco puro no sol vale 1,0 na camada `key`.** A exposição está em `light.json`, com o sol baixo mais forte para compensar o ângulo.
- **O metal reflete o quarto.** O ambiente vem de uma janela de seis vidros e de um teto fraco. Luz igual por todos os lados deixa latão e aço com cara de computação gráfica.
- **A altura vai borrada em 0,25 cm.** Sem isso aparece um fio preto em volta de objeto alto, onde a janela muda de lugar de repente.
- **Papel na sombra é cinza, não preto.** O teto do texto não pode chegar no papel que está fora da coluna: ele vira cartolina.
- **Luz laranja fraca em pedra escura é marrom.** Atrás do texto o resto de janela perde metade da cor.
- **Um valor acima de 1 espalha.** `lib/layers.py` põe em volta do brilho forte o clarão que uma lente de verdade põe.
- **Vela vista de cima é um ponto.** Ela sai da cobertura da fatia tombada, quase deitada, e um sopro leva a chama para o mesmo lado: assim a silhueta é a de um bolo de aniversário. A chama fica abaixo da sombra da verga, senão o teto do nome a deixa verde.
- **Chama mais clara que branco.** A camada `glow` guarda valores até 5 (`SCALE`, em `lib/compose.py`), e o exportador embute essa escala na cor de `FLAME`. Com o limite em 1 ela virava um recorte cor de pêssego.
