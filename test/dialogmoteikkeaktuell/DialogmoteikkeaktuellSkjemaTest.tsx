import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { mockServer } from "../setup";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { ISDIALOGMOTE_ROOT, ISDIALOGMOTEKANDIDAT_ROOT } from "@/apiConstants";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { dialogmoteIkkeAktuellRoutePath } from "@/AppRouter";
import { stubFeatureTogglesApi } from "../stubs/stubUnleash";
import { arbeidstaker, navEnhet } from "../dialogmote/testData";
import { changeTextInput, clickButton, getTooLongText } from "../testUtils";
import { queryClientWithMockData } from "../testQueryClient";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { dialogmotekandidatQueryKeys } from "@/data/dialogmotekandidat/dialogmotekandidatQueryHooks";
import { ARBEIDSTAKER_DEFAULT } from "@/mocks/common/mockConstants";
import { dialogmotekandidatMock } from "@/mocks/isdialogmotekandidat/dialogmotekandidatMock";
import {
  CreateIkkeAktuellDTO,
  IkkeAktuellArsak,
  ikkeAktuellArsakTexts,
} from "@/data/dialogmotekandidat/types/dialogmoteikkeaktuellTypes";
import { renderWithRouter } from "../testRouterUtils";
import { dialogmoterQueryKeys } from "@/sider/dialogmoter/hooks/dialogmoteQueryHooks";
import DialogmoteIkkeAktuellSkjema from "@/sider/dialogmoter/components/ikkeaktuell/DialogmoteIkkeAktuellSkjema";

let queryClient: QueryClient;

