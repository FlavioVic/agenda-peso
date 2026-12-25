# A mensagem fica pronta, mas quem envia é uma pessoa

**Contexto.** O paciente espera o aviso no WhatsApp. A API oficial [cobra por mensagem entregue](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) e pede cadastro de empresa. As bibliotecas não oficiais arriscam o número do consultório.

**Escolha.** O sistema decide o que avisar e quando, e grava isso numa fila junto com a mudança da agenda. O painel abre o WhatsApp com o texto pronto e o nutricionista aperta enviar. O texto nasce na hora e não é guardado.

**Custo.** Se ele não abrir o painel, ninguém é avisado. O lembrete leva isso em conta: vence na abertura de um dia de atendimento, e não às 10h de um domingo. O sistema também não sabe se a mensagem foi mesmo enviada, e pergunta.

**Onde.** [`plan.ts`](../../src/domain/notices/plan.ts), [`reminder.ts`](../../src/domain/notices/reminder.ts), [`announce.ts`](../../src/application/notices/announce.ts). Teste: [`announce.test.ts`](../../tests/unit/notices/announce.test.ts).
