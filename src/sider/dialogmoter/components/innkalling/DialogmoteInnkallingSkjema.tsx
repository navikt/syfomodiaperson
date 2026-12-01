import { useState } from "react";
import DialogmoteInnkallingVelgVirksomhet from "./virksomhet/DialogmoteInnkallingVelgVirksomhet";
import { validerKlokkeslett, validerVideoLink } from "@/utils/valideringUtils";
import {
  DialogmoteInnkallingDTO,
  TidStedDto,
} from "@/sider/dialogmoter/types/dialogmoteTypes";
import { Link, Navigate } from "react-router-dom";
import { useValgtPersonident } from "@/hooks/useValgtBruker";
import {
  IInnkallingDocument,
  useInnkallingDocument,
} from "@/hooks/dialogmote/document/useInnkallingDocument";
import { useOpprettInnkallingDialogmote } from "@/sider/dialogmoter/hooks/useOpprettInnkallingDialogmote";
import { moteoversiktRoutePath } from "@/AppRouter";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";
import { BehandlerDTO } from "@/data/behandler/BehandlerDTO";
import { behandlerNavn } from "@/utils/behandlerUtils";
import { useSkjemaValuesToDto } from "@/hooks/dialogmote/useSkjemaValuesToDto";
import { TidStedSkjemaValues } from "@/sider/dialogmoter/types/skjemaTypes";
import { Box, Button, InfoCard } from "@navikt/ds-react";
import { ExclamationmarkTriangleIcon } from "@navikt/aksel-icons";
import MalformRadioGroup from "@/components/MalformRadioGroup";
import { useKontaktinfoQuery } from "@/data/navbruker/navbrukerQueryHooks";
import DialogmoteDato from "@/sider/dialogmoter/components/DialogmoteDato";
import DialogmoteKlokkeslett from "@/sider/dialogmoter/components/DialogmoteKlokkeslett";
import DialogmoteSted, {
  MAX_LENGTH_STED,
} from "@/sider/dialogmoter/components/DialogmoteSted";
import DialogmoteVideolink from "@/sider/dialogmoter/components/DialogmoteVideolink";
import { FormProvider, useForm } from "react-hook-form";
import { Forhandsvisning } from "@/components/Forhandsvisning";
import TextareaField from "@/sider/dialogmoter/components/TextareaField";
import DialogmoteFrist from "@/sider/dialogmoter/components/DialogmoteFrist";
import { useOppfolgingstilfellePersonQuery } from "@/data/oppfolgingstilfelle/person/oppfolgingstilfellePersonQueryHooks";
import { DialogmoteInnkallingBehandler } from "@/sider/dialogmoter/components/innkalling/DialogmoteInnkallingBehandler";

export interface DialogmoteInnkallingSkjemaValues extends TidStedSkjemaValues {
  fritekstArbeidsgiver: string;
  fritekstArbeidstaker: string;
  fritekstBehandler?: string;
  arbeidsgiver: string;
  behandlerRef: string;
}

export const texts = {
  send: "Send innkallingene",
  cancel: "Avbryt",
  behandler: "Behandler",
  arbeidstakerLabel: "Fritekst til arbeidstakeren (valgfri)",
  arbeidsgiverLabel: "Fritekst til nærmeste leder (valgfri)",
  behandlerLabel: "Fritekst til behandler (valgfri)",
  stedMissing: "Vennligst angi møtested",
  forhandsvisningSubtitle: "Innkalling til dialogmøte",
  forhandsvisningArbeidstakerTitle: "Brev til arbeidstakeren",
  forhandsvisningArbeidstakerContentLabel:
    "Forhåndsvis innkalling til dialogmøte arbeidstaker",
  forhandsvisningArbeidsgiverTitle: "Brev til nærmeste leder",
  forhandsvisningArbeidsgiverContentLabel:
    "Forhåndsvis innkalling til dialogmøte arbeidsgiver",
  forhandsvisningBehandlerTitle: "Brev til behandler",
  forhandsvisningBehandlerContentLabel:
    "Forhåndsvis innkalling til dialogmøte behandler",
  reservertAlert:
    "Denne arbeidstakeren vil få brevet sendt som papirpost. Du kan inkludere telefonnummeret til kontaktsenteret i fritekstfeltet (55 55 33 33), slik at arbeidstakeren kan ta kontakt på telefon hvis tidspunktet ikke passer.",
  arbeidsgiverBlirIkkeVarsletAlert:
    "Bruker har ikke digital sykmelding. Arbeidsgiver vil derfor ikke få varsel på nav.no, men en kopi av innkallingen i Altinn. Vurder å varsle arbeidsgiver om møtet på annen måte i tillegg.",
};

