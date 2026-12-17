import { ReactElement, useEffect, useRef, useState } from "react";
import { useNavBrukerData } from "@/data/navbruker/navbruker_hooks";
import {
  DialogmotedeltakerBehandlerDTO,
  DialogmoteDTO,
} from "@/sider/dialogmoter/types/dialogmoteTypes";
import { useReferatDocument } from "@/hooks/dialogmote/document/useReferatDocument";
import {
  getReferatTexts,
  StandardtekstKey,
} from "@/sider/dialogmoter/hooks/dialogmoteTexts";
import {
  NewDialogmotedeltakerAnnenDTO,
  NewDialogmoteReferatDTO,
} from "@/sider/dialogmoter/types/dialogmoteReferatTypes";
import { useFerdigstillDialogmote } from "@/sider/dialogmoter/hooks/useFerdigstillDialogmote";
import { Link as RouterLink, Navigate } from "react-router-dom";
import { moteoversiktRoutePath } from "@/AppRouter";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";
import { useMellomlagreReferat } from "@/sider/dialogmoter/hooks/useMellomlagreReferat";
import { useInitialValuesReferat } from "@/hooks/dialogmote/useInitialValuesReferat";
import { useEndreReferat } from "@/sider/dialogmoter/hooks/useEndreReferat";
import dayjs, { Dayjs } from "dayjs";
import { useDebouncedCallback } from "use-debounce";
import { DocumentComponentDto } from "@/data/documentcomponent/documentComponentTypes";
import {
  LocalAlert,
  BodyLong,
  BodyShort,
  Box,
  Button,
  Checkbox,
  CheckboxGroup,
  ErrorMessage,
  Heading,
  HStack,
  List,
  TextField,
  VStack,
} from "@navikt/ds-react";
import MalformRadioGroup from "@/components/MalformRadioGroup";
import { Malform } from "@/context/malform/MalformContext";
import { Forhandsvisning } from "@/components/Forhandsvisning";
import {
  showTimeIncludingSeconds,
  formatDateWithMonthName,
} from "@/utils/datoUtils";
import { SaveFile } from "../../../../../img/ImageComponents";
import {
  Controller,
  FormProvider,
  useFieldArray,
  useForm,
} from "react-hook-form";
import ReferatTextArea from "@/sider/dialogmoter/components/referat/ReferatTextArea";
import { ReferatInfoBox } from "@/sider/dialogmoter/components/referat/ReferatInfoBox";
import { DeltakerArbeidstakerHeading } from "@/sider/dialogmoter/components/referat/DeltakerArbeidstakerHeading";
import { DeltakerNavHeading } from "@/sider/dialogmoter/components/referat/DeltakerNavHeading";
import { DeltakerBehandlerHeading } from "@/sider/dialogmoter/components/referat/DeltakerBehandlerHeading";
import { DeltakerArbeidsgiverHeading } from "@/sider/dialogmoter/components/referat/DeltakerArbeidsgiverHeading";
import { ExpansionCardFormField } from "@/components/ExpansionCardFormField";
import { PlusIcon, TrashIcon } from "@navikt/aksel-icons";
import { EksternLenke } from "@/components/EksternLenke";
import {
  BekreftSendReferatModal,
  LukkMetode,
  texts as bekreftTexts,
} from "@/sider/dialogmoter/components/referat/BekreftSendReferatModal";
import { Events, trackEvent } from "@/utils/umami";

export const MAX_LENGTH_SITUASJON = 10000;
export const MAX_LENGTH_KONKLUSJON = 2500;
export const MAX_LENGTH_ARBEIDSTAKERS_OPPGAVE = 1500;
export const MAX_LENGTH_ARBEIDSGIVERS_OPPGAVE = 1500;
export const MAX_LENGTH_BEHANDLERS_OPPGAVE = 1500;
export const MAX_LENGTH_VEILEDERS_OPPGAVE = 1500;
export const MAX_LENGTH_BEGRUNNELSE_ENDRING = 500;

