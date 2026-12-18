import type { Condition } from "../condition.ts";
import type { Effect } from "../effect.ts";
import type {
  Beat,
  Decision,
  Exit,
  Flag,
  Line,
  Meter,
  Option,
  Role,
  Route,
  StoryParts,
  Timer,
} from "../story.ts";
import { Fields, isId, isMapping, type Kind, reportBadId } from "./fields.ts";
import type { ProblemList } from "./problem_list.ts";
import { listedWithAnd, quoted, whatItIs } from "./wording.ts";

const STORY: Kind = {
  called: "A story",
  keys: [
    "format",
    "id",
    "title",
    "language",
    "synopsis",
    "cast",
    "flags",
    "meters",
    "opens_with",
    "beats",
  ],
};
const ROLE: Kind = { called: "A role", keys: ["name", "voice", "narrates"] };
const METER: Kind = { called: "A meter", keys: ["label", "starts_at", "min", "max"] };
const BEAT: Kind = { called: "A beat", keys: ["lines", "decision", "goes_to", "routes", "ending"] };
const LINE: Kind = { called: "A line", keys: ["role", "text", "delivery", "when"] };
const DECISION: Kind = { called: "A decision", keys: ["options", "seconds", "on_timeout"] };
const OPTION: Kind = {
  called: "An option",
  keys: ["id", "label", "requires", "effects", "goes_to"],
};
const ROUTE: Kind = { called: "A route", keys: ["when", "goes_to"] };
const ENDING: Kind = { called: "An ending", keys: ["title"] };

const WAYS_OUT = ["decision", "goes_to", "routes", "ending"] as const;
type WayOut = (typeof WAYS_OUT)[number];

const LANGUAGE_CODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const DIRECTION_IN_BRACKETS = /\[[^\]\n]*\]/;

export const SHORTEST_VOICE_DESCRIPTION = 20;
export const LONGEST_VOICE_DESCRIPTION = 1000;

export function readShape(draft: unknown, problems: ProblemList): StoryParts | undefined {
  if (!isMapping(draft)) {
    problems.error(
      "not-a-story",
      "",
      `A story is a mapping of keys like \`title\`, \`cast\` and \`beats\`, but this draft is ${whatItIs(draft)}.`,
      "Start from the example in the format guide.",
    );
    return undefined;
  }
  const story = Fields.of(draft, "", STORY, problems);
  if (story === undefined) return undefined;

  readFormat(story, problems);
  const id = story.id("id");
  const title = story.text("title");
  const language = readLanguage(story, problems);
  const synopsis = story.text("synopsis");
  const cast = readCast(story, problems);
  const flags = readFlags(story, problems);
  const meters = readMeters(story, problems);
  const openingBeat = story.id("opens_with");
  const beats = readBeats(story, problems);

  if (problems.hasErrors) return undefined;
  if (id === undefined || title === undefined || language === undefined) return undefined;
  if (synopsis === undefined || openingBeat === undefined) return undefined;
  return { id, title, language, synopsis, cast, flags, meters, openingBeat, beats };
}

function readFormat(story: Fields, problems: ProblemList): void {
  const format = story.required("format", "the number 1");
  if (format === undefined || format === 1) return;
  problems.error(
    "unsupported-format",
    story.at("format"),
    `This version reads format 1, but the draft says ${JSON.stringify(format)}.`,
  );
}

function readLanguage(story: Fields, problems: ProblemList): string | undefined {
  const takes = "a language code like `en`";
  const language = story.text("language", takes);
  if (language === undefined || LANGUAGE_CODE.test(language)) return language;
  problems.error(
    "wrong-type",
    story.at("language"),
    `\`language\` takes ${takes}, but this is ${quoted(language)}.`,
  );
  return undefined;
}

function readCast(story: Fields, problems: ProblemList): Role[] {
  const drafts = story.mapping("cast", "a mapping of roles") ?? {};
  const cast: Role[] = [];
  for (const [id, draft] of Object.entries(drafts)) {
    const role = readRole(id, draft, story.at(`cast.${id}`), cast, problems);
    if (role !== undefined) cast.push(role);
  }
  if (story.has("cast") && Object.keys(drafts).length === 0) {
    problems.error("missing", story.at("cast"), "The cast has no roles.");
  }
  return cast;
}