export const MAX_LENGTH_INNKALLING_FRITEKST = 2000;

const toInnkalling = (
  values: DialogmoteInnkallingSkjemaValues,
  tidStedDto: TidStedDto,
  fnr: string,
  innkallingDocument: IInnkallingDocument,
  valgtBehandler: BehandlerDTO | undefined,
): DialogmoteInnkallingDTO => {
  const innkalling: DialogmoteInnkallingDTO = {
    arbeidsgiver: {
      virksomhetsnummer: values.arbeidsgiver,
      fritekstInnkalling: values.fritekstArbeidsgiver,
      innkalling: innkallingDocument.getInnkallingDocumentArbeidsgiver(
        values,
        valgtBehandler,
      ),
    },
    arbeidstaker: {
      personIdent: fnr,
      fritekstInnkalling: values.fritekstArbeidstaker,
      innkalling: innkallingDocument.getInnkallingDocumentArbeidstaker(
        values,
        valgtBehandler,
      ),
    },
    tidSted: tidStedDto,
  };

  if (valgtBehandler) {
    innkalling.behandler = {
      personIdent: valgtBehandler.fnr,
      behandlerRef: valgtBehandler.behandlerRef,
      behandlerNavn: behandlerNavn(valgtBehandler),
      behandlerKontor: valgtBehandler.kontor ?? "",
      fritekstInnkalling: values.fritekstBehandler,
      innkalling: innkallingDocument.getInnkallingDocumentBehandler(values),
    };
  }

  return innkalling;
};

