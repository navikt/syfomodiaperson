import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createManglendeMedvirkningVurdering,
  defaultForhandsvarselVurdering,
} from "./manglendeMedvirkningTestData";
import { manglendeMedvirkningPath } from "@/AppRouter";
import { screen, waitFor, within } from "@testing-library/react";
import { changeTextInput, clickButton } from "../testUtils";
import {
  UnntakVurdering,
  VurderingResponseDTO,
  VurderingType,
} from "@/data/manglendemedvirkning/manglendeMedvirkningTypes";
import { ARBEIDSTAKER_DEFAULT } from "@/mocks/common/mockConstants";
import { getSettUnntakDocument } from "./vurderingDocuments";

import { renderWithRouter } from "../testRouterUtils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { navEnhet } from "../dialogmote/testData";
import { NotificationProvider } from "@/context/notification/NotificationContext";
import UnntakSide from "@/sider/manglendemedvirkning/unntak/UnntakSide";
import { queryClientWithMockData } from "../testQueryClient";
import { manglendeMedvirkningQueryKeys } from "@/data/manglendemedvirkning/manglendeMedvirkningQueryHooks";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { http, HttpResponse } from "msw";
import { mockServer } from "../setup";
import { ISMANGLENDEMEDVIRKNING_ROOT } from "@/apiConstants";

let queryClient: QueryClient;

const renderUnntakSide = () => {
  renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <NotificationProvider>
          <UnntakSide />
        </NotificationProvider>
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    `${manglendeMedvirkningPath}/unntak`,
    [`${manglendeMedvirkningPath}/unntak`],
  );
};

const draftKey = draftQueryKeys.draft(
  Draft.MANGLENDEMEDVIRKNING_UNNTAK,
  ARBEIDSTAKER_DEFAULT.personIdent,
);
const draftUrl = "*/api/draft/manglendemedvirkning-unntak";

function mockVurdering(vurdering?: VurderingResponseDTO) {
  queryClient.setQueryData(
    manglendeMedvirkningQueryKeys.manglendeMedvirkning(
      ARBEIDSTAKER_DEFAULT.personIdent,
    ),
    () => (vurdering ? [vurdering] : []),
  );
}

describe("Manglendemedvirkning Unntak", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
  });

  describe("UnntakSkjema", () => {
    it("Viser unntak skjema", async () => {
      mockVurdering(defaultForhandsvarselVurdering);

      renderUnntakSide();

      expect(screen.getByText("Unntak fra medvirkningsplikten")).to.exist;
      expect(
        await screen.findByRole("textbox", {
          name: "Begrunnelse (obligatorisk)",
        }),
      ).to.exist;
      expect(
        screen.getByText("Husk å informere bruker om utfallet av vurderingen."),
      );
      expect(screen.getByRole("button", { name: "Sett unntak" })).to.exist;
      expect(screen.getByRole("button", { name: "Forhåndsvisning" })).to.exist;
      expect(screen.getByRole("button", { name: "Avbryt" })).to.exist;
    });

    it("viser feil når man sender unntak uten å ha skrevet begrunnelse", async () => {
      mockVurdering(defaultForhandsvarselVurdering);

      renderUnntakSide();

      await clickButton("Sett unntak");

      expect(await screen.findByText("Vennligst angi begrunnelse")).to.exist;
    });

    it("Skal sende unntak med riktige verdier", async () => {
      mockVurdering(defaultForhandsvarselVurdering);

      renderUnntakSide();

      const begrunnelse = "En begrunnelse";
      const begrunnelseInput = await screen.findByRole("textbox", {
        name: "Begrunnelse (obligatorisk)",
      });
      await changeTextInput(begrunnelseInput, begrunnelse);

      await clickButton("Sett unntak");

      const expectedRequestBody: UnntakVurdering = {
        personident: ARBEIDSTAKER_DEFAULT.personIdent,
        vurderingType: VurderingType.UNNTAK,
        begrunnelse: begrunnelse,
        document: getSettUnntakDocument(
          begrunnelse,
          defaultForhandsvarselVurdering.createdAt,
        ),
      };

      await waitFor(() => {
        const vurderingMutation = queryClient.getMutationCache().getAll().pop();

        expect(vurderingMutation?.state.variables).to.deep.equal({
          personident: expectedRequestBody.personident,
          vurderingType: expectedRequestBody.vurderingType,
          begrunnelse: expectedRequestBody.begrunnelse,
          document: expectedRequestBody.document,
        });
      });
    });
  });

  describe("Utkast", () => {
    beforeEach(() => {
      mockVurdering(defaultForhandsvarselVurdering);
    });

    it("fyller ut begrunnelse fra utkast", async () => {
      queryClient.setQueryData(draftKey, { begrunnelse: "Lagret begrunnelse" });

      renderUnntakSide();

      expect(
        await screen.findByRole("textbox", {
          name: "Begrunnelse (obligatorisk)",
        }),
      ).to.have.property("value", "Lagret begrunnelse");
    });

    it("lagrer utkast når begrunnelse endres", async () => {
      const saveDraft = vi.fn();
      mockServer.use(
        http.put(draftUrl, async ({ request }) => {
          const draft = await request.json();
          saveDraft(draft);
          return HttpResponse.json(draft);
        }),
      );
      renderUnntakSide();

      const begrunnelseInput = await screen.findByRole("textbox", {
        name: "Begrunnelse (obligatorisk)",
      });

      await changeTextInput(begrunnelseInput, "Ny begrunnelse");

      await waitFor(() =>
        expect(saveDraft).toHaveBeenCalledExactlyOnceWith({
          begrunnelse: "Ny begrunnelse",
        }),
      );
      expect(
        await within(screen.getByTestId("draft-save-status")).findByText(
          /Utkast lagret/,
        ),
      ).to.exist;
    });

    it("sletter utkast etter at unntak er sendt", async () => {
      queryClient.setQueryData(draftKey, { begrunnelse: "Lagret begrunnelse" });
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
              createManglendeMedvirkningVurdering(VurderingType.UNNTAK),
            ),
        ),
      );
      renderUnntakSide();
      await screen.findByDisplayValue("Lagret begrunnelse");

      await clickButton("Sett unntak");

      await waitFor(() => expect(deleteDraft).toHaveBeenCalledOnce());
      await waitFor(() =>
        expect(queryClient.getQueryData(draftKey)).to.equal(null),
      );
    });
  });
});
