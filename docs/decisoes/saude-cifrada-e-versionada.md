# Saúde cifrada e com versões

**Contexto.** Uma cópia de segurança perdida não pode virar vazamento de anamnese. E o paciente pode corrigir uma resposta depois que o nutricionista já leu a primeira.

**Escolha.** A aplicação cifra antes de gravar, com AES-256-GCM e o endereço da linha na autenticação. Cada envio é uma versão nova, e o banco recusa alteração na antiga. O painel mostra o que mudou entre duas versões.

**Custo.** Não dá para buscar nem fazer estatística por resposta no SQL. Trocar a chave exige recifrar tudo. Perder a chave é perder o conteúdo.

**Onde.** [`cipher.ts`](../../src/infrastructure/security/cipher.ts), [`0002_protect_history.sql`](../../drizzle/0002_protect_history.sql), [`changes.ts`](../../src/domain/intake/changes.ts). Teste: [`privacy.test.ts`](../../tests/db/repositories/privacy.test.ts) e [`reseal.test.ts`](../../tests/db/repositories/reseal.test.ts).
