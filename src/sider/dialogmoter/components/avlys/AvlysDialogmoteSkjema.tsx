import { ReactElement } from "react";
import { Link, Navigate } from "react-router-dom";
import { useValgtPersonident } from "@/hooks/useValgtBruker";
import {
  AvlysDialogmoteDTO,
  DialogmoteDTO,
} from "@/sider/dialogmoter/types/dialogmoteTypes";
import { useAvlysningDocument } from "@/hooks/dialogmote/document/useAvlysningDocument";
import { moteoversiktRoutePath } from "@/AppRouter";
import { useAvlysDialogmote } from "@/sider/dialogmoter/hooks/useAvlysDialogmote";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";
import { Box, Button, InfoCard, Label } from "@navikt/ds-react";
import { InformationSquareIcon } from "@navikt/aksel-icons";
import { formatDateTimeWithWeekday } from "@/utils/datoUtils";
import { useForm } from "react-hook-form";
import { Forhandsvisning } from "@/components/Forhandsvisning";
import MalformRadioGroup from "@/components/MalformRadioGroup";
import TextareaField from "@/sider/dialogmoter/components/TextareaField";

export const MAX_LENGTH_AVLYS_BEGRUNNELSE = 500;

export const texts = {
  begrunnelseArbeidstakerLabel: "Begrunnelse til arbeidstakeren",
  begrunnelseArbeidsgiverLabel: "Begrunnelse til nærmeste leder",
  begrunnelseBehandlerLabel: "Begrunnelse til behandler",
  begrunnelseArbeidstakerMissing:
    "Vennligst angi begrunnelse til arbeidstakeren",
  begrunnelseArbeidsgiverMissing:
    "Vennligst angi begrunnelse til nærmeste leder",
  begrunnelseBehandlerMissing: "Vennligst angi begrunnelse til behandler",
  send: "Send",
  avbryt: "Avbryt",
  alert:
    "Hvis årsaken til avlysning er at arbeidstakeren ikke møtte opp, bør du vurdere om sykepengene skal stanses.",
  forhandsvisningSubtitle: "Avlysning av dialogmøte",
  forhandsvisningArbeidstakerTitle: "Brev til arbeidstakeren",
  forhandsvisningArbeidsgiverTitle: "Brev til nærmeste leder",
  forhandsvisningBehandlerTitle: "Brev til behandler",
  forhandsvisningArbeidstakerContentlabel:
    "Forhåndsvis avlysning av dialogmøte arbeidstaker",
  forhandsvisningArbeidsgiverContentlabel:
    "Forhåndsvis avlysning av dialogmøte arbeidsgiver",
  forhandsvisningBehandlerContentlabel:
    "Forhåndsvis avlysning av dialogmøte behandler",
  gjelderTitle: "Gjelder dialogmøtet",
};

interface AvlysDialogmoteSkjemaProps {
  dialogmote: DialogmoteDTO;
  pageTitle: string;
}

export interface AvlysDialogmoteSkjemaValues {
  begrunnelseArbeidstaker: string;
  begrunnelseArbeidsgiver: string;
  begrunnelseBehandler?: string;
}

