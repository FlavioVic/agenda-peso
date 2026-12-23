# Agenda Peso

Agendamento de consultas e anamnese nutricional em um só lugar.

O projeto nasceu do pedido de um amigo que estuda nutrição: nos consultórios, a primeira conversa costuma
começar por um Google Formulários longo e ruim de preencher, separado da agenda. Aqui o paciente marca a
consulta, responde à anamnese pelo celular, e o nutricionista abre a agenda já com um resumo pronto para ler.

> **Em desenvolvimento, só com dados fictícios.** Veja o que falta [antes do uso real](#antes-do-uso-real).

## O que ele faz

**Paciente**

- Marca em quatro passos e vê só os horários que de fato estão livres.
- Remarca ou cancela com um código e o próprio WhatsApp, sem criar conta.
- Segue direto da consulta marcada para a anamnese, em dez etapas curtas, uma pergunta por tela, com perguntas que aparecem conforme as respostas.

**Nutricionista**

- Vê o dia e a semana, encaixa pacientes, bloqueia períodos e define horários e regras.
- Recebe cada anamnese resumida: indicadores, pontos de atenção, perguntas para aprofundar, o dia anterior no
  prato e a frequência alimentar.
- Baixa a anamnese em PDF, em um modelo pronto para o prontuário.

## Rodando na sua máquina

Precisa de Node 22 ou mais novo e Docker.

```bash
cp .env.example .env
npm install
docker compose up -d --wait
npm run db:migrate
npm run db:demo      # agenda com pacientes fictícios
npm run dev
```

Abra <http://localhost:3000>. A agenda do nutricionista fica em `/agenda`, e a senha de demonstração aparece na
tela de entrada.

## Como foi feito

Next.js 16 (App Router e Server Actions), React 19, TypeScript, PostgreSQL 16, Drizzle, Zod, Vitest e Playwright.

```
src/domain      regras puras: horários, feriados, perguntas, validação, resumo
src/server      banco, sessões, cifra e limite de tentativas
src/app         páginas e ações
src/components  peças de tela compartilhadas
drizzle         migrações
tests           unit, db e e2e
```

`domain` não conhece banco nem tela, e recebe o horário atual como parâmetro. É por isso que casos como "faltam
exatamente 24 horas" ou "a consulta termina fora da grade" cabem em testes de milissegundos.

### Dois pacientes, um horário

Conferir na tela não basta: duas pessoas podem confirmar no mesmo instante. São duas camadas.

1. Toda mudança na agenda passa por uma fila no Postgres (`pg_advisory_xact_lock`), e as regras são conferidas
   de novo dentro da transação. Isso cobre o que depende de configuração, como intervalo entre consultas e bloqueios.
2. Uma restrição de exclusão recusa sobreposição mesmo que alguém escreva direto no banco:

```sql
EXCLUDE USING gist (tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status = 'confirmed')
```

Um teste dispara 20 pedidos simultâneos para o mesmo horário e confere que só um vence.

### O formulário é um dado

As perguntas vivem em [`questions.ts`](src/domain/intake/questions.ts), com tipo, opções e a condição para aparecer.
A tela, a validação no servidor e o resumo são derivados dessa lista. Acrescentar uma pergunta comum é
acrescentar um item. O servidor refaz as condições na ordem e descarta o que não deveria ter sido respondido.

### Dados de saúde

- As respostas são cifradas com AES-256-GCM antes de chegar ao banco. O id da consulta entra na autenticação:
  um texto cifrado copiado para outra linha não abre.
- O rascunho fica só na aba do navegador e é apagado no envio.
- O código da consulta não basta para abri-la: também é preciso o WhatsApp usado ao marcar, com limite de tentativas.
- Cada anamnese guarda a versão do termo de consentimento aceito.

## Testes

```bash
npm test           # regras puras
npm run test:db    # concorrência, restrições e cifra, em um Postgres de verdade
npm run test:e2e   # fluxos completos, em tamanho de computador e de celular
```

## Produção

Além de `DATABASE_URL`, defina seus próprios segredos e deixe `DEMO_MODE` de fora:

```bash
openssl rand -hex 32                              # SESSION_SECRET
openssl rand -hex 32                              # INTAKE_ENCRYPTION_KEY
npm run auth:hash -- "uma senha longa e só sua"   # PROFESSIONAL_PASSWORD_HASH
npm run db:migrate && npm run db:seed
```

- Guarde uma cópia de `INTAKE_ENCRYPTION_KEY` fora do servidor. Sem ela, as anamneses não abrem mais.
- Publique atrás de um proxy que acrescente o endereço do cliente ao fim de `X-Forwarded-For`. O limite de
  tentativas depende disso.

## Antes do uso real

- **Termo e LGPD:** o texto de consentimento é um rascunho e precisa de revisão jurídica, assim como prazo de
  guarda e canal para os direitos do paciente.
- **Pontos de atenção:** as regras são rascunhos e precisam da validação de um nutricionista. Não são diagnóstico.
- **Avisos:** nada é enviado por WhatsApp ou e-mail ainda. O paciente precisa guardar o código.
- **Acesso:** há um único nutricionista, com senha, sem segundo fator nem registro de quem leu cada anamnese.
- **Corrigir a anamnese:** depois do envio, o paciente não consegue mudá-la pelo site.

## Fontes

- Conteúdo da anamnese: [Resolução CFN 594/2017](https://cfn.org.br/wp-content/uploads/resolucoes/Res_594_2017.htm),
  [Anamnese Nutricional Ampliada (UFRB, 2015)](https://ri.ufrb.edu.br/bitstream/123456789/3930/1/Anamnese_Nutricional_Ampliada_TCC_2015.pdf)
  e marcadores do SISVAN nos [protocolos do Guia Alimentar](https://www.sedes.df.gov.br/documents/d/sedes/protocolos_guia_alimentar_fasciculo1-pdf).
- Escala de Bristol: [versão validada em português](https://www.scielo.br/j/rlae/a/vDBpwytKNhBsLbzyYkPygFq/?lang=en).
  Os textos daqui são simplificados.
- Perda de peso acima de 5% em 6 meses: [critério GLIM](https://www.espen.org/images/files/ESPEN-Fact-Sheets/ESPEN-Fact-Sheet-GLIM-Brazilian.pdf).
- Ilustrações: Berthe Hoola van Nooten, _Fleurs, fruits et feuillages choisis de l'île de Java_ (1880), do Missouri
  Botanical Garden, via [Biodiversity Heritage Library](https://doi.org/10.5962/bhl.title.466). Domínio público.
