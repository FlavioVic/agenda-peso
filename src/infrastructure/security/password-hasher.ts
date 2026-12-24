import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { PasswordHasher } from "@/application/ports";

interface Parameters {
  cost: number;
  blockSize: number;
  parallelization: number;
}

/** OWASP Password Storage: scrypt com N=2^17, r=8 e p=1. Cada conta usa 128 MiB. */
const REQUIRED: Parameters = { cost: 2 ** 17, blockSize: 8, parallelization: 1 };
const MAX_MEMORY = 160 * 2 ** 20;
const MAX_CONCURRENT = 2;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const STORED = /^scrypt\$(\d{1,10})\$(\d{1,3})\$(\d{1,3})\$([\w-]{22})\$([\w-]{43})$/;

export interface ScryptHasher extends PasswordHasher {
  /** Feito com parâmetros que não são os de hoje: vale refazer enquanto a senha está à mão. */
  isOutdated(hash: string): boolean;
}

export function createPasswordHasher(override: Partial<Parameters> = {}): ScryptHasher {
  const parameters = { ...REQUIRED, ...override };
  const { cost, blockSize, parallelization } = parameters;
  const prefix = `scrypt$${cost}$${blockSize}$${parallelization}$`;
  const inLine = createQueue(MAX_CONCURRENT);
  const derive = (password: string, salt: Buffer, using: Parameters) => inLine(() => deriveKey(password, salt, using));

  return {
    async hash(password) {
      const salt = randomBytes(SALT_BYTES);
      const hash = await derive(password, salt, parameters);
      return `${prefix}${salt.toString("base64url")}$${hash.toString("base64url")}`;
    },

    async verify(password, stored) {
      const known = parse(stored);
      if (!known) {
        // Sem conta, faz a mesma conta à toa: a demora não pode contar que a senha nem existe.
        await derive(password, randomBytes(SALT_BYTES), parameters);
        return false;
      }
      return timingSafeEqual(await derive(password, known.salt, known.parameters), known.hash);
    },

    isOutdated: (stored) => !stored.startsWith(prefix),
  };
}

function parse(stored: string | null) {
  const match = stored === null ? null : STORED.exec(stored);
  if (!match) return null;
  const parameters = { cost: Number(match[1]), blockSize: Number(match[2]), parallelization: Number(match[3]) };
  const memory = 128 * parameters.cost * parameters.blockSize * parameters.parallelization;
  if (memory >= MAX_MEMORY) return null;
  return { parameters, salt: Buffer.from(match[4]!, "base64url"), hash: Buffer.from(match[5]!, "base64url") };
}

/** O mesmo "ã" sai de um jeito do iPhone e de outro do Windows. NFKC iguala os dois antes da conta. */
const deriveKey = (password: string, salt: Buffer, parameters: Parameters) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, HASH_BYTES, { ...parameters, maxmem: MAX_MEMORY }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

/** Cada conta pesa 128 MiB. Sem fila, vinte pessoas errando a senha juntas derrubariam o servidor. */
function createQueue(places: number) {
  const waiting: (() => void)[] = [];
  let free = places;
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (free > 0) free--;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else free++;
    }
  };
}
