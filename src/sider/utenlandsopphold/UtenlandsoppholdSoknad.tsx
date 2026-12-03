import { useRef, useState } from "react";
import {
  ExclamationmarkTriangleIcon,
  InformationSquareIcon,
} from "@navikt/aksel-icons";
import dayjs from "dayjs";
import { FormProvider, useForm } from "react-hook-form";
import {
  BodyShort,
  Box,
  Button,
  Heading,
  HStack,
  InfoCard,
  InlineMessage,
  Loader,
  LocalAlert,
  Radio,
  RadioGroup,
  VStack,
} from "@navikt/ds-react";
import { DelvisInnvilgelsePeriodeDatepicker } from "@/sider/utenlandsopphold/DelvisInnvilgelsePeriodeDatepicker.tsx";
import {
  useHenleggelseMutation,
  useUtenlandsoppholdSoknanderQuery,
  useVedtakMutation,
} from "@/data/utenlandsopphold/utenlandsoppholdQueryHooks";
import { useSykepengesoknaderQuery } from "@/data/sykepengesoknad/sykepengesoknadQueryHooks";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  formatNumericDate,
  formatNumericDateRange,
} from "@/utils/datoUtils.ts";
import { Forhandsvisning } from "@/components/Forhandsvisning";
import Oppsummeringsvisning from "@/sider/sykepengsoknader/soknad-felles-oppsummering/Oppsummeringsvisning";
import { ForhandsvisningModal } from "@/components/ForhandsvisningModal";
import { useUtenlandsoppholdSoknadDocument } from "@/hooks/utenlandsopphold/useUtenlandsoppholdSoknadDocument";
import { useNotification } from "@/context/notification/NotificationContext.tsx";
import { utenlandsoppholdPath } from "@/AppRouter.tsx";
import {
  beregnAvslattePerioder,
  Periode,
  SoknadStatusDTO,
  Utfall,
} from "@/data/utenlandsopphold/utenlandsoppholdTypes.ts";
import { DEFAULT_HENLEGGELSE_BEGRUNNELSE } from "@/data/utenlandsopphold/utenlandsoppholdDocumentTexts.ts";
import { Maksdato, useMaksdatoQuery } from "@/data/maksdato/useMaksdatoQuery";
import { useOppfolgingstilfellePersonQuery } from "@/data/oppfolgingstilfelle/person/oppfolgingstilfellePersonQueryHooks";
import { harPerioderUtenforOppfolgingstilfelle } from "@/data/oppfolgingstilfelle/person/types/OppfolgingstilfellePersonDTO";

import { Draft, useDeleteDraft } from "@/hooks/useDraftQuery";
import { type DraftHandle } from "@/hooks/useAutoSaveDraft";
import { DraftTextarea } from "@/components/DraftTextarea";
import { PeriodeOgAntallDagerTekst } from "./PeriodeOgAntallDagerTekst";
import { IkkeAktuellModal } from "./IkkeAktuellModal";
import { OpptellingInfoboks } from "./OpptellingInfoboks";
import { ikkeAktuellArsakTexts } from "./ikkeAktuellTexts";

const draftCategoryByUtfall = {
  INNVILGET: Draft.UTENLANDSOPPHOLD_INNVILGET,
  DELVIS_INNVILGET: Draft.UTENLANDSOPPHOLD_DELVIS_INNVILGET,
  AVSLAG: Draft.UTENLANDSOPPHOLD_AVSLAG,
  HENLAGT: Draft.UTENLANDSOPPHOLD_HENLEGGELSE,
};

