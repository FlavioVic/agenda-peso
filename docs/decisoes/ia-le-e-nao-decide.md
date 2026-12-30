# A IA lê e resume, mas não decide

**Contexto.** Há dois lugares em que ler texto livre economiza tempo de gente: juntar as respostas da anamnese antes da consulta, e entender "consigo sim, até amanhã" como resposta ao lembrete.

**Escolha.** A IA fica atrás de uma porta com duas funções, `summarize` e `readReply`. O resumo recebe as respostas sem nome, telefone nem data, e só de quem aceitou o texto que fala disso. Aparece com o rótulo "Resumo feito por IA", ao lado das respostas originais. Os pontos de atenção continuam sendo regra escrita à mão: alergia não pode depender de modelo.

No WhatsApp, a IA separa o recado em três: vem, quer mudar, outra coisa. Quem quer mudar recebe o link e muda por conta própria. Na dúvida, a pessoa é mandada para o telefone do consultório.

**Custo.** O resumo pode errar, e por isso a tela pede para conferir. Dado de saúde sai do servidor, o que pede aceite e contrato. Há um teto de 60 chamadas por dia, para um erro ou um abuso não virar conta alta. Sem a chave, tudo funciona igual, só que sem resumo.

**Onde.** [`assistant.ts`](../../src/application/ports/assistant.ts), [`prompts.ts`](../../src/infrastructure/ai/prompts.ts), [`summarize.ts`](../../src/application/intake/summarize.ts), [`receive-reply.ts`](../../src/application/notices/receive-reply.ts). Testes: [`ai.ts`](../../tests/unit/application/cases/ai.ts), [`assistant.test.ts`](../../tests/unit/automatic/assistant.test.ts).
