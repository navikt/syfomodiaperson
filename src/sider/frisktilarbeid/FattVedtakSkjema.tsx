import { ReactNode } from "react";
import {
  Box,
  Button,
  Checkbox,
  CheckboxGroup,
  DatePicker,
  Heading,
  HelpText,
  InfoCard,
  InlineMessage,
  Skeleton,
  Textarea,
  useDatepicker,
} from "@navikt/ds-react";
import { InformationSquareIcon } from "@navikt/aksel-icons";
import { Forhandsvisning } from "@/components/Forhandsvisning";
import { FormProvider, useForm } from "react-hook-form";
import VedtakFraDato from "@/sider/frisktilarbeid/VedtakFraDato";
import { addDays, addWeeks } from "@/utils/datoUtils";
import { useFattVedtak } from "@/data/frisktilarbeid/useFattVedtak";
import { VedtakRequestDTO } from "@/data/frisktilarbeid/frisktilarbeidTypes";
import dayjs from "dayjs";
import { useFriskmeldingTilArbeidsformidlingDocument } from "@/hooks/frisktilarbeid/useFriskmeldingTilArbeidsformidlingDocument";
import { useMaksdatoQuery } from "@/data/maksdato/useMaksdatoQuery";
import { useNotification } from "@/context/notification/NotificationContext";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";
import { Draft, useDraftQuery } from "@/hooks/useDraftQuery";
import { useAutoSaveDraft } from "@/hooks/useAutoSaveDraft";
import { DraftSaveStatus } from "@/components/DraftSaveStatus";

const begrunnelseMaxLength = 5000;

const texts = {
  header: "Fatt vedtak",
  vedtakKrav: {
    legend: "Dette må være oppfylt før vedtak kan fattes",
    utbetalingMaVaereIgangsatt: "Utbetaling må være igangsatt",
    dokumentasjonPaAtArbeidsforholdetErOpphort:
      "Dokumentasjon på at arbeidsforholdet er opphørt",
    fritakFraArbeidspliktenErDokumentert:
      "Fritak fra arbeidsplikten er dokumentert",
    fritakFraArbeidspliktenErDokumentertStottetekst:
      "Evt at arbeidsforholdet er opphørt tilbake i tid",
    error: "Alle tre punkter må være oppfylt før vedtak kan fattes",
  },
  begrunnelse: {
    missing: "Vennligst angi begrunnelse",
    label: "Begrunnelse",
    description: "Åpne forhåndsvisning for å se hele vedtaket",
    defaultValue:
      "Du er for tiden sykmeldt og alle muligheter er prøvd for at du kan komme tilbake til arbeidsplassen din. Du har valgt å avslutte denne jobben for å benytte deg av ordningen friskmelding til arbeidsformidling.",
  },
  previewContentLabel: "Forhåndsvis vedtaket",
  primaryButton: "Fatt vedtak",
  tilDatoLabel: "Til dato",
  tilDatoDescription: (tilDatoIsMaxDato: boolean) =>
    tilDatoIsMaxDato
      ? "Automatisk justert til maksdato"
      : "Automatisk justert 12 uker frem",
  tilDatoHelpText: "Dette er datoen vedtaket slutter",
  maksdatoWarning: (dato: string) =>
    `Foreløpig beregnet maksdato er tidligere enn 12 uker frem: ${dato}`,
  submittedAlert:
    "Vedtaket om friskmelding til arbeidsformidling fattet og sendt til bruker. Ny oppgave er lagt til i oversikten din.",
  fattVedtakErrorMessage:
    "Det oppstod en feil. Sjekk at sykmeldt er registrert som arbeidssøker og at perioden ikke overlapper med et eksisterende vedtak.",
  gosysAlertHeader: "Modia sender Gosys-oppgaven automatisk",
  gosysAlertBody:
    "Dette vil skje noen minutter etter at vedtaket er fattet. Du trenger derfor ikke sende Gosys-oppgave manuelt.",
};

function calculateTomDate(fomDato: Date, maksDato: Date | undefined): Date {
  // Ettersom det er til-og-med dato, trekker vi fra en dag
  const twelveWeeksFromFomDato = addWeeks(fomDato, 12);
  const tomDato = addDays(twelveWeeksFromFomDato, -1);
  if (!maksDato || dayjs(tomDato).isBefore(dayjs(maksDato))) {
    return tomDato;
  } else {
    return maksDato;
  }
}

