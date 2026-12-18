import { join } from "node:path";
import type { Casting, Castings } from "@apuntador/application";

export class CastingFiles implements Castings {
  readonly #directory: string;
  #lastCast: Promise<void> = Promise.resolve();

  constructor(directory: string) {
    this.#directory = directory;
  }

  async of(storyId: string): Promise<Casting> {
    const file = Bun.file(this.#pathOf(storyId));
    if (!(await file.exists())) return {};
    return (await file.json()) as Casting;
  }

  cast(storyId: string, role: string, voice: string): Promise<void> {
    const oneAtATime = this.#lastCast.then(async () => {
      const casting = { ...(await this.of(storyId)), [role]: voice };
      await Bun.write(this.#pathOf(storyId), `${JSON.stringify(casting, null, 2)}\n`);
    });
    this.#lastCast = oneAtATime.catch(() => {});
    return oneAtATime;
  }

  #pathOf(storyId: string): string {
    return join(this.#directory, `${encodeURIComponent(storyId)}.json`);
  }
}
