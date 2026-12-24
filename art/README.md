# A mesa e a luz

Tudo o que aparece atrás da interface é renderizado aqui, no Blender (módulo `bpy`), sem textura nem modelo baixado. A janela não é renderizada: é uma conta, feita no navegador e repetida em `lib/compose.py`.

```
objects/ + scenes/ ──farm.py──> EXR por camada de luz ──export.py──> public/scenes + *.generated.ts ──> palco
```

| Arquivo | O que decide |
|---|---|
| `camera.json` | tamanho dos quadros, centímetros que cada um mostra, área do texto |
| `light.json` | direção, altura e cor do sol a cada meia hora, abajur, vela, inclinação da borda da sombra |
| `lib/stone.py` | a pedra, pintada em três mapas: cor, brilho e relevo |
| `lib/lights.py`, `lib/passes.py` | uma luz por camada: `amb`, `key-<minutos>`, `key-lamp`, `glow`, `height` |
| `lib/compose.py` | janela, folhagem, vidro, curva de tom e grão. É a referência do shader |
| `farm.py` | fila de render, com retomada |
| `export.py` | EXR para AVIF, pôster e dados do palco |
| `check.py` | nenhum sol na área do texto, em hora nenhuma |

Precisa de Python 3.13 com `bpy`, `numpy`, `opencv-python`, `scipy` e `pillow`. Renders e caches ficam fora do repositório, em `/home/user/render`.

## Medidas
- 1 unidade do Blender = **10 cm**. Escreva sempre em centímetros e multiplique por `CM` (`lib/camera.py`).
- `(0, 0)` é o meio da parte iluminada da mesa, nas duas orientações. Paisagem mostra 56 x 35 cm; retrato, 34 x 60,4 cm.
- Luz útil em volta de `(0, 0)`: paisagem, x de -8 a 16 e y de -17 a 17; retrato, x de -16 a 16 e y de -6 a 14.
- Um prato de 26 cm ocupa 74% da altura na paisagem e 76% da largura no retrato.
- A câmera olha reto para baixo, de 112 cm. Longe do centro o objeto mostra um pouco da lateral.

## Fazer um objeto
Um arquivo por objeto, com `build(collection, **opções)` que devolve a raiz, com a origem no ponto que toca a mesa.

```python
from lib import materials
from lib.shapes import lathe

def build(collection, size=1.0):
    profile = [(0, 0), (2.4, 0), (2.5, 0.1), (2.5, 3.0), (2.4, 3.2), (0, 3.3)]   # raio, altura em cm
    return lathe(collection, "weight", [(r * size, z * size) for r, z in profile], materials.brass(worn=0.6))
```

- `lib/shapes.py`: `lathe`, `rounded_box`, `put(obj, x_cm, y_cm, z_cm, turn_deg)`.
- Metal, vidro, madeira e plástico: `objects/hard/finish.py`, que lê o gasto da curvatura da malha. Comida e papel: `objects/soft/_kit.py`. Não misture dois latões na mesma mesa.
- `lib/materials.py` serve para peça simples de cenário: `brass`, `brushed_metal`, `enamel`, `ceramic`, `glass`, `amber_glass`, `water`, `paper`, `wood`, `cloth`, `plastic`, `rubber`, `flesh` (comida que deixa a luz entrar). Para algo próprio, use `materials.Surface`: `noise(tamanho_cm)`, `remap`, `mix`, `edges` (borda gasta) e `bump` (soma relevos).

## Ver um objeto na luz certa
Rode de dentro de `art/`. A trava de render é tomada por quadro, sozinha.

```python
from lib import preview
from lib.shapes import put
from objects.hard import weights

def table(scene):
    put(weights.build(scene.collection), 0, 0, turn_deg=20)

preview.picture(table, "/home/user/render/objetos/weights.png", when=540)                    # quadro inteiro, 480 px
preview.picture(table, "...", when=1050, crop=((0, 0), (600, 600)), samples=32)              # pedaço em 100%
preview.picture(table, "...", windowed=False)                                                # sol sem janela
```
`when` é a hora em minutos (540 = 9h) ou `"lamp"`.

## Fazer uma cena
Copie `scenes/_template.py`. O retrato e a paisagem são arranjos diferentes, não o mesmo cortado.

```
python3 art/farm.py --preview booking     # 25% do tamanho, horas principais, folha em render/preview/booking/sheet.png
python3 art/farm.py --main booking        # tamanho final, só as horas principais
python3 art/farm.py --minutes 9           # fila inteira por prioridade; repita até aparecer "done"
python3 art/farm.py --recheck booking     # mudou um objeto ou a lib: refaz um quadro por orientação e, se nenhum pixel mexeu, mantém os outros
python3 art/export.py booking             # grava public/scenes/booking e os *.generated.ts
python3 art/check.py
```
- Um quadro só é refeito se mudar algo que aparece nele: cena, objetos, pedra, câmera ou ângulo da hora. Comentário e formatação não contam.
- Cor e força da luz ficam em `light.json` e entram depois do render: mudar o tom do fim da tarde não custa nenhum quadro.
- `--minutes` para antes do limite, nunca no meio de um quadro. Interromper à força também não estraga nada.

## O que aprendemos
- **Relevo é o inimigo.** Pedra polida é quase plana. O que se lê como pedra é cor, brilho desigual e risco fino. Com relevo ela vira reboco no sol rasante e couro no reflexo do abajur.
- **Branco puro no sol vale 1,0 na camada `key`.** A exposição está em `light.json`, com o sol baixo mais forte para compensar o ângulo.
- **O metal reflete o quarto.** O ambiente vem de uma janela de seis vidros e de um teto fraco. Luz igual por todos os lados deixa latão e aço com cara de computação gráfica.
- **A altura vai borrada em 0,25 cm.** Sem isso aparece um fio preto em volta de objeto alto, onde a janela muda de lugar de repente.
- **Um valor acima de 1 espalha.** `lib/layers.py` põe em volta do brilho forte o clarão que uma lente de verdade põe.
