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

O endereço do site, o proxy e o resto saem do que a Vercel já informa. Quem traduz é [`hosting.ts`](../src/infrastructure/hosting.ts).

## A vitrine

Com `SHOWCASE=1`, toda madrugada, por volta das 4h, o que os visitantes escreveram é jogado fora e o consultório fictício volta em torno do dia de hoje. Ela só mexe em banco vazio ou que já era vitrine: com um paciente de verdade dentro, recusa e não apaga nada. Um deploy novo não mexe no que já está lá, então uma `STAFF_PASSWORD` trocada só passa a valer na madrugada seguinte. Para renovar, ela usa o papel dono do banco, que um consultório de verdade não deve deixar ao alcance do servidor.

## Com paciente de verdade é outra instalação

O plano grátis da Vercel é para uso pessoal e chama o agendador uma vez por dia. Um consultório precisa de plano pago ou servidor próprio, de `POST /api/avisos/despachar` a cada minuto, de `REQUIRE_TOTP=1`, de cópia de segurança testada e do que está em [Privacidade](privacidade.md).
