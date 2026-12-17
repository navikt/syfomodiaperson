import { dialogmoteRoutePath } from "@/AppRouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import EndreDialogmoteSkjema, {
  MAX_LENGTH_ENDRE_BEGRUNNELSE,
  texts,
} from "@/sider/dialogmoter/components/endre/components/EndreDialogmoteSkjema";
import {
  changeTextInput,
  clickButton,
  getTextInput,
  getTooLongText,
} from "../testUtils";
import { afterEach, beforeEach, describe, expect, it, Mock, vi } from "vitest";
import { stubDialogmoterApi, stubEndreApi } from "../stubs/stubIsdialogmote";
import {
  dialogmote,
  dialogmoteMedBehandler,
  endretMote,
  moteTekster,
  navEnhet,
} from "./testData";
import {
  DialogmoteDTO,
  EndreDialogmoteDTO,
} from "@/sider/dialogmoter/types/dialogmoteTypes";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectedEndringDocuments } from "./testDataDocuments";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { renderWithRouter } from "../testRouterUtils";
import { stubFeatureTogglesApi } from "../stubs/stubUnleash";
import { queryClientWithMockData } from "../testQueryClient";
import { DocumentComponentType } from "@/data/documentcomponent/documentComponentTypes";
import { Malform, MalformProvider } from "@/context/malform/MalformContext";
import { getEndreTexts } from "@/sider/dialogmoter/hooks/dialogmoteTexts";
import { StoreKey } from "@/hooks/useLocalStorageState";
import {
  behandlerDoktorLegesen,
  behandlerLegoLasLegesen,
  behandlerSokDialogmeldingMock,
} from "@/mocks/isdialogmelding/behandlereDialogmeldingMock";
import { mockServer } from "../setup";
import { http, HttpResponse } from "msw";
import { formatDateTimeWithComma } from "@/utils/datoUtils";
import { ISDIALOGMELDING_ROOT, ISDIALOGMOTE_ROOT } from "@/apiConstants";
import { defaultErrorTexts } from "@/api/errors";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { ARBEIDSTAKER_DEFAULT } from "@/mocks/common/mockConstants";

let queryClient: QueryClient;

