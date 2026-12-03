import Sidetopp from "../../../components/side/Sidetopp";
import { formatNumericDate, isNotToday } from "@/utils/datoUtils";
import OppfolgingsplanerOversiktLPS from "../lps/OppfolgingsplanerOversiktLPS";
import { usePersonoppgaverQuery } from "@/data/personoppgave/personoppgaveQueryHooks";
import { toOppfolgingsplanLPSMedPersonoppgave } from "@/utils/oppfolgingsplanerUtils";
import { BodyShort, Box, Heading, VStack } from "@navikt/ds-react";
import * as Tredelt from "@/components/side/TredeltSide";
import OppfolgingsplanV2Item from "@/sider/oppfolgingsplan/oppfolgingsplaner/OppfolgingsplanV2Item";
import { Menypunkter } from "@/components/globalnavigasjon/GlobalNavigasjon";
import SideLaster from "@/components/side/SideLaster";
import Side from "@/components/side/Side";
import BeOmOppfolgingsplan from "@/sider/oppfolgingsplan/oppfolgingsplaner/BeOmOppfolgingsplan";
import { useLedereQuery } from "@/data/leder/ledereQueryHooks";
import AktiveOppfolgingsplaner from "@/sider/oppfolgingsplan/oppfolgingsplaner/AktiveOppfolgingsplaner";
import { aktiveNarmesteLedereForOppfolgingstilfelle } from "@/data/oppfolgingstilfelle/person/types/OppfolgingstilfellePersonDTO";
import LumiSurvey from "@/components/lumi/LumiSurvey";
import { oppfolgingsplanSurvey } from "@/components/lumi/oppfolgingsplanSurvey";
import { useOppfolgingsplaner } from "@/sider/oppfolgingsplan/hooks/useOppfolgingsplaner";
import { useOppfolgingstilfellePersonQuery } from "@/data/oppfolgingstilfelle/person/oppfolgingstilfellePersonQueryHooks.ts";
import { EksternLenke } from "@/components/EksternLenke.tsx";
import { useGetUnntaksvurderingerQuery } from "../hooks/unntaksvurderingerQueryHook";

const texts = {
  pageTitle: "Oppfølgingsplaner",
  titles: {
    tidligereOppfolgingsplaner: "Tidligere oppfølgingsplaner",
    unntakForOppfolgingsplan: "Unntak fra oppfølgingsplan",
    lpsOppfolgingsplaner: "Oppfølgingsplaner med bistandsbehov",
  },
  unntak: {
    heading: "Ikke aktuelt med oppfølgingsplan nå",
    body: "Arbeidsgiver har bekreftet at oppfølgingsplan ikke er nødvendig slik situasjonen er nå.",
    registered: "Registrert",
    reportedBy: "Meldt inn av",
  },
  alertMessages: {
    ingenTidligereOppfolgingsplaner: "Det er ingen tidligere oppfølgingsplaner",
    ingenUnntak: "Det er ingen registrerte unntak fra oppfølgingsplan",
    noLPSOppfolgingsplaner: "Det er ingen oppfølgingsplaner med bistandsbehov",
  },
  nyttigeLenker: {
    heading: "Nyttige lenker",
    arbeidsgiverLenkeTekst: "Slik ser oppfølgingsplanen ut for arbeidsgiver",
    arbeidstakerLenkeTekst: "Slik ser oppfølgingsplanen ut for den sykmeldte",
  },
};

const demoArbeidsgiverUrl =
  "https://demo.ekstern.dev.nav.no/syk/oppfolgingsplan/123";
const demoArbeidstakerUrl =
  "https://demo.ekstern.dev.nav.no/syk/oppfolgingsplan/sykmeldt";

