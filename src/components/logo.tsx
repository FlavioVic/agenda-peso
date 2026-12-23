/** Calendário com um ponteiro de balança. O vão do mostrador é transparente e deixa ver o fundo. */
export const LogoMark = () => (
  <svg viewBox="0 0 512 512" width="32" height="32" aria-hidden="true">
    <g fill="currentColor">
      <rect x="138" y="24" width="40" height="92" rx="20" />
      <rect x="334" y="24" width="40" height="92" rx="20" />
      <path
        fillRule="evenodd"
        d="M132 72h248a84 84 0 0 1 84 84v240a84 84 0 0 1-84 84H132a84 84 0 0 1-84-84V156a84 84 0 0 1 84-84ZM116 316v20h280v-20c0-77-63-140-140-140s-140 63-140 140Z"
      />
    </g>
    <path d="M256 330 322 232" stroke="#ffb02e" strokeWidth="30" strokeLinecap="round" />
    <circle cx="256" cy="330" r="28" fill="#ffb02e" />
  </svg>
);
