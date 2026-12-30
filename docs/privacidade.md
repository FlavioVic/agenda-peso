# Privacidade

O produto guarda dado de saúde, que a LGPD trata como sensível. Este documento diz o que fica guardado, por quanto tempo, quem consegue ler e o que continua arriscado. Ninguém da área jurídica revisou este texto, nem o do aceite.

## O que fica guardado

| Dado                                   | Como                                                                    | Por quanto tempo                                                         |
| -------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Nome e WhatsApp                        | legível, a agenda precisa                                               | sem prontuário, 12 meses depois da última consulta                       |
| Dia, hora e tipo da consulta           | legível                                                                 | igual ao cadastro; depois de apagar, sobra o horário sem dizer de quem   |
| Rascunho da anamnese                   | cifrado                                                                 | some no envio, ou 7 dias depois do horário da consulta                   |
| Respostas enviadas, todas as versões   | cifrado                                                                 | consulta cancelada ou falta: 30 dias. Consulta atendida: vira prontuário |
| Resumo feito por IA                    | cifrado, um para cada versão das respostas                              | junto com as respostas                                                   |
| Medidas, anotações e combinados        | valor, método e texto cifrados; o tipo da medida e o dia ficam legíveis | prontuário                                                               |
| Aceite                                 | versão, data e hash do texto lido                                       | junto com as respostas                                                   |
| Link do paciente                       | só o hash                                                               | 30 dias depois de vencer                                                 |
| Chave do assistente ligado por MCP     | só o hash                                                               | 90 dias, ou até alguém desligar em Ajustes                               |
| Senha do painel                        | scrypt, N=131072                                                        | enquanto a conta existir                                                 |
| Último dia em que foi chamado a voltar | legível                                                                 | igual ao cadastro                                                        |
| Trilha de acesso                       | ids, sem nome                                                           | não se apaga                                                             |

Prontuário nunca é apagado sozinho. Vinte anos depois do último registro, quem decide é uma pessoa: a limpeza já calcula quais cadastros passaram do prazo, mas nenhuma tela mostra essa lista ainda. Os prazos moram em [`0003_expire_and_erase.sql`](../drizzle/0003_expire_and_erase.sql) e em [`0008_agreements_are_record.sql`](../drizzle/0008_agreements_are_record.sql), e são testados em [`purge.test.ts`](../tests/db/schema/purge.test.ts), [`retention.test.ts`](../tests/db/schema/retention.test.ts) e [`erase.test.ts`](../tests/db/schema/erase.test.ts). A limpeza roda uma vez por dia, quando o agendador do servidor chama `POST /api/avisos/despachar`. Sem o agendador, nada vence.

## A cifra

Respostas, rascunho, anotações, combinados, medidas e o segredo do segundo fator passam por AES-256-GCM antes de chegar ao banco. O nome da tabela, o id da linha e a versão entram na autenticação, então um texto cifrado levado para outra linha não abre. [`privacy.test.ts`](../tests/db/repositories/privacy.test.ts) planta respostas, copia o banco inteiro e procura por elas.

A chave tem nome e pode ser trocada com o produto no ar. O passo a passo está no começo de [`rotate-key.ts`](../scripts/rotate-key.ts). Perder a chave é perder as anamneses: guarde uma cópia fora do servidor.

## A cópia de segurança

`npm run db:backup -- <pasta> --guardar 30` tira uma cópia inteira, cifrada com uma chave só dela, relê o arquivo para conferir que abre e apaga as que passaram de 30 dias. Quem levar a cópia e a `BACKUP_KEY` vê nome, telefone e agenda, mas não as respostas, que têm outra chave. [`backup.test.ts`](../tests/db/access/backup.test.ts) tira a cópia, restaura num banco vazio e compara os dois, linha por linha e permissão por permissão.

## Quem entra

**Paciente.** Não tem senha. O link traz 32 bytes sorteados depois do `#`, que o navegador não manda no pedido. A página troca esse pedaço por um cookie e limpa o endereço. O link abre a consulta. As respostas pedem também os 4 últimos números do WhatsApp em cada aparelho novo, com 5 erros em 15 minutos e 15 no total. O link vence 7 dias depois da consulta, e as respostas fecham na hora em que ela começa.

Quando o nutricionista escreve o que ficou combinado, o link daquela consulta passa a abrir por 90 dias. Ele diz só que há algo combinado: para ler, a pessoa digita os 4 números, também no aparelho em que marcou. A mensagem de WhatsApp não diz o que foi combinado, e a página de outra consulta da mesma pessoa não mostra.

