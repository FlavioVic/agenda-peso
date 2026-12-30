# Banco

PostgreSQL 16, Drizzle para as consultas e migrações em SQL na pasta [`drizzle/`](../drizzle). Toda tabela pertence a um profissional, menos `rate_limits`, que só guarda contagem.

```mermaid
erDiagram
  professionals ||--o| settings : configura
  professionals ||--o{ services : oferece
  professionals ||--o{ working_hours : atende
  professionals ||--o{ blocks : bloqueia
  professionals ||--o{ holiday_years : importou
  professionals ||--o{ staff_sessions : entra
  professionals ||--o{ recovery_codes : guarda
  professionals ||--o{ patients : cadastra
  professionals ||--o{ audit_log : registra
  patients ||--o{ appointments : marca
  patients ||--o{ measurements : "mede (cifrado)"
  appointments ||--o{ appointment_changes : historia
  appointments ||--o{ access_tokens : "link (hash)"
  appointments ||--o{ consents : aceite
  appointments ||--o| intakes : anamnese
  intakes ||--o{ intake_versions : "versões (cifrado)"
  intake_versions ||--o| intake_summaries : "resumo da IA (cifrado)"
  appointments ||--o| intake_drafts : "rascunho (cifrado)"
  appointments ||--o| notes : "anotação (cifrado)"
  appointments ||--o| agreements : "combinados (cifrado)"
  appointments ||--o{ outbox : avisa
```

## O que o banco garante sozinho

Estas regras valem mesmo que o código da aplicação tenha um defeito, ou que alguém escreva direto no banco.

| Garantia                                                | Como                                                                            | Teste                                                                                                                                |
| ------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Duas consultas não canceladas nunca se cruzam           | restrição de exclusão por profissional, dia e minutos                           | [`guarantees.test.ts`](../tests/db/schema/guarantees.test.ts), [`concurrency.test.ts`](../tests/db/repositories/concurrency.test.ts) |
| A trilha de acesso só cresce                            | a aplicação não tem permissão de alterar, e um gatilho recusa até o dono        | [`guarantees.test.ts`](../tests/db/schema/guarantees.test.ts)                                                                        |
| Anamnese enviada não muda nem some                      | gatilho; passam só a troca de chave, a limpeza por prazo e o pedido de exclusão | [`guarantees.test.ts`](../tests/db/schema/guarantees.test.ts)                                                                        |
| O mesmo aviso não entra duas vezes                      | chave única por profissional                                                    | [`guarantees.test.ts`](../tests/db/schema/guarantees.test.ts)                                                                        |
| Link, sessão e código só entram como hash de 32 bytes   | `CHECK` em cada coluna                                                          | [`guarantees.test.ts`](../tests/db/schema/guarantees.test.ts)                                                                        |
| Quem copia o banco não lê resposta, anotação nem medida | cifra feita antes de gravar, com o nome da chave ao lado                        | [`privacy.test.ts`](../tests/db/repositories/privacy.test.ts)                                                                        |
| Quem tem prontuário não é apagado por engano            | a aplicação só alcança `erase_on_request`, que confere os 20 anos de novo       | [`erase.test.ts`](../tests/db/schema/erase.test.ts)                                                                                  |
| A aplicação não apaga antes da hora                     | os prazos moram em `purge_expired`, que recusa data no futuro                   | [`purge.test.ts`](../tests/db/schema/purge.test.ts)                                                                                  |

## Dois papéis

| Papel     | Variável             | Faz                                    |
| --------- | -------------------- | -------------------------------------- |
| dono      | `DATABASE_OWNER_URL` | migração, seed e scripts de manutenção |
| aplicação | `DATABASE_URL`       | o produto rodando                      |

A aplicação não muda tabela, não esvazia tabela e não apaga registro de prontuário. O que ela pode fazer em cada tabela está em [`grants.ts`](../src/infrastructure/postgres/grants.ts), e tabela nova sem linha ali derruba um teste. O servidor de produção não precisa conhecer o endereço do dono. A exceção é a [vitrine](no-ar.md#a-vitrine), que só tem paciente inventado.

## Comandos

```bash
npm run db:migrate            # cria ou atualiza as tabelas e refaz as permissões
npm run db:seed               # cria a conta; rodar de novo só preenche o que está vazio
npm run db:seed -- --demo     # põe também o consultório fictício, só em banco novo
npm run db:backup -- <pasta>  # cópia inteira, cifrada; ver "No ar"
npm run db:restore -- <arq>   # volta uma cópia para um banco vazio
npm run db:generate           # escreve a próxima migração depois de mudar o esquema
```

Para começar do zero com Docker: `docker compose down -v`. Sem Docker, `scripts/dev-db.sh outro` cria o banco `ap_outro` e mostra os dois endereços para o `.env`.
