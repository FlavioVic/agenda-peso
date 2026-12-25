# Recusa é valor, não exceção

**Contexto.** "Horário já ocupado" e "link vencido" são respostas normais. Como exceção, elas atravessam uma Server Action sem tipo, e a tela descobre o erro pelo texto.

**Escolha.** Caso de uso devolve `ok` ou `fail` com um código. A tela que não traduz um código novo não compila. Devolver uma recusa também desfaz a transação, então não existe gravação pela metade. Exceção fica para defeito e para rede.

**Custo.** O driver do Postgres só desfaz quando algo é lançado. A unidade de trabalho lança uma classe interna e devolve o valor do outro lado, o que surpreende na primeira leitura. Registro que precisa sobreviver à recusa, como a tentativa negada na trilha, vai em outra transação.

**Onde.** [`result.ts`](../../src/domain/result.ts), [`unit-of-work.ts`](../../src/infrastructure/postgres/unit-of-work.ts), [`errors.ts`](../../src/application/contracts/errors.ts). Teste: [`transactions.ts`](../../tests/unit/memory/contract/transactions.ts), rodado nas duas bases.
