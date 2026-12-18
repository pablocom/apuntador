import type { Role, Story } from "@apuntador/domain";
import type { Library } from "./library.ts";
import { ReadStory } from "./read_story.ts";
import {
  type Castings,
  type Take,
  type Voices,
  VoicesFailed,
  type VoicesFailure,
} from "./voices.ts";

const LONGEST_AUDITION_SAMPLE = 240;

export type RoleToCast = {
  readonly role: string;
  readonly name: string;
  readonly voiceDescription: string;
  readonly isCast: boolean;
};

type StoryNotPlayed = { readonly kind: "story-not-found" } | { readonly kind: "story-unplayable" };

type VoicesHaveFailed = {
  readonly kind: "voices-failed";
  readonly reason: VoicesFailure;
  readonly detail: string;
};

export type CastingOfAStory =
  | {
      readonly kind: "casting";
      readonly isVoicingAvailable: boolean;
      readonly roles: readonly RoleToCast[];
    }
  | StoryNotPlayed;

export type RoleAuditioned =
  | { readonly kind: "auditioned"; readonly takes: readonly Take[] }
  | { readonly kind: "role-not-found" }
  | StoryNotPlayed
  | VoicesHaveFailed;

export type RoleCast =
  | { readonly kind: "cast"; readonly voice: string }
  | { readonly kind: "role-not-found" }
  | StoryNotPlayed
  | VoicesHaveFailed;

export type VoiceForARole =
  | { readonly story: string; readonly role: string; readonly take: string }
  | { readonly story: string; readonly role: string; readonly voice: string };

export type CastingRoom = {
  readonly library: Library;
  readonly castings: Castings;
  readonly voices: Voices;
};

export class GetCasting {
  readonly #room: CastingRoom;

  constructor(room: CastingRoom) {
    this.#room = room;
  }

  async handle(storyId: string): Promise<CastingOfAStory> {
    const playable = await new ReadStory(this.#room.library).playable(storyId);
    if (playable.kind !== "playable") return playable;

    const casting = await this.#room.castings.of(storyId);
    return {
      kind: "casting",
      isVoicingAvailable: this.#room.voices.areAvailable,
      roles: playable.story.cast.map((role) => ({
        role: role.id,
        name: role.name,
        voiceDescription: role.voiceDescription,
        isCast: casting[role.id] !== undefined,
      })),
    };
  }
}

export class AuditionRole {
  readonly #room: CastingRoom;

  constructor(room: CastingRoom) {
    this.#room = room;
  }

  async handle(toAudition: {
    readonly story: string;
    readonly role: string;
  }): Promise<RoleAuditioned> {
    const playable = await new ReadStory(this.#room.library).playable(toAudition.story);
    if (playable.kind !== "playable") return playable;
    const role = playable.story.role(toAudition.role);
    if (role === undefined) return { kind: "role-not-found" };

    try {
      const sample = someLinesOf(role, playable.story);
      return {
        kind: "auditioned",
        takes: await this.#room.voices.audition(role.voiceDescription, sample),
      };
    } catch (failure) {
      return passedOn(failure);
    }
  }
}

export class CastRole {
  readonly #room: CastingRoom;

  constructor(room: CastingRoom) {
    this.#room = room;
  }

  async handle(voiceForARole: VoiceForARole): Promise<RoleCast> {
    const playable = await new ReadStory(this.#room.library).playable(voiceForARole.story);
    if (playable.kind !== "playable") return playable;
    const role = playable.story.role(voiceForARole.role);
    if (role === undefined) return { kind: "role-not-found" };

    try {
      const voice =
        "take" in voiceForARole
          ? await this.#room.voices.keep(
              voiceForARole.take,
              `${playable.story.title}: ${role.name}`,
              role.voiceDescription,
            )
          : voiceForARole.voice;
      await this.#room.castings.cast(voiceForARole.story, role.id, voice);
      return { kind: "cast", voice };
    } catch (failure) {
      return passedOn(failure);
    }
  }
}

function someLinesOf(role: Role, story: Story): string {
  const texts = story.beats
    .flatMap((beat) => beat.lines)
    .filter((line) => line.role === role.id)
    .map((line) => line.text);
  let sample = "";
  for (const text of texts) {
    const longer = sample === "" ? text : `${sample} ${text}`;
    if (sample !== "" && longer.length > LONGEST_AUDITION_SAMPLE) break;
    sample = longer;
  }
  return sample;
}

function passedOn(failure: unknown): VoicesHaveFailed {
  if (!(failure instanceof VoicesFailed)) throw failure;
  return { kind: "voices-failed", reason: failure.reason, detail: failure.message };
}
