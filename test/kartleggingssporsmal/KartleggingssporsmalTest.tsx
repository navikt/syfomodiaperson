import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import KartleggingssporsmalSide from "@/sider/kartleggingssporsmal/KartleggingssporsmalSide";
import { kartleggingssporsmalQueryKeys } from "@/data/kartleggingssporsmal/kartleggingssporsmalQueryHooks";
import {
  KandidatStatus,
  KartleggingssporsmalKandidatResponseDTO,
  KartleggingssporsmalSvarResponseDTO,
} from "@/data/kartleggingssporsmal/kartleggingssporsmalTypes";
import { beforeEach, describe, expect, it } from "vitest";
import { queryClientWithMockData } from "../testQueryClient";
import {
  kartleggingIsKandidatAndAnsweredQuestions,
  kartleggingIsKandidatAndReceivedQuestions,
  kartleggingssporsmalVurderingFerdigbehandlet,
} from "@/mocks/ismeroppfolging/mockIsmeroppfolging";

import {
  ARBEIDSTAKER_DEFAULT,
  BEHANDLENDE_ENHET_DEFAULT,
  VEILEDER_DEFAULT,
  VEILEDER_IDENT_DEFAULT,
} from "@/mocks/common/mockConstants";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { renderWithRouter } from "../testRouterUtils";
import { appRoutePath } from "@/AppRouter";
import { screen, within } from "@testing-library/react";
import {
  changeTextInput,
  clickButton,
  clickRadio,
  getButton,
  getTextInput,
  queryButton,
} from "../testUtils";
import {
  stubDefaultIsmeroppfolging,
  stubVurderSvarError,
} from "../stubs/stubIsmeroppfolging";
import { brukerQueryKeys } from "@/data/navbruker/navbrukerQueryHooks";
import { draftQueryKeys } from "@/hooks/useDraftQuery";
import { kontaktinformasjonMock } from "@/mocks/syfoperson/persondataMock";
import { generateUUID } from "@/utils/utils";
import { mockServer } from "../setup";
import { delay, http, HttpResponse } from "msw";
import { SYFOPERSON_ROOT } from "@/apiConstants";
import { mockUnleashTogglesOffResponse } from "@/mocks/unleashMocks.ts";
import { unleashQueryKeys } from "@/data/unleash/unleashQueryHooks.ts";
import { ToggleNames } from "@/data/unleash/unleash_types.ts";
import { oppfolgingstilfellePersonMock } from "@/mocks/isoppfolgingstilfelle/oppfolgingstilfellePersonMock.ts";
import { oppfolgingstilfellePersonQueryKeys } from "@/data/oppfolgingstilfelle/person/oppfolgingstilfellePersonQueryHooks.ts";
import {
  addWeeks,
  daysFromToday,
  formatNumericDate,
} from "@/utils/datoUtils.ts";
import {
  kartleggingssporsmalFlervalgFritekstV3Answered,
  kartleggingssporsmalFlervalgV1Answered,
  kartleggingssporsmalFlervalgV1LowRiskAnswered,
} from "@/mocks/meroppfolging-backend/kartleggingssporsmalMockData.ts";

let queryClient: QueryClient;

const mockKartleggingssporsmalKandidat = (
  kartleggingssporsmalKandidatResponseDTO: KartleggingssporsmalKandidatResponseDTO | null,
  fnr: string,
) => {
  queryClient.setQueryData(
    kartleggingssporsmalQueryKeys.kartleggingssporsmalKandidat(fnr),
    () => [kartleggingssporsmalKandidatResponseDTO],
  );
};

const mockKartleggingssporsmalKandidater = (
  kartleggingssporsmalKandidatResponseDTOs: KartleggingssporsmalKandidatResponseDTO[],
  fnr: string,
) => {
  queryClient.setQueryData(
    kartleggingssporsmalQueryKeys.kartleggingssporsmalKandidat(fnr),
    () => kartleggingssporsmalKandidatResponseDTOs,
  );
};

const mockKartleggingssporsmalSvar = (
  kartleggingssporsmalSvarResponseDTO: KartleggingssporsmalSvarResponseDTO | null,
  kandidatUuid: string,
) => {
  queryClient.setQueryData(
    kartleggingssporsmalQueryKeys.kartleggingssporsmalSvar(kandidatUuid),
    () => kartleggingssporsmalSvarResponseDTO,
  );
};

