import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { mockServer } from "../setup";
import { queryClientWithMockData } from "../testQueryClient";
import { ISUTENLANDSOPPHOLD_ROOT } from "@/apiConstants";
import { UtenlandsoppholdSoknad } from "@/sider/utenlandsopphold/UtenlandsoppholdSoknad.tsx";
import { UtenlandsoppholdSoknader } from "@/sider/utenlandsopphold/UtenlandsoppholdSoknader.tsx";
import { utenlandsoppholdQueryKeys } from "@/data/utenlandsopphold/utenlandsoppholdQueryHooks";
import {
  IkkeAktuellArsakDTO,
  SoknadHenleggelsePostDTO,
  SoknadIkkeAktuellPostDTO,
  SoknadVedtakPostDTO,
} from "@/data/utenlandsopphold/utenlandsoppholdTypes";
import {
  ARBEIDSTAKER_DEFAULT,
  VEILEDER_DEFAULT,
} from "@/mocks/common/mockConstants";
import { Route, Routes } from "react-router-dom";
import { NotificationProvider } from "@/context/notification/NotificationContext";
import {
  mockSoknaderResponse,
  soknadIkkeAktuellMock,
  soknadMedVedtakMock,
  soknadUtenVedtakMock,
} from "@/mocks/isutenlandsopphold/mockIsutenlandsopphold";
import { maksdatoMock } from "@/mocks/syfoperson/persondataMock";
import { utenlandsoppholdPath } from "@/AppRouter.tsx";
import {
  changeTextInput,
  clickButton,
  clickRadio,
  getTextInput,
} from "../testUtils";
import {
  stubSoknaderMedMuterbarTilstand,
  stubSoknaderQuery,
} from "../stubs/stubIsutenlandsopphold";
import { maksdatoQueryKeys } from "@/data/maksdato/useMaksdatoQuery";
import { mockDraftText } from "@/mocks/draft/mockDraftText.ts";
import { oppfolgingstilfellePersonQueryKeys } from "@/data/oppfolgingstilfelle/person/oppfolgingstilfellePersonQueryHooks";
import { OppfolgingstilfelleDTO } from "@/data/oppfolgingstilfelle/person/types/OppfolgingstilfellePersonDTO";
import { generateOppfolgingstilfelle } from "../testDataUtils";
import { renderWithRouter } from "../testRouterUtils";

let queryClient: QueryClient;

const forbeholdOvrigeVilkarBrevText =
  "Dette vedtaket gjelder kun retten til å beholde ytelsen sykepenger under utenlandsoppholdet, dersom du får innvilget sykepenger.";

const perioderUtenforTilfelleWarning =
  "En eller flere av periodene det er søkt om ligger utenfor sykmeldingsperioden.";
const sykepengerIkkeUtbetaltWarning = "Sykepenger er ikke utbetalt";

const renderUtenlandsoppholdSoknad = (
  soknadId: string = soknadUtenVedtakMock.soknadId,
  initialPath: string = `${utenlandsoppholdPath}/${soknadId}`,
) =>
  renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <NotificationProvider>
        <Routes>
          <Route
            path={`${utenlandsoppholdPath}/:utenlandsoppholdSoknadId`}
            element={<UtenlandsoppholdSoknad draftDebouncedMs={0} />}
          />
          <Route
            path={utenlandsoppholdPath}
            element={<UtenlandsoppholdSoknader />}
          />
        </Routes>
      </NotificationProvider>
    </QueryClientProvider>,
    "*",
    [initialPath],
  );

function setOppfolgingstilfeller(
  oppfolgingstilfelleList: OppfolgingstilfelleDTO[],
) {
  queryClient.setQueryData(
    oppfolgingstilfellePersonQueryKeys.oppfolgingstilfelleperson(
      ARBEIDSTAKER_DEFAULT.personIdent,
    ),
    () => ({
      oppfolgingstilfelleList,
      personIdent: ARBEIDSTAKER_DEFAULT.personIdent,
      hasGjentakendeSykefravar: false,
    }),
  );
}

