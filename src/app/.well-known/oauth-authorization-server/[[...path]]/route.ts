import { describeConnector } from "@/app/_server/connector";
import { getServer } from "@/app/_server/server";

const describe = async (request: Request) => describeConnector(request, await getServer());

export { describe as GET, describe as OPTIONS };
