import { useValgtPersonident } from "@/hooks/useValgtBruker";
import {
  deleteDraftRequest,
  getDraftRequest,
  saveDraftRequest,
} from "@/api/draft";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type DraftCategory } from "../../shared/draft";

export { Draft, type DraftCategory } from "../../shared/draft";

/** Query keys shared by all draft consumers. */
export const draftQueryKeys = {
  draft: (category: DraftCategory, personident: string) => [
    "draft",
    category,
    personident,
  ],
};

/** Stored representation of a begrunnelse field. */
export interface DraftTextDTO {
  begrunnelse: string;
}

/** Fetches a draft for the selected person. */
export function useDraftQuery<T>(category: DraftCategory) {
  const personident = useValgtPersonident();

  async function fetchDraft() {
    return getDraftRequest<T>(category, personident);
  }

  return useQuery({
    queryKey: draftQueryKeys.draft(category, personident),
    queryFn: fetchDraft,
    enabled: !!personident,
    retry: false,
  });
}

/** Saves a draft and updates its query cache. */
export function useSaveDraft<T extends object>(category: DraftCategory) {
  const personident = useValgtPersonident();
  const queryClient = useQueryClient();

  async function saveDraft(draft: T) {
    return saveDraftRequest(category, personident, draft);
  }

  return useMutation({
    mutationFn: saveDraft,
    onSuccess: async (data: T) => {
      await queryClient.setQueryData(
        draftQueryKeys.draft(category, personident),
        data,
      );
    },
  });
}

/** Deletes a draft and refreshes its query cache. */
export function useDeleteDraft(category: DraftCategory) {
  const personident = useValgtPersonident();
  const queryClient = useQueryClient();

  async function deleteDraft() {
    return deleteDraftRequest(category, personident);
  }

  return useMutation({
    mutationFn: deleteDraft,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: draftQueryKeys.draft(category, personident),
      });
    },
  });
}