function DatepickerLabel(): ReactNode {
  return (
    <>
      {texts.tilDatoLabel}
      <HelpText className="ml-2" placement="right">
        {texts.tilDatoHelpText}
      </HelpText>
    </>
  );
}

enum VedtakKrav {
  UTBETALING_IGANGSATT = "UTBETALING_IGANGSATT",
  ARBEIDSFORHOLD_OPPHORT = "ARBEIDSFORHOLD_OPPHORT",
  FRITAK_ARBEIDSPLIKT = "FRITAK_ARBEIDSPLIKT",
}

interface FormValues {
  fraDato: Date;
  begrunnelse: string;
  vedtakKrav: VedtakKrav[];
}

interface FattVedtakDraftDTO {
  begrunnelse: string;
  fraDato?: string;
  vedtakKrav: VedtakKrav[];
}

function toDraft(values: Partial<FormValues>): FattVedtakDraftDTO {
  return {
    begrunnelse: values.begrunnelse ?? "",
    fraDato: values.fraDato
      ? dayjs(values.fraDato).format("YYYY-MM-DD")
      : undefined,
    vedtakKrav: values.vedtakKrav || [],
  };
}

function toDefaultValues(
  draft: FattVedtakDraftDTO | null | undefined,
): Partial<FormValues> {
  if (!draft) {
    return { begrunnelse: texts.begrunnelse.defaultValue, vedtakKrav: [] };
  }
  return {
    begrunnelse: draft.begrunnelse,
    fraDato: draft.fraDato ? dayjs(draft.fraDato).toDate() : undefined,
    vedtakKrav: draft.vedtakKrav ?? [],
  };
}

interface Props {
  arbeidssokerFom: string;
}

/**
 * Form for fatting a vedtak about friskmelding til arbeidsformidling.
 * Waits for a saved draft to load before mounting the form, so the draft can be used as default values.
 */
export default function FattVedtakSkjema({ arbeidssokerFom }: Props) {
  const draftQuery = useDraftQuery<FattVedtakDraftDTO>(
    Draft.FRISKTILARBEID_VEDTAK,
  );

  return (
    <Box
      background="default"
      padding="space-24"
      className="flex flex-col [&>*]:mb-4"
    >
      <Heading level="2" size="medium" className="mb-1">
        {texts.header}
      </Heading>
      {draftQuery.isLoading ? (
        <Skeleton variant="rounded" height={500} />
      ) : (
        <FattVedtakForm
          arbeidssokerFom={arbeidssokerFom}
          draft={draftQuery.data}
        />
      )}
    </Box>
  );
}

interface FormProps {
  arbeidssokerFom: string;
  draft: FattVedtakDraftDTO | null | undefined;
}

