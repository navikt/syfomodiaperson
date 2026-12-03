import { deleteRequest, get, put } from "@/api/axios";
import { type DraftCategory } from "../../shared/draft";

const pendingRequests = new Map<string, Promise<void>>();

function draftRequest<T>(
  category: DraftCategory,
  personident: string,
  request: () => Promise<T>,
): Promise<T> {
  const key = JSON.stringify([category, personident]);
  // Reads and deletes must wait for earlier saves, including saves from unmounted fields.
  const result = (pendingRequests.get(key) ?? Promise.resolve()).then(request);
  const settled = result.then(
    () => undefined,
    () => undefined,
  );
  pendingRequests.set(key, settled);
  void settled.then(() => {
    if (pendingRequests.get(key) === settled) {
      pendingRequests.delete(key);
    }
  });
  return result;
}

/** Fetches a draft after earlier requests for the same draft have completed. */
export function getDraftRequest<T>(
  category: DraftCategory,
  personident: string,
): Promise<T> {
  return draftRequest(category, personident, () =>
    get<T>(`/api/draft/${category}`, personident),
  );
}

/** Saves a draft without allowing an earlier save to overwrite it. */
export function saveDraftRequest<T extends object>(
  category: DraftCategory,
  personident: string,
  draft: T,
): Promise<T> {
  return draftRequest(category, personident, () =>
    put<T>(`/api/draft/${category}`, draft, personident),
  );
}

/** Deletes a draft after any earlier saves have completed. */
export function deleteDraftRequest(
  category: DraftCategory,
  personident: string,
): Promise<void> {
  return draftRequest(category, personident, () =>
    deleteRequest<void>(`/api/draft/${category}`, personident),
  );
}
