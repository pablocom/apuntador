import type { Library } from "./library.ts";
import { ReadStory } from "./read_story.ts";
import {
  type Castings,
  type Performance,
  type Recording,
  type Recordings,
  type Voices,
  VoicesFailed,
  type VoicesFailure,
} from "./voices.ts";

export type LineToPerform = {
  readonly story: string;
  readonly beat: string;
  readonly line: number;
};

export type LinePerformed =
  | { readonly kind: "performed"; readonly recording: Recording }
  | { readonly kind: "story-not-found" }
  | { readonly kind: "story-unplayable" }
  | { readonly kind: "line-not-found" }
  | { readonly kind: "role-not-cast"; readonly role: string }
  | { readonly kind: "voices-failed"; readonly reason: VoicesFailure; readonly detail: string };

export type Stage = {
  readonly library: Library;
  readonly castings: Castings;
  readonly recordings: Recordings;
  readonly voices: Voices;
};

export class PerformLine {
  readonly #readStory: ReadStory;
  readonly #castings: Castings;
  readonly #recordings: Recordings;
  readonly #voices: Voices;
  readonly #underWay = new Map<string, Promise<LinePerformed>>();

  constructor(stage: Stage) {
    this.#readStory = new ReadStory(stage.library);
    this.#castings = stage.castings;
    this.#recordings = stage.recordings;
    this.#voices = stage.voices;
  }

  async handle(toPerform: LineToPerform): Promise<LinePerformed> {
    const playable = await this.#readStory.playable(toPerform.story);
    if (playable.kind !== "playable") return playable;

    const line = playable.story.line(toPerform.beat, toPerform.line);
    if (line === undefined) return { kind: "line-not-found" };

    const casting = await this.#castings.of(toPerform.story);
    const voice = casting[line.role];
    if (voice === undefined) return { kind: "role-not-cast", role: line.role };

    const spoken = { voice, text: line.text, language: playable.story.language };
    return this.#performOnce(
      line.delivery === undefined ? spoken : { ...spoken, delivery: line.delivery },
    );
  }

  #performOnce(performance: Performance): Promise<LinePerformed> {
    const key = JSON.stringify(performance);
    const underWay = this.#underWay.get(key);
    if (underWay !== undefined) return underWay;

    const performing = this.#perform(performance).finally(() => this.#underWay.delete(key));
    this.#underWay.set(key, performing);
    return performing;
  }

  async #perform(performance: Performance): Promise<LinePerformed> {
    const kept = await this.#recordings.find(performance);
    if (kept !== undefined) return { kind: "performed", recording: kept };
    try {
      const recording = await this.#voices.perform(performance);
      await this.#recordings.keep(performance, recording);
      return { kind: "performed", recording };
    } catch (failure) {
      if (!(failure instanceof VoicesFailed)) throw failure;
      return { kind: "voices-failed", reason: failure.reason, detail: failure.message };
    }
  }
}
