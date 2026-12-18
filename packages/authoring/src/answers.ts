import type { StoryListing } from "@apuntador/application";
import {
  type Consequence,
  isError,
  type MappedBeat,
  mapOf,
  type Moment,
  type Problem,
  type Reading,
  type Refusal,
  type SaidLine,
  type Step,
  type Story,
  shortestWaysToEndings,
  spokenCharactersOf,
  type Way,
  type WayToAnEnding,
  walk,
} from "@apuntador/domain";

export function listingOf(stories: readonly StoryListing[]): string {
  if (stories.length === 0) {
    return "The library holds no stories yet. Call story_format, then write one to stories/<id>.yaml.";
  }
  return [
    `The library holds ${counted(stories.length, "story", "stories")}.`,
    "",
    ...stories.map(listed),
  ].join("\n");
}

function listed(story: StoryListing): string {
  if (story.kind === "playable") {
    return `- ${story.id}: "${story.title}" (${story.language}). ${story.synopsis}`;
  }
  const errors = counted(story.errors, "error");
  return `- ${story.id}: doesn't read as a story yet, with ${errors}. Call story_check to see them.`;
}

export function checkOf(reading: Reading): string {
  if (reading.kind === "unreadable") return errorsOf(reading.problems);
  const { story, warnings } = reading;
  const waysToEndings = shortestWaysToEndings(story);
  const size = [
    counted(story.beats.length, "beat"),
    `${counted(waysToEndings.length, "ending")} and ${spokenCharactersOf(story)} spoken characters in all`,
  ].join(", ");
  return [
    `"${story.title}" reads as a story: ${size}.`,
    "",
    "The shortest way to each ending:",
    ...waysToEndings.map(wayTold),
    "",
    warningsOf(warnings),
  ].join("\n");
}

export function errorsCountedIn(problems: readonly Problem[]): string {
  return counted(problems.filter(isError).length, "error");
}

function errorsOf(problems: readonly Problem[]): string {
  return [
    `This doesn't read as a story yet. It has ${errorsCountedIn(problems)}:`,
    ...problems.filter(isError).map(problemTold),
    "",
    "Fix them and call story_check again. The reader stops at the first kind of error it meets, so others may follow.",
  ].join("\n");
}

function warningsOf(warnings: readonly Problem[]): string {
  if (warnings.length === 0) return "No warnings.";
  return [
    `${counted(warnings.length, "warning")}. The story plays, but a warning usually marks a slip:`,
    ...warnings.map(problemTold),
  ].join("\n");
}

function problemTold(problem: Problem): string {
  const where = problem.at === "" ? "" : `${problem.at}: `;
  const whatToDo = problem.hint === undefined ? "" : ` ${problem.hint}`;
  return `- ${where}${problem.message}${whatToDo}`;
}

function wayTold(way: WayToAnEnding): string {
  const picks = way.picks.length === 0 ? "no picks" : way.picks.join(" → ");
  return `- ${way.title} (${way.beat}): ${picks}, ${way.spokenCharacters} spoken characters`;
}

export function mapDrawnOf(story: Story): string {
  const map = mapOf(story);
  const waysOutOf = (beat: MappedBeat) => map.ways.filter((way) => way.from === beat.id);
  return [
    `"${story.title}" opens with ${map.openingBeat}.`,
    "",
    ...map.beats.map((beat) => beatDrawn(beat, waysOutOf(beat))),
  ].join("\n");
}

function beatDrawn(beat: MappedBeat, waysOut: readonly Way[]): string {
  const head = `${beat.id} (${counted(beat.lines, "line")})`;
  switch (beat.endsIn) {
    case "ending":
      return `${head}, the ending "${beat.ending}"`;
    case "continuation":
      return `${head} → ${waysOut[0]?.to}`;
    case "decision":
      return [`${head}, a decision:`, ...waysOut.map(optionDrawn)].join("\n");
    case "routes":
      return [`${head}, routes:`, ...waysOut.map(routeDrawn)].join("\n");
  }
}

function optionDrawn(way: Way): string {
  const whenUnlocked = way.isConditional ? ", once its requirement holds" : "";
  return `  ${way.option?.id} "${way.option?.label}" → ${way.to}${whenUnlocked}`;
}

function routeDrawn(way: Way): string {
  return `  → ${way.to}, ${way.isConditional ? "when its condition holds" : "otherwise"}`;
}

export function walkToldOf(story: Story, picks: readonly string[]): string {
  const walked = walk(story, picks);
  const steps = walked.steps.map((step) => stepTold(step, story));
  const stop =
    walked.refused === undefined ? [] : [stopTold(walked.refused.option, walked.refused.refusal)];
  return [`Walking "${story.title}": ${picks.join(" → ")}`, ...steps, ...stop].join("\n\n");
}

function stepTold(step: Step, story: Story): string {
  const changes = step.consequences.map(consequenceTold);
  return [
    step.picked === undefined ? "At the start:" : `After ${step.picked}:`,
    ...(changes.length === 0 ? [] : [`  Changed: ${changes.join(" ")}`]),
    ...step.moment.lines.map((line) => `  ${lineTold(line, story)}`),
    ...whatTheMomentLeadsTo(step.moment),
  ].join("\n");
}

function consequenceTold(consequence: Consequence): string {
  switch (consequence.kind) {
    case "flag-set":
      return consequence.flag.label;
    case "flag-cleared":
      return `No longer: ${consequence.flag.label}`;
    case "meter-moved":
      return `${consequence.meter.label} ${consequence.from} → ${consequence.to}.`;
  }
}

function lineTold(line: SaidLine, story: Story): string {
  const speaker = story.role(line.role)?.name ?? line.role;
  const delivery = line.delivery === undefined ? "" : ` [${line.delivery}]`;
  return `${speaker}${delivery}: ${line.text}`;
}

function whatTheMomentLeadsTo(moment: Moment): readonly string[] {
  const { leadsTo } = moment;
  if (leadsTo.kind === "ending") return [`  Ending at ${leadsTo.beat}: ${leadsTo.title}`];
  const timer =
    leadsTo.timer === undefined
      ? ""
      : `, ${leadsTo.timer.seconds} seconds and then ${leadsTo.timer.timeoutOption}`;
  return [
    `  Decision at ${leadsTo.beat}${timer}:`,
    ...leadsTo.options.map(
      (option) => `    ${option.id} "${option.label}"${option.isLocked ? " (locked)" : ""}`,
    ),
  ];
}

function stopTold(option: string, refusal: Refusal): string {
  switch (refusal.reason) {
    case "locked":
      return `The walk stops here: ${option} is locked, because its requirement doesn't hold on this path.`;
    case "not-offered":
      return `The walk stops here: this decision has no option ${option}. It offers ${listedWithAnd(refusal.offered)}.`;
    case "the-story-has-ended":
      return `The walk stops here: the story had already ended when ${option} was picked.`;
  }
}

function listedWithAnd(items: readonly string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function counted(count: number, one: string, several = `${one}s`): string {
  return `${count} ${count === 1 ? one : several}`;
}
