import { beforeEach, describe, expect, it } from "vitest";
import Motelandingsside from "@/sider/dialogmoter/Motelandingsside";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { dialogmoterQueryKeys } from "@/sider/dialogmoter/hooks/dialogmoteQueryHooks";
import {
  ARBEIDSTAKER_DEFAULT,
  LEDERE_DEFAULT,
  VEILEDER_IDENT_DEFAULT,
} from "@/mocks/common/mockConstants";
import { screen } from "@testing-library/react";
import { stubTilgangApi } from "../stubs/stubIstilgangskontroll";
import { tilgangQueryKeys } from "@/data/tilgang/tilgangQueryHooks";
import { tilgangBrukerMock } from "@/mocks/istilgangskontroll/tilgangtilbrukerMock";
import { motebehovQueryKeys } from "@/data/motebehov/motebehovQueryHooks";
import { ledereQueryKeys } from "@/data/leder/ledereQueryHooks";
import { queryClientWithAktivBruker } from "../testQueryClient";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { brukerQueryKeys } from "@/data/navbruker/navbrukerQueryHooks";
import { dialogmoteunntakQueryKeys } from "@/data/dialogmotekandidat/useGetDialogmoteunntakQuery";
import {
  brukerinfoMock,
  kontaktinformasjonMock,
} from "@/mocks/syfoperson/persondataMock";
import {
  MotebehovInnmelder,
  MotebehovSkjemaType,
  MotebehovVeilederDTO,
} from "@/data/motebehov/types/motebehovTypes";
import { defaultFormValue } from "@/mocks/syfomotebehov/motebehovMock";
import { dialogmoteIkkeAktuellQueryKeys } from "@/sider/dialogmoter/hooks/useGetDialogmoteIkkeAktuell";
import { renderWithRouter } from "../testRouterUtils";
import { http, HttpResponse } from "msw";
import { SYFOPERSON_ROOT } from "@/apiConstants";
import { mockServer } from "../setup";

const fnr = ARBEIDSTAKER_DEFAULT.personIdent;
let queryClient: QueryClient;

const motebehovData: MotebehovVeilederDTO[] = [
  {
    id: "33333333-ee10-44b6-bddf-54d049ef25f2",
    opprettetDato: new Date(),
    virksomhetsnummer: "000999000",
    behandletTidspunkt: new Date(),
    behandletVeilederIdent: VEILEDER_IDENT_DEFAULT,
    opprettetAvNavn: VEILEDER_IDENT_DEFAULT.toString(),
    arbeidstakerFnr: ARBEIDSTAKER_DEFAULT.personIdent,
    innmelderType: MotebehovInnmelder.ARBEIDSTAKER,
    skjemaType: MotebehovSkjemaType.SVAR_BEHOV,
    formValues: {
      ...defaultFormValue,
    },
  },
];

const renderMotelandingsside = () =>
  renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: "", setValgtEnhet: () => void 0 }}
      >
        <Motelandingsside />
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    "*",
  );

describe("MotelandingssideSide", () => {
  beforeEach(() => {
    queryClient = queryClientWithAktivBruker();
    queryClient.setQueryData(
      brukerQueryKeys.brukerinfo(ARBEIDSTAKER_DEFAULT.personIdent),
      () => brukerinfoMock,
    );
    queryClient.setQueryData(
      brukerQueryKeys.kontaktinfo(ARBEIDSTAKER_DEFAULT.personIdent),
      () => kontaktinformasjonMock,
    );
    queryClient.setQueryData(dialogmoterQueryKeys.dialogmoter(fnr), () => []);
    queryClient.setQueryData(
      motebehovQueryKeys.motebehov(fnr),
      () => motebehovData,
    );
    queryClient.setQueryData(ledereQueryKeys.ledere(fnr), () => LEDERE_DEFAULT);
    queryClient.setQueryData(dialogmoteunntakQueryKeys.unntak(fnr), () => []);
    queryClient.setQueryData(
      dialogmoteIkkeAktuellQueryKeys.ikkeAktuellVurdering(fnr),
      () => [],
    );
  });

  it("Skal vise AppSpinner når henter data", () => {
    stubTilgangApi();
    renderMotelandingsside();

    expect(screen.getByLabelText("Vent litt mens siden laster")).to.exist;
  });

  it("Skal vise AppSpinner når henter tilgang", async () => {
    stubTilgangApi();
    renderMotelandingsside();

    expect(await screen.findByLabelText("Vent litt mens siden laster")).to
      .exist;
  });

  it("Skal vise feilmelding hvis ikke tilgang", async () => {
    stubTilgangApi({
      erGodkjent: false,
      erAvslatt: true,
      legacyTilgang: false,
      fullTilgang: false,
      finnfastlegeTilgang: false,
    });
    renderMotelandingsside();

    expect(
      await screen.findByRole("heading", {
        name: "Du har ikke tilgang til denne tjenesten",
      }),
    ).to.exist;
  });

  it("Skal vise Planlegg nytt dialogmøte når det ikke finnes møter", () => {
    queryClient.setQueryData(
      tilgangQueryKeys.tilgang(fnr),
      () => tilgangBrukerMock,
    );
    renderMotelandingsside();

    expect(
      screen.getByRole("heading", {
        name: "Planlegg nytt dialogmøte",
      }),
    ).to.exist;
  });

  it("viser møteoversikten mens kontaktinformasjon lastes og hvis hentingen feiler", async () => {
    const kontaktinfoKey = brukerQueryKeys.kontaktinfo(fnr);
    queryClient.removeQueries({ queryKey: kontaktinfoKey });
    queryClient.setQueryDefaults(kontaktinfoKey, { retry: false });
    queryClient.setQueryData(tilgangQueryKeys.tilgang(fnr), tilgangBrukerMock);
    let respond: () => void = () => undefined;
    const responseReady = new Promise<void>((resolve) => {
      respond = resolve;
    });
    mockServer.use(
      http.get(`*${SYFOPERSON_ROOT}/person/kontaktinformasjon`, async () => {
        await responseReady;
        return new HttpResponse(null, { status: 500 });
      }),
    );

    renderMotelandingsside();

    try {
      expect(
        await screen.findByRole("heading", {
          name: "Planlegg nytt dialogmøte",
        }),
      ).toBeTruthy();
    } finally {
      respond();
    }

    expect(
      await screen.findByText(
        "Kunne ikke sjekke om innbyggeren kan varsles digitalt",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Nytt dialogmøte" }),
    ).toBeTruthy();
    expect(
      screen.queryByText("Innbyggeren kan ikke varsles digitalt"),
    ).toBeNull();
  });
});
