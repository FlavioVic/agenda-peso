export interface Key {
  id: string;
  bytes: Buffer;
}

/** A chave atual fecha. Todas abrem, até a troca de chave terminar e a antiga poder sair. */
export interface Keyring {
  current: Key;
  /** Com a atual na frente. */
  all: readonly Key[];
}

export interface SecurityKeys {
  keyring: Keyring;
  /** Assina o cookie do aparelho e resume, sem volta, endereços e códigos de recuperação. */
  lookupKey: Buffer;
  schedulerSecret: Buffer;
}

const KEY_NAME = "ENCRYPTION_KEYS";
const HEX_KEY = /^[0-9a-f]{64}$/i;
const KEY_ID = /^[a-z0-9_-]{1,32}$/i;

/** Formato `id:64hex,id:64hex`. A primeira é a atual. O erro nunca mostra valor, porque vai para o log da partida. */
export function parseKeyring(text: string | undefined): Keyring {
  if (!text) throw new Error(`Falta ${KEY_NAME}.`);
  const keys = text.split(",").map((entry, index) => parseKey(entry.trim(), index + 1));
  if (new Set(keys.map(({ id }) => id)).size < keys.length) throw new Error(`${KEY_NAME} tem dois nomes iguais.`);
  if (new Set(keys.map(({ bytes }) => bytes.toString("hex"))).size < keys.length) {
    throw new Error(`${KEY_NAME} tem a mesma chave com dois nomes.`);
  }
  return { current: keys[0]!, all: keys };
}

function parseKey(entry: string, position: number): Key {
  const [id = "", hex = "", ...rest] = entry.split(":");
  if (rest.length > 0 || !KEY_ID.test(id) || !HEX_KEY.test(hex)) {
    throw new Error(`${KEY_NAME}: a chave ${position} precisa ser nome:64 letras hexadecimais.`);
  }
  return { id, bytes: Buffer.from(hex, "hex") };
}

function parseSecret(name: string, text: string | undefined): Buffer {
  if (!text) throw new Error(`Falta ${name}.`);
  if (!HEX_KEY.test(text)) throw new Error(`${name} precisa ter 64 letras hexadecimais.`);
  return Buffer.from(text, "hex");
}

/** Confere tudo na partida: uma chave que serve a dois usos vaza os dois de uma vez. */
export function readKeys(env: Record<string, string | undefined>): SecurityKeys {
  const keyring = parseKeyring(env[KEY_NAME]);
  const lookupKey = parseSecret("LOOKUP_KEY", env["LOOKUP_KEY"]);
  const schedulerSecret = parseSecret("SCHEDULER_SECRET", env["SCHEDULER_SECRET"]);
  const encrypts = (secret: Buffer) => keyring.all.some(({ bytes }) => bytes.equals(secret));
  if (encrypts(lookupKey)) throw new Error(`LOOKUP_KEY não pode repetir uma chave de ${KEY_NAME}.`);
  if (encrypts(schedulerSecret) || schedulerSecret.equals(lookupKey)) {
    throw new Error("SCHEDULER_SECRET não pode repetir outra chave.");
  }
  return { keyring, lookupKey, schedulerSecret };
}
