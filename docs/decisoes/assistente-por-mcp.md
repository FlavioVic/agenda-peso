# O assistente entra por MCP, e a saúde fica de fora

**Contexto.** O nutricionista já conversa com um assistente de IA no celular. Pedir "passa a Helena para quinta" ali é mais rápido do que abrir o painel. O MCP é o padrão aberto para isso, e funciona em mais de um assistente.

**Escolha.** O produto tem um servidor MCP em `/api/mcp`, com sete ferramentas de agenda. Elas chamam os mesmos casos de uso das telas, com as mesmas travas e recusas. A entrada é por OAuth 2.1 com PKCE: a pessoa lê, no painel, o que o assistente vai poder fazer, e aperta Ligar. A chave vale 90 dias, aparece em "Aparelhos conectados" e pode ser desligada ali.

Nenhuma ferramenta lê anamnese, medida ou anotação, nem devolve o link do paciente. Do telefone sai só o final.

**Custo.** Nome e horário das consultas passam pela empresa do assistente que a pessoa ligar. Só entram endereços de retorno conhecidos, do Claude e do ChatGPT, ou da própria máquina: outro assistente pede uma linha de código.

**Onde.** [`server.ts`](../../src/infrastructure/mcp/server.ts), [`connector.ts`](../../src/application/access/connector.ts). Testes: [`connector.test.ts`](../../tests/unit/app/connector.test.ts), [`connector.spec.ts`](../../tests/e2e/staff/connector.spec.ts).
