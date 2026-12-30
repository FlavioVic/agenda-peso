/** Lê uma variável que o script exige. A mensagem traz o nome dela, nunca o valor. */
export function requireEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Falta ${name}. O .env.example diz o que é.`);
    process.exit(1);
  }
  return value;
}
