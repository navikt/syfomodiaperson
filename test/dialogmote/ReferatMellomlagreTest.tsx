import Referat, {
  ReferatMode,
} from "../../src/sider/dialogmoter/components/referat/Referat";
import { DialogmoteDTO } from "@/sider/dialogmoter/types/dialogmoteTypes";
import { beforeEach, describe, expect, it } from "vitest";
import { changeTextInput, clickButton, getTextInput } from "../testUtils";
import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { dialogmoteRoutePath } from "@/AppRouter";
import {
  annenDeltakerFunksjon,
  annenDeltakerNavn,
  dialogmoteMedBehandler,
  dialogmoteMedMellomlagretReferat,
  dialogmoteMedMellomlagretReferatBehandlerIkkeDeltatt,
  moteTekster,
  narmesteLederNavn,
  referatStandardTekst,
} from "./testData";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectedReferatDocument } from "./testDataDocuments";
import { stubMellomlagreApi } from "../stubs/stubIsdialogmote";
import { queryClientWithMockData } from "../testQueryClient";
import { texts as referatTexts } from "@/sider/dialogmoter/components/referat/Referat";
import { renderWithRouter } from "../testRouterUtils";
import { MalformProvider } from "@/context/malform/MalformContext";
import { ledereQueryKeys } from "@/data/leder/ledereQueryHooks";
import {
  ARBEIDSTAKER_DEFAULT,
  LEDERE_DEFAULT,
} from "@/mocks/common/mockConstants";

let queryClient: QueryClient;
const ledereQueryKey = ledereQueryKeys.ledere(ARBEIDSTAKER_DEFAULT.personIdent);

describe("ReferatMellomlagreTest", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
  });

  it("lagrer referat med verdier fra skjema", async () => {
    stubMellomlagreApi(dialogmoteMedBehandler.uuid);
    renderReferat(dialogmoteMedBehandler);
    await passSkjemaTekstInput();
    const expectedSendtDato = new Date();
    await clickButton("Lagre");

    const mellomlagreMutation = queryClient.getMutationCache().getAll().pop();
    const expectedReferat = {
      narmesteLederNavn: narmesteLederNavn,
      situasjon: moteTekster.situasjonTekst,
      konklusjon: moteTekster.konklusjonTekst,
      arbeidsgiverOppgave: moteTekster.arbeidsgiversOppgave,
      arbeidstakerOppgave: moteTekster.arbeidstakersOppgave,
      behandlerDeltatt: true,
      behandlerMottarReferat: true,
      behandlerOppgave: moteTekster.behandlersOppgave,
      veilederOppgave: moteTekster.veiledersOppgave,
      document: expectedReferatDocument(expectedSendtDato),
      andreDeltakere: [
        { funksjon: annenDeltakerFunksjon, navn: annenDeltakerNavn },
      ],
    };
    expect(mellomlagreMutation?.state.variables).to.deep.equal(expectedReferat);
  });

  it("preutfyller referat-skjema fra dialogmote med mellomlagret referat", () => {
    queryClient.setQueryData(ledereQueryKey, [
      { ...LEDERE_DEFAULT[0], narmesteLederNavn: "Ny registrert leder" },
    ]);
    renderReferat(dialogmoteMedMellomlagretReferat);

    expect(screen.getByDisplayValue(narmesteLederNavn)).to.exist;
    expect(screen.getByDisplayValue(moteTekster.situasjonTekst)).to.exist;
    expect(screen.getByDisplayValue(moteTekster.arbeidsgiversOppgave)).to.exist;
    expect(screen.getByDisplayValue(moteTekster.arbeidstakersOppgave)).to.exist;
    expect(screen.getByDisplayValue(moteTekster.konklusjonTekst)).to.exist;
    expect(screen.getByDisplayValue(annenDeltakerNavn)).to.exist;
    expect(screen.getByDisplayValue(annenDeltakerFunksjon)).to.exist;
    const checkedStandardtekst = screen.getByRole("checkbox", {
      checked: true,
      name: referatStandardTekst.label,
    });
    expect(checkedStandardtekst).to.exist;
  });

  describe("når lederoppslaget svarer etter at skjemaet er åpnet", () => {
    beforeEach(async () => {
      queryClient.setQueryData(ledereQueryKey, []);
      renderReferat(dialogmoteMedBehandler);
      const arbeidsgiver = screen.getByRole("region", {
        name: "Fra arbeidsgiver:",
      });
      await userEvent.click(
        within(arbeidsgiver).getByRole("button", { name: "Vis mer" }),
      );
    });

    it("fyller inn ledernavnet uten å overskrive andre felt", async () => {
      const situasjonInput = getTextInput("Situasjon og muligheter");
      await changeTextInput(situasjonInput, moteTekster.situasjonTekst);

      await oppdaterLederoppslag();

      expect(screen.getByDisplayValue(narmesteLederNavn)).toBeDefined();
      expect(screen.getByDisplayValue(moteTekster.situasjonTekst)).toBe(
        situasjonInput,
      );
    });

    it("lar lederfeltet stå tomt hvis veilederen har tømt det", async () => {
      const lederInput = screen.getByRole<HTMLInputElement>("textbox", {
        name: referatTexts.deltakere.arbeidsgiverLabel,
      });
      await changeTextInput(lederInput, "Annen deltaker");
      await changeTextInput(lederInput, "");

      await oppdaterLederoppslag();

      expect(lederInput.value).toBe("");
    });
  });

  it("preutfyller referat-skjema behandler-deltakelse fra dialogmote", () => {
    renderReferat(dialogmoteMedMellomlagretReferatBehandlerIkkeDeltatt);

    const behandlerDeltokInput: HTMLInputElement = screen.getByLabelText(
      referatTexts.deltakere.behandlerDeltokLabel,
    );
    expect(behandlerDeltokInput.checked).to.be.false;
    const behandlerMottarReferatInput: HTMLInputElement = screen.getByLabelText(
      referatTexts.deltakere.behandlerMottaReferatLabel,
    );
    expect(behandlerMottarReferatInput.checked).to.be.false;
  });
});

