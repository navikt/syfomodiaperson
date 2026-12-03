import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, within } from "@testing-library/react";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { navEnhet } from "../../dialogmote/testData";

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANNEN_LEDER_AKTIV,
  ARBEIDSTAKER_DEFAULT,
  LEDERE_DEFAULT,
  VIRKSOMHET_BRANNOGBIL,
  VIRKSOMHET_PONTYPANDY,
} from "@/mocks/common/mockConstants";
import dayjs from "dayjs";
import { personoppgaverQueryKeys } from "@/data/personoppgave/personoppgaveQueryHooks";
import OppfolgingsplanerOversikt from "@/sider/oppfolgingsplan/oppfolgingsplaner/OppfolgingsplanerOversikt";
import { OppfolgingsplanLPS } from "@/sider/oppfolgingsplan/hooks/types/OppfolgingsplanLPS";
import {
  PersonOppgave,
  PersonOppgaveType,
} from "@/data/personoppgave/types/PersonOppgave";
import {
  daysFromToday,
  formatNumericDate,
  formatReadableDate,
} from "@/utils/datoUtils";
import { generateUUID } from "@/utils/utils";
import { oppfolgingstilfellePersonQueryKeys } from "@/data/oppfolgingstilfelle/person/oppfolgingstilfellePersonQueryHooks";
import { generateOppfolgingstilfelle } from "../../testDataUtils";
import { ledereQueryKeys } from "@/data/leder/ledereQueryHooks";
import { oppfolgingsplanQueryKeys } from "@/sider/oppfolgingsplan/hooks/oppfolgingsplanQueryHooks";
import { queryClientWithMockData } from "../../testQueryClient";
import { OppfolgingsplanV2DTO } from "@/sider/oppfolgingsplan/hooks/types/OppfolgingsplanV2DTO";
import { renderWithRouter } from "../../testRouterUtils";
import { UnntaksvurderingDTO } from "@/sider/oppfolgingsplan/hooks/types/Unntaksvurdering";

vi.mock("@/components/lumi/LumiSurvey", () => ({
  default: ({ surveyId }: { surveyId: string }) => (
    <div data-testid="lumi-survey">{surveyId}</div>
  ),
}));

let queryClient: QueryClient;

function renderOppfolgingsplanerOversikt() {
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <OppfolgingsplanerOversikt />
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    "*",
  );
}

