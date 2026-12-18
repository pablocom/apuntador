import type { Condition } from "../condition.ts";
import {
  type Exploration,
  explore,
  lineKey,
  MOST_MEMORIES_EXPLORED,
  optionKey,
  routeKey,
} from "../exploring.ts";
import type { Beat, Decision, Story } from "../story.ts";
import type { ProblemList } from "./problem_list.ts";
import { listedWithAnd, quoted } from "./wording.ts";

export function checkPlay(story: Story, problems: ProblemList): void {
  if (!story.beats.some((beat) => beat.exit.kind === "ending")) {
    problems.error(
      "no-ending",
      "beats",
      "The story has no ending.",
      "End at least one beat with `ending`.",
    );
    return;
  }
  const exploration = explore(story);
  if (!exploration.isComplete) {
    problems.error(
      "too-many-memories",
      "",
      `A playthrough of this story can be in more than ${MOST_MEMORIES_EXPLORED} different memories, too many to check that each one plays to an ending.`,
      "Narrow the bounds of its meters, or use fewer flags.",
    );
    return;
  }
  for (const beat of story.beats) reportWhatNeverPlays(beat, story, exploration, problems);
  reportWhatChangesNothing(story, problems);
}

function reportWhatNeverPlays(
  beat: Beat,
  story: Story,
  exploration: Exploration,
  problems: ProblemList,
): void {
  const at = `beats.${beat.id}`;
  if (!exploration.beatsReached.has(beat.id)) {
    problems.error(
      "unreachable-beat",
      at,
      `No playthrough reaches the beat ${quoted(beat.id)}.`,
      whyNothingReaches(beat, story),
    );
    return;
  }
  const round = exploration.rounds.find((beats) => beats[0] === beat.id);
  if (round !== undefined) reportRound(round, at, problems);
  if (exploration.trappedBeats.has(beat.id)) {
    problems.error(
      "no-way-to-an-ending",
      at,
      `Once a playthrough is in the beat ${quoted(beat.id)}, it can never reach an ending.`,
      "Give one of its options a way on towards an ending.",
    );
  }
  beat.lines.forEach((line, index) => {
    if (line.condition === undefined || exploration.linesSaid.has(lineKey(beat.id, index))) return;
    problems.error(
      "line-never-said",
      `${at}.lines[${index}].when`,
      "No playthrough says this line.",
      "Its condition never holds when a playthrough gets to this beat.",
    );
  });
  if (beat.exit.kind === "routes") {
    beat.exit.routes.forEach((_route, index) => {
      if (exploration.routesTaken.has(routeKey(beat.id, index))) return;
      problems.error(
        "route-never-taken",
        `${at}.routes[${index}].when`,
        "No playthrough takes this route.",
        "Its condition never holds when a playthrough gets to this beat.",
      );
    });
  }
  if (beat.exit.kind === "decision") {
    beat.exit.decision.options.forEach((option, index) => {
      if (exploration.optionsUnlocked.has(optionKey(beat.id, option.id))) return;
      problems.error(
        "option-never-unlocks",
        `${at}.decision.options[${index}].requires`,
        `No playthrough unlocks the option ${quoted(option.id)}.`,
        "Its requirement never holds when a playthrough gets to this decision.",
      );
    });
  }
}

function reportRound(round: readonly string[], at: string, problems: ProblemList): void {
  const [only] = round;
  const message =
    round.length === 1 && only !== undefined
      ? `The beat ${quoted(only)} goes back to itself without a decision or an ending.`
      : `The beats ${listedWithAnd(round)} go round without a decision or an ending.`;
  problems.error("endless-loop", at, message, "Break the round with a decision or an ending.");
}

function whyNothingReaches(beat: Beat, story: Story): string {
  const waysIn = story.beats.filter((other) => beatsGoneToFrom(other).includes(beat.id));
  if (waysIn.length === 0) {
    return "Nothing goes to it. Point an option, a route or a `goes_to` at it, or remove it.";
  }
  const from = listedWithAnd(waysIn.map((other) => other.id));
  return waysIn.length === 1
    ? `The only way into it is from ${from}, and no playthrough takes it.`
    : `The ways into it are from ${from}, and no playthrough takes them.`;
}