async function oppdaterLederoppslag() {
  await act(async () => {
    queryClient.setQueryData(ledereQueryKey, LEDERE_DEFAULT);
    await new Promise<void>(notifyManager.schedule);
  });
}

const renderReferat = (dialogmoteDTO: DialogmoteDTO) => {
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <MalformProvider>
        <Referat dialogmote={dialogmoteDTO} mode={ReferatMode.NYTT} />
      </MalformProvider>
    </QueryClientProvider>,
    `${dialogmoteRoutePath}/:dialogmoteUuid/referat`,
    [`${dialogmoteRoutePath}/${dialogmoteDTO.uuid}/referat`],
  );
};

const passSkjemaTekstInput = async () => {
  const situasjonInput = getTextInput("Situasjon og muligheter");
  const konklusjonInput = getTextInput("Konklusjon");
  const arbeidstakerInput = getTextInput("Arbeidstakerens oppgave:");
  const arbeidsgiverInput = getTextInput("Arbeidsgiverens oppgave:");
  const behandlerInput = getTextInput("Behandlerens oppgave (valgfri):");
  const veilederInput = getTextInput("Veilederens oppgave (valgfri):");

  await clickButton("Pluss ikon Legg til en deltaker");
  const annenDeltakerNavnInput = getTextInput("Navn");
  const annenDeltakerFunksjonInput = getTextInput("Funksjon");

  await changeTextInput(annenDeltakerNavnInput, annenDeltakerNavn);
  await changeTextInput(annenDeltakerFunksjonInput, annenDeltakerFunksjon);
  await changeTextInput(situasjonInput, moteTekster.situasjonTekst);
  await changeTextInput(konklusjonInput, moteTekster.konklusjonTekst);
  await changeTextInput(arbeidstakerInput, moteTekster.arbeidstakersOppgave);
  await changeTextInput(arbeidsgiverInput, moteTekster.arbeidsgiversOppgave);
  await changeTextInput(behandlerInput, moteTekster.behandlersOppgave);
  await changeTextInput(veilederInput, moteTekster.veiledersOppgave);
};