const mockGjentakendeFravar = (hasGjentakendeSykefravar: boolean) =>
  queryClient.setQueryData(
    oppfolgingstilfellePersonQueryKeys.oppfolgingstilfelleperson(
      ARBEIDSTAKER_DEFAULT.personIdent,
    ),
    () => {
      return {
        ...oppfolgingstilfellePersonMock,
        hasGjentakendeSykefravar: hasGjentakendeSykefravar,
      };
    },
  );

const mockEnabledToggles = (enabledToggles: ToggleNames[]) =>
  queryClient.setQueryData(
    unleashQueryKeys.toggles(
      BEHANDLENDE_ENHET_DEFAULT.enhetId,
      VEILEDER_IDENT_DEFAULT,
    ),
    () => ({
      ...mockUnleashTogglesOffResponse,
      ...enabledToggles.reduce((accumulator, toggleName) => {
        return { ...accumulator, [toggleName]: true };
      }, {}),
    }),
  );

const renderKartleggingssporsmal = () => {
  renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{
          valgtEnhet: BEHANDLENDE_ENHET_DEFAULT.enhetId,
          setValgtEnhet: () => void 0,
        }}
      >
        <KartleggingssporsmalSide />
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    `${appRoutePath}/kartleggingssporsmal`,
    [`${appRoutePath}/kartleggingssporsmal`],
  );
};

