import { hashPassword } from "@/server/crypto";

const password = process.argv[2];
if (!password || password.length < 12) {
  console.error('Uso: npm run auth:hash -- "senha com pelo menos 12 caracteres"');
  process.exit(1);
}
console.log(`PROFESSIONAL_PASSWORD_HASH=${await hashPassword(password)}`);
