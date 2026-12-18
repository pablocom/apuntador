export function quoted(name: string): string {
  return `\`${name}\``;
}

export function listedWithAnd(names: readonly string[]): string {
  const quotedNames = names.map(quoted);
  if (quotedNames.length <= 1) return quotedNames.join("");
  return `${quotedNames.slice(0, -1).join(", ")} and ${quotedNames.at(-1)}`;
}

export function listed(names: readonly string[]): string {
  return names.map(quoted).join(", ");
}

export function whatItIs(value: unknown): string {
  if (value === null || value === undefined) return "nothing";
  if (Array.isArray(value)) return "a list";
  if (typeof value === "string") return "text";
  if (typeof value === "number") return "a number";
  if (typeof value === "boolean") return "true or false";
  return "a mapping";
}

export function nearest(wanted: string, known: readonly string[]): string | undefined {
  let best: { name: string; distance: number } | undefined;
  for (const name of known) {
    const distance = editDistance(wanted, name);
    const isNearEnough =
      distance <= Math.max(2, Math.ceil(name.length / 2)) && distance < name.length;
    if (isNearEnough && (best === undefined || distance < best.distance)) best = { name, distance };
  }
  return best?.name;
}

function editDistance(from: string, to: string): number {
  let previous = Array.from({ length: to.length + 1 }, (_, column) => column);
  for (let row = 1; row <= from.length; row++) {
    const current = [row];
    for (let column = 1; column <= to.length; column++) {
      const substitution = (previous[column - 1] ?? 0) + (from[row - 1] === to[column - 1] ? 0 : 1);
      const insertion = (current[column - 1] ?? 0) + 1;
      const deletion = (previous[column] ?? 0) + 1;
      current.push(Math.min(substitution, insertion, deletion));
    }
    previous = current;
  }
  return previous[to.length] ?? 0;
}