const texts = {
  pending: "Henter søknader...",
  error: "Noe gikk galt ved henting av søknader. Vennligst prøv igjen senere.",
  didNotFindSoknad: "Fant ikke søknaden",
  headerSoknadInnhold: "Søknadens innhold",
  errorHenteInnholdISoknad:
    "Noe gikk galt med å hente innholdet i søknaden. Venligst prøv igjen senere.",
  labelSoknadInnsendtTidspunkt: "Søknaden ble innsendt",
  labelSoktPeriodeSingular: "Perioden det er søkt om",
  labelSoktePerioderPlural: "Periodene det er søkt om",
  perioderUtenforTilfelleWarning:
    "En eller flere av periodene det er søkt om ligger utenfor sykmeldingsperioden.",
  radioButtons: {
    innvilgelse: "Innvilget: Godkjenn hele perioden",
    delvisInnvilgelse: "Delvis innvilget: Godkjenn deler av perioden",
    avslag: "Avslag: Avslå hele perioden",
    henleggelse: "Henleggelse: Søknaden er henlagt",
    henleggelseDescription:
      "Brukes når det er avklart med sykmeldt at søknaden ikke skal behandles",
  },
  buttons: {
    sendButton: "Se brev og send",
    confirmButton: "Bekreft og send",
    previewContentLabel: "Forhåndsvisning",
    backButton: "Tilbake",
    ikkeAktuell: "Ikke aktuell",
  },
  ingenAvslattePerioderWarning:
    "Du har valgt å innvilge alle perioder. Velg 'Innvilgelse' som utfall i stedet for 'Delvis innvilgelse'",
  vedtakFattetNotification:
    "Vedtaket om utenlandsopphold utenfor EU/EØS er fattet og sendt til bruker. Dokumentet er journalført i Gosys.",
  alertBehandlet: "Denne søknaden er allerede behandlet av",
  alertIkkeAktuell: "Denne søknaden er satt til ikke aktuell av",
  missingUtfall: "Du må velge et utfall for å fatte vedtaket",
  ikkeUtbetaltTitle: "Sykepenger er ikke utbetalt",
  ikkeUtbetaltBody:
    "Ved innvilgelse eller delvis innvilgelse blir vedtaket sendt med et forbehold om at vedtaket kun gjelder dersom sykmeldt får innvilget sykepenger. Åpne forhåndsvisningen av vedtaket for å se forbeholdet.",
  begrunnelse: {
    label: "Begrunnelse (obligatorisk)",
    labelValgfri: "Begrunnelse (valgfritt)",
    description:
      "Begrunnelsen blir en del av en større brevmal. Åpne forhåndsvisning for å se hele vedtaket.",
    descriptionHenleggelse:
      "Begrunnelsen blir en del av en større brevmal. Åpne forhåndsvisning for å se hele henleggelsen.",
    missing: "Vennligst angi begrunnelse",
  },
};

const begrunnelseMaxLength = 5000;

function erSykepengerUtbetalt(
  maksDato: Maksdato | null | undefined,
  oppfolgingstilfelleStart: Date | null | undefined,
): boolean {
  if (!maksDato) {
    return false;
  }
  if (!oppfolgingstilfelleStart) {
    return false;
  }
  return dayjs(maksDato.utbetalt_tom).isAfter(
    dayjs(oppfolgingstilfelleStart),
    "day",
  );
}

interface InnvilgetPeriode {
  fom?: Date;
  tom?: Date;
}

interface SkjemaValues {
  utfall: Utfall;
  innvilgedePerioder: InnvilgetPeriode[];
  begrunnelse: string;
}

/**
 * Et felt som bare består av mellomrom regnes ikke som utfylt.
 */
function feltHarTekst(verdi: string): boolean {
  return verdi.trim().length > 0;
}

/**
 * Begrunnelse er valgfri ved innvilgelse og påkrevd ved de øvrige utfallene.
 */
function validerBegrunnelse(
  begrunnelse: string,
  erValgfri: boolean,
): true | string {
  return erValgfri || feltHarTekst(begrunnelse)
    ? true
    : texts.begrunnelse.missing;
}

interface Props {
  draftDebouncedMs?: number;
}

