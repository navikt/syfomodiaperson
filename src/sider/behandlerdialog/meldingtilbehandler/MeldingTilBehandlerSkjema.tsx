import { useState } from "react";
import { LocalAlert, Button, Select, Textarea } from "@navikt/ds-react";
import { BehandlerDTO } from "@/data/behandler/BehandlerDTO";
import {
  MeldingTilBehandlerDTO,
  MeldingType,
} from "@/data/behandlerdialog/behandlerdialogTypes";
import { useMeldingTilBehandler } from "@/data/behandlerdialog/useMeldingTilBehandler";
import { formatDateTime } from "@/utils/datoUtils";
import { useMeldingTilBehandlerDocument } from "@/hooks/behandlerdialog/document/useMeldingTilBehandlerDocument";
import { behandlerNavn } from "@/utils/behandlerUtils";
import { MeldingsTypeInfo } from "@/sider/behandlerdialog/meldingtilbehandler/MeldingsTypeInfo";
import { FormProvider, useForm } from "react-hook-form";
import { meldingTypeTexts } from "@/data/behandlerdialog/behandlerdialogTexts";
import { ButtonRow } from "@/components/Layout";
import { ForhandsvisningModal } from "@/components/ForhandsvisningModal";
import { VelgBehandler } from "@/components/behandler/VelgBehandler";
import { PreviewButton } from "@/sider/behandlerdialog/meldingtilbehandler/PreviewButton";
import { type MeldingTilBehandlerDraftDTO } from "@/data/behandlerdialog/meldingtilbehandlerDraftQueryHooks";
import { Draft } from "@/hooks/useDraftQuery";
import { useAutoSaveDraft } from "@/hooks/useAutoSaveDraft";
import { DraftSaveStatus } from "@/components/DraftSaveStatus";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";

const texts = {
  sendKnapp: "Send til behandler",
  previewContentLabel: "Forhåndsvis melding til behandler",
  meldingType: {
    label: "Hvilken meldingstype ønsker du å sende?",
    defaultOption: "Velg meldingstype",
    missing: "Vennligst velg type melding",
  },
  meldingsTekstLabel: "Skriv inn teksten du ønsker å sende til behandler",
  meldingsTekstMissing: "Vennligst angi meldingstekst",
  velgBehandlerLegend: "Velg behandler som skal motta meldingen",
};

/** Form values used to compose a message to a behandler. */
export interface MeldingTilBehandlerSkjemaValues {
  behandlerRef: string;
  meldingType: MeldingType;
  meldingTekst: string;
}

const MAX_LENGTH_BEHANDLER_MELDING = 5000;

interface Props {
  meldingTekst?: string;
  meldingType?: MeldingType;
}

