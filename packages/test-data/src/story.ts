import { type Draft, readStory, type Story } from "@apuntador/domain";

type DraftRecord = Record<string, unknown>;

export function aStory(): StoryBuilder {
  return new StoryBuilder();
}

export function aRole(): RoleBuilder {
  return new RoleBuilder();
}

export function aMeter(): MeterBuilder {
  return new MeterBuilder();
}

export function aBeat(): BeatBuilder {
  return new BeatBuilder();
}

export function anOption(id: string): OptionBuilder {
  return new OptionBuilder(id);
}

export class StoryBuilder {
  #top: DraftRecord = {
    format: 1,
    id: "a-story",
    title: "A story",
    language: "en",
    synopsis: "A story for tests.",
    opens_with: "opening",
  };
  #cast: DraftRecord = { narrator: aRole().named("Narrator").narrating().draft() };
  #flags: DraftRecord = {};
  #meters: DraftRecord = {};
  #beats: DraftRecord = { opening: aBeat().endingAs("The end").draft() };

  withId(id: string): this {
    this.#top.id = id;
    return this;
  }

  titled(title: string): this {
    this.#top.title = title;
    return this;
  }

  toldIn(language: string): this {
    this.#top.language = language;
    return this;
  }

  withSynopsis(synopsis: string): this {
    this.#top.synopsis = synopsis;
    return this;
  }

  openingWith(beat: string): this {
    this.#top.opens_with = beat;
    return this;
  }

  withRole(id: string, role: RoleBuilder = aRole()): this {
    this.#cast[id] = role.draft();
    return this;
  }

  withFlag(id: string, label = "Something happened."): this {
    this.#flags[id] = label;
    return this;
  }

  withMeter(id: string, meter: MeterBuilder = aMeter()): this {
    this.#meters[id] = meter.draft();
    return this;
  }

  withBeat(id: string, beat: BeatBuilder): this {
    this.#beats[id] = beat.draft();
    return this;
  }

  withoutBeats(): this {
    this.#beats = {};
    return this;
  }

  with(key: string, value: unknown): this {
    this.#top[key] = value;
    return this;
  }

  without(key: string): this {
    delete this.#top[key];
    return this;
  }

  draft(): Draft {
    return structuredClone({
      cast: this.#cast,
      flags: this.#flags,
      meters: this.#meters,
      beats: this.#beats,
      ...this.#top,
    });
  }

  build(): Story {
    const reading = readStory(this.draft());
    if (reading.kind === "unreadable") {
      throw new Error(
        `The test's story can't be read: ${JSON.stringify(reading.problems, null, 2)}`,
      );
    }
    return reading.story;
  }
}

export class RoleBuilder {
  #role: DraftRecord = {
    name: "Someone",
    voice: "A calm, low voice that tells the story plainly.",
  };

  named(name: string): this {
    this.#role.name = name;
    return this;
  }

  narrating(): this {
    this.#role.narrates = true;
    return this;
  }

  sounding(voiceDescription: string): this {
    this.#role.voice = voiceDescription;
    return this;
  }

  with(key: string, value: unknown): this {
    this.#role[key] = value;
    return this;
  }

  draft(): DraftRecord {
    return structuredClone(this.#role);
  }
}

export class MeterBuilder {
  #meter: DraftRecord = { label: "A meter", starts_at: 0, min: 0, max: 10 };

  labelled(label: string): this {
    this.#meter.label = label;
    return this;
  }

  startingAt(level: number): this {
    this.#meter.starts_at = level;
    return this;
  }

  between(min: number, max: number): this {
    this.#meter.min = min;
    this.#meter.max = max;
    return this;
  }

  draft(): DraftRecord {
    return structuredClone(this.#meter);
  }
}

export class BeatBuilder {
  #lines: DraftRecord[] = [];
  #isSilent = false;
  #exit: DraftRecord = { ending: { title: "The end" } };

  saying(role: string, text: string, more: DraftRecord = {}): this {
    this.#lines.push({ role, text, ...more });
    return this;
  }

  withLine(line: DraftRecord): this {
    this.#lines.push(line);
    return this;
  }

  withoutLines(): this {
    this.#isSilent = true;
    return this;
  }

  endingAs(title: string): this {
    this.#exit = { ending: { title } };
    return this;
  }

  goingTo(beat: string): this {
    this.#exit = { goes_to: beat };
    return this;
  }

  offering(...options: OptionBuilder[]): this {
    this.#exit = { decision: { options: options.map((option) => option.draft()) } };
    return this;
  }

  offeringFor(seconds: number, timeoutOption: string, ...options: OptionBuilder[]): this {
    this.#exit = {
      decision: {
        seconds,
        on_timeout: timeoutOption,
        options: options.map((option) => option.draft()),
      },
    };
    return this;
  }

  routing(...routes: DraftRecord[]): this {
    this.#exit = { routes };
    return this;
  }

  with(key: string, value: unknown): this {
    this.#exit[key] = value;
    return this;
  }

  withoutAWayOut(): this {
    this.#exit = {};
    return this;
  }

  draft(): DraftRecord {
    const lines = this.#isSilent
      ? []
      : this.#lines.length > 0
        ? this.#lines
        : [{ role: "narrator", text: "Something happens." }];
    return structuredClone({ lines, ...this.#exit });
  }
}

export class OptionBuilder {
  #option: DraftRecord;
  #effects: DraftRecord[] = [];

  constructor(id: string) {
    this.#option = { id, label: "An option", goes_to: "opening" };
  }

  labelled(label: string): this {
    this.#option.label = label;
    return this;
  }

  goingTo(beat: string): this {
    this.#option.goes_to = beat;
    return this;
  }

  requiring(condition: DraftRecord): this {
    this.#option.requires = condition;
    return this;
  }

  setting(flag: string): this {
    this.#effects.push({ set: flag });
    return this;
  }

  clearing(flag: string): this {
    this.#effects.push({ clear: flag });
    return this;
  }

  raising(meter: string, by: number): this {
    this.#effects.push({ raise: meter, by });
    return this;
  }

  lowering(meter: string, by: number): this {
    this.#effects.push({ lower: meter, by });
    return this;
  }

  with(key: string, value: unknown): this {
    this.#option[key] = value;
    return this;
  }

  draft(): DraftRecord {
    const effects = this.#effects.length > 0 ? { effects: this.#effects } : {};
    return structuredClone({ ...this.#option, ...effects });
  }
}
