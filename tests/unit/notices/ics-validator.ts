/**
 * Um leitor de iCalendar escrito a partir da gramática da RFC 5545, e não do nosso gerador. Lança no primeiro
 * desvio. Só conhece o que uma consulta usa: propriedade fora destas tabelas é recusada em vez de ignorada.
 */
const LINE_BYTES = 75; // 3.1
const NAME = /^[A-Z0-9-]+$/i;
const PARAM_VALUE = /^(?:"[^"\p{Cc}]*"|[^";:,\p{Cc}]*)$/u;
const UTC = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;
const LOCAL = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/;
const OFFSET = /^([+-])(\d{2})(\d{2})$/;
const TEXT = /^(?:[^\\,;\p{Cc}]|\\[\\,;nN]|\t)*$/u; // 3.3.11
const TRIGGER = /^-?P(?:\d+W|(?:\d+D)?(?:T(?=\d)(?:\d+H)?(?:\d+M)?(?:\d+S)?)?)$/;

interface Property {
  value: string;
  params: Record<string, string>;
}
interface Component {
  name: string;
  properties: Map<string, Property[]>;
  children: Component[];
}
/** [mínimo, máximo] de vezes e o formato do valor. */
type Rule = [min: number, max: number, format: RegExp];

const VERSION: Rule = [1, 1, /^2\.0$/];
const RULES: Record<string, { properties: Record<string, Rule>; parent: string | null }> = {
  VCALENDAR: {
    parent: null,
    properties: { PRODID: [1, 1, TEXT], VERSION, CALSCALE: [0, 1, /^GREGORIAN$/], METHOD: [0, 1, NAME] },
  },
  VEVENT: {
    parent: "VCALENDAR",
    properties: {
      UID: [1, 1, TEXT],
      DTSTAMP: [1, 1, UTC],
      DTSTART: [1, 1, /./],
      DTEND: [0, 1, /./],
      SUMMARY: [0, 1, TEXT],
      LOCATION: [0, 1, TEXT],
      DESCRIPTION: [0, 1, TEXT],
      SEQUENCE: [0, 1, /^\d+$/],
      STATUS: [0, 1, /^(TENTATIVE|CONFIRMED|CANCELLED)$/],
      CLASS: [0, 1, /^(PUBLIC|PRIVATE|CONFIDENTIAL)$/],
      TRANSP: [0, 1, /^(OPAQUE|TRANSPARENT)$/],
      "LAST-MODIFIED": [0, 1, UTC],
    },
  },
  VALARM: {
    parent: "VEVENT",
    properties: { ACTION: [1, 1, /^DISPLAY$/], TRIGGER: [1, 1, TRIGGER], DESCRIPTION: [1, 1, TEXT] },
  },
  VTIMEZONE: { parent: "VCALENDAR", properties: { TZID: [1, 1, TEXT] } },
  STANDARD: {
    parent: "VTIMEZONE",
    properties: {
      DTSTART: [1, 1, LOCAL],
      TZOFFSETFROM: [1, 1, OFFSET],
      TZOFFSETTO: [1, 1, OFFSET],
      TZNAME: [0, 1, TEXT],
    },
  },
};

const demand: (condition: unknown, message: string) => asserts condition = (condition, message) => {
  if (!condition) throw new Error(message);
};

function unfold(file: string): string[] {
  const bytes = new TextEncoder().encode(file);
  const physical: string[] = [];
  let start = 0;
  for (let i = 0; i < bytes.length; i++) {
    demand(bytes[i] !== 10 || bytes[i - 1] === 13, "quebra de linha sem CR");
    demand(bytes[i] !== 13 || bytes[i + 1] === 10, "quebra de linha sem LF");
    if (bytes[i] !== 10) continue;
    const line = bytes.slice(start, i - 1);
    demand(line.length <= LINE_BYTES, `linha com ${line.length} bytes`);
    demand(line.length > 0, "linha vazia");
    // Fatal: letra partida ao meio por uma dobra não é UTF-8 válido.
    physical.push(new TextDecoder("utf-8", { fatal: true }).decode(line));
    start = i + 1;
  }
  demand(start === bytes.length, "última linha sem CRLF");
  const logical: string[] = [];
  for (const line of physical) {
    if (!/^[ \t]/.test(line)) logical.push(line);
    else {
      demand(logical.length > 0, "o arquivo começa por uma continuação");
      logical.push(logical.pop() + line.slice(1));
    }
  }
  return logical;
}

