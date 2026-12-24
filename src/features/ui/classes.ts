/** Junta classes e pula as que não valem agora. */
export const classes = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
