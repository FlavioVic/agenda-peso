# Licenças do que não é nosso

## Fonte

**Asap**, de The Asap Project Authors ([Omnibus-Type](https://github.com/Omnibus-Type/Asap)), sob a SIL Open Font License 1.1. O texto da licença acompanha os arquivos, em [`src/design/fonts/OFL.txt`](../src/design/fonts/OFL.txt). O repositório traz uma versão reduzida, com as letras que o produto usa, gerada por [`subset.py`](../src/design/fonts/subset.py).

## Pacotes que vão para produção

| Licença                   | Pacotes                                                                           |
| ------------------------- | --------------------------------------------------------------------------------- |
| MIT, ISC, 0BSD, Unlicense | quase todos, entre eles Next.js, React, Zod, React-PDF, Nodemailer e `postgres`   |
| Apache-2.0                | `drizzle-orm`, `sharp`, `detect-libc`, `@swc/helpers`, `baseline-browser-mapping` |
| BSD-3-Clause              | `source-map-js`                                                                   |
| LGPL-3.0                  | `libvips`, que vem compilada dentro do `sharp`, dependência opcional do Next.js   |
| CC-BY-4.0                 | `caniuse-lite`, com dados de [caniuse.com](https://caniuse.com)                   |

A lista inteira sai do `package-lock.json`:

```bash
npm ls --omit=dev --all
```

## Imagens

As cenas, a marca e os ícones foram feitos para este projeto. Não há foto, modelo 3D nem textura de terceiros. O código que gera as cenas está em [`art/`](../art) e roda no módulo `bpy` do Blender, que é GPL e não faz parte do produto.
