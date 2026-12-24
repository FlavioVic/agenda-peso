import type { ReactNode } from "react";

interface IconProps {
  size?: number | string;
  className?: string;
}

/** Traço de 1,75 em 24, ponta redonda: a espessura da Asap 400 em 17 px. Sempre ao lado de um texto ou `aria-label`. */
function icon(name: string, drawing: ReactNode) {
  function Icon({ size = "1.5rem", className }: IconProps) {
    return (
      <svg
        className={className}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {drawing}
      </svg>
    );
  }
  Icon.displayName = name;
  return Icon;
}

const solid = { fill: "currentColor", stroke: "none" } as const;

export const BackIcon = icon("BackIcon", <path d="M20 12H4.5M10.5 6l-6 6 6 6" />);

export const CloseIcon = icon("CloseIcon", <path d="M6 6l12 12M18 6L6 18" />);

/** Dois ponteiros parados. */
export const PauseIcon = icon("PauseIcon", <path d="M8.75 6v12M15.25 6v12" strokeWidth={3} />);

export const PlayIcon = icon(
  "PlayIcon",
  <path {...solid} d="M8 6.2a1 1 0 0 1 1.5-.86l9.6 5.8a1 1 0 0 1 0 1.72l-9.6 5.8A1 1 0 0 1 8 17.8Z" />,
);

export const CopyIcon = icon(
  "CopyIcon",
  <path d="M9 8.5h9.5a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1ZM15.5 5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9.5a1 1 0 0 0 1 1" />,
);

/** Folha com um dia marcado por um peso. */
export const CalendarIcon = icon(
  "CalendarIcon",
  <>
    <path d="M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM4 9.75h16" />
    <circle {...solid} cx="15.25" cy="14.75" r="2" />
  </>,
);

export const WhatsAppIcon = icon(
  "WhatsAppIcon",
  <>
    <path d="M4 20l1.2-4.1A8.2 8.2 0 1 1 8.2 18.9Z" />
    <path
      {...solid}
      d="M9.3 7.9c.3-.3.8-.3 1 .1l.7 1.4c.1.3.1.5-.1.8l-.5.6c.5 1.1 1.4 2 2.6 2.6l.6-.5c.2-.2.5-.3.8-.1l1.4.7c.4.2.4.7.1 1-.6.8-1.5 1.1-2.4.8-2.3-.7-4.2-2.6-4.9-4.9-.3-.9 0-1.9.7-2.5Z"
    />
  </>,
);

/** A seta pousa no prato. */
export const DownloadIcon = icon("DownloadIcon", <path d="M12 4v10M7.5 10l4.5 4.5 4.5-4.5M4 17.5c4.7 3 11.3 3 16 0" />);

/** Mostrador e ponteiro. */
export const SearchIcon = icon(
  "SearchIcon",
  <path d="M10.75 17a6.25 6.25 0 1 0 0-12.5 6.25 6.25 0 0 0 0 12.5ZM15.3 15.3L20 20" />,
);
