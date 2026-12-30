# Agenda Peso

![Na tela de marcar consulta, a cada hora escolhida o sol anda: a sombra do peso de latão gira sobre a agenda e a luz muda de cor](docs/images/sol.webp)

Agenda e anamnese para consultório de nutrição. O paciente escolhe a hora, e a luz da mesa vira a luz daquela hora. Em seguida responde no celular a uma anamnese curta, uma pergunta por tela, e o nutricionista abre o dia já sabendo o que ler antes de cada consulta.

Para ver o produto inteiro na sua máquina, com pacientes fictícios, basta o Node 22:

```bash
git clone https://github.com/FlavioVic/agenda-peso.git && cd agenda-peso
npm ci
npm run demo
```

Abra <http://127.0.0.1:5173>, entre como paciente para marcar uma consulta e como nutricionista para vê-la chegar do outro lado. Não há servidor nem banco por trás: são os mesmos casos de uso da versão com PostgreSQL, rodando no navegador.

O projeto nasceu do pedido de um amigo que estuda nutrição. Ele via os colegas mandarem um Google Formulários comprido, separado da agenda, e queria outra coisa para quando for atender. Ainda não há paciente de verdade usando.

## Os dois lados

|                                                                                    |                                                                                                  |                                                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| ![Marcar: dia e hora embaixo da agenda iluminada](docs/images/celular-marcar.webp) | ![A pergunta sobre remédios, com o frasco e a cartela na mesa](docs/images/celular-remedio.webp) | ![A pergunta sobre um dia comum, com o prato do almoço na mesa](docs/images/celular-almoco.webp) |

**Paciente.** Marca com nome e WhatsApp, sem criar conta. Recebe um link para mudar, cancelar ou pôr no calendário. A anamnese tem 11 perguntas no presencial e 12 on-line, salva sozinha e continua em outro aparelho.

![O painel de hoje: a próxima consulta, os pontos de atenção da anamnese e a agenda do dia sobre a mesa](docs/images/computador-hoje.webp)

**Nutricionista.** Abre o dia na próxima consulta, com os pontos de atenção em primeiro lugar. Tem semana, encaixe, bloqueio, evolução das medidas, anotações, o que ficou combinado (o paciente lê pelo link) e PDF da anamnese. Quem veio e não marcou o retorno é chamado de volta com um toque. Pela ficha dá para juntar dois cadastros da mesma pessoa, entregar a ela uma cópia de tudo e apagar o que a lei deixa apagar.

