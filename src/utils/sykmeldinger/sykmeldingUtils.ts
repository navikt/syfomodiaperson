import { senesteTom, tidligsteFom } from "../periodeUtils";
import {
  ArbeidssituasjonType,
  SykmeldingOldFormat,
  SykmeldingPeriodeDTO,
  SykmeldingStatus,
} from "@/data/sykmelding/types/SykmeldingOldFormat";
import { BehandlingsutfallStatusDTO } from "@/data/sykmelding/types/BehandlingsutfallStatusDTO";
import { OppfolgingstilfelleDTO } from "@/data/oppfolgingstilfelle/person/types/OppfolgingstilfellePersonDTO";
import dayjs from "dayjs";
import isSameOrAfter from "dayjs/plugin/isSameOrAfter";

export const erBehandlingsdagerEllerReisetilskudd = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  const erEkstraInformasjon =
    sykmelding.mulighetForArbeid.perioder &&
    sykmelding.mulighetForArbeid.perioder.find((periode) => {
      return !!periode.reisetilskudd || !!periode.behandlingsdager;
    });
  return !!erEkstraInformasjon;
};

export const erEkstraDiagnoseInformasjon = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  const erEkstraInformasjon =
    sykmelding.diagnose &&
    (sykmelding.diagnose.fravaersgrunnLovfestet ||
      sykmelding.diagnose.svangerskap ||
      sykmelding.diagnose.yrkesskade);
  return !!erEkstraInformasjon;
};

export const erMulighetForArbeidInformasjon = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  const erEkstraInformasjon =
    sykmelding.mulighetForArbeid &&
    ((sykmelding.mulighetForArbeid.aktivitetIkkeMulig433 &&
      sykmelding.mulighetForArbeid.aktivitetIkkeMulig433.length > 0) ||
      sykmelding.mulighetForArbeid.aarsakAktivitetIkkeMulig433 ||
      (sykmelding.mulighetForArbeid.aktivitetIkkeMulig434 &&
        sykmelding.mulighetForArbeid.aktivitetIkkeMulig434.length > 0) ||
      sykmelding.mulighetForArbeid.aarsakAktivitetIkkeMulig434);
  return !!erEkstraInformasjon;
};

export const erFriskmeldingInformasjon = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  const erEkstraInformasjon =
    sykmelding.friskmelding &&
    (sykmelding.friskmelding.antarReturSammeArbeidsgiver ||
      sykmelding.friskmelding.antarReturAnnenArbeidsgiver ||
      sykmelding.friskmelding.tilbakemeldingReturArbeid ||
      sykmelding.friskmelding.utenArbeidsgiverAntarTilbakeIArbeid ||
      sykmelding.friskmelding.utenArbeidsgiverTilbakemelding);
  return !!erEkstraInformasjon;
};

export const erArbeidsforEtterPerioden = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  const erEkstraInformasjon =
    sykmelding.friskmelding && sykmelding.friskmelding.arbeidsfoerEtterPerioden;
  return !!erEkstraInformasjon;
};

export const erHensynPaaArbeidsplassenInformasjon = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  const erEkstraInformasjon =
    sykmelding.friskmelding && sykmelding.friskmelding.hensynPaaArbeidsplassen;
  return !!erEkstraInformasjon;
};

export const erBedringAvArbeidsevnenInformasjon = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  const erEkstraInformasjon =
    sykmelding.arbeidsevne &&
    (sykmelding.arbeidsevne.tilretteleggingArbeidsplass ||
      sykmelding.arbeidsevne.tiltakNAV ||
      sykmelding.arbeidsevne.tiltakAndre);
  return !!erEkstraInformasjon;
};

export const erMeldingTilNavInformasjon = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  return (
    !!sykmelding.meldingTilNav.navBoerTaTakISaken ||
    !!sykmelding.meldingTilNav.navBoerTaTakISakenBegrunnelse
  );
};

export const erUtdypendeOpplysninger = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  const utdypendeOpplysninger = sykmelding.utdypendeOpplysninger;
  return (
    (utdypendeOpplysninger && Object.keys(utdypendeOpplysninger).length > 0) ||
    false
  );
};

export const erEkstraInformasjonISykmeldingen = (
  sykmelding: SykmeldingOldFormat,
): boolean => {
  return (
    erEkstraDiagnoseInformasjon(sykmelding) ||
    erMulighetForArbeidInformasjon(sykmelding) ||
    erFriskmeldingInformasjon(sykmelding) ||
    erArbeidsforEtterPerioden(sykmelding) ||
    erHensynPaaArbeidsplassenInformasjon(sykmelding) ||
    erUtdypendeOpplysninger(sykmelding) ||
    erBedringAvArbeidsevnenInformasjon(sykmelding) ||
    erMeldingTilNavInformasjon(sykmelding) ||
    !!sykmelding.innspillTilArbeidsgiver ||
    erBehandlingsdagerEllerReisetilskudd(sykmelding)
  );
};

