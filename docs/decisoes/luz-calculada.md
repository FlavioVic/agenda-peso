# A luz é calculada no navegador

**Contexto.** A tela de marcar precisava mostrar a hora escolhida, e não só escrevê-la. Um vídeo por hora pesaria demais. Uma imagem por hora daria um salto a cada toque. Um motor 3D no celular traria centenas de KB para desenhar uma mesa parada.

**Escolha.** Renderizar a mesa antes, com o sol separado da luz do céu, e juntar as camadas num shader próprio, em WebGL2. A janela, a cor e a película são conta. O laço para quando nada se move.

**Custo.** A mesma conta existe em Python e em GLSL e precisa mudar nos dois lugares. Objeto novo pede render, de minutos a horas. Quem mantém precisa saber um pouco de luz e de shader.

**Onde.** [`src/features/stage`](../../src/features/stage), [`art/`](../../art), [`docs/cena.md`](../cena.md). Teste: [`light.test.ts`](../../tests/unit/stage/light.test.ts) e [`director.test.ts`](../../tests/unit/stage/director.test.ts).