function beatsGoneToFrom(beat: Beat): readonly string[] {
  switch (beat.exit.kind) {
    case "continuation":
      return [beat.exit.goesTo];
    case "routes":
      return [...beat.exit.routes.map((route) => route.goesTo), beat.exit.otherwise];
    case "decision":
      return beat.exit.decision.options.map((option) => option.goesTo);
    case "ending":
      return [];
  }
}

function reportWhatChangesNothing(story: Story, problems: ProblemList): void {
  const lines = story.beats.flatMap((beat) => beat.lines);
  for (const role of story.cast) {
    if (lines.some((line) => line.role === role.id)) continue;
    problems.warning(
      "role-never-speaks",
      `cast.${role.id}`,
      `The role ${quoted(role.id)} has no lines.`,
      "A voice would be cast for nothing. Give it a line, or remove it.",
    );
  }

  const effects = allOptionsOf(story).flatMap((option) => option.effects);
  const conditions = allConditionsOf(story).flatMap(everyConditionIn);
  for (const flag of story.flags) {
    const isSet = effects.some((effect) => effect.kind === "set-flag" && effect.flag === flag.id);
    const isRead = conditions.some(
      (condition) => condition.kind === "flag-is-set" && condition.flag === flag.id,
    );
    if (!isSet) {
      problems.warning(
        "flag-never-set",
        `flags.${flag.id}`,
        `Nothing sets the flag ${quoted(flag.id)}.`,
        "Set it in an option's `effects`, or remove it.",
      );
    }
    if (!isRead) {
      problems.warning(
        "flag-never-read",
        `flags.${flag.id}`,
        `Nothing reads the flag ${quoted(flag.id)}.`,
        "Setting it changes nothing. Read it in a `when` or a `requires`, or remove it.",
      );
    }
  }
  for (const meter of story.meters) {
    const isMoved = effects.some(
      (effect) =>
        (effect.kind === "raise-meter" || effect.kind === "lower-meter") &&
        effect.meter === meter.id,
    );
    const isRead = conditions.some(
      (condition) =>
        (condition.kind === "meter-at-least" || condition.kind === "meter-at-most") &&
        condition.meter === meter.id,
    );
    if (!isMoved) {
      problems.warning(
        "meter-never-moves",
        `meters.${meter.id}`,
        `Nothing moves the meter ${quoted(meter.id)}.`,
        "Raise or lower it in an option's `effects`, or remove it.",
      );
    }
    if (!isRead) {
      problems.warning(
        "meter-never-read",
        `meters.${meter.id}`,
        `Nothing reads the meter ${quoted(meter.id)}.`,
        "Moving it changes nothing. Read it in a `when` or a `requires`, or remove it.",
      );
    }
  }

  for (const beat of story.beats) {
    if (beat.exit.kind !== "decision" || !changesNothing(beat.exit.decision)) continue;
    problems.warning(
      "decision-changes-nothing",
      `beats.${beat.id}.decision`,
      `Whatever is picked in the beat ${quoted(beat.id)}, the story goes on the same.`,
      "Give its options different effects or different beats, so the decision has a consequence.",
    );
  }
}

function changesNothing(decision: Decision): boolean {
  const [first, ...others] = decision.options;
  if (first === undefined || others.length === 0) return false;
  return decision.options.every(
    (option) => option.effects.length === 0 && option.goesTo === first.goesTo,
  );
}

function allOptionsOf(story: Story) {
  return story.beats.flatMap((beat) =>
    beat.exit.kind === "decision" ? beat.exit.decision.options : [],
  );
}

function allConditionsOf(story: Story): Condition[] {
  return story.beats.flatMap((beat) => {
    const ofLines = beat.lines.flatMap((line) => (line.condition ? [line.condition] : []));
    const ofRoutes =
      beat.exit.kind === "routes" ? beat.exit.routes.map((route) => route.condition) : [];
    const ofOptions =
      beat.exit.kind === "decision"
        ? beat.exit.decision.options.flatMap((option) =>
            option.requirement ? [option.requirement] : [],
          )
        : [];
    return [...ofLines, ...ofRoutes, ...ofOptions];
  });
}

function everyConditionIn(condition: Condition): Condition[] {
  switch (condition.kind) {
    case "not":
      return everyConditionIn(condition.condition);
    case "all":
    case "any":
      return condition.conditions.flatMap(everyConditionIn);
    default:
      return [condition];
  }
}
