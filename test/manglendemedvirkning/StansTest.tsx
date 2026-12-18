import { manglendeMedvirkningPath } from "@/AppRouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { navEnhet } from "../dialogmote/testData";
import { manglendeMedvirkningQueryKeys } from "@/data/manglendemedvirkning/manglendeMedvirkningQueryHooks";
import { ARBEIDSTAKER_DEFAULT } from "@/mocks/common/mockConstants";
import { NotificationProvider } from "@/context/notification/NotificationContext";
import { renderWithRouter } from "../testRouterUtils";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import StansSide from "@/sider/manglendemedvirkning/stans/StansSide";
import {
  StansVurdering,
  VurderingResponseDTO,
  VurderingType,
} from "@/data/manglendemedvirkning/manglendeMedvirkningTypes";
import { queryClientWithMockData } from "../testQueryClient";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createManglendeMedvirkningVurdering,
  defaultForhandsvarselVurderingAfterDeadline,
} from "./manglendeMedvirkningTestData";
import { screen, waitFor } from "@testing-library/react";
import { changeTextInput, clickButton, getTextInput } from "../testUtils";
import { getStansDocument } from "./vurderingDocuments";
import dayjs from "dayjs";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { http, HttpResponse } from "msw";
import { mockServer } from "../setup";
import { ISMANGLENDEMEDVIRKNING_ROOT } from "@/apiConstants";

let queryClient: QueryClient;

const renderStansSide = () => {
  renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <NotificationProvider>
          <StansSide />
        </NotificationProvider>
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    `${manglendeMedvirkningPath}/stans`,
    [`${manglendeMedvirkningPath}/stans`],
  );
};

const draftKey = draftQueryKeys.draft(
  Draft.MANGLENDEMEDVIRKNING_STANS,
  ARBEIDSTAKER_DEFAULT.personIdent,
);
const draftUrl = "*/api/draft/manglendemedvirkning-stans";

function getStansdatoInput() {
  return screen.getByRole("textbox", {
    name: "Innstillingen gjelder fra",
    hidden: true,
  });
}

function mockVurdering(vurdering?: VurderingResponseDTO) {
  queryClient.setQueryData(
    manglendeMedvirkningQueryKeys.manglendeMedvirkning(
      ARBEIDSTAKER_DEFAULT.personIdent,
    ),
    () => (vurdering ? [vurdering] : []),
  );
}