**Sozinho.** Confirmação, mudança e lembrete saem pelo WhatsApp sem ninguém apertar nada, e o "eu vou" do paciente aparece na agenda. A IA resume a anamnese antes da consulta. Por MCP, o nutricionista liga o Claude e pede por lá: ver a semana, marcar, mudar. WhatsApp e IA são opcionais e pedem [contas próprias](docs/no-ar.md#ligar-o-whatsapp). No site de demonstração o envio é simulado.

## Cinco decisões que valem conversa

**A luz é uma conta.** A mesa foi modelada no Blender por código e renderizada com o sol separado da luz do céu. Um shader junta as camadas e desenha a janela no ângulo de cada instante, então a sombra gira em vez de dissolver.
[Como funciona](docs/cena.md) · [`shader.ts`](src/features/stage/shader.ts) · [teste](tests/unit/stage/director.test.ts)

**Dois pacientes, um horário.** A agenda é conferida de novo dentro da transação, com uma trava por profissional. Por baixo, o próprio PostgreSQL recusa sobreposição. O teste dispara 50 pedidos simultâneos, com a trava e sem ela, e só um entra.
[Decisão](docs/decisoes/horario-disputado.md) · [`0001_prevent_overlaps.sql`](drizzle/0001_prevent_overlaps.sql) · [teste](tests/db/repositories/concurrency.test.ts)

**O formulário é um dado.** Perguntas, ordem e condições ficam num arquivo. A tela, a validação, o painel e o PDF saem dele, e o servidor descarta resposta de pergunta que não deveria ter aparecido.
[Decisão](docs/decisoes/formulario-como-dado.md) · [`questions.ts`](src/domain/intake/questions.ts) · [teste](tests/unit/intake/properties.test.ts)

**Saúde cifrada e com versões.** As respostas são cifradas antes de chegar ao banco, e texto cifrado levado para outra linha não abre. Corrigir cria uma versão nova: a antiga não muda nem pelo dono do banco.
[Decisão](docs/decisoes/saude-cifrada-e-versionada.md) · [`0002_protect_history.sql`](drizzle/0002_protect_history.sql) · [teste](tests/db/repositories/privacy.test.ts)

**O mesmo código no servidor e no navegador.** As telas só conhecem um contrato. No Next ele chama Server Actions; na demonstração, os mesmos casos de uso sobre a memória. As duas bases passam pela mesma bateria de testes.
[Decisão](docs/decisoes/mesmo-codigo-no-navegador.md) · [`gateway.ts`](src/application/contracts/gateway.ts) · [teste](tests/db/repositories/contract.test.ts)

Há mais cinco em [`docs/decisoes`](docs/decisoes), cada uma com o que custou. As mais novas: [o aviso que vai sozinho](docs/decisoes/aviso-automatico.md), [o assistente por MCP](docs/decisoes/assistente-por-mcp.md) e [a IA que lê e não decide](docs/decisoes/ia-le-e-nao-decide.md).

## Com servidor e banco

Next.js 16, React 19, TypeScript e PostgreSQL 16, com Drizzle e Zod.

```bash
docker compose up -d --wait      # sem Docker, com o Postgres 16 instalado: scripts/dev-db.sh
perl -pe 's/^(ENCRYPTION_KEYS=\w+:|LOOKUP_KEY=|SCHEDULER_SECRET=)\n/$1 . `openssl rand -hex 32`/e' .env.example > .env
npm run db:migrate
npm run db:seed -- --demo
npm run dev
```

A segunda linha copia o `.env.example` e sorteia os três segredos. Depois, em <http://localhost:3000>:

- **Paciente:** toque em "Sou paciente" e marque uma consulta, ou abra a de Helena em [`/c#helena-abre-a-propria-consulta-por-aqui-000`](http://localhost:3000/c#helena-abre-a-propria-consulta-por-aqui-000). O final do WhatsApp é `0001`.
- **Nutricionista:** toque em "Sou nutricionista", senha `uma mesa perto da janela`.

## Por onde ler o código

```
src/domain           regra pura: agenda, perguntas, avisos
src/application      um arquivo por caso de uso, e as portas
src/infrastructure   Postgres, memória, cifra, WhatsApp, IA, MCP, PDF
src/features         telas e o palco da luz
src/app  ·  demo     quem monta: Next com servidor, Vite sem
art                  a mesa e os objetos, em Blender por código
```

O domínio não importa nenhum pacote e não lê o relógio. `npm run lint:layers` falha se alguém furar uma camada. Para seguir uma marcação da tela até o banco, em sete passos, comece por [`docs/arquitetura.md`](docs/arquitetura.md#o-caminho-de-uma-marcação).

```bash
npm run check        # tipos, lint, camadas e 2.115 testes de unidade
npm run test:db      # 699 testes num Postgres de verdade: concorrência, permissões, prazos
npm run test:e2e     # 54 histórias no navegador, em celular e computador
```

O último pede `npx playwright install chromium` na primeira vez. No CI as mesmas histórias rodam também no motor do Safari e no Firefox.

## O que falta para uso real

- **Segundo fator obrigatório.** Ele existe, mas vem opcional para a demonstração abrir. Com paciente de verdade, use `REQUIRE_TOTP=1`: sem isso, uma senha só separa a internet de todas as anamneses.
- **WhatsApp e IA de verdade.** Os dois foram testados contra servidores de mentira, que respondem como os da Meta e da Anthropic. Falta ligar as contas e mandar a primeira mensagem real.
- **Advogado.** O texto do aceite, a guarda do prontuário e o atendimento a menor ainda não foram revisados. [O que perguntar](docs/privacidade.md#o-que-só-um-advogado-resolve).
- **Nutricionista formado.** As opções das perguntas e os pontos de atenção são rascunho. São lembretes de leitura, não diagnóstico.
- **Hospedagem para consultório.** O site de demonstração sobe sozinho na Vercel com a Neon. Para atender gente é [outra instalação](docs/no-ar.md#com-paciente-de-verdade-é-outra-instalação), num plano que chame `/api/avisos/despachar` a cada poucos minutos: é essa chamada que manda o lembrete, repete o que falhou e apaga o que venceu. Nela, quem atende cria a própria senha pelo site.
- **Cópia de segurança todo dia.** O comando está pronto, cifra o arquivo e tem a volta [testada](tests/db/access/backup.test.ts). A [rotina diária](docs/no-ar.md#cópia-de-segurança) está pronta e desligada: falta ligar e decidir quem fica com as chaves.
- **Teste fora daqui.** Ninguém de fora tentou invadir, e o link ainda não foi aberto dentro do WhatsApp num celular de verdade.

O que fica guardado, por quanto tempo e o que continua arriscado está em [`docs/privacidade.md`](docs/privacidade.md).

## Tarefas de quem cuida da instalação

```bash
# cópia de segurança cifrada, e a volta num banco vazio
npm run db:backup -- <pasta> --guardar 30
npm run db:restore -- <arquivo>

# sem os códigos de recuperação: trocar a senha esquecida, ou criar a primeira (encerra todas as sessões)
npx tsx --env-file-if-exists=.env scripts/reset-password.ts

# trocar a chave das respostas, com o produto no ar
npx tsx --env-file-if-exists=.env scripts/rotate-key.ts
```

Sem o celular e sem os códigos de recuperação, a troca de senha aceita `--remove-second-factor`.

## Documentos

[Arquitetura](docs/arquitetura.md) · [Banco](docs/banco.md) · [A mesa e a luz](docs/cena.md) · [Privacidade](docs/privacidade.md) · [No ar](docs/no-ar.md) · [Decisões](docs/decisoes) · [Licenças](docs/licencas.md)

As imagens desta página saem do produto rodando: `npx tsx docs/images/capture.ts` refaz todas.
