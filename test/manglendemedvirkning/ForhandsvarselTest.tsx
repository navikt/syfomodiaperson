import { beforeEach, describe, expect, it } from "vitest";
import { manglendeMedvirkningPath } from "@/AppRouter";
import { screen, waitFor } from "@testing-library/react";
import { changeTextInput, clickButton } from "../testUtils";
import { addDays, addWeeks, formatNumericDate } from "@/utils/datoUtils";
import {
  ForhandsvarselVurdering,
  VurderingResponseDTO,
  VurderingType,
} from "@/data/manglendemedvirkning/manglendeMedvirkningTypes";
import { ARBEIDSTAKER_DEFAULT } from "@/mocks/common/mockConstants";
import { getSendForhandsvarselDocument } from "./vurderingDocuments";

import { renderWithRouter } from "../testRouterUtils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { navEnhet } from "../dialogmote/testData";
import { NotificationProvider } from "@/context/notification/NotificationContext";
import ForhandsvarselSkjema from "@/sider/manglendemedvirkning/forhandsvarsel/ForhandsvarselSkjema";
import { queryClientWithMockData } from "../testQueryClient";
import { defaultForhandsvarselVurdering } from "./manglendeMedvirkningTestData";
import { generateUUID } from "@/utils/utils";
import ForhandsvarselSendt from "@/sider/manglendemedvirkning/forhandsvarsel/ForhandsvarselSendt";
import dayjs from "dayjs";
import { getForhandsvarselFrist } from "@/utils/forhandsvarselUtils";

let queryClient: QueryClient;

const renderForhandsvarselSkjema = () => {
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <NotificationProvider>
          <ForhandsvarselSkjema />
        </NotificationProvider>
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    manglendeMedvirkningPath,
    [manglendeMedvirkningPath],
  );
};

const renderForhandsvarselSendt = (forhandsvarsel: VurderingResponseDTO) => {
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <NotificationProvider>
          <ForhandsvarselSendt forhandsvarsel={forhandsvarsel} />
        </NotificationProvider>
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    manglendeMedvirkningPath,
    [manglendeMedvirkningPath],
  );
};

