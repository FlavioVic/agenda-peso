# No ar

O site roda na Vercel, com o PostgreSQL da Neon, os dois em São Paulo. Cada push na `main` sobe uma versão nova.

## Subir pela primeira vez

1. Na Vercel, importe o repositório e cole as variáveis da tabela abaixo. O primeiro build passa sem banco, mas o site ainda não abre.
2. Em **Storage**, crie um banco Neon na região São Paulo e ligue ao projeto. A Vercel põe `DATABASE_URL_UNPOOLED` no ambiente sozinha.
3. Faça um deploy de novo. O [`install.ts`](../scripts/install.ts) roda antes do build: cria o papel da aplicação, migra, acerta as permissões e cria a conta.

| Variável                | O que é                                                       |
| ----------------------- | ------------------------------------------------------------- |
| `ENCRYPTION_KEYS`       | `principal:` e 64 letras de `openssl rand -hex 32`            |
| `LOOKUP_KEY`            | outra, de `openssl rand -hex 32`                              |
| `CRON_SECRET`           | outra, de `openssl rand -hex 32`. É a senha do agendador      |
| `APP_DATABASE_PASSWORD` | senha do papel da aplicação, de `openssl rand -hex 16`        |
| `SHOWCASE`              | `1` para o site aberto com pacientes inventados               |
| `STAFF_PASSWORD`        | só com `SHOWCASE=1`: a senha do painel, com 15 letras ou mais |
| `WHATSAPP_*`            | opcional: [o envio automático](#ligar-o-whatsapp)             |
| `ANTHROPIC_API_KEY`     | opcional: o resumo da anamnese e a leitura das respostas      |

O endereço do site, o proxy e o resto saem do que a Vercel já informa. Quem traduz é [`hosting.ts`](../src/infrastructure/hosting.ts).

## A vitrine

Com `SHOWCASE=1`, toda madrugada, por volta das 4h, o que os visitantes escreveram é jogado fora e o consultório fictício volta em torno do dia de hoje. Ela só mexe em banco vazio ou que já era vitrine: com um paciente de verdade dentro, recusa e não apaga nada. Um deploy novo não mexe no que já está lá, então uma `STAFF_PASSWORD` trocada só passa a valer na madrugada seguinte. Para renovar, ela usa o papel dono do banco, que um consultório de verdade não deve deixar ao alcance do servidor.

## Ligar o WhatsApp

1. Em [developers.facebook.com](https://developers.facebook.com), crie um aplicativo do tipo empresa e adicione o WhatsApp. Cadastre um número que não esteja em uso no aplicativo do celular, e uma forma de pagamento.
2. Crie um usuário do sistema, com a permissão `whatsapp_business_messaging` e a `whatsapp_business_management`, e gere um token que não vence. É o `WHATSAPP_TOKEN`.
3. Copie o id do número para `WHATSAPP_PHONE_NUMBER_ID`, a chave secreta do aplicativo para `WHATSAPP_APP_SECRET`, e sorteie `WHATSAPP_VERIFY_TOKEN` com `openssl rand -hex 32`.
4. Com o id da conta em `WHATSAPP_BUSINESS_ACCOUNT_ID`, rode `npm run whatsapp:templates`. Ele manda os textos para a Meta aprovar.
5. Suba o site com as variáveis. No painel da Meta, aponte o webhook para `https://<seu site>/api/whatsapp`, com o mesmo token de verificação, e assine `messages`.

Com `SHOWCASE=1` nada sai, mesmo com tudo preenchido.

## Ligar um assistente

O endereço está em Ajustes, no painel: `https://<seu site>/api/mcp`. No Claude, adicione um conector personalizado com ele. O painel abre, mostra o que o assistente vai poder fazer e pede a confirmação.

## Com paciente de verdade é outra instalação

Suba outro projeto, com outro banco e outros segredos, **sem** `SHOWCASE` nem `STAFF_PASSWORD`, e com mais estas:

| Variável                           | O que é                                                                                   |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| `SETUP_CODE`                       | de `openssl rand -hex 16`. Entregue a quem atende: é com ele que se entra na primeira vez |
| `REQUIRE_TOTP`                     | `1`: o painel só abre com o código do aplicativo                                          |
| `SMTP_URL`, `MAIL_FROM`, `MAIL_TO` | opcional: avisa quem atende quando um paciente mexe em consulta de hoje ou de amanhã      |

Quem atende abre o site, toca em "Sou nutricionista", digita o código, cria a senha, diz quem é e cai direto nos horários de atendimento. Enquanto isso não acontece, ninguém consegue marcar. Com a senha criada, o código não abre mais nada.

O plano grátis da Vercel é para uso pessoal e chama o agendador uma vez por dia, às 9h. Isso basta para o lembrete da vitrine. Um consultório precisa de plano pago ou servidor próprio, e de `POST /api/avisos/despachar` a cada poucos minutos, para repetir logo o que falhou.

## Cópia de segurança

**Pelo GitHub, sem computador ligado.** A rotina [`copia.yml`](../.github/workflows/copia.yml) já está pronta e desligada. Toda madrugada ela tira a cópia, cifra, restaura num banco vazio para provar que volta e guarda o arquivo por 30 dias. Para ligar, no repositório, em Settings, Secrets and variables, Actions:

1. Em Secrets, crie `DATABASE_OWNER_URL` (a do banco de verdade) e `BACKUP_KEY` (de `openssl rand -hex 32`, guardada também fora do GitHub).
2. Em Variables, crie `BACKUP` com o valor `sim`.
3. Em Actions, abra "Cópia de segurança" e toque em Run workflow para ver a primeira.

Ela só roda em repositório fechado: num aberto, qualquer pessoa baixaria o arquivo.

**Num computador seu.** Que não seja o do site, com as ferramentas do Postgres da mesma versão do banco, uma vez por dia:

```bash
npm run db:backup -- /caminho/da/pasta --guardar 30
```

Pede `DATABASE_OWNER_URL` e `BACKUP_KEY`, de `openssl rand -hex 32`. Guarde a `BACKUP_KEY` e a `ENCRYPTION_KEYS` longe da pasta: sem a primeira a cópia não abre, e sem a segunda as respostas dentro dela também não.

Para voltar, crie um banco vazio, aponte `DATABASE_OWNER_URL` e `DATABASE_URL` para ele e rode `npm run db:restore -- <arquivo>`. Banco com tabela é recusado. Quem foi apagado depois do dia da cópia volta com ela: apague de novo.

Antes do primeiro paciente, leia [Privacidade](privacidade.md).
