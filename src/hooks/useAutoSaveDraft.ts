import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { deleteDraftRequest, saveDraftRequest } from "@/api/draft";
import {
  type DraftCategory,
  draftQueryKeys,
  useDraftQuery,
} from "@/hooks/useDraftQuery";
import { useValgtPersonident } from "@/hooks/useValgtBruker";

/** Lets a form discard pending changes and delete its draft after submission. */
export interface DraftHandle {
  clearDraft: () => Promise<void>;
}

interface DraftSession {
  queryKey: ReturnType<typeof draftQueryKeys.draft>;
  isActive: boolean;
  revision: number;
  timer?: ReturnType<typeof setTimeout>;
  pendingSave?: () => void;
}

interface SaveStatus {
  session: DraftSession;
  savedTime?: Date;
  isSaveError?: boolean;
  isSaving?: boolean;
}

function flushPendingSave(session: DraftSession) {
  clearTimeout(session.timer);
  const save = session.pendingSave;
  session.pendingSave = undefined;
  save?.();
}

/**
 * Fetches and automatically saves explicitly supplied draft payloads.
 * Pending changes are saved on unmount or identity changes. Call clearDraft
 * after successful submission to discard pending changes before deletion.
 */
export function useAutoSaveDraft<T extends object>(
  category: DraftCategory,
  debounceMs = 750,
) {
  const personident = useValgtPersonident();
  const queryClient = useQueryClient();
  const query = useDraftQuery<T>(category);
  const session = useMemo<DraftSession>(
    () => ({
      queryKey: draftQueryKeys.draft(category, personident),
      isActive: true,
      revision: 0,
    }),
    [category, personident],
  );
  const [status, setStatus] = useState<SaveStatus>({ session });

  useEffect(() => {
    session.isActive = true;
    return () => {
      session.isActive = false;
      flushPendingSave(session);
    };
  }, [session]);

  function saveDraft(draft: T) {
    if (!personident) {
      return;
    }

    const revision = ++session.revision;
    setStatus({ session, isSaving: true });
    clearTimeout(session.timer);
    session.pendingSave = () => {
      void persistDraft();
    };
    session.timer = setTimeout(() => flushPendingSave(session), debounceMs);

    async function persistDraft() {
      try {
        const data = await saveDraftRequest(category, personident, draft);
        const queryKey = session.queryKey;
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData(queryKey, data);
        if (session.isActive && revision === session.revision) {
          setStatus({ session, savedTime: new Date() });
        }
      } catch {
        if (session.isActive && revision === session.revision) {
          setStatus({ session, isSaveError: true });
        }
      }
    }
  }

  async function clearDraft() {
    ++session.revision;
    clearTimeout(session.timer);
    session.pendingSave = undefined;
    setStatus({ session });
    if (!personident) {
      return;
    }

    try {
      await deleteDraftRequest(category, personident);
      const queryKey = session.queryKey;
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, null);
    } catch {
      if (session.isActive) {
        setStatus({ session, isSaveError: true });
      }
    }
  }

  const currentStatus = status.session === session ? status : undefined;

  return {
    query,
    saveDraft,
    clearDraft,
    savedTime: currentStatus?.savedTime,
    isSaveError: currentStatus?.isSaveError ?? false,
    isSaving: currentStatus?.isSaving ?? false,
  };
}
