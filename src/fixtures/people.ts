/** Nomes inventados. O número é o fim do telefone, na faixa (11) 90000-00NN. */
export const PEOPLE = {
  helena: ["Helena Sampaio Prado", 1],
  taina: ["Tainá Barreto Luz", 2],
  joel: ["Joel Nakamura Pires", 3],
  marlene: ["Marlene Couto Dias", 4],
  // A filha usa o próprio WhatsApp para as duas.
  livia: ["Lívia Couto Dias", 4],
  rafael: ["Rafael Antunes Brito", 5],
  cecilia: ["Cecília Moura Tavares", 6],
  otavio: ["Otávio Lins Ferraz", 7],
  priscila: ["Priscila Nogueira Vaz", 8],
  wesley: ["Wesley Amorim Costa", 9],
  ivone: ["Ivone Teles Machado", 10],
  renan: ["Renan Bastos Queiroz", 11],
  sonia: ["Sônia Kato Ribeiro", 12],
  breno: ["Breno Falcão Guedes", 13],
  patricia: ["Patrícia Rezende Maia", 14],
  davi: ["Davi Cardoso Leme", 15],
  lucimar: ["Lucimar Fontes Aguiar", 16],
  edson: ["Edson Paiva Rangel", 17],
  noemi: ["Noemi Castilho Braga", 18],
  gustavo: ["Gustavo Peçanha Reis", 19],
  vera: ["Vera Andrade Lobo", 20],
  samuel: ["Samuel Pinho Arantes", 21],
  jandira: ["Jandira Mota Esteves", 22],
  amelia: ["Amélia Torres Vidal", 23],
  nilo: ["Nilo Valadares Melo", 24],
  teresa: ["Teresa Cunha Vilela", 25],
  // Voltou depois de meses e respondeu tudo de novo.
  dalva: ["Dalva Peixoto Ramires", 26],
} as const;

export type PersonId = keyof typeof PEOPLE;

export const PERSON_IDS = Object.keys(PEOPLE) as PersonId[];

export const phoneOf = (person: PersonId) => `119000000${String(PEOPLE[person][1]).padStart(2, "0")}`;