export const texts = {
  save: "Lagre",
  send: "Lagre og send",
  abort: "Avbryt",
  personvern: {
    title:
      "Du må aldri skrive sensitive opplysninger i referatet. Sensitive opplysninger som har betydning for saken må likevel dokumenteres.",
    bulletPoint: {
      one: (
        <>
          For <b> personbrukere</b> gjøres dette i personoversikten eller
          aktivitetsplanen.{" "}
        </>
      ),
      two: (
        <>
          Samtaler med <b>andre typer brukere</b> (for eksempel arbeidsgivere)
          skrives i Gosys.{" "}
        </>
      ),
    },
  },
  personvernLenketekst: "Les mer om rutinen på Navet.",
  forhandsvisningContentLabel: "Forhåndsvis referat fra dialogmøte",
  referatSaved: "Referatet er lagret",
  fritekster: {
    situasjon: {
      label: "Situasjon og muligheter",
      description: "Skriv hva deltakerne forteller om situasjonen",
      infoboks: {
        eksempler: "Eksempler:",
        jobb: "Hvordan har det gått å prøve seg i jobb?",
        tilrettelegging: "Hvordan har tilretteleggingen fungert?",
        mer: "Er det noe mer som kan gjøres?",
        framover: "Hva ser man for seg framover?",
        husk: "Husk å skrive i du-form, referatet er rettet mot arbeidstakeren selv om det går til flere.",
      },
    },
    konklusjon: {
      label: "Konklusjon",
      description: "Gi en kort oppsummering",
      infoboks:
        "Konklusjonen og oppgavene nedenfor vil vises øverst i referatet.",
    },
    arbeidstaker: {
      label: "Arbeidstakerens oppgave:",
      description: "Hva avtalte dere at arbeidstakeren skal gjøre?",
      infoboks: "Husk å skrive i du-form i feltet om arbeidstakerens oppgave.",
    },
    arbeidsgiver: {
      label: "Arbeidsgiverens oppgave:",
      description: "Hva avtalte dere at arbeidsgiveren skal gjøre?",
    },
    begrunnelseEndring: {
      label: "Årsaken til at referatet må endres",
      description: "Fortell hva som er årsaken til at referatet må endres",
      infoboks:
        "Det er viktig å oppgi årsak til endringen slik at alle møtedeltakerne blir informert. Det er også viktig i videre oppfølging.",
    },
    veileder: {
      label: "Veilederens oppgave (valgfri):",
      description: "Hva avtalte dere at du skal gjøre?",
    },
    behandler: {
      label: "Behandlerens oppgave (valgfri):",
      description: "Hva avtalte dere at behandleren skal gjøre?",
    },
  },
  standardtekster: {
    label: "Dette informerte Nav om i møtet",
    description: "Velg bare de alternativene du faktisk informerte om i møtet.",
    info: "Det blir hentet opp standardtekster i referatet avhengig av hva du velger.",
  },
  deltakere: {
    title: "Deltakere i møtet",
    buttonText: "Legg til en deltaker",
    andreDeltakereMissingFunksjon: "Vennligst angi funksjon på deltaker",
    andreDeltakereMissingNavn: "Vennligst angi navn på deltaker",
    arbeidsgiverLabel: "Navn",
    arbeidsgiverTekst:
      "Referatet sendes alltid ut til personen som er registrert som nærmeste leder i Altinn, uavhengig av hvem som deltok i møtet.",
    arbeidsgiverDeltakerMissing: "Minst én person må delta fra arbeidsgiver",
    behandlerTekst:
      "Behandler var innkalt til dette møtet, men hvis behandler likevel ikke møtte opp bør det nevnes i referatet slik at deltakerlisten blir riktig.",
    behandlerDeltokLabel: "Behandleren deltok i møtet",
    behandlerMottaReferatLabel: "Behandleren skal motta referatet",
    behandlerReferatSamtykke:
      "Dersom behandleren ikke deltok i møtet, men likevel ønsker å motta referat, krever det et samtykke fra arbeidstakeren.",
    behandlerMottarReferatError:
      "Behandleren skal motta referat hvis de har deltatt i møtet",
  },
};

const personvernUrl =
  "https://navno.sharepoint.com/sites/fag-og-ytelser-fagsystemer/SitePages/Rutine-for-dialogen-i-Modia,-Ditt-NAV-og-Gosys.aspx";