describe("Manglendemedvirkning Stans", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
  });

  describe("StansSkjema", () => {
    it("Viser stans skjema", () => {
      mockVurdering(defaultForhandsvarselVurderingAfterDeadline);

      renderStansSide();

      expect(
        screen.getByText(
          "Skriv innstilling om stans til Nav arbeid og ytelser",
        ),
      ).to.exist;
      expect(screen.getByText("Når du skriver innstillingen")).to.exist;
      expect(
        screen.getByText(
          "Skriv kort hvilke opplysninger som ligger til grunn for stans, samt din vurdering av hvorfor vilkåret ikke er oppfylt og vurdering av eventuelle nye opplysninger.",
        ),
      ).to.exist;
      expect(
        screen.getByRole("textbox", {
          name: "Begrunnelse (obligatorisk)",
        }),
      ).to.exist;
      expect(screen.getByText("Videre må du huske å:")).to.exist;
      expect(
        screen.getByText(
          "Sende beskjed i Gosys til Nav Arbeid og Ytelser. Dette er for å gjøre saksbehandler oppmerksom på at det har kommet en innstilling og at utbetalingen skal stanses.",
        ),
      ).to.exist;
      expect(screen.getByText("Tema: Sykepenger")).to.exist;
      expect(screen.getByText("Gjelder: Aktivitetskrav")).to.exist;
      expect(screen.getByText("Oppgavetype: Vurder konsekvens for ytelse")).to
        .exist;
      expect(screen.getByText("Prioritet: Høy")).to.exist;
      expect(
        screen.getByText(
          "Send innstilling om stans og stans automatisk utbetaling",
        ),
      ).to.exist;
      expect(
        screen.getByText(
          "Når du sender innstillingen blir den journalført og kan sees i Gosys. Den automatiske utbetalingen til bruker stanses og oppgaven blir deretter plukket opp av saksbehandler fra Gosys.",
        ),
      ).to.exist;
      expect(screen.getByRole("button", { name: "Send" })).to.exist;
      expect(screen.getByRole("button", { name: "Avbryt" })).to.exist;
      expect(screen.getByRole("button", { name: "Forhåndsvisning" })).to.exist;
    });

    it("Viser feil når man stanser uten å ha skrevet begrunnelse", async () => {
      mockVurdering(defaultForhandsvarselVurderingAfterDeadline);

      renderStansSide();

      await clickButton("Send");

      expect(await screen.findByText("Vennligst angi begrunnelse")).to.exist;
    });

    it("Stanser med riktige verdier", async () => {
      mockVurdering(defaultForhandsvarselVurderingAfterDeadline);

      renderStansSide();

      const today = dayjs();
      const datoInput = screen.getByRole("textbox", {
        name: "Innstillingen gjelder fra",
        hidden: true,
      });
      await changeTextInput(datoInput, today.format("DD.MM.YYYY"));

      const begrunnelse = "En begrunnelse";
      const begrunnelseInput = getTextInput("Begrunnelse (obligatorisk)");
      await changeTextInput(begrunnelseInput, begrunnelse);

      await clickButton("Send");

      const expectedRequestBody: StansVurdering = {
        personident: ARBEIDSTAKER_DEFAULT.personIdent,
        vurderingType: VurderingType.STANS,
        begrunnelse: begrunnelse,
        document: getStansDocument(begrunnelse, today.toDate()),
        stansdato: today.toDate(),
      };

      await waitFor(() => {
        const vurderingMutation = queryClient.getMutationCache().getAll().pop();

        expect(vurderingMutation?.state.variables).to.deep.include({
          personident: expectedRequestBody.personident,
          vurderingType: expectedRequestBody.vurderingType,
          begrunnelse: expectedRequestBody.begrunnelse,
          document: expectedRequestBody.document,
        });
      });
    });
  });

  describe("Utkast", () => {
    const today = dayjs();

    beforeEach(() => {
      mockVurdering(defaultForhandsvarselVurderingAfterDeadline);
    });

    it("fyller ut begrunnelse og stansdato fra utkast", async () => {
      queryClient.setQueryData(draftKey, {
        begrunnelse: "Lagret begrunnelse",
        stansdato: today.format("YYYY-MM-DD"),
      });

      renderStansSide();

      expect(
        await screen.findByRole("textbox", {
          name: "Begrunnelse (obligatorisk)",
        }),
      ).to.have.property("value", "Lagret begrunnelse");
      expect(getStansdatoInput()).to.have.property(
        "value",
        today.format("DD.MM.YYYY"),
      );
    });

    it("lagrer utkast når begrunnelse og stansdato endres", async () => {
      const saveDraft = vi.fn();
      mockServer.use(
        http.put(draftUrl, async ({ request }) => {
          const draft = await request.json();
          saveDraft(draft);
          return HttpResponse.json(draft);
        }),
      );
      renderStansSide();

      await changeTextInput(getStansdatoInput(), today.format("DD.MM.YYYY"));
      await changeTextInput(
        getTextInput("Begrunnelse (obligatorisk)"),
        "Ny begrunnelse",
      );

      await waitFor(() =>
        expect(saveDraft).toHaveBeenCalledExactlyOnceWith({
          begrunnelse: "Ny begrunnelse",
          stansdato: today.format("YYYY-MM-DD"),
        }),
      );
      expect(await screen.findByText(/Utkast lagret/)).to.exist;
    });

    it("sletter utkast etter at stans er sendt", async () => {
      queryClient.setQueryData(draftKey, {
        begrunnelse: "Lagret begrunnelse",
        stansdato: today.format("YYYY-MM-DD"),
      });
      const deleteDraft = vi.fn();
      mockServer.use(
        http.put(draftUrl, async ({ request }) =>
          HttpResponse.json(await request.json()),
        ),
        http.delete(draftUrl, () => {
          deleteDraft();
          return new HttpResponse(null, { status: 204 });
        }),
        http.post(
          `*${ISMANGLENDEMEDVIRKNING_ROOT}/manglende-medvirkning/vurderinger`,
          () =>
            HttpResponse.json(
              createManglendeMedvirkningVurdering(VurderingType.STANS),
            ),
        ),
      );
      renderStansSide();
      await screen.findByDisplayValue("Lagret begrunnelse");

      await clickButton("Send");

      await waitFor(() => expect(deleteDraft).toHaveBeenCalledOnce());
      await waitFor(() =>
        expect(queryClient.getQueryData(draftKey)).to.equal(null),
      );
    });
  });
});
