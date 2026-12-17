import { afterEach, beforeEach, describe, expect, it, Mock, vi } from "vitest";
import { texts as valideringsTexts } from "@/utils/valideringUtils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { dialogmoteRoutePath } from "@/AppRouter";
import {
  stubDialogmoterApi,
  stubInnkallingApi,
} from "../../stubs/stubIsdialogmote";
import {
  arbeidsgiver,
  arbeidstaker,
  mote,
  moteTekster,
  navEnhet,
} from "../testData";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { changeTextInput, clickButton, getTextInput } from "../../testUtils";
import { expectedInnkallingDocuments } from "../testDataDocuments";
import { queryClientWithMockData } from "../../testQueryClient";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import {
  ARBEIDSTAKER_DEFAULT,
  LEDERE_DEFAULT,
  VIRKSOMHET_UTEN_NARMESTE_LEDER,
} from "@/mocks/common/mockConstants";
import { DialogmoteInnkallingDTO } from "@/sider/dialogmoter/types/dialogmoteTypes";
import { renderWithRouter } from "../../testRouterUtils";
import { oppfolgingstilfellePersonQueryKeys } from "@/data/oppfolgingstilfelle/person/oppfolgingstilfellePersonQueryHooks";
import { OppfolgingstilfellePersonDTO } from "@/data/oppfolgingstilfelle/person/types/OppfolgingstilfellePersonDTO";
import { DocumentComponentType } from "@/data/documentcomponent/documentComponentTypes";
import { ledereQueryKeys } from "@/data/leder/ledereQueryHooks";
import { Malform, MalformProvider } from "@/context/malform/MalformContext";
import userEvent from "@testing-library/user-event";
import { getInnkallingTexts } from "@/sider/dialogmoter/hooks/dialogmoteTexts";
import { kontaktinformasjonMock } from "@/mocks/syfoperson/persondataMock";
import { brukerQueryKeys } from "@/data/navbruker/navbrukerQueryHooks";
import DialogmoteInnkallingSkjema, {
  texts,
} from "@/sider/dialogmoter/components/innkalling/DialogmoteInnkallingSkjema";
import { behandlereQueryKeys } from "@/data/behandler/behandlereQueryHooks";
import { BehandlerDTO, BehandlerType } from "@/data/behandler/BehandlerDTO";
import { StoreKey } from "@/hooks/useLocalStorageState";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { mockServer } from "../../setup";
import { http, HttpResponse } from "msw";

let queryClient: QueryClient;

const fastlege = {
  type: BehandlerType.FASTLEGE,
  behandlerRef: "123",
  fornavn: "Lego",
  mellomnavn: "Las",
  etternavn: "Legesen",
};
const behandlere: BehandlerDTO[] = [fastlege];

const renderDialogmoteInnkallingSkjema = () => {
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <MalformProvider>
          <DialogmoteInnkallingSkjema />
        </MalformProvider>
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    dialogmoteRoutePath,
    [dialogmoteRoutePath],
  );
};