function parseLine(line: string): Property & { name: string } {
  // O primeiro ":" fora de aspas separa o valor.
  const [, head, value] = /^((?:[^":]|"[^"]*")*):(.*)$/su.exec(line) ?? [];
  demand(head !== undefined && value !== undefined, `linha sem valor: ${line}`);
  const [name, ...params] = head.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  demand(name && NAME.test(name), `nome inválido: ${line}`);
  const pairs = params.map((param) => {
    const [, key, text] = /^([^=]+)=(.*)$/.exec(param) ?? [];
    demand(key && NAME.test(key) && text !== undefined && PARAM_VALUE.test(text), `parâmetro inválido: ${line}`);
    return [key.toUpperCase(), text.replace(/^"|"$/g, "")];
  });
  return { name: name.toUpperCase(), value, params: Object.fromEntries(pairs) as Record<string, string> };
}

function parseTree(lines: string[]): Component {
  const open: Component[] = [];
  let root: Component | null = null;
  for (const line of lines) {
    demand(root === null, "há conteúdo depois do fim do calendário");
    const { name, value, params } = parseLine(line);
    const current = open.at(-1);
    if (name === "BEGIN") {
      const component = { name: value, properties: new Map<string, Property[]>(), children: [] };
      demand(RULES[value], `componente desconhecido: ${value}`);
      demand(RULES[value].parent === (current?.name ?? null), `${value} no lugar errado`);
      current?.children.push(component);
      open.push(component);
    } else if (name === "END") {
      demand(current?.name === value, `END:${value} sem par`);
      open.pop();
      if (open.length === 0) root = current;
    } else {
      demand(current, "propriedade fora do calendário");
      current.properties.set(name, [...(current.properties.get(name) ?? []), { value, params }]);
    }
  }
  demand(root, "calendário sem fim");
  return root;
}

function checkRules({ name, properties, children }: Component): void {
  const rules = RULES[name]!.properties;
  for (const property of properties.keys()) demand(rules[property], `${property} desconhecido em ${name}`);
  for (const [property, [min, max, format]] of Object.entries(rules)) {
    const found = properties.get(property) ?? [];
    demand(found.length >= min && found.length <= max, `${found.length} vezes ${property} em ${name}`);
    for (const { value } of found) demand(format.test(value), `valor inválido em ${property}: ${value}`);
  }
  for (const child of children) checkRules(child);
}

const wall = (match: RegExpExecArray): number => {
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number) as [number, ...number[]];
  const time = Date.UTC(year, month! - 1, day, hour, minute, second);
  const digits = new Date(time).toISOString().replace(/\D/g, "").slice(0, 14);
  demand(digits === match[0].replace(/\D/g, ""), `data que não existe: ${match[0]}`);
  return time;
};

function offsetOf(zone: Component, time: number): number {
  const rule = zone.children
    .map(({ properties }) => ({
      since: wall(LOCAL.exec(properties.get("DTSTART")![0]!.value)!),
      offset: OFFSET.exec(properties.get("TZOFFSETTO")![0]!.value)!,
    }))
    .filter(({ since }) => since <= time)
    .sort((a, b) => b.since - a.since)[0];
  demand(rule, "nenhuma regra do fuso vale nessa data");
  const [, sign, hours, minutes] = rule.offset;
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) * 60_000;
}

function readInstant({ value, params }: Property, zones: Component[]): string {
  const utc = UTC.exec(value);
  if (utc) {
    demand(!params.TZID, "hora em UTC não leva TZID");
    return new Date(wall(utc)).toISOString();
  }
  const local = LOCAL.exec(value);
  demand(local, `hora inválida: ${value}`);
  demand(params.TZID, "hora local sem TZID muda de lugar com o aparelho");
  const zone = zones.find(({ properties }) => properties.get("TZID")![0]!.value === params.TZID);
  demand(zone, `VTIMEZONE de ${params.TZID} não está no arquivo`);
  return new Date(wall(local) - offsetOf(zone, wall(local))).toISOString();
}

const unescape = (text: string) => text.replace(/\\(.)/g, (_, char: string) => (/n/i.test(char) ? "\n" : char));

export function readCalendar(file: string) {
  const root = parseTree(unfold(file));
  checkRules(root);
  const [event, ...others] = root.children.filter(({ name }) => name === "VEVENT");
  demand(event && others.length === 0, "esperava uma consulta só");
  const zones = root.children.filter(({ name }) => name === "VTIMEZONE");
  for (const zone of zones) demand(zone.children.length > 0, "fuso sem regra");

  const first = (name: string) => event.properties.get(name)?.[0];
  const text = (name: string) => (first(name) ? unescape(first(name)!.value) : null);
  const end = first("DTEND");
  demand(end, "consulta sem fim");
  const period = { start: readInstant(first("DTSTART")!, zones), end: readInstant(end, zones) };
  demand(period.end > period.start, "o fim não vem depois do começo"); // 3.8.2.2
  return {
    ...period,
    method: root.properties.get("METHOD")?.[0]?.value ?? null,
    uid: text("UID")!,
    sequence: Number(first("SEQUENCE")?.value ?? 0),
    stamp: readInstant(first("DTSTAMP")!, zones),
    summary: text("SUMMARY"),
    location: text("LOCATION"),
    description: text("DESCRIPTION"),
    status: text("STATUS"),
    visibility: text("CLASS"),
    busy: text("TRANSP") !== "TRANSPARENT",
    alarms: event.children.map(({ properties }) => properties.get("TRIGGER")![0]!.value),
  };
}
