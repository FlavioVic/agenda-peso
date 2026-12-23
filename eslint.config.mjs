import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  ...next,
  ...typescript,
  {
    rules: {
      // O sublinhado marca o que foi separado de propósito para ficar de fora.
      "@typescript-eslint/no-unused-vars": ["error", { varsIgnorePattern: "^_", argsIgnorePattern: "^_" }],
    },
  },
  { ignores: [".next/**", "next-env.d.ts", "playwright-report/**", "test-results/**"] },
];

export default config;
