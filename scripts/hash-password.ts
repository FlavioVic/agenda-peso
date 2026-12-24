/**
 * Mostra o hash de uma senha, sem gravar em lugar nenhum: npx tsx scripts/hash-password.ts
 * Para trocar a senha da conta, use scripts/reset-password.ts.
 */
import { isAcceptablePassword } from "@/application/access";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { PASSWORD_RULE, readPassword } from "./read-password";

const password = await readPassword();
if (isAcceptablePassword(password)) {
  console.log(await createPasswordHasher().hash(password));
} else {
  console.error(PASSWORD_RULE);
  process.exitCode = 1;
}