export const valideringsTexts = {
  situasjonMissing: "Vennligst angi situasjon og muligheter",
  konklusjonMissing: "Vennligst angi konklusjon",
  arbeidstakersOppgaveMissing: "Vennligst angi arbeidstakerens oppgave",
  arbeidsgiversOppgaveMissing: "Vennligst angi arbeidsgiverens oppgave",
  begrunnelseEndringMissing:
    "Vennligst angi årsaken til at referatet må endres",
};

export enum ReferatMode {
  NYTT,
  ENDRET,
}

export interface ReferatSkjemaValues {
  situasjon: string;
  konklusjon: string;
  arbeidstakersOppgave: string;
  arbeidsgiversOppgave: string;
  behandlersOppgave?: string;
  veiledersOppgave: string;
  begrunnelseEndring?: string;
  naermesteLeder: string;
  standardtekster: StandardtekstKey[];
  andreDeltakere: NewDialogmotedeltakerAnnenDTO[];
  behandlerDeltatt?: boolean;
  behandlerMottarReferat?: boolean;
}

interface Props {
  dialogmote: DialogmoteDTO;
  mode: ReferatMode;
}

const toNewReferat = (
  dialogmote: DialogmoteDTO,
  values: Partial<ReferatSkjemaValues>,
  getReferatDocument: (
    values: Partial<ReferatSkjemaValues>,
  ) => DocumentComponentDto[],
): NewDialogmoteReferatDTO => ({
  narmesteLederNavn: values.naermesteLeder ?? "",
  situasjon: values.situasjon ?? "",
  konklusjon: values.konklusjon ?? "",
  arbeidsgiverOppgave: values.arbeidsgiversOppgave ?? "",
  arbeidstakerOppgave: values.arbeidstakersOppgave ?? "",
  ...(dialogmote.behandler
    ? {
        behandlerOppgave: values.behandlersOppgave,
        behandlerDeltatt: values.behandlerDeltatt,
        behandlerMottarReferat: values.behandlerMottarReferat,
      }
    : {}),
  ...(values.begrunnelseEndring
    ? {
        begrunnelseEndring: values.begrunnelseEndring,
      }
    : {}),
  veilederOppgave: values.veiledersOppgave,
  document: getReferatDocument(values),
  andreDeltakere: values.andreDeltakere || [],
});

