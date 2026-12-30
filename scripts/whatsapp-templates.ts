/**
 * Manda para a Meta aprovar os textos que o WhatsApp automático usa. Uma vez, ao ligar, e de novo quando um texto de
 * `automaticMessages` mudar. A aprovação costuma sair em minutos, e aparece no painel da Meta.
 *
 *   npm run whatsapp:templates
 */
import { createTemplates } from "@/infrastructure/whatsapp";
import { requireEnvironment } from "./environment";

const results = await createTemplates({
  businessAccountId: requireEnvironment("WHATSAPP_BUSINESS_ACCOUNT_ID"),
  token: requireEnvironment("WHATSAPP_TOKEN"),
});
for (const { name, error } of results) console.log(`${name}: ${error ?? "mandado para aprovação"}`);
if (results.some(({ error }) => error)) process.exitCode = 1;