export default function DialogmoteInnkallingSkjema() {
  const fnr = useValgtPersonident();
  const { brukerKanIkkeVarslesDigitalt } = useKontaktinfoQuery();
  const [selectedBehandler, setSelectedBehandler] = useState<BehandlerDTO>();
  const innkallingDocument = useInnkallingDocument();
  const { toDialogmoteEndringDto } = useSkjemaValuesToDto();
  const opprettInnkalling = useOpprettInnkallingDialogmote(fnr);
  const { hasActiveOppfolgingstilfelle } = useOppfolgingstilfellePersonQuery();
  const methods = useForm<DialogmoteInnkallingSkjemaValues>();
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
    watch,
    setValue,
  } = methods;

  if (opprettInnkalling.isSuccess) {
    return <Navigate to={moteoversiktRoutePath} />;
  }

  function trimTextareaValues(
    name: "fritekstArbeidstaker" | "fritekstArbeidsgiver" | "fritekstBehandler",
    value: string,
  ) {
    const trimmedValue = value.trim();
    if (trimmedValue !== value) {
      setValue(name, trimmedValue);
    }
  }

  const submit = (values: DialogmoteInnkallingSkjemaValues) => {
    const dialogmoteInnkalling = toInnkalling(
      values,
      toDialogmoteEndringDto(values),
      fnr,
      innkallingDocument,
      selectedBehandler,
    );
    opprettInnkalling.mutate(dialogmoteInnkalling);
  };

  return (
    <Box background="default" padding="space-24" className="mb-2">
      <MalformRadioGroup />
      <FormProvider {...methods}>
        <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
          <div>
            <DialogmoteInnkallingVelgVirksomhet />
            <DialogmoteInnkallingBehandler
              setSelectedBehandler={setSelectedBehandler}
              selectedbehandler={selectedBehandler}
            />
          </div>
          <div className="flex flex-col gap-4">
            <DialogmoteFrist />
            <div className="flex gap-4 items-start">
              <DialogmoteDato />
              <DialogmoteKlokkeslett
                {...register("klokkeslett", {
                  validate: (value, formValues) =>
                    validerKlokkeslett(formValues.dato, value),
                })}
                error={errors.klokkeslett?.message}
              />
            </div>
            <DialogmoteSted
              {...register("sted", {
                maxLength: MAX_LENGTH_STED,
                required: texts.stedMissing,
              })}
              error={errors.sted?.message}
            />
            <DialogmoteVideolink
              {...register("videoLink", {
                validate: (value) => validerVideoLink(value),
              })}
              error={errors.videoLink?.message}
            />
          </div>
          {brukerKanIkkeVarslesDigitalt && (
            <InfoCard data-color="warning" size="small">
              <InfoCard.Message
                icon={<ExclamationmarkTriangleIcon aria-hidden />}
              >
                {texts.reservertAlert}
              </InfoCard.Message>
            </InfoCard>
          )}
          <div>
            <TextareaField
              {...register("fritekstArbeidstaker", {
                maxLength: MAX_LENGTH_INNKALLING_FRITEKST,
                onBlur: (event) =>
                  trimTextareaValues(
                    "fritekstArbeidstaker",
                    event.target.value,
                  ),
              })}
              value={watch("fritekstArbeidstaker")}
              label={texts.arbeidstakerLabel}
              maxLength={MAX_LENGTH_INNKALLING_FRITEKST}
            />
            <Forhandsvisning
              contentLabel={texts.forhandsvisningArbeidstakerContentLabel}
              getDocumentComponents={() =>
                innkallingDocument.getInnkallingDocumentArbeidstaker(
                  getValues(),
                  selectedBehandler,
                )
              }
              title={texts.forhandsvisningArbeidstakerTitle}
            />
          </div>
          <div>
            <TextareaField
              {...register("fritekstArbeidsgiver", {
                maxLength: MAX_LENGTH_INNKALLING_FRITEKST,
                onBlur: (event) =>
                  trimTextareaValues(
                    "fritekstArbeidsgiver",
                    event.target.value,
                  ),
              })}
              value={watch("fritekstArbeidsgiver")}
              label={texts.arbeidsgiverLabel}
              maxLength={MAX_LENGTH_INNKALLING_FRITEKST}
            />
            <Forhandsvisning
              contentLabel={texts.forhandsvisningArbeidsgiverContentLabel}
              getDocumentComponents={() =>
                innkallingDocument.getInnkallingDocumentArbeidsgiver(
                  getValues(),
                  selectedBehandler,
                )
              }
              title={texts.forhandsvisningArbeidsgiverTitle}
            />
          </div>

          {!!selectedBehandler && (
            <div>
              <TextareaField
                {...register("fritekstBehandler", {
                  maxLength: MAX_LENGTH_INNKALLING_FRITEKST,
                  onBlur: (event) =>
                    trimTextareaValues("fritekstBehandler", event.target.value),
                })}
                value={watch("fritekstBehandler")}
                label={texts.behandlerLabel}
                maxLength={MAX_LENGTH_INNKALLING_FRITEKST}
              />
              <Forhandsvisning
                contentLabel={texts.forhandsvisningBehandlerContentLabel}
                getDocumentComponents={() =>
                  innkallingDocument.getInnkallingDocumentBehandler(getValues())
                }
                title={texts.forhandsvisningBehandlerTitle}
              />
            </div>
          )}
          {!hasActiveOppfolgingstilfelle && (
            <InfoCard data-color="warning" size="small">
              <InfoCard.Message
                icon={<ExclamationmarkTriangleIcon aria-hidden />}
              >
                {texts.arbeidsgiverBlirIkkeVarsletAlert}
              </InfoCard.Message>
            </InfoCard>
          )}
          {opprettInnkalling.isError && (
            <SkjemaInnsendingFeil error={opprettInnkalling.error} />
          )}
          <div className="flex gap-4">
            <Button
              type="submit"
              variant="primary"
              loading={opprettInnkalling.isPending}
            >
              {texts.send}
            </Button>
            <Button
              as={Link}
              type="button"
              variant="tertiary"
              to={moteoversiktRoutePath}
            >
              {texts.cancel}
            </Button>
          </div>
        </form>
      </FormProvider>
    </Box>
  );
}