describe("DialogmoteInnkallingSkjema", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
  });

  afterEach(() => {
    localStorage.setItem(StoreKey.MALFORM, Malform.BOKMAL);
  });

  it("shows a list of behandlere and possibility to add behandler", () => {
    queryClient.setQueryData(
      behandlereQueryKeys.behandlere(arbeidstaker.personident),
      () => behandlere,
    );
    renderDialogmoteInnkallingSkjema();

    expect(screen.getByRole("radio", { name: "Legg til en behandler" })).to
      .exist;
    expect(screen.getByRole("radio", { name: "Ingen behandler" })).to.exist;
    expect(screen.getByRole("radio", { name: "Fastlege: Lego Las Legesen" })).to
      .exist;
  });

  it("Possible to add behandler when no suggested behandlere", () => {
    queryClient.setQueryData(
      behandlereQueryKeys.behandlere(arbeidstaker.personident),
      () => [],
    );
    renderDialogmoteInnkallingSkjema();

    expect(screen.getByRole("radio", { name: "Legg til en behandler" })).to
      .exist;
  });

  it("viser advarsel om papirpost når bruker ikke kan varsles digitalt", () => {
    const kanIkkeVarsles = {
      ...kontaktinformasjonMock,
      skalHaVarsel: false,
    };
    queryClient.setQueryData(
      brukerQueryKeys.kontaktinfo(ARBEIDSTAKER_DEFAULT.personIdent),
      () => kanIkkeVarsles,
    );
    renderDialogmoteInnkallingSkjema();

    expect(screen.getByText(texts.reservertAlert)).to.exist;
  });
  it("viser ikke advarsel om papirpost når bruker kan varsles digitalt", () => {
    const kanVarsles = {
      ...kontaktinformasjonMock,
      skalHaVarsel: true,
    };
    queryClient.setQueryData(
      brukerQueryKeys.kontaktinfo(ARBEIDSTAKER_DEFAULT.personIdent),
      () => kanVarsles,
    );
    renderDialogmoteInnkallingSkjema();

    expect(
      screen.queryByRole("heading", {
        name: (name) => name.endsWith(texts.reservertAlert),
        level: 2,
      }),
    ).to.not.exist;
    expect(screen.queryByText(texts.reservertAlert)).to.not.exist;
  });

  it("validerer arbeidsgiver, behandler, dato, tid og sted", async () => {
    renderDialogmoteInnkallingSkjema();
    await clickButton("Send innkallingene");

    expect(await screen.findByText("Vennligst velg arbeidsgiver")).to.exist;
    expect(await screen.findByText("Vennligst velg ett alternativ")).to.exist;
    expect(await screen.findByText(/Vennligst angi en gyldig dato/)).to.exist;
    expect(await screen.findByText(valideringsTexts.timeMissing)).to.exist;
    expect(await screen.findByText(texts.stedMissing)).to.exist;
  });

  it("valideringsmeldinger forsvinner ved utbedring", async () => {
    renderDialogmoteInnkallingSkjema();
    await clickButton("Send innkallingene");

    expect(await screen.findByText("Vennligst velg arbeidsgiver")).to.exist;
    expect(await screen.findByText("Vennligst velg ett alternativ")).to.exist;
    expect(await screen.findByText(/Vennligst angi en gyldig dato/)).to.exist;
    expect(await screen.findByText(valideringsTexts.timeMissing)).to.exist;
    expect(await screen.findByText(texts.stedMissing)).to.exist;

    await passSkjemaInput();

    // Feilmeldinger forsvinner
    await waitFor(() => {
      expect(screen.queryByText("Vennligst velg arbeidsgiver")).to.not.exist;
    });
    await waitFor(() => {
      expect(screen.queryByText("Vennligst velg ett alternativ")).to.not.exist;
    });
    await waitFor(() => {
      expect(screen.queryByText(/Vennligst angi en gyldig dato/)).to.not.exist;
    });
    await waitFor(() => {
      expect(screen.queryByText(valideringsTexts.timeMissing)).to.not.exist;
    });
    await waitFor(() => {
      expect(screen.queryByText(texts.stedMissing)).to.not.exist;
    });

    // Tøm felt for sted
    const stedInput = getTextInput("Sted");
    await changeTextInput(stedInput, "");

    // Feilmelding vises
    expect(await screen.findByText(texts.stedMissing)).to.exist;
  });

  it("oppretter innkalling med verdier fra skjema", async () => {
    stubInnkallingApi();
    renderDialogmoteInnkallingSkjema();
    await passSkjemaInput();

    expect(screen.queryByText(/Det er ikke registrert en nærmeste leder/i)).to
      .not.exist;
    expect(screen.getByText("Nærmeste leder")).to.exist;
    expect(screen.getByText("Epost")).to.exist;

    const expectedSendtDato = new Date();
    await clickButton("Send innkallingene");

    await waitFor(() => {
      const innkallingMutation = queryClient.getMutationCache().getAll()[0];
      const expectedInnkallingDto = {
        arbeidsgiver: {
          virksomhetsnummer: arbeidsgiver.orgnr,
          fritekstInnkalling: moteTekster.fritekstTilArbeidsgiver,
          innkalling: expectedInnkallingDocuments.arbeidsgiver(
            false,
            expectedSendtDato,
          ),
        },
        arbeidstaker: {
          personIdent: arbeidstaker.personident,
          fritekstInnkalling: moteTekster.fritekstTilArbeidstaker,
          innkalling: expectedInnkallingDocuments.arbeidstaker(
            false,
            expectedSendtDato,
          ),
        },
        tidSted: {
          sted: mote.sted,
          tid: mote.datoTid,
          videoLink: mote.videolink,
        },
      };

      expect(innkallingMutation.state.variables).to.deep.equal(
        expectedInnkallingDto,
      );
    });
  });

  it("viser alertstripe hvis valgt arbeidsgiver ikke har registrert nærmeste leder", async () => {
    stubInnkallingApi();
    renderDialogmoteInnkallingSkjema();
    await passSkjemaInput();
    const virksomhetRadio = screen.getByRole("radio", {
      name: `Fant ikke virksomhetsnavn for ${VIRKSOMHET_UTEN_NARMESTE_LEDER.virksomhetsnummer}`,
    });
    fireEvent.click(virksomhetRadio);

    expect(screen.queryByText(/Det er ikke registrert en nærmeste leder/i)).to
      .exist;
    expect(screen.queryByText("Nærmeste leder")).to.not.exist;
    expect(screen.queryByText("Epost")).to.not.exist;
  });

  it("viser ekstra radioknapp for virksomhet hvis det ikke finnes oppfølgingstilfelle eller ledere", async () => {
    const oppfolgingstilfellePerson: OppfolgingstilfellePersonDTO = {
      personIdent: arbeidstaker.personident,
      oppfolgingstilfelleList: [],
      hasGjentakendeSykefravar: false,
    };
    queryClient.setQueryData(
      oppfolgingstilfellePersonQueryKeys.oppfolgingstilfelleperson(
        arbeidstaker.personident,
      ),
      () => oppfolgingstilfellePerson,
    );
    queryClient.setQueryData(
      ledereQueryKeys.ledere(arbeidstaker.personident),
      () => [],
    );
    stubInnkallingApi();
    renderDialogmoteInnkallingSkjema();
    const virksomhetRadio = screen.getByRole("radio", {
      name: "Oppgi virksomhetsnummer",
    });
    fireEvent.click(virksomhetRadio);

    const virksomhetInput = getTextInput("Oppgi virksomhetsnummer");
    await changeTextInput(virksomhetInput, "123456789");

    expect(screen.queryByText(/Det er ikke registrert en nærmeste leder/i)).to
      .not.exist;
    expect(screen.queryByText("Nærmeste leder")).to.not.exist;
    expect(screen.queryByText("Epost")).to.not.exist;
  });

  it("velger virksomhet automatisk hvis det kun er én virksomhet", () => {
    const oppfolgingstilfellePerson: OppfolgingstilfellePersonDTO = {
      personIdent: arbeidstaker.personident,
      oppfolgingstilfelleList: [],
      hasGjentakendeSykefravar: false,
    };
    queryClient.setQueryData(
      oppfolgingstilfellePersonQueryKeys.oppfolgingstilfelleperson(
        arbeidstaker.personident,
      ),
      () => oppfolgingstilfellePerson,
    );
    queryClient.setQueryData(
      ledereQueryKeys.ledere(arbeidstaker.personident),
      () => [LEDERE_DEFAULT[0]],
    );
    stubInnkallingApi();

    renderDialogmoteInnkallingSkjema();
    const virksomhetSelect = screen.getByRole("radio", {
      name: `Fant ikke virksomhetsnavn for ${arbeidsgiver.orgnr}`,
    });
    const virksomhetRadio = screen.getByRole("radio", {
      name: "Oppgi virksomhetsnummer",
    });

    expect(virksomhetSelect).to.exist;
    expect(virksomhetRadio).to.exist;
    expect(screen.queryByText(/Det er ikke registrert en nærmeste leder/i)).to
      .not.exist;
    expect(screen.getByText("Nærmeste leder")).to.exist;
    expect(screen.getByText("Epost")).to.exist;
  });

  it("trimmer videolenke i innkallingen som sendes til api", async () => {
    stubInnkallingApi();
    renderDialogmoteInnkallingSkjema();
    await passSkjemaInput();

    const link = "https://video.nav.no/abc";
    const videoLinkInput = getTextInput("Lenke til videomøte (valgfritt)");
    const linkWithWhitespace = `   ${link}  `;
    await changeTextInput(videoLinkInput, linkWithWhitespace);
    await clickButton("Send innkallingene");

    let innkallingMutation;
    await waitFor(() => {
      innkallingMutation = queryClient.getMutationCache().getAll()[0];
      expect(innkallingMutation).to.exist;
    });

    const {
      tidSted: { videoLink },
      arbeidsgiver,
      arbeidstaker,
    } = innkallingMutation.state
      .variables as unknown as DialogmoteInnkallingDTO;

    const linkDocumentComponents = [
      ...arbeidsgiver.innkalling,
      ...arbeidstaker.innkalling,
    ].filter((d) => d.type === DocumentComponentType.LINK);

    expect(linkDocumentComponents).to.have.length(2);
    linkDocumentComponents.forEach((documentComponentLink) =>
      expect(documentComponentLink.texts[0]).to.equal(link),
    );
    expect(videoLink).to.equal(link);
  });

  it("velger nynorske brev og endrer tekstene", async () => {
    renderDialogmoteInnkallingSkjema();

    const malformRadioNynorsk = screen.getByRole("radio", {
      name: "Nynorsk",
    });
    await userEvent.click(malformRadioNynorsk);

    const forhandsvisningButton = screen.getAllByRole("button", {
      name: "Forhåndsvisning",
    })[0];
    await userEvent.click(forhandsvisningButton);

    expect(
      screen.getByText(getInnkallingTexts(Malform.NYNORSK).arbeidstaker.intro2),
    ).to.exist;
  });

  describe("Mellomlagring", () => {
    const draftKey = draftQueryKeys.draft(
      Draft.DIALOGMOTE_INNKALLING,
      ARBEIDSTAKER_DEFAULT.personIdent,
    );
    const draftUrl = "*/api/draft/dialogmote-innkalling";
    const savedDraft = {
      arbeidsgiver: arbeidsgiver.orgnr,
      dato: mote.datoAsISODateString,
      klokkeslett: mote.klokkeslett,
      sted: mote.sted,
      videoLink: mote.videolink,
      fritekstArbeidstaker: moteTekster.fritekstTilArbeidstaker,
      fritekstArbeidsgiver: moteTekster.fritekstTilArbeidsgiver,
    };
    let saveDraft: Mock<(draft: unknown) => void>;
    let deleteDraft: Mock<() => void>;

    beforeEach(() => {
      saveDraft = vi.fn();
      deleteDraft = vi.fn();
      stubDialogmoterApi();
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

    it("fyller ut skjema fra utkast og sender innkalling med verdiene", async () => {
      queryClient.setQueryData(draftKey, savedDraft);
      stubInnkallingApi();
      renderDialogmoteInnkallingSkjema();

      expect(
        screen.getByRole<HTMLInputElement>("radio", {
          name: `Fant ikke virksomhetsnavn for ${arbeidsgiver.orgnr}`,
        }).checked,
      ).to.be.true;
      expect(getTextInput("Dato")).to.have.property("value", mote.dato);
      expect(screen.getByDisplayValue(mote.klokkeslett)).to.exist;
      expect(screen.getByDisplayValue(mote.sted)).to.exist;
      expect(screen.getByDisplayValue(mote.videolink)).to.exist;
      expect(screen.getByDisplayValue(moteTekster.fritekstTilArbeidstaker)).to
        .exist;
      expect(screen.getByDisplayValue(moteTekster.fritekstTilArbeidsgiver)).to
        .exist;

      fireEvent.click(screen.getByRole("radio", { name: "Ingen behandler" }));
      await clickButton("Send innkallingene");

      await waitFor(() => {
        const innkallingMutation = queryClient.getMutationCache().getAll()[0];
        const innkalling = innkallingMutation?.state
          .variables as unknown as DialogmoteInnkallingDTO;
        expect(innkalling.arbeidsgiver.virksomhetsnummer).to.equal(
          arbeidsgiver.orgnr,
        );
        expect(innkalling.tidSted).to.deep.equal({
          sted: mote.sted,
          tid: mote.datoTid,
          videoLink: mote.videolink,
        });
      });
    });

    it("velger ikke arbeidsgiver fra utkast som ikke lenger er tilgjengelig", () => {
      queryClient.setQueryData(draftKey, {
        ...savedDraft,
        arbeidsgiver: "999999999",
      });
      renderDialogmoteInnkallingSkjema();

      const arbeidsgiverRadioGroup = screen.getByRole("radiogroup", {
        name: "Arbeidsgiver",
      });
      expect(
        within(arbeidsgiverRadioGroup).queryByRole("radio", { checked: true }),
      ).to.not.exist;
      expect(screen.getByDisplayValue(mote.sted)).to.exist;
    });

    it("lagrer utkast når skjema endres, uten valgt behandler", async () => {
      renderDialogmoteInnkallingSkjema();

      fireEvent.click(
        screen.getByRole("radio", {
          name: `Fant ikke virksomhetsnavn for ${arbeidsgiver.orgnr}`,
        }),
      );
      fireEvent.click(screen.getByRole("radio", { name: "Ingen behandler" }));
      const fritekstInput = getTextInput(texts.arbeidstakerLabel);
      fireEvent.change(fritekstInput, { target: { value: "  Hei  " } });
      fireEvent.blur(fritekstInput);
      fireEvent.change(getTextInput("Sted"), {
        target: { value: mote.sted },
      });

      await waitFor(() =>
        expect(saveDraft).toHaveBeenCalledExactlyOnceWith({
          arbeidsgiver: arbeidsgiver.orgnr,
          klokkeslett: "",
          sted: mote.sted,
          videoLink: "",
          fritekstArbeidstaker: "Hei",
          fritekstArbeidsgiver: "",
        }),
      );
      expect(await screen.findByText(/Utkast lagret/)).to.exist;
    });

    it("sletter utkast etter at innkalling er sendt", async () => {
      queryClient.setQueryData(draftKey, savedDraft);
      stubInnkallingApi();
      renderDialogmoteInnkallingSkjema();

      fireEvent.click(screen.getByRole("radio", { name: "Ingen behandler" }));
      await clickButton("Send innkallingene");

      await waitFor(() => expect(deleteDraft).toHaveBeenCalledOnce());
      await waitFor(() =>
        expect(queryClient.getQueryData(draftKey)).to.equal(null),
      );
      expect(saveDraft).not.toHaveBeenCalled();
    });
  });
});