describe("OppfolgingsplanerOversikt", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
    queryClient.setQueryData(
      oppfolgingsplanQueryKeys.oppfolgingsplanerLPS(
        ARBEIDSTAKER_DEFAULT.personIdent,
      ),
      () => [],
    );
    queryClient.setQueryData(
      oppfolgingsplanQueryKeys.unntaksvurderinger(
        ARBEIDSTAKER_DEFAULT.personIdent,
      ),
      () => ({ unntaksvurderinger: [] }),
    );
    queryClient.setQueryData(
      personoppgaverQueryKeys.personoppgaver(ARBEIDSTAKER_DEFAULT.personIdent),
      () => [],
    );
  });

  describe("Oppfølgingsplaner visning", () => {
    it("Viser alle registrerte unntak også uten aktive ledere og med nyere oppfølgingsplan", () => {
      const olderExceptionDate = dayjs().subtract(45, "days").toJSON();
      const newerExceptionDate = dayjs().subtract(15, "days").toJSON();
      const unntaksvurderinger: UnntaksvurderingDTO = {
        unntaksvurderinger: [
          {
            uuid: generateUUID(),
            fnr: ARBEIDSTAKER_DEFAULT.personIdent,
            organisasjonsnummer: VIRKSOMHET_PONTYPANDY.virksomhetsnummer,
            organisasjonsnavn: VIRKSOMHET_PONTYPANDY.virksomhetsnavn,
            meldtTidspunkt: olderExceptionDate,
          },
          {
            uuid: generateUUID(),
            fnr: ARBEIDSTAKER_DEFAULT.personIdent,
            organisasjonsnummer: VIRKSOMHET_BRANNOGBIL.virksomhetsnummer,
            organisasjonsnavn: VIRKSOMHET_BRANNOGBIL.virksomhetsnavn,
            meldtTidspunkt: newerExceptionDate,
          },
        ],
      };
      const newerPlan: OppfolgingsplanV2DTO = {
        uuid: generateUUID(),
        fnr: ARBEIDSTAKER_DEFAULT.personIdent,
        virksomhetsnummer: VIRKSOMHET_PONTYPANDY.virksomhetsnummer,
        deltMedNavTidspunkt: dayjs().toJSON(),
        opprettet: dayjs().toJSON(),
        sistEndret: dayjs().toJSON(),
        evalueringsdato: dayjs().add(30, "days").toJSON(),
      };
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.unntaksvurderinger(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => unntaksvurderinger,
      );
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerV2(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [newerPlan],
      );
      queryClient.setQueryData(
        ledereQueryKeys.ledere(ARBEIDSTAKER_DEFAULT.personIdent),
        () => [],
      );

      renderOppfolgingsplanerOversikt();

      expect(
        screen.getByRole("heading", {
          level: 2,
          name: "Unntak fra oppfølgingsplan",
        }),
      ).to.exist;
      expect(
        screen.getAllByRole("heading", {
          level: 3,
          name: "Ikke aktuelt med oppfølgingsplan nå",
        }),
      ).to.have.length(2);
      expect(
        screen.getAllByText(
          "Arbeidsgiver har bekreftet at oppfølgingsplan ikke er nødvendig slik situasjonen er nå.",
        ),
      ).to.have.length(2);
      expect(
        screen.getByText(
          `Registrert: ${formatNumericDate(olderExceptionDate)}`,
        ),
      ).to.exist;
      expect(
        screen.getByText(
          `Meldt inn av: ${VIRKSOMHET_PONTYPANDY.virksomhetsnavn}`,
        ),
      ).to.exist;
      expect(
        screen.getByText(
          `Registrert: ${formatNumericDate(newerExceptionDate)}`,
        ),
      ).to.exist;
      expect(
        screen.getByText(
          `Meldt inn av: ${VIRKSOMHET_BRANNOGBIL.virksomhetsnavn}`,
        ),
      ).to.exist;
      expect(screen.queryByText("Be om oppfølgingsplan")).to.not.exist;
    });

    it("Viser en tom tilstand når det ikke finnes registrerte unntak", () => {
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.unntaksvurderinger(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => ({ unntaksvurderinger: [] }),
      );

      renderOppfolgingsplanerOversikt();

      const unntakHeading = screen.getByRole("heading", {
        level: 2,
        name: "Unntak fra oppfølgingsplan",
      });
      const unntakSection = unntakHeading.parentElement;

      expect(unntakSection).to.exist;
      if (unntakSection) {
        expect(
          within(unntakSection).getByText(
            "Det er ingen registrerte unntak fra oppfølgingsplan",
          ),
        ).to.exist;
      }
    });

    it("Sorterer ubehandlede oppfølgingsplan-LPSer etter opprettet dato", () => {
      const olderOppfolgingsplan = createOppfolgingsplanLps(90, false);
      const newerOppfolgingsplan = createOppfolgingsplanLps(10, false);
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerLPS(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [olderOppfolgingsplan, newerOppfolgingsplan],
      );

      renderOppfolgingsplanerOversikt();

      const olderDate = formatReadableDate(olderOppfolgingsplan.opprettet);
      const newerDate = formatReadableDate(newerOppfolgingsplan.opprettet);

      const oppfolgingsplanerLPS = screen.getAllByTestId("oppfolgingsplan-lps");

      expect(oppfolgingsplanerLPS.length).to.equal(2);
      expect(oppfolgingsplanerLPS[0].textContent).to.contain(newerDate);
      expect(within(oppfolgingsplanerLPS[0]).getByText("Marker som behandlet"))
        .to.exist;
      expect(oppfolgingsplanerLPS[1].textContent).to.contain(olderDate);
      expect(within(oppfolgingsplanerLPS[1]).getByText("Marker som behandlet"))
        .to.exist;
    });

    it("Sorterer behandlede oppfølgingsplan-LPSer etter opprettet dato", () => {
      const olderOppfolgingsplan = createOppfolgingsplanLps(90, true);
      const newerOppfolgingsplan = createOppfolgingsplanLps(10, true);
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerLPS(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [olderOppfolgingsplan, newerOppfolgingsplan],
      );

      renderOppfolgingsplanerOversikt();

      const olderDate = formatReadableDate(olderOppfolgingsplan.opprettet);
      const newerDate = formatReadableDate(newerOppfolgingsplan.opprettet);

      const oppfolgingsplanerLPS = screen.getAllByTestId("oppfolgingsplan-lps");

      expect(oppfolgingsplanerLPS.length).to.equal(2);
      expect(oppfolgingsplanerLPS[0].textContent).to.contain(newerDate);
      expect(
        within(oppfolgingsplanerLPS[0]).queryByText("Marker som behandlet"),
      ).to.be.null;
      expect(oppfolgingsplanerLPS[1].textContent).to.contain(olderDate);
      expect(
        within(oppfolgingsplanerLPS[1]).queryByText("Marker som behandlet"),
      ).to.be.null;
    });
  });

  describe("Be om oppfølgingsplan", () => {
    it("Viser ikke be om oppfølgingsplan funksjonalitet om sykmeldt ikke har aktivt oppfølgingstilfelle", () => {
      queryClient.setQueryData(
        oppfolgingstilfellePersonQueryKeys.oppfolgingstilfelleperson(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => ({
          personIdent: ARBEIDSTAKER_DEFAULT.personIdent,
          oppfolgingstilfelleList: [
            generateOppfolgingstilfelle(daysFromToday(-30), daysFromToday(-20)),
          ],
        }),
      );
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerLPS(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [],
      );
      renderOppfolgingsplanerOversikt();

      expect(screen.queryByText("Be om oppfølgingsplan")).to.not.exist;
      expect(screen.queryByRole("button", { name: "Send forespørsel" })).to.not
        .exist;
    });
    it("Viser be om oppfølgingsplan funksjonalitet om sykmeldt har en arbeidsgiver", () => {
      renderOppfolgingsplanerOversikt();

      expect(screen.queryByText("Det er ingen aktive oppfølgingsplaner")).to
        .exist;
      expect(screen.getByText("Be om oppfølgingsplan")).to.exist;
      expect(screen.getByRole("button", { name: "Send forespørsel" })).to.exist;
      expect(
        screen.queryByText(
          "Det finnes enkelte unntak fra å lage oppfølgingsplan. Dette kan være:",
        ),
      ).to.not.exist;
    });
    it("Viser be om oppfølgingsplan funksjonalitet om sykmeldt har flere arbeidsgivere", () => {
      queryClient.setQueryData(
        ledereQueryKeys.ledere(ARBEIDSTAKER_DEFAULT.personIdent),
        () => [...LEDERE_DEFAULT, ANNEN_LEDER_AKTIV],
      );
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerLPS(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [],
      );
      renderOppfolgingsplanerOversikt();

      expect(screen.getByText("Det er ingen aktive oppfølgingsplaner")).to
        .exist;
      expect(screen.getByText("Be om oppfølgingsplan")).to.exist;
      expect(screen.getByRole("button", { name: "Send forespørsel" })).to.exist;
    });

    it("Viser unntaksinformasjon for aktivt unntak hos eneste arbeidsgiver uten oppfølgingsplan", () => {
      setUnntaksvurderinger([
        createUnntaksvurdering(
          VIRKSOMHET_PONTYPANDY,
          "2025-01-01T00:00:00.000Z",
        ),
      ]);

      renderOppfolgingsplanerOversikt();

      expect(screen.getByText(unntakInfoIntro)).to.exist;
      expect(screen.getByRole("button", { name: "Send forespørsel" })).to.exist;
    });

    it("Viser unntaksinformasjon når ett av flere arbeidsgivere har aktivt unntak uavhengig av valgt arbeidsgiver", () => {
      queryClient.setQueryData(
        ledereQueryKeys.ledere(ARBEIDSTAKER_DEFAULT.personIdent),
        () => [...LEDERE_DEFAULT, ANNEN_LEDER_AKTIV],
      );
      setUnntaksvurderinger([
        createUnntaksvurdering(
          VIRKSOMHET_BRANNOGBIL,
          "2025-01-01T00:00:00.000Z",
        ),
      ]);

      renderOppfolgingsplanerOversikt();
      fireEvent.click(screen.getByText(VIRKSOMHET_PONTYPANDY.virksomhetsnavn));

      expect(screen.getByText(unntakInfoIntro)).to.exist;
    });

    it("Viser unntaksinformasjon når unntaket er nyere enn oppfølgingsplanen", () => {
      setUnntaksvurderinger([
        createUnntaksvurdering(
          VIRKSOMHET_PONTYPANDY,
          "2025-01-02T00:00:00.000Z",
        ),
      ]);
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerV2(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [createOppfolgingsplanV2("2025-01-01T00:00:00.000Z")],
      );

      renderOppfolgingsplanerOversikt();

      expect(screen.getByText(unntakInfoIntro)).to.exist;
    });

    it.each([
      {
        description: "unntaket er eldre enn oppfølgingsplanen",
        unntaksvurderinger: [
          createUnntaksvurdering(
            VIRKSOMHET_PONTYPANDY,
            "2025-01-01T00:00:00.000Z",
          ),
        ],
        planer: [createOppfolgingsplanV2("2025-01-02T00:00:00.000Z")],
      },
      {
        description: "unntaket gjelder en arbeidsgiver utenfor skjemaet",
        unntaksvurderinger: [
          createUnntaksvurdering(
            VIRKSOMHET_BRANNOGBIL,
            "2025-01-01T00:00:00.000Z",
          ),
        ],
        planer: [],
      },
    ])("Viser ikke unntaksinformasjon når $description", (scenario) => {
      setUnntaksvurderinger(scenario.unntaksvurderinger);
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerV2(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => scenario.planer,
      );

      renderOppfolgingsplanerOversikt();

      expect(screen.queryByText(unntakInfoIntro)).to.not.exist;
      expect(screen.getByRole("button", { name: "Send forespørsel" })).to.exist;
    });

    it("Viser be om oppfølgingsplan funksjonalitet om det ikke finnes en aktiv oppfølgingsplan", () => {
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerLPS(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [],
      );
      renderOppfolgingsplanerOversikt();

      expect(screen.getByText("Det er ingen aktive oppfølgingsplaner")).to
        .exist;
      expect(screen.getByText("Be om oppfølgingsplan")).to.exist;
      expect(screen.getByText("Nærmeste leder vil motta et varsel på e-post."))
        .to.exist;
      expect(
        screen.queryByRole("button", {
          name: "Dette får nærmeste leder tilsendt i e-posten fra Nav",
        }),
      ).to.exist;
      expect(screen.getByRole("button", { name: "Send forespørsel" })).to.exist;
    });

    it("Viser be om oppfølgingsplan funksjonalitet om det ikke finnes aktiv oppfølgingsplan fra alle arbeidsgivere", () => {
      queryClient.setQueryData(
        ledereQueryKeys.ledere(ARBEIDSTAKER_DEFAULT.personIdent),
        () => [...LEDERE_DEFAULT, ANNEN_LEDER_AKTIV],
      );
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerLPS(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [createOppfolgingsplanLps(10, false)],
      );
      renderOppfolgingsplanerOversikt();

      expect(screen.queryByText("Det er ingen aktive oppfølgingsplaner")).to.not
        .exist;
      expect(screen.getByText("Be om oppfølgingsplan")).to.exist;
      expect(screen.getByRole("button", { name: "Send forespørsel" })).to.exist;
    });
  });

  describe("Lumi survey", () => {
    it("Viser ikke Lumi survey når det ikke finnes aktive V2-oppfølgingsplaner", () => {
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerLPS(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [],
      );
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerV2(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [],
      );

      renderOppfolgingsplanerOversikt();

      expect(screen.queryByTestId("lumi-survey")).to.not.exist;
    });

    it("Viser Lumi survey når det finnes aktive V2-oppfølgingsplaner", () => {
      const activePlan: OppfolgingsplanV2DTO = {
        uuid: generateUUID(),
        fnr: ARBEIDSTAKER_DEFAULT.personIdent,
        virksomhetsnummer: VIRKSOMHET_PONTYPANDY.virksomhetsnummer,
        deltMedNavTidspunkt: dayjs().toJSON(),
        opprettet: dayjs().toJSON(),
        sistEndret: dayjs().toJSON(),
        evalueringsdato: dayjs().add(30, "days").toJSON(),
      };
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerLPS(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [],
      );
      queryClient.setQueryData(
        oppfolgingsplanQueryKeys.oppfolgingsplanerV2(
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => [activePlan],
      );

      renderOppfolgingsplanerOversikt();

      expect(screen.getByTestId("lumi-survey")).to.exist;
    });
  });
});

