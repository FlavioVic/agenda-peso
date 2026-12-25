# O mesmo código no servidor e no navegador

**Contexto.** Quem quer ver o produto não deveria precisar de banco, conta nem hospedagem. Uma versão de mentira, com dados fixos, envelheceria na primeira mudança.

**Escolha.** As telas só conhecem um contrato, o `gateway`. No Next, ele chama Server Actions. Na demonstração, chama os mesmos casos de uso no navegador, sobre repositórios em memória. As duas bases passam pela mesma bateria de testes.

**Custo.** Cada repositório existe duas vezes. Os casos de uso não podem usar nada do Node, nem recursos que só o Postgres tem. O que o banco garante sozinho, a memória imita.

**Onde.** [`gateway.ts`](../../src/application/contracts/gateway.ts), [`demo/practice.ts`](../../demo/practice.ts), [`infrastructure/memory`](../../src/infrastructure/memory). Teste: [`contract.test.ts`](../../tests/db/repositories/contract.test.ts) e [`practice.test.ts`](../../tests/unit/demo/practice.test.ts).
