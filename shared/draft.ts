/** Supported draft categories, shared by the client and server. */
export const Draft = {
  MELDING_TIL_BEHANDLER: "behandlerdialog-meldingtilbehandler",
  ARBEIDSUFORHET_FORHANDSVARSEL: "arbeidsuforhet-forhandsvarsel",
  ARBEIDSUFORHET_AVSLAG_UTEN_FORHANDSVARSEL:
    "arbeidsuforhet-avslag-uten-forhandsvarsel",
  ARBEIDSUFORHET_AVSLAG: "arbeidsuforhet-avslag",
  ARBEIDSUFORHET_OPPFYLT: "arbeidsuforhet-oppfylt",
  KARTLEGGINGSSPORSMAL_VURDERING: "kartleggingssporsmal-vurdering",
  MANGLENDEMEDVIRKNING_FORHANDSVARSEL: "manglendemedvirkning-forhandsvarsel",
  AKTIVITETSKRAV_FORHANDSVARSEL: "aktivitetskrav-forhandsvarsel",
  AKTIVITETSKRAV_UNNTAK: "aktivitetskrav-unntak",
  AKTIVITETSKRAV_OPPFYLT: "aktivitetskrav-oppfylt",
  AKTIVITETSKRAV_INNSTILLING_OM_STANS: "aktivitetskrav-innstilling-om-stans",
  UTENLANDSOPPHOLD_INNVILGET: "utenlandsopphold-innvilget",
  UTENLANDSOPPHOLD_DELVIS_INNVILGET: "utenlandsopphold-delvis-innvilget",
  UTENLANDSOPPHOLD_AVSLAG: "utenlandsopphold-avslag",
  UTENLANDSOPPHOLD_HENLEGGELSE: "utenlandsopphold-henleggelse",
  DIALOGMOTE_UNNTAK: "dialogmote-unntak",
  DIALOGMOTE_IKKE_AKTUELL: "dialogmote-ikkeaktuell",
  SENOPPFOLGING_VURDERING: "senoppfolging-vurdering",
  MANGLENDEMEDVIRKNING_STANS: "manglendemedvirkning-stans",
  MANGLENDEMEDVIRKNING_UNNTAK: "manglendemedvirkning-unntak",
} as const;

/** Identifies one supported type of draft. */
export type DraftCategory = (typeof Draft)[keyof typeof Draft];
