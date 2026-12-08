import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { navEnhet } from "../dialogmote/testData";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { mockServer } from "../setup";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { ISMEROPPFOLGING_ROOT } from "@/apiConstants";
import { queryClientWithMockData } from "../testQueryClient";

import SenOppfolging from "@/sider/senoppfolging/SenOppfolging";
import {
  ARBEIDSTAKER_DEFAULT,
  VEILEDER_DEFAULT,
} from "@/mocks/common/mockConstants";
import { senOppfolgingSvarQueryKeys } from "@/data/senoppfolging/useSenOppfolgingSvarQuery";
import { senOppfolgingKandidatQueryKeys } from "@/data/senoppfolging/useSenOppfolgingKandidatQuery";
import {
  ferdigbehandletKandidatMock,
  senOppfolgingKandidatMock,
} from "@/mocks/ismeroppfolging/mockIsmeroppfolging";
import {
  addDays,
  addWeeks,
  formatNumericDate,
  formatShortDateOrUndefined,
} from "@/utils/datoUtils";
import {
  SenOppfolgingKandidatResponseDTO,
  SenOppfolgingVurderingType,
} from "@/data/senoppfolging/senOppfolgingTypes";
import { changeTextInput, clickButton } from "../testUtils";
import { renderWithRouter } from "../testRouterUtils";
import { senOppfolgingPath } from "@/AppRouter";
import { snartSluttPaSykepengeneMock } from "@/mocks/meroppfolging-backend/snartSluttPaSykepengeneMockData.ts";

let queryClient: QueryClient;

const renderSenOppfolging = () =>
  renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <SenOppfolging />
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    senOppfolgingPath,
    [senOppfolgingPath],
  );

const vurderingButtonText = "Fullfør vurdering";

const mockSenOppfolgingSvar = () => {
  queryClient.setQueryData(
    senOppfolgingSvarQueryKeys.senOppfolgingSvar(
      ARBEIDSTAKER_DEFAULT.personIdent,
    ),
    () => snartSluttPaSykepengeneMock,
  );
};
const mockSenOppfolgingKandidat = (
  kandidater: SenOppfolgingKandidatResponseDTO[],
) => {
  queryClient.setQueryData(
    senOppfolgingKandidatQueryKeys.senOppfolgingKandidat(
      ARBEIDSTAKER_DEFAULT.personIdent,
    ),
    () => kandidater,
  );
};