describe("DialogmoteikkeaktuellSkjema", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
    queryClient.setQueryData(
      dialogmotekandidatQueryKeys.kandidat(ARBEIDSTAKER_DEFAULT.personIdent),
      () => dialogmotekandidatMock,
    );
    queryClient.setQueryData(
      dialogmoterQueryKeys.dialogmoter(ARBEIDSTAKER_DEFAULT.personIdent),
      () => [],
    );
    stubFeatureTogglesApi();
    mockServer.use(
      http.get(
        "*/api/draft/dialogmote-ikkeaktuell",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
  });

  const submitButtonText = "Sett ikke aktuell";

  describe("Mellomlagring", () => {
    it.each(["Endret beskrivelse", ""])(
      "gjenoppretter og lagrer beskrivelsen %j uten å velge årsak",
      async (text) => {
        const save = vi.fn();
        mockServer.use(
          http.get("*/api/draft/dialogmote-ikkeaktuell", () =>
            HttpResponse.json({ begrunnelse: "Lagret beskrivelse" }),
          ),
          http.put(
            "*/api/draft/dialogmote-ikkeaktuell",
            async ({ request }) => {
              const body = await request.json();
              save(body);
              return HttpResponse.json(body);
            },
          ),
        );

        renderDialogmoteikkeaktuellSkjema();
        const input = await screen.findByRole("textbox", {
          name: "Beskrivelse (valgfri)",
        });
        expect(input).to.have.property("value", "Lagret beskrivelse");
        expect(
          screen
            .getAllByRole<HTMLInputElement>("radio")
            .every((radio) => !radio.checked),
        ).to.equal(true);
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
        mockServer.use(
          http.get("*/api/draft/dialogmote-ikkeaktuell", () =>
            HttpResponse.json({ begrunnelse: "Lagret beskrivelse" }),
          ),
          http.delete("*/api/draft/dialogmote-ikkeaktuell", () => {
            deleteDraft();
            return new HttpResponse(null, { status: 200 });
          }),
          http.post(
            `*${ISDIALOGMOTEKANDIDAT_ROOT}/ikkeaktuell/personident`,
            () => new HttpResponse(null, { status }),
          ),
          http.post(
            `*${ISDIALOGMOTE_ROOT}/avvent/lukk`,
            () => new HttpResponse(null, { status: 200 }),
          ),
        );

        renderDialogmoteikkeaktuellSkjema();
        await screen.findByRole("textbox", { name: "Beskrivelse (valgfri)" });
        await passSkjemaInput(IkkeAktuellArsak.DIALOGMOTE_AVHOLDT);
        await clickButton(submitButtonText);

        if (status === 200) {
          await waitFor(() => expect(deleteDraft).toHaveBeenCalledOnce());
          await waitFor(() =>
            expect(
              queryClient.getQueryData(
                draftQueryKeys.draft(
                  Draft.DIALOGMOTE_IKKE_AKTUELL,
                  ARBEIDSTAKER_DEFAULT.personIdent,
                ),
              ),
            ).to.equal(null),
          );
        } else {
          await screen.findByText(/Det skjedde en uventet feil/);
          expect(deleteDraft).not.toHaveBeenCalled();
          expect(
            screen.getByRole("textbox", { name: "Beskrivelse (valgfri)" }),
          ).to.have.property("value", "Lagret beskrivelse");
        }
      },
    );
  });

  it("viser informasjonstekster", () => {
    renderDialogmoteikkeaktuellSkjema();

    expect(
      screen.getByText(
        "Det blir ikke sendt ut varsel eller brev til den sykmeldte.",
      ),
    ).to.not.be.empty;
    expect(
      screen.getByText(
        `Når du setter ikke aktuell vil arbeidstakeren bli fjernet fra kandidatlisten. Dersom du på et senere tidspunkt vurderer at det likevel er nødvendig med et dialogmøte, kan du kalle inn til dialogmøte ved å søke deg frem til denne arbeidstakeren.`,
      ),
    ).to.not.be.empty;
  });

  it("valideringsmeldinger forsvinner ved utbedring", async () => {
    renderDialogmoteikkeaktuellSkjema();
    await clickButton(submitButtonText);

    expect(await screen.findByText("Vennligst angi årsak.")).to.not.be.empty;

    const tooLongBeskrivelse = getTooLongText(2000);
    const beskrivelseInput = await screen.findByRole("textbox", {
      name: "Beskrivelse (valgfri)",
    });
    await changeTextInput(beskrivelseInput, tooLongBeskrivelse);
    const maxLengthErrorMsg = "1 tegn for mye";
    expect(screen.getAllByText(maxLengthErrorMsg)).to.not.be.empty;

    await passSkjemaInput(IkkeAktuellArsak.DIALOGMOTE_AVHOLDT, "beskrivelse");

    // Feilmeldinger forsvinner
    await waitFor(() => {
      expect(screen.queryAllByText("Vennligst angi årsak.")).to.be.empty;
    });
    await waitFor(() => {
      expect(screen.queryAllByText(maxLengthErrorMsg)).to.be.empty;
    });

    await clickButton(submitButtonText);
  });

  it("sett ikke aktuell med kun med obligatorisk verdier fra skjema", async () => {
    renderDialogmoteikkeaktuellSkjema();

    expect(screen.getAllByRole("radio")).to.have.length(6);

    await passSkjemaInput(IkkeAktuellArsak.DIALOGMOTE_AVHOLDT);

    await clickButton(submitButtonText);
    await waitFor(() => {
      const ikkeaktuellMutation = queryClient.getMutationCache().getAll()[0];
      const expectedCreateIkkeAktuellDTO: CreateIkkeAktuellDTO = {
        personIdent: arbeidstaker.personident,
        arsak: IkkeAktuellArsak.DIALOGMOTE_AVHOLDT,
        beskrivelse: "",
      };

      expect(ikkeaktuellMutation.state.variables).to.deep.equal(
        expectedCreateIkkeAktuellDTO,
      );
    });
  });

  it("sett ikke aktuell med alle verdier fra skjema", async () => {
    renderDialogmoteikkeaktuellSkjema();

    expect(screen.getAllByRole("radio")).to.have.length(6);

    const beskrivelse = "Dette er en begrunnelse";

    await passSkjemaInput(IkkeAktuellArsak.DIALOGMOTE_AVHOLDT, beskrivelse);

    await clickButton(submitButtonText);

    await waitFor(() => {
      const ikkeaktuellMutation = queryClient.getMutationCache().getAll()[0];
      const expectedCreateIkkeAktuellDTO: CreateIkkeAktuellDTO = {
        personIdent: arbeidstaker.personident,
        arsak: IkkeAktuellArsak.DIALOGMOTE_AVHOLDT,
        beskrivelse,
      };

      expect(ikkeaktuellMutation.state.variables).to.deep.equal(
        expectedCreateIkkeAktuellDTO,
      );
    });
  });
});

const renderDialogmoteikkeaktuellSkjema = () => {
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <DialogmoteIkkeAktuellSkjema />
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    dialogmoteIkkeAktuellRoutePath,
    [dialogmoteIkkeAktuellRoutePath],
  );
};

const passSkjemaInput = async (
  ikkeaktuellArsak: IkkeAktuellArsak,
  beskrivelse?: string,
) => {
  const arsakRadioButton = screen.getByText(
    ikkeAktuellArsakTexts[ikkeaktuellArsak],
  );
  fireEvent.click(arsakRadioButton);

  if (beskrivelse) {
    const beskrivelseInput = await screen.findByRole("textbox", {
      name: "Beskrivelse (valgfri)",
    });
    await changeTextInput(beskrivelseInput, beskrivelse);
  }
};
