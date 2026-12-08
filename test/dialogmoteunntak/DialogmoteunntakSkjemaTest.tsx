import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { mockServer } from "../setup";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { ISDIALOGMOTE_ROOT, ISDIALOGMOTEKANDIDAT_ROOT } from "@/apiConstants";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { dialogmoteUnntakRoutePath } from "@/AppRouter";
import { stubFeatureTogglesApi } from "../stubs/stubUnleash";
import { arbeidstaker, navEnhet } from "../dialogmote/testData";
import { changeTextInput, clickButton, getTooLongText } from "../testUtils";
import { queryClientWithMockData } from "../testQueryClient";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import DialogmoteunntakSkjema, {
  dialogmoteunntakSkjemaBeskrivelseMaxLength,
  texts as unntakSkjemaTexts,
} from "../../src/components/dialogmoteunntak/DialogmoteunntakSkjema";
import { dialogmotekandidatQueryKeys } from "@/data/dialogmotekandidat/dialogmotekandidatQueryHooks";
import { ARBEIDSTAKER_DEFAULT } from "@/mocks/common/mockConstants";
import { dialogmotekandidatMock } from "@/mocks/isdialogmotekandidat/dialogmotekandidatMock";
import {
  createUnntakArsakTexts,
  CreateUnntakDTO,
  ValidUnntakArsak,
} from "@/data/dialogmotekandidat/types/dialogmoteunntakTypes";
import { renderWithRouter } from "../testRouterUtils";
import { dialogmoterQueryKeys } from "@/sider/dialogmoter/hooks/dialogmoteQueryHooks";

let queryClient: QueryClient;