const passSkjemaInput = async () => {
  const virksomhetSelect = screen.getByRole("radio", {
    name: `Fant ikke virksomhetsnavn for ${arbeidsgiver.orgnr}`,
  });
  const datoInput = getTextInput("Dato");
  const klokkeslettInput = screen.getByLabelText("Klokkeslett");
  const stedInput = getTextInput("Sted");
  const videoLinkInput = getTextInput("Lenke til videomøte (valgfritt)");
  const fritekstArbeidstakerInput = getTextInput(
    "Fritekst til arbeidstakeren (valgfri)",
  );
  const fritekstArbeidsgiverInput = getTextInput(
    "Fritekst til nærmeste leder (valgfri)",
  );

  const behandlerSelect = screen.getByRole("radio", {
    name: `Ingen behandler`,
  });

  fireEvent.click(virksomhetSelect);
  fireEvent.click(behandlerSelect);
  await changeTextInput(datoInput, mote.dato);
  fireEvent.blur(datoInput);
  await changeTextInput(klokkeslettInput, mote.klokkeslett);
  await changeTextInput(stedInput, mote.sted);
  await changeTextInput(videoLinkInput, mote.videolink);
  await changeTextInput(
    fritekstArbeidstakerInput,
    moteTekster.fritekstTilArbeidstaker,
  );
  await changeTextInput(
    fritekstArbeidsgiverInput,
    moteTekster.fritekstTilArbeidsgiver,
  );
};
