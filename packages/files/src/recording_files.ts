import { join } from "node:path";
import type { Performance, Recording, Recordings } from "@apuntador/application";

export class RecordingFiles implements Recordings {
  readonly #directory: string;

  constructor(directory: string) {
    this.#directory = directory;
  }

  async find(performance: Performance): Promise<Recording | undefined> {
    const file = Bun.file(this.#pathOf(performance));
    if (!(await file.exists())) return undefined;
    return { audio: await file.bytes(), mediaType: "audio/mpeg" };
  }

  async keep(performance: Performance, recording: Recording): Promise<void> {
    await Bun.write(this.#pathOf(performance), recording.audio);
  }

  #pathOf(performance: Performance): string {
    const everythingThatChangesTheSound = JSON.stringify([
      performance.voice,
      performance.language,
      performance.delivery ?? null,
      performance.text,
    ]);
    const fingerprint = new Bun.CryptoHasher("sha256")
      .update(everythingThatChangesTheSound)
      .digest("hex");
    return join(this.#directory, `${fingerprint}.mp3`);
  }
}
