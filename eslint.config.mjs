import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const doubleCast = {
  selector: "TSAsExpression > TSAsExpression.expression",
  message: "Dois `as` seguidos desligam o compilador. Corrija o tipo na origem.",
};

const hiddenInputs = [
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: "A hora vem de fora: receba `now` ou use a porta Clock.",
  },
  {
    selector: "MemberExpression[object.name='Date'][property.name='now']",
    message: "A hora vem de fora: receba `now` ou use a porta Clock.",
  },
  {
    selector: "MemberExpression[object.name='Math'][property.name='random']",
    message: "O acaso vem de fora: use IdGenerator ou TokenService.",
  },
];

const config = [
  { ignores: [".next/**", "demo/dist/**", "coverage/**", "playwright-report/**", "test-results/**", "next-env.d.ts"] },
  ...next,
  ...typescript,
  {
    rules: {
      "max-lines": ["error", { max: 300, skipBlankLines: false }],
      "no-restricted-syntax": ["error", doubleCast],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      // O sublinhado marca o que foi separado de propósito para ficar de fora.
      "@typescript-eslint/no-unused-vars": ["error", { varsIgnorePattern: "^_", argsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["src/domain/**", "src/application/**"],
    rules: { "no-restricted-syntax": ["error", doubleCast, ...hiddenInputs] },
  },
  { files: ["**/*.generated.ts"], rules: { "max-lines": "off" } },
];

export default config;
