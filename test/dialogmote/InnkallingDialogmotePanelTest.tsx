import { beforeEach, describe, expect, it } from "vitest";

import dayjs from "dayjs";
import InnkallingDialogmotePanel from "@/sider/dialogmoter/components/innkalling/InnkallingDialogmotePanel";
import { texts as brukerKanIkkeVarslesPapirpostTexts } from "../../src/sider/dialogmoter/components/BrukerKanIkkeVarslesPapirpostAdvarsel";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ValgtEnhetContext } from "@/context/ValgtEnhetContext";
import { createMellomlagretReferat, navEnhet } from "./testData";
import { queryClientWithMockData } from "../testQueryClient";
import { queryButton } from "../testUtils";
import { dialogmotekandidatQueryKeys } from "@/data/dialogmotekandidat/dialogmotekandidatQueryHooks";
import { ARBEIDSTAKER_DEFAULT } from "@/mocks/common/mockConstants";
import { dialogmotekandidatMock } from "@/mocks/isdialogmotekandidat/dialogmotekandidatMock";
import { dialogmoterQueryKeys } from "@/sider/dialogmoter/hooks/dialogmoteQueryHooks";
import { DialogmoteStatus } from "@/sider/dialogmoter/types/dialogmoteTypes";
import {
  createDialogmote,
  createReferat,
} from "@/mocks/isdialogmote/dialogmoterMock";
import { brukerQueryKeys } from "@/data/navbruker/navbrukerQueryHooks";
import { kontaktinformasjonMock } from "@/mocks/syfoperson/persondataMock";
import { KontaktinfoDTO } from "@/data/navbruker/types/BrukerinfoDTO";
import { renderWithRouter } from "../testRouterUtils";
import { mockServer } from "../setup";
import { http, HttpResponse } from "msw";
import { ISDIALOGMOTE_ROOT, SYFOPERSON_ROOT } from "@/apiConstants";

let queryClient: QueryClient;

const brukerKanVarsles = {
  ...kontaktinformasjonMock,
  skalHaVarsel: true,
};
const brukerKanIkkeVarsles = {
  ...kontaktinformasjonMock,
  skalHaVarsel: false,
};

const renderInnkallingDialogmotePanel = (kontaktinfo: KontaktinfoDTO) => {
  queryClient.setQueryData(
    brukerQueryKeys.kontaktinfo(ARBEIDSTAKER_DEFAULT.personIdent),
    () => kontaktinfo,
  );
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <ValgtEnhetContext.Provider
        value={{ valgtEnhet: navEnhet.id, setValgtEnhet: () => void 0 }}
      >
        <InnkallingDialogmotePanel aktivtDialogmote={undefined} />
      </ValgtEnhetContext.Provider>
    </QueryClientProvider>,
    "*",
  );
};

