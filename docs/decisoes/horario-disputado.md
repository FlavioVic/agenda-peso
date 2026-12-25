# Quem decide o horário disputado é o banco

**Contexto.** Duas pessoas podem confirmar 10h30 no mesmo instante. Conferir na tela, ou ler e depois gravar, deixa uma janela em que as duas passam.

**Escolha.** Duas camadas. Toda mudança na agenda pega uma trava do profissional no Postgres (`pg_advisory_xact_lock`) e refaz a conta dos horários dentro da transação. Isso cobre o que depende de configuração, como intervalo e bloqueio. Por baixo, uma restrição de exclusão recusa sobreposição, venha a escrita de onde vier.

**Custo.** As mudanças na agenda de um consultório acontecem uma por vez. Para um nutricionista isso não aparece; para uma clínica grande, a trava teria que ser por profissional e por dia. O produto também fica preso ao PostgreSQL.

**Onde.** [`unit-of-work.ts`](../../src/infrastructure/postgres/unit-of-work.ts), [`0001_prevent_overlaps.sql`](../../drizzle/0001_prevent_overlaps.sql). Teste: [`concurrency.test.ts`](../../tests/db/repositories/concurrency.test.ts), com 50 pedidos simultâneos, com a trava e sem ela.
