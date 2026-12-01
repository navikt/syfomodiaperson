import { afterEach, beforeEach, describe, expect, it } from "vitest";
import AvlysDialogmoteSkjema, {
  MAX_LENGTH_AVLYS_BEGRUNNELSE,
  texts as avlysningSkjemaTexts,
} from "@/sider/dialogmoter/components/avlys/AvlysDialogmoteSkjema";
import {
  changeTextInput,
  clickButton,
  getTextInput,
  getTooLongText,
} from "../testUtils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { dialogmoteRoutePath } from "@/AppRouter";
import { stubAvlysApi } from "../stubs/stubIsdialogmote";
import { dialogmote, dialogmoteMedBehandler, moteTekster } from "./testData";
import { DialogmoteDTO } from "@/sider/dialogmoter/types/dialogmoteTypes";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectedAvlysningDocuments } from "./testDataDocuments";
import { queryClientWithMockData } from "../testQueryClient";
import { renderWithRouter } from "../testRouterUtils";
import { Malform, MalformProvider } from "@/context/malform/MalformContext";
import { getAvlysningTexts } from "@/sider/dialogmoter/hooks/dialogmoteTexts";
import { StoreKey } from "@/hooks/useLocalStorageState";

let queryClient: QueryClient;

describe("AvlysDialogmoteSkjemaTest", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
  });

  afterEach(() => {
    localStorage.setItem(StoreKey.MALFORM, Malform.BOKMAL);
  });

  it("viser møtetidspunkt", () => {
    renderAvlysDialogmoteSkjema(dialogmote);

    expect(screen.getByText("Gjelder dialogmøtet")).to.exist;
    expect(screen.getByText("Mandag 10. mai 2021 kl. 09.00")).to.exist;
  });
  it("validerer begrunnelser", async () => {
    renderAvlysDialogmoteSkjema(dialogmote);
    await clickButton("Send");

    expect(
      await screen.findByText(
        avlysningSkjemaTexts.begrunnelseArbeidstakerMissing,
      ),
    ).to.exist;
    expect(
      await screen.findByText(
        avlysningSkjemaTexts.begrunnelseArbeidsgiverMissing,
      ),
    ).to.exist;
  });
  it("validerer begrunnelse til behandler når behandler er med", async () => {
    renderAvlysDialogmoteSkjema(dialogmoteMedBehandler);
    await clickButton("Send");

    expect(
      await screen.findByText(avlysningSkjemaTexts.begrunnelseBehandlerMissing),
    ).to.exist;
  });
  it("valideringsmeldinger forsvinner ved utbedring", async () => {
    renderAvlysDialogmoteSkjema(dialogmote);
    await clickButton("Send");
    expect(
      await screen.findByText(
        avlysningSkjemaTexts.begrunnelseArbeidstakerMissing,
      ),
    ).to.exist;
    expect(
      await screen.findByText(
        avlysningSkjemaTexts.begrunnelseArbeidsgiverMissing,
      ),
    ).to.exist;

    // Angi begrunnelser
    const begrunnelseArbeidstakerInput = getTextInput(
      "Begrunnelse til arbeidstakeren",
    );
    const begrunnelseArbeidsgiverInput = getTextInput(
      "Begrunnelse til nærmeste leder",
    );
    await changeTextInput(
      begrunnelseArbeidstakerInput,
      moteTekster.fritekstTilArbeidstaker,
    );
    await changeTextInput(
      begrunnelseArbeidsgiverInput,
      moteTekster.fritekstTilArbeidsgiver,
    );

    // Feilmeldinger forsvinner
    await waitFor(() => {
      expect(
        screen.queryByText(avlysningSkjemaTexts.begrunnelseArbeidstakerMissing),
      ).to.not.exist;
    });
    await waitFor(() => {
      expect(
        screen.queryByText(avlysningSkjemaTexts.begrunnelseArbeidsgiverMissing),
      ).to.not.exist;
    });

    // Fjern begrunnelser
    await changeTextInput(begrunnelseArbeidstakerInput, "");
    await changeTextInput(begrunnelseArbeidsgiverInput, "");

    // Feilmeldinger vises
    expect(
      await screen.findByText(
        avlysningSkjemaTexts.begrunnelseArbeidstakerMissing,
      ),
    ).to.exist;
    expect(
      await screen.findByText(
        avlysningSkjemaTexts.begrunnelseArbeidsgiverMissing,
      ),
    ).to.exist;
  });
  it("validerer maks lengde på begrunnelser", async () => {
    renderAvlysDialogmoteSkjema(dialogmoteMedBehandler);

    const begrunnelseArbeidstakerInput = getTextInput(
      "Begrunnelse til arbeidstakeren",
    );

    const begrunnelseArbeidsgiverInput = getTextInput(
      "Begrunnelse til nærmeste leder",
    );
    const begrunnelseBehandlerInput = getTextInput("Begrunnelse til behandler");
    const tooLongFritekst = getTooLongText(MAX_LENGTH_AVLYS_BEGRUNNELSE);
    await changeTextInput(begrunnelseArbeidstakerInput, tooLongFritekst);
    await changeTextInput(begrunnelseArbeidsgiverInput, tooLongFritekst);
    await changeTextInput(begrunnelseBehandlerInput, tooLongFritekst);

    await clickButton("Send");

    expect(await screen.findAllByText("1 tegn for mye")).to.not.be.empty;
  });
  it("avlyser møte ved submit", async () => {
    stubAvlysApi(dialogmote.uuid);
    renderAvlysDialogmoteSkjema(dialogmote);

    const begrunnelseArbeidstakerInput = getTextInput(
      "Begrunnelse til arbeidstakeren",
    );
    const begrunnelseArbeidsgiverInput = getTextInput(
      "Begrunnelse til nærmeste leder",
    );
    await changeTextInput(
      begrunnelseArbeidstakerInput,
      moteTekster.fritekstTilArbeidstaker,
    );
    await changeTextInput(
      begrunnelseArbeidsgiverInput,
      moteTekster.fritekstTilArbeidsgiver,
    );

    const expectedSendtDato = new Date();
    await clickButton("Send");

    await waitFor(() => {
      const avlysMutation = queryClient.getMutationCache().getAll()[0];
      const expectedAvlysningDto = {
        arbeidsgiver: {
          avlysning: expectedAvlysningDocuments.arbeidsgiver(expectedSendtDato),
          begrunnelse: moteTekster.fritekstTilArbeidsgiver,
        },
        arbeidstaker: {
          avlysning: expectedAvlysningDocuments.arbeidstaker(expectedSendtDato),
          begrunnelse: moteTekster.fritekstTilArbeidstaker,
        },
      };
      expect(avlysMutation.state.variables).to.deep.equal(expectedAvlysningDto);
    });
  });
  it("avlyser med behandler ved submit når behandler er med", async () => {
    stubAvlysApi(dialogmote.uuid);
    renderAvlysDialogmoteSkjema(dialogmoteMedBehandler);

    const begrunnelseArbeidstakerInput = getTextInput(
      "Begrunnelse til arbeidstakeren",
    );
    const begrunnelseArbeidsgiverInput = getTextInput(
      "Begrunnelse til nærmeste leder",
    );
    const begrunnelseBehandlerInput = getTextInput("Begrunnelse til behandler");
    await changeTextInput(
      begrunnelseArbeidstakerInput,
      moteTekster.fritekstTilArbeidstaker,
    );
    await changeTextInput(
      begrunnelseArbeidsgiverInput,
      moteTekster.fritekstTilArbeidsgiver,
    );
    await changeTextInput(
      begrunnelseBehandlerInput,
      moteTekster.fritekstTilBehandler,
    );

    const expectedSendtDato = new Date();
    await clickButton("Send");

    await waitFor(() => {
      const avlysMutation = queryClient.getMutationCache().getAll()[0];
      const expectedAvlysningDto = {
        arbeidsgiver: {
          avlysning: expectedAvlysningDocuments.arbeidsgiver(expectedSendtDato),
          begrunnelse: moteTekster.fritekstTilArbeidsgiver,
        },
        arbeidstaker: {
          avlysning: expectedAvlysningDocuments.arbeidstaker(expectedSendtDato),
          begrunnelse: moteTekster.fritekstTilArbeidstaker,
        },
        behandler: {
          avlysning: expectedAvlysningDocuments.behandler(expectedSendtDato),
          begrunnelse: moteTekster.fritekstTilBehandler,
        },
      };
      expect(avlysMutation.state.variables).to.deep.equal(expectedAvlysningDto);
    });
  });
  it("forhåndsviser avlysning til arbeidstaker", async () => {
    renderAvlysDialogmoteSkjema(dialogmote);

    const begrunnelseArbeidstakerInput = getTextInput(
      "Begrunnelse til arbeidstakeren",
    );
    const begrunnelseArbeidsgiverInput = getTextInput(
      "Begrunnelse til nærmeste leder",
    );
    await changeTextInput(
      begrunnelseArbeidstakerInput,
      moteTekster.fritekstTilArbeidstaker,
    );
    await changeTextInput(
      begrunnelseArbeidsgiverInput,
      moteTekster.fritekstTilArbeidsgiver,
    );

    const previewButtons = screen.getAllByRole("button", {
      name: "Forhåndsvisning",
    });
    expect(previewButtons).to.have.length(2);
    const expectedSendtDato = new Date();
    await userEvent.click(previewButtons[0]);

    const forhandsvisningAvlysningArbeidstaker = screen.getAllByRole("dialog", {
      hidden: true,
    })[0];

    expect(
      within(forhandsvisningAvlysningArbeidstaker).getByRole("heading", {
        name: avlysningSkjemaTexts.forhandsvisningArbeidstakerTitle,
        hidden: true,
      }),
    ).to.exist;
    expect(
      within(forhandsvisningAvlysningArbeidstaker).getByRole("heading", {
        name: avlysningSkjemaTexts.forhandsvisningSubtitle,
        hidden: true,
      }),
    ).to.exist;
    expectedAvlysningDocuments
      .arbeidstaker(expectedSendtDato)
      .flatMap((documentComponent) => documentComponent.texts)
      .forEach((text) => {
        expect(within(forhandsvisningAvlysningArbeidstaker).getByText(text)).to
          .exist;
      });
  });
  it("forhåndsviser avlysning til arbeidsgiver", async () => {
    renderAvlysDialogmoteSkjema(dialogmote);

    const begrunnelseArbeidstakerInput = getTextInput(
      "Begrunnelse til arbeidstakeren",
    );
    const begrunnelseArbeidsgiverInput = getTextInput(
      "Begrunnelse til nærmeste leder",
    );
    await changeTextInput(
      begrunnelseArbeidstakerInput,
      moteTekster.fritekstTilArbeidstaker,
    );
    await changeTextInput(
      begrunnelseArbeidsgiverInput,
      moteTekster.fritekstTilArbeidsgiver,
    );

    const previewButtons = screen.getAllByRole("button", {
      name: "Forhåndsvisning",
    });
    expect(previewButtons).to.have.length(2);
    const expectedSendtDato = new Date();
    await userEvent.click(previewButtons[1]);

    const forhandsvisningAvlysningArbeidsgiver = screen.getAllByRole("dialog", {
      hidden: true,
    })[1];
    expect(
      within(forhandsvisningAvlysningArbeidsgiver).getByRole("heading", {
        name: avlysningSkjemaTexts.forhandsvisningArbeidsgiverTitle,
        hidden: true,
      }),
    ).to.exist;
    expect(
      within(forhandsvisningAvlysningArbeidsgiver).getByRole("heading", {
        name: avlysningSkjemaTexts.forhandsvisningSubtitle,
        hidden: true,
      }),
    ).to.exist;
    expectedAvlysningDocuments
      .arbeidsgiver(expectedSendtDato)
      .flatMap((documentComponent) => documentComponent.texts)
      .forEach((text) => {
        expect(within(forhandsvisningAvlysningArbeidsgiver).getByText(text)).to
          .exist;
      });
  });
  it("forhåndsviser avlysning til behandler når behandler er med", async () => {
    renderAvlysDialogmoteSkjema(dialogmoteMedBehandler);

    const begrunnelseArbeidstakerInput = getTextInput(
      "Begrunnelse til arbeidstakeren",
    );
    const begrunnelseArbeidsgiverInput = getTextInput(
      "Begrunnelse til nærmeste leder",
    );
    const begrunnelseBehandlerInput = getTextInput("Begrunnelse til behandler");
    await changeTextInput(
      begrunnelseArbeidstakerInput,
      moteTekster.fritekstTilArbeidstaker,
    );
    await changeTextInput(
      begrunnelseArbeidsgiverInput,
      moteTekster.fritekstTilArbeidsgiver,
    );
    await changeTextInput(
      begrunnelseBehandlerInput,
      moteTekster.fritekstTilBehandler,
    );

    const previewButtons = screen.getAllByRole("button", {
      name: "Forhåndsvisning",
    });
    expect(previewButtons).to.have.length(3);
    const expectedSendtDato = new Date();
    await userEvent.click(previewButtons[2]);

    const forhandsvisningAvlysningBehandler = screen.getAllByRole("dialog", {
      hidden: true,
    })[2];
    expect(
      within(forhandsvisningAvlysningBehandler).getByRole("heading", {
        name: avlysningSkjemaTexts.forhandsvisningBehandlerTitle,
        hidden: true,
      }),
    ).to.exist;
    expect(
      within(forhandsvisningAvlysningBehandler).getByRole("heading", {
        name: avlysningSkjemaTexts.forhandsvisningSubtitle,
        hidden: true,
      }),
    ).to.exist;
    expectedAvlysningDocuments
      .behandler(expectedSendtDato)
      .flatMap((documentComponent) => documentComponent.texts)
      .forEach((text) => {
        expect(within(forhandsvisningAvlysningBehandler).getByText(text)).to
          .exist;
      });
  });

  it("forhåndsviser avlysning med nynorsktekster hvis dette er valgt", async () => {
    renderAvlysDialogmoteSkjema(dialogmoteMedBehandler);

    const malformRadioNynorsk = screen.getByRole("radio", {
      name: "Nynorsk",
    });
    await userEvent.click(malformRadioNynorsk);

    const forhandsvisningButton = screen.getAllByRole("button", {
      name: "Forhåndsvisning",
    })[0];
    await userEvent.click(forhandsvisningButton);

    expect(
      screen.getByText(getAvlysningTexts(Malform.NYNORSK).intro1, {
        exact: false,
      }),
    ).to.exist;
    expect(screen.getByText(getAvlysningTexts(Malform.NYNORSK).header)).to
      .exist;
  });

  it("tomt fritekst feiler validering", async () => {
    renderAvlysDialogmoteSkjema(dialogmoteMedBehandler);

    const fritekstArbeidstakerInput = getTextInput(
      "Begrunnelse til arbeidstakeren",
    );
    const fritekstArbeidsgiverInput = getTextInput(
      "Begrunnelse til nærmeste leder",
    );
    const fritekstBehandlerInput = getTextInput("Begrunnelse til behandler");
    await changeTextInput(fritekstArbeidstakerInput, "   ");
    await changeTextInput(fritekstBehandlerInput, "   ");
    await changeTextInput(fritekstArbeidsgiverInput, "   ");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("Vennligst angi begrunnelse til arbeidstakeren"),
    ).to.exist;
    expect(
      await screen.findByText("Vennligst angi begrunnelse til nærmeste leder"),
    ).to.exist;
    expect(await screen.findByText("Vennligst angi begrunnelse til behandler"))
      .to.exist;
  });
});

const renderAvlysDialogmoteSkjema = (dialogmote: DialogmoteDTO) => {
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <MalformProvider>
        <AvlysDialogmoteSkjema dialogmote={dialogmote} pageTitle="test" />
      </MalformProvider>
    </QueryClientProvider>,
    `${dialogmoteRoutePath}/:dialogmoteUuid/avlys`,
    [`${dialogmoteRoutePath}/123abc/avlys`],
  );
};