describe("Sen oppfolging", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
    mockServer.use(
      http.get(
        "*/api/draft/senoppfolging-vurdering",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
  });

  describe("Mellomlagring", () => {
    it.each(["Endret begrunnelse", ""])(
      "gjenoppretter og lagrer begrunnelsen %j",
      async (text) => {
        const save = vi.fn();
        mockSenOppfolgingKandidat([senOppfolgingKandidatMock]);
        mockServer.use(
          http.get("*/api/draft/senoppfolging-vurdering", () =>
            HttpResponse.json({ begrunnelse: "Lagret begrunnelse" }),
          ),
          http.put(
            "*/api/draft/senoppfolging-vurdering",
            async ({ request }) => {
              const body = await request.json();
              save(body);
              return HttpResponse.json(body);
            },
          ),
        );

        renderSenOppfolging();
        const input = await screen.findByRole("textbox", {
          name: "Begrunnelse (valgfritt)",
        });
        expect(input).to.have.property("value", "Lagret begrunnelse");
        await changeTextInput(input, text);

        await waitFor(() =>
          expect(save).toHaveBeenCalledExactlyOnceWith({ begrunnelse: text }),
        );
      },
    );

    it.each([200, 500])(
      "sletter utkast bare etter vellykket innsending (HTTP %i)",
      async (status) => {
        const deleteDraft = vi.fn();
        mockSenOppfolgingKandidat([senOppfolgingKandidatMock]);
        mockServer.use(
          http.get("*/api/draft/senoppfolging-vurdering", () =>
            HttpResponse.json({ begrunnelse: "Lagret begrunnelse" }),
          ),
          http.delete("*/api/draft/senoppfolging-vurdering", () => {
            deleteDraft();
            return new HttpResponse(null, { status: 200 });
          }),
          http.post(
            `*${ISMEROPPFOLGING_ROOT}/senoppfolging/kandidater/${senOppfolgingKandidatMock.uuid}/vurderinger`,
            () =>
              status === 200
                ? HttpResponse.json(ferdigbehandletKandidatMock)
                : new HttpResponse(null, { status }),
          ),
        );

        renderSenOppfolging();
        await screen.findByRole("textbox", { name: "Begrunnelse (valgfritt)" });
        await clickButton(vurderingButtonText);

        if (status === 200) {
          await waitFor(() => expect(deleteDraft).toHaveBeenCalledOnce());
          expect(
            queryClient.getQueryData(
              draftQueryKeys.draft(
                Draft.SENOPPFOLGING_VURDERING,
                ARBEIDSTAKER_DEFAULT.personIdent,
              ),
            ),
          ).to.equal(null);
        } else {
          await screen.findByText(/Det skjedde en uventet feil/);
          expect(deleteDraft).not.toHaveBeenCalled();
          expect(
            screen.getByRole("textbox", { name: "Begrunnelse (valgfritt)" }),
          ).to.have.property("value", "Lagret begrunnelse");
        }
      },
    );
  });

  it("Viser infotekst når bruker ikke har fått varsel eller svart", () => {
    mockSenOppfolgingKandidat([]);
    renderSenOppfolging();

    expect(
      screen.getByText(
        "Den sykmeldte har ikke mottatt varsel om at det snart er slutt på sykepengene enda.",
      ),
    ).to.exist;
    snartSluttPaSykepengeneMock.questionResponses.map((questionResponse) => {
      expect(screen.queryByText(questionResponse.questionText)).to.not.exist;
      expect(screen.queryByText(questionResponse.answerText)).to.not.exist;
    });
  });

  it("Viser infotekst om varsel når bruker har fått varsel og ikke svart", () => {
    const varselDato = addWeeks(new Date(), -1);
    const varselSvarFrist = addDays(varselDato, 10);
    mockSenOppfolgingKandidat([
      {
        ...senOppfolgingKandidatMock,
        svar: undefined,
        varselAt: varselDato,
      },
    ]);
    renderSenOppfolging();

    expect(screen.getByText("Den sykmeldte har ikke svart")).to.exist;
    expect(screen.getByText(/Den sykmeldte fikk varsel/)).to.exist;
    expect(
      screen.getByText(formatNumericDate(varselDato), {
        exact: false,
      }),
    );
    expect(
      screen.getByText(formatNumericDate(varselSvarFrist), {
        exact: false,
      }),
    );
  });

  it("Viser side for oppfølging i sen fase med svar fra bruker", () => {
    mockSenOppfolgingSvar();
    mockSenOppfolgingKandidat([senOppfolgingKandidatMock]);
    renderSenOppfolging();

    snartSluttPaSykepengeneMock.questionResponses.map((questionResponse) => {
      expect(screen.getByText(questionResponse.questionText)).to.exist;
      expect(screen.getByText(questionResponse.answerText)).to.exist;
    });
  });

  it("Viser ingen knapp eller tekst for vurdering når bruker er kandidat til sen oppfølging uten å ha svart og varsel ikke utløpt", () => {
    mockSenOppfolgingKandidat([
      {
        ...senOppfolgingKandidatMock,
        svar: undefined,
      },
    ]);
    renderSenOppfolging();

    expect(screen.queryByRole("button", { name: vurderingButtonText })).to.not
      .exist;
    expect(screen.queryByText(/Vurdert av/)).to.not.exist;
  });

  it("Viser ingen knapp eller tekst for vurdering når bruker ikke er kandidat til sen oppfølging", () => {
    mockSenOppfolgingKandidat([]);
    mockSenOppfolgingSvar();
    renderSenOppfolging();

    expect(screen.queryByRole("button", { name: vurderingButtonText })).to.not
      .exist;
    expect(screen.queryByText(/Vurdert av/)).to.not.exist;
  });

  it("Viser knapp for å fullføre vurdering når bruker er kandidat til sen oppfølging uten å ha svart og varsel utløpt", () => {
    const varselDato = addDays(new Date(), -10);
    mockSenOppfolgingKandidat([
      {
        ...senOppfolgingKandidatMock,
        svar: undefined,
        varselAt: varselDato,
      },
    ]);
    renderSenOppfolging();

    expect(screen.getByText(/Den sykmeldte har fått en påminnelse/)).to.exist;
    expect(screen.getByText(/Du kan nå gjøre en vurdering/)).to.exist;
    expect(screen.getByRole("button", { name: vurderingButtonText })).to.exist;
  });

  it("Viser knapp for å fullføre vurdering når bruker er kandidat til sen oppfølging med svar", () => {
    mockSenOppfolgingSvar();
    mockSenOppfolgingKandidat([senOppfolgingKandidatMock]);
    renderSenOppfolging();

    expect(screen.getByRole("button", { name: vurderingButtonText })).to.exist;
    expect(screen.queryByText(/Vurdert av/)).to.not.exist;
  });

  it("Viser ferdigbehandlet vurdering når bruker er ferdigbehandlet kandidat til sen oppfølging", () => {
    const vurdertDato = ferdigbehandletKandidatMock.vurderinger[0].createdAt;
    mockSenOppfolgingSvar();
    mockSenOppfolgingKandidat([ferdigbehandletKandidatMock]);

    renderSenOppfolging();
    expect(screen.queryByRole("button", { name: vurderingButtonText })).to.not
      .exist;
    expect(
      screen.getByText(
        `Vurdert av ${VEILEDER_DEFAULT.fulltNavn()} ${formatShortDateOrUndefined(
          vurdertDato,
        )}`,
      ),
    ).to.exist;
  });

  it("Trykk på fullfør vurdering ferdigbehandler kandidat", async () => {
    mockSenOppfolgingSvar();
    mockSenOppfolgingKandidat([senOppfolgingKandidatMock]);
    renderSenOppfolging();

    await clickButton(vurderingButtonText);

    const vurderingMutation = queryClient.getMutationCache().getAll()[0];
    expect(vurderingMutation.state.variables).to.deep.equal({
      type: SenOppfolgingVurderingType.FERDIGBEHANDLET,
      begrunnelse: undefined,
    });
  });

  it("Fyll ut begrunnelse og trykk på fullfør vurdering ferdigbehandler kandidat", async () => {
    mockSenOppfolgingSvar();
    mockSenOppfolgingKandidat([senOppfolgingKandidatMock]);
    renderSenOppfolging();

    const begrunnelseInput = await screen.findByRole("textbox", {
      name: "Begrunnelse (valgfritt)",
    });
    await changeTextInput(begrunnelseInput, "En flott begrunnelse");
    await clickButton(vurderingButtonText);

    const vurderingMutation = queryClient.getMutationCache().getAll()[0];
    expect(vurderingMutation.state.variables).to.deep.equal({
      type: SenOppfolgingVurderingType.FERDIGBEHANDLET,
      begrunnelse: "En flott begrunnelse",
    });
  });

  it("Viser link til ovingsside for snart slutt pa sykepengene", () => {
    mockSenOppfolgingSvar();
    mockSenOppfolgingKandidat([senOppfolgingKandidatMock]);
    renderSenOppfolging();

    expect(
      screen.getByRole("heading", {
        name: "Sykmeldtes svarskjema",
      }),
    ).to.exist;
    const link = screen.getByRole("link", {
      name: "Se nyeste versjon av svarskjemaet her Ekstern lenke",
    });
    expect(link.getAttribute("href")).to.contain(
      "https://demo.ekstern.dev.nav.no/syk/meroppfolging/snart-slutt-pa-sykepengene",
    );
    expect(
      screen.getByText(
        "Lenken tar deg til en øvingsside der du trygt kan klikke deg rundt i skjemaet som den sykmeldte svarer på.",
      ),
    ).to.exist;
  });

  it("viser ingen historikk når person bare er kandidat nå", () => {
    mockSenOppfolgingKandidat([senOppfolgingKandidatMock]);
    renderSenOppfolging();

    expect(
      screen.getByRole("heading", {
        name: "Historikk",
      }),
    );
    expect(
      screen.getByText(
        "Det finnes ingen tidligere oppfølging av snart slutt på sykepengene.",
      ),
    );
  });

  it("viser historikk når person har vært kandidat tidligere", () => {
    mockSenOppfolgingKandidat([
      senOppfolgingKandidatMock,
      ferdigbehandletKandidatMock,
    ]);
    renderSenOppfolging();

    expect(
      screen.getByRole("heading", {
        name: "Historikk",
      }),
    );
    expect(
      screen.getByText("Tidligere oppfølging av snart slutt på sykepengene"),
    );
  });
});
