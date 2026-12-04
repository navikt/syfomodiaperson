import { createRef, type ComponentProps, useState } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { DraftTextarea } from "@/components/DraftTextarea";
import { type DraftHandle } from "@/hooks/useAutoSaveDraft";
import { Draft, draftQueryKeys } from "@/hooks/useDraftQuery";
import { ARBEIDSTAKER_DEFAULT } from "@/mocks/common/mockConstants";
import { mockServer } from "../setup";
import { queryClientWithAktivBruker } from "../testQueryClient";

const category = Draft.UTENLANDSOPPHOLD_AVSLAG;
let queryClient: QueryClient;
let saveRequest = vi.fn<(draft: unknown) => void>();

function renderDraftTextarea(
  props: Partial<ComponentProps<typeof DraftTextarea>> = {},
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <DraftTextarea
        label="Begrunnelse"
        draftCategory={category}
        draftDebounceMs={20}
        {...props}
      />
    </QueryClientProvider>,
  );
}

describe("DraftTextarea", () => {
  beforeEach(() => {
    queryClient = queryClientWithAktivBruker();
    saveRequest = vi.fn();
    mockServer.use(
      http.get(
        "*/api/draft/:category",
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.put("*/api/draft/:category", async ({ request }) => {
        const draft = await request.json();
        saveRequest(draft);
        return HttpResponse.json(draft);
      }),
    );
  });

  it("reserves space only for the saved status with an inaccessible sizing template", async () => {
    renderDraftTextarea();
    const status = screen.getByTestId("draft-save-status");
    const templates = status.parentElement?.querySelectorAll(
      "[aria-hidden][inert]",
    );

    expect(templates?.length).to.equal(1);
    expect(screen.queryByText(/Kunne ikke hente utkast/)).to.equal(null);
    expect(screen.queryByText("Lagring av utkast feilet")).to.equal(null);
    expect(within(status).queryByText(/Utkast lagret/)).to.equal(null);
    expect(screen.queryByRole("alert")).to.equal(null);
    expect(
      screen.queryByRole("heading", { name: /Kunne ikke hente utkast/ }),
    ).to.equal(null);
    const input = await screen.findByRole("textbox");

    fireEvent.change(input, { target: { value: "Lagret tekst" } });
    await within(status).findByText(/Utkast lagret/);

    expect(
      status.parentElement?.querySelectorAll("[aria-hidden][inert]").length,
    ).to.equal(1);
    expect(screen.queryByRole("alert")).to.equal(null);
    expect(screen.getAllByRole("img")).to.have.lengthOf(1);
  });

  it("restores a stored draft and notifies the form", async () => {
    const onDraftLoaded = vi.fn();
    mockServer.use(
      http.get("*/api/draft/:category", () =>
        HttpResponse.json({ begrunnelse: "Lagret begrunnelse" }),
      ),
    );

    renderDraftTextarea({ onDraftLoaded });

    await waitFor(() => {
      expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).to.equal(
        "Lagret begrunnelse",
      );
    });
    expect(onDraftLoaded).toHaveBeenCalledExactlyOnceWith("Lagret begrunnelse");
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it("keeps the default value when no draft exists", async () => {
    renderDraftTextarea({ defaultValue: "Standardtekst" });

    await waitFor(() => {
      expect(
        queryClient.getQueryState(
          draftQueryKeys.draft(category, ARBEIDSTAKER_DEFAULT.personIdent),
        )?.status,
      ).to.equal("success");
    });
    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).to.equal(
      "Standardtekst",
    );
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it("preserves Textarea props, DOM ref and existing event handlers", async () => {
    const ref = createRef<HTMLTextAreaElement>();
    const onChange = vi.fn();
    const onBlur = vi.fn();
    renderDraftTextarea({
      ref,
      onChange,
      onBlur,
      id: "begrunnelse",
      name: "begrunnelse",
      description: "Forklar vurderingen",
      error: "Kontroller teksten",
      maxLength: 100,
      minRows: 4,
      size: "small",
      className: "draft-field",
    });
    const input = await screen.findByRole<HTMLTextAreaElement>("textbox", {
      name: "Begrunnelse",
    });

    await userEvent.tab();
    expect(document.activeElement).to.equal(input);
    fireEvent.change(input, { target: { value: "Ny tekst" } });
    await userEvent.tab();

    expect(ref.current).to.equal(input);
    expect(input.id).to.equal("begrunnelse");
    expect(input.name).to.equal("begrunnelse");
    expect(input.getAttribute("aria-invalid")).to.equal("true");
    expect(input.closest(".draft-field")).not.to.equal(null);
    expect(screen.getByText("Forklar vurderingen")).to.exist;
    expect(screen.getByText("Kontroller teksten")).to.exist;
    expect(onChange).toHaveBeenCalledOnce();
    expect(onBlur).toHaveBeenCalledOnce();
    await waitFor(() => expect(saveRequest).toHaveBeenCalledOnce());
  });

  it("supports controlled values and restoration through the form", async () => {
    mockServer.use(
      http.get("*/api/draft/:category", () =>
        HttpResponse.json({ begrunnelse: "Tidligere tekst" }),
      ),
    );
    function ControlledField() {
      const [text, setText] = useState("");
      return (
        <DraftTextarea
          label="Begrunnelse"
          draftCategory={category}
          draftDebounceMs={0}
          value={text}
          onDraftLoaded={setText}
          onChange={(event) => setText(event.target.value)}
        />
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <ControlledField />
      </QueryClientProvider>,
    );
    await screen.findByDisplayValue("Tidligere tekst");
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Endret tekst" },
    });

    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).to.equal(
      "Endret tekst",
    );
    await waitFor(() =>
      expect(saveRequest).toHaveBeenCalledExactlyOnceWith({
        begrunnelse: "Endret tekst",
      }),
    );
  });

  it("supports register and reset without a controlled value", async () => {
    const onSubmit = vi.fn();
    mockServer.use(
      http.get("*/api/draft/:category", () =>
        HttpResponse.json({ begrunnelse: "Lagret tekst" }),
      ),
    );
    function Form() {
      const { register, setValue, reset, handleSubmit } = useForm<{
        begrunnelse: string;
      }>();
      return (
        <form onSubmit={handleSubmit(onSubmit)}>
          <DraftTextarea
            {...register("begrunnelse")}
            label="Begrunnelse"
            draftCategory={category}
            draftDebounceMs={0}
            onDraftLoaded={(text) => setValue("begrunnelse", text)}
          />
          <button
            type="button"
            onClick={() => reset({ begrunnelse: "Tilbakestilt" })}
          >
            Tilbakestill
          </button>
          <button type="submit">Send</button>
        </form>
      );
    }
    render(
      <QueryClientProvider client={queryClient}>
        <Form />
      </QueryClientProvider>,
    );
    await screen.findByDisplayValue("Lagret tekst");

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Ny tekst" },
    });
    await within(screen.getByTestId("draft-save-status")).findByText(
      /Utkast lagret/,
    );
    await userEvent.click(screen.getByRole("button", { name: "Tilbakestill" }));
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).to.equal(
      "Tilbakestilt",
    );
    expect(onSubmit.mock.calls[0][0]).to.deep.equal({
      begrunnelse: "Tilbakestilt",
    });
  });

  it("debounces changes, including clearing the entire text", async () => {
    renderDraftTextarea();
    const input = await screen.findByRole("textbox");

    fireEvent.change(input, { target: { value: "Første tekst" } });
    fireEvent.change(input, { target: { value: "Andre tekst" } });
    fireEvent.change(input, { target: { value: "" } });

    expect(saveRequest).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(saveRequest).toHaveBeenCalledExactlyOnceWith({
        begrunnelse: "",
      }),
    );
    expect(
      await within(screen.getByTestId("draft-save-status")).findByText(
        /Utkast lagret/,
      ),
    ).to.exist;
  });

  it("does not overwrite edits when the draft is refetched", async () => {
    let resolveResponse = () => {};
    const response = new Promise<void>((resolve) => {
      resolveResponse = resolve;
    });
    const onDraftLoaded = vi.fn();
    renderDraftTextarea({ onDraftLoaded });
    const input = await screen.findByRole("textbox");
    mockServer.use(
      http.get("*/api/draft/:category", async () => {
        await response;
        return HttpResponse.json({ begrunnelse: "Gammel tekst" });
      }),
    );
    fireEvent.change(input, {
      target: { value: "Ny tekst" },
    });
    let refetch = Promise.resolve();
    act(() => {
      refetch = queryClient.refetchQueries({ queryKey: ["draft"] });
    });
    resolveResponse();
    await act(async () => refetch);

    await waitFor(() => expect(saveRequest).toHaveBeenCalledOnce());
    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).to.equal(
      "Ny tekst",
    );
    expect(onDraftLoaded).not.toHaveBeenCalled();
  });

  it("shows a fetch error without discarding the initial text", async () => {
    mockServer.use(
      http.get(
        "*/api/draft/:category",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );

    renderDraftTextarea({ defaultValue: "Standardtekst" });

    expect(
      await within(screen.getByTestId("draft-save-status")).findByText(
        /Kunne ikke hente utkast/,
      ),
    ).to.exist;
    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).to.equal(
      "Standardtekst",
    );
  });

  it("shows save errors and recovers when the next change is saved", async () => {
    mockServer.use(
      http.put(
        "*/api/draft/:category",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    renderDraftTextarea();

    fireEvent.change(await screen.findByRole("textbox"), {
      target: { value: "Første forsøk" },
    });

    expect(
      await within(screen.getByTestId("draft-save-status")).findByText(
        "Lagring av utkast feilet",
      ),
    ).to.exist;
    mockServer.use(
      http.put("*/api/draft/:category", async ({ request }) =>
        HttpResponse.json(await request.json()),
      ),
    );
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Nytt forsøk" },
    });

    expect(
      await within(screen.getByTestId("draft-save-status")).findByText(
        /Utkast lagret/,
      ),
    ).to.exist;
    expect(
      within(screen.getByTestId("draft-save-status")).queryByText(
        "Lagring av utkast feilet",
      ),
    ).to.equal(null);
  });

  it("flushes pending text to its original category when the category changes", async () => {
    const otherCategory = Draft.UTENLANDSOPPHOLD_INNVILGET;
    const requests = vi.fn();
    mockServer.use(
      http.put("*/api/draft/:category", async ({ request, params }) => {
        const draft = await request.json();
        requests(params.category, draft);
        return HttpResponse.json(draft);
      }),
    );
    const { rerender } = renderDraftTextarea({ draftDebounceMs: 60_000 });

    fireEvent.change(await screen.findByRole("textbox"), {
      target: { value: "Begrunnelse for avslag" },
    });
    rerender(
      <QueryClientProvider client={queryClient}>
        <DraftTextarea label="Begrunnelse" draftCategory={otherCategory} />
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(requests).toHaveBeenCalledExactlyOnceWith(category, {
        begrunnelse: "Begrunnelse for avslag",
      }),
    );
    expect(
      (await screen.findByRole<HTMLTextAreaElement>("textbox")).value,
    ).to.equal("");
    expect(
      within(screen.getByTestId("draft-save-status")).queryByText(
        /Utkast lagret/,
      ),
    ).to.equal(null);
  });

  it("cancels a pending save when the form clears its draft", async () => {
    const draftRef = createRef<DraftHandle>();
    const deleteRequest = vi.fn();
    mockServer.use(
      http.delete("*/api/draft/:category", () => {
        deleteRequest();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { unmount } = renderDraftTextarea({
      draftRef,
      draftDebounceMs: 60_000,
    });

    fireEvent.change(await screen.findByRole("textbox"), {
      target: { value: "Sendt tekst" },
    });
    await act(async () => draftRef.current?.clearDraft());
    unmount();

    expect(deleteRequest).toHaveBeenCalledOnce();
    expect(saveRequest).not.toHaveBeenCalled();
    expect(
      queryClient.getQueryData(
        draftQueryKeys.draft(category, ARBEIDSTAKER_DEFAULT.personIdent),
      ),
    ).to.equal(null);
  });

  it("waits for the latest save when returning to a category with stale cached data", async () => {
    let draft = { begrunnelse: "Tidligere lagring" };
    let resolveSave = () => {};
    const saved = new Promise<void>((resolve) => {
      resolveSave = resolve;
    });
    mockServer.use(
      http.get("*/api/draft/:category", ({ params }) =>
        params.category === category
          ? HttpResponse.json(draft)
          : new HttpResponse(null, { status: 204 }),
      ),
      http.put("*/api/draft/:category", async ({ request }) => {
        const body = await request.json();
        await saved;
        draft = body as typeof draft;
        return HttpResponse.json(draft);
      }),
    );
    function field(
      draftCategory: ComponentProps<typeof DraftTextarea>["draftCategory"],
    ) {
      return (
        <QueryClientProvider client={queryClient}>
          <DraftTextarea
            label="Begrunnelse"
            draftCategory={draftCategory}
            draftDebounceMs={60_000}
          />
        </QueryClientProvider>
      );
    }
    const { rerender } = render(field(category));
    const input = await screen.findByDisplayValue("Tidligere lagring");

    fireEvent.change(input, { target: { value: "Nyeste tekst" } });
    rerender(field(Draft.UTENLANDSOPPHOLD_INNVILGET));
    rerender(field(category));
    resolveSave();

    expect(await screen.findByDisplayValue("Nyeste tekst")).to.exist;
    expect(screen.queryByDisplayValue("Tidligere lagring")).to.equal(null);
  });
});
