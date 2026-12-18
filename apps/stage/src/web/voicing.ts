import type { SaidLine } from "@apuntador/domain";
import { readingTimeOf } from "../player/reading_time.ts";
import * as stage from "./stage_api.ts";

const A_BREATH_BETWEEN_LINES = 350;

type Recording = HTMLAudioElement | "no-recording";

export class Voicing {
  readonly #storyId: string;
  readonly #rolesWithAVoice: ReadonlySet<string>;
  readonly #onFailure: (failure: unknown) => void;
  readonly #recordings = new Map<SaidLine, Promise<Recording>>();
  #cutTheLine: () => void = () => {};
  #hasFailed = false;

  constructor(
    storyId: string,
    rolesWithAVoice: ReadonlySet<string>,
    onFailure: (failure: unknown) => void,
  ) {
    this.#storyId = storyId;
    this.#rolesWithAVoice = rolesWithAVoice;
    this.#onFailure = onFailure;
  }

  prepare(lines: readonly SaidLine[]): void {
    for (const line of lines) this.#recordingOf(line);
  }

  async say(line: SaidLine): Promise<void> {
    const cut = new Promise<"cut">((resolve) => {
      this.#cutTheLine = () => resolve("cut");
    });
    const recording = await Promise.race([this.#recordingOf(line), cut]);
    if (recording === "cut") return;

    const reading = () => sleep(readingTimeOf(line.text));
    const said = recording === "no-recording" ? reading() : played(recording, reading);
    await Promise.race([said.then(() => sleep(A_BREATH_BETWEEN_LINES)), cut]);
    if (recording !== "no-recording") recording.pause();
  }

  skipTheLine(): void {
    this.#cutTheLine();
  }

  #recordingOf(line: SaidLine): Promise<Recording> {
    const known = this.#recordings.get(line);
    if (known !== undefined) return known;

    const isVoiced = this.#rolesWithAVoice.has(line.role) && !this.#hasFailed;
    const recording = isVoiced ? this.#fetched(line) : Promise.resolve<Recording>("no-recording");
    this.#recordings.set(line, recording);
    return recording;
  }

  async #fetched(line: SaidLine): Promise<Recording> {
    try {
      return new Audio(URL.createObjectURL(await stage.recording(this.#storyId, line)));
    } catch (failure) {
      if (!this.#hasFailed) this.#onFailure(failure);
      this.#hasFailed = true;
      return "no-recording";
    }
  }
}

function played(
  recording: HTMLAudioElement,
  insteadWhenItCannotPlay: () => Promise<void>,
): Promise<void> {
  return new Promise((resolve) => {
    recording.addEventListener("ended", () => resolve(), { once: true });
    recording.addEventListener("error", () => resolve(), { once: true });
    recording.play().catch(() => insteadWhenItCannotPlay().then(resolve));
  });
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
