import { LocalAlert } from "@navikt/ds-react";
import { SaveFile } from "../../img/ImageComponents";
import {
  addDays,
  showTimeIncludingSeconds,
  formatDateWithoutYear,
} from "@/utils/datoUtils";

interface Props {
  isLoadError?: boolean;
  isSaveError: boolean;
  savedTime?: Date;
}

const texts = {
  saved: "Utkast lagret, utløper ",
  saveFailed: "Lagring av utkast feilet",
  loadFailed: "Kunne ikke hente utkast. Last siden på nytt for å prøve igjen.",
};

/** Displays draft fetch errors or the result of the latest save. */
export function DraftSaveStatus({
  isLoadError = false,
  isSaveError,
  savedTime,
}: Props) {
  return (
    <>
      {isLoadError && (
        <LocalAlert status="error" size="small">
          <LocalAlert.Header>
            <LocalAlert.Title>{texts.loadFailed}</LocalAlert.Title>
          </LocalAlert.Header>
        </LocalAlert>
      )}
      {isSaveError && (
        <LocalAlert status="error" size="small">
          <LocalAlert.Header>
            <LocalAlert.Title>{texts.saveFailed}</LocalAlert.Title>
          </LocalAlert.Header>
        </LocalAlert>
      )}
      {!isSaveError && savedTime && (
        <div className="mb-2 font-ax-bold flex gap-2">
          <img src={SaveFile} alt="saved" />
          <span>{`${texts.saved} ${formatDateWithoutYear(
            addDays(savedTime, 7),
          )} ${showTimeIncludingSeconds(savedTime)}`}</span>
        </div>
      )}
    </>
  );
}
