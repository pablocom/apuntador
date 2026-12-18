import {
  type Consequence,
  type Moment,
  Playthrough,
  type SaidLine,
  type Story,
} from "@apuntador/domain";
import { h, type Leave } from "./dom.ts";
import { showEnding } from "./ending_screen.ts";
import { explained } from "./problems_explained.ts";
import * as stage from "./stage_api.ts";
import { Voicing } from "./voicing.ts";

const TONES_FOR_VOICES = 4;

type DecisionToMake = Extract<Moment["leadsTo"], { kind: "decision" }>;

export function showPlay(root: HTMLElement, storyId: string): Leave {
  let play: Play | undefined;
  let hasLeft = false;
  root.replaceChildren(h("p", { class: "waiting" }, "Raising the curtain…"));

  Promise.all([stage.story(storyId), stage.casting(storyId)]).then(
    ([story, casting]) => {
      if (hasLeft) return;
      const isHeard = (role: { isCast: boolean }) => casting.isVoicingAvailable && role.isCast;
      const rolesWithAVoice = new Set(casting.roles.filter(isHeard).map((role) => role.role));
      play = new Play(root, story, rolesWithAVoice);
    },
    (failure) => hasLeft || root.replaceChildren(h("p", { class: "problem" }, explained(failure))),
  );
  return () => {
    hasLeft = true;
    play?.leave();
  };
}

class Play {
  readonly #root: HTMLElement;
  readonly #story: Story;
  readonly #voicing: Voicing;
  readonly #script = h("ol", { class: "script" });
  readonly #notice = h("p", { class: "problem", role: "status" });
  readonly #decision = h("section", {
    class: "decision",
    tabindex: "-1",
    "aria-label": "Your decision",
  });
  readonly #skip: HTMLButtonElement;
  #playthrough: Playthrough;
  #countdown: ReturnType<typeof setInterval> | undefined;
  #hasLeft = false;

  constructor(root: HTMLElement, story: Story, rolesWithAVoice: ReadonlySet<string>) {
    this.#root = root;
    this.#story = story;
    this.#playthrough = Playthrough.start(story);
    this.#voicing = new Voicing(story.id, rolesWithAVoice, (failure) => this.#goOnAsText(failure));
    this.#skip = h(
      "button",
      { class: "quiet-button", type: "button", onClick: () => this.#voicing.skipTheLine() },
      "Skip line",
    );
    this.#script.setAttribute("aria-live", rolesWithAVoice.size === 0 ? "polite" : "off");
    document.body.classList.add("is-playing");
    root.replaceChildren(this.#bar(), this.#notice, this.#script, this.#decision);
    void this.#perform(this.#playthrough.moment);
  }

  leave(): void {
    this.#hasLeft = true;
    clearInterval(this.#countdown);
    this.#voicing.skipTheLine();
    document.body.classList.remove("is-playing");
  }

  #bar(): HTMLElement {
    return h(
      "header",
      { class: "play-bar" },
      h("span", { class: "play-bar-title" }, this.#story.title),
      h(
        "span",
        { class: "play-bar-actions" },
        this.#skip,
        h("a", { href: `#/stories/${this.#story.id}` }, "Leave"),
      ),
    );
  }

  async #perform(moment: Moment): Promise<void> {
    this.#voicing.prepare(moment.lines);
    this.#skip.disabled = false;
    for (const line of moment.lines) {
      this.#light(this.#written(line));
      await this.#voicing.say(line);
      if (this.#hasLeft) return;
    }
    this.#skip.disabled = true;

    if (moment.leadsTo.kind === "decision") this.#offer(moment.leadsTo);
    else this.#end();
  }

  #written(line: SaidLine): HTMLElement {
    const role = this.#story.role(line.role);
    const isNarrated = role === undefined || role.isNarrator;
    const delivery =
      line.delivery === undefined ? [] : [h("em", { class: "line-delivery" }, line.delivery)];
    const written = h(
      "li",
      { class: "line", "data-tone": isNarrated ? "narrator" : this.#toneOf(line.role) },
      h("span", { class: "line-speaker" }, isNarrated ? "" : role.name),
      h("span", { class: "line-words" }, ...delivery, h("span", { class: "line-text" }, line.text)),
    );
    this.#script.append(written);
    return written;
  }

  #toneOf(roleId: string): string {
    const voices = this.#story.cast.filter((role) => !role.isNarrator).map((role) => role.id);
    return String((voices.indexOf(roleId) % TONES_FOR_VOICES) + 1);
  }

  #note(kind: "line-picked" | "line-consequence", words: string): void {
    const noted = h(
      "li",
      { class: `line ${kind}` },
      h("span", { class: "line-speaker" }),
      h("span", { class: "line-words" }, words),
    );
    this.#script.append(noted);
    this.#light(noted);
  }

  #light(line: HTMLElement): void {
    this.#script.querySelector(".is-lit")?.classList.remove("is-lit");
    line.classList.add("is-lit");
    const calmly = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    line.scrollIntoView({ block: "center", behavior: calmly ? "auto" : "smooth" });
  }

  #offer(decision: DecisionToMake): void {
    const options = decision.options.map((option) =>
      h(
        "li",
        {},
        h(
          "button",
          {
            class: "option",
            type: "button",
            disabled: option.isLocked,
            onClick: () => this.#pick(option.id, option.label),
          },
          option.label,
          ...(option.isLocked
            ? [h("span", { class: "option-locked" }, "Locked on this playthrough")]
            : []),
        ),
      ),
    );
    this.#decision.replaceChildren(
      ...this.#countingDown(decision),
      h("ul", { class: "options" }, ...options),
    );
    this.#decision.scrollIntoView({ block: "nearest" });
    this.#decision.focus({ preventScroll: true });
  }

  #countingDown(decision: DecisionToMake): HTMLElement[] {
    const { timer } = decision;
    if (timer === undefined) return [];

    let secondsLeft = timer.seconds;
    const left = h("span", { class: "countdown-left" }, `${secondsLeft} s`);
    const whenItRunsOut = decision.options.find((option) => option.id === timer.timeoutOption);
    this.#countdown = setInterval(() => {
      secondsLeft -= 1;
      left.textContent = `${secondsLeft} s`;
      if (secondsLeft <= 0)
        this.#pick(timer.timeoutOption, whenItRunsOut?.label ?? timer.timeoutOption);
    }, 1000);
    return [
      h(
        "div",
        { class: "countdown", style: `--seconds: ${timer.seconds}s` },
        h("span", { class: "countdown-lamp" }),
        left,
      ),
    ];
  }

  #pick(optionId: string, label: string): void {
    const picking = this.#playthrough.pick(optionId);
    if (picking.kind === "refused") return;

    clearInterval(this.#countdown);
    this.#decision.replaceChildren();
    this.#playthrough = picking.playthrough;
    this.#note("line-picked", label);
    for (const consequence of this.#playthrough.consequences)
      this.#note("line-consequence", told(consequence));
    void this.#perform(this.#playthrough.moment);
  }

  #end(): void {
    document.body.classList.remove("is-playing");
    showEnding(this.#root, this.#playthrough);
  }

  #goOnAsText(failure: unknown): void {
    this.#notice.textContent = `${explained(failure)} The story goes on as text.`;
  }
}

function told(consequence: Consequence): string {
  switch (consequence.kind) {
    case "flag-set":
      return consequence.flag.label;
    case "flag-cleared":
      return `No longer: ${consequence.flag.label}`;
    case "meter-moved":
      return `${consequence.meter.label} ${consequence.from} to ${consequence.to}`;
  }
}
