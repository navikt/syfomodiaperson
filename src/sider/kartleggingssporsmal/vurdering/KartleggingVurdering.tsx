import {
  BodyLong,
  BodyShort,
  Box,
  Button,
  Heading,
  LocalAlert,
} from "@navikt/ds-react";
import {
  isFerdigbehandlet,
  KandidatStatus,
  KartleggingssporsmalKandidatResponseDTO,
} from "@/data/kartleggingssporsmal/kartleggingssporsmalTypes.ts";
import { VurderingAlternativ } from "@/sider/kartleggingssporsmal/types.ts";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil.tsx";
import { useRef, useState } from "react";
import { FerdigbehandletInfoCard } from "@/sider/kartleggingssporsmal/ferdigbehandletInfoCard/FerdigbehandletInfoCard.tsx";
import { finnNaisUrlIntern } from "@/utils/miljoUtil.ts";
import { EksternLenke } from "@/components/EksternLenke.tsx";
import { Events, trackEvent, trackLinkKlikket } from "@/utils/umami.ts";
import { KARTLEGGINGSSPORSMAL_UMAMI_KONTEKST } from "@/sider/kartleggingssporsmal/umamiKontekst.ts";
import { KartleggingInfo } from "@/sider/kartleggingssporsmal/info/KartleggingInfo.tsx";
import { useKartleggingssporsmalVurderSvar } from "@/data/kartleggingssporsmal/kartleggingssporsmalQueryHooks.ts";
import { Draft } from "@/hooks/useDraftQuery";
import { type DraftHandle } from "@/hooks/useAutoSaveDraft";
import { DraftTextarea } from "@/components/DraftTextarea";
import { RadioCard, RadioCardGroup } from "@navikt/ds-react/PREVIEW";

const VURDERING_MAX_LENGTH = 200;
const LINK_14A = `https://veilarbpersonflate${finnNaisUrlIntern()}/vedtaksstotte`;

export const RISIKO_FOR_LANGTIDSFRAVAR =
  "Jeg vurderer at den sykmeldte har risiko for langtidsfravær og behov for tidlig oppfølging";
export const IKKE_RISIKO_FOR_LANGTIDSFRAVAR =
  "Jeg vurderer at den sykmeldte ikke har behov for tidlig oppfølging";

const texts = {
  heading: "Vurdering",
  radioLegend: "Velg alternativet som passer",
  intro:
    "Her skal du vurdere om den sykmeldte har risiko for langtidsfravær og behov for tidlig oppfølging. Ta utgangspunkt i veiledningen på høyre side når du vurderer saken.",
  textLegend: "Begrunnelse (valgfritt)",
  textDescription:
    "Brukes kun for å dokumentere vurderingen internt og blir ikke synlig for den sykmeldte. Den sykmeldte kan alltid be om innsyn i egen sak.",
  radioOptions: {
    risikoDescription: "Velg denne der du har satt i gang videre oppfølging.",
    ikkeRisikoDescription:
      "Velg denne der det ikke er risiko, eller der det er risiko, men ikke behov for oppfølging fra Nav på nåværende tidspunkt.",
  },
  button: "Lagre vurdering, fjern oppgaven",
  vurderingLagret: "Vurderingen er lagret",
  vurderingIkkeValgtError: "Du må velge et alternativ",
  begrunnelseForLangError: `Begrunnelse kan ikke være lengre enn ${VURDERING_MAX_LENGTH} tegn`,
  vurdertRisikoForLangtidsfravar:
    "Det er vurdert risiko for langtidsfravær. Da kan det være aktuelt å gjøre en § 14a-vurdering i ",
  lenkeTilModiaAO: "vedtaksstøtteløsningen i Modia Arbeidsrettet oppfølging.",
};

interface Props {
  nyesteKandidat: KartleggingssporsmalKandidatResponseDTO;
}