function readRole(
  id: string,
  draft: unknown,
  at: string,
  castSoFar: readonly Role[],
  problems: ProblemList,
): Role | undefined {
  if (!isId(id)) reportBadId(id, at, problems);
  const role = Fields.of(draft, at, ROLE, problems);
  if (role === undefined) return undefined;

  const name = role.text("name");
  const voiceDescription = readVoiceDescription(role, problems);
  const isNarrator = role.optionalYesOrNo("narrates") ?? false;
  const narratorSoFar = castSoFar.find((other) => other.isNarrator);
  if (isNarrator && narratorSoFar !== undefined) {
    problems.error(
      "several-narrators",
      role.at("narrates"),
      `The story already has a narrator, ${quoted(narratorSoFar.id)}.`,
    );
  }
  if (name === undefined || voiceDescription === undefined) return undefined;
  return { id, name, voiceDescription, isNarrator };
}

function readVoiceDescription(role: Fields, problems: ProblemList): string | undefined {
  const description = role.text("voice", "a description of how the role sounds");
  if (description === undefined) return undefined;
  const isLongEnough = description.length >= SHORTEST_VOICE_DESCRIPTION;
  if (isLongEnough && description.length <= LONGEST_VOICE_DESCRIPTION) return description;
  problems.error(
    "voice-description-length",
    role.at("voice"),
    `The voice description is ${description.length} characters long. A voice is designed from ${SHORTEST_VOICE_DESCRIPTION} to ${LONGEST_VOICE_DESCRIPTION} characters.`,
    "Say how the role sounds: age, accent, pace and temper.",
  );
  return undefined;
}

function readFlags(story: Fields, problems: ProblemList): Flag[] {
  const drafts = story.optionalMapping("flags", "a mapping of flags") ?? {};
  const labels = Fields.of(
    drafts,
    story.at("flags"),
    { called: "The flags", keys: Object.keys(drafts) },
    problems,
  );
  const flags: Flag[] = [];
  for (const id of Object.keys(drafts)) {
    if (!isId(id)) reportBadId(id, story.at(`flags.${id}`), problems);
    const label = labels?.text(id, "text that says what the flag remembers");
    if (label !== undefined) flags.push({ id, label });
  }
  return flags;
}

function readMeters(story: Fields, problems: ProblemList): Meter[] {
  const drafts = story.optionalMapping("meters", "a mapping of meters") ?? {};
  const meters: Meter[] = [];
  for (const [id, draft] of Object.entries(drafts)) {
    const meter = readMeter(id, draft, story.at(`meters.${id}`), problems);
    if (meter !== undefined) meters.push(meter);
  }
  return meters;
}

function readMeter(
  id: string,
  draft: unknown,
  at: string,
  problems: ProblemList,
): Meter | undefined {
  if (!isId(id)) reportBadId(id, at, problems);
  const meter = Fields.of(draft, at, METER, problems);
  if (meter === undefined) return undefined;

  const label = meter.text("label");
  const startsAt = meter.wholeNumber("starts_at");
  const min = meter.wholeNumber("min");
  const max = meter.wholeNumber("max");
  if (label === undefined || startsAt === undefined || min === undefined || max === undefined) {
    return undefined;
  }
  if (min >= max) {
    problems.error(
      "meter-bounds",
      meter.at("min"),
      `The meter ${quoted(id)} has a \`min\` of ${min}, which is not below its \`max\` of ${max}.`,
    );
    return undefined;
  }
  if (startsAt < min || startsAt > max) {
    problems.error(
      "meter-bounds",
      meter.at("starts_at"),
      `The meter ${quoted(id)} starts at ${startsAt}, outside its bounds of ${min} to ${max}.`,
    );
    return undefined;
  }
  return { id, label, startsAt, min, max };
}

function readBeats(story: Fields, problems: ProblemList): Beat[] {
  const drafts = story.mapping("beats", "a mapping of beats") ?? {};
  const beats: Beat[] = [];
  for (const [id, draft] of Object.entries(drafts)) {
    const beat = readBeat(id, draft, story.at(`beats.${id}`), problems);
    if (beat !== undefined) beats.push(beat);
  }
  if (story.has("beats") && Object.keys(drafts).length === 0) {
    problems.error("missing", story.at("beats"), "The story has no beats.");
  }
  return beats;
}

