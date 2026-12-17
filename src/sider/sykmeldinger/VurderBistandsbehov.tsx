import { useGetSykmeldingerQuery } from "@/data/sykmelding/useGetSykmeldingerQuery";
import {
  BodyShort,
  Box,
  Button,
  Heading,
  HelpText,
  Link,
  Tag,
} from "@navikt/ds-react";
import { PersonOppgave } from "@/data/personoppgave/types/PersonOppgave";
import { useBehandlePersonoppgaveWithoutRefetch } from "@/data/personoppgave/useBehandlePersonoppgave";
import { StatusKanImage } from "../../../img/ImageComponents";
import { Link as RouterLink } from "react-router-dom";
import { SkjemaInnsendingFeil } from "@/components/SkjemaInnsendingFeil";

const texts = {
  header: "Vurder bistandsbehovet eller forslag til tiltak fra behandler:",
  helptext: "Informasjon fra felter i sykmeldingen fra behandler.",
  helptextDuplicate:
    "Sykmeldingen har duplikate felter fra en tidligere sykmelding.",
  link: "Gå til sykmeldingen",
  linkDuplicate: "Gå til tidligere sykmelding med duplikate felter",
  behandleOppgaveText: "Jeg har vurdert behovet, fjern oppgaven.",
  tiltakNavTekst: (tiltakNav: string) =>
    `Felt 7.2 (Forslag til tiltak i regi fra Nav): ${tiltakNav}`,
  tiltakAndreTekst: (tiltakAndre: string) =>
    `Felt 7.3 (Andre innspill til Nav): ${tiltakAndre}`,
  bistandsbehovTekst: (bistandsbehov: string) =>
    `Felt 8.2 (Melding til Nav): ${bistandsbehov}`,
  annetArbeidPaSikt:
    "Felt 5.2.2 (Prognose): Jeg antar at pasienten på sikt kan komme i arbeid hos annen arbeidsgiver",
};

interface Props {
  oppgave: PersonOppgave;
}

export default function VurderBistandsbehov({ oppgave }: Props) {
  const behandleOppgave = useBehandlePersonoppgaveWithoutRefetch();
  const { sykmeldinger } = useGetSykmeldingerQuery();

  const sykmelding = sykmeldinger.find(
    (sykmelding) => sykmelding.id === oppgave.referanseUuid,
  );
  const sykmeldingDuplikat = sykmeldinger.find(
    (sykmelding) => sykmelding.id === oppgave.duplikatReferanseUuid,
  );

  const tiltakNav = sykmelding?.arbeidsevne.tiltakNAV;
  const tiltakAndre = sykmelding?.arbeidsevne.tiltakAndre;
  const bistandsbehov = sykmelding?.meldingTilNav.navBoerTaTakISakenBegrunnelse;
  const isAnnetArbeidPaSikt =
    sykmelding?.friskmelding.antarReturAnnenArbeidsgiver === true;

  return (
    !!sykmelding && (
      <Box background="default" className="mb-4 p-4">
        <div className={"flex flex-row justify-between"}>
          <Heading size="medium" level="2">
            {texts.header}
          </Heading>
          <div className="flex gap-2 items-center">
            {!!oppgave.duplikatReferanseUuid && (
              <Tag data-color="warning" variant="moderate">
                Mulig duplikat
              </Tag>
            )}
            <HelpText
              placement="bottom"
              title="Se mer informasjon om bistandsbehovet"
            >
              {!!oppgave.duplikatReferanseUuid
                ? texts.helptextDuplicate
                : texts.helptext}
            </HelpText>
          </div>
        </div>

        <blockquote>
          {isAnnetArbeidPaSikt && (
            <BodyShort className="whitespace-pre-line">
              {texts.annetArbeidPaSikt}
            </BodyShort>
          )}
          {tiltakNav && (
            <BodyShort className="whitespace-pre-line">
              {texts.tiltakNavTekst(tiltakNav)}
            </BodyShort>
          )}
          {tiltakAndre && (
            <BodyShort className="whitespace-pre-line">
              {texts.tiltakAndreTekst(tiltakAndre)}
            </BodyShort>
          )}
          {bistandsbehov && (
            <BodyShort className="whitespace-pre-line">
              {texts.bistandsbehovTekst(bistandsbehov)}
            </BodyShort>
          )}
        </blockquote>

        <div className={"flex flex-row justify-between mt-4"}>
          <Link
            as={RouterLink}
            to={`/sykefravaer/sykmeldinger/${sykmelding.id}`}
          >
            {texts.link}
          </Link>
          {sykmeldingDuplikat && (
            <Link
              as={RouterLink}
              to={`/sykefravaer/sykmeldinger/${sykmeldingDuplikat.id}`}
            >
              {texts.linkDuplicate}
            </Link>
          )}
          {!behandleOppgave.isSuccess ? (
            <Button
              variant="secondary"
              size="small"
              onClick={() => behandleOppgave.mutate(oppgave.uuid)}
              loading={behandleOppgave.isPending}
            >
              {texts.behandleOppgaveText}
            </Button>
          ) : (
            <div className={"flex flex-row justify-between"}>
              <span className={"mr-2"}>
                <img
                  src={StatusKanImage}
                  alt="Ferdig behandlet"
                  className={"w-6 h-6"}
                />
              </span>
              <BodyShort>Ferdigbehandlet</BodyShort>
            </div>
          )}
        </div>

        {behandleOppgave.isError && (
          <SkjemaInnsendingFeil error={behandleOppgave.error} />
        )}
      </Box>
    )
  );
}
