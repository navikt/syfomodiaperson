import { ReactElement, useState } from "react";
import { MoteIkonBlaaImage } from "../../../../../img/ImageComponents";
import DialogmotePanel from "../DialogmotePanel";
import DialogmoteMoteStatusPanel from "./DialogmoteMoteStatusPanel";
import { BrukerKanIkkeVarslesPapirpostAdvarsel } from "@/sider/dialogmoter/components/BrukerKanIkkeVarslesPapirpostAdvarsel";
import { DialogmoteDTO } from "@/sider/dialogmoter/types/dialogmoteTypes";
import { useDialogmotekandidat } from "@/data/dialogmotekandidat/dialogmotekandidatQueryHooks";
import { useKontaktinfoQuery } from "@/data/navbruker/navbrukerQueryHooks";
import { useMotebehovQuery } from "@/data/motebehov/motebehovQueryHooks";
import { harUbehandletMotebehov } from "@/utils/motebehovUtils";
import { BodyShort, Button, LocalAlert } from "@navikt/ds-react";
import {
  dialogmoteIkkeAktuellRoutePath,
  dialogmoteRoutePath,
  dialogmoteUnntakRoutePath,
} from "@/AppRouter";
import { Link } from "react-router-dom";
import DialogmoteFrist from "@/sider/dialogmoter/components/DialogmoteFrist";
import { HourglassTopFilledIcon } from "@navikt/aksel-icons";
import { DialogmoteAvventModal } from "./DialogmoteAvventModal";
import { DialogmoteAvventAlert } from "./DialogmoteAvventAlert";

const texts = {
  bekreftetMote: "Bekreftet møte",
  seMotestatus: "Se møtestatus",
  planleggNyttMote: "Planlegg nytt dialogmøte",
  kandidatDialogmote: "Kandidat til dialogmøte",
  ingenMoterPlanlagt: "Ingen møter planlagt",
  dialogMote: "Dialogmøte",
  moteforesporselSendt: "Møteforespørsel sendt",
  settUnntakButton: "Sett unntak",
  nyttMote: "Nytt dialogmøte",
  ikkeAktuell: "Ikke aktuell",
  avvent: "Avvent",
  avventLagret: "Dialogmøtet er satt til avvent",
  kontaktinfoFeilet: "Kunne ikke sjekke om innbyggeren kan varsles digitalt",
};

function NyttDialogmoteButton() {
  return (
    <Button as={Link} to={dialogmoteRoutePath} variant={"primary"}>
      {texts.nyttMote}
    </Button>
  );
}

function SettUnntakButton() {
  return (
    <Button as={Link} to={dialogmoteUnntakRoutePath} variant="secondary">
      {texts.settUnntakButton}
    </Button>
  );
}

function IkkeAktuellButton() {
  return (
    <Button as={Link} to={dialogmoteIkkeAktuellRoutePath} variant="secondary">
      {texts.ikkeAktuell}
    </Button>
  );
}

function AvventDialogmoteButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="secondary"
      size="small"
      icon={<HourglassTopFilledIcon aria-hidden />}
      onClick={onClick}
    >
      {texts.avvent}
    </Button>
  );
}

interface Props {
  aktivtDialogmote: DialogmoteDTO | undefined;
}

export default function InnkallingDialogmotePanel({
  aktivtDialogmote,
}: Props): ReactElement {
  const {
    data: kontaktinfo,
    brukerKanIkkeVarslesDigitalt,
    isError: isKontaktinfoError,
  } = useKontaktinfoQuery();
  const isKontaktinfoUkjent = isKontaktinfoError && !kontaktinfo;
  const { isKandidat, avvent } = useDialogmotekandidat();
  const { data: motebehovData } = useMotebehovQuery();
  const [visAvventModal, setVisAvventModal] = useState(false);
  const [isAvventLagret, setIsAvventLagret] = useState(false);
  const isPossibleToAvvent =
    isKandidat || harUbehandletMotebehov(motebehovData);

  if (aktivtDialogmote) {
    return <DialogmoteMoteStatusPanel dialogmote={aktivtDialogmote} />;
  } else {
    return (
      <>
        <DialogmoteAvventModal
          isKandidat={isKandidat}
          isOpen={visAvventModal}
          onClose={() => setVisAvventModal(false)}
          onSaved={() => setIsAvventLagret(true)}
        />
        {isAvventLagret && (
          <LocalAlert status="success" size="small" className="mb-4">
            <LocalAlert.Header>
              <LocalAlert.Title>{texts.avventLagret}</LocalAlert.Title>
              <LocalAlert.CloseButton
                onClick={() => setIsAvventLagret(false)}
              />
            </LocalAlert.Header>
          </LocalAlert>
        )}
        {isPossibleToAvvent && avvent && (
          <DialogmoteAvventAlert avvent={avvent} />
        )}
        <DialogmotePanel
          icon={MoteIkonBlaaImage}
          header={
            isKandidat ? texts.kandidatDialogmote : texts.planleggNyttMote
          }
          subtitle={
            <>
              <BodyShort size="small">{texts.ingenMoterPlanlagt}</BodyShort>
              <DialogmoteFrist />
            </>
          }
          headerAction={
            isPossibleToAvvent ? (
              <AvventDialogmoteButton onClick={() => setVisAvventModal(true)} />
            ) : undefined
          }
        >
          {brukerKanIkkeVarslesDigitalt ? (
            <BrukerKanIkkeVarslesPapirpostAdvarsel />
          ) : isKontaktinfoUkjent ? (
            <LocalAlert status="warning" size="small" className="mb-4">
              <LocalAlert.Header>
                <LocalAlert.Title>{texts.kontaktinfoFeilet}</LocalAlert.Title>
              </LocalAlert.Header>
            </LocalAlert>
          ) : null}

          <div className="flex flex-row gap-4">
            <NyttDialogmoteButton />
            {isKandidat && <SettUnntakButton />}
            {isKandidat && <IkkeAktuellButton />}
          </div>
        </DialogmotePanel>
      </>
    );
  }
}