const unntakInfoIntro =
  "Det finnes enkelte unntak fra å lage oppfølgingsplan. Dette kan være:";

function setUnntaksvurderinger(
  unntaksvurderinger: UnntaksvurderingDTO["unntaksvurderinger"],
) {
  queryClient.setQueryData(
    oppfolgingsplanQueryKeys.unntaksvurderinger(
      ARBEIDSTAKER_DEFAULT.personIdent,
    ),
    () => ({ unntaksvurderinger }),
  );
}

function createUnntaksvurdering(
  virksomhet: typeof VIRKSOMHET_PONTYPANDY,
  meldtTidspunkt: string,
) {
  return {
    uuid: generateUUID(),
    fnr: ARBEIDSTAKER_DEFAULT.personIdent,
    organisasjonsnummer: virksomhet.virksomhetsnummer,
    organisasjonsnavn: virksomhet.virksomhetsnavn,
    meldtTidspunkt,
  };
}

function createOppfolgingsplanV2(sistEndret: string): OppfolgingsplanV2DTO {
  return {
    uuid: generateUUID(),
    fnr: ARBEIDSTAKER_DEFAULT.personIdent,
    virksomhetsnummer: VIRKSOMHET_PONTYPANDY.virksomhetsnummer,
    deltMedNavTidspunkt: sistEndret,
    opprettet: sistEndret,
    sistEndret,
    evalueringsdato: "2025-02-01T00:00:00.000Z",
  };
}

