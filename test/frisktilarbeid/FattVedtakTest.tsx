import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { navEnhet } from "../dialogmote/testData";

import FattVedtakSkjema from "@/sider/frisktilarbeid/FattVedtakSkjema";
import { queryClientWithMockData } from "../testQueryClient";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { changeTextInput, clickButton, getTextInput } from "../testUtils";
import dayjs from "dayjs";
import { VedtakRequestDTO } from "@/data/frisktilarbeid/frisktilarbeidTypes";
import { addDays, addWeeks } from "@/utils/datoUtils";
import { maksdatoQueryKeys } from "@/data/maksdato/useMaksdatoQuery";
import { ARBEIDSTAKER_DEFAULT } from "@/mocks/common/mockConstants";
import { maksdatoMock } from "@/mocks/syfoperson/persondataMock";
import {
  createVedtak,
  getExpectedVedtakDocument,
} from "./frisktilarbeidTestData";
import { vedtakQueryKeys } from "@/data/frisktilarbeid/vedtakQuery";
import { NotificationProvider } from "@/context/notification/NotificationContext";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { mockServer } from "../setup";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { ISFRISKTILARBEID_ROOT } from "@/apiConstants";

let queryClient: QueryClient;

const today = dayjs();
const inTwelveWeeksMinusOneDay = dayjs(
  addDays(addWeeks(today.toDate(), 12), -1),
);
const inTenWeeks = dayjs(addWeeks(new Date(), 10));
const threeWeeksAgo = dayjs(addWeeks(today.toDate(), -3));
const enBegrunnelse = "En begrunnelse";

const renderFattVedtakSkjema = (
  arbeidssokerFom = threeWeeksAgo.format("YYYY-MM-DD"),
) =>
  render(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <NotificationProvider>
          <FattVedtakSkjema arbeidssokerFom={arbeidssokerFom} />
        </NotificationProvider>
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
  );