const AvlysDialogmoteSkjema = ({
  dialogmote,
}: AvlysDialogmoteSkjemaProps): ReactElement => {
  const fnr = useValgtPersonident();
  const avlysDialogmote = useAvlysDialogmote(fnr, dialogmote.uuid);
  const {
    getAvlysningDocumentArbeidstaker,
    getAvlysningDocumentArbeidsgiver,
    getAvlysningDocumentBehandler,
  } = useAvlysningDocument(dialogmote);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
    watch,
    setValue,
  } = useForm<AvlysDialogmoteSkjemaValues>();

  function trimTextareaValues(
    name:
      | "begrunnelseArbeidstaker"
      | "begrunnelseArbeidsgiver"
      | "begrunnelseBehandler",
    value: string,
  ) {
    const trimmedValue = value.trim();
    if (trimmedValue !== value) {
      setValue(name, trimmedValue);
    }
  }

  const submit = (values: AvlysDialogmoteSkjemaValues) => {
    const avlysDto: AvlysDialogmoteDTO = {
      arbeidstaker: {
        begrunnelse: values.begrunnelseArbeidstaker,
        avlysning: getAvlysningDocumentArbeidstaker(values),
      },
      arbeidsgiver: {
        begrunnelse: values.begrunnelseArbeidsgiver,
        avlysning: getAvlysningDocumentArbeidsgiver(values),
      },
    };

    if (dialogmote.behandler) {
      avlysDto.behandler = {
        begrunnelse: values.begrunnelseBehandler || "",
        avlysning: getAvlysningDocumentBehandler(values),
      };
    }

    avlysDialogmote.mutate(avlysDto);
  };

  if (avlysDialogmote.isSuccess) {
    return <Navigate to={moteoversiktRoutePath} />;
  }

  return (
    <Box background="default" padding="space-24">
      <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
        <MalformRadioGroup />
        <div className="flex flex-col">
          <Label size="small">{texts.gjelderTitle}</Label>
          {formatDateTimeWithWeekday(dialogmote.tid)}
        </div>
        <div>
          <TextareaField
            id="begrunnelseArbeidstaker"
            {...register("begrunnelseArbeidstaker", {
              maxLength: MAX_LENGTH_AVLYS_BEGRUNNELSE,
              required: texts.begrunnelseArbeidstakerMissing,
              onBlur: (event) =>
                trimTextareaValues(
                  "begrunnelseArbeidstaker",
                  event.target.value,
                ),
            })}
            value={watch("begrunnelseArbeidstaker")}
            error={errors.begrunnelseArbeidstaker?.message}
            label={texts.begrunnelseArbeidstakerLabel}
            maxLength={MAX_LENGTH_AVLYS_BEGRUNNELSE}
          />
          <Forhandsvisning
            title={texts.forhandsvisningArbeidstakerTitle}
            contentLabel={texts.forhandsvisningArbeidstakerContentlabel}
            getDocumentComponents={() =>
              getAvlysningDocumentArbeidstaker(getValues())
            }
          />
        </div>
        <div>
          <TextareaField
            id="begrunnelseArbeidsgiver"
            {...register("begrunnelseArbeidsgiver", {
              maxLength: MAX_LENGTH_AVLYS_BEGRUNNELSE,
              required: texts.begrunnelseArbeidsgiverMissing,
              onBlur: (event) =>
                trimTextareaValues(
                  "begrunnelseArbeidsgiver",
                  event.target.value,
                ),
            })}
            value={watch("begrunnelseArbeidsgiver")}
            error={errors.begrunnelseArbeidsgiver?.message}
            label={texts.begrunnelseArbeidsgiverLabel}
            maxLength={MAX_LENGTH_AVLYS_BEGRUNNELSE}
          />
          <Forhandsvisning
            title={texts.forhandsvisningArbeidsgiverTitle}
            contentLabel={texts.forhandsvisningArbeidsgiverContentlabel}
            getDocumentComponents={() =>
              getAvlysningDocumentArbeidsgiver(getValues())
            }
          />
        </div>
        {dialogmote.behandler && (
          <div>
            <TextareaField
              id="begrunnelseBehandler"
              {...register("begrunnelseBehandler", {
                maxLength: MAX_LENGTH_AVLYS_BEGRUNNELSE,
                required: texts.begrunnelseBehandlerMissing,
                onBlur: (event) =>
                  trimTextareaValues(
                    "begrunnelseBehandler",
                    event.target.value,
                  ),
              })}
              value={watch("begrunnelseBehandler")}
              error={errors.begrunnelseBehandler?.message}
              label={texts.begrunnelseBehandlerLabel}
              maxLength={MAX_LENGTH_AVLYS_BEGRUNNELSE}
            />
            <Forhandsvisning
              title={texts.forhandsvisningBehandlerTitle}
              contentLabel={texts.forhandsvisningBehandlerContentlabel}
              getDocumentComponents={() =>
                getAvlysningDocumentBehandler(getValues())
              }
            />
          </div>
        )}
        {avlysDialogmote.isError && (
          <SkjemaInnsendingFeil error={avlysDialogmote.error} />
        )}
        <InfoCard data-color="info" size="small">
          <InfoCard.Message icon={<InformationSquareIcon aria-hidden />}>
            {texts.alert}
          </InfoCard.Message>
        </InfoCard>
        <div className="flex gap-4">
          <Button
            type="submit"
            variant="primary"
            loading={avlysDialogmote.isPending}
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
    </Box>
  );
};

export default AvlysDialogmoteSkjema;
