import { useRef } from "react";
import { BodyShort, Box, Button, Heading, HStack } from "@navikt/ds-react";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";
import { Forhandsvisning } from "@/components/Forhandsvisning";
import { Link } from "react-router-dom";
import { manglendeMedvirkningPath } from "@/AppRouter";
import {
  UnntakVurdering,
  VurderingType,
} from "@/data/manglendemedvirkning/manglendeMedvirkningTypes";
import { useValgtPersonident } from "@/hooks/useValgtBruker";
import { useSendVurdering } from "@/data/manglendemedvirkning/useSendVurderingManglendeMedvirkning";
import { useForm } from "react-hook-form";
import { useManglendeMedvirkningVurderingDocument } from "@/hooks/manglendemedvirkning/useManglendeMedvirkningVurderingDocument";
import { useNotification } from "@/context/notification/NotificationContext";
import { Draft } from "@/hooks/useDraftQuery";
import { type DraftHandle } from "@/hooks/useAutoSaveDraft";
import { DraftTextarea } from "@/components/DraftTextarea";

const texts = {
  title: "Unntak fra medvirkningsplikten",
  info: "Skriv en kort begrunnelse for hvorfor bruker er unntatt medvirkningsplikten i § 8-8 første og tredje ledd, og hvilke opplysninger som ligger til grunn for vurderingen.",
  begrunnelseLabel: "Begrunnelse (obligatorisk)",
  begrunnelseDescription:
    "Åpne forhåndsvisning for å se vurderingen. Når du trykker Lagre journalføres vurderingen automatisk.",
  forhandsvisningLabel: "Forhåndsvis vurderingen",
  missingBegrunnelse: "Vennligst angi begrunnelse",
  informUser: "Husk å informere bruker om utfallet av vurderingen.",
  sendVarselButtonText: "Sett unntak",
  avbrytButton: "Avbryt",
  success:
    "Vurderingen om unntak fra medvirkningsplikten § 8-8 er lagret i historikken og blir journalført automatisk.",
};

interface UnntakSkjemaValues {
  begrunnelse: string;
}

const begrunnelseMaxLength = 5000;

interface Props {
  forhandsvarselSendtDato: Date;
}

/** Sets unntak from medvirkningsplikten, autosaving begrunnelse as a draft. */
export default function UnntakSkjema({ forhandsvarselSendtDato }: Props) {
  const personident = useValgtPersonident();
  const { setNotification } = useNotification();
  const sendVurdering = useSendVurdering<UnntakVurdering>();
  const draftRef = useRef<DraftHandle>(null);
  const {
    register,
    watch,
    formState: { errors },
    handleSubmit,
    setValue,
  } = useForm<UnntakSkjemaValues>({ defaultValues: { begrunnelse: "" } });
  const { getUnntakDocument } = useManglendeMedvirkningVurderingDocument();

  function submit(values: UnntakSkjemaValues) {
    const draft = draftRef.current;
    const requestBody: UnntakVurdering = {
      personident: personident,
      vurderingType: VurderingType.UNNTAK,
      begrunnelse: values.begrunnelse,
      document: getUnntakDocument({
        begrunnelse: values.begrunnelse,
        forhandsvarselSendtDato: forhandsvarselSendtDato,
      }),
    };

    sendVurdering.mutate(requestBody, {
      onSuccess: () => {
        setNotification({
          message: texts.success,
          alertStatus: "success",
        });
        void draft?.clearDraft();
      },
    });
  }

  return (
    <Box background="default" padding="space-24" className="mb-2">
      <form onSubmit={handleSubmit(submit)} className="[&>*]:mb-4">
        <Heading level="2" size="medium">
          {texts.title}
        </Heading>
        <BodyShort>{texts.info}</BodyShort>
        <DraftTextarea
          draftCategory={Draft.MANGLENDEMEDVIRKNING_UNNTAK}
          draftRef={draftRef}
          onDraftLoaded={(text) => setValue("begrunnelse", text)}
          {...register("begrunnelse", {
            maxLength: begrunnelseMaxLength,
            required: texts.missingBegrunnelse,
          })}
          value={watch("begrunnelse")}
          label={texts.begrunnelseLabel}
          description={texts.begrunnelseDescription}
          error={errors.begrunnelse?.message}
          size="small"
          minRows={6}
          maxLength={begrunnelseMaxLength}
        />
        {sendVurdering.isError && (
          <SkjemaInnsendingFeil error={sendVurdering.error} />
        )}
        <BodyShort>{texts.informUser}</BodyShort>
        <HStack gap="space-16">
          <Button loading={sendVurdering.isPending} type="submit">
            {texts.sendVarselButtonText}
          </Button>
          <Forhandsvisning
            contentLabel={texts.forhandsvisningLabel}
            getDocumentComponents={() =>
              getUnntakDocument({
                begrunnelse: watch("begrunnelse"),
                forhandsvarselSendtDato: forhandsvarselSendtDato,
              })
            }
          />
          <Button as={Link} to={manglendeMedvirkningPath} variant="secondary">
            {texts.avbrytButton}
          </Button>
        </HStack>
      </form>
    </Box>
  );
}