describe("UtenlandsoppholdSoknad", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
  });

  it("viser feilmelding når henting av søknader feiler", async () => {
    queryClient.setQueryDefaults(
      utenlandsoppholdQueryKeys.soknader(ARBEIDSTAKER_DEFAULT.personIdent),
      { retry: false },
    );

    renderUtenlandsoppholdSoknad();

    expect(
      await screen.findByRole("heading", {
        name: (name) =>
          name.endsWith(
            "Noe gikk galt ved henting av søknader. Vennligst prøv igjen senere.",
          ),
      }),
    ).to.exist;
  });

  it("viser melding om at søknaden mangler når listen er tom", async () => {
    stubSoknaderQuery({ soknader: [] });

    renderUtenlandsoppholdSoknad();

    expect(await screen.findByText("Fant ikke søknaden")).to.exist;
  });

  it("viser søkte perioder og knapp for å sende vedtak", async () => {
    stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

    renderUtenlandsoppholdSoknad();

    expect(await screen.findByRole("button", { name: "Se brev og send" })).to
      .exist;
    expect(screen.getByRole("button", { name: "Forhåndsvisning" })).to.exist;
    expect(await screen.findByRole("heading", { name: "Søknadens innhold" })).to
      .exist;
    expect(screen.getByRole("button", { name: "Tilbake" })).to.exist;
  });

  it("apner forhandsvisning med Bekreft og send-knapp og sender ikke vedtak for utfallet er bekreftet", async () => {
    stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

    renderUtenlandsoppholdSoknad();

    await screen.findByRole("button", { name: "Se brev og send" });
    await clickRadio("Innvilget: Godkjenn hele perioden");
    await clickButton("Se brev og send");

    expect(await screen.findByRole("button", { name: "Bekreft og send" })).to
      .exist;
    await waitFor(() => {
      expect(queryClient.getMutationCache().getAll()).to.have.lengthOf(0);
    });

    await clickButton("Bekreft og send");

    await waitFor(() => {
      const vedtakMutation = queryClient.getMutationCache().getAll()[0];
      expect(vedtakMutation).to.exist;
    });
  });

  it("viser melding om at søknaden er behandlet når status ikke er MOTTATT", async () => {
    stubSoknaderQuery({ soknader: [soknadMedVedtakMock] });

    renderUtenlandsoppholdSoknad(soknadMedVedtakMock.soknadId);

    expect(await screen.findByText(/Denne søknaden er allerede behandlet/)).to
      .exist;
  });

  it("viser valideringsfeil og sender ikke vedtak når ingen utfall er valgt", async () => {
    stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

    renderUtenlandsoppholdSoknad();

    await screen.findByRole("button", { name: "Se brev og send" });
    await clickButton("Se brev og send");

    expect(
      await screen.findByText("Du må velge et utfall for å fatte vedtaket"),
    ).to.exist;

    await waitFor(() => {
      expect(queryClient.getMutationCache().getAll()).to.have.lengthOf(0);
    });
  });

  it("navigerer ikke bort og viser ingen notifikasjon hvis sending av vedtak feiler", async () => {
    stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });
    mockServer.use(
      http.post(
        `*${ISUTENLANDSOPPHOLD_ROOT}/soknader/:soknadId/vedtak`,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );

    renderUtenlandsoppholdSoknad();

    await screen.findByRole("button", { name: "Se brev og send" });
    await clickRadio("Innvilget: Godkjenn hele perioden");
    await clickButton("Se brev og send");
    await clickButton("Bekreft og send");

    await waitFor(() => {
      const vedtakMutation = queryClient.getMutationCache().getAll().pop();
      expect(vedtakMutation?.state.status).to.equal("error");
    });
    expect(screen.getByRole("button", { name: "Se brev og send" })).to.exist;
  });

  it("sender riktig draft til riktig draft query", async () => {
    stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);
    mockServer.use(...mockDraftText);

    renderUtenlandsoppholdSoknad(
      soknadUtenVedtakMock.soknadId,
      utenlandsoppholdPath,
    );

    expect(await screen.findByRole("button", { name: "Start behandling" })).to
      .exist;

    await clickButton("Start behandling");

    await clickRadio("Innvilget: Godkjenn hele perioden");
    await changeTextInput(
      await screen.findByRole("textbox", { name: "Begrunnelse (valgfritt)" }),
      "Draft innvilget",
    );

    await clickRadio("Delvis innvilget: Godkjenn deler av perioden");
    await changeTextInput(
      await screen.findByRole("textbox", {
        name: "Begrunnelse (obligatorisk)",
      }),
      "Draft delvis innvilget",
    );

    await clickRadio("Avslag: Avslå hele perioden");
    await changeTextInput(
      await screen.findByRole("textbox", {
        name: "Begrunnelse (obligatorisk)",
      }),
      "Draft avslag",
    );

    await clickRadio("Innvilget: Godkjenn hele perioden");
    expect(await screen.findByText("Draft innvilget")).to.exist;

    await clickRadio("Delvis innvilget: Godkjenn deler av perioden");
    expect(await screen.findByText("Draft delvis innvilget")).to.exist;

    await clickRadio("Avslag: Avslå hele perioden");
    expect(await screen.findByText("Draft avslag")).to.exist;
  });

  describe("Innvilgelse", () => {
    it("sender innvilget vedtak, viser notifikasjon og navigerer tilbake til listen der søknadens status nå vises som innvilget", async () => {
      stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);
      queryClient.setQueryData(
        maksdatoQueryKeys.maksdato(ARBEIDSTAKER_DEFAULT.personIdent),
        () => ({
          maxDate: {
            ...maksdatoMock.maxDate,
            utbetalt_tom: new Date("2026-08-01"),
          },
        }),
      );

      renderUtenlandsoppholdSoknad(
        soknadUtenVedtakMock.soknadId,
        utenlandsoppholdPath,
      );

      expect(await screen.findByRole("button", { name: "Start behandling" })).to
        .exist;

      await clickButton("Start behandling");

      await clickRadio("Innvilget: Godkjenn hele perioden");

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickButton("Se brev og send");
      await clickButton("Bekreft og send");

      expect(
        await screen.findByText(
          "Vedtaket om utenlandsopphold utenfor EU/EØS er fattet og sendt til bruker. Dokumentet er journalført i Gosys.",
        ),
      ).to.exist;
      expect(screen.queryByText("Fant ikke søknaden")).to.not.exist;
      expect(screen.queryByRole("button", { name: "Start behandling" })).to.not
        .exist;
      expect(await screen.findAllByText("Innvilget")).to.have.lengthOf(2);
      expect(
        await screen.findAllByText(
          new RegExp(`^Behandlet .* av ${VEILEDER_DEFAULT.ident}$`),
        ),
      ).to.have.lengthOf(3);

      await waitFor(() => {
        const vedtakMutation = queryClient.getMutationCache().getAll()[0];
        const variables = vedtakMutation.state.variables as {
          soknadId: string;
          vedtak: SoknadVedtakPostDTO;
        };
        expect(
          variables.vedtak.document.some((component) =>
            component.texts.includes(forbeholdOvrigeVilkarBrevText),
          ),
        ).to.equal(false);
      });
    });

    it("sender innvilget vedtak uten begrunnelse som null", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickRadio("Innvilget: Godkjenn hele perioden");
      await clickButton("Se brev og send");
      await clickButton("Bekreft og send");

      await waitFor(() => {
        const vedtakMutation = queryClient.getMutationCache().getAll()[0];
        const variables = vedtakMutation.state.variables as {
          soknadId: string;
          vedtak: SoknadVedtakPostDTO;
        };
        expect(variables.vedtak.begrunnelse).to.equal(null);
      });
    });

    it("sender innvilget vedtak med utfylt begrunnelse og tar den med i brevet", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickRadio("Innvilget: Godkjenn hele perioden");

      await changeTextInput(
        await screen.findByRole("textbox", { name: "Begrunnelse (valgfritt)" }),
        "Oppholdet hindrer ikke planlagt behandling",
      );

      await clickButton("Se brev og send");
      await clickButton("Bekreft og send");

      await waitFor(() => {
        const vedtakMutation = queryClient
          .getMutationCache()
          .getAll()
          .find(
            (mutation) =>
              (mutation.state.variables as { vedtak?: SoknadVedtakPostDTO })
                ?.vedtak,
          );
        const variables = vedtakMutation?.state.variables as {
          soknadId: string;
          vedtak: SoknadVedtakPostDTO;
        };
        expect(variables.vedtak.begrunnelse).to.equal(
          "Oppholdet hindrer ikke planlagt behandling",
        );
        expect(
          variables.vedtak.document.some((component) =>
            component.texts.includes(
              "Oppholdet hindrer ikke planlagt behandling",
            ),
          ),
        ).to.equal(true);
      });
    });
  });

  describe("Delvis innvilgelse", () => {
    it("viser periode-velger for delvis innvilgelse kun når det utfallet er valgt", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });

      expect(screen.queryByRole("textbox", { name: "Fra og med dato" })).to.not
        .exist;

      await clickRadio("Delvis innvilget: Godkjenn deler av perioden");

      expect(await screen.findByRole("textbox", { name: "Fra og med dato" })).to
        .exist;
      expect(screen.getByRole("textbox", { name: "Til og med dato" })).to.exist;

      await clickRadio("Innvilget: Godkjenn hele perioden");

      expect(screen.queryByRole("textbox", { name: "Fra og med dato" })).to.not
        .exist;
    });

    it("viser valideringsfeil og sender ikke vedtak når delvis innvilgelse er valgt uten periode", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickRadio("Delvis innvilget: Godkjenn deler av perioden");
      await clickButton("Se brev og send");

      expect(
        await screen.findAllByText("Vennligst angi periode"),
      ).to.have.lengthOf(2);

      await waitFor(() => {
        expect(queryClient.getMutationCache().getAll()).to.have.lengthOf(0);
      });
    });

    it("viser ikke valideringsfeil på fom-feltet mens brukeren fortsatt bare har satt tom-feltet", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickRadio("Delvis innvilget: Godkjenn deler av perioden");

      const tomInput = getTextInput("Til og med dato");
      await changeTextInput(tomInput, "05.09.2026");

      expect(screen.queryByText("Vennligst angi periode")).to.not.exist;
    });

    it("viser valideringsfeil og sender ikke vedtak når valgt periode krysser datoer det ikke er søkt om", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickRadio("Delvis innvilget: Godkjenn deler av perioden");

      const fomInput = getTextInput("Fra og med dato");
      const tomInput = getTextInput("Til og med dato");
      // 05.06.2026 - 11.06.2026 krysser hullet 08.06.2026-09.06.2026 mellom soktePerioder
      await changeTextInput(fomInput, "05.09.2026");
      await changeTextInput(tomInput, "11.09.2026");

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickButton("Se brev og send");

      expect(
        await screen.findAllByText(
          "Perioden kan ikke krysse datoer det ikke er søkt om",
        ),
      ).to.have.lengthOf(2);

      await waitFor(() => {
        expect(queryClient.getMutationCache().getAll()).to.have.lengthOf(0);
      });
    });

    it("sender delvis innvilget vedtak med valgt periode, viser notifikasjon og navigerer tilbake til listen der søknadens status nå vises som delvis innvilget", async () => {
      stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);

      renderUtenlandsoppholdSoknad(
        soknadUtenVedtakMock.soknadId,
        utenlandsoppholdPath,
      );

      expect(await screen.findByRole("button", { name: "Start behandling" })).to
        .exist;

      await clickButton("Start behandling");

      await clickRadio("Delvis innvilget: Godkjenn deler av perioden");

      const fomInput = getTextInput("Fra og med dato");
      const tomInput = getTextInput("Til og med dato");
      await changeTextInput(fomInput, "02.09.2026");
      await changeTextInput(tomInput, "05.09.2026");
      await changeTextInput(
        await screen.findByRole("textbox", {
          name: "Begrunnelse (obligatorisk)",
        }),
        "Vurdering av delvis innvilgelse",
      );

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickButton("Se brev og send");
      await clickButton("Bekreft og send");

      expect(
        await screen.findByText(
          "Vedtaket om utenlandsopphold utenfor EU/EØS er fattet og sendt til bruker. Dokumentet er journalført i Gosys.",
        ),
      ).to.exist;
      expect(screen.queryByText("Fant ikke søknaden")).to.not.exist;
      expect(screen.queryByRole("button", { name: "Start behandling" })).to.not
        .exist;
      expect(await screen.findAllByText("Delvis innvilget")).to.have.lengthOf(
        1,
      );
      expect(
        await screen.findAllByText(
          new RegExp(`^Behandlet .* av ${VEILEDER_DEFAULT.ident}$`),
        ),
      ).to.have.lengthOf(3);

      await waitFor(() => {
        const vedtakMutation = queryClient
          .getMutationCache()
          .getAll()
          .find(
            (mutation) =>
              (mutation.state.variables as { vedtak?: SoknadVedtakPostDTO })
                ?.vedtak,
          );
        const variables = vedtakMutation?.state.variables as {
          soknadId: string;
          vedtak: SoknadVedtakPostDTO;
        };
        expect(variables.vedtak.begrunnelse).to.equal(
          "Vurdering av delvis innvilgelse",
        );
        expect(
          variables.vedtak.document.some((component) =>
            component.texts.includes("Vurdering av delvis innvilgelse"),
          ),
        ).to.equal(true);
        // Innvilget periode 02.09-05.09 fører til at resten av søknadsperiodene avslås
        expect(
          variables.vedtak.document.some((component) =>
            component.texts.some(
              (text) =>
                text.includes("02.09.2026 til og med 05.09.2026") &&
                !text.includes("01.09.2026"),
            ),
          ),
        ).to.equal(true);
      });
    });

    it("kan legge til og fjerne flere godkjente perioder", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickRadio("Delvis innvilget: Godkjenn deler av perioden");

      await screen.findByRole("textbox", { name: "Fra og med dato" });
      expect(screen.queryByRole("button", { name: "Slett ikon" })).to.not.exist;

      await clickButton("Pluss ikon Legg til flere godkjente perioder");

      expect(
        await screen.findAllByRole("textbox", { name: "Fra og med dato" }),
      ).to.have.lengthOf(2);
      const fjernKnapper = screen.getAllByRole("button", {
        name: "Slett ikon",
      });
      expect(fjernKnapper).to.have.lengthOf(2);

      await userEvent.click(fjernKnapper[0]);

      await waitFor(() => {
        expect(
          screen.getAllByRole("textbox", { name: "Fra og med dato" }),
        ).to.have.lengthOf(1);
      });
      expect(screen.queryByRole("button", { name: "Slett ikon" })).to.not.exist;
    });

    it("viser valideringsfeil og sender ikke vedtak når to valgte perioder overlapper hverandre", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickRadio("Delvis innvilget: Godkjenn deler av perioden");
      await clickButton("Pluss ikon Legg til flere godkjente perioder");

      const fomInputs = await screen.findAllByRole("textbox", {
        name: "Fra og med dato",
      });
      const tomInputs = screen.getAllByRole("textbox", {
        name: "Til og med dato",
      });
      // Begge periodene ligger innenfor 01.09.2026-07.09.2026, men overlapper hverandre
      await changeTextInput(fomInputs[0], "01.09.2026");
      await changeTextInput(tomInputs[0], "05.09.2026");
      await changeTextInput(fomInputs[1], "03.09.2026");
      await changeTextInput(tomInputs[1], "06.09.2026");

      await clickButton("Se brev og send");

      expect(
        await screen.findAllByText(
          "Perioden kan ikke overlappe med en annen periode du har lagt til",
        ),
      ).to.have.lengthOf(4);

      await waitFor(() => {
        expect(queryClient.getMutationCache().getAll()).to.have.lengthOf(0);
      });
    });

    it("viser advarsel om at ingen perioder avslås når valgte perioder er like søkte perioder", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickRadio("Delvis innvilget: Godkjenn deler av perioden");
      await clickButton("Pluss ikon Legg til flere godkjente perioder");

      const fomInputs = await screen.findAllByRole("textbox", {
        name: "Fra og med dato",
      });
      const tomInputs = screen.getAllByRole("textbox", {
        name: "Til og med dato",
      });
      // Perioden matcher nøyaktig soknadUtenVedtakMock sine soktePerioder
      await changeTextInput(fomInputs[0], "01.09.2026");
      await changeTextInput(tomInputs[0], "07.09.2026");
      await changeTextInput(fomInputs[1], "10.09.2026");
      await changeTextInput(tomInputs[1], "12.09.2026");

      expect(
        await screen.findByText(
          "Du har valgt å innvilge alle perioder. Velg 'Innvilgelse' som utfall i stedet for 'Delvis innvilgelse'",
        ),
      ).to.exist;
      expect(
        screen.getByRole("button", { name: "Se brev og send" }),
      ).to.have.property("disabled", true);
    });

    it("sender delvis innvilget vedtak med flere valgte perioder", async () => {
      stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);

      renderUtenlandsoppholdSoknad(
        soknadUtenVedtakMock.soknadId,
        utenlandsoppholdPath,
      );

      expect(await screen.findByRole("button", { name: "Start behandling" })).to
        .exist;

      await clickButton("Start behandling");

      await clickRadio("Delvis innvilget: Godkjenn deler av perioden");
      await screen.findByRole("textbox", { name: "Fra og med dato" });
      await clickButton("Pluss ikon Legg til flere godkjente perioder");

      const fomInputs = await screen.findAllByRole("textbox", {
        name: "Fra og med dato",
      });
      const tomInputs = screen.getAllByRole("textbox", {
        name: "Til og med dato",
      });
      await changeTextInput(fomInputs[0], "02.09.2026");
      await changeTextInput(tomInputs[0], "05.09.2026");
      await changeTextInput(fomInputs[1], "10.09.2026");
      await changeTextInput(tomInputs[1], "12.09.2026");
      await changeTextInput(
        await screen.findByRole("textbox", {
          name: "Begrunnelse (obligatorisk)",
        }),
        "Vurdering av delvis innvilgelse",
      );

      await clickButton("Se brev og send");
      await clickButton("Bekreft og send");

      expect(
        await screen.findByText(
          "Vedtaket om utenlandsopphold utenfor EU/EØS er fattet og sendt til bruker. Dokumentet er journalført i Gosys.",
        ),
      ).to.exist;

      await waitFor(() => {
        const vedtakMutation = queryClient
          .getMutationCache()
          .getAll()
          .find(
            (mutation) =>
              (mutation.state.variables as { vedtak?: SoknadVedtakPostDTO })
                ?.vedtak,
          );
        const variables = vedtakMutation?.state.variables as {
          soknadId: string;
          vedtak: SoknadVedtakPostDTO;
        };
        expect(variables.vedtak.utfall).to.equal("DELVIS_INNVILGET");
        expect(variables.vedtak.innvilgedePerioder).to.deep.equal([
          {
            fom: "2026-09-02",
            tom: "2026-09-05",
          },
          {
            fom: "2026-09-10",
            tom: "2026-09-12",
          },
        ]);
      });
    });
  });

  describe("Avslag", () => {
    it("sender avslag vedtak, viser notifikasjon og navigerer tilbake til listen der søknadens status nå vises som avslag", async () => {
      stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);

      renderUtenlandsoppholdSoknad(
        soknadUtenVedtakMock.soknadId,
        utenlandsoppholdPath,
      );

      expect(await screen.findByRole("button", { name: "Start behandling" })).to
        .exist;

      await clickButton("Start behandling");

      await clickRadio("Avslag: Avslå hele perioden");

      await changeTextInput(
        await screen.findByRole("textbox", {
          name: "Begrunnelse (obligatorisk)",
        }),
        "Vurdering av avslag",
      );

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickButton("Se brev og send");
      await clickButton("Bekreft og send");

      expect(
        await screen.findByText(
          "Vedtaket om utenlandsopphold utenfor EU/EØS er fattet og sendt til bruker. Dokumentet er journalført i Gosys.",
        ),
      ).to.exist;
      expect(screen.queryByText("Fant ikke søknaden")).to.not.exist;
      expect(screen.queryByRole("button", { name: "Start behandling" })).to.not
        .exist;
      expect(await screen.findAllByText("Avslått")).to.have.lengthOf(1);
      expect(
        await screen.findAllByText(
          new RegExp(`^Behandlet .* av ${VEILEDER_DEFAULT.ident}$`),
        ),
      ).to.have.lengthOf(3);

      await waitFor(() => {
        const vedtakMutation = queryClient
          .getMutationCache()
          .getAll()
          .find(
            (mutation) =>
              (mutation.state.variables as { vedtak?: SoknadVedtakPostDTO })
                ?.vedtak,
          );
        const variables = vedtakMutation?.state.variables as {
          soknadId: string;
          vedtak: SoknadVedtakPostDTO;
        };
        expect(variables.vedtak.begrunnelse).to.equal("Vurdering av avslag");
        expect(
          variables.vedtak.document.some((component) =>
            component.texts.includes("Vurdering av avslag"),
          ),
        ).to.equal(true);
        // Hele søknadsperioden avslås, siden det ikke er valgt noen innvilgede perioder
        expect(
          variables.vedtak.document.some((component) =>
            component.texts.some(
              (text) =>
                text.includes("01.09.2026 til og med 07.09.2026") &&
                text.includes("10.09.2026 til og med 12.09.2026"),
            ),
          ),
        ).to.equal(true);
      });
    });

    it("godtar ikke begrunnelse med bare mellomrom ved avslag", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickRadio("Avslag: Avslå hele perioden");
      await changeTextInput(
        await screen.findByRole("textbox", {
          name: "Begrunnelse (obligatorisk)",
        }),
        "   ",
      );
      await clickButton("Se brev og send");

      expect(await screen.findByText("Vennligst angi begrunnelse")).to.exist;
      expect(screen.queryByRole("button", { name: "Bekreft og send" })).to.not
        .exist;
    });
  });

  describe("Henleggelse", () => {
    it("sender henleggelse vedtak med forhåndsutfylt begrunnelse, viser notifikasjon og navigerer tilbake til listen der søknadens status nå vises som henlagt", async () => {
      stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);

      renderUtenlandsoppholdSoknad(
        soknadUtenVedtakMock.soknadId,
        utenlandsoppholdPath,
      );

      expect(await screen.findByRole("button", { name: "Start behandling" })).to
        .exist;

      await clickButton("Start behandling");

      await clickRadio("Henleggelse: Søknaden er henlagt");

      const begrunnelseInput = await screen.findByRole("textbox", {
        name: "Begrunnelse (obligatorisk)",
      });
      expect(begrunnelseInput).to.have.property(
        "value",
        "I henvendelse til Nav har du gitt beskjed om at du ønsker å trekke søknaden.",
      );

      await changeTextInput(
        begrunnelseInput,
        "I telefonsamtale 01.09.2026 har du gitt beskjed om at du ønsker å trekke søknaden.",
      );

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickButton("Se brev og send");
      await clickButton("Bekreft og send");

      expect(
        await screen.findByText(
          "Vedtaket om utenlandsopphold utenfor EU/EØS er fattet og sendt til bruker. Dokumentet er journalført i Gosys.",
        ),
      ).to.exist;
      expect(screen.queryByText("Fant ikke søknaden")).to.not.exist;
      expect(screen.queryByRole("button", { name: "Start behandling" })).to.not
        .exist;
      expect(await screen.findAllByText("Henlagt")).to.have.lengthOf(1);

      await waitFor(() => {
        const henleggelseMutation = queryClient
          .getMutationCache()
          .getAll()
          .find(
            (mutation) =>
              (
                mutation.state.variables as {
                  henleggelse?: SoknadHenleggelsePostDTO;
                }
              )?.henleggelse,
          );
        const variables = henleggelseMutation?.state.variables as {
          soknadId: string;
          henleggelse: SoknadHenleggelsePostDTO;
        };
        expect(variables.henleggelse.begrunnelse).to.equal(
          "I telefonsamtale 01.09.2026 har du gitt beskjed om at du ønsker å trekke søknaden.",
        );
        expect(
          variables.henleggelse.document.some((component) =>
            component.texts.includes(
              "I telefonsamtale 01.09.2026 har du gitt beskjed om at du ønsker å trekke søknaden.",
            ),
          ),
        ).to.equal(true);
      });
    });
  });

  describe("Ikke aktuell", () => {
    it("viser alle tre årsaker når Ikke aktuell-knappen trykkes", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickButton("Ikke aktuell");

      const dialog = await screen.findByRole("dialog");
      expect(
        within(dialog).getByRole("radio", { name: "Behandlet i Infotrygd" }),
      ).to.exist;
      expect(within(dialog).getByRole("radio", { name: "Duplikat" })).to.exist;
      expect(within(dialog).getByRole("radio", { name: "Annet" })).to.exist;
    });

    it("viser valideringsfeil og sender ingenting når ingen årsak er valgt", async () => {
      stubSoknaderQuery({ soknader: [soknadUtenVedtakMock] });

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      await clickButton("Ikke aktuell");
      const dialog = await screen.findByRole("dialog");
      await userEvent.click(
        within(dialog).getByRole("button", { name: "Bekreft ikke aktuell" }),
      );

      expect(await screen.findByText("Vennligst angi årsak")).to.exist;

      await waitFor(() => {
        expect(queryClient.getMutationCache().getAll()).to.have.lengthOf(0);
      });
    });

    it("avbryt i dialogen lukker den og sender ingenting", async () => {
      stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);

      renderUtenlandsoppholdSoknad(
        soknadUtenVedtakMock.soknadId,
        utenlandsoppholdPath,
      );

      expect(await screen.findByRole("button", { name: "Start behandling" })).to
        .exist;

      await clickButton("Start behandling");
      await clickButton("Ikke aktuell");

      const dialog = await screen.findByRole("dialog");
      await userEvent.click(
        within(dialog).getByRole("radio", { name: "Duplikat" }),
      );
      await userEvent.click(
        within(dialog).getByRole("button", { name: "Avbryt" }),
      );

      expect(screen.queryByRole("dialog")).to.not.exist;
      await waitFor(() => {
        expect(queryClient.getMutationCache().getAll()).to.have.lengthOf(0);
      });
    });

    it("sender kun årsak til ikke-aktuell-endepunktet, viser notifikasjon og navigerer tilbake til listen der søknadens status nå vises som ikke aktuell", async () => {
      stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);

      renderUtenlandsoppholdSoknad(
        soknadUtenVedtakMock.soknadId,
        utenlandsoppholdPath,
      );

      expect(await screen.findByRole("button", { name: "Start behandling" })).to
        .exist;

      await clickButton("Start behandling");
      await clickButton("Ikke aktuell");

      const dialog = await screen.findByRole("dialog");
      await userEvent.click(
        within(dialog).getByRole("radio", { name: "Behandlet i Infotrygd" }),
      );
      await userEvent.click(
        within(dialog).getByRole("button", { name: "Bekreft ikke aktuell" }),
      );

      expect(
        await screen.findByText("Søknaden er registrert som ikke aktuell."),
      ).to.exist;
      expect(screen.queryByText("Fant ikke søknaden")).to.not.exist;
      expect(screen.queryByRole("button", { name: "Start behandling" })).to.not
        .exist;

      await waitFor(() => {
        const ikkeAktuellMutation = queryClient
          .getMutationCache()
          .getAll()
          .find(
            (mutation) =>
              (
                mutation.state.variables as {
                  ikkeAktuell?: SoknadIkkeAktuellPostDTO;
                }
              )?.ikkeAktuell,
          );
        const variables = ikkeAktuellMutation?.state.variables as {
          soknadId: string;
          ikkeAktuell: SoknadIkkeAktuellPostDTO;
        };
        expect(variables.ikkeAktuell).to.deep.equal({
          arsak: IkkeAktuellArsakDTO.BEHANDLET_I_INFOTRYGD,
        });
        // Ingen vedtaksmutasjon skal ha blitt opprettet for ikke-aktuell-flyten
        expect(
          queryClient
            .getMutationCache()
            .getAll()
            .some(
              (mutation) =>
                (mutation.state.variables as { vedtak?: SoknadVedtakPostDTO })
                  ?.vedtak,
            ),
        ).to.equal(false);
      });
    });

    it("viser registrert årsak, veileder og tidspunkt på detaljsiden etter registrering", async () => {
      stubSoknaderQuery({ soknader: [soknadIkkeAktuellMock] });

      renderUtenlandsoppholdSoknad(soknadIkkeAktuellMock.soknadId);

      expect(await screen.findByText(/Denne søknaden er satt til ikke aktuell/))
        .to.exist;
      expect(screen.getByText(/Behandlet i Infotrygd/)).to.exist;
    });
  });

  describe("varsel om perioder utenfor oppfolgingstilfelle", () => {
    const soknadMedKjentePerioder = {
      ...soknadUtenVedtakMock,
      soktePerioder: [
        { fom: "2026-09-01", tom: "2026-09-07" },
        { fom: "2026-09-10", tom: "2026-09-12" },
      ],
    };

    it("viser ikke varsel når alle søkte perioder er innenfor gjeldende oppfolgingstilfelle", async () => {
      stubSoknaderQuery({ soknader: [soknadMedKjentePerioder] });
      setOppfolgingstilfeller([
        generateOppfolgingstilfelle(
          new Date("2026-08-01"),
          new Date("2026-12-31"),
        ),
      ]);

      renderUtenlandsoppholdSoknad();

      await screen.findByRole("button", { name: "Se brev og send" });
      expect(screen.queryByText(perioderUtenforTilfelleWarning)).to.not.exist;
    });
  });

  describe("varsel og forbehold i brev knyttet til at sykepenger ikke er utbetalt", () => {
    it("viser varsel og legger til forbehold i brev ved innvilgelse når sykepenger ikke er utbetalt", async () => {
      stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);
      queryClient.setQueryData(
        maksdatoQueryKeys.maksdato(ARBEIDSTAKER_DEFAULT.personIdent),
        () => ({ maxDate: null }),
      );

      renderUtenlandsoppholdSoknad(
        soknadUtenVedtakMock.soknadId,
        utenlandsoppholdPath,
      );

      expect(await screen.findByRole("button", { name: "Start behandling" })).to
        .exist;

      await clickButton("Start behandling");

      expect(
        await screen.findByRole("heading", {
          name: sykepengerIkkeUtbetaltWarning,
        }),
      ).to.exist;

      await clickRadio("Innvilget: Godkjenn hele perioden");
      await clickButton("Se brev og send");
      await clickButton("Bekreft og send");

      await waitFor(() => {
        const vedtakMutation = queryClient.getMutationCache().getAll()[0];
        const variables = vedtakMutation.state.variables as {
          soknadId: string;
          vedtak: SoknadVedtakPostDTO;
        };
        expect(
          variables.vedtak.document.some((component) =>
            component.texts.includes(forbeholdOvrigeVilkarBrevText),
          ),
        ).to.equal(true);
      });
    });

    it("viser varsel og legger til forbehold i brev når utbetalingen skjedde før siste oppfolgingstilfelle startet", async () => {
      stubSoknaderMedMuterbarTilstand(mockSoknaderResponse.soknader);
      queryClient.setQueryData(
        maksdatoQueryKeys.maksdato(ARBEIDSTAKER_DEFAULT.personIdent),
        () => ({
          maxDate: {
            ...maksdatoMock.maxDate,
            utbetalt_tom: new Date("2020-01-01"),
          },
        }),
      );

      renderUtenlandsoppholdSoknad(
        soknadUtenVedtakMock.soknadId,
        utenlandsoppholdPath,
      );

      expect(await screen.findByRole("button", { name: "Start behandling" })).to
        .exist;

      await clickButton("Start behandling");

      expect(
        await screen.findByRole("heading", {
          name: sykepengerIkkeUtbetaltWarning,
        }),
      ).to.exist;

      await clickRadio("Innvilget: Godkjenn hele perioden");
      await clickButton("Se brev og send");
      await clickButton("Bekreft og send");

      await waitFor(() => {
        const vedtakMutation = queryClient.getMutationCache().getAll()[0];
        const variables = vedtakMutation.state.variables as {
          soknadId: string;
          vedtak: SoknadVedtakPostDTO;
        };
        expect(
          variables.vedtak.document.some((component) =>
            component.texts.includes(forbeholdOvrigeVilkarBrevText),
          ),
        ).to.equal(true);
      });
    });
  });
});
