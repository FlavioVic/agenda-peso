/**
 * domain → application → infrastructure e features → app e demo.
 * Cada regra diz de onde, para onde e por quê. `npm run lint:layers` falha se alguém passar por cima.
 */
const BROWSER_SAFE = "^src/(fixtures|infrastructure/(memory|pdf|calendar|zip))/";
/** Módulo do Node não tem extensão: "crypto", "fs/promises". Arquivo sempre tem. */
const NODE_MODULE = "^(node:)?[a-z_/]+$";
const SHARED_FEATURES = "shell|ui|stage";

/** @type {import("dependency-cruiser").IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "domain-is-pure",
      comment: "Regra de negócio não conhece pacote, banco, tela nem Node.",
      severity: "error",
      from: { path: "^src/domain/" },
      to: { pathNot: "^src/domain/" },
    },
    {
      name: "content-is-data",
      comment: "Texto não executa nada. Do domínio, só tipos.",
      severity: "error",
      from: { path: "^src/content/" },
      to: { pathNot: "^src/(content|domain)/" },
    },
    {
      name: "content-takes-only-types",
      comment: "Texto que chama regra vira regra escondida.",
      severity: "error",
      from: { path: "^src/content/" },
      to: { path: "^src/domain/", dependencyTypesNot: ["type-only"] },
    },
    {
      name: "design-is-data",
      comment: "Cor, medida, fonte e símbolo não dependem do produto.",
      severity: "error",
      from: { path: "^src/design/" },
      to: { pathNot: "^src/design/|(^|/)node_modules/(react|@types/react|@fontsource[^/]*)/" },
    },
    {
      name: "application-knows-only-ports",
      comment: "Caso de uso fala com o mundo pelas portas. De fora, só o Zod, para validar a entrada.",
      severity: "error",
      from: { path: "^src/application/" },
      to: { pathNot: "^src/(application|domain|content)/|(^|/)node_modules/zod/" },
    },
    {
      name: "contracts-stand-alone",
      comment: "O contrato vai para o navegador: não pode puxar porta nem caso de uso.",
      severity: "error",
      from: { path: "^src/application/contracts/" },
      to: { pathNot: "^src/(application/contracts|domain)/" },
    },
    {
      name: "infrastructure-has-no-screen",
      comment: "Adaptador não conhece tela nem rota.",
      severity: "error",
      from: { path: "^src/infrastructure/" },
      to: { path: "^(src/(features|app)|demo)/|(^|/)node_modules/next/" },
    },
    {
      name: "fixtures-are-neutral",
      comment: "Os dados fictícios servem ao Postgres e à memória, sem depender de nenhum.",
      severity: "error",
      from: { path: "^src/fixtures/" },
      to: { path: "^(src/(infrastructure|features|app)|demo)/" },
    },
    {
      name: "runs-in-the-browser",
      comment: "Isto roda também na demonstração, onde não existe Node.",
      severity: "error",
      from: { path: BROWSER_SAFE },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "features-talk-to-contracts",
      comment: "Tela só conhece o contrato. Caso de uso, porta e adaptador ficam do outro lado do gateway.",
      severity: "error",
      from: { path: "^src/features/" },
      to: { path: "^src/application/(?!contracts/)|^(src/(infrastructure|fixtures|app)|demo)/" },
    },
    {
      name: "features-without-next",
      comment: "A mesma tela roda no Next e na demonstração. Use Link e useNavigation de features/shell.",
      severity: "error",
      from: { path: "^src/features/" },
      to: { path: "(^|/)node_modules/next/|^next(/|$)" },
    },
    {
      name: "features-without-node",
      comment: "Tela roda no navegador.",
      severity: "error",
      from: { path: "^src/features/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "features-stay-apart",
      comment: "Uma tela não importa outra. O que é comum mora em shell, ui ou stage.",
      severity: "error",
      from: { path: "^src/features/([^/]+)/" },
      to: { path: "^src/features/", pathNot: `^src/features/($1|${SHARED_FEATURES})/` },
    },
    {
      name: "demo-has-no-server",
      comment: "A demonstração é uma pasta de arquivos estáticos.",
      severity: "error",
      from: { path: "^demo/" },
      to: { path: "^src/(app|infrastructure/(postgres|mail))/|(^|/)node_modules/next/" },
    },
    {
      name: "demo-never-reaches-node",
      comment: "Nem de forma indireta: o navegador não tem Node para oferecer.",
      severity: "error",
      from: { path: "^demo/", pathNot: "^demo/vite\\.config\\.ts$" },
      to: { path: NODE_MODULE, reachable: true },
    },
    {
      name: "nobody-imports-the-edges",
      comment: "app e demo montam tudo; ninguém depende deles.",
      severity: "error",
      from: { pathNot: "^(src/app|demo)/" },
      to: { path: "^(src/app|demo)/" },
    },
    {
      name: "no-cycles",
      comment: "Ciclo de execução esconde quem depende de quem. Ciclo só de tipos some na compilação.",
      severity: "error",
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
    },
    {
      name: "use-cases-in-one-direction",
      comment: "Entre as pastas de application também não há volta: quem usa quem se lê só para um lado.",
      severity: "error",
      scope: "folder",
      from: { path: "^src/application/" },
      to: { circular: true },
    },
    {
      name: "no-missing-imports",
      comment: "Import que não resolve escapa de todas as outras regras.",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    doNotFollow: { path: "node_modules" },
    exclude: { path: "^demo/dist/" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".css", ".d.ts"],
    },
  },
};
