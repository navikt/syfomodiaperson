import { http, HttpResponse } from "msw";
import { type DraftCategory } from "@/hooks/useDraftQuery";

function createDraftMock(category: DraftCategory) {
  let draft: object | null = null;

  return [
    http.get(`/api/draft/${category}`, () => HttpResponse.json(draft)),
    http.put<object, object>(`/api/draft/${category}`, async ({ request }) => {
      draft = await request.json();
      return HttpResponse.json(draft);
    }),
    http.delete(`/api/draft/${category}`, () => {
      draft = null;
      return new HttpResponse(null, { status: 200 });
    }),
  ];
}

export const mockDialogmoteDraft = [
  ...createDraftMock("dialogmote-innkalling"),
  ...createDraftMock("dialogmote-endre"),
];