function readBeat(id: string, draft: unknown, at: string, problems: ProblemList): Beat | undefined {
  if (!isId(id)) reportBadId(id, at, problems);
  const beat = Fields.of(draft, at, BEAT, problems);
  if (beat === undefined) return undefined;

  const lineDrafts = beat.optionalList("lines", "a list of lines") ?? [];
  const lines = readLines(lineDrafts, beat, problems);
  const wayOut = readTheOneWayOut(id, beat, at, problems);
  if (wayOut === undefined) return undefined;
  if (lineDrafts.length === 0 && wayOut !== "routes") {
    problems.error(
      "silent-beat",
      beat.at("lines"),
      `The beat ${quoted(id)} has no lines.`,
      "Only a beat that ends in `routes` goes without lines.",
    );
  }
  const exit = readExit(wayOut, beat, problems);
  return exit === undefined ? undefined : { id, lines, exit };
}

function readTheOneWayOut(
  id: string,
  beat: Fields,
  at: string,
  problems: ProblemList,
): WayOut | undefined {
  const waysOut = WAYS_OUT.filter((wayOut) => beat.has(wayOut));
  const [only] = waysOut;
  if (only === undefined) {
    problems.error(
      "no-way-out",
      at,
      `The beat ${quoted(id)} has no way out.`,
      "Give it one of `decision`, `goes_to`, `routes` or `ending`.",
    );
    return undefined;
  }
  if (waysOut.length > 1) {
    problems.error(
      "several-ways-out",
      at,
      `The beat ${quoted(id)} has several ways out: ${listedWithAnd(waysOut)}.`,
      "Keep one of them.",
    );
    return undefined;
  }
  return only;
}

function readLines(drafts: readonly unknown[], beat: Fields, problems: ProblemList): Line[] {
  const lines: Line[] = [];
  drafts.forEach((draft, index) => {
    const line = readLine(draft, beat.at(`lines[${index}]`), problems);
    if (line !== undefined) lines.push(line);
  });
  return lines;
}

function readLine(draft: unknown, at: string, problems: ProblemList): Line | undefined {
  const line = Fields.of(draft, at, LINE, problems);
  if (line === undefined) return undefined;

  const role = line.id("role");
  const text = readSpokenText(line, problems);
  const delivery = line.optionalText("delivery");
  const condition = line.has("when")
    ? readCondition(line.value("when"), line.at("when"), problems)
    : undefined;
  if (role === undefined || text === undefined) return undefined;
  return {
    role,
    text,
    ...(delivery === undefined ? {} : { delivery }),
    ...(condition === undefined ? {} : { condition }),
  };
}

function readSpokenText(line: Fields, problems: ProblemList): string | undefined {
  const text = line.text("text");
  const direction = text?.match(DIRECTION_IN_BRACKETS)?.[0];
  if (direction === undefined) return text;
  problems.error(
    "direction-in-text",
    line.at("text"),
    `The text holds a direction in brackets: ${quoted(direction)}.`,
    "A voice would act on it or read it aloud. Move it to the line's `delivery`, without the brackets.",
  );
  return undefined;
}

function readExit(wayOut: WayOut, beat: Fields, problems: ProblemList): Exit | undefined {
  switch (wayOut) {
    case "goes_to": {
      const goesTo = beat.id("goes_to");
      return goesTo === undefined ? undefined : { kind: "continuation", goesTo };
    }
    case "ending": {
      const title = Fields.of(beat.value("ending"), beat.at("ending"), ENDING, problems)?.text(
        "title",
      );
      return title === undefined ? undefined : { kind: "ending", ending: { title } };
    }
    case "decision": {
      const decision = readDecision(beat.value("decision"), beat.at("decision"), problems);
      return decision === undefined ? undefined : { kind: "decision", decision };
    }
    case "routes":
      return readRoutes(beat, problems);
  }
}