describe("InnkallingDialogmotePanel", () => {
  beforeEach(() => {
    queryClient = queryClientWithMockData();
  });

  describe("med dm2 enabled", () => {
    it("viser advarsel om fysisk brev når bruker ikke kan varsles", () => {
      renderInnkallingDialogmotePanel(brukerKanIkkeVarsles);

      expect(
        screen.getByRole("heading", {
          name: brukerKanIkkeVarslesPapirpostTexts.title,
        }),
      ).to.exist;
      expect(
        screen.getByText(
          brukerKanIkkeVarslesPapirpostTexts.brukerKanIkkeVarslesTekst,
        ),
      ).to.exist;
      expect(
        screen.getByText(
          brukerKanIkkeVarslesPapirpostTexts.papirpostDialogmote,
        ),
      ).to.exist;
    });
    it("viser fortsatt advarsel om fysisk brev når refetch av kontaktinfo feiler", async () => {
      const kontaktinfoQueryKey = brukerQueryKeys.kontaktinfo(
        ARBEIDSTAKER_DEFAULT.personIdent,
      );
      queryClient.setQueryDefaults(kontaktinfoQueryKey, { retry: false });
      mockServer.use(
        http.get(`*${SYFOPERSON_ROOT}/person/kontaktinformasjon`, () =>
          HttpResponse.json({}, { status: 500 }),
        ),
      );
      renderInnkallingDialogmotePanel(brukerKanIkkeVarsles);

      await act(async () => {
        await queryClient.refetchQueries({ queryKey: kontaktinfoQueryKey });
        // React Query notifies observers in a scheduled batch after the fetch settles
        await new Promise((resolve) => setTimeout(resolve, 0));
      });

      expect(queryClient.getQueryState(kontaktinfoQueryKey)?.status).to.equal(
        "error",
      );
      expect(
        screen.getByRole("heading", {
          name: brukerKanIkkeVarslesPapirpostTexts.title,
        }),
      ).to.exist;
      expect(
        screen.queryByText(
          "Kunne ikke sjekke om innbyggeren kan varsles digitalt",
        ),
      ).to.not.exist;
    });
    it("viser knapp til Dialogmoteinkalling når bruker ikke kan varsles", async () => {
      renderInnkallingDialogmotePanel(brukerKanIkkeVarsles);

      const button = screen.getByRole("button", { name: "Nytt dialogmøte" });
      expect(button).to.exist;
      await userEvent.click(button);
    });

    it("viser ingen advarsel når bruker kan varsles", () => {
      renderInnkallingDialogmotePanel(brukerKanVarsles);

      expect(
        screen.queryByRole("heading", {
          name: brukerKanIkkeVarslesPapirpostTexts.title,
        }),
      ).to.not.exist;
      expect(
        screen.queryByText(
          brukerKanIkkeVarslesPapirpostTexts.brukerKanIkkeVarslesTekst,
        ),
      ).to.not.exist;
    });
    it("viser knapp til Dialogmoteinkalling  når bruker kan varsles", async () => {
      renderInnkallingDialogmotePanel(brukerKanVarsles);

      const button = screen.getByRole("button", { name: "Nytt dialogmøte" });
      expect(button).to.exist;
      await userEvent.click(button);
    });
    it("viser ikke knapp til DialogmoteUnntak når bruker ikke er Dialogmotekandidat", () => {
      renderInnkallingDialogmotePanel(brukerKanVarsles);

      expect(queryButton("Sett unntak")).to.not.exist;
    });
    it("viser knapp til DialogmoteUnntak når bruker er Dialogmotekandidat og ingen ferdigstilte referat ", async () => {
      queryClient.setQueryData(
        dialogmotekandidatQueryKeys.kandidat(ARBEIDSTAKER_DEFAULT.personIdent),
        () => dialogmotekandidatMock,
      );
      queryClient.setQueryData(
        dialogmoterQueryKeys.dialogmoter(ARBEIDSTAKER_DEFAULT.personIdent),
        () => [],
      );

      renderInnkallingDialogmotePanel(brukerKanVarsles);

      const button = screen.getByRole("button", { name: "Sett unntak" });
      expect(button).to.exist;
      await userEvent.click(button);
    });
    it("viser knapp til DialogmoteUnntak når bruker er Dialogmotekandidat og det er et ferdigstilt referat som er opprettet tidligere enn tidspunkt for Kandidat", async () => {
      queryClient.setQueryData(
        dialogmotekandidatQueryKeys.kandidat(ARBEIDSTAKER_DEFAULT.personIdent),
        () => dialogmotekandidatMock,
      );
      const createdAt = dayjs(
        new Date(dialogmotekandidatMock.kandidatAt),
      ).subtract(1, "days");
      const dialogmote = createDialogmote(
        "1",
        DialogmoteStatus.FERDIGSTILT,
        createdAt.toDate(),
      );
      const dialogmoteFerdigstiltTidligereEnnKandidat = {
        ...dialogmote,
        referatList: [createReferat(true, createdAt.toISOString())],
      };
      queryClient.setQueryData(
        dialogmoterQueryKeys.dialogmoter(ARBEIDSTAKER_DEFAULT.personIdent),
        () => [dialogmoteFerdigstiltTidligereEnnKandidat],
      );

      renderInnkallingDialogmotePanel(brukerKanVarsles);

      const button = screen.getByText("Sett unntak");
      expect(button).to.exist;
      await userEvent.click(button);
    });
    it("viser ikke knapp til DialogmoteUnntak når bruker er Dialogmotekandidat og det er et ferdigstilt referat som er opprettet etter tidspunkt for Kandidat", () => {
      queryClient.setQueryData(
        dialogmotekandidatQueryKeys.kandidat(ARBEIDSTAKER_DEFAULT.personIdent),
        () => dialogmotekandidatMock,
      );
      const createdAt = dayjs(new Date(dialogmotekandidatMock.kandidatAt)).add(
        1,
        "days",
      );
      const dialogmote = createDialogmote(
        "1",
        DialogmoteStatus.FERDIGSTILT,
        createdAt.toDate(),
      );
      const dialogmoteFerdigstiltEtterKandidat = {
        ...dialogmote,
        referatList: [createReferat(true, createdAt.toISOString())],
      };
      queryClient.setQueryData(
        dialogmoterQueryKeys.dialogmoter(ARBEIDSTAKER_DEFAULT.personIdent),
        () => [dialogmoteFerdigstiltEtterKandidat],
      );

      renderInnkallingDialogmotePanel(brukerKanVarsles);

      const button = queryButton("Sett unntak");
      expect(button).to.not.exist;
    });
    it("viser knapp til DialogmoteUnntak når bruker er Dialogmotekandidat og det er et mellomlagret referat som er opprettet etter tidspunkt for Kandidat", async () => {
      queryClient.setQueryData(
        dialogmotekandidatQueryKeys.kandidat(ARBEIDSTAKER_DEFAULT.personIdent),
        () => dialogmotekandidatMock,
      );
      const createdAt = dayjs(new Date(dialogmotekandidatMock.kandidatAt)).add(
        1,
        "days",
      );
      const dialogmote = createDialogmote(
        "1",
        DialogmoteStatus.FERDIGSTILT,
        createdAt.toDate(),
      );

      const dialogmoteMellomlagreReferatEtterKandidat = {
        ...dialogmote,
        referatList: [createMellomlagretReferat(createdAt.toISOString())],
      };
      queryClient.setQueryData(
        dialogmoterQueryKeys.dialogmoter(ARBEIDSTAKER_DEFAULT.personIdent),
        () => [dialogmoteMellomlagreReferatEtterKandidat],
      );

      renderInnkallingDialogmotePanel(brukerKanVarsles);

      const button = screen.getByText("Sett unntak");
      expect(button).to.exist;
      await userEvent.click(button);
    });
  });

  const setAvventData = () => {
    queryClient.setQueryData(
      dialogmotekandidatQueryKeys.avvent(ARBEIDSTAKER_DEFAULT.personIdent),
      () => [
        {
          frist: "2025-01-10",
          createdBy: "Z123456",
          beskrivelse: "Vi avventer ny informasjon",
        },
      ],
    );
  };

  const setKandidat = () => {
    queryClient.setQueryData(
      dialogmotekandidatQueryKeys.kandidat(ARBEIDSTAKER_DEFAULT.personIdent),
      () => dialogmotekandidatMock,
    );
    queryClient.setQueryData(
      dialogmoterQueryKeys.dialogmoter(ARBEIDSTAKER_DEFAULT.personIdent),
      () => [],
    );
  };

  it("viser avvent-banner når det finnes avvent-data og bruker er kandidat", () => {
    setAvventData();
    setKandidat();

    renderInnkallingDialogmotePanel(brukerKanVarsles);

    const labels = screen.getAllByText(/Avventer til/i);
    expect(labels.length).to.be.greaterThan(0);
    expect(screen.getByText("Vi avventer ny informasjon")).to.exist;
  });

  it("viser suksessmelding etter at avvent er lagret", async () => {
    setKandidat();
    mockServer.use(
      http.post(`*${ISDIALOGMOTE_ROOT}/avvent`, () => HttpResponse.json({})),
      http.post(`*${ISDIALOGMOTE_ROOT}/avvent/query`, () =>
        HttpResponse.json([]),
      ),
    );
    renderInnkallingDialogmotePanel(brukerKanVarsles);
    await userEvent.click(screen.getByRole("button", { name: "Avvent" }));
    await userEvent.type(
      screen.getByLabelText("Beskrivelse"),
      "En utfyllende begrunnelse",
    );
    await userEvent.type(
      screen.getByLabelText("Avventer til"),
      dayjs().add(1, "day").format("DD.MM.YYYY"),
    );

    await userEvent.click(screen.getByRole("button", { name: "Lagre" }));

    expect(
      await screen.findByRole("heading", {
        name: (name) => name.endsWith("Dialogmøtet er satt til avvent"),
      }),
    ).to.exist;
  });

  it("viser ikke avvent-banner når bruker verken er kandidat eller har motebehov", () => {
    setAvventData();

    renderInnkallingDialogmotePanel(brukerKanVarsles);

    expect(screen.queryByText("Vi avventer ny informasjon")).to.not.exist;
  });

  it("viser ikke avvent-banner når avvent-listen er tom (for eksempel etter unntak/ikke-aktuell)", () => {
    queryClient.setQueryData(
      dialogmotekandidatQueryKeys.avvent(ARBEIDSTAKER_DEFAULT.personIdent),
      () => [],
    );
    setKandidat();

    renderInnkallingDialogmotePanel(brukerKanVarsles);

    expect(screen.queryByText("Vi avventer ny informasjon")).to.not.exist;
  });
});
