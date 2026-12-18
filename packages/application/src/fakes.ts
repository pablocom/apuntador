import type { Draft, Problem } from "@apuntador/domain";
import type { Library, StoryFile } from "./library.ts";
import {
  type Casting,
  type Castings,
  type Performance,
  type Recording,
  type Recordings,
  type Take,
  type Voices,
  VoicesFailed,
  type VoicesFailure,
} from "./voices.ts";

export class InMemoryLibrary implements Library {
  readonly #files = new Map<string, StoryFile>();

  holding(storyId: string, draft: Draft): this {
    this.#files.set(storyId, { kind: "draft", draft });
    return this;
  }

  holdingAFileThatIsNotYaml(storyId: string, problem: Problem): this {
    this.#files.set(storyId, { kind: "not-yaml", problem });
    return this;
  }

  async storyIds(): Promise<readonly string[]> {
    return [...this.#files.keys()];
  }

  async file(storyId: string): Promise<StoryFile | undefined> {
    return this.#files.get(storyId);
  }
}

export function audioOf(spoken: string): Uint8Array {
  return new TextEncoder().encode(spoken);
}

export class FakeVoices implements Voices {
  readonly areAvailable = true;
  readonly performances: Performance[] = [];
  readonly auditions: { voiceDescription: string; sample: string }[] = [];
  readonly kept: { take: string; name: string; voiceDescription: string }[] = [];
  #failure: VoicesFailure | undefined;
  #releasePerformances: (() => void) | undefined;
  #untilReleased: Promise<void> = Promise.resolve();

  failingWith(reason: VoicesFailure): this {
    this.#failure = reason;
    return this;
  }

  recovering(): this {
    this.#failure = undefined;
    return this;
  }

  holdingPerformancesBack(): this {
    this.#untilReleased = new Promise((release) => {
      this.#releasePerformances = release;
    });
    return this;
  }

  lettingPerformancesGo(): void {
    this.#releasePerformances?.();
  }

  async perform(performance: Performance): Promise<Recording> {
    this.performances.push(performance);
    await this.#untilReleased;
    this.#failIfToldTo();
    const delivery = performance.delivery === undefined ? "" : ` (${performance.delivery})`;
    return {
      audio: audioOf(
        `${performance.voice} says in ${performance.language}${delivery}: ${performance.text}`,
      ),
      mediaType: "audio/mpeg",
    };
  }

  async audition(voiceDescription: string, sample: string): Promise<readonly Take[]> {
    this.auditions.push({ voiceDescription, sample });
    this.#failIfToldTo();
    return [
      { id: "take-1", sample: { audio: audioOf(`take 1: ${sample}`), mediaType: "audio/mpeg" } },
      { id: "take-2", sample: { audio: audioOf(`take 2: ${sample}`), mediaType: "audio/mpeg" } },
    ];
  }

  async keep(take: string, name: string, voiceDescription: string): Promise<string> {
    this.kept.push({ take, name, voiceDescription });
    this.#failIfToldTo();
    return `voice-kept-from-${take}`;
  }

  #failIfToldTo(): void {
    if (this.#failure !== undefined)
      throw new VoicesFailed(this.#failure, "The fake voices failed.");
  }
}

export class InMemoryRecordings implements Recordings {
  readonly #recordings = new Map<string, Recording>();

  async find(performance: Performance): Promise<Recording | undefined> {
    return this.#recordings.get(JSON.stringify(performance));
  }

  async keep(performance: Performance, recording: Recording): Promise<void> {
    this.#recordings.set(JSON.stringify(performance), recording);
  }
}

export class InMemoryCastings implements Castings {
  readonly #castings = new Map<string, Record<string, string>>();

  with(storyId: string, role: string, voice: string): this {
    this.#castings.set(storyId, { ...this.#castings.get(storyId), [role]: voice });
    return this;
  }

  async of(storyId: string): Promise<Casting> {
    return { ...this.#castings.get(storyId) };
  }

  async cast(storyId: string, role: string, voice: string): Promise<void> {
    this.with(storyId, role, voice);
  }
}
