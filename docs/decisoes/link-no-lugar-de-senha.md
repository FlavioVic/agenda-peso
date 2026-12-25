# Link no lugar de senha para o paciente

**Contexto.** Ninguém cria conta para ir a uma consulta por mês. Um código curto com o telefone, que foi a primeira ideia, a pessoa perde.

**Escolha.** Marcar devolve um link com 32 bytes sorteados. O banco guarda só o hash. O segredo vem depois do `#`, então não aparece em log de servidor nem na prévia do WhatsApp. Ler as respostas em outro aparelho pede ainda os 4 últimos números do telefone.

**Custo.** Quem tem o link remarca e cancela. Quem perde o link depende do nutricionista para receber outro. Quatro números são poucos, e quem os protege é o limite de tentativas.

**Onde.** [`links.ts`](../../src/application/access/links.ts), [`unlock.ts`](../../src/application/access/unlock.ts), [`limits.ts`](../../src/application/shared/limits.ts). Teste: [`links.test.ts`](../../tests/unit/security/links.test.ts).
