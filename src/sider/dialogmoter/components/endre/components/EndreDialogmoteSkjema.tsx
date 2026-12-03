import { Link, Navigate } from "react-router-dom";
import { NoNarmesteLederAlert } from "@/sider/dialogmoter/components/innkalling/NoNarmestLederAlert";
import { useValgtPersonident } from "@/hooks/useValgtBruker";
import { validerKlokkeslett, validerVideoLink } from "@/utils/valideringUtils";
import { useEndreDocument } from "@/hooks/dialogmote/document/useEndreDocument";
import {
  DialogmoteDTO,
  EndreDialogmoteDTO,
} from "@/sider/dialogmoter/types/dialogmoteTypes";
import { moteoversiktRoutePath } from "@/AppRouter";
import { useEndreDialogmote } from "@/sider/dialogmoter/hooks/useEndreDialogmote";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";
import { useSkjemaValuesToDto } from "@/hooks/dialogmote/useSkjemaValuesToDto";
import { EndreSkjemaValues } from "@/sider/dialogmoter/types/skjemaTypes";
import { Box, Button } from "@navikt/ds-react";
import { useLedereQuery } from "@/data/leder/ledereQueryHooks";
import { narmesteLederForVirksomhet } from "@/utils/ledereUtils";
import { Forhandsvisning } from "@/components/Forhandsvisning";
import { FormProvider, useForm } from "react-hook-form";
import DialogmoteDato from "@/sider/dialogmoter/components/DialogmoteDato";
import DialogmoteSted, {
  MAX_LENGTH_STED,
} from "@/sider/dialogmoter/components/DialogmoteSted";
import DialogmoteVideolink from "@/sider/dialogmoter/components/DialogmoteVideolink";
import DialogmoteKlokkeslett from "@/sider/dialogmoter/components/DialogmoteKlokkeslett";
import MalformRadioGroup from "@/components/MalformRadioGroup";
import TextareaField from "@/sider/dialogmoter/components/TextareaField";
import DialogmoteFrist from "@/sider/dialogmoter/components/DialogmoteFrist";
import { useInnkallingDocument } from "@/hooks/dialogmote/document/useInnkallingDocument";
import { DialogmoteEndringBehandler } from "@/sider/dialogmoter/components/endre/components/DialogmoteEndringBehandler";
import { behandlerNavn } from "@/utils/behandlerUtils";
import dayjs from "dayjs";
import { ApiErrorException } from "@/api/errors";
import { harEndringer } from "@/utils/dialogmoteUtils";
import { useAvlysningDocument } from "@/hooks/dialogmote/document/useAvlysningDocument";

export const texts = {
  send: "Send",
  avbryt: "Avbryt",
  begrunnelseArbeidsgiver: "Begrunnelse til nærmeste leder",
  begrunnelseArbeidstaker: "Begrunnelse til arbeidstakeren",
  begrunnelseBehandler: "Begrunnelse til behandler",
  fritekstBehandler: "Fritekst til behandler (valgfri)",
  begrunnelseAvlysningBehandler:
    "Begrunnelse til behandleren som ikke lenger skal delta",
  forhandsvisningSubtitle: "Endret dialogmøte",
  forhandsvisningArbeidstakerTitle: "Brev til arbeidstakeren",
  forhandsvisningArbeidstakerContentLabel:
    "Forhåndsvis endring av dialogmøte arbeidstaker",
  forhandsvisningArbeidsgiverTitle: "Brev til nærmeste leder",
  forhandsvisningArbeidsgiverContentLabel:
    "Forhåndsvis endring av dialogmøte arbeidsgiver",
  forhandsvisningBehandlerTitle: "Brev til behandler",
  forhandsvisningBehandlerContentLabel:
    "Forhåndsvis endring av dialogmøte behandler",
  forhandsvisningAvlysningBehandlerTitle: "Brev til tidligere behandler",
  forhandsvisningAvlysningBehandlerContentLabel:
    "Forhåndsvis avlysning til tidligere behandler",
  stedMissing: "Vennligst angi møtested",
  begrunnelseArbeidstakerMissing:
    "Vennligst angi begrunnelse til arbeidstakeren",
  begrunnelseArbeidsgiverMissing:
    "Vennligst angi begrunnelse til nærmeste leder",
  begrunnelseBehandlerMissing: "Vennligst angi begrunnelse til behandler",
  begrunnelseAvlysningBehandlerMissing:
    "Vennligst angi begrunnelse til behandleren som ikke lenger skal delta",
  ingenEndring: "Det er ikke gjort noen endringer på dialogmøtet.",
};

function isBadRequest(error: unknown): boolean {
  return error instanceof ApiErrorException && error.code === 400;
}

export const MAX_LENGTH_ENDRE_BEGRUNNELSE = 2000;
export const MAX_LENGTH_AVLYSNING_BEHANDLER = 500;

interface Props {
  dialogmote: DialogmoteDTO;
}