/** Records a vurdering of kartleggingssporsmal answers. */
export function KartleggingVurdering({ nyesteKandidat }: Props) {
  const vurderSvar = useKartleggingssporsmalVurderSvar();
  const [isSuccessAlertDismissed, setIsSuccessAlertDismissed] = useState(false);
  const draftRef = useRef<DraftHandle>(null);

  const [vurdering, setVurdering] = useState<{
    vurderingAlternativ: VurderingAlternativ | null;
    vurderingFritekst: string | null;
  }>({
    vurderingAlternativ: nyesteKandidat.vurdering?.vurderingAlternativ ?? null,
    vurderingFritekst: nyesteKandidat.vurdering?.vurderingFritekst ?? null,
  });

  const [vurderingError, setVurderingError] = useState<{
    vurderingAlternativError: string | null;
    vurderingFritekstError: string | null;
  }>({
    vurderingAlternativError: null,
    vurderingFritekstError: null,
  });

  const isVurdertRisikoForLangtidsfravar =
    nyesteKandidat.vurdering?.vurderingAlternativ ===
    "RISIKO_FOR_LANGTIDSFRAVAR";

  function handleVurderingAlternativChange(valgt: VurderingAlternativ) {
    trackEvent({
      name: Events.RADIO_VALG_ENDRET,
      properties: {
        valgtAlternativ: valgt,
        forrigeAlternativ: vurdering.vurderingAlternativ ?? undefined,
        antallAlternativer: 2,
        kontekst: KARTLEGGINGSSPORSMAL_UMAMI_KONTEKST,
      },
    });
    setVurdering((vurderingParam) => ({
      ...vurderingParam,
      vurderingAlternativ: valgt,
    }));
  }

  return (
    <Box background="default" className="flex flex-col p-6 gap-4 mb-2">
      <Heading size={"medium"}>{texts.heading}</Heading>
      <BodyShort size="small">{texts.intro}</BodyShort>
      <KartleggingInfo />

      {!isFerdigbehandlet(nyesteKandidat) && (
        <>
          <RadioCardGroup
            legend={texts.radioLegend}
            className="mt-4"
            size="small"
            value={vurdering.vurderingAlternativ}
            readOnly={nyesteKandidat.status === KandidatStatus.FERDIGBEHANDLET}
            error={vurderingError.vurderingAlternativError}
            onChange={handleVurderingAlternativChange}
          >
            <RadioCard
              value="RISIKO_FOR_LANGTIDSFRAVAR"
              description={texts.radioOptions.risikoDescription}
            >
              {RISIKO_FOR_LANGTIDSFRAVAR}
            </RadioCard>
            <RadioCard
              value="IKKE_RISIKO_FOR_LANGTIDSFRAVAR"
              description={texts.radioOptions.ikkeRisikoDescription}
            >
              {IKKE_RISIKO_FOR_LANGTIDSFRAVAR}
            </RadioCard>
          </RadioCardGroup>
          <DraftTextarea
            draftCategory={Draft.KARTLEGGINGSSPORSMAL_VURDERING}
            draftRef={draftRef}
            onDraftLoaded={(text) =>
              setVurdering((previous) => ({
                ...previous,
                vurderingFritekst:
                  nyesteKandidat.vurdering?.vurderingFritekst ?? text,
              }))
            }
            label={texts.textLegend}
            className="mt-4"
            size="small"
            description={texts.textDescription}
            value={vurdering.vurderingFritekst ?? ""}
            maxLength={VURDERING_MAX_LENGTH}
            readOnly={isFerdigbehandlet(nyesteKandidat)}
            error={vurderingError.vurderingFritekstError}
            onChange={(e) => {
              setVurdering((vurderingParam) => ({
                ...vurderingParam,
                vurderingFritekst: e.target.value,
              }));
            }}
          />

          {nyesteKandidat.status === KandidatStatus.SVAR_MOTTATT && (
            <div className={"flex flex-row gap-4 items-center mt-4"}>
              <Button
                variant="primary"
                className="w-fit"
                onClick={() => {
                  const draft = draftRef.current;
                  setVurderingError({
                    vurderingAlternativError: null,
                    vurderingFritekstError: null,
                  });

                  if (!vurdering.vurderingAlternativ) {
                    setVurderingError((vurderingErrorParam) => ({
                      ...vurderingErrorParam,
                      vurderingAlternativError: texts.vurderingIkkeValgtError,
                    }));
                    return;
                  }
                  if (
                    vurdering.vurderingFritekst &&
                    vurdering.vurderingFritekst.length > VURDERING_MAX_LENGTH
                  ) {
                    setVurderingError((vurderingErrorParam) => ({
                      ...vurderingErrorParam,
                      vurderingFritekstError: texts.begrunnelseForLangError,
                    }));
                    return;
                  }

                  trackEvent({
                    name: Events.KNAPP_KLIKKET,
                    properties: {
                      tekst: texts.button,
                      variant: "primary",
                      kontekst: KARTLEGGINGSSPORSMAL_UMAMI_KONTEKST,
                    },
                  });

                  vurderSvar.mutate(
                    {
                      kandidatUuid: nyesteKandidat.kandidatUuid,
                      vurderingAlternativ: vurdering.vurderingAlternativ,
                      vurderingFritekst:
                        vurdering.vurderingFritekst ?? undefined,
                    },
                    {
                      onSuccess: (_, { vurderingAlternativ }) => {
                        trackEvent({
                          name: Events.SKJEMA_SPORSMAL_BESVART,
                          properties: {
                            skjemanavn: texts.heading,
                            spørsmål: texts.radioLegend,
                            svar: vurderingAlternativ,
                            kontekst: KARTLEGGINGSSPORSMAL_UMAMI_KONTEKST,
                          },
                        });
                        void draft?.clearDraft();
                      },
                    },
                  );
                }}
                loading={vurderSvar.isPending}
              >
                {texts.button}
              </Button>
            </div>
          )}
        </>
      )}

      {vurderSvar.isError && <SkjemaInnsendingFeil error={vurderSvar.error} />}

      {vurderSvar.isSuccess && !isSuccessAlertDismissed && (
        <LocalAlert status="success" size="small">
          <LocalAlert.Header>
            <LocalAlert.Title>{texts.vurderingLagret}</LocalAlert.Title>
            <LocalAlert.CloseButton
              onClick={() => setIsSuccessAlertDismissed(true)}
            />
          </LocalAlert.Header>
        </LocalAlert>
      )}

      {isFerdigbehandlet(nyesteKandidat) && (
        <FerdigbehandletInfoCard kandidat={nyesteKandidat} />
      )}
      {isFerdigbehandlet(nyesteKandidat) &&
        isVurdertRisikoForLangtidsfravar && (
          <BodyLong size="small">
            {texts.vurdertRisikoForLangtidsfravar}
            <EksternLenke
              href={LINK_14A}
              onClick={() => trackLinkKlikket(texts.lenkeTilModiaAO, LINK_14A)}
            >
              {texts.lenkeTilModiaAO}
            </EksternLenke>
          </BodyLong>
        )}
    </Box>
  );
}
