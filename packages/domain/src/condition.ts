export type Condition =
  | { readonly kind: "flag-is-set"; readonly flag: string }
  | { readonly kind: "meter-at-least"; readonly meter: string; readonly level: number }
  | { readonly kind: "meter-at-most"; readonly meter: string; readonly level: number }
  | { readonly kind: "not"; readonly condition: Condition }
  | { readonly kind: "all"; readonly conditions: readonly Condition[] }
  | { readonly kind: "any"; readonly conditions: readonly Condition[] };
