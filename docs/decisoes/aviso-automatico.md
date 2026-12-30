# O aviso vai sozinho, e quem manda é código comum

**Contexto.** O lembrete só serve se sair todo dia, inclusive quando ninguém abre o painel. Mandar pelo WhatsApp sem uma pessoa apertar enviar pede a API oficial da Meta, que cobra por mensagem e quer cadastro de empresa. As bibliotecas não oficiais arriscam o número do consultório.

**Escolha.** O sistema grava o que avisar numa fila, junto com a mudança da agenda. Um agendador e o fim de cada pedido esvaziam essa fila. Quem decide a hora e o texto é código comum, sem IA: um lembrete precisa dar o mesmo resultado toda vez. Cada aviso é reservado antes de sair, então duas rodadas ao mesmo tempo não mandam duas vezes. Só sai entre 8h e 20h, e cada consulta recebe uma mensagem por vez.

Sem as variáveis do WhatsApp, a mensagem fica pronta no painel e uma pessoa aperta enviar. Na vitrine, onde qualquer um digita qualquer telefone, o envio é sempre de mentira.

**Custo.** O texto precisa ser aprovado pela Meta antes, e mudar uma palavra pede nova aprovação. Se o servidor cair no instante entre mandar e anotar, o aviso é tentado de novo e a pessoa pode receber dois. O que falha cinco vezes volta para o painel, para alguém resolver.

**Onde.** [`automatic.ts`](../../src/domain/notices/automatic.ts), [`dispatch-messages.ts`](../../src/application/notices/dispatch-messages.ts), [`messenger.ts`](../../src/infrastructure/whatsapp/messenger.ts). Teste: [`automation.ts`](../../tests/unit/application/cases/automation.ts).