/** Composes and sends messages, saving the text and message type as a draft. */
export function MeldingTilBehandlerSkjema({
  meldingTekst,
  meldingType,
}: Props) {
  const [displayPreview, setDisplayPreview] = useState(false);
  const [meldingSentTime, setMeldingSentTime] = useState<Date>();
  const [selectedBehandler, setSelectedBehandler] = useState<BehandlerDTO>();
  const { getMeldingTilBehandlerDocument } = useMeldingTilBehandlerDocument();
  const meldingTilBehandler = useMeldingTilBehandler();
  const formMethods = useForm<MeldingTilBehandlerSkjemaValues>({
    defaultValues: {
      meldingType: meldingType,
      meldingTekst: meldingTekst ?? "",
    },
  });
  const {
    register,
    watch,
    handleSubmit,
    formState: { errors },
    reset,
    getValues,
  } = formMethods;

  const { query, saveDraft, clearDraft, savedTime, isSaveError } =
    useAutoSaveDraft<MeldingTilBehandlerDraftDTO>(Draft.MELDING_TIL_BEHANDLER);

  function handleDraftChange() {
    const values = getValues();
    saveDraft({
      tekst: values.meldingTekst ?? "",
      meldingType: values.meldingType || undefined,
    });
  }

  const meldingTekstErrorMessage =
    errors.meldingTekst &&
    getValues("meldingTekst") === "" &&
    texts.meldingsTekstMissing;

  function submit(values: MeldingTilBehandlerSkjemaValues) {
    if (!selectedBehandler || !values.meldingType || !values.meldingTekst) {
      return;
    }

    const meldingTilBehandlerDTO: MeldingTilBehandlerDTO = {
      type: values.meldingType,
      behandlerRef: selectedBehandler.behandlerRef,
      tekst: values.meldingTekst,
      document: getMeldingTilBehandlerDocument(values),
      behandlerIdent: selectedBehandler.fnr,
      behandlerNavn: behandlerNavn(selectedBehandler),
    };

    meldingTilBehandler.mutate(meldingTilBehandlerDTO, {
      onSuccess: () => {
        setMeldingSentTime(new Date());
        setSelectedBehandler(undefined);
        void clearDraft();
        reset();
      },
    });
  }

  const meldingTypeInput = watch("meldingType");
  const meldingTekstInput = watch("meldingTekst");

  return (
    <FormProvider {...formMethods}>
      <form
        onSubmit={handleSubmit(submit)}
        onChange={handleDraftChange}
        className={"flex flex-col gap-4"}
      >
        {meldingSentTime && (
          <LocalAlert status="success" size="small">
            <LocalAlert.Header>
              <LocalAlert.Title>
                {`Meldingen ble sendt ${formatDateTime(meldingSentTime)}`}
              </LocalAlert.Title>
            </LocalAlert.Header>
          </LocalAlert>
        )}
        <div className="max-w-[23rem]">
          <Select
            id="type"
            className="mb-4"
            size="small"
            label={texts.meldingType.label}
            {...register("meldingType", { required: true })}
            value={meldingTypeInput}
            error={errors.meldingType && texts.meldingType.missing}
          >
            <option value="">{texts.meldingType.defaultOption}</option>
            {[
              MeldingType.FORESPORSEL_PASIENT_TILLEGGSOPPLYSNINGER,
              MeldingType.FORESPORSEL_PASIENT_LEGEERKLARING,
              MeldingType.HENVENDELSE_MELDING_FRA_NAV,
            ].map((type) => (
              <option key={type} value={type}>
                {meldingTypeTexts[type]}
              </option>
            ))}
          </Select>
          {meldingTypeInput && (
            <MeldingsTypeInfo meldingType={meldingTypeInput} />
          )}
        </div>
        <VelgBehandler
          key={meldingSentTime?.getTime() || "initial"}
          onBehandlerSelected={setSelectedBehandler}
          legend={texts.velgBehandlerLegend}
        />
        <Textarea
          label={texts.meldingsTekstLabel}
          {...register("meldingTekst", {
            required: true,
            maxLength: MAX_LENGTH_BEHANDLER_MELDING,
          })}
          value={meldingTekstInput}
          maxLength={MAX_LENGTH_BEHANDLER_MELDING}
          error={meldingTekstErrorMessage}
          size="small"
          minRows={4}
        />
        <ForhandsvisningModal
          contentLabel={texts.previewContentLabel}
          isOpen={displayPreview}
          handleClose={() => setDisplayPreview(false)}
          getDocumentComponents={() =>
            getMeldingTilBehandlerDocument(getValues()) ?? []
          }
        />
        <DraftSaveStatus
          isLoadError={query.isError}
          isSaveError={isSaveError}
          savedTime={savedTime}
        />
        {meldingTilBehandler.isError && (
          <SkjemaInnsendingFeil error={meldingTilBehandler.error} />
        )}
        <ButtonRow>
          <Button
            variant="primary"
            onClick={handleSubmit(submit)}
            loading={meldingTilBehandler.isPending}
            type="submit"
          >
            {texts.sendKnapp}
          </Button>
          <PreviewButton onClick={setDisplayPreview} />
        </ButtonRow>
      </form>
    </FormProvider>
  );
}
