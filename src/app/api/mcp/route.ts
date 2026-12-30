import { serveConnector } from "@/app/_server/connector";
import { getServer } from "@/app/_server/server";

/** O endereço que se cola num assistente de IA. Fala MCP, e quem entra é quem a pessoa autorizou em `/painel/conectar`. */
const serve = async (request: Request) => serveConnector(request, await getServer());

export { serve as DELETE, serve as GET, serve as POST };