describe("Kartleggingssporsmal", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
    queryClient.setQueryData(
      brukerQueryKeys.kontaktinfo(ARBEIDSTAKER_DEFAULT.personIdent),
      () => kontaktinformasjonMock,
    );
    mockEnabledToggles([]);
  });

  it("Sykmeldt is not kandidat", () => {
    mockKartleggingssporsmalKandidat(null, ARBEIDSTAKER_DEFAULT.personIdent);

    renderKartleggingssporsmal();

    expect(
      screen.getByText("Den sykmeldte har ikke mottatt kartleggingsspørsmål", {
        exact: false,
      }),
    ).to.exist;
  });

  it("Sykmeldt is kandidat and has not answered questions", () => {
    mockKartleggingssporsmalKandidat(
      kartleggingIsKandidatAndReceivedQuestions,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );

    renderKartleggingssporsmal();

    expect(screen.queryByText("Den sykmeldte har ikke svart")).to.exist;
    expect(screen.queryByText("Spørsmålene ble sendt", { exact: false })).to
      .exist;
    expect(
      screen.queryByRole("link", {
        name: /Slik ser spørsmålene ut for den sykmeldte/,
      }),
    ).to.not.exist;
    expect(
      screen.queryByText("Ved manglende svar vil vi automatisk sende", {
        exact: false,
      }),
    ).to.exist;
    expect(
      screen.queryByText(
        "Svarene skal hjelpe deg å tidlig identifisere sykmeldte med risiko for langtidsfravær eller fare for å falle ut av arbeidslivet.",
      ),
    ).to.exist;

    expect(queryButton("Lagre vurdering, fjern oppgaven")).to.not.exist;
  });

  it("Sykmeldt is kandidat and shows syketilfellehistorikk", () => {
    mockKartleggingssporsmalKandidat(
      kartleggingIsKandidatAndReceivedQuestions,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );

    renderKartleggingssporsmal();

    expect(
      screen.getByRole("heading", {
        name: "Sykefraværhistorikk",
      }),
    ).to.exist;

    const historikk = screen.getByRole("heading", {
      name: "Sykefraværhistorikk",
    });
    const container = historikk.closest("section") ?? historikk.parentElement!;
    const scoped = within(container);

    const currentTilfelleStart = addWeeks(new Date(), -40);
    const currentTilfelleEnd = addWeeks(new Date(), 20);

    expect(
      scoped.getByText(
        `${formatNumericDate(currentTilfelleStart)} - ${formatNumericDate(currentTilfelleEnd)}`,
      ),
    ).to.exist;
    expect(scoped.getByText("21.02.2020 - 10.12.2020")).to.exist;
    expect(scoped.getByText("06.06.2019 - 21.01.2020")).to.exist;

    expect(scoped.getAllByText("(48 uker)").length).to.equal(2);
    expect(scoped.getByText("(25 uker)")).to.exist;

    expect(scoped.getByText("R28")).to.exist;
    expect(scoped.getAllByAltText("Medisinskrin").length).to.be.greaterThan(0);
  });

  it("Sykmeldt is kandidat, but was not varslet (kandidat pre-pilot)", () => {
    const kandidatNotVarslet = {
      ...kartleggingIsKandidatAndReceivedQuestions,
      varsletAt: null,
    };
    mockKartleggingssporsmalKandidat(
      kandidatNotVarslet,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );

    renderKartleggingssporsmal();

    expect(
      screen.getByText("Den sykmeldte har ikke mottatt kartleggingsspørsmål", {
        exact: false,
      }),
    ).to.exist;
  });

  it("venter med å vise siden til kontaktinformasjon er hentet", () => {
    mockKartleggingssporsmalKandidat(
      kartleggingIsKandidatAndReceivedQuestions,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );
    queryClient.removeQueries({
      queryKey: brukerQueryKeys.kontaktinfo(ARBEIDSTAKER_DEFAULT.personIdent),
    });
    mockServer.use(
      http.get(`*${SYFOPERSON_ROOT}/person/kontaktinformasjon`, async () => {
        await delay("infinite");
        return HttpResponse.json(kontaktinformasjonMock);
      }),
    );

    renderKartleggingssporsmal();

    expect(screen.queryByText("Den sykmeldte har ikke svart")).to.not.exist;
  });

  it("Sykmeldt is kandidat, is reservert, and has not answered questions", () => {
    mockKartleggingssporsmalKandidat(
      kartleggingIsKandidatAndReceivedQuestions,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );
    const kontaktinfo = {
      ...kontaktinformasjonMock,
      skalHaVarsel: false,
    };
    queryClient.setQueryData(
      brukerQueryKeys.kontaktinfo(ARBEIDSTAKER_DEFAULT.personIdent),
      () => kontaktinfo,
    );

    renderKartleggingssporsmal();

    expect(screen.getByText("Den sykmeldte har ikke svart")).to.exist;
    expect(screen.getByText("Spørsmålene ble sendt", { exact: false })).to
      .exist;
    expect(
      screen.queryByRole("link", {
        name: /Slik ser spørsmålene ut for den sykmeldte/,
      }),
    ).to.not.exist;
    expect(
      screen.getByText(
        "Den sykmeldte er ikke pålagt å svare. Det skal derfor ikke sendes forhåndsvarsel for brudd på folketrygdloven § 8-8 dersom det ikke kommer inn et svar.",
      ),
    ).to.exist;
    expect(screen.getByText("Brukeren er reservert fra digital kommunikasjon"))
      .to.exist;

    expect(queryButton("Lagre vurdering, fjern oppgaven")).to.not.exist;
  });

  it("Sykmeldt is kandidat and has answered questions", () => {
    mockKartleggingssporsmalKandidat(
      kartleggingIsKandidatAndAnsweredQuestions,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );
    mockKartleggingssporsmalSvar(
      kartleggingssporsmalFlervalgV1Answered,
      kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
    );

    renderKartleggingssporsmal();

    expect(screen.queryByText("Den sykmeldte svarte", { exact: false })).to
      .exist;
    expect(screen.queryByText("Spørsmålene ble sendt", { exact: false })).to
      .exist;
    expect(
      screen
        .getByRole("link", {
          name: /Slik ser spørsmålene ut for den sykmeldte/,
        })
        .getAttribute("href"),
    ).to.equal("https://demo.ekstern.dev.nav.no/syk/kartleggingssporsmal");
    expect(screen.getAllByRole("radiogroup").length).toBeGreaterThan(0);

    expect(
      screen.getAllByRole("radiogroup", {
        name: RegExp(
          "Hvor sannsynlig er det at du kommer tilbake i jobben du ble sykmeldt fra?",
        ),
      })[0],
    ).to.exist;
    expect(
      screen.getByRole("radio", {
        name: "Jeg er usikker",
        checked: true,
      }),
    ).to.exist;

    expect(
      screen.getAllByRole("radiogroup", {
        name: RegExp(
          "Hvordan vil du beskrive samarbeidet og relasjonen mellom deg og arbeidsgiveren din?",
        ),
      })[0],
    ).to.exist;
    expect(
      screen.getByRole("radio", {
        name: "Jeg opplever samarbeidet og relasjonen som dårlig",
        checked: true,
      }),
    ).to.exist;

    expect(
      screen.getAllByRole("radiogroup", {
        name: RegExp("Hvor lenge tror du at du kommer til å være sykmeldt?"),
      })[0],
    ).to.exist;
    expect(
      screen.getByRole("radio", {
        name: "Mindre enn seks måneder",
        checked: true,
      }),
    ).to.exist;

    expect(
      screen.queryByText(
        "Svarene skal hjelpe deg å tidlig identifisere sykmeldte med risiko for langtidsfravær eller fare for å falle ut av arbeidslivet.",
      ),
    ).to.exist;
    expect(screen.queryByText("Utdrag fra sykefraværet")).to.exist;

    expect(getButton("Lagre vurdering, fjern oppgaven")).to.exist;
  });

  it("Sykmeldt is kandidat and has answered FLERVALG_FRITEKST_V3 questions", () => {
    mockKartleggingssporsmalKandidat(
      kartleggingIsKandidatAndAnsweredQuestions,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );
    mockKartleggingssporsmalSvar(
      kartleggingssporsmalFlervalgFritekstV3Answered,
      kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
    );

    renderKartleggingssporsmal();

    expect(
      screen.getByText(
        "Hvordan ser du for deg muligheten for å komme tilbake til din nåværende jobb og stilling?",
      ),
    ).to.exist;
    expect(
      screen.getByText(
        "Jeg ser på det som utfordrende å komme tilbake til samme jobb og stilling",
      ),
    ).to.exist;

    expect(
      screen.getByText(
        "Beskriv hva som er utfordrende, og hva du tror kan hjelpe deg videre",
      ),
    ).to.exist;
    expect(
      screen.getByText(
        "Får du oppfølging av arbeidsgiveren din nå når du er sykmeldt?",
      ),
    ).to.exist;
    expect(
      screen.getByText(
        "Nei, jeg opplever manglende oppfølging og at tilpasninger er vanskelig.",
      ),
    ).to.exist;
    expect(
      screen.getByText(
        "Hva savner du i samarbeidet med arbeidsgiver for at du skal få bedre oppfølging?",
      ),
    ).to.exist;
    expect(screen.getByDisplayValue("Ingen tekst")).to.exist;

    expect(
      screen.queryByText(
        "Hvordan vil du beskrive samarbeidet og relasjonen mellom deg og arbeidsgiveren din?",
      ),
    ).to.not.exist;
  });

  it("Sykmeldt is ferdigbehandlet with vurdering", () => {
    mockKartleggingssporsmalKandidat(
      kartleggingssporsmalVurderingFerdigbehandlet,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );
    mockKartleggingssporsmalSvar(
      kartleggingssporsmalFlervalgV1Answered,
      kartleggingssporsmalVurderingFerdigbehandlet.kandidatUuid,
    );

    renderKartleggingssporsmal();

    expect(screen.queryByText("Den sykmeldte svarte", { exact: false })).to
      .exist;
    expect(screen.queryByText("Spørsmålene ble sendt", { exact: false })).to
      .exist;
    expect(screen.queryByText("Slik ser spørsmålene ut for den sykmeldte")).to
      .exist;

    expect(
      screen.queryByText(
        `Oppgaven er behandlet av ${VEILEDER_DEFAULT.fulltNavn()}`,
      ),
    ).to.exist;
    expect(screen.queryByText("Vurderingen er lagret")).to.not.exist;

    expect(
      screen.queryByText(
        `Jeg vurderer at den sykmeldte har risiko for langtidsfravær og behov for tidlig oppfølging`,
      ),
    ).to.exist;

    expect(screen.queryByText(`Dette er en begrunnelse for vurderingen.`)).to
      .exist;
  });

  describe("§ 14a-vurdering text", () => {
    const vurdertRisikoText =
      "Det er vurdert risiko for langtidsfravær. Da kan det være aktuelt å gjøre en § 14a-vurdering i";

    beforeEach(() => {
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingssporsmalVurderingFerdigbehandlet.kandidatUuid,
      );
    });

    it("is shown when ferdigbehandlet with vurdert risiko for langtidsfravær", () => {
      mockKartleggingssporsmalKandidat(
        kartleggingssporsmalVurderingFerdigbehandlet,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );

      renderKartleggingssporsmal();

      expect(screen.getByText(vurdertRisikoText, { exact: false })).to.exist;
    });

    it("is hidden when ferdigbehandlet without vurdert risiko for langtidsfravær", () => {
      const vurdering = kartleggingssporsmalVurderingFerdigbehandlet.vurdering;
      mockKartleggingssporsmalKandidat(
        {
          ...kartleggingssporsmalVurderingFerdigbehandlet,
          vurdering: vurdering && {
            ...vurdering,
            vurderingAlternativ: "IKKE_RISIKO_FOR_LANGTIDSFRAVAR",
          },
        },
        ARBEIDSTAKER_DEFAULT.personIdent,
      );

      renderKartleggingssporsmal();

      expect(screen.queryByText(vurdertRisikoText, { exact: false })).to.not
        .exist;
    });

    it("is hidden before vurdering is saved, even when risiko is selected", async () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );

      renderKartleggingssporsmal();

      await clickRadio(
        "Jeg vurderer at den sykmeldte har risiko for langtidsfravær og behov for tidlig oppfølging",
      );

      expect(screen.queryByText(vurdertRisikoText, { exact: false })).to.not
        .exist;
    });
  });

  describe("Evaluate answers to kartleggingsspørsmål with vurdering", () => {
    it("Submitting without choosing an option shows error message", async () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );
      stubVurderSvarError();

      renderKartleggingssporsmal();

      await clickButton("Lagre vurdering, fjern oppgaven");
      expect(await screen.findByText("Du må velge et alternativ")).to.exist;
    });

    it("API returning Ok will show success message", async () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );
      stubDefaultIsmeroppfolging();

      renderKartleggingssporsmal();

      await clickRadio(
        "Jeg vurderer at den sykmeldte har risiko for langtidsfravær og behov for tidlig oppfølging",
      );
      await clickButton("Lagre vurdering, fjern oppgaven");
      expect(await screen.findByText("Oppgaven er behandlet av Vetle Veileder"))
        .to.exist;
      expect(
        screen.getByRole("heading", {
          name: (name) => name.endsWith("Vurderingen er lagret"),
        }),
      ).to.exist;
    });

    it("Success message can be closed", async () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );
      stubDefaultIsmeroppfolging();
      renderKartleggingssporsmal();
      await clickRadio(
        "Jeg vurderer at den sykmeldte har risiko for langtidsfravær og behov for tidlig oppfølging",
      );
      await clickButton("Lagre vurdering, fjern oppgaven");
      await screen.findByText("Oppgaven er behandlet av Vetle Veileder");

      await clickButton("Lukk");

      expect(screen.queryByText("Vurderingen er lagret")).to.not.exist;
      expect(screen.getByText("Oppgaven er behandlet av Vetle Veileder")).to
        .exist;
    });

    it("API returning error will show error message", async () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );
      stubVurderSvarError();

      renderKartleggingssporsmal();

      await clickRadio(
        "Jeg vurderer at den sykmeldte har risiko for langtidsfravær og behov for tidlig oppfølging",
      );
      await clickButton("Lagre vurdering, fjern oppgaven");
      expect(
        await screen.findByText(
          "Det skjedde en uventet feil. Vennligst prøv igjen senere.",
        ),
      ).to.exist;
    });

    it("Begrunnelse is shown before any alternativ is selected", async () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1LowRiskAnswered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );

      renderKartleggingssporsmal();

      expect(
        await screen.findByRole("textbox", { name: "Begrunnelse (valgfritt)" }),
      ).to.exist;
    });

    it("Begrunnelse is prefilled from saved draft", async () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1LowRiskAnswered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );
      queryClient.setQueryData(
        draftQueryKeys.draft(
          "kartleggingssporsmal-vurdering",
          ARBEIDSTAKER_DEFAULT.personIdent,
        ),
        () => ({ begrunnelse: "Mellomlagret tekst" }),
      );

      renderKartleggingssporsmal();

      expect(
        (
          await screen.findByRole<HTMLTextAreaElement>("textbox", {
            name: "Begrunnelse (valgfritt)",
          })
        ).value,
      ).to.equal("Mellomlagret tekst");
    });

    it("Begrunnelse is optional, and submitting without one succeeds", async () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1LowRiskAnswered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );
      stubDefaultIsmeroppfolging();

      renderKartleggingssporsmal();

      await clickRadio(
        "Jeg vurderer at den sykmeldte har risiko for langtidsfravær og behov for tidlig oppfølging",
      );
      expect(
        (getTextInput("Begrunnelse (valgfritt)") as HTMLTextAreaElement).value,
      ).to.equal("");
      await clickButton("Lagre vurdering, fjern oppgaven");
      expect(await screen.findByText("Oppgaven er behandlet av Vetle Veileder"))
        .to.exist;
    });

    it("Submitting a begrunnelse longer than 200 characters shows error message", async () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );

      renderKartleggingssporsmal();

      await clickRadio(
        "Jeg vurderer at den sykmeldte har risiko for langtidsfravær og behov for tidlig oppfølging",
      );
      await changeTextInput(
        getTextInput("Begrunnelse (valgfritt)"),
        "a".repeat(201),
      );
      await clickButton("Lagre vurdering, fjern oppgaven");

      expect(
        await screen.findByText(
          "Begrunnelse kan ikke være lengre enn 200 tegn",
        ),
      ).to.exist;
    });
  });

  describe("Display information box above vurdering", () => {
    const hasGjentakendeSykefravar = "Den sykmeldte har gjentakende fravær";
    const noGjentakendeSykefravar = "Den sykmeldte har ikke gjentakende fravær";

    it("Shows hasGjentakendeSykefravarText when hasGjentakendeSykefravar is true", () => {
      mockGjentakendeFravar(true);
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );

      renderKartleggingssporsmal();

      expect(screen.queryByText(hasGjentakendeSykefravar)).to.exist;
      expect(screen.queryByText(noGjentakendeSykefravar)).to.not.exist;
    });

    it("Shows readmore for gjentakende sykefravær definition", () => {
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );

      renderKartleggingssporsmal();

      expect(
        screen.getByRole("button", { name: "Hva er gjentakende sykefravær?" }),
      ).to.exist;
      expect(
        screen.getByText(
          "Definisjonen på gjentakende sykefravær i Modia er enten:",
        ),
      );
    });

    it("Does not show hasGjentakendeSykefravarText when hasGjentakendeSykefravar is true", () => {
      mockGjentakendeFravar(false);
      mockKartleggingssporsmalKandidat(
        kartleggingIsKandidatAndAnsweredQuestions,
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );

      renderKartleggingssporsmal();

      expect(
        screen
          .getAllByRole("listitem")
          .some((item) => item.textContent?.includes(noGjentakendeSykefravar)),
      ).to.be.true;
      expect(screen.queryByText(hasGjentakendeSykefravar)).to.not.exist;
    });
  });

  describe("KartleggingssporsmalHistorikk", () => {
    const tidligereKandidatMedSvar: KartleggingssporsmalKandidatResponseDTO = {
      ...kartleggingssporsmalVurderingFerdigbehandlet,
      kandidatUuid: generateUUID(),
      svarAt: daysFromToday(-30),
      vurdering: {
        vurdertAt: daysFromToday(-25),
        vurdertBy: VEILEDER_DEFAULT.ident,
      },
    };

    const tidligereKandidatUtenSvar: KartleggingssporsmalKandidatResponseDTO = {
      ...kartleggingIsKandidatAndReceivedQuestions,
      kandidatUuid: generateUUID(),
      status: KandidatStatus.KANDIDAT,
      svarAt: null,
      vurdering: null,
    };

    it("renders nothing when there are no previous kandidater", () => {
      mockKartleggingssporsmalKandidater(
        [kartleggingIsKandidatAndAnsweredQuestions],
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );

      renderKartleggingssporsmal();

      expect(screen.queryByRole("heading", { level: 2, name: "Historikk" })).to
        .not.exist;
    });

    it("renders nothing when previous kandidater have not answered", () => {
      mockKartleggingssporsmalKandidater(
        [kartleggingIsKandidatAndAnsweredQuestions, tidligereKandidatUtenSvar],
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );

      renderKartleggingssporsmal();

      expect(screen.queryByRole("heading", { level: 2, name: "Historikk" })).to
        .not.exist;
    });

    it("renders historikk header when there are previous kandidater with svar", () => {
      mockKartleggingssporsmalKandidater(
        [kartleggingIsKandidatAndAnsweredQuestions, tidligereKandidatMedSvar],
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        tidligereKandidatMedSvar.kandidatUuid,
      );

      renderKartleggingssporsmal();

      expect(screen.queryByRole("heading", { level: 2, name: "Historikk" })).to
        .exist;
      expect(screen.getByText("Tidligere svar på kartleggingsspørsmål")).to
        .exist;
    });

    it("renders accordion with svar date as header", () => {
      mockKartleggingssporsmalKandidater(
        [kartleggingIsKandidatAndAnsweredQuestions, tidligereKandidatMedSvar],
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        kartleggingIsKandidatAndAnsweredQuestions.kandidatUuid,
      );
      mockKartleggingssporsmalSvar(
        kartleggingssporsmalFlervalgV1Answered,
        tidligereKandidatMedSvar.kandidatUuid,
      );

      renderKartleggingssporsmal();

      expect(
        screen.getAllByText("Sykmeldte svarte", { exact: false }).length,
      ).toBeGreaterThanOrEqual(1);
    });
  });
});