export default function Referat({ dialogmote, mode }: Props): ReactElement {
  const navbruker = useNavBrukerData();
  const ferdigstillDialogmote = useFerdigstillDialogmote(dialogmote.uuid);
  const mellomlagreReferat = useMellomlagreReferat(dialogmote.uuid);
  const endreReferat = useEndreReferat(dialogmote.uuid);
  const [referatTilBekreftelse, setReferatTilBekreftelse] = useState<
    ReferatSkjemaValues | undefined
  >();

  const [showToast, setShowToast] = useState<boolean>(false);
  const [lastSavedTime, setLastSavedTime] = useState<Dayjs>(dayjs());
  const [uendretSidenMellomlagring, setUendretSidenMellomlagring] = useState<
    boolean | undefined
  >();

  const isEndringAvReferat = mode === ReferatMode.ENDRET;

  const { getReferatDocument } = useReferatDocument(dialogmote, mode);
  const initialValues = useInitialValuesReferat(dialogmote);
  const hasSavedReferat = dialogmote.referatList.length > 0;
  const hasEditedNaermesteLeder = useRef(false);
  const initialNaermesteLeder = initialValues.naermesteLeder;
  const { standardTekster: standardTeksterForVisning } = getReferatTexts(
    Malform.BOKMAL,
  );
  const formMethods = useForm<ReferatSkjemaValues>({
    defaultValues: initialValues,
  });
  const {
    control,
    register,
    handleSubmit,
    getValues,
    formState: { errors },
    watch,
    resetField,
  } = formMethods;
  const { fields, append, remove } = useFieldArray({
    control,
    name: "andreDeltakere",
  });

  useEffect(() => {
    if (
      !hasSavedReferat &&
      !hasEditedNaermesteLeder.current &&
      initialNaermesteLeder &&
      initialNaermesteLeder !== getValues("naermesteLeder")
    ) {
      resetField("naermesteLeder", { defaultValue: initialNaermesteLeder });
    }
  }, [getValues, hasSavedReferat, initialNaermesteLeder, resetField]);

  const isSendingReferat = () => {
    return ferdigstillDialogmote.isPending || endreReferat.isPending;
  };

  const submit = (values: ReferatSkjemaValues) => {
    const newDialogmoteReferatDTO = toNewReferat(
      dialogmote,
      values,
      getReferatDocument,
    );
    if (isEndringAvReferat) {
      endreReferat.mutate(newDialogmoteReferatDTO);
    } else {
      ferdigstillDialogmote.mutate(newDialogmoteReferatDTO);
    }
  };

  const apneBekreftModal = (values: ReferatSkjemaValues) => {
    setReferatTilBekreftelse(values);
    trackEvent({
      name: Events.MODAL_APNET,
      properties: { tittel: bekreftTexts.heading },
    });
  };

  const lukkBekreftModal = (lukkMetode: LukkMetode) => {
    setReferatTilBekreftelse(undefined);
    trackEvent({
      name: Events.MODAL_LUKKET,
      properties: { tittel: bekreftTexts.heading, lukkMetode },
    });
  };

  const avbrytBekreftModal = () => {
    trackEvent({
      name: Events.KNAPP_KLIKKET,
      properties: {
        tekst: bekreftTexts.avbryt,
        variant: "secondary",
        kontekst: bekreftTexts.heading,
      },
    });
    lukkBekreftModal("handlings-knapp");
  };

  const bekreftSendReferat = () => {
    if (!referatTilBekreftelse) return;
    trackEvent({
      name: Events.KNAPP_KLIKKET,
      properties: {
        tekst: bekreftTexts.bekreft,
        variant: "primary",
        kontekst: bekreftTexts.heading,
      },
    });
    submit(referatTilBekreftelse);
    lukkBekreftModal("handlings-knapp");
  };

  const isNullOrEmpty = (value?: string | undefined) => {
    return !value || value === "";
  };

  const isEmptyReferat = (values: ReferatSkjemaValues) => {
    return (
      (!values.standardtekster || values.standardtekster.length === 0) &&
      isNullOrEmpty(values.situasjon) &&
      isNullOrEmpty(values.konklusjon) &&
      isNullOrEmpty(values.arbeidstakersOppgave) &&
      isNullOrEmpty(values.arbeidsgiversOppgave) &&
      isNullOrEmpty(values.behandlersOppgave) &&
      isNullOrEmpty(values.veiledersOppgave) &&
      isNullOrEmpty(values.begrunnelseEndring)
    );
  };

  const mellomlagre = (values: ReferatSkjemaValues) => {
    mellomlagreReferat.mutate(
      toNewReferat(dialogmote, values, getReferatDocument),
      {
        onSuccess: () => {
          setUendretSidenMellomlagring(true);
          setShowToast(true);
          setLastSavedTime(dayjs());
        },
        onError: () => setShowToast(false),
      },
    );
  };

  const debouncedAutoSave = useDebouncedCallback(
    (values: ReferatSkjemaValues) => {
      if (!isSendingReferat() && !isEmptyReferat(values)) {
        mellomlagre(values);
      }
    },
    5000,
    { maxWait: 20000 },
  );
  const handleLagreClick = (values: ReferatSkjemaValues) => {
    debouncedAutoSave.cancel();
    mellomlagre(values);
  };
  const savedReferatText = (savedDate: Date) => {
    return `${texts.referatSaved} ${showTimeIncludingSeconds(savedDate)}`;
  };

  if (ferdigstillDialogmote.isSuccess || endreReferat.isSuccess) {
    return <Navigate to={moteoversiktRoutePath} />;
  }

  const header = `${navbruker?.navn}, ${formatDateWithMonthName(dialogmote.tid)}, ${
    dialogmote.sted
  }`;
  const arbeidsgiverDeltakerHeading = `Fra arbeidsgiver: ${
    watch("naermesteLeder") || ""
  }`;
  const behandlerDeltakerHeading = (
    behandler: DialogmotedeltakerBehandlerDTO,
    deltatt: boolean | undefined,
    mottarReferat: boolean | undefined,
  ): string =>
    `Behandler: ${behandler.behandlerNavn}${
      deltatt === false ? ", deltok ikke" : ", deltok"
    }${
      mottarReferat === false
        ? " og skal ikke motta referat"
        : " og skal motta referat"
    }`;

  return (
    <Box background="default" padding="space-16">
      <FormProvider {...formMethods}>
        <form
          onSubmit={handleSubmit(apneBekreftModal)}
          onChange={() => {
            setUendretSidenMellomlagring(false);
            debouncedAutoSave(getValues());
          }}
        >
          <Heading level="2" size="medium" className="mb-8">
            {header}
          </Heading>
          <VStack gap="space-16">
            <Heading level="3" size="small">
              {texts.deltakere.title}
            </Heading>
            <DeltakerArbeidstakerHeading />
            <DeltakerNavHeading />
            <ExpansionCardFormField
              ariaLabel={arbeidsgiverDeltakerHeading}
              hasError={!!errors.naermesteLeder}
              heading={
                <DeltakerArbeidsgiverHeading>
                  {arbeidsgiverDeltakerHeading}
                </DeltakerArbeidsgiverHeading>
              }
            >
              <VStack gap="space-16">
                <TextField
                  className="w-2/4"
                  {...register("naermesteLeder", {
                    required: texts.deltakere.arbeidsgiverDeltakerMissing,
                    onChange: () => {
                      hasEditedNaermesteLeder.current = true;
                    },
                  })}
                  error={errors.naermesteLeder?.message}
                  label={texts.deltakere.arbeidsgiverLabel}
                  type="text"
                  size="small"
                />
                <BodyLong size="small">
                  {texts.deltakere.arbeidsgiverTekst}
                </BodyLong>
              </VStack>
            </ExpansionCardFormField>
            {dialogmote.behandler && (
              <ExpansionCardFormField
                ariaLabel={behandlerDeltakerHeading(
                  dialogmote.behandler,
                  watch("behandlerDeltatt"),
                  watch("behandlerMottarReferat"),
                )}
                heading={
                  <DeltakerBehandlerHeading>
                    {behandlerDeltakerHeading(
                      dialogmote.behandler,
                      watch("behandlerDeltatt"),
                      watch("behandlerMottarReferat"),
                    )}
                  </DeltakerBehandlerHeading>
                }
                hasError={!!errors.behandlerMottarReferat}
              >
                <VStack gap="space-16">
                  <BodyLong size="small">
                    {texts.deltakere.behandlerTekst}
                  </BodyLong>
                  <Checkbox size="small" {...register("behandlerDeltatt")}>
                    {texts.deltakere.behandlerDeltokLabel}
                  </Checkbox>
                  <Checkbox
                    size="small"
                    {...register("behandlerMottarReferat", {
                      validate: (value, formValues) => {
                        if (formValues?.behandlerDeltatt && !value) {
                          return texts.deltakere.behandlerMottarReferatError;
                        }
                        return true;
                      },
                    })}
                  >
                    {texts.deltakere.behandlerMottaReferatLabel}
                  </Checkbox>
                  {errors.behandlerMottarReferat?.message && (
                    <ErrorMessage size="small">
                      {errors.behandlerMottarReferat.message}
                    </ErrorMessage>
                  )}
                  <BodyLong size="small">
                    {texts.deltakere.behandlerReferatSamtykke}
                  </BodyLong>
                </VStack>
              </ExpansionCardFormField>
            )}
            <VStack gap="space-16" align="start">
              {fields.map((field, index) => (
                <div key={field.id} className="flex w-full gap-2">
                  <TextField
                    className="flex-[0.3]"
                    {...register(`andreDeltakere.${index}.funksjon`, {
                      required: texts.deltakere.andreDeltakereMissingFunksjon,
                    })}
                    error={errors.andreDeltakere?.[index]?.funksjon?.message}
                    label="Funksjon"
                    type="text"
                    size="small"
                  />
                  <TextField
                    className="flex-[0.3]"
                    {...register(`andreDeltakere.${index}.navn`, {
                      required: texts.deltakere.andreDeltakereMissingNavn,
                    })}
                    error={errors.andreDeltakere?.[index]?.navn?.message}
                    label="Navn"
                    type="text"
                    size="small"
                  />
                  <Button
                    className="mt-7 self-start"
                    type="button"
                    variant="tertiary"
                    size="small"
                    icon={<TrashIcon title="Slett ikon" />}
                    onClick={() => remove(index)}
                  />
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                size="small"
                icon={<PlusIcon title="Pluss ikon" />}
                onClick={() => append({ funksjon: "", navn: "" })}
              >
                {texts.deltakere.buttonText}
              </Button>
            </VStack>
          </VStack>
          <div className="my-8">
            <div>
              <BodyShort size="small">{texts.personvern.title}</BodyShort>
              <Box marginBlock="space-12" asChild>
                <List as="ul" size="small">
                  <List.Item>{texts.personvern.bulletPoint.one}</List.Item>
                  <List.Item>{texts.personvern.bulletPoint.two}</List.Item>
                </List>
              </Box>
            </div>
            <EksternLenke href={personvernUrl}>
              {texts.personvernLenketekst}
            </EksternLenke>
          </div>
          <MalformRadioGroup />
          {showToast && (
            <div className="mb-4 font-ax-bold flex gap-2">
              <img src={SaveFile} alt="saved" />
              <span>{savedReferatText(lastSavedTime.toDate())}</span>
            </div>
          )}
          <VStack gap="space-32">
            {mode === ReferatMode.ENDRET && (
              <ReferatTextArea
                {...register("begrunnelseEndring", {
                  maxLength: MAX_LENGTH_BEGRUNNELSE_ENDRING,
                  required: valideringsTexts.begrunnelseEndringMissing,
                })}
                label={texts.fritekster.begrunnelseEndring.label}
                description={texts.fritekster.begrunnelseEndring.description}
                maxLength={MAX_LENGTH_BEGRUNNELSE_ENDRING}
                minRows={8}
                infoBox={texts.fritekster.begrunnelseEndring.infoboks}
                value={watch("begrunnelseEndring")}
                error={errors.begrunnelseEndring?.message}
              />
            )}
            <ReferatTextArea
              {...register("situasjon", {
                maxLength: MAX_LENGTH_SITUASJON,
                required: valideringsTexts.situasjonMissing,
              })}
              label={texts.fritekster.situasjon.label}
              description={texts.fritekster.situasjon.description}
              maxLength={MAX_LENGTH_SITUASJON}
              minRows={12}
              value={watch("situasjon")}
              error={errors.situasjon?.message}
              infoBox={Object.values(texts.fritekster.situasjon.infoboks).map(
                (text, index) => (
                  <BodyShort key={index} size="small">
                    {text}
                  </BodyShort>
                ),
              )}
            />
            <ReferatTextArea
              {...register("konklusjon", {
                maxLength: MAX_LENGTH_KONKLUSJON,
                required: valideringsTexts.konklusjonMissing,
              })}
              label={texts.fritekster.konklusjon.label}
              description={texts.fritekster.konklusjon.description}
              maxLength={MAX_LENGTH_KONKLUSJON}
              minRows={8}
              infoBox={texts.fritekster.konklusjon.infoboks}
              value={watch("konklusjon")}
              error={errors.konklusjon?.message}
            />
            <ReferatTextArea
              {...register("arbeidstakersOppgave", {
                maxLength: MAX_LENGTH_ARBEIDSTAKERS_OPPGAVE,
                required: valideringsTexts.arbeidstakersOppgaveMissing,
              })}
              label={texts.fritekster.arbeidstaker.label}
              description={texts.fritekster.arbeidstaker.description}
              maxLength={MAX_LENGTH_ARBEIDSTAKERS_OPPGAVE}
              minRows={4}
              infoBox={texts.fritekster.arbeidstaker.infoboks}
              value={watch("arbeidstakersOppgave")}
              error={errors.arbeidstakersOppgave?.message}
            />
            <ReferatTextArea
              {...register("arbeidsgiversOppgave", {
                maxLength: MAX_LENGTH_ARBEIDSGIVERS_OPPGAVE,
                required: valideringsTexts.arbeidsgiversOppgaveMissing,
              })}
              label={texts.fritekster.arbeidsgiver.label}
              description={texts.fritekster.arbeidsgiver.description}
              maxLength={MAX_LENGTH_ARBEIDSGIVERS_OPPGAVE}
              minRows={4}
              value={watch("arbeidsgiversOppgave")}
              error={errors.arbeidsgiversOppgave?.message}
            />
            {dialogmote.behandler && (
              <ReferatTextArea
                {...register("behandlersOppgave", {
                  maxLength: MAX_LENGTH_BEHANDLERS_OPPGAVE,
                })}
                label={texts.fritekster.behandler.label}
                description={texts.fritekster.behandler.description}
                maxLength={MAX_LENGTH_BEHANDLERS_OPPGAVE}
                minRows={4}
                value={watch("behandlersOppgave")}
                error={errors.behandlersOppgave?.message}
              />
            )}
            <ReferatTextArea
              {...register("veiledersOppgave", {
                maxLength: MAX_LENGTH_VEILEDERS_OPPGAVE,
              })}
              label={texts.fritekster.veileder.label}
              description={texts.fritekster.veileder.description}
              maxLength={MAX_LENGTH_VEILEDERS_OPPGAVE}
              minRows={4}
              value={watch("veiledersOppgave")}
              error={errors.veiledersOppgave?.message}
            />
            <div className="flex">
              <div className="flex-1">
                <Controller
                  name="standardtekster"
                  control={control}
                  render={({ field: { value, onChange } }) => (
                    <CheckboxGroup
                      size="small"
                      legend={texts.standardtekster.label}
                      description={texts.standardtekster.description}
                      value={value}
                      onChange={onChange}
                    >
                      {Object.entries(standardTeksterForVisning).map(
                        ([key, standardtekst], index) => (
                          <Checkbox key={index} size="small" value={key}>
                            {standardtekst.label}
                          </Checkbox>
                        ),
                      )}
                    </CheckboxGroup>
                  )}
                />
              </div>
              <div className="flex-[0.5]">
                <ReferatInfoBox>{texts.standardtekster.info}</ReferatInfoBox>
              </div>
            </div>
          </VStack>
          <div className="my-8">
            <Forhandsvisning
              contentLabel={texts.forhandsvisningContentLabel}
              getDocumentComponents={() => getReferatDocument(getValues())}
            />
          </div>
          {ferdigstillDialogmote.isError && (
            <SkjemaInnsendingFeil error={ferdigstillDialogmote.error} />
          )}
          {endreReferat.isError && (
            <SkjemaInnsendingFeil error={endreReferat.error} />
          )}
          {mellomlagreReferat.isError && (
            <SkjemaInnsendingFeil error={mellomlagreReferat.error} />
          )}
          {mellomlagreReferat.isSuccess && uendretSidenMellomlagring && (
            <LocalAlert status="success" size="small">
              <LocalAlert.Header>
                <LocalAlert.Title>
                  {savedReferatText(lastSavedTime.toDate())}
                </LocalAlert.Title>
              </LocalAlert.Header>
            </LocalAlert>
          )}
          <HStack gap="space-16" className="mt-8">
            <Button
              type="button"
              variant="secondary"
              loading={mellomlagreReferat.isPending}
              onClick={() => handleLagreClick(getValues())}
            >
              {texts.save}
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isSendingReferat()}
              onClick={() => debouncedAutoSave.cancel()}
            >
              {texts.send}
            </Button>
            <Button
              as={RouterLink}
              type="button"
              variant="tertiary"
              to={moteoversiktRoutePath}
            >
              {texts.abort}
            </Button>
          </HStack>
        </form>
      </FormProvider>
      {referatTilBekreftelse && (
        <BekreftSendReferatModal
          dialogmote={dialogmote}
          behandlerMottarReferat={referatTilBekreftelse.behandlerMottarReferat}
          isPending={isSendingReferat()}
          onBekreft={bekreftSendReferat}
          onAvbryt={avbrytBekreftModal}
          onClose={lukkBekreftModal}
        />
      )}
    </Box>
  );
}
