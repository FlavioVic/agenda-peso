# Arquitetura

O produto roda de dois jeitos: no Next.js com PostgreSQL, e como uma pasta de arquivos estáticos que guarda tudo no navegador. As telas e as regras são as mesmas. O que muda é quem fica nas pontas.

```mermaid
flowchart LR
  subgraph pontas [Quem monta]
    app["src/app<br>Next, sessão, cookies"]
    demo["demo<br>Vite, sem servidor"]
  end
  features["src/features<br>telas e palco"]
  contracts["application/contracts<br>o que atravessa a rede"]
  application["src/application<br>casos de uso e portas"]
  domain["src/domain<br>regra pura"]
  postgres["infrastructure/postgres"]
  memory["infrastructure/memory"]

  app --> features
  demo --> features
  features --> contracts
  contracts --> domain
  app --> application
  demo --> application
  application --> contracts
  application --> domain
  app --> postgres
  demo --> memory
  postgres -. implementa as portas .-> application
  memory -. implementa as portas .-> application
```

| Pasta                | O que mora ali                                                  | O que não pode                                           |
| -------------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| `src/domain`         | agenda, perguntas, avisos, telefone                             | importar qualquer coisa de fora dela; ler o relógio      |
| `src/application`    | um arquivo por caso de uso, as portas e o contrato com as telas | conhecer banco, tela ou Next. De fora, só o Zod          |
| `src/infrastructure` | Postgres, memória, cifra, e-mail, WhatsApp, IA, MCP, PDF        | conhecer tela ou rota                                    |
| `src/features`       | as telas e o palco da luz                                       | conhecer caso de uso, banco ou Next; importar outra tela |
| `src/content`        | todo texto que aparece na tela                                  | chamar regra                                             |
| `src/fixtures`       | o consultório fictício                                          | depender do banco                                        |
| `src/app`            | rotas, Server Actions, cookies e cabeçalhos                     |                                                          |
| `demo`               | as mesmas telas sobre a memória                                 | tocar em Node, Postgres ou Next, nem de forma indireta   |

A lista completa está em [`.dependency-cruiser.cjs`](../.dependency-cruiser.cjs), uma regra por limite, com o porquê ao lado. `npm run lint:layers` falha se alguém pegar um atalho, e [`layers.test.ts`](../tests/unit/architecture/layers.test.ts) planta um atalho para 14 das 19 regras e confere que o comando acusa.

## Três convenções

**Hora é texto.** Um instante é sempre o resultado de `toISOString()`, e um dia é `"2027-03-15"`. Os dois comparam com `<` e atravessam a rede sem conversão. `new Date()` sem argumento, `Date.now()` e `Math.random()` não passam no lint dentro de `domain` e `application`: a hora chega pela porta `Clock`.

**Recusa é valor.** O que pode dar errado de um jeito esperado volta em [`Result`](../src/domain/result.ts), com um código que a tela é obrigada a traduzir. Devolver uma recusa também desfaz a transação. O motivo está em [decisões](decisoes/recusa-e-valor.md).

**O banco é filtrado na montagem.** Um repositório nasce amarrado a um profissional e não recebe esse id em cada chamada. [`isolation.test.ts`](../tests/db/application/isolation.test.ts) põe dois consultórios no mesmo banco e chama os métodos de um com os ids do outro.

## O caminho de uma marcação

Para entender o repositório, siga esta sequência.

1. [`booking-screen.tsx`](../src/features/booking/booking-screen.tsx) mostra os horários e guarda a escolha.
2. [`reserve.ts`](../src/features/booking/reserve.ts) faz o pedido com uma chave. Se a resposta se perder no caminho, tentar de novo não marca duas vezes.
3. [`gateways.tsx`](../src/app/_client/gateways.tsx) leva a chamada até a Server Action de [`patient-actions.ts`](../src/app/_server/patient-actions.ts). Na demonstração, [`gateways.ts`](../demo/gateways.ts) chama o caso de uso direto.
4. [`book.ts`](../src/application/booking/book.ts) valida, confere os limites e pede a trava da agenda.
5. [`availability.ts`](../src/domain/scheduling/availability.ts) refaz, dentro da transação, a mesma conta que ofereceu os horários.
6. [`change-visit.ts`](../src/application/agenda/change-visit.ts) grava a consulta, a mudança e os avisos juntos.
7. Se duas pessoas chegaram até aqui ao mesmo tempo, [`0001_prevent_overlaps.sql`](../drizzle/0001_prevent_overlaps.sql) deixa passar uma.

## O que acontece sem ninguém apertar nada

```mermaid
flowchart LR
  change["Consulta marcada, mudada<br>ou cancelada"] --> outbox[("fila de avisos")]
  cron["Agendador"] --> run["Manda os avisos,<br>resume e limpa"]
  change -- "depois de responder" --> run
  outbox --> run
  run --> whatsapp["WhatsApp"]
  run --> summary["Resumo da anamnese"]
  whatsapp -- "o paciente responde" --> webhook["/api/whatsapp"]
  webhook --> coming["Anota que vem,<br>ou manda o link"]
```

[`later.ts`](../src/app/_server/later.ts) faz o trabalho depois que a resposta já saiu, para ninguém esperar o WhatsApp na tela. O agendador chama `/api/avisos/despachar` e pega o que venceu ou falhou. Os dois rodam o mesmo caso de uso, e a reserva na fila impede mensagem em dobro.

O assistente do nutricionista entra por outra porta, `/api/mcp`, e chama os mesmos casos de uso das telas. Os motivos estão em [aviso automático](decisoes/aviso-automatico.md), [assistente por MCP](decisoes/assistente-por-mcp.md) e [IA](decisoes/ia-le-e-nao-decide.md).

## Testes

| Comando            | O que cobre                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `npm test`         | domínio, casos de uso sobre a memória, textos, telas, palco e camadas                    |
| `npm run test:db`  | as mesmas portas sobre o Postgres, garantias do banco, concorrência, permissões          |
| `npm run test:e2e` | o produto montado, no navegador, em tamanho de celular e de computador, e a demonstração |

Memória e Postgres passam pela mesma bateria, em [`tests/unit/memory/contract`](../tests/unit/memory/contract). Sem isso, a demonstração viraria aos poucos outro produto.
