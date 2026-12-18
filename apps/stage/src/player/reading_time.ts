const A_BEAT = 800;
const READING_ONE_CHARACTER = 60;

export function readingTimeOf(text: string): number {
  return A_BEAT + text.length * READING_ONE_CHARACTER;
}