function FattVedtakForm({ arbeidssokerFom, draft }: FormProps) {
  const fattVedtak = useFattVedtak();
  const { getVedtakDocument } = useFriskmeldingTilArbeidsformidlingDocument();
  const { data: maksDato } = useMaksdatoQuery();
  const { setNotification } = useNotification();
  const methods = useForm<FormValues>({
    defaultValues: toDefaultValues(draft),
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    getValues,
  } = methods;
  const { query, saveDraft, clearDraft, savedTime, isSaveError } =
    useAutoSaveDraft<FattVedtakDraftDTO>(Draft.FRISKTILARBEID_VEDTAK);

  function autoSaveDraft() {
    saveDraft(toDraft(getValues()));
  }

  const fraDato: Date | undefined = watch("fraDato");
  const tilDato = fraDato
    ? calculateTomDate(fraDato, maksDato?.maxDate?.forelopig_beregnet_slutt)
    : undefined;

  const tilDatoIsMaxDato =
    !!tilDato &&
    dayjs(tilDato).isSame(dayjs(maksDato?.maxDate?.forelopig_beregnet_slutt));

  function submit(values: FormValues) {
    const vedtakRequestDTO: VedtakRequestDTO = {
      fom: dayjs(values.fraDato).format("YYYY-MM-DD"),
      tom: dayjs(tilDato).format("YYYY-MM-DD"),
      begrunnelse: values.begrunnelse,
      document: getVedtakDocument({
        fom: values.fraDato,
        tom: tilDato,
        begrunnelse: values.begrunnelse,
        tilDatoIsMaxDato,
      }),
    };

    fattVedtak.mutate(vedtakRequestDTO, {
      onSuccess: () => {
        void clearDraft();
        setNotification({
          message: texts.submittedAlert,
          alertStatus: "success",
        });
      },
    });
  }

  const tilDatoDatePicker = useDatepicker();
  const checkboxFormRegister = {
    ...register("vedtakKrav", {
      validate: (values) => values.length === 3 || texts.vedtakKrav.error,
    }),
  };

  return (
    <FormProvider {...methods}>
      <form
        onSubmit={handleSubmit(submit)}
        onChange={autoSaveDraft}
        className="flex flex-col gap-4"
      >
        <CheckboxGroup
          legend={texts.vedtakKrav.legend}
          size="small"
          error={errors.vedtakKrav && texts.vedtakKrav.error}
        >
          <Checkbox
            value={VedtakKrav.UTBETALING_IGANGSATT}
            {...checkboxFormRegister}
          >
            {texts.vedtakKrav.utbetalingMaVaereIgangsatt}
          </Checkbox>
          <Checkbox
            value={VedtakKrav.ARBEIDSFORHOLD_OPPHORT}
            {...checkboxFormRegister}
          >
            {texts.vedtakKrav.dokumentasjonPaAtArbeidsforholdetErOpphort}
          </Checkbox>
          <Checkbox
            value={VedtakKrav.FRITAK_ARBEIDSPLIKT}
            {...checkboxFormRegister}
            description={
              texts.vedtakKrav.fritakFraArbeidspliktenErDokumentertStottetekst
            }
          >
            {texts.vedtakKrav.fritakFraArbeidspliktenErDokumentert}
          </Checkbox>
        </CheckboxGroup>
        <div className="flex flex-row gap-6">
          <VedtakFraDato
            tilDato={tilDato}
            arbeidssokerFom={arbeidssokerFom}
            onFraDatoChange={autoSaveDraft}
          />
          <div className="flex flex-col gap-2">
            <DatePicker {...tilDatoDatePicker.datepickerProps}>
              <DatePicker.Input
                className="w-full"
                value={tilDato ? dayjs(tilDato).format("DD.MM.YYYY") : ""}
                label={<DatepickerLabel />}
                description={texts.tilDatoDescription(tilDatoIsMaxDato)}
                readOnly
              />
            </DatePicker>
            {tilDatoIsMaxDato && (
              <InlineMessage status="warning" size="small">
                {texts.maksdatoWarning(dayjs(tilDato).format("DD.MM.YYYY"))}
              </InlineMessage>
            )}
          </div>
        </div>
        <Textarea
          {...register("begrunnelse", {
            required: texts.begrunnelse.missing,
            maxLength: begrunnelseMaxLength,
          })}
          value={watch("begrunnelse")}
          minRows={6}
          maxLength={begrunnelseMaxLength}
          description={texts.begrunnelse.description}
          label={texts.begrunnelse.label}
          error={errors.begrunnelse?.message}
        />
        <InfoCard data-color="info" size="small">
          <InfoCard.Header icon={<InformationSquareIcon aria-hidden />}>
            <InfoCard.Title as="h3">{texts.gosysAlertHeader}</InfoCard.Title>
          </InfoCard.Header>
          <InfoCard.Content>{texts.gosysAlertBody}</InfoCard.Content>
        </InfoCard>
        <DraftSaveStatus
          isLoadError={query.isError}
          isSaveError={isSaveError}
          savedTime={savedTime}
        />
        {fattVedtak.isError && (
          <SkjemaInnsendingFeil
            error={fattVedtak.error}
            defaultErrorMsgOverride={texts.fattVedtakErrorMessage}
          />
        )}
        <div className="flex gap-4">
          <Button
            variant="primary"
            loading={fattVedtak.isPending}
            type="submit"
          >
            {texts.primaryButton}
          </Button>
          <Forhandsvisning
            contentLabel={texts.previewContentLabel}
            getDocumentComponents={() =>
              getVedtakDocument({
                fom: fraDato,
                tom: tilDato,
                begrunnelse: getValues("begrunnelse"),
                tilDatoIsMaxDato,
              })
            }
          />
        </div>
      </form>
    </FormProvider>
  );
}
