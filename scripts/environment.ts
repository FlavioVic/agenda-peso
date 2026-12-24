/** Lê uma variável que o script exige. A mensagem traz o nome dela, nunca o valor. */
export function requireEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta ${name}. Suba o banco com scripts/dev-db.sh e copie os endereços para o .env.`);
    process.exit(1);
  }
  return value;
}
