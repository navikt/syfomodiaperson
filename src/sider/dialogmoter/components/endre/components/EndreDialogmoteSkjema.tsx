import { useEffect } from "react";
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
import { Box, Button, Skeleton } from "@navikt/ds-react";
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
import { Draft, useDraftQuery } from "@/hooks/useDraftQuery";
import { useAutoSaveDraft } from "@/hooks/useAutoSaveDraft";
import { DraftSaveStatus } from "@/components/DraftSaveStatus";

/** Draft of an endring of a dialogmote. Behandler selection is not stored. */
export interface EndreDialogmoteDraftDTO {
  dialogmoteUuid: string;
  dialogmoteUpdatedAt: string;
  dato?: string;
  klokkeslett?: string;
  sted?: string;
  videoLink?: string;
  begrunnelseArbeidstaker?: string;
  begrunnelseArbeidsgiver?: string;
  fritekstBehandler?: string;
  begrunnelseAvlysningBehandler?: string;
}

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

function isBehandlerField(name: string): boolean {
  const [fieldName] = name.split(".");
  return fieldName === "behandler" || fieldName === "nyBehandler";
}

function toEndreDialogmoteDraft(
  dialogmote: DialogmoteDTO,
  values: EndreSkjemaValues,
): EndreDialogmoteDraftDTO {
  return {
    dialogmoteUuid: dialogmote.uuid,
    dialogmoteUpdatedAt: dialogmote.updatedAt,
    dato: values.dato,
    klokkeslett: values.klokkeslett,
    sted: values.sted,
    videoLink: values.videoLink,
    begrunnelseArbeidstaker: values.begrunnelseArbeidstaker,
    begrunnelseArbeidsgiver: values.begrunnelseArbeidsgiver,
    fritekstBehandler: values.fritekstBehandler,
    begrunnelseAvlysningBehandler: values.begrunnelseAvlysningBehandler,
  };
}

interface Props {
  dialogmote: DialogmoteDTO;
}

/** Form for endring of a dialogmote. Restores a draft only if the dialogmote is unchanged since the draft was saved. */
export default function EndreDialogmoteSkjema({ dialogmote }: Props) {
  const draftQuery = useDraftQuery<EndreDialogmoteDraftDTO>(
    Draft.DIALOGMOTE_ENDRE,
  );

  if (draftQuery.isPending) {
    return (
      <Box background="default" padding="space-24" className="mb-2">
        <Skeleton variant="rounded" height={400} />
      </Box>
    );
  }

  const isDraftForCurrentDialogmote =
    draftQuery.data?.dialogmoteUuid === dialogmote.uuid &&
    draftQuery.data?.dialogmoteUpdatedAt === dialogmote.updatedAt;
  const draft = isDraftForCurrentDialogmote ? draftQuery.data : undefined;

  return <EndreDialogmoteSkjemaForm dialogmote={dialogmote} draft={draft} />;
}

interface FormProps {
  dialogmote: DialogmoteDTO;
  draft: EndreDialogmoteDraftDTO | undefined;
}

function EndreDialogmoteSkjemaForm({ dialogmote, draft }: FormProps) {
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
      dato: draft?.dato ?? dayjs(tid).format("YYYY-MM-DD"),
      klokkeslett: draft?.klokkeslett ?? dayjs(tid).format("HH:mm"),
      sted: draft?.sted ?? sted,
      behandler,
      videoLink: draft?.videoLink ?? videoLink,
      begrunnelseArbeidstaker: draft?.begrunnelseArbeidstaker,
      begrunnelseArbeidsgiver: draft?.begrunnelseArbeidsgiver,
      fritekstBehandler: draft?.fritekstBehandler,
      begrunnelseAvlysningBehandler: draft?.begrunnelseAvlysningBehandler,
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
  const { query, saveDraft, clearDraft, savedTime, isSaveError } =
    useAutoSaveDraft<EndreDialogmoteDraftDTO>(Draft.DIALOGMOTE_ENDRE);

  useEffect(() => {
    const subscription = watch((_, { name }) => {
      if (name && !isBehandlerField(name)) {
        saveDraft(toEndreDialogmoteDraft(dialogmote, getValues()));
      }
    });
    return () => subscription.unsubscribe();
  }, [watch, getValues, saveDraft, dialogmote]);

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
    endreDialogmote.mutate(dialogmoteEndring, {
      onSuccess: () => void clearDraft(),
    });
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
          <DraftSaveStatus
            isLoadError={query.isError}
            isSaveError={isSaveError}
            savedTime={savedTime}
          />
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
