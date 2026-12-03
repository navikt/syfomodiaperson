import { type ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { useAutoSaveDraft } from "@/hooks/useAutoSaveDraft";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { modiacontextQueryKeys } from "@/data/modiacontext/modiacontextQueryHooks";
import {
  AKTIV_BRUKER_DEFAULT,
  ARBEIDSTAKER_DEFAULT,
} from "@/mocks/common/mockConstants";
import { mockServer } from "../setup";
import { queryClientWithAktivBruker } from "../testQueryClient";

interface DraftDTO {
  tekst: string;
  selection?: { type: string; periods: string[] };
}

const category = Draft.MELDING_TIL_BEHANDLER;
let queryClient: QueryClient;

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useAutoSaveDraft", () => {
  beforeEach(() => {
    queryClient = queryClientWithAktivBruker();
    mockServer.use(
      http.get(
        "*/api/draft/:category",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
  });

  it("saves structured payloads and updates the person-specific cache", async () => {
    const draft: DraftDTO = {
      tekst: "Utkast",
      selection: { type: "valgt", periods: ["2026-12-01"] },
    };
    const saveRequest = vi.fn();
    mockServer.use(
      http.put("*/api/draft/:category", async ({ request }) => {
        const draft = await request.json();
        saveRequest(draft);
        return HttpResponse.json(draft);
      }),
    );
    const { result } = renderHook(
      () => useAutoSaveDraft<DraftDTO>(category, 0),
      { wrapper: Wrapper },
    );

    act(() => result.current.saveDraft(draft));

    await waitFor(() => expect(result.current.savedTime).to.be.a("date"));
    expect(saveRequest).toHaveBeenCalledExactlyOnceWith(draft);
    expect(result.current.isSaving).to.equal(false);
    expect(
      queryClient.getQueryData(
        draftQueryKeys.draft(category, ARBEIDSTAKER_DEFAULT.personIdent),
      ),
    ).to.deep.equal(draft);
  });

  it("deletes after an in-flight save and discards a pending newer save", async () => {
    let resolveSave = () => {};
    const saved = new Promise<void>((resolve) => {
      resolveSave = resolve;
    });
    const events: string[] = [];
    mockServer.use(
      http.put("*/api/draft/:category", async ({ request }) => {
        const draft = await request.json();
        events.push("save-started");
        await saved;
        events.push("save-finished");
        return HttpResponse.json(draft);
      }),
      http.delete("*/api/draft/:category", () => {
        events.push("deleted");
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { result, unmount } = renderHook(
      () => useAutoSaveDraft<DraftDTO>(category, 0),
      { wrapper: Wrapper },
    );
    act(() => result.current.saveDraft({ tekst: "Første tekst" }));
    await waitFor(() => expect(events).to.deep.equal(["save-started"]));

    act(() => result.current.saveDraft({ tekst: "Nyere tekst" }));
    let cleared: Promise<void> = Promise.resolve();
    act(() => {
      cleared = result.current.clearDraft();
    });
    expect(events).to.deep.equal(["save-started"]);
    await act(async () => {
      resolveSave();
      await cleared;
    });
    unmount();

    expect(events).to.deep.equal(["save-started", "save-finished", "deleted"]);
    expect(
      queryClient.getQueryData(
        draftQueryKeys.draft(category, ARBEIDSTAKER_DEFAULT.personIdent),
      ),
    ).to.equal(null);
  });

  it("serializes saves from separate mounts of the same draft", async () => {
    let resolveSave = () => {};
    const firstSave = new Promise<void>((resolve) => {
      resolveSave = resolve;
    });
    const events: string[] = [];
    mockServer.use(
      http.put("*/api/draft/:category", async ({ request }) => {
        const draft = (await request.json()) as DraftDTO;
        events.push(draft.tekst);
        if (draft.tekst === "Første tekst") {
          await firstSave;
        }
        return HttpResponse.json(draft);
      }),
    );
    const first = renderHook(() => useAutoSaveDraft<DraftDTO>(category, 0), {
      wrapper: Wrapper,
    });
    act(() => first.result.current.saveDraft({ tekst: "Første tekst" }));
    await waitFor(() => expect(events).to.deep.equal(["Første tekst"]));
    first.unmount();
    const second = renderHook(
      () => useAutoSaveDraft<DraftDTO>(category, 60_000),
      { wrapper: Wrapper },
    );

    act(() => second.result.current.saveDraft({ tekst: "Andre tekst" }));
    second.unmount();
    expect(events).to.deep.equal(["Første tekst"]);
    resolveSave();

    await waitFor(() =>
      expect(events).to.deep.equal(["Første tekst", "Andre tekst"]),
    );
    await waitFor(() =>
      expect(
        queryClient.getQueryData(
          draftQueryKeys.draft(category, ARBEIDSTAKER_DEFAULT.personIdent),
        ),
      ).to.deep.equal({ tekst: "Andre tekst" }),
    );
  });

  it("flushes to the original person and resets status when the person changes", async () => {
    const saveRequest = vi.fn();
    mockServer.use(
      http.put("*/api/draft/:category", async ({ request }) => {
        const draft = await request.json();
        saveRequest(request.headers.get("nav-personident"), draft);
        return HttpResponse.json(draft);
      }),
    );
    const { result } = renderHook(
      () => useAutoSaveDraft<DraftDTO>(category, 60_000),
      { wrapper: Wrapper },
    );

    act(() => result.current.saveDraft({ tekst: "Opprinnelig utkast" }));
    act(() => {
      queryClient.setQueryData(modiacontextQueryKeys.aktivbruker, {
        ...AKTIV_BRUKER_DEFAULT,
        aktivBruker: "annen-testperson",
      });
    });

    await waitFor(() =>
      expect(saveRequest).toHaveBeenCalledExactlyOnceWith(
        ARBEIDSTAKER_DEFAULT.personIdent,
        { tekst: "Opprinnelig utkast" },
      ),
    );
    expect(result.current.savedTime).to.equal(undefined);
    expect(result.current.isSaveError).to.equal(false);
    expect(
      queryClient.getQueryData(
        draftQueryKeys.draft(category, "annen-testperson"),
      ),
    ).not.to.deep.equal({ tekst: "Opprinnelig utkast" });
  });
});
