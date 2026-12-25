# O formulário é um dado

**Contexto.** A anamnese muda conforme a pessoa: quem é menor informa o responsável, quem não tem alergia não descreve reação, quem vai de forma presencial não digita o peso. A mesma lista alimenta a tela, a validação, o painel e o PDF.

**Escolha.** As perguntas, a ordem e as condições ficam em um arquivo. A tela pergunta o que está visível, e o servidor refaz as condições e descarta resposta de pergunta que não deveria ter aparecido. Os avisos ao nutricionista são outra lista, com a regra e o motivo.

**Custo.** Cada tipo novo de campo ainda pede uma peça de tela. Condição que olhe para uma pergunta posterior não é possível, de propósito.

**Onde.** [`questions.ts`](../../src/domain/intake/questions.ts), [`fields.ts`](../../src/domain/intake/fields.ts), [`alerts.ts`](../../src/domain/intake/alerts.ts). Teste: [`properties.test.ts`](../../tests/unit/intake/properties.test.ts) e [`validation.test.ts`](../../tests/unit/intake/validation.test.ts).