describe("DialogmoteunntakSkjema", () => {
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
        "*/api/draft/dialogmote-unntak",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
  });

  const submitButtonText = "Sett unntak";

  describe("Mellomlagring", () => {
    it.each(["Endret beskrivelse", ""])(
      "gjenoppretter og lagrer beskrivelsen %j uten å velge årsak",
      async (text) => {
        const save = vi.fn();
        mockServer.use(
          http.get("*/api/draft/dialogmote-unntak", () =>
            HttpResponse.json({ begrunnelse: "Lagret beskrivelse" }),
          ),
          http.put("*/api/draft/dialogmote-unntak", async ({ request }) => {
            const body = await request.json();
            save(body);
            return HttpResponse.json(body);
          }),
        );

        renderDialogmoteunntakSkjema();
        const input = await screen.findByRole("textbox", {
          name: unntakSkjemaTexts.beskrivelseLabel,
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
          http.get("*/api/draft/dialogmote-unntak", () =>
            HttpResponse.json({ begrunnelse: "Lagret beskrivelse" }),
          ),
          http.delete("*/api/draft/dialogmote-unntak", () => {
            deleteDraft();
            return new HttpResponse(null, { status: 200 });
          }),
          http.post(
            `*${ISDIALOGMOTEKANDIDAT_ROOT}/unntak/personident`,
            () => new HttpResponse(null, { status }),
          ),
          http.post(
            `*${ISDIALOGMOTE_ROOT}/avvent/lukk`,
            () => new HttpResponse(null, { status: 200 }),
          ),
        );

        renderDialogmoteunntakSkjema();
        await screen.findByRole("textbox", {
          name: unntakSkjemaTexts.beskrivelseLabel,
        });
        await passSkjemaInput(
          ValidUnntakArsak.FORVENTET_FRISKMELDING_INNEN_28UKER,
        );
        await clickButton(submitButtonText);

        if (status === 200) {
          await waitFor(() => expect(deleteDraft).toHaveBeenCalledOnce());
          expect(
            queryClient.getQueryData(
              draftQueryKeys.draft(
                Draft.DIALOGMOTE_UNNTAK,
                ARBEIDSTAKER_DEFAULT.personIdent,
              ),
            ),
          ).to.equal(null);
        } else {
          await screen.findByText(/Det skjedde en uventet feil/);
          expect(deleteDraft).not.toHaveBeenCalled();
          expect(
            await screen.findByRole("textbox", {
              name: unntakSkjemaTexts.beskrivelseLabel,
            }),
          ).to.have.property("value", "Lagret beskrivelse");
        }
      },
    );
  });

  it("viser informasjonstekster", () => {
    renderDialogmoteunntakSkjema();

    expect(screen.getByText(unntakSkjemaTexts.noBrev)).to.not.be.empty;
    expect(screen.getByText(unntakSkjemaTexts.unntakInfo)).to.not.be.empty;
  });

  it("valideringsmeldinger forsvinner ved utbedring", async () => {
    renderDialogmoteunntakSkjema();
    await clickButton(submitButtonText);

    expect(await screen.findByText(unntakSkjemaTexts.arsakErrorMessage)).to.not
      .be.empty;

    const tooLongBeskrivelse = getTooLongText(
      dialogmoteunntakSkjemaBeskrivelseMaxLength,
    );
    const beskrivelseInput = await screen.findByRole("textbox", {
      name: unntakSkjemaTexts.beskrivelseLabel,
    });
    await changeTextInput(beskrivelseInput, tooLongBeskrivelse);
    const maxLengthErrorMsg = "1 tegn for mye";
    expect(screen.getAllByText(maxLengthErrorMsg)).to.not.be.empty;

    await passSkjemaInput(
      ValidUnntakArsak.FORVENTET_FRISKMELDING_INNEN_28UKER,
      "beskrivelse",
    );

    // Feilmeldinger forsvinner
    await waitFor(() => {
      expect(screen.queryAllByText(unntakSkjemaTexts.arsakErrorMessage)).to.be
        .empty;
    });
    await waitFor(() => {
      expect(screen.queryAllByText(maxLengthErrorMsg)).to.be.empty;
    });

    await clickButton(submitButtonText);
  });

  it("sett unntak med kun med obligatorisk verdier fra skjema", async () => {
    renderDialogmoteunntakSkjema();

    expect(screen.getAllByRole("radio")).to.have.length(4);

    await passSkjemaInput(ValidUnntakArsak.FORVENTET_FRISKMELDING_INNEN_28UKER);

    await clickButton(submitButtonText);
    await waitFor(() => {
      const unntakMutation = queryClient.getMutationCache().getAll()[0];
      const expectedCreateUnntakDTO: CreateUnntakDTO = {
        personIdent: arbeidstaker.personident,
        arsak: ValidUnntakArsak.FORVENTET_FRISKMELDING_INNEN_28UKER,
        beskrivelse: "",
      };

      expect(unntakMutation.state.variables).to.deep.equal(
        expectedCreateUnntakDTO,
      );
    });
  });

  it("sett unntak med alle verdier fra skjema", async () => {
    renderDialogmoteunntakSkjema();

    expect(screen.getAllByRole("radio")).to.have.length(4);

    const beskrivelse = "Dette er en begrunnelse";

    await passSkjemaInput(
      ValidUnntakArsak.FORVENTET_FRISKMELDING_INNEN_28UKER,
      beskrivelse,
    );

    await clickButton(submitButtonText);

    await waitFor(() => {
      const unntakMutation = queryClient.getMutationCache().getAll()[0];
      const expectedCreateUnntakDTO: CreateUnntakDTO = {
        personIdent: arbeidstaker.personident,
        arsak: ValidUnntakArsak.FORVENTET_FRISKMELDING_INNEN_28UKER,
        beskrivelse,
      };

      expect(unntakMutation.state.variables).to.deep.equal(
        expectedCreateUnntakDTO,
      );
    });
  });
});

const renderDialogmoteunntakSkjema = () => {
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <DialogmoteunntakSkjema />
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    dialogmoteUnntakRoutePath,
    [dialogmoteUnntakRoutePath],
  );
};

const passSkjemaInput = async (
  arsak: ValidUnntakArsak,
  beskrivelse?: string,
) => {
  const arsakRadioButton = screen.getByText(createUnntakArsakTexts[arsak]);
  fireEvent.click(arsakRadioButton);

  if (beskrivelse) {
    const beskrivelseInput = await screen.findByRole("textbox", {
      name: unntakSkjemaTexts.beskrivelseLabel,
    });
    await changeTextInput(beskrivelseInput, beskrivelse);
  }
};