function readDecision(draft: unknown, at: string, problems: ProblemList): Decision | undefined {
  const decision = Fields.of(draft, at, DECISION, problems);
  if (decision === undefined) return undefined;

  const drafts = decision.list("options", "a list of options");
  if (drafts === undefined) return undefined;
  if (drafts.length === 0) {
    problems.error("no-options", decision.at("options"), "This decision offers no options.");
    return undefined;
  }
  const options = readOptions(drafts, decision, problems);
  const timer = readTimer(decision, options, problems);
  if (options === undefined || timer === "incomplete") return undefined;
  return timer === undefined ? { options } : { options, timer };
}

function readOptions(
  drafts: readonly unknown[],
  decision: Fields,
  problems: ProblemList,
): Option[] | undefined {
  const options: Option[] = [];
  drafts.forEach((draft, index) => {
    const at = decision.at(`options[${index}]`);
    const option = readOption(draft, at, problems);
    if (option === undefined) return;
    if (options.some((other) => other.id === option.id)) {
      problems.error(
        "duplicate-option",
        `${at}.id`,
        `This decision already has an option ${quoted(option.id)}.`,
      );
      return;
    }
    options.push(option);
  });
  if (options.length < drafts.length) return undefined;
  if (options.every((option) => option.requirement !== undefined)) {
    problems.error(
      "every-option-locked",
      decision.at("options"),
      "Every option of this decision has a requirement, so a player could be left with nothing to pick.",
      "Leave at least one option without `requires`.",
    );
    return undefined;
  }
  return options;
}

function readOption(draft: unknown, at: string, problems: ProblemList): Option | undefined {
  const option = Fields.of(draft, at, OPTION, problems);
  if (option === undefined) return undefined;

  const id = option.id("id");
  const label = option.text("label");
  const hasRequirement = option.has("requires");
  const requirement = hasRequirement
    ? readCondition(option.value("requires"), option.at("requires"), problems)
    : undefined;
  const effects = readEffects(option, problems);
  const goesTo = option.id("goes_to");
  if (id === undefined || label === undefined || goesTo === undefined) return undefined;
  if (effects === undefined || (hasRequirement && requirement === undefined)) return undefined;
  return { id, label, effects, goesTo, ...(requirement === undefined ? {} : { requirement }) };
}

function readTimer(
  decision: Fields,
  options: readonly Option[] | undefined,
  problems: ProblemList,
): Timer | "incomplete" | undefined {
  const parts = ["seconds", "on_timeout"].filter((part) => decision.has(part));
  const [onlyPart] = parts;
  if (onlyPart === undefined) return undefined;
  if (parts.length === 1) {
    problems.error(
      "timer-incomplete",
      decision.path,
      `A timed decision takes both \`seconds\` and \`on_timeout\`, but this one has only ${quoted(onlyPart)}.`,
    );
    return "incomplete";
  }
  const seconds = decision.wholeNumberAboveZero("seconds");
  const timeoutOption = decision.id("on_timeout");
  if (seconds === undefined || timeoutOption === undefined) return "incomplete";
  const canLock = options?.find((option) => option.id === timeoutOption)?.requirement !== undefined;
  if (canLock) {
    problems.error(
      "timeout-option-can-lock",
      decision.at("on_timeout"),
      `The option picked on timeout, ${quoted(timeoutOption)}, has a requirement, so it could be locked when time runs out.`,
      "Pick an option without `requires`.",
    );
    return "incomplete";
  }
  return { seconds, timeoutOption };
}