export const arbeidsgivernavnEllerArbeidssituasjon = (
  sykmelding: SykmeldingOldFormat,
): string => {
  if (
    sykmelding.innsendtArbeidsgivernavn &&
    sykmelding.innsendtArbeidsgivernavn.length > 0
  ) {
    return sykmelding.innsendtArbeidsgivernavn;
  } else if (
    sykmelding.status === SykmeldingStatus.NY &&
    sykmelding.arbeidsgiver
  ) {
    return `${sykmelding.arbeidsgiver} (fylt inn av sykmelder)`;
  }

  switch (sykmelding.sporsmal.arbeidssituasjon) {
    case ArbeidssituasjonType.ARBEIDSLEDIG:
      return "Ingen arbeidsgiver";
    case ArbeidssituasjonType.NAERINGSDRIVENDE:
      return "Selvstendig næringsdrivende";
    case ArbeidssituasjonType.FRILANSER:
      return "Frilanser";
    case ArbeidssituasjonType.VERNEPLIKTIG:
      return "Vernepliktig";
    default:
      return "Ukjent";
  }
};

export const sykmeldingperioderSortertEldstTilNyest = (
  perioder: SykmeldingPeriodeDTO[],
): SykmeldingPeriodeDTO[] => {
  return perioder.sort((periode1, periode2) => {
    return periode1.fom > periode2.fom
      ? 1
      : periode1.fom < periode2.fom
        ? -1
        : 0;
  });
};

export const getSykmeldingStartdato = (
  sykmelding: SykmeldingOldFormat,
): Date => {
  const perioder = sykmelding.mulighetForArbeid.perioder;
  return new Date(sykmeldingperioderSortertEldstTilNyest(perioder)[0].fom);
};

export const newAndActivatedSykmeldinger = (
  sykmeldinger: SykmeldingOldFormat[],
) => {
  return sykmeldinger.filter((sykmelding) => {
    return (
      sykmelding.behandlingsutfall.status !=
        BehandlingsutfallStatusDTO.INVALID &&
      (sykmelding.status === SykmeldingStatus.BEKREFTET ||
        sykmelding.status === SykmeldingStatus.SENDT ||
        sykmelding.status === SykmeldingStatus.NY)
    );
  });
};

/**
 * Filtrerer ut sykmeldinger som overlapper med et oppfolgingstilfelle.
 *
 * En sykmelding regnes som overlappende dersom sykmeldingsperioden og
 * oppfolgingstilfellet deler minst en dag: sykmeldingen starter senest samme
 * dag som tilfellet slutter, og slutter tidligst samme dag som tilfellet
 * starter.
 *
 * @param sykmeldinger sykmeldingene som skal filtreres
 * @param oppfolgingstilfelle oppfolgingstilfellet det sjekkes overlapp mot
 * @returns sykmeldingene som overlapper med oppfolgingstilfellet, eller en tom
 *   liste dersom oppfolgingstilfelle mangler
 */
export function sykmeldingerInnenforOppfolgingstilfelle(
  sykmeldinger: SykmeldingOldFormat[],
  oppfolgingstilfelle?: OppfolgingstilfelleDTO,
): SykmeldingOldFormat[] {
  if (!oppfolgingstilfelle) {
    return [];
  }
  return sykmeldinger.filter((sykmelding) => {
    const sykmeldingStart = dayjs(getSykmeldingStartdato(sykmelding));
    const sykmeldingSlutt = dayjs(
      senesteTom(sykmelding.mulighetForArbeid.perioder),
    );
    const oppfolgingstilfelleStart = dayjs(oppfolgingstilfelle.start);
    const oppfolgingstilfelleEnd = dayjs(oppfolgingstilfelle.end);

    dayjs.extend(isSameOrAfter);
    return (
      oppfolgingstilfelleEnd.isSameOrAfter(sykmeldingStart, "day") &&
      sykmeldingSlutt.isSameOrAfter(oppfolgingstilfelleStart, "day")
    );
  });
}

const sykmeldingperioderMedGradering = (
  sykmeldingperioder: SykmeldingPeriodeDTO[],
) => {
  return sykmeldingperioder.filter((periode) => {
    return !!periode.grad;
  });
};

export const stringMedAlleGraderingerFraSykmeldingPerioder = (
  sykmeldingPerioderSortertEtterDato: SykmeldingPeriodeDTO[],
): string => {
  const perioderMedGradering = sykmeldingperioderMedGradering(
    sykmeldingPerioderSortertEtterDato,
  );
  const stringMedAlleGraderinger = perioderMedGradering
    .map((periode) => {
      return periode.grad;
    })
    .join("% - ");

  return stringMedAlleGraderinger ? `${stringMedAlleGraderinger}%` : "";
};

const isSykmeldingActiveToday = (sykmelding: SykmeldingOldFormat): boolean => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return (
    tidligsteFom(sykmelding.mulighetForArbeid.perioder) <= today &&
    today <= senesteTom(sykmelding.mulighetForArbeid.perioder)
  );
};

export const activeSykmeldingerSentToArbeidsgiver = (
  sykmeldinger: SykmeldingOldFormat[],
): SykmeldingOldFormat[] => {
  return sykmeldinger.filter((sykmelding) => {
    return (
      sykmelding.status === SykmeldingStatus.SENDT &&
      isSykmeldingActiveToday(sykmelding)
    );
  });
};