describe("FattVedtakSkjema", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
  });

  it("viser skjema for å fatte vedtak", () => {
    renderFattVedtakSkjema();

    expect(getTextInput("Vedtaket gjelder fra")).to.exist;
    const tilDatoInput = screen.getByRole("textbox", {
      name: /Til dato/,
    });
    expect(tilDatoInput).to.exist;
    expect(tilDatoInput).to.have.property("readOnly", true);

    expect(getTextInput("Begrunnelse")).to.exist;

    expect(screen.getByRole("button", { name: "Fatt vedtak" })).to.exist;
    expect(screen.getByRole("button", { name: "Forhåndsvisning" })).to.exist;
    expect(
      screen.getByRole("heading", {
        name: "Modia sender Gosys-oppgaven automatisk",
        level: 3,
      }),
    ).to.exist;
  });

  it("beregner tom-dato basert på maksdato", async () => {
    const maksdato = {
      maxDate: {
        ...maksdatoMock.maxDate,
        forelopig_beregnet_slutt: inTenWeeks.toDate(),
      },
    };

    queryClient.setQueryData(
      maksdatoQueryKeys.maksdato(ARBEIDSTAKER_DEFAULT.personIdent),
      () => maksdato,
    );

    renderFattVedtakSkjema();

    const fraDato = getTextInput("Vedtaket gjelder fra");
    await changeTextInput(fraDato, threeWeeksAgo.format("DD.MM.YYYY"));

    expect(screen.getByText("Automatisk justert 12 uker frem")).to.exist;
    expect(screen.queryByText("Automatisk justert til maksdato")).to.not.exist;

    await changeTextInput(fraDato, today.format("DD.MM.YYYY"));

    expect(
      screen.getByText(
        "Foreløpig beregnet maksdato er tidligere enn 12 uker frem:",
        { exact: false },
      ),
    ).to.exist;
    expect(screen.getByText("Automatisk justert til maksdato")).to.exist;
    expect(screen.queryByText("Automatisk justert 12 uker frem")).to.not.exist;
  });

  it("viser ikke maksdato-alert når ingen dato er valgt og maksdato er undefined", () => {
    const maksdato = {
      maxDate: {
        ...maksdatoMock.maxDate,
        forelopig_beregnet_slutt: undefined,
      },
    };

    queryClient.setQueryData(
      maksdatoQueryKeys.maksdato(ARBEIDSTAKER_DEFAULT.personIdent),
      () => maksdato,
    );

    renderFattVedtakSkjema();

    expect(
      screen.queryByText(
        "Foreløpig beregnet maksdato er tidligere enn 12 uker frem:",
        { exact: false },
      ),
    ).to.not.exist;
  });

  it("validerer fra-dato og begrunnelse", async () => {
    renderFattVedtakSkjema();

    const begrunnelseInput = getTextInput("Begrunnelse");
    await changeTextInput(begrunnelseInput, "");

    await clickButton("Fatt vedtak");

    expect(await screen.findByText("Vennligst angi begrunnelse")).to.exist;
    expect(await screen.findByText("Vennligst angi dato")).to.exist;
  });

  it("validerer fra-dato kan ikke være etter til-dato", async () => {
    const maksdato = {
      maxDate: {
        ...maksdatoMock.maxDate,
        forelopig_beregnet_slutt: threeWeeksAgo.toDate(),
      },
    };

    queryClient.setQueryData(
      maksdatoQueryKeys.maksdato(ARBEIDSTAKER_DEFAULT.personIdent),
      () => maksdato,
    );
    renderFattVedtakSkjema();

    const begrunnelseInput = getTextInput("Begrunnelse");
    await changeTextInput(begrunnelseInput, enBegrunnelse);

    const fraDato = getTextInput("Vedtaket gjelder fra");
    await changeTextInput(fraDato, today.format("DD.MM.YYYY"));

    await clickButton("Fatt vedtak");

    expect(await screen.findByText("Dato kan ikke være etter til-dato")).to
      .exist;
  });

  it("validerer fra-dato mot starten av arbeidssokerperioden", async () => {
    renderFattVedtakSkjema();

    const fraDato = getTextInput("Vedtaket gjelder fra");
    await changeTextInput(
      fraDato,
      threeWeeksAgo.subtract(1, "day").format("DD.MM.YYYY"),
    );

    await clickButton("Fatt vedtak");

    expect(
      await screen.findByText(
        "Dato kan ikke være før arbeidssøkerperioden startet",
      ),
    ).to.exist;

    await changeTextInput(fraDato, threeWeeksAgo.format("DD.MM.YYYY"));
    await clickButton("Fatt vedtak");

    await waitFor(() => {
      expect(
        screen.queryByText(
          "Dato kan ikke være før arbeidssøkerperioden startet",
        ),
      ).to.not.exist;
    });
  });

  it("fatter vedtak med verdier fra skjema", async () => {
    renderFattVedtakSkjema();

    const utbetalingCheckbox: HTMLInputElement = screen.getByLabelText(
      "Utbetaling må være igangsatt",
    );
    const arbeidsforholdCheckbox: HTMLInputElement = screen.getByLabelText(
      "Dokumentasjon på at arbeidsforholdet er opphørt",
    );
    const fritakCheckbox: HTMLInputElement = screen.getByLabelText(
      "Fritak fra arbeidsplikten er dokumentert",
    );

    await userEvent.click(utbetalingCheckbox);
    await userEvent.click(arbeidsforholdCheckbox);
    await userEvent.click(fritakCheckbox);

    const fraDato = getTextInput("Vedtaket gjelder fra");
    await changeTextInput(fraDato, today.format("DD.MM.YYYY"));

    const begrunnelseInput = getTextInput("Begrunnelse");
    await changeTextInput(begrunnelseInput, enBegrunnelse);

    await clickButton("Fatt vedtak");

    const expectedVedtakRequest: VedtakRequestDTO = {
      fom: today.format("YYYY-MM-DD"),
      tom: inTwelveWeeksMinusOneDay.format("YYYY-MM-DD"),
      begrunnelse: enBegrunnelse,
      document: getExpectedVedtakDocument({
        fom: today.toDate(),
        tom: inTwelveWeeksMinusOneDay.toDate(),
        begrunnelse: enBegrunnelse,
        tilDatoIsMaxDato: false,
      }),
    };

    await waitFor(() => {
      const fattVedtakMutation = queryClient.getMutationCache().getAll().pop();
      expect(fattVedtakMutation?.state.variables).to.deep.equal(
        expectedVedtakRequest,
      );
    });
  });

  it("fatter vedtak med setning om maksdato når tom-dato er maksdato", async () => {
    const maksdato = {
      maxDate: {
        ...maksdatoMock.maxDate,
        forelopig_beregnet_slutt: inTenWeeks.toDate(),
      },
    };

    queryClient.setQueryData(
      maksdatoQueryKeys.maksdato(ARBEIDSTAKER_DEFAULT.personIdent),
      () => maksdato,
    );

    renderFattVedtakSkjema();

    const utbetalingCheckbox: HTMLInputElement = screen.getByLabelText(
      "Utbetaling må være igangsatt",
    );
    const arbeidsforholdCheckbox: HTMLInputElement = screen.getByLabelText(
      "Dokumentasjon på at arbeidsforholdet er opphørt",
    );
    const fritakCheckbox: HTMLInputElement = screen.getByLabelText(
      "Fritak fra arbeidsplikten er dokumentert",
    );

    await userEvent.click(utbetalingCheckbox);
    await userEvent.click(arbeidsforholdCheckbox);
    await userEvent.click(fritakCheckbox);

    const fraDato = getTextInput("Vedtaket gjelder fra");
    await changeTextInput(fraDato, today.format("DD.MM.YYYY"));
    const begrunnelseInput = getTextInput("Begrunnelse");
    await changeTextInput(begrunnelseInput, enBegrunnelse);

    await clickButton("Fatt vedtak");

    const expectedVedtakRequest: VedtakRequestDTO = {
      fom: today.format("YYYY-MM-DD"),
      tom: inTenWeeks.format("YYYY-MM-DD"),
      begrunnelse: enBegrunnelse,
      document: getExpectedVedtakDocument({
        fom: today.toDate(),
        tom: inTenWeeks.toDate(),
        begrunnelse: enBegrunnelse,
        tilDatoIsMaxDato: true,
      }),
    };

    await waitFor(() => {
      const fattVedtakMutation = queryClient.getMutationCache().getAll().pop();
      expect(fattVedtakMutation?.state.variables).to.deep.equal(
        expectedVedtakRequest,
      );
    });
  });

  it("åpner forhåndsvisning", async () => {
    renderFattVedtakSkjema();

    await clickButton("Forhåndsvisning");

    const forhandsvisModal = screen.getByRole("dialog", {
      name: "Forhåndsvis vedtaket",
      hidden: true,
    });
    expect(forhandsvisModal).to.exist;
    expect(
      within(forhandsvisModal).getAllByRole("button", {
        name: "Lukk",
        hidden: true,
      }),
    ).to.not.be.empty;
  });

  describe("utkast", () => {
    const draftKey = draftQueryKeys.draft(
      Draft.FRISKTILARBEID_VEDTAK,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );
    const draftPath = "*/api/draft/frisktilarbeid-vedtak";
    const savedDraft = {
      begrunnelse: "Lagret begrunnelse",
      fraDato: today.format("YYYY-MM-DD"),
      vedtakKrav: ["UTBETALING_IGANGSATT", "FRITAK_ARBEIDSPLIKT"],
    };
    let saveDraft: Mock<(draft: unknown) => void>;
    let deleteDraft: Mock<() => void>;

    beforeEach(() => {
      queryClient.removeQueries({ queryKey: draftKey });
      saveDraft = vi.fn();
      deleteDraft = vi.fn();
      mockServer.use(
        http.get(draftPath, () => HttpResponse.json(savedDraft)),
        http.put(draftPath, async ({ request }) => {
          const draft = await request.json();
          saveDraft(draft);
          return HttpResponse.json(draft);
        }),
        http.delete(draftPath, () => {
          deleteDraft();
          return new HttpResponse(null, { status: 204 });
        }),
      );
    });

    it("fyller ut skjema fra lagret utkast", async () => {
      renderFattVedtakSkjema();

      expect(await screen.findByDisplayValue("Lagret begrunnelse")).to.exist;
      expect(getTextInput("Vedtaket gjelder fra")).to.have.property(
        "value",
        today.format("DD.MM.YYYY"),
      );
      expect(
        screen.getByRole("textbox", { name: /Til dato/ }),
      ).to.have.property(
        "value",
        inTwelveWeeksMinusOneDay.format("DD.MM.YYYY"),
      );
      expect(
        screen.getByLabelText<HTMLInputElement>("Utbetaling må være igangsatt")
          .checked,
      ).to.be.true;
      expect(
        screen.getByLabelText<HTMLInputElement>(
          "Dokumentasjon på at arbeidsforholdet er opphørt",
        ).checked,
      ).to.be.false;
      expect(
        screen.getByLabelText<HTMLInputElement>(
          "Fritak fra arbeidsplikten er dokumentert",
        ).checked,
      ).to.be.true;
    });

    it("lagrer utkast ved endringer i skjema", async () => {
      renderFattVedtakSkjema();
      const begrunnelseInput =
        await screen.findByDisplayValue("Lagret begrunnelse");

      fireEvent.change(begrunnelseInput, {
        target: { value: "Endret begrunnelse" },
      });
      await userEvent.click(
        screen.getByLabelText(
          "Dokumentasjon på at arbeidsforholdet er opphørt",
        ),
      );
      await changeTextInput(
        getTextInput("Vedtaket gjelder fra"),
        threeWeeksAgo.format("DD.MM.YYYY"),
      );

      await waitFor(() =>
        expect(saveDraft).toHaveBeenCalledExactlyOnceWith({
          begrunnelse: "Endret begrunnelse",
          fraDato: threeWeeksAgo.format("YYYY-MM-DD"),
          vedtakKrav: [
            "UTBETALING_IGANGSATT",
            "ARBEIDSFORHOLD_OPPHORT",
            "FRITAK_ARBEIDSPLIKT",
          ],
        }),
      );
      expect(await screen.findByText(/Utkast lagret/)).to.exist;
    });

    it("sletter utkast etter at vedtak er fattet", async () => {
      queryClient.setQueryData(
        vedtakQueryKeys.vedtak(ARBEIDSTAKER_DEFAULT.personIdent),
        () => [],
      );
      mockServer.use(
        http.post(`*${ISFRISKTILARBEID_ROOT}/frisktilarbeid/vedtak`, () =>
          HttpResponse.json(createVedtak(today.toDate())),
        ),
      );
      renderFattVedtakSkjema();
      await screen.findByDisplayValue("Lagret begrunnelse");

      await userEvent.click(
        screen.getByLabelText(
          "Dokumentasjon på at arbeidsforholdet er opphørt",
        ),
      );
      await clickButton("Fatt vedtak");

      await waitFor(() => expect(deleteDraft).toHaveBeenCalledOnce());
      await waitFor(() =>
        expect(queryClient.getQueryData(draftKey)).to.equal(null),
      );
      expect(saveDraft).not.toHaveBeenCalled();
    });
  });
});