const createOppfolgingsplanLps = (
  daysSinceOpprettet: number,
  behandlet: boolean,
): OppfolgingsplanLPS => {
  const oppfolgingsplanLPS = {
    uuid: generateUUID(),
    fnr: ARBEIDSTAKER_DEFAULT.personIdent,
    virksomhetsnummer: VIRKSOMHET_PONTYPANDY.virksomhetsnummer,
    opprettet: dayjs().subtract(daysSinceOpprettet, "days").toJSON(),
    sistEndret: new Date().toISOString(),
  };

  const existingPersonOppgaver =
    queryClient.getQueryData<PersonOppgave[]>(
      personoppgaverQueryKeys.personoppgaver(ARBEIDSTAKER_DEFAULT.personIdent),
    ) || [];
  queryClient.setQueryData(
    personoppgaverQueryKeys.personoppgaver(ARBEIDSTAKER_DEFAULT.personIdent),
    () => [
      ...existingPersonOppgaver,
      createOppfolgingsplanLpsPersonoppgave(oppfolgingsplanLPS.uuid, behandlet),
    ],
  );

  return oppfolgingsplanLPS;
};

const createOppfolgingsplanLpsPersonoppgave = (
  referanseUuid: string,
  behandlet: boolean,
): PersonOppgave => {
  return {
    uuid: generateUUID(),
    referanseUuid: referanseUuid,
    fnr: ARBEIDSTAKER_DEFAULT.personIdent,
    virksomhetsnummer: VIRKSOMHET_PONTYPANDY.virksomhetsnummer,
    type: PersonOppgaveType.OPPFOLGINGSPLANLPS,
    behandletTidspunkt: behandlet
      ? dayjs().subtract(10, "days").toDate()
      : null,
    behandletVeilederIdent: behandlet ? "Veilederident" : null,
    opprettet: new Date(),
    duplikatReferanseUuid: null,
  };
};