describe("EndreDialogmoteSkjemaTest", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
    stubDialogmoterApi();
  });

  afterEach(() => {
    localStorage.setItem(StoreKey.MALFORM, Malform.BOKMAL);
  });

  it("validerer begrunnelser og dato", async () => {
    renderEndreDialogmoteSkjema(dialogmote);

    await clickButton("Send");

    expect(await screen.findByText(texts.begrunnelseArbeidstakerMissing)).to
      .exist;
    expect(await screen.findByText(texts.begrunnelseArbeidsgiverMissing)).to
      .exist;
    expect(await screen.findByText(/Tidspunktet har passert/)).to.exist;
  });
  it("validerer begrunnelse til behandler når behandler er med", async () => {
    renderEndreDialogmoteSkjema(dialogmoteMedBehandler);

    await clickButton("Send");

    expect(await screen.findByText(texts.begrunnelseBehandlerMissing)).to.exist;
  });
  it("valideringsmeldinger forsvinner ved utbedring", async () => {
    renderEndreDialogmoteSkjema(dialogmote);

    await clickButton("Send");

    expect(await screen.findByText(texts.begrunnelseArbeidstakerMissing)).to
      .exist;
    expect(await screen.findByText(texts.begrunnelseArbeidsgiverMissing)).to
      .exist;
    expect(await screen.findByText(/Tidspunktet har passert/)).to.exist;

    // Angi dato og begrunnelser
    const datoInput = screen.getByRole("textbox", {
      name: "Dato",
      hidden: true,
    });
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
    await changeTextInput(datoInput, endretMote.dato);
    await clickButton("Send");

    // Feilmeldinger forsvinner
    await waitFor(() => {
      expect(screen.queryByText(texts.begrunnelseArbeidstakerMissing)).to.not
        .exist;
    });
    await waitFor(() => {
      expect(screen.queryByText(texts.begrunnelseArbeidsgiverMissing)).to.not
        .exist;
    });
    await waitFor(() => {
      expect(screen.queryByText(/Tidspunktet har passert/)).to.not.exist;
    });

    // Fjern begrunnelser
    await changeTextInput(begrunnelseArbeidstakerInput, "");
    await changeTextInput(begrunnelseArbeidsgiverInput, "");

    // Feilmeldinger vises
    expect(await screen.findByText(texts.begrunnelseArbeidstakerMissing)).to
      .exist;
    expect(await screen.findByText(texts.begrunnelseArbeidsgiverMissing)).to
      .exist;
  });
  it("validerer maks lengde på begrunnelser", async () => {
    renderEndreDialogmoteSkjema(dialogmoteMedBehandler);
    const begrunnelseArbeidstakerInput = getTextInput(
      "Begrunnelse til arbeidstakeren",
    );

    const begrunnelseArbeidsgiverInput = getTextInput(
      "Begrunnelse til nærmeste leder",
    );
    const begrunnelseBehandlerInput = getTextInput("Begrunnelse til behandler");
    const tooLongFritekst = getTooLongText(MAX_LENGTH_ENDRE_BEGRUNNELSE);
    await changeTextInput(begrunnelseArbeidstakerInput, tooLongFritekst);
    await changeTextInput(begrunnelseArbeidsgiverInput, tooLongFritekst);
    await changeTextInput(begrunnelseBehandlerInput, tooLongFritekst);

    await clickButton("Send");

    expect(await screen.findAllByText("1 tegn for mye")).to.not.be.empty;
  });

  it("endrer møte ved submit", async () => {
    stubEndreApi(dialogmote.uuid);
    renderEndreDialogmoteSkjema(dialogmote);
    await passSkjemaInput();

    const expectedSendtDato = new Date();
    await clickButton("Send");

    await waitFor(() => {
      const endreMutation = queryClient.getMutationCache().getAll()[0];
      const expectedEndring = {
        arbeidsgiver: {
          begrunnelse: moteTekster.fritekstTilArbeidsgiver,
          endringsdokument: expectedEndringDocuments.arbeidsgiver(
            false,
            expectedSendtDato,
          ),
        },
        arbeidstaker: {
          begrunnelse: moteTekster.fritekstTilArbeidstaker,
          endringsdokument: expectedEndringDocuments.arbeidstaker(
            false,
            expectedSendtDato,
          ),
        },
        videoLink: endretMote.videolink,
        sted: endretMote.sted,
        tid: endretMote.datoTid,
      };
      expect(endreMutation.state.variables).to.deep.equal(expectedEndring);
      expect(endreMutation.state.status).to.equal("success");
    });
  });

  it("trimmer videolenke i endring som sendes til api", async () => {
    stubEndreApi(dialogmote.uuid);
    renderEndreDialogmoteSkjema(dialogmote);
    await passSkjemaInput();

    const link = "https://video.nav.no/abc";
    const videoLinkInput = getTextInput("Lenke til videomøte (valgfritt)");
    const linkWithWhitespace = `   ${link}  `;
    await changeTextInput(videoLinkInput, linkWithWhitespace);

    await clickButton("Send");

    let endreMutation;
    await waitFor(() => {
      endreMutation = queryClient.getMutationCache().getAll()[0];
      expect(endreMutation?.state.status).to.equal("success");
    });

    const { videoLink, arbeidsgiver, arbeidstaker } = endreMutation.state
      .variables as unknown as EndreDialogmoteDTO;

    const linkDocumentComponents = [
      ...arbeidsgiver.endringsdokument,
      ...arbeidstaker.endringsdokument,
    ].filter((d) => d.type === DocumentComponentType.LINK);

    expect(linkDocumentComponents).to.have.length(2);
    linkDocumentComponents.forEach((documentComponentLink) =>
      expect(documentComponentLink.texts[0]).to.equal(link),
    );
    expect(videoLink).to.equal(link);
  });

  it("endrer møte med behandler ved submit når behandler er med", async () => {
    stubEndreApi(dialogmote.uuid);
    stubFeatureTogglesApi();
    renderEndreDialogmoteSkjema(dialogmoteMedBehandler);
    await passSkjemaInput();
    const begrunnelseBehandlerInput = getTextInput("Begrunnelse til behandler");
    await changeTextInput(
      begrunnelseBehandlerInput,
      moteTekster.fritekstTilBehandler,
    );

    const expectedSendtDato = new Date();
    await clickButton("Send");

    await waitFor(() => {
      const endreMutation = queryClient.getMutationCache().getAll()[0];
      const expectedEndring = {
        arbeidsgiver: {
          begrunnelse: moteTekster.fritekstTilArbeidsgiver,
          endringsdokument: expectedEndringDocuments.arbeidsgiver(
            true,
            expectedSendtDato,
          ),
        },
        arbeidstaker: {
          begrunnelse: moteTekster.fritekstTilArbeidstaker,
          endringsdokument: expectedEndringDocuments.arbeidstaker(
            true,
            expectedSendtDato,
          ),
        },
        behandler: {
          fritekst: moteTekster.fritekstTilBehandler,
          moteDokument: expectedEndringDocuments.behandler(expectedSendtDato),
        },
        videoLink: endretMote.videolink,
        sted: endretMote.sted,
        tid: endretMote.datoTid,
      };
      expect(endreMutation.state.variables).to.deep.equal(expectedEndring);
      expect(endreMutation.state.status).to.equal("success");
    });
  });
  describe("ny behandler", () => {
    it("legger til valgt behandler i endring som sendes til api", async () => {
      stubEndreApi(dialogmote.uuid);
      renderEndreDialogmoteSkjema(dialogmote);
      await passSkjemaInput();

      await userEvent.click(
        screen.getByRole("radio", { name: /Lego Las Legesen/ }),
      );
      await changeTextInput(
        getTextInput(texts.fritekstBehandler),
        moteTekster.fritekstTilBehandler,
      );
      await clickButton("Send");

      await waitFor(() => {
        const endreMutation = queryClient.getMutationCache().getAll()[0];
        const { behandler, arbeidstaker, arbeidsgiver } = endreMutation.state
          .variables as unknown as EndreDialogmoteDTO;
        expect(JSON.stringify(arbeidstaker.endringsdokument)).to.contain(
          "Lego Las Legesen",
        );
        expect(JSON.stringify(arbeidsgiver.endringsdokument)).to.contain(
          "Lego Las Legesen",
        );
        [arbeidstaker.endringsdokument, arbeidsgiver.endringsdokument].forEach(
          (document) => {
            const paragraphs = document.flatMap((component) => component.texts);
            expect(paragraphs).toContain(
              getEndreTexts(Malform.BOKMAL).lagtTilBehandler,
            );
            expect(paragraphs).toContain(
              getEndreTexts(Malform.BOKMAL).endretTidspunkt.replace(
                "{tidspunkt}",
                formatDateTimeWithComma(dialogmote.tid),
              ),
            );
          },
        );
        expect(behandler?.deltaker).to.deep.equal({
          personIdent: behandlerLegoLasLegesen.fnr,
          behandlerRef: behandlerLegoLasLegesen.behandlerRef,
          behandlerNavn: "Lego Las Legesen",
          behandlerKontor: behandlerLegoLasLegesen.kontor,
        });
        expect(behandler?.fritekst).to.equal(moteTekster.fritekstTilBehandler);
        expect(behandler?.moteDokument).to.not.be.empty;
        expect(endreMutation.state.status).to.equal("success");
      });
    });

    it("does not describe rescheduling when only adding a behandler", async () => {
      stubEndreApi(dialogmote.uuid);
      renderEndreDialogmoteSkjema({
        ...dialogmote,
        tid: endretMote.datoTid,
      });
      await passSkjemaInput();
      await userEvent.click(
        screen.getByRole("radio", { name: /Lego Las Legesen/ }),
      );

      await clickButton("Send");

      await waitFor(() => {
        const mutation = queryClient.getMutationCache().getAll()[0];
        expect(mutation?.state.variables).toMatchObject({
          arbeidstaker: {
            endringsdokument: expect.arrayContaining([
              expect.objectContaining({
                texts: [getEndreTexts(Malform.BOKMAL).lagtTilBehandler],
              }),
            ]),
          },
          arbeidsgiver: {
            endringsdokument: expect.arrayContaining([
              expect.objectContaining({
                texts: [getEndreTexts(Malform.BOKMAL).lagtTilBehandler],
              }),
            ]),
          },
          behandler: {
            moteDokument: expect.arrayContaining([
              expect.objectContaining({
                texts: ["Innkalling til dialogmøte, svar ønskes"],
              }),
            ]),
          },
        });
        expect(JSON.stringify(mutation.state.variables)).not.toContain(
          getEndreTexts(Malform.BOKMAL).endretTidspunkt.replace(
            "{tidspunkt}",
            formatDateTimeWithComma(endretMote.datoTid),
          ),
        );
        expect(mutation.state.status).to.equal("success");
      });
    });

    it("submits a new behandler without optional fritekst", async () => {
      stubEndreApi(dialogmote.uuid);
      renderEndreDialogmoteSkjema(dialogmote);
      await passSkjemaInput();
      await userEvent.click(
        screen.getByRole("radio", { name: /Lego Las Legesen/ }),
      );

      await clickButton("Send");

      await waitFor(() => {
        const endreMutation = queryClient.getMutationCache().getAll()[0];
        expect(endreMutation?.state.variables).toMatchObject({
          behandler: {
            fritekst: undefined,
            deltaker: {
              behandlerRef: behandlerLegoLasLegesen.behandlerRef,
            },
            moteDokument: expect.arrayContaining([
              expect.objectContaining({
                type: DocumentComponentType.HEADER_H1,
              }),
            ]),
          },
        });
        expect(JSON.stringify(endreMutation.state.variables)).not.toContain(
          '"fritekst":',
        );
        expect(endreMutation.state.status).to.equal("success");
      });
    });

    it("validerer at behandler er valgt når søk er valgt", async () => {
      renderEndreDialogmoteSkjema(dialogmote);
      await passSkjemaInput();

      await userEvent.click(
        screen.getByRole("radio", { name: "Legg til en behandler" }),
      );
      await clickButton("Send");

      expect(await screen.findByText("Vennligst velg behandler")).to.exist;
      expect(queryClient.getMutationCache().getAll()).to.be.empty;
    });

    it("viser begrunnelse til behandler når behandler velges fra søk", async () => {
      mockServer.use(
        http.get(`*${ISDIALOGMELDING_ROOT}/behandler/search`, () =>
          HttpResponse.json(behandlerSokDialogmeldingMock),
        ),
      );
      renderEndreDialogmoteSkjema(dialogmote);
      await userEvent.click(
        screen.getByRole("radio", { name: "Legg til en behandler" }),
      );
      expect(screen.queryByLabelText(texts.fritekstBehandler)).to.not.exist;

      await changeTextInput(screen.getByRole("searchbox"), "Baker");
      await userEvent.click(
        await screen.findByRole("button", { name: /Baker/ }),
      );

      expect(screen.getByLabelText(texts.fritekstBehandler)).to.exist;
    });
  });

  describe("bytte av behandler", () => {
    beforeEach(() => {
      mockServer.use(
        http.get(`*${ISDIALOGMELDING_ROOT}/behandler/search`, () =>
          HttpResponse.json([behandlerDoktorLegesen]),
        ),
      );
    });

    async function velgNyBehandler() {
      await userEvent.click(
        screen.getByRole("radio", { name: "Søk etter ny behandler" }),
      );
      await changeTextInput(screen.getByRole("searchbox"), "Doktor");
      await userEvent.click(
        await screen.findByRole("button", { name: /Doktor/ }),
      );
    }

    it("viser validering for avlysning til gammel behandler", async () => {
      renderEndreDialogmoteSkjema({
        ...dialogmoteMedBehandler,
        tid: endretMote.datoTid,
      });
      await fillBegrunnelser();
      await velgNyBehandler();

      await clickButton("Send");

      expect(
        await screen.findByText(texts.begrunnelseAvlysningBehandlerMissing),
      ).to.exist;
      expect(queryClient.getMutationCache().getAll()).to.be.empty;
    });

    it("viser feil når valgt behandler fra søk er den eksisterende", async () => {
      mockServer.use(
        http.get(`*${ISDIALOGMELDING_ROOT}/behandler/search`, () =>
          HttpResponse.json([behandlerLegoLasLegesen]),
        ),
      );
      renderEndreDialogmoteSkjema({
        ...dialogmoteMedBehandler,
        tid: endretMote.datoTid,
      });
      await fillBegrunnelser();
      await userEvent.click(
        screen.getByRole("radio", { name: "Søk etter ny behandler" }),
      );
      await changeTextInput(screen.getByRole("searchbox"), "Lego");
      await userEvent.click(
        await screen.findByRole("button", { name: /Lego/ }),
      );

      await clickButton("Send");

      expect(await screen.findByText(/allerede innkalt til møtet/)).to.exist;
      expect(queryClient.getMutationCache().getAll()).to.be.empty;
    });

    it("viser validering når avlysning til gammel behandler er blank", async () => {
      renderEndreDialogmoteSkjema({
        ...dialogmoteMedBehandler,
        tid: endretMote.datoTid,
      });
      await fillBegrunnelser();
      await velgNyBehandler();
      const avlysningBegrunnelse = getTextInput(
        texts.begrunnelseAvlysningBehandler,
      );

      await changeTextInput(avlysningBegrunnelse, "   ");
      fireEvent.blur(avlysningBegrunnelse);
      await clickButton("Send");

      expect(avlysningBegrunnelse).to.have.property("value", "");
      expect(
        await screen.findByText(texts.begrunnelseAvlysningBehandlerMissing),
      ).to.exist;
      expect(queryClient.getMutationCache().getAll()).to.be.empty;
    });

    it("sender innkalling til ny og avlysning til gammel behandler", async () => {
      stubEndreApi(dialogmote.uuid);
      const uendretMote = {
        ...dialogmoteMedBehandler,
        tid: endretMote.datoTid,
      };
      renderEndreDialogmoteSkjema(uendretMote);
      await fillBegrunnelser();
      await velgNyBehandler();
      await changeTextInput(
        getTextInput(texts.begrunnelseAvlysningBehandler),
        "En annen behandler skal delta",
      );

      await clickButton("Send");

      await waitFor(() => {
        const mutation = queryClient.getMutationCache().getAll()[0];
        const variables = mutation.state.variables as EndreDialogmoteDTO;

        expect(variables.behandler?.deltaker).to.deep.equal({
          personIdent: behandlerDoktorLegesen.fnr,
          behandlerRef: behandlerDoktorLegesen.behandlerRef,
          behandlerNavn: "Doktor Legesen",
          behandlerKontor: behandlerDoktorLegesen.kontor,
        });
        expect(variables.avlysningTilGammelBehandler?.begrunnelse).to.equal(
          "En annen behandler skal delta",
        );
        expect(
          JSON.stringify(variables.avlysningTilGammelBehandler?.avlysning),
        ).to.contain("Avlysning av innkalling til dialogmøte");
        expect(JSON.stringify(variables.behandler?.moteDokument)).to.contain(
          "Innkalling til dialogmøte, svar ønskes",
        );
        expect(
          JSON.stringify(variables.arbeidstaker.endringsdokument),
        ).to.contain("Doktor Legesen");
        expect(
          JSON.stringify(variables.arbeidsgiver.endringsdokument),
        ).to.contain("Doktor Legesen");
        expect(mutation.state.status).to.equal("success");
      });
    });

    it("sender behandlerbytte sammen med endret tid og sted", async () => {
      stubEndreApi(dialogmote.uuid);
      renderEndreDialogmoteSkjema(dialogmoteMedBehandler);
      await passSkjemaInput();
      await velgNyBehandler();
      await changeTextInput(
        getTextInput(texts.begrunnelseAvlysningBehandler),
        "En annen behandler skal delta",
      );

      await clickButton("Send");

      await waitFor(() => {
        const variables = queryClient.getMutationCache().getAll()[0].state
          .variables as EndreDialogmoteDTO;
        expect(variables.sted).to.equal(endretMote.sted);
        expect(variables.tid).to.equal(endretMote.datoTid);
        expect(variables.behandler?.deltaker?.behandlerRef).to.equal(
          behandlerDoktorLegesen.behandlerRef,
        );
        expect(variables.avlysningTilGammelBehandler).to.exist;
      });
    });

    it("forhåndsviser avlysning til gammel behandler", async () => {
      renderEndreDialogmoteSkjema(dialogmoteMedBehandler);
      await velgNyBehandler();
      await changeTextInput(
        getTextInput(texts.begrunnelseAvlysningBehandler),
        "En annen behandler skal delta",
      );

      const previewButtons = screen.getAllByRole("button", {
        name: "Forhåndsvisning",
      });
      expect(previewButtons).to.have.length(4);
      await userEvent.click(previewButtons[3]);

      const preview = screen.getByRole("dialog", {
        name: texts.forhandsvisningAvlysningBehandlerContentLabel,
        hidden: true,
      });
      expect(
        within(preview).getByText("Avlysning av innkalling til dialogmøte"),
      ).to.exist;
      expect(
        within(preview).getByText(
          "En annen behandler har blitt innkalt til å delta i møtet.",
        ),
      ).to.exist;
    });
  });

  describe("ingen endring", () => {
    const uendretDialogmote: DialogmoteDTO = {
      ...dialogmote,
      tid: endretMote.datoTid,
    };

    beforeEach(() => {
      renderEndreDialogmoteSkjema(uendretDialogmote);
    });

    it("viser feilmelding og sender ikke endring når ingenting er endret", async () => {
      await fillBegrunnelser();

      await clickButton("Send");

      expect(await screen.findByText(texts.ingenEndring)).to.exist;
      expect(queryClient.getMutationCache().getAll()).to.be.empty;
    });

    it("sender endring når kun sted er endret", async () => {
      stubEndreApi(dialogmote.uuid);
      await fillBegrunnelser();
      await changeTextInput(getTextInput("Sted"), endretMote.sted);

      await clickButton("Send");

      await waitFor(() => {
        const endreMutation = queryClient.getMutationCache().getAll()[0];
        expect(endreMutation?.state.status).to.equal("success");
      });
      expect(screen.queryByText(texts.ingenEndring)).to.not.exist;
    });

    it("sender endring når kun videolenke er endret", async () => {
      stubEndreApi(dialogmote.uuid);
      await fillBegrunnelser();
      await changeTextInput(
        getTextInput("Lenke til videomøte (valgfritt)"),
        endretMote.videolink,
      );

      await clickButton("Send");

      await waitFor(() => {
        const endreMutation = queryClient.getMutationCache().getAll()[0];
        expect(endreMutation?.state.status).to.equal("success");
      });
    });
  });

  describe("feil fra api", () => {
    beforeEach(() => {
      renderEndreDialogmoteSkjema(dialogmote);
    });

    it("viser melding om manglende endring når api svarer 400", async () => {
      stubEndreApiWithStatus(400);
      await passSkjemaInput();

      await clickButton("Send");

      expect(await screen.findByText(texts.ingenEndring)).to.exist;
    });

    it("viser generell feilmelding når api svarer 500", async () => {
      stubEndreApiWithStatus(500);
      await passSkjemaInput();

      await clickButton("Send");

      expect(await screen.findByText(defaultErrorTexts.generalError)).to.exist;
      expect(screen.queryByText(texts.ingenEndring)).to.not.exist;
    });
  });

  it("forhåndsviser endret tid og sted til arbeidstaker", async () => {
    renderEndreDialogmoteSkjema(dialogmote);
    await passSkjemaInput();

    const previewButtons = screen.getAllByRole("button", {
      name: "Forhåndsvisning",
    });
    expect(previewButtons).to.have.length(2);
    const expectedSendtDato = new Date();
    await userEvent.click(previewButtons[0]);

    const forhandsvisningEndringArbeidstaker = screen.getByRole("dialog", {
      name: texts.forhandsvisningArbeidstakerContentLabel,
      hidden: true,
    });

    expect(
      within(forhandsvisningEndringArbeidstaker).getByRole("heading", {
        name: texts.forhandsvisningArbeidstakerTitle,
        hidden: true,
      }),
    ).to.exist;
    expect(
      within(forhandsvisningEndringArbeidstaker).getByRole("heading", {
        name: texts.forhandsvisningSubtitle,
        hidden: true,
      }),
    ).to.exist;
    expectedEndringDocuments
      .arbeidstaker(false, expectedSendtDato)
      .flatMap((documentComponent) => documentComponent.texts)
      .forEach((text) => {
        expect(within(forhandsvisningEndringArbeidstaker).getByText(text)).to
          .exist;
      });
  });
  it("forhåndsviser endret tid og sted til arbeidsgiver", async () => {
    renderEndreDialogmoteSkjema(dialogmote);
    await passSkjemaInput();

    const previewButtons = screen.getAllByRole("button", {
      name: "Forhåndsvisning",
    });
    expect(previewButtons).to.have.length(2);
    const expectedSendtDato = new Date();
    await userEvent.click(previewButtons[1]);

    const forhandsvisningEndringArbeidsgiver = screen.getByRole("dialog", {
      name: texts.forhandsvisningArbeidsgiverContentLabel,
      hidden: true,
    });

    expect(
      within(forhandsvisningEndringArbeidsgiver).getByRole("heading", {
        name: texts.forhandsvisningArbeidsgiverTitle,
        hidden: true,
      }),
    ).to.exist;
    expect(
      within(forhandsvisningEndringArbeidsgiver).getByRole("heading", {
        name: texts.forhandsvisningSubtitle,
        hidden: true,
      }),
    ).to.exist;
    expectedEndringDocuments
      .arbeidsgiver(false, expectedSendtDato)
      .flatMap((documentComponent) => documentComponent.texts)
      .forEach((text) => {
        expect(within(forhandsvisningEndringArbeidsgiver).getByText(text)).to
          .exist;
      });
  });
  it("forhåndsviser endret tid og sted til behandler når behandler er med", async () => {
    stubFeatureTogglesApi();
    renderEndreDialogmoteSkjema(dialogmoteMedBehandler);
    await passSkjemaInput();
    const begrunnelseBehandlerInput = getTextInput("Begrunnelse til behandler");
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

    const forhandsvisningEndringBehandler = screen.getByRole("dialog", {
      name: texts.forhandsvisningBehandlerContentLabel,
      hidden: true,
    });

    expect(
      within(forhandsvisningEndringBehandler).getByRole("heading", {
        name: texts.forhandsvisningBehandlerTitle,
        hidden: true,
      }),
    ).to.exist;

    expectedEndringDocuments
      .behandler(expectedSendtDato)
      .flatMap((documentComponent) => documentComponent.texts)
      .forEach((text) => {
        expect(within(forhandsvisningEndringBehandler).getByText(text)).to
          .exist;
      });
  });

  it("forhåndsviser endring med nynorsktekster hvis dette er valgt", async () => {
    renderEndreDialogmoteSkjema(dialogmoteMedBehandler);
    await passSkjemaInput();

    const malformRadioNynorsk = screen.getByRole("radio", {
      name: "Nynorsk",
    });
    await userEvent.click(malformRadioNynorsk);

    const forhandsvisningButton = screen.getAllByRole("button", {
      name: "Forhåndsvisning",
    })[0];
    await userEvent.click(forhandsvisningButton);

    expect(
      screen.getByText(
        getEndreTexts(Malform.NYNORSK).endretTidspunkt.replace(
          "{tidspunkt}",
          formatDateTimeWithComma(dialogmoteMedBehandler.tid),
        ),
      ),
    ).to.exist;
  });

  it("tomt fritekst feiler validering", async () => {
    renderEndreDialogmoteSkjema(dialogmoteMedBehandler);
    await passSkjemaInput();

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

  describe("Mellomlagring", () => {
    const draftKey = draftQueryKeys.draft(
      Draft.DIALOGMOTE_ENDRE,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );
    const draftUrl = "*/api/draft/dialogmote-endre";
    const savedDraft = {
      dialogmoteUuid: dialogmote.uuid,
      dialogmoteUpdatedAt: dialogmote.updatedAt,
      dato: endretMote.datoAsISODateString,
      klokkeslett: endretMote.klokkeslett,
      sted: endretMote.sted,
      videoLink: endretMote.videolink,
      begrunnelseArbeidstaker: moteTekster.fritekstTilArbeidstaker,
      begrunnelseArbeidsgiver: moteTekster.fritekstTilArbeidsgiver,
    };
    let saveDraft: Mock<(draft: unknown) => void>;
    let deleteDraft: Mock<() => void>;

    beforeEach(() => {
      saveDraft = vi.fn();
      deleteDraft = vi.fn();
      mockServer.use(
        http.put(draftUrl, async ({ request }) => {
          const draft = await request.json();
          saveDraft(draft);
          return HttpResponse.json(draft);
        }),
        http.delete(draftUrl, () => {
          deleteDraft();
          return new HttpResponse(null, { status: 204 });
        }),
      );
    });

    it("fyller ut skjema fra utkast og sender endring med verdiene", async () => {
      queryClient.setQueryData(draftKey, savedDraft);
      stubEndreApi(dialogmote.uuid);
      renderEndreDialogmoteSkjema(dialogmote);

      expect(getTextInput("Dato")).to.have.property("value", endretMote.dato);
      expect(screen.getByDisplayValue(endretMote.klokkeslett)).to.exist;
      expect(screen.getByDisplayValue(endretMote.sted)).to.exist;
      expect(screen.getByDisplayValue(endretMote.videolink)).to.exist;
      expect(screen.getByDisplayValue(moteTekster.fritekstTilArbeidstaker)).to
        .exist;
      expect(screen.getByDisplayValue(moteTekster.fritekstTilArbeidsgiver)).to
        .exist;

      await clickButton("Send");

      await waitFor(() => {
        const endreMutation = queryClient.getMutationCache().getAll()[0];
        const endring = endreMutation?.state
          .variables as unknown as EndreDialogmoteDTO;
        expect(endring.tid).to.equal(endretMote.datoTid);
        expect(endring.sted).to.equal(endretMote.sted);
        expect(endring.videoLink).to.equal(endretMote.videolink);
      });
    });

    it.each([
      ["et annet dialogmøte", { dialogmoteUuid: "annet-mote" }],
      [
        "et dialogmøte som er endret etter at utkastet ble lagret",
        { dialogmoteUpdatedAt: "2021-05-01T10:00:00.000" },
      ],
    ])("ignorerer utkast for %s", (_, draftOverride) => {
      queryClient.setQueryData(draftKey, {
        ...savedDraft,
        ...draftOverride,
      });
      renderEndreDialogmoteSkjema(dialogmote);

      expect(screen.getByDisplayValue(dialogmote.sted)).to.exist;
      expect(screen.queryByDisplayValue(endretMote.sted)).to.not.exist;
      expect(screen.queryByDisplayValue(moteTekster.fritekstTilArbeidstaker)).to
        .not.exist;
    });

    it("lagrer utkast for dialogmøtet når skjema endres", async () => {
      renderEndreDialogmoteSkjema(dialogmote);

      fireEvent.change(getTextInput("Begrunnelse til arbeidstakeren"), {
        target: { value: "Ny begrunnelse" },
      });

      await waitFor(() =>
        expect(saveDraft).toHaveBeenCalledExactlyOnceWith({
          dialogmoteUuid: dialogmote.uuid,
          dialogmoteUpdatedAt: dialogmote.updatedAt,
          dato: "2021-05-10",
          klokkeslett: "09:00",
          sted: dialogmote.sted,
          videoLink: "",
          begrunnelseArbeidstaker: "Ny begrunnelse",
          begrunnelseArbeidsgiver: "",
        }),
      );
      expect(await screen.findByText(/Utkast lagret/)).to.exist;
    });

    it("sletter utkast etter at endring er sendt", async () => {
      queryClient.setQueryData(draftKey, savedDraft);
      stubEndreApi(dialogmote.uuid);
      renderEndreDialogmoteSkjema(dialogmote);

      await clickButton("Send");

      await waitFor(() => expect(deleteDraft).toHaveBeenCalledOnce());
      await waitFor(() =>
        expect(queryClient.getQueryData(draftKey)).to.equal(null),
      );
      expect(saveDraft).not.toHaveBeenCalled();
    });
  });
});

