import {
  groupLedereByVirksomhet,
  hasActiveLeder,
  sortLeaderListNewestFomDatoFirst,
  SykmeldingLeder,
  virksomheterWithoutLeder,
} from "@/utils/ledereUtils";
import { PersonKortVirksomhet } from "./PersonKortVirksomhet";
import {
  NarmesteLederRelasjonDTO,
  NarmesteLederRelasjonStatus,
} from "@/data/leder/ledereTypes";
import { useLedereQuery } from "@/data/leder/ledereQueryHooks";
import { useGetSykmeldingerQuery } from "@/data/sykmelding/useGetSykmeldingerQuery";
import { ExpansionCard, InfoCard } from "@navikt/ds-react";
import { InformationSquareIcon } from "@navikt/aksel-icons";
import AppSpinner from "@/components/AppSpinner";

const texts = {
  noLeader:
    "Nærmeste leder mangler. Arbeidsgiveren må melde inn nærmeste leder i Altinn.",
  inactiveVirksomheter: "Virksomheter uten aktiv nærmeste leder",
};

/** Displays current companies first and groups companies without active leaders in a collapsed panel. */
export function PersonkortLedere() {
  const getLedereQuery = useLedereQuery();
  const getSykmeldingerQuery = useGetSykmeldingerQuery();

  const virksomheterFromSykmeldinger = virksomheterWithoutLeder(
    getLedereQuery.allLedere,
    getSykmeldingerQuery.sykmeldinger,
  );
  const virksomheterWithLedere = groupLedereByVirksomhet(
    sortLeaderListNewestFomDatoFirst(getLedereQuery.allLedere),
  );
  const activeVirksomheter = virksomheterWithLedere.filter(hasActiveLeder);
  const inactiveVirksomheter = virksomheterWithLedere.filter(
    (ledere) => !hasActiveLeder(ledere),
  );
  const hasNoLeaders = virksomheterWithLedere.length === 0;

  function renderVirksomhet(ledere: NarmesteLederRelasjonDTO[]) {
    const currentLeder =
      ledere.find(
        (leder) => leder.status === NarmesteLederRelasjonStatus.INNMELDT_AKTIV,
      ) ?? ledere[0];
    if (!currentLeder) return null;

    return (
      <PersonKortVirksomhet
        key={currentLeder.virksomhetsnummer}
        sykmeldinger={getSykmeldingerQuery.sykmeldinger}
        ledere={ledere}
        arbeidsgiverForskutterer={currentLeder.arbeidsgiverForskutterer}
        virksomhetsnavn={currentLeder.virksomhetsnavn}
        virksomhetsnummer={currentLeder.virksomhetsnummer}
      />
    );
  }

  if (getLedereQuery.isLoading || getSykmeldingerQuery.isLoading) {
    return <AppSpinner />;
  }

  return (
    <div>
      {hasNoLeaders && (
        <InfoCard data-color="info" size="small" className="mb-4">
          <InfoCard.Message icon={<InformationSquareIcon aria-hidden />}>
            {texts.noLeader}
          </InfoCard.Message>
        </InfoCard>
      )}

      {activeVirksomheter.map(renderVirksomhet)}

      {virksomheterFromSykmeldinger.map(
        (virksomhet: SykmeldingLeder, idx: number) => {
          return (
            <PersonKortVirksomhet
              key={`virksomheterFromSykmeldinger-${idx}-${virksomhet.virksomhetsnummer}`}
              arbeidsgiverForskutterer={virksomhet.arbeidsgiverForskutterer}
              virksomhetsnavn={virksomhet.virksomhetsnavn}
              virksomhetsnummer={virksomhet.virksomhetsnummer}
              sykmeldinger={getSykmeldingerQuery.sykmeldinger}
            />
          );
        },
      )}

      {inactiveVirksomheter.length > 0 && (
        <ExpansionCard aria-label={texts.inactiveVirksomheter} size="small">
          <ExpansionCard.Header>
            <ExpansionCard.Title as="h2" size="small">
              {texts.inactiveVirksomheter} ({inactiveVirksomheter.length})
            </ExpansionCard.Title>
          </ExpansionCard.Header>
          <ExpansionCard.Content>
            {inactiveVirksomheter.map(renderVirksomhet)}
          </ExpansionCard.Content>
        </ExpansionCard>
      )}
    </div>
  );
}