/** Displays active and historical follow-up plans and registered exceptions. */
export default function OppfolgingsplanerOversikt() {
  const { latestOppfolgingstilfelle, hasActiveOppfolgingstilfelle } =
    useOppfolgingstilfellePersonQuery();
  const {
    aktivePlanerV2: aktiveOppfolgingsplanerV2,
    inaktivePlanerV2: inaktiveOppfolgingsplanerV2,
    lpsPlaner,
    isLoading: isLoadingOppfolgingsplaner,
    isError: isErrorOppfolgingsplaner,
  } = useOppfolgingsplaner();
  const {
    data: unntaksvurderinger,
    isLoading: isLoadingUnntaksvurderinger,
    isError: isErrorUnntaksvurderinger,
  } = useGetUnntaksvurderingerQuery();
  const currentOppfolgingstilfelle = hasActiveOppfolgingstilfelle
    ? latestOppfolgingstilfelle
    : undefined;
  const { currentLedere } = useLedereQuery();

  const getPersonOppgaverQuery = usePersonoppgaverQuery();
  const oppfolgingsplanerLPSMedPersonOppgave = lpsPlaner.map(
    (oppfolgingsplanLPS) =>
      toOppfolgingsplanLPSMedPersonoppgave(
        oppfolgingsplanLPS,
        getPersonOppgaverQuery.data ?? [],
      ),
  );

  const oppfolgingsplanerLPSProcessed = oppfolgingsplanerLPSMedPersonOppgave
    .filter((oppfolgingsplanLPS) => {
      if (oppfolgingsplanLPS.personoppgave) {
        return oppfolgingsplanLPS.personoppgave.behandletTidspunkt;
      } else {
        return isNotToday(oppfolgingsplanLPS.opprettet);
      }
    })
    .sort((a, b) => {
      return new Date(b.opprettet).getTime() - new Date(a.opprettet).getTime();
    });

  const hasTidligereOppfolgingsplaner =
    oppfolgingsplanerLPSProcessed.length !== 0 ||
    inaktiveOppfolgingsplanerV2.length !== 0;

  const activeNarmesteLedere = !!currentOppfolgingstilfelle
    ? aktiveNarmesteLedereForOppfolgingstilfelle(
        currentLedere,
        currentOppfolgingstilfelle,
      )
    : [];
  const isBeOmOppfolgingsplanVisible =
    !!currentOppfolgingstilfelle && activeNarmesteLedere.length > 0;

  const lumiSurvey =
    aktiveOppfolgingsplanerV2.length > 0 ? (
      <LumiSurvey
        surveyId="modia-ny-oppfolgingsplan"
        survey={oppfolgingsplanSurvey}
      />
    ) : null;

  return (
    <Side
      tittel="Oppfølgingsplaner"
      aktivtMenypunkt={Menypunkter.OPPFOELGINGSPLANER}
      lumi={lumiSurvey}
    >
      <SideLaster
        isLoading={isLoadingOppfolgingsplaner || isLoadingUnntaksvurderinger}
        isError={isErrorOppfolgingsplaner || isErrorUnntaksvurderinger}
      >
        <Sidetopp tittel={texts.pageTitle} />

        <Tredelt.Container className="-xl:flex-col-reverse">
          <Tredelt.FirstColumn className="-xl:mb-2">
            <AktiveOppfolgingsplaner
              aktivePlanerV2={aktiveOppfolgingsplanerV2}
              oppfolgingsplanerLPSMedPersonoppgave={
                oppfolgingsplanerLPSMedPersonOppgave
              }
            />

            <div className={"mb-8"}>
              <Heading spacing level="2" size="medium">
                {texts.titles.tidligereOppfolgingsplaner}
              </Heading>

              {hasTidligereOppfolgingsplaner ? (
                <>
                  {oppfolgingsplanerLPSProcessed.map((planLPS, index) => {
                    return (
                      <OppfolgingsplanerOversiktLPS
                        key={index}
                        oppfolgingsplanLPSBistandsbehov={planLPS}
                      />
                    );
                  })}
                  {inaktiveOppfolgingsplanerV2.map((plan, index) => (
                    <OppfolgingsplanV2Item key={index} oppfolgingsplan={plan} />
                  ))}
                </>
              ) : (
                <Box background="default" className="p-4">
                  <BodyShort>
                    {texts.alertMessages.ingenTidligereOppfolgingsplaner}
                  </BodyShort>
                </Box>
              )}
            </div>

            <div className={"mb-8"}>
              <Heading spacing level="2" size="medium">
                {texts.titles.unntakForOppfolgingsplan}
              </Heading>

              {unntaksvurderinger.length > 0 ? (
                unntaksvurderinger.map((unntaksvurdering) => (
                  <Box
                    key={unntaksvurdering.uuid}
                    background="default"
                    className="mb-2 p-4"
                  >
                    <Heading level="3" size="small" spacing>
                      {texts.unntak.heading}
                    </Heading>
                    <BodyShort>{texts.unntak.body}</BodyShort>
                    <VStack gap="space-8" className="mt-2">
                      <BodyShort size="small">
                        {`${texts.unntak.registered}: ${formatNumericDate(
                          unntaksvurdering.meldtTidspunkt,
                        )}`}
                      </BodyShort>
                      <BodyShort size="small">
                        {`${texts.unntak.reportedBy}: ${unntaksvurdering.organisasjonsnavn}`}
                      </BodyShort>
                    </VStack>
                  </Box>
                ))
              ) : (
                <Box background="default" className="p-4">
                  <BodyShort>{texts.alertMessages.ingenUnntak}</BodyShort>
                </Box>
              )}
            </div>
          </Tredelt.FirstColumn>

          <Tredelt.SecondColumn className="mt-11">
            {isBeOmOppfolgingsplanVisible && (
              <BeOmOppfolgingsplan
                activeNarmesteLedere={activeNarmesteLedere}
                oppfolgingsplanerV2={[
                  ...inaktiveOppfolgingsplanerV2,
                  ...aktiveOppfolgingsplanerV2,
                ]}
                currentOppfolgingstilfelle={currentOppfolgingstilfelle}
              />
            )}

            <Box background="default" className="p-4 mb-2">
              <Heading level="2" size="medium" spacing>
                {texts.nyttigeLenker.heading}
              </Heading>
              <VStack gap="space-16">
                <EksternLenke href={demoArbeidsgiverUrl}>
                  {texts.nyttigeLenker.arbeidsgiverLenkeTekst}
                </EksternLenke>
                <EksternLenke href={demoArbeidstakerUrl}>
                  {texts.nyttigeLenker.arbeidstakerLenkeTekst}
                </EksternLenke>
              </VStack>
            </Box>
          </Tredelt.SecondColumn>
        </Tredelt.Container>
      </SideLaster>
    </Side>
  );
}
