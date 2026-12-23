import type { ReactNode } from "react";
import { PhotoPage, type PhotoName } from "./photo-page";
import { Unmask } from "./unmask";

interface Props {
  title: string;
  lead?: string;
  photo: PhotoName;
  aside?: ReactNode;
  children: ReactNode;
}

export function PatientShell({ title, lead, photo, aside, children }: Props) {
  return (
    <PhotoPage photo={photo}>
      <div className="stack">
        <h1>
          <Unmask>{title}</Unmask>
        </h1>
        {lead && <p className="lead">{lead}</p>}
        {aside}
      </div>
      <div className="stack enter">{children}</div>
    </PhotoPage>
  );
}
