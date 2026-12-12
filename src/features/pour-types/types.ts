/** One pour type in Settings > Lists > Pour types. */
export interface PourType {
  id: string;
  name: string;
  isActive: boolean;
  isFavorite: boolean;
}

/** What the order forms need: every pour type, so inactive ones can be shown greyed out at the end. */
export type OrderFormPourType = PourType;
