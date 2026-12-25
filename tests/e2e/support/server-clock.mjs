/**
 * Entra no servidor antes de tudo e troca a hora dele pela da história. Continua andando, só que a partir de outro
 * ponto: o teste manda a hora por mensagem de processo, e o produto não sabe que está em teste.
 */
const RealDate = Date;
let shift = RealDate.parse(process.env.STORY_NOW) - RealDate.now();
const now = () => RealDate.now() + shift;

globalThis.Date = new Proxy(RealDate, {
  construct: (target, args) => Reflect.construct(target, args.length > 0 ? args : [now()]),
  apply: () => new RealDate(now()).toString(),
  get: (target, key) => (key === "now" ? now : Reflect.get(target, key)),
});

process.on("message", ({ storyNow }) => {
  shift = RealDate.parse(storyNow) - RealDate.now();
  process.send({ storyNow });
});
