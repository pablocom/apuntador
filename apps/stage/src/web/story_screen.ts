import type { RoleToCast } from "@apuntador/application";
import type { Story } from "@apuntador/domain";
import { h, type Leave } from "./dom.ts";
import { explained } from "./problems_explained.ts";
import * as stage from "./stage_api.ts";

export function showStory(root: HTMLElement, storyId: string): Leave {
  let hasLeft = false;
  root.replaceChildren(h("p", { class: "waiting" }, "Opening the story…"));

  stage.story(storyId).then(
    (story) =>
      hasLeft ||
      root.replaceChildren(backToTheLibrary(), titlePage(story), new CastList(storyId).element),
    (failure) =>
      hasLeft ||
      root.replaceChildren(backToTheLibrary(), h("p", { class: "problem" }, explained(failure))),
  );
  return () => {
    hasLeft = true;
  };
}

function backToTheLibrary(): HTMLElement {
  return h("a", { class: "wordmark", href: "#/" }, "All stories");
}

function titlePage(story: Story): HTMLElement {
  return h(
    "header",
    { class: "title-page" },
    h("h1", { class: "story-title" }, story.title),
    h("p", { class: "story-synopsis" }, story.synopsis),
    h("a", { class: "begin", href: `#/stories/${story.id}/play` }, "Begin"),
  );
}

class CastList {
  readonly element = h("section", { class: "cast" });
  readonly #storyId: string;

  constructor(storyId: string) {
    this.#storyId = storyId;
    void this.#show();
  }

  async #show(): Promise<void> {
    try {
      const casting = await stage.casting(this.#storyId);
      this.element.replaceChildren(
        h("h2", { class: "cast-heading" }, "Cast"),
        h("p", { class: "voicing-note" }, howItWillSound(casting)),
        ...casting.roles.map((role) => this.#row(role, casting.isVoicingAvailable)),
      );
    } catch (failure) {
      this.element.replaceChildren(h("p", { class: "problem" }, explained(failure)));
    }
  }

  #row(role: RoleToCast, isVoicingAvailable: boolean): HTMLElement {
    const takes = h("div", { class: "role-takes" });
    const audition = h(
      "button",
      {
        class: "quiet-button",
        type: "button",
        onClick: () => void this.#audition(role, audition, takes),
      },
      role.isCast ? "Audition again" : "Audition voices",
    );
    return h(
      "article",
      { class: "role" },
      h("h3", { class: "role-name" }, role.name),
      h(
        "div",
        { class: "role-part" },
        h("p", { class: "role-voice" }, role.voiceDescription),
        h(
          "p",
          { class: `role-state ${role.isCast ? "is-cast" : ""}` },
          role.isCast ? "Has a voice" : "No voice yet",
        ),
        ...(isVoicingAvailable
          ? [h("div", { class: "role-actions" }, audition, this.#ownVoice(role)), takes]
          : []),
      ),
    );
  }

  async #audition(
    role: RoleToCast,
    audition: HTMLButtonElement,
    takes: HTMLElement,
  ): Promise<void> {
    audition.disabled = true;
    audition.textContent = "Auditioning…";
    try {
      const heard = await stage.audition(this.#storyId, role.role);
      takes.replaceChildren(...heard.map((take, index) => this.#take(role, take, index + 1)));
    } catch (failure) {
      takes.replaceChildren(h("p", { class: "problem" }, explained(failure)));
    }
    audition.disabled = false;
    audition.textContent = "Audition again";
  }

  #take(role: RoleToCast, take: stage.TakeToHear, number: number): HTMLElement {
    return h(
      "div",
      { class: "take" },
      h("span", { class: "take-name" }, `Take ${number}`),
      h("audio", { class: "take-sample", controls: true, src: take.sample, preload: "auto" }),
      h(
        "button",
        {
          class: "quiet-button",
          type: "button",
          onClick: () => void this.#cast(role, { take: take.id }),
        },
        `Cast take ${number}`,
      ),
    );
  }

  #ownVoice(role: RoleToCast): HTMLElement {
    const voiceId = h("input", {
      class: "own-voice-id",
      type: "text",
      name: `voice-for-${role.role}`,
      "aria-label": `ElevenLabs voice id for ${role.name}`,
      placeholder: "ElevenLabs voice id",
    });
    return h(
      "details",
      { class: "own-voice" },
      h("summary", {}, "Use a voice you already have"),
      voiceId,
      h(
        "button",
        {
          class: "quiet-button",
          type: "button",
          onClick: () =>
            void (voiceId.value.trim() !== "" && this.#cast(role, { voice: voiceId.value.trim() })),
        },
        "Cast this voice",
      ),
    );
  }

  async #cast(role: RoleToCast, voice: { take: string } | { voice: string }): Promise<void> {
    try {
      await stage.cast(this.#storyId, role.role, voice);
      await this.#show();
    } catch (failure) {
      this.element.append(h("p", { class: "problem" }, explained(failure)));
    }
  }
}

function howItWillSound(casting: stage.Casting): string {
  if (!casting.isVoicingAvailable) {
    return "No ElevenLabs API key is set, so the story plays as text. To hear it, put your key in .env and start the stage again.";
  }
  const withoutAVoice = casting.roles.filter((role) => !role.isCast).length;
  if (withoutAVoice === 0) return "Every role has a voice. The story plays aloud.";
  if (withoutAVoice === casting.roles.length) {
    return "No role has a voice yet, so the story plays as text. Audition each role and cast the take you like.";
  }
  return `${withoutAVoice} of ${casting.roles.length} roles have no voice yet. Their lines play as text.`;
}
