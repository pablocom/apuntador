export type Effect =
  | { readonly kind: "set-flag"; readonly flag: string }
  | { readonly kind: "clear-flag"; readonly flag: string }
  | { readonly kind: "raise-meter"; readonly meter: string; readonly by: number }
  | { readonly kind: "lower-meter"; readonly meter: string; readonly by: number };
