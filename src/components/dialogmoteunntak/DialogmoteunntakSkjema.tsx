import { Link, Navigate } from "react-router-dom";
import { moteoversiktRoutePath } from "@/AppRouter";
import { useDialogmotekandidat } from "@/data/dialogmotekandidat/dialogmotekandidatQueryHooks";
import {
  createUnntakArsakTexts,
  CreateUnntakDTO,
  ValidUnntakArsak,
} from "@/data/dialogmotekandidat/types/dialogmoteunntakTypes";
import { useValgtPersonident } from "@/hooks/useValgtBruker";
import { useSettDialogmoteunntak } from "@/data/dialogmotekandidat/useSettDialogmoteunntak";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";
import { useForm } from "react-hook-form";
import { useRef } from "react";
import { Draft } from "@/hooks/useDraftQuery";
import { type DraftHandle } from "@/hooks/useAutoSaveDraft";
import { DraftTextarea } from "@/components/DraftTextarea";
import {
  BodyLong,
  Box,
  Button,
  InfoCard,
  Radio,
  RadioGroup,
} from "@navikt/ds-react";
import { InformationSquareIcon } from "@navikt/aksel-icons";

export const texts = {
  noBrev: "Det blir ikke sendt ut varsel eller brev til den sykmeldte.",
  unntakInfo: `Når du setter unntak fra dialogmøte vil oppgaven lukkes og brukeren fjernes fra oversikten. Du kan når som helst kalle inn til dialogmøte på et senere tidspunkt.`,
  arsakLegend: "Årsak til unntak (obligatorisk)",
  arsakErrorMessage: "Vennligst angi årsak.",
  beskrivelseLabel: "Beskrivelse (valgfri)",
  send: "Sett unntak",
  avbryt: "Avbryt",
};

export const dialogmoteunntakSkjemaBeskrivelseMaxLength = 2000;

export interface DialogmoteunntakSkjemaValues {
  arsak: ValidUnntakArsak;
  beskrivelse?: string;
}

export default function DialogmoteunntakSkjema() {
  const draftRef = useRef<DraftHandle>(null);
  const personIdent = useValgtPersonident();
  const { isKandidat } = useDialogmotekandidat();
  const settDialogmoteunntak = useSettDialogmoteunntak();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<DialogmoteunntakSkjemaValues>();

  if (!isKandidat || settDialogmoteunntak.isSuccess) {
    return <Navigate to={moteoversiktRoutePath} />;
  }

  function onSubmit(values: DialogmoteunntakSkjemaValues) {
    const draft = draftRef.current;
    const newUnntak: CreateUnntakDTO = {
      personIdent: personIdent,
      arsak: values.arsak,
      beskrivelse: values.beskrivelse,
    };
    settDialogmoteunntak.mutate(newUnntak, {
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
      <BodyLong size="small" spacing>
        {texts.unntakInfo}
      </BodyLong>
      <form onSubmit={handleSubmit(onSubmit)}>
        {settDialogmoteunntak.isError && (
          <SkjemaInnsendingFeil error={settDialogmoteunntak.error} />
        )}
        <RadioGroup
          className="mb-4"
          legend={texts.arsakLegend}
          name="arsak"
          size="small"
          error={errors.arsak && texts.arsakErrorMessage}
        >
          {Object.entries(createUnntakArsakTexts).map(([key, tekst], index) => (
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
          draftCategory={Draft.DIALOGMOTE_UNNTAK}
          draftRef={draftRef}
          onDraftLoaded={(text) => setValue("beskrivelse", text)}
          className="mb-4"
          label={texts.beskrivelseLabel}
          size="small"
          value={watch("beskrivelse")}
          {...register("beskrivelse", {
            maxLength: dialogmoteunntakSkjemaBeskrivelseMaxLength,
          })}
          maxLength={dialogmoteunntakSkjemaBeskrivelseMaxLength}
        />

        <Button
          className="mr-4"
          type="submit"
          variant="primary"
          loading={settDialogmoteunntak.isPending}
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