describe("Manglendemedvirkning Forhandsvarsel", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
  });

  describe("ForhandsvarselSkjema", () => {
    it("viser feil når man sender forhåndsvarsel uten å ha skrevet begrunnelse", async () => {
      renderForhandsvarselSkjema();

      await clickButton("Send");

      expect(await screen.findByText("Vennligst angi begrunnelse")).to.exist;
    });

    it("skal sende forhandsvarsel med riktige verdier", async () => {
      renderForhandsvarselSkjema();

      const varselSvarfrist = getForhandsvarselFrist();
      const begrunnelse = "En begrunnelse";

      const begrunnelseInput = await screen.findByRole("textbox", {
        name: "Begrunnelse (obligatorisk)",
      });
      await changeTextInput(begrunnelseInput, begrunnelse);

      await clickButton("Send");

      const expectedRequestBody: ForhandsvarselVurdering = {
        personident: ARBEIDSTAKER_DEFAULT.personIdent,
        vurderingType: VurderingType.FORHANDSVARSEL,
        begrunnelse: begrunnelse,
        document: getSendForhandsvarselDocument(begrunnelse, varselSvarfrist),
        varselSvarfrist: dayjs(varselSvarfrist).format("YYYY-MM-DD"),
      };

      await waitFor(() => {
        const vurderingMutation = queryClient.getMutationCache().getAll().pop();

        expect(vurderingMutation?.state.variables).to.deep.include({
          personident: expectedRequestBody.personident,
          vurderingType: expectedRequestBody.vurderingType,
          begrunnelse: expectedRequestBody.begrunnelse,
          document: expectedRequestBody.document,
          varselSvarfrist: expectedRequestBody.varselSvarfrist,
        });
      });
    });
    it("Send forhåndsvarsel with custom svarfrist", async () => {
      renderForhandsvarselSkjema();
      const begrunnelse = "En begrunnelse";
      const begrunnelseInput = await screen.findByRole("textbox", {
        name: "Begrunnelse (obligatorisk)",
      });
      await changeTextInput(begrunnelseInput, begrunnelse);
      const customFrist = addWeeks(new Date(), 5);
      const datepickerInput = screen.getByRole("textbox", {
        name: /Svarfrist/,
      });
      const formatted = dayjs(customFrist).format("DD.MM.YYYY");
      await changeTextInput(datepickerInput, formatted);

      await clickButton("Send");
      const expectedRequestBody: ForhandsvarselVurdering = {
        personident: ARBEIDSTAKER_DEFAULT.personIdent,
        vurderingType: VurderingType.FORHANDSVARSEL,
        begrunnelse: begrunnelse,
        document: getSendForhandsvarselDocument(begrunnelse, customFrist),
        varselSvarfrist: dayjs(customFrist).format("YYYY-MM-DD"),
      };
      await waitFor(() => {
        const vurderingMutation = queryClient.getMutationCache().getAll().pop();

        expect(vurderingMutation?.state.variables).to.deep.include({
          personident: expectedRequestBody.personident,
          vurderingType: expectedRequestBody.vurderingType,
          begrunnelse: expectedRequestBody.begrunnelse,
          document: expectedRequestBody.document,
          varselSvarfrist: expectedRequestBody.varselSvarfrist,
        });
      });
    });
  });

  describe("ForhandsvarselSendt", () => {
    it("viser ForhandsvarselBeforeDeadline når svarfrist ikke utgått", () => {
      renderForhandsvarselSendt(defaultForhandsvarselVurdering);

      expect(
        screen.getByRole("heading", {
          name: `Forhåndsvarselet er sendt ${formatNumericDate(new Date())}`,
        }),
      ).to.exist;
      expect(screen.queryByText("Forhåndsvarselet er sendt til bruker.")).to.not
        .exist;
      expect(screen.getByText("Venter på svar fra bruker")).to.exist;
      expect(screen.getByText("Fristen går ut:")).to.exist;
      expect(
        screen.getByText(
          "Du kan ikke stanse før fristen i forhåndsvarselet er gått ut.",
        ),
      ).to.exist;
      expect(screen.getByText("Følgende alternativer er tilgjengelig:")).to
        .exist;
      expect(
        screen.getByText(
          "dersom bruker har startet å medvirke, og oppfyller medvirkningsplikten.",
        ),
      ).to.exist;
      expect(
        screen.getByText(
          "dersom bruker har rimelig grunn til ikke å medvirke, og dermed er unntatt medvirkningsplikten.",
        ),
      ).to.exist;
      expect(
        screen.getByText(
          "dersom det ikke lenger er aktuelt å vurdere medvirkningsplikten, for eksempel ved friskmelding.",
        ),
      ).to.exist;
      expect(screen.getByRole("img", { name: "klokkeikon" })).to.exist;
      expect(
        screen.getByRole("button", { name: "Skriv innstilling om stans" }),
      ).to.have.property("disabled", true);
      expect(screen.getByRole("button", { name: "Oppfylt" })).to.exist;
      expect(screen.getByRole("button", { name: "Ikke aktuell" })).to.exist;
    });

    it("viser ForhandsvarselAfterDeadline når svarfrist er utgått", () => {
      const createdAt = addWeeks(new Date(), -3);
      const svarfrist = addDays(new Date(), -1);
      const forhandsvarselAfterFrist: VurderingResponseDTO = {
        ...defaultForhandsvarselVurdering,
        createdAt: createdAt,
        varsel: {
          uuid: generateUUID(),
          createdAt: createdAt,
          svarfrist: svarfrist,
        },
      };
      renderForhandsvarselSendt(forhandsvarselAfterFrist);

      expect(screen.getByText("Fristen er gått ut")).to.exist;
      expect(screen.getByText("Fristen var:")).to.exist;
      expect(screen.getByText(formatNumericDate(svarfrist))).to.exist;
      expect(screen.getByRole("img", { name: "bjelleikon" })).to.exist;
      expect(screen.getByText("Følgende alternativer er tilgjengelig:")).to
        .exist;
      expect(
        screen.getByText(
          "dersom vilkårene i § 8-8 ikke er oppfylt og rett til videre sykepenger skal stanses.",
        ),
      ).to.exist;
      expect(
        screen.getByText(
          "dersom bruker har startet å medvirke, og oppfyller medvirkningsplikten.",
        ),
      ).to.exist;
      expect(
        screen.getByText(
          "dersom bruker har rimelig grunn til ikke å medvirke, og dermed er unntatt medvirkningsplikten.",
        ),
      ).to.exist;
      expect(
        screen.getByText(
          "dersom det ikke lenger er aktuelt å vurdere medvirkningsplikten, for eksempel ved friskmelding.",
        ),
      ).to.exist;
      expect(screen.getByRole("button", { name: "Skriv innstilling om stans" }))
        .to.exist;
      expect(screen.getByRole("button", { name: "Oppfylt" })).to.exist;
      expect(screen.getByRole("button", { name: "Ikke aktuell" })).to.exist;
    });
  });
});