**Nutricionista.** Senha de 15 letras ou mais e segundo fator por aplicativo, que a instalação pode exigir. Ligar o segundo fator pede a senha de novo, para uma sessão esquecida aberta não virar dona da conta. Quem esquece a senha a troca com um dos 8 códigos guardados em papel, e com o segundo fator ligado precisa também do aplicativo: o papel achado por outra pessoa não abre a conta. Na vitrine (`SHOWCASE=1`), onde a senha é compartilhada, o servidor recusa trocar a senha, ligar o segundo fator e fazer códigos. A sessão dura 12 horas, e o aparelho que não foi marcado como próprio sai depois de 30 minutos parado. Todo método do painel passa por [`guard.ts`](../src/application/access/guard.ts), e método novo que não esteja na lista não compila.

**Trilha.** Cada leitura de anamnese grava uma linha antes de o dado sair. Se a gravação falhar, a leitura falha junto.

## O que sai do servidor

- **WhatsApp:** a mensagem leva primeiro nome, dia, hora e link, e passa pela Meta. Com a API ligada ela vai sozinha; sem a API, o painel deixa pronta e o nutricionista aperta enviar. O que o paciente responde não é guardado.
- **IA:** com `ANTHROPIC_API_KEY`, as respostas da anamnese vão para a Anthropic, sem nome, telefone, nome do responsável nem data. Só as de quem aceitou o texto que conta isso, da versão 2026-12-29 em diante, e cada envio fica na trilha. O que o paciente escreveu num campo aberto vai como está, inclusive um nome. O recado de WhatsApp em texto solto também é lido por ela. A Anthropic guarda o que recebe por 30 dias, porque o modelo usado exige.
- **Assistente ligado por MCP:** vê nome, dia e hora das consultas e o final do telefone, e pode marcar, mudar e cancelar. Não vê resposta, medida, anotação nem combinado.
- **E-mail:** só para o nutricionista, quando um paciente mexe em consulta de hoje ou de amanhã. Sem nome e sem resposta.
- **Log:** hora, rota, código e número do pedido. Erro do banco perde os valores antes de ser escrito.

## O que continua arriscado

- Quem copia os cookies de um celular liberado entra como aquele celular até a hora da consulta.
- Um parente que tem o link e sabe o número do WhatsApp lê as respostas.
- Quem usa a conta do assistente que o nutricionista ligou mexe na agenda por ele. Celular perdido pede desligar o assistente em Ajustes.
- O resumo da IA pode errar ou deixar algo de fora. Ele não troca a leitura das respostas.
- Quem tem acesso ao servidor e à chave lê tudo, e isso não aparece na trilha.
- Com `TRUSTED_PROXY=0`, todas as visitas dividem o mesmo contador: cinco senhas erradas de um estranho travam por 15 minutos a entrada em aparelho novo. O aparelho que já entrou não é afetado. Com `TRUSTED_PROXY=1` cada endereço tem a sua conta, e ainda assim 30 erros por hora, somados, fecham a entrada em aparelho novo por até uma hora.
- O limite geral é de 40 marcações por dia, e cada rede marca até 10. Uma pessoa sozinha não fecha mais a agenda dos outros, mas quem tiver quatro redes, com nomes e números inventados, ainda fecha a agenda pública até o dia seguinte.
- A anotação que ainda não foi salva fica legível no aparelho do nutricionista até o servidor confirmar. Depois de 12 horas ela não vale mais, mas só é apagada quando alguém abre o painel ou a tela de entrada naquele aparelho.
- Nada aqui substitui um teste de invasão feito por alguém de fora.

## Pedidos do paciente

Os dois ficam no fim da ficha, no painel. **Baixar uma cópia de tudo** entrega um arquivo com a ficha e as anamneses em PDF, para ler, e os dados em JSON, para levar a outro lugar. O que a pessoa começou a responder e não enviou vai à parte, num arquivo que diz isso no nome. Ali nada está cifrado: apague do computador depois de entregar.

**Apagar o cadastro** recusa quando há prontuário com menos de 20 anos, e o banco confere de novo por conta própria. Os dois pedidos ficam na trilha. Ordem da Justiça é a única coisa que passa por cima do prazo, e só por script, com o papel dono do banco:

```bash
npx tsx --env-file-if-exists=.env scripts/erase-patient.ts <id> --motivo legal_order
```

Conferir se quem pede é mesmo o paciente continua sendo tarefa de gente. Depois de restaurar uma cópia de segurança, repita as exclusões feitas desde então.

## O que só um advogado resolve

- Se a base legal é o consentimento, a tutela da saúde ou as duas em momentos diferentes.
- Se a anamnese enviada antes da consulta já é prontuário, e o que fazer depois dos 20 anos.
- Atendimento a menor de idade.
- Contrato com a hospedagem, a Meta e a Anthropic, e dado de saúde tratado fora do Brasil.
- Se o aceite da anamnese basta para o resumo por IA, ou se ele pede um aceite só dele.
- Se o consultório entra nas regras mais leves da ANPD para negócio pequeno, ou se o dado de saúde o tira delas.
