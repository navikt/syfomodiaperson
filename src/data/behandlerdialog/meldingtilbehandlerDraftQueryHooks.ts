import {
  Draft,
  useDeleteDraft,
  useDraftQuery,
  useSaveDraft,
} from "@/hooks/useDraftQuery";
import { MeldingType } from "./behandlerdialogTypes";

/** Editable message fields persisted independently of the selected behandler. */
export interface MeldingTilBehandlerDraftDTO {
  tekst: string;
  meldingType?: MeldingType;
  behandlerRef?: string;
}

const CATEGORY = Draft.MELDING_TIL_BEHANDLER;

/** Fetches the message draft for the selected person. */
export function useMeldingTilBehandlerDraftQuery() {
  return useDraftQuery<MeldingTilBehandlerDraftDTO>(CATEGORY);
}

/** Saves the message draft for the selected person. */
export function useSaveMeldingTilBehandlerDraft() {
  return useSaveDraft<MeldingTilBehandlerDraftDTO>(CATEGORY);
}

/** Deletes the message draft for the selected person. */
export function useDeleteMeldingTilBehandlerDraft() {
  return useDeleteDraft(CATEGORY);
}
