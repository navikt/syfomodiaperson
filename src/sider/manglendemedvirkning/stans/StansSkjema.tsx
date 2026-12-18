import { Forhandsvisning } from "@/components/Forhandsvisning";
import { manglendeMedvirkningPath } from "@/AppRouter";
import {
  Box,
  Button,
  Heading,
  HStack,
  List,
  Skeleton,
  Textarea,
} from "@navikt/ds-react";

import { FormProvider, useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { useManglendeMedvirkningVurderingDocument } from "@/hooks/manglendemedvirkning/useManglendeMedvirkningVurderingDocument";
import {
  StansVurdering,
  VurderingType,
} from "@/data/manglendemedvirkning/manglendeMedvirkningTypes";
import { useValgtPersonident } from "@/hooks/useValgtBruker";
import { useNotification } from "@/context/notification/NotificationContext";
import { useSendVurdering } from "@/data/manglendemedvirkning/useSendVurderingManglendeMedvirkning";
import { StansdatoDatePicker } from "@/sider/manglendemedvirkning/stans/StansdatoDatePicker";
import { Paragraph } from "@/components/Paragraph";
import { Draft, useDraftQuery } from "@/hooks/useDraftQuery";
import { useAutoSaveDraft } from "@/hooks/useAutoSaveDraft";
import { DraftSaveStatus } from "@/components/DraftSaveStatus";
import dayjs from "dayjs";

const texts = {
  heading: "Skriv innstilling om stans til Nav arbeid og ytelser",
  innstillingInfoLabel: "Når du skriver innstillingen",
  innstillingInfoParagraph:
    "Skriv kort hvilke opplysninger som ligger til grunn for stans, samt din vurdering av hvorfor vilkåret ikke er oppfylt og vurdering av eventuelle nye opplysninger.",
  begrunnelseLabel: "Begrunnelse (obligatorisk)",
  afterSendInfo: {
    title: "Videre må du huske å:",
    gosysoppgave:
      "Sende beskjed i Gosys til Nav Arbeid og Ytelser. Dette er for å gjøre saksbehandler oppmerksom på at det har kommet en innstilling og at utbetalingen skal stanses.",
    gosysoppgaveListe: {
      tema: "Tema: Sykepenger",
      gjelder: "Gjelder: Aktivitetskrav",
      oppgavetype: "Oppgavetype: Vurder konsekvens for ytelse",
      prioritet: "Prioritet: Høy",
    },
  },
  buttonDescriptionLabel:
    "Send innstilling om stans og stans automatisk utbetaling",
  buttonDescription:
    "Når du sender innstillingen blir den journalført og kan sees i Gosys. Den automatiske utbetalingen til bruker stanses og oppgaven blir deretter plukket opp av saksbehandler fra Gosys.",
  forhandsvisningLabel: "Forhåndsvis innstillingen",
  missingBegrunnelse: "Vennligst angi begrunnelse",
  sendVarselButtonText: "Send",
  avbrytButton: "Avbryt",
  success:
    "Innstilling om stans § 8-8 medvirkningsplikten er lagret i historikken og blir journalført automatisk. Automatisk utbetaling av sykepenger er stanset.",
};

const begrunnelseMaxLength = 5000;

export interface StansSkjemaValues {
  begrunnelse: string;
  stansdato: Date;
}

/** Stored draft of a stans, with stansdato formatted as YYYY-MM-DD. */
export interface StansDraftDTO {
  begrunnelse: string;
  stansdato?: string;
}

const draftDateFormat = "YYYY-MM-DD";

function toDraft(values: Partial<StansSkjemaValues>): StansDraftDTO {
  return {
    begrunnelse: values.begrunnelse ?? "",
    stansdato: values.stansdato
      ? dayjs(values.stansdato).format(draftDateFormat)
      : undefined,
  };
}

function fromDraft(draft?: StansDraftDTO | null): Partial<StansSkjemaValues> {
  const parsedStansdato = dayjs(draft?.stansdato ?? null);
  const stansdato = parsedStansdato.isValid()
    ? parsedStansdato.toDate()
    : undefined;
  return {
    begrunnelse: draft?.begrunnelse ?? "",
    stansdato,
  };
}

interface Props {
  varselSvarfrist: Date;
}

/**
 * Writes an innstilling om stans. Waits for a stored draft before mounting the
 * form so the draft can be used as default values.
 */
export default function StansSkjema({ varselSvarfrist }: Props) {
  const personident = useValgtPersonident();
  const draftQuery = useDraftQuery<StansDraftDTO>(
    Draft.MANGLENDEMEDVIRKNING_STANS,
  );

  if (draftQuery.isPending) {
    return (
      <Box background="default" padding="space-24">
        <Skeleton variant="rounded" height="30rem" />
      </Box>
    );
  }

  return (
    <StansSkjemaForm
      key={personident}
      varselSvarfrist={varselSvarfrist}
      defaultValues={fromDraft(draftQuery.data)}
    />
  );
}

interface FormProps {
  varselSvarfrist: Date;
  defaultValues: Partial<StansSkjemaValues>;
}

function StansSkjemaForm({ varselSvarfrist, defaultValues }: FormProps) {
  const personident = useValgtPersonident();
  const sendVurdering = useSendVurdering<StansVurdering>();
  const formMethods = useForm<StansSkjemaValues>({ defaultValues });
  const {
    register,
    watch,
    getValues,
    formState: { errors },
    handleSubmit,
  } = formMethods;
  const { query, saveDraft, clearDraft, savedTime, isSaveError } =
    useAutoSaveDraft<StansDraftDTO>(Draft.MANGLENDEMEDVIRKNING_STANS);

  function handleDraftChange() {
    saveDraft(toDraft(getValues()));
  }

  const { getStansDocument } = useManglendeMedvirkningVurderingDocument();
  const { setNotification } = useNotification();

  function submit(values: StansSkjemaValues) {
    const stansVurdering: StansVurdering = {
      personident: personident,
      vurderingType: VurderingType.STANS,
      begrunnelse: values.begrunnelse,
      stansdato: values.stansdato,
      document: getStansDocument({
        begrunnelse: values.begrunnelse,
        stansdato: values.stansdato,
      }),
    };

    sendVurdering.mutate(stansVurdering, {
      onSuccess: () => {
        setNotification({
          message: texts.success,
          alertStatus: "success",
        });
        void clearDraft();
      },
    });
  }

  return (
    <Box background="default" padding="space-24">
      <FormProvider {...formMethods}>
        <form onSubmit={handleSubmit(submit)} className="[&>*]:mb-4">
          <Heading level="2" size="medium">
            {texts.heading}
          </Heading>
          <StansdatoDatePicker
            varselSvarfrist={varselSvarfrist}
            onDateChange={handleDraftChange}
          />
          <Paragraph
            label={texts.innstillingInfoLabel}
            body={texts.innstillingInfoParagraph}
          />
          <Textarea
            {...register("begrunnelse", {
              maxLength: begrunnelseMaxLength,
              required: texts.missingBegrunnelse,
              onChange: handleDraftChange,
            })}
            value={watch("begrunnelse")}
            label={texts.begrunnelseLabel}
            error={errors.begrunnelse?.message}
            size="small"
            minRows={6}
            maxLength={begrunnelseMaxLength}
          />
          <div>
            <Heading as="h3" size="small">
              {texts.afterSendInfo.title}
            </Heading>
            <Box marginBlock="space-16" asChild>
              <List as="ul" size={"small"}>
                {texts.afterSendInfo.gosysoppgave}
                <div className="ml-1">
                  <Box marginBlock="space-16" asChild>
                    <List as="ul">
                      <List.Item>
                        {texts.afterSendInfo.gosysoppgaveListe.tema}
                      </List.Item>
                      <List.Item>
                        {texts.afterSendInfo.gosysoppgaveListe.oppgavetype}
                      </List.Item>
                      <List.Item>
                        {texts.afterSendInfo.gosysoppgaveListe.gjelder}
                      </List.Item>
                      <List.Item>
                        {texts.afterSendInfo.gosysoppgaveListe.prioritet}
                      </List.Item>
                    </List>
                  </Box>
                </div>
              </List>
            </Box>
          </div>
          <DraftSaveStatus
            isLoadError={query.isError}
            isSaveError={isSaveError}
            savedTime={savedTime}
          />
          <Paragraph
            label={texts.buttonDescriptionLabel}
            body={texts.buttonDescription}
          />
          <HStack gap="space-16">
            <Button loading={sendVurdering.isPending} type="submit">
              {texts.sendVarselButtonText}
            </Button>
            <Forhandsvisning
              contentLabel={texts.forhandsvisningLabel}
              getDocumentComponents={() =>
                getStansDocument({
                  begrunnelse: getValues("begrunnelse"),
                  stansdato: getValues("stansdato"),
                })
              }
            />
            <Button as={Link} to={manglendeMedvirkningPath} variant="secondary">
              {texts.avbrytButton}
            </Button>
          </HStack>
        </form>
      </FormProvider>
    </Box>
  );
}
