import {
  type ChangeEvent,
  type ComponentPropsWithRef,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Box, Skeleton, Textarea } from "@navikt/ds-react";
import { type DraftCategory, type DraftTextDTO } from "@/hooks/useDraftQuery";
import { type DraftHandle, useAutoSaveDraft } from "@/hooks/useAutoSaveDraft";
import { useValgtPersonident } from "@/hooks/useValgtBruker";
import { DraftSaveStatus } from "@/components/DraftSaveStatus";

interface Props extends ComponentPropsWithRef<typeof Textarea> {
  draftCategory: DraftCategory;
  draftDebounceMs?: number;
  /** Updates controlled values or form state when a stored draft is restored. */
  onDraftLoaded?: (value: string) => void;
  /** Separate from the normal textarea ref, which still points to the DOM node. */
  draftRef?: Ref<DraftHandle>;
}

/**
 * Aksel Textarea with automatic begrunnelse draft persistence and save status.
 * All Textarea props are preserved. Forms should use onDraftLoaded to restore
 * their own state and draftRef to clear the draft after successful submission.
 */
export function DraftTextarea(props: Props) {
  const personident = useValgtPersonident();
  return (
    <DraftTextareaField
      key={JSON.stringify([props.draftCategory, personident])}
      {...props}
    />
  );
}

function DraftTextareaField({
  draftCategory,
  draftDebounceMs,
  onDraftLoaded,
  draftRef,
  onChange,
  ...textareaProps
}: Props) {
  const { query, saveDraft, clearDraft, savedTime, isSaveError } =
    useAutoSaveDraft<DraftTextDTO>(draftCategory, draftDebounceMs);
  const [initialDraft, setInitialDraft] = useState<{ text?: string }>();
  const hasInitialized = useRef(false);

  useImperativeHandle(draftRef, () => ({ clearDraft }), [clearDraft]);

  useEffect(() => {
    if (hasInitialized.current || query.isPending || query.isFetching) {
      return;
    }
    hasInitialized.current = true;
    setInitialDraft({ text: query.data?.begrunnelse });
    if (query.data) {
      onDraftLoaded?.(query.data.begrunnelse);
    }
  }, [query.data, query.isPending, query.isFetching, onDraftLoaded]);

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const text = event.target.value;
    onChange?.(event);
    saveDraft({ begrunnelse: text });
  }

  return (
    <div className="flex flex-col gap-2">
      {initialDraft ? (
        <Textarea
          {...textareaProps}
          {...(textareaProps.value === undefined
            ? {
                defaultValue: initialDraft.text ?? textareaProps.defaultValue,
              }
            : {})}
          onChange={handleChange}
        />
      ) : (
        <Skeleton variant="rounded" height={150} />
      )}

      <Box className="grid">
        {/* Reserve space for the saved status, including wrapped text. */}
        <Box className="invisible col-start-1 row-start-1" aria-hidden inert>
          <DraftSaveStatus isSaveError={false} savedTime={new Date()} />
        </Box>
        <Box
          className="col-start-1 row-start-1"
          data-testid="draft-save-status"
        >
          <DraftSaveStatus
            isLoadError={query.isError}
            isSaveError={isSaveError}
            savedTime={savedTime}
          />
        </Box>
      </Box>
    </div>
  );
}