/** Displays and processes one utenlandsopphold application. */
export function UtenlandsoppholdSoknad({ draftDebouncedMs = 750 }: Props) {
  const {
    data: utenlandsoppholdSoknader,
    isPending: isLoadingUtenlandsoppholdSoknader,
    isError: isErrorUtenlandsoppholdSoknader,
  } = useUtenlandsoppholdSoknanderQuery();
  const {
    data: sykepengeSoknaderFlex,
    isLoading: isLoadingSykepengesoknaderFlex,
  } = useSykepengesoknaderQuery();
  const getMaksdato = useMaksdatoQuery();
  const { latestOppfolgingstilfelle } = useOppfolgingstilfellePersonQuery();
  const oppfolgingstilfelleStart = latestOppfolgingstilfelle?.start;

  const { mutate: mutateVedtak, isPending: vedtakIsPending } =
    useVedtakMutation();
  const { mutate: mutateHenleggelse, isPending: henleggelseIsPending } =
    useHenleggelseMutation();
  const mutateIsPending = vedtakIsPending || henleggelseIsPending;
  const {
    getInnvilgetDocument,
    getAvslagDocument,
    getDelvisInnvilgetDocument,
    getHenleggelseDocument,
  } = useUtenlandsoppholdSoknadDocument();

  const formMethods = useForm<SkjemaValues>({
    defaultValues: { innvilgedePerioder: [] },
  });
  const {
    register,
    handleSubmit,
    setValue,
    clearErrors,
    watch,
    formState: { errors },
  } = formMethods;

  const navigate = useNavigate();
  const { setNotification } = useNotification();
  const valgtUtfall = watch("utfall");
  const valgteInnvilgedePerioder = watch("innvilgedePerioder");
  const begrunnelse = watch("begrunnelse");
  const [visSendForhandsvisning, setVisSendForhandsvisning] = useState(false);
  const [visIkkeAktuellModal, setVisIkkeAktuellModal] = useState(false);
  const draftRef = useRef<DraftHandle>(null);

  const erBegrunnelseValgfri = valgtUtfall === "INNVILGET";

  const deleteInnvilgetDraft = useDeleteDraft(Draft.UTENLANDSOPPHOLD_INNVILGET);
  const deleteDelvisInnvilgetDraft = useDeleteDraft(
    Draft.UTENLANDSOPPHOLD_DELVIS_INNVILGET,
  );
  const deleteAvslagDraft = useDeleteDraft(Draft.UTENLANDSOPPHOLD_AVSLAG);
  const deleteHenleggelseDraft = useDeleteDraft(
    Draft.UTENLANDSOPPHOLD_HENLEGGELSE,
  );

  function handleUtfallChange(utfall: Utfall) {
    setValue(
      "begrunnelse",
      utfall === "HENLAGT" ? DEFAULT_HENLEGGELSE_BEGRUNNELSE : "",
    );
    if (utfall === "INNVILGET") {
      setValue(
        "innvilgedePerioder",
        soktePerioder.map((periode) => ({
          fom: periode.fom,
          tom: periode.tom,
        })),
      );
      clearErrors("begrunnelse");
    } else {
      // Resetter innvilgede perioder for DELVIS_INNVILGET, AVSLAG eller HENLAGT
      setValue("innvilgedePerioder", []);
    }
    clearErrors("innvilgedePerioder");
  }

  function submit(soknadId: string, values: SkjemaValues) {
    const { utfall, innvilgedePerioder, begrunnelse } = values;
    const submittedDraft = draftRef.current;
    const perioder = innvilgedePerioder
      .filter((periode) => periode.fom && periode.tom)
      .map((periode) => ({
        fom: dayjs(periode.fom).format("YYYY-MM-DD"),
        tom: dayjs(periode.tom).format("YYYY-MM-DD"),
      }));

    function onSuccess() {
      setNotification({
        message: texts.vedtakFattetNotification,
        alertStatus: "success",
      });
      void submittedDraft?.clearDraft();
      const deleteDraftByUtfall = {
        INNVILGET: deleteInnvilgetDraft,
        DELVIS_INNVILGET: deleteDelvisInnvilgetDraft,
        AVSLAG: deleteAvslagDraft,
        HENLAGT: deleteHenleggelseDraft,
      };
      for (const [draftUtfall, deleteDraft] of Object.entries(
        deleteDraftByUtfall,
      )) {
        if (draftUtfall !== utfall) {
          deleteDraft.mutate(undefined);
        }
      }
      navigate(`${utenlandsoppholdPath}`);
    }

    if (utfall === "HENLAGT") {
      mutateHenleggelse(
        {
          soknadIdPathParam: soknadId,
          henleggelse: {
            document: vedtakDocument,
            begrunnelse,
          },
        },
        { onSuccess },
      );
      return;
    }

    mutateVedtak(
      {
        soknadIdPathParam: soknadId,
        vedtak: {
          utfall,
          innvilgedePerioder: perioder,
          document: vedtakDocument,
          begrunnelse: feltHarTekst(begrunnelse) ? begrunnelse : null,
        },
      },
      { onSuccess },
    );
  }

  const { utenlandsoppholdSoknadId } = useParams<{
    utenlandsoppholdSoknadId: string;
  }>();

  const utenlandsoppholdSoknad = utenlandsoppholdSoknader?.soknader.find(
    (soknad) =>
      soknad.soknadId === utenlandsoppholdSoknadId ||
      soknad.eksternId === utenlandsoppholdSoknadId,
  );

  if (!utenlandsoppholdSoknad) {
    return (
      <Box background="default" padding="space-16" className="flex flex-col">
        {isLoadingUtenlandsoppholdSoknader ? (
          <Loader size="xlarge" title={texts.pending} />
        ) : isErrorUtenlandsoppholdSoknader ? (
          <LocalAlert status="error" size="small">
            <LocalAlert.Header>
              <LocalAlert.Title>{texts.error}</LocalAlert.Title>
            </LocalAlert.Header>
          </LocalAlert>
        ) : (
          <BodyShort>{texts.didNotFindSoknad}</BodyShort>
        )}
      </Box>
    );
  }

  const sykepengesoknadFlex = sykepengeSoknaderFlex.find(
    (soknad) => soknad.id === utenlandsoppholdSoknad.eksternId,
  );

  const soknadBehandlet =
    utenlandsoppholdSoknad.status !== SoknadStatusDTO.MOTTATT;
  const soktePerioder = utenlandsoppholdSoknad.soktePerioder;
  const labelSoktePerioder =
    soktePerioder.length > 1
      ? texts.labelSoktePerioderPlural
      : texts.labelSoktPeriodeSingular;
  const harPerioderUtenforTilfelle = harPerioderUtenforOppfolgingstilfelle(
    soktePerioder,
    latestOppfolgingstilfelle,
  );
  const avslattePerioder =
    valgtUtfall === "DELVIS_INNVILGET"
      ? beregnAvslattePerioder(soktePerioder, valgteInnvilgedePerioder)
      : valgtUtfall === "AVSLAG"
        ? soktePerioder
        : [];

  // Ettersom man kan være i en tilstand der man har valgt fom, men ikke tom, i DELVIS_INNVILGET
  // må vi filtrere ut undefined-verdier i overgangen fra InnvilgetPeriode-typen til Periode-typen
  const gyldigeInnvilgedePerioder: Periode[] = valgteInnvilgedePerioder.filter(
    (periode): periode is Periode => !!periode.fom && !!periode.tom,
  );
  const isSykepengerUtbetalt = erSykepengerUtbetalt(
    getMaksdato.data?.maxDate,
    oppfolgingstilfelleStart,
  );

  const vedtakDocument = (() => {
    switch (valgtUtfall) {
      case "INNVILGET":
      default:
        return getInnvilgetDocument({
          soknadDato: utenlandsoppholdSoknad.innsendtTidspunkt,
          innvilgedePerioder: gyldigeInnvilgedePerioder,
          medForbeholdOvrigeVilkar: !isSykepengerUtbetalt,
          begrunnelse: begrunnelse ?? "",
        });
      case "DELVIS_INNVILGET":
        return getDelvisInnvilgetDocument({
          soknadDato: utenlandsoppholdSoknad.innsendtTidspunkt,
          innvilgedePerioder: gyldigeInnvilgedePerioder,
          avslattePerioder: avslattePerioder,
          begrunnelse: begrunnelse ?? "",
          medForbeholdOvrigeVilkar: !isSykepengerUtbetalt,
        });
      case "AVSLAG":
        return getAvslagDocument({
          soknadDato: utenlandsoppholdSoknad.innsendtTidspunkt,
          avslattePerioder: avslattePerioder,
          begrunnelse: begrunnelse ?? "",
        });
      case "HENLAGT":
        return getHenleggelseDocument({
          soknadDato: utenlandsoppholdSoknad.innsendtTidspunkt,
          soktePerioder: soktePerioder,
          begrunnelse: begrunnelse ?? "",
        });
    }
  })();

  return (
    <Box background="default" padding="space-16" className="flex flex-col">
      <VStack gap="space-20">
        {harPerioderUtenforTilfelle && (
          <InfoCard data-color="warning" size="small">
            <InfoCard.Message
              icon={<ExclamationmarkTriangleIcon aria-hidden />}
            >
              {texts.perioderUtenforTilfelleWarning}
            </InfoCard.Message>
          </InfoCard>
        )}

        {/* Nokkelinfo i soknaden */}
        <VStack gap="space-8">
          <HStack gap="space-8">
            <BodyShort weight="semibold">
              {texts.labelSoknadInnsendtTidspunkt}:
            </BodyShort>

            <BodyShort>
              {formatNumericDate(utenlandsoppholdSoknad.innsendtTidspunkt)}
            </BodyShort>
          </HStack>

          <Box>
            <BodyShort weight="semibold">{labelSoktePerioder}:</BodyShort>

            {utenlandsoppholdSoknad.soktePerioder.map((periode, index) => (
              <BodyShort key={index} size="small">
                <PeriodeOgAntallDagerTekst periode={periode} />
              </BodyShort>
            ))}
          </Box>

          {utenlandsoppholdSoknad.infoTilBehandling && (
            <OpptellingInfoboks
              infoTilBehandling={utenlandsoppholdSoknad.infoTilBehandling}
            />
          )}
        </VStack>

        {/* Visning av soknaden */}
        <Box
          borderWidth="1"
          borderColor="neutral-strong"
          borderRadius="12"
          paddingInline="space-20"
          paddingBlock="space-16"
        >
          <Heading size="small" spacing>
            {texts.headerSoknadInnhold}
          </Heading>

          {isLoadingSykepengesoknaderFlex ? (
            <Loader size="medium" title={texts.pending} />
          ) : sykepengesoknadFlex ? (
            <Oppsummeringsvisning soknad={sykepengesoknadFlex} />
          ) : (
            <LocalAlert status="error" size="small">
              <LocalAlert.Header>
                <LocalAlert.Title>
                  {texts.errorHenteInnholdISoknad}
                </LocalAlert.Title>
              </LocalAlert.Header>
            </LocalAlert>
          )}
        </Box>

        {/* Soknaden er behandlet */}
        {soknadBehandlet && (
          <>
            {utenlandsoppholdSoknad.behandling?.utfall === "IKKE_AKTUELL" ? (
              <InfoCard data-color="info" size="small" className="w-fit">
                <InfoCard.Message icon={<InformationSquareIcon aria-hidden />}>
                  {texts.alertIkkeAktuell}{" "}
                  {utenlandsoppholdSoknad.behandling.behandletAv}{" "}
                  {formatNumericDate(
                    utenlandsoppholdSoknad.behandling.behandletTidspunkt,
                  )}
                  {" – "}
                  {
                    ikkeAktuellArsakTexts[
                      utenlandsoppholdSoknad.behandling.ikkeAktuellArsak
                    ]
                  }
                </InfoCard.Message>
              </InfoCard>
            ) : (
              <InfoCard data-color="info" size="small" className="w-fit">
                <InfoCard.Message icon={<InformationSquareIcon aria-hidden />}>
                  {texts.alertBehandlet}{" "}
                  {utenlandsoppholdSoknad.behandling?.behandletAv}{" "}
                  {formatNumericDate(
                    utenlandsoppholdSoknad.behandling?.behandletTidspunkt,
                  )}
                </InfoCard.Message>
              </InfoCard>
            )}
            <Button
              className="w-fit"
              as={Link}
              to={`/sykefravaer/utenlandsopphold`}
              variant="primary"
            >
              {texts.buttons.backButton}
            </Button>
          </>
        )}

        {/* Behandling av soknaden */}
        {!soknadBehandlet && (
          <FormProvider {...formMethods}>
            <form
              onSubmit={handleSubmit(() => setVisSendForhandsvisning(true))}
              className="flex flex-col gap-8"
            >
              {!isSykepengerUtbetalt && (
                <InfoCard data-color="warning" size="small">
                  <InfoCard.Header
                    icon={<ExclamationmarkTriangleIcon aria-hidden />}
                  >
                    <InfoCard.Title>{texts.ikkeUtbetaltTitle}</InfoCard.Title>
                  </InfoCard.Header>
                  <InfoCard.Content>{texts.ikkeUtbetaltBody}</InfoCard.Content>
                </InfoCard>
              )}
              <RadioGroup
                legend="Velg utfall"
                name="utfall"
                size="small"
                error={errors.utfall && texts.missingUtfall}
                onChange={handleUtfallChange}
              >
                <Radio
                  value={"INNVILGET"}
                  {...register("utfall", { required: true })}
                >
                  {texts.radioButtons.innvilgelse}
                </Radio>
                <Radio
                  value={"DELVIS_INNVILGET"}
                  {...register("utfall", { required: true })}
                >
                  {texts.radioButtons.delvisInnvilgelse}
                </Radio>
                <Radio
                  value={"AVSLAG"}
                  {...register("utfall", { required: true })}
                >
                  {texts.radioButtons.avslag}
                </Radio>
                <Radio
                  value={"HENLAGT"}
                  description={texts.radioButtons.henleggelseDescription}
                  {...register("utfall", { required: true })}
                >
                  {texts.radioButtons.henleggelse}
                </Radio>
              </RadioGroup>

              {valgtUtfall === "DELVIS_INNVILGET" && (
                <Box className="flex flex-col gap-4">
                  <BodyShort size="small" weight="semibold">
                    Velg perioden som skal godkjennes
                  </BodyShort>
                  <Box className="flex flex-row gap-20">
                    <DelvisInnvilgelsePeriodeDatepicker
                      soktePerioder={soktePerioder}
                    />
                    {valgteInnvilgedePerioder.every(
                      (periode) => periode.tom,
                    ) && (
                      <div>
                        <BodyShort size="small" weight="semibold">
                          Periodene som avslås:
                        </BodyShort>
                        {avslattePerioder.map((periode, index) => (
                          <BodyShort key={index} size="small">
                            {formatNumericDateRange(periode.fom, periode.tom)}
                          </BodyShort>
                        ))}
                      </div>
                    )}
                  </Box>
                  {avslattePerioder.length === 0 && (
                    <InlineMessage status="warning" size="small">
                      {texts.ingenAvslattePerioderWarning}
                    </InlineMessage>
                  )}
                </Box>
              )}

              {valgtUtfall && (
                <DraftTextarea
                  {...register("begrunnelse", {
                    maxLength: begrunnelseMaxLength,
                    validate: (begrunnelse) =>
                      validerBegrunnelse(begrunnelse, erBegrunnelseValgfri),
                  })}
                  draftCategory={draftCategoryByUtfall[valgtUtfall]}
                  draftDebounceMs={draftDebouncedMs}
                  draftRef={draftRef}
                  onDraftLoaded={(text) => setValue("begrunnelse", text)}
                  value={begrunnelse}
                  label={
                    erBegrunnelseValgfri
                      ? texts.begrunnelse.labelValgfri
                      : texts.begrunnelse.label
                  }
                  description={
                    valgtUtfall === "HENLAGT"
                      ? texts.begrunnelse.descriptionHenleggelse
                      : texts.begrunnelse.description
                  }
                  error={errors.begrunnelse?.message}
                  size="small"
                  minRows={6}
                  maxLength={begrunnelseMaxLength}
                />
              )}
              <div className="flex flex-row gap-4">
                <Button
                  variant="primary"
                  type="submit"
                  disabled={
                    valgtUtfall === "DELVIS_INNVILGET" &&
                    avslattePerioder.length === 0
                  }
                >
                  {texts.buttons.sendButton}
                </Button>
                <Forhandsvisning
                  contentLabel={texts.buttons.previewContentLabel}
                  getDocumentComponents={() => vedtakDocument}
                />
                <Button
                  as={Link}
                  to={`/sykefravaer/utenlandsopphold`}
                  variant="tertiary"
                >
                  {texts.buttons.backButton}
                </Button>
                <Button
                  variant="secondary"
                  type="button"
                  className="ml-auto"
                  onClick={() => setVisIkkeAktuellModal(true)}
                >
                  {texts.buttons.ikkeAktuell}
                </Button>
              </div>

              <ForhandsvisningModal
                contentLabel={texts.buttons.previewContentLabel}
                isOpen={visSendForhandsvisning}
                handleClose={() => setVisSendForhandsvisning(false)}
                getDocumentComponents={() => vedtakDocument}
                action={{
                  text: texts.buttons.confirmButton,
                  onClick: handleSubmit((values) =>
                    submit(utenlandsoppholdSoknad.soknadId, values),
                  ),
                  loading: mutateIsPending,
                }}
              />
            </form>
            <IkkeAktuellModal
              isOpen={visIkkeAktuellModal}
              setModalOpen={setVisIkkeAktuellModal}
              soknadId={utenlandsoppholdSoknad.soknadId}
            />
          </FormProvider>
        )}
      </VStack>
    </Box>
  );
}
