import { Link, Navigate } from "react-router-dom";
import { moteoversiktRoutePath } from "@/AppRouter";
import { useDialogmotekandidat } from "@/data/dialogmotekandidat/dialogmotekandidatQueryHooks";
import {
  CreateIkkeAktuellDTO,
  IkkeAktuellArsak,
  ikkeAktuellArsakTexts,
} from "@/data/dialogmotekandidat/types/dialogmoteikkeaktuellTypes";
import { useValgtPersonident } from "@/hooks/useValgtBruker";
import { useSettDialogmoteIkkeAktuell } from "@/sider/dialogmoter/hooks/useSettDialogmoteIkkeAktuell";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";
import { useForm } from "react-hook-form";
import { useRef } from "react";
import { Draft } from "@/hooks/useDraftQuery";
import { type DraftHandle } from "@/hooks/useAutoSaveDraft";
import { DraftTextarea } from "@/components/DraftTextarea";
import {
  BodyShort,
  Box,
  Button,
  InfoCard,
  Radio,
  RadioGroup,
} from "@navikt/ds-react";
import { InformationSquareIcon } from "@navikt/aksel-icons";

const texts = {
  noBrev: "Det blir ikke sendt ut varsel eller brev til den sykmeldte.",
  infoKandidatlist: `Når du setter ikke aktuell vil arbeidstakeren bli fjernet fra kandidatlisten. Dersom du på et senere tidspunkt vurderer at det likevel er nødvendig med et dialogmøte, kan du kalle inn til dialogmøte ved å søke deg frem til denne arbeidstakeren.`,
  arsakLegend: "Årsak til ikke aktuell (obligatorisk)",
  arsakErrorMessage: "Vennligst angi årsak.",
  beskrivelseLabel: "Beskrivelse (valgfri)",
  send: "Sett ikke aktuell",
  avbryt: "Avbryt",
};

const skjemaBeskrivelseMaxLength = 2000;

interface SkjemaValues {
  arsak: IkkeAktuellArsak;
  beskrivelse?: string;
}

export default function DialogmoteIkkeAktuellSkjema() {
  const draftRef = useRef<DraftHandle>(null);
  const personIdent = useValgtPersonident();
  const { isKandidat } = useDialogmotekandidat();
  const settDialogmoteikkeaktuell = useSettDialogmoteIkkeAktuell();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<SkjemaValues>();

  if (!isKandidat || settDialogmoteikkeaktuell.isSuccess) {
    return <Navigate to={moteoversiktRoutePath} />;
  }

  function onSubmit(values: SkjemaValues) {
    const draft = draftRef.current;
    const newIkkeAktuell: CreateIkkeAktuellDTO = {
      personIdent: personIdent,
      arsak: values.arsak,
      beskrivelse: values.beskrivelse,
    };
    settDialogmoteikkeaktuell.mutate(newIkkeAktuell, {
      onSuccess: () => {
        void draft?.clearDraft();
      },
    });
  }

  return (
    <Box background="default" padding="space-24">
      <InfoCard data-color="info" size="small" className="mb-4">
        <InfoCard.Message icon={<InformationSquareIcon aria-hidden />}>
          {texts.noBrev}
        </InfoCard.Message>
      </InfoCard>
      <BodyShort>{texts.infoKandidatlist}</BodyShort>
      <form onSubmit={handleSubmit(onSubmit)}>
        {settDialogmoteikkeaktuell.isError && (
          <SkjemaInnsendingFeil error={settDialogmoteikkeaktuell.error} />
        )}
        <RadioGroup
          className="mb-4"
          legend={texts.arsakLegend}
          name="arsak"
          size="small"
          error={errors.arsak && texts.arsakErrorMessage}
        >
          {Object.entries(ikkeAktuellArsakTexts).map(([key, tekst], index) => (
            <Radio
              key={index}
              value={key}
              {...register("arsak", { required: true })}
            >
              {tekst}
            </Radio>
          ))}
        </RadioGroup>

        <DraftTextarea
          draftCategory={Draft.DIALOGMOTE_IKKE_AKTUELL}
          draftRef={draftRef}
          onDraftLoaded={(text) => setValue("beskrivelse", text)}
          className="mb-4"
          size="small"
          label={texts.beskrivelseLabel}
          value={watch("beskrivelse")}
          {...register("beskrivelse", {
            maxLength: skjemaBeskrivelseMaxLength,
          })}
          maxLength={skjemaBeskrivelseMaxLength}
        />

        <Button
          className="mr-4"
          type="submit"
          variant="primary"
          loading={settDialogmoteikkeaktuell.isPending}
        >
          {texts.send}
        </Button>

        <Button as={Link} to={moteoversiktRoutePath} variant="secondary">
          {texts.avbryt}
        </Button>
      </form>
    </Box>
  );
}