export default function EndreDialogmoteSkjema({ dialogmote }: Props) {
  const { sted, arbeidsgiver, tid, uuid, behandler, videoLink } = dialogmote;
  const fnr = useValgtPersonident();
  const { currentLedere } = useLedereQuery();
  const innkallingDocument = useInnkallingDocument();

  const narmesteLeder = narmesteLederForVirksomhet(
    currentLedere,
    arbeidsgiver.virksomhetsnummer,
  );

  const endreDialogmote = useEndreDialogmote(fnr, uuid);

  const {
    getEndreDocumentArbeidstaker,
    getEndreDocumentArbeidsgiver,
    getEndreDocumentBehandler,
  } = useEndreDocument(dialogmote);
  const { getAvlysningInnkallingDocumentBehandler } =
    useAvlysningDocument(dialogmote);
  const { toDialogmoteEndringDto } = useSkjemaValuesToDto();

  const methods = useForm<EndreSkjemaValues>({
    defaultValues: {
      dato: dayjs(tid).format("YYYY-MM-DD"),
      klokkeslett: dayjs(tid).format("HH:mm"),
      sted,
      behandler,
      videoLink,
    },
  });
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    setValue,
    formState: { errors },
    watch,
  } = methods;

  function trimTextareaValues(
    name:
      | "begrunnelseArbeidstaker"
      | "begrunnelseArbeidsgiver"
      | "fritekstBehandler"
      | "begrunnelseAvlysningBehandler",
    value: string,
  ) {
    const trimmedValue = value.trim();
    if (trimmedValue !== value) {
      setValue(name, trimmedValue);
    }
  }

  function toDialogmoteEndring(values: EndreSkjemaValues): EndreDialogmoteDTO {
    const endreDialogmoteDto: EndreDialogmoteDTO = {
      ...toDialogmoteEndringDto(values),
      arbeidstaker: {
        begrunnelse: values.begrunnelseArbeidstaker,
        endringsdokument: getEndreDocumentArbeidstaker(values),
      },
      arbeidsgiver: {
        begrunnelse: values.begrunnelseArbeidsgiver,
        endringsdokument: getEndreDocumentArbeidsgiver(values),
      },
    };
    if (behandler) {
      endreDialogmoteDto.behandler = {
        fritekst: values.fritekstBehandler || undefined,
        moteDokument: getEndreDocumentBehandler(values),
      };
    }
    const { nyBehandler } = values;
    if (nyBehandler) {
      endreDialogmoteDto.behandler = {
        fritekst: values.fritekstBehandler || undefined,
        moteDokument: innkallingDocument.getInnkallingDocumentBehandler({
          ...values,
          arbeidsgiver: arbeidsgiver.virksomhetsnummer,
        }),
        deltaker: {
          personIdent: nyBehandler.fnr,
          behandlerRef: nyBehandler.behandlerRef,
          behandlerNavn: behandlerNavn(nyBehandler),
          behandlerKontor: nyBehandler.kontor ?? "",
        },
      };
      if (behandler && nyBehandler.behandlerRef !== behandler.behandlerRef) {
        endreDialogmoteDto.avlysningTilGammelBehandler = {
          begrunnelse: values.begrunnelseAvlysningBehandler ?? "",
          avlysning: getAvlysningInnkallingDocumentBehandler(values),
        };
      }
    }

    return endreDialogmoteDto;
  }

  const submit = (values: EndreSkjemaValues) => {
    if (!harEndringer(dialogmote, values)) {
      endreDialogmote.reset();
      setError("root.ingenEndring", { message: texts.ingenEndring });
      return;
    }
    const dialogmoteEndring = toDialogmoteEndring(values);
    endreDialogmote.mutate(dialogmoteEndring);
  };

  if (endreDialogmote.isSuccess) {
    return <Navigate to={moteoversiktRoutePath} />;
  }

  return (
    <Box background="default" padding="space-24" className="mb-2">
      <FormProvider {...methods}>
        <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
          <MalformRadioGroup />
          <DialogmoteFrist />
          <div className="flex gap-4 items-start">
            <DialogmoteDato />
            <DialogmoteKlokkeslett
              {...register("klokkeslett", {
                validate: (value, formValues) =>
                  validerKlokkeslett(formValues.dato, value),
              })}
              value={watch("klokkeslett")}
              error={errors.klokkeslett?.message}
            />
          </div>
          <DialogmoteSted
            {...register("sted", {
              maxLength: MAX_LENGTH_STED,
              required: texts.stedMissing,
            })}
            value={watch("sted")}
            error={errors.sted?.message}
          />
          <DialogmoteVideolink
            {...register("videoLink", {
              validate: (value) => validerVideoLink(value),
            })}
            value={watch("videoLink")}
            error={errors.videoLink?.message}
          />
          <DialogmoteEndringBehandler currentBehandler={behandler} />
          <div>
            <TextareaField
              {...register("begrunnelseArbeidstaker", {
                maxLength: MAX_LENGTH_ENDRE_BEGRUNNELSE,
                required: texts.begrunnelseArbeidstakerMissing,
                onBlur: (event: React.FocusEvent<HTMLTextAreaElement>) =>
                  trimTextareaValues(
                    "begrunnelseArbeidstaker",
                    event.target.value,
                  ),
              })}
              value={watch("begrunnelseArbeidstaker")}
              error={errors.begrunnelseArbeidstaker?.message}
              label={texts.begrunnelseArbeidstaker}
              maxLength={MAX_LENGTH_ENDRE_BEGRUNNELSE}
            />
            <Forhandsvisning
              contentLabel={texts.forhandsvisningArbeidstakerContentLabel}
              getDocumentComponents={() =>
                getEndreDocumentArbeidstaker(getValues())
              }
              title={texts.forhandsvisningArbeidstakerTitle}
            />
          </div>
          <div>
            <TextareaField
              {...register("begrunnelseArbeidsgiver", {
                maxLength: MAX_LENGTH_ENDRE_BEGRUNNELSE,
                required: texts.begrunnelseArbeidsgiverMissing,
                onBlur: (event: React.FocusEvent<HTMLTextAreaElement>) =>
                  trimTextareaValues(
                    "begrunnelseArbeidsgiver",
                    event.target.value,
                  ),
              })}
              value={watch("begrunnelseArbeidsgiver")}
              error={errors.begrunnelseArbeidsgiver?.message}
              label={texts.begrunnelseArbeidsgiver}
              maxLength={MAX_LENGTH_ENDRE_BEGRUNNELSE}
            />
            {!narmesteLeder && <NoNarmesteLederAlert />}
            <Forhandsvisning
              contentLabel={texts.forhandsvisningArbeidsgiverContentLabel}
              getDocumentComponents={() =>
                getEndreDocumentArbeidsgiver(getValues())
              }
              title={texts.forhandsvisningArbeidsgiverTitle}
            />
          </div>
          {(behandler || watch("nyBehandler")) && (
            <div>
              <TextareaField
                {...register("fritekstBehandler", {
                  maxLength: MAX_LENGTH_ENDRE_BEGRUNNELSE,
                  required:
                    behandler && !watch("nyBehandler")
                      ? texts.begrunnelseBehandlerMissing
                      : false,
                  onBlur: (event: React.FocusEvent<HTMLTextAreaElement>) =>
                    trimTextareaValues("fritekstBehandler", event.target.value),
                })}
                value={watch("fritekstBehandler")}
                error={errors.fritekstBehandler?.message}
                label={
                  behandler
                    ? watch("nyBehandler")
                      ? texts.fritekstBehandler
                      : texts.begrunnelseBehandler
                    : texts.fritekstBehandler
                }
                maxLength={MAX_LENGTH_ENDRE_BEGRUNNELSE}
              />
              <Forhandsvisning
                contentLabel={texts.forhandsvisningBehandlerContentLabel}
                getDocumentComponents={() =>
                  watch("nyBehandler") || !behandler
                    ? innkallingDocument.getInnkallingDocumentBehandler({
                        ...getValues(),
                        arbeidsgiver: arbeidsgiver.virksomhetsnummer,
                      })
                    : getEndreDocumentBehandler(getValues())
                }
                title={texts.forhandsvisningBehandlerTitle}
              />
            </div>
          )}
          {behandler && watch("nyBehandler") && (
            <div>
              <TextareaField
                {...register("begrunnelseAvlysningBehandler", {
                  maxLength: MAX_LENGTH_AVLYSNING_BEHANDLER,
                  required: texts.begrunnelseAvlysningBehandlerMissing,
                  onBlur: (event: React.FocusEvent<HTMLTextAreaElement>) =>
                    trimTextareaValues(
                      "begrunnelseAvlysningBehandler",
                      event.target.value,
                    ),
                })}
                value={watch("begrunnelseAvlysningBehandler")}
                error={errors.begrunnelseAvlysningBehandler?.message}
                label={texts.begrunnelseAvlysningBehandler}
                maxLength={MAX_LENGTH_AVLYSNING_BEHANDLER}
              />
              <Forhandsvisning
                contentLabel={
                  texts.forhandsvisningAvlysningBehandlerContentLabel
                }
                getDocumentComponents={() =>
                  getAvlysningInnkallingDocumentBehandler(getValues())
                }
                title={texts.forhandsvisningAvlysningBehandlerTitle}
              />
            </div>
          )}
          {(errors.root?.ingenEndring || endreDialogmote.isError) && (
            <SkjemaInnsendingFeil
              error={endreDialogmote.error}
              defaultErrorMsgOverride={
                errors.root?.ingenEndring || isBadRequest(endreDialogmote.error)
                  ? texts.ingenEndring
                  : undefined
              }
            />
          )}
          <div className="flex gap-4">
            <Button
              type="submit"
              variant="primary"
              loading={endreDialogmote.isPending}
            >
              {texts.send}
            </Button>
            <Button
              as={Link}
              type="button"
              variant="tertiary"
              to={moteoversiktRoutePath}
            >
              {texts.avbryt}
            </Button>
          </div>
        </form>
      </FormProvider>
    </Box>
  );
}