function readRoutes(beat: Fields, problems: ProblemList): Exit | undefined {
  const drafts = beat.list("routes", "a list of routes");
  if (drafts === undefined) return undefined;
  if (drafts.length === 0) {
    problems.error("missing", beat.at("routes"), "The beat has no routes.");
    return undefined;
  }
  const routes: Route[] = [];
  let otherwise: string | undefined;
  let isComplete = true;
  drafts.forEach((draft, index) => {
    const at = beat.at(`routes[${index}]`);
    const route = Fields.of(draft, at, ROUTE, problems);
    const goesTo = route?.id("goes_to");
    if (route === undefined || goesTo === undefined) {
      isComplete = false;
      return;
    }
    const isLast = index === drafts.length - 1;
    if (isLast && route.has("when")) {
      problems.error(
        "last-route-conditional",
        at,
        "The last route has a condition, so the beat has no way out when no condition holds.",
        "End the routes with one that has only `goes_to`.",
      );
    } else if (isLast) {
      otherwise = goesTo;
    } else if (!route.has("when")) {
      problems.error(
        "route-after-the-last",
        at,
        "This route has no condition, so the routes after it are never taken.",
        "Only the last route goes without `when`.",
      );
    } else {
      const condition = readCondition(route.value("when"), route.at("when"), problems);
      if (condition === undefined) isComplete = false;
      else routes.push({ condition, goesTo });
    }
  });
  if (!isComplete || otherwise === undefined) return undefined;
  return { kind: "routes", routes, otherwise };
}

function readCondition(draft: unknown, at: string, problems: ProblemList): Condition | undefined {
  const condition = isMapping(draft) ? conditionIn(draft, at, problems) : "unknown";
  if (condition !== "unknown") return condition;
  problems.error(
    "bad-condition",
    at,
    "This is not a condition the format knows.",
    "A condition is one of `flag`, `meter` with `at_least` or `at_most`, `not`, `all` or `any`.",
  );
  return undefined;
}

function conditionIn(
  draft: Record<string, unknown>,
  at: string,
  problems: ProblemList,
): Condition | "unknown" | undefined {
  const keys = Object.keys(draft);
  const [onlyKey] = keys;
  if (keys.length === 2 && typeof draft.meter === "string") {
    if (isWholeNumber(draft.at_least)) {
      return { kind: "meter-at-least", meter: draft.meter, level: draft.at_least };
    }
    if (isWholeNumber(draft.at_most)) {
      return { kind: "meter-at-most", meter: draft.meter, level: draft.at_most };
    }
    return "unknown";
  }
  if (keys.length !== 1 || onlyKey === undefined) return "unknown";
  if (onlyKey === "flag" && typeof draft.flag === "string") {
    return { kind: "flag-is-set", flag: draft.flag };
  }
  if (onlyKey === "not") {
    const condition = readCondition(draft.not, `${at}.not`, problems);
    return condition === undefined ? undefined : { kind: "not", condition };
  }
  if (onlyKey === "all" || onlyKey === "any") {
    const drafts = draft[onlyKey];
    if (!Array.isArray(drafts) || drafts.length === 0) return "unknown";
    const conditions = drafts.map((inner, index) =>
      readCondition(inner, `${at}.${onlyKey}[${index}]`, problems),
    );
    const read = conditions.filter((condition) => condition !== undefined);
    return read.length < conditions.length ? undefined : { kind: onlyKey, conditions: read };
  }
  return "unknown";
}

function readEffects(option: Fields, problems: ProblemList): Effect[] | undefined {
  const drafts = option.optionalList("effects", "a list of effects");
  if (drafts === undefined) return undefined;
  const effects: Effect[] = [];
  drafts.forEach((draft, index) => {
    const effect = isMapping(draft) ? effectIn(draft) : undefined;
    if (effect !== undefined) {
      effects.push(effect);
      return;
    }
    problems.error(
      "bad-effect",
      option.at(`effects[${index}]`),
      "This is not an effect the format knows.",
      "An effect is one of `set`, `clear`, `raise` with `by`, or `lower` with `by`.",
    );
  });
  return effects.length < drafts.length ? undefined : effects;
}

function effectIn(draft: Record<string, unknown>): Effect | undefined {
  const keys = Object.keys(draft);
  if (keys.length === 1 && typeof draft.set === "string") {
    return { kind: "set-flag", flag: draft.set };
  }
  if (keys.length === 1 && typeof draft.clear === "string") {
    return { kind: "clear-flag", flag: draft.clear };
  }
  if (keys.length !== 2 || !isWholeNumber(draft.by) || draft.by <= 0) return undefined;
  if (typeof draft.raise === "string") {
    return { kind: "raise-meter", meter: draft.raise, by: draft.by };
  }
  if (typeof draft.lower === "string") {
    return { kind: "lower-meter", meter: draft.lower, by: draft.by };
  }
  return undefined;
}

function isWholeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}