const renderEndreDialogmoteSkjema = (dialogmote: DialogmoteDTO) => {
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <MalformProvider>
          <EndreDialogmoteSkjema dialogmote={dialogmote} />
        </MalformProvider>
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    `${dialogmoteRoutePath}/:dialogmoteUuid/endre`,
    [`${dialogmoteRoutePath}/${dialogmote.uuid}/endre`],
  );
};

const fillBegrunnelser = async () => {
  await changeTextInput(
    getTextInput("Begrunnelse til arbeidstakeren"),
    moteTekster.fritekstTilArbeidstaker,
  );
  await changeTextInput(
    getTextInput("Begrunnelse til nærmeste leder"),
    moteTekster.fritekstTilArbeidsgiver,
  );
};

const stubEndreApiWithStatus = (status: number) =>
  mockServer.use(
    http.post(`*${ISDIALOGMOTE_ROOT}/dialogmote/${dialogmote.uuid}/endre`, () =>
      HttpResponse.text("Failed to change dialogmote: nothing changed", {
        status,
      }),
    ),
  );

const passSkjemaInput = async () => {
  const datoInput = getTextInput("Dato");
  const klokkeslettInput = screen.getByLabelText("Klokkeslett");
  const stedInput = getTextInput("Sted");
  const videoLinkInput = getTextInput("Lenke til videomøte (valgfritt)");
  const begrunnelseArbeidstakerInput = getTextInput(
    "Begrunnelse til arbeidstakeren",
  );
  const begrunnelseArbeidsgiverInput = getTextInput(
    "Begrunnelse til nærmeste leder",
  );
  await changeTextInput(datoInput, endretMote.dato);
  fireEvent.blur(datoInput);
  await changeTextInput(klokkeslettInput, endretMote.klokkeslett);
  await changeTextInput(stedInput, endretMote.sted);
  await changeTextInput(videoLinkInput, endretMote.videolink);
  await changeTextInput(
    begrunnelseArbeidstakerInput,
    moteTekster.fritekstTilArbeidstaker,
  );
  await changeTextInput(
    begrunnelseArbeidsgiverInput,
    moteTekster.fritekstTilArbeidsgiver,
  );
};
