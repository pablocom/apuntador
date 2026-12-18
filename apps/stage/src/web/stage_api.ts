import type { RoleToCast, StoryListing, VoicesFailure } from "@apuntador/application";
import { readStory, type SaidLine, type Story } from "@apuntador/domain";

export type Casting = {
  readonly isVoicingAvailable: boolean;
  readonly roles: readonly RoleToCast[];
};

export type TakeToHear = { readonly id: string; readonly sample: string };

export class StageProblem extends Error {
  readonly reason: VoicesFailure | undefined;

  constructor(detail: string, reason?: VoicesFailure) {
    super(detail);
    this.name = "StageProblem";
    this.reason = reason;
  }
}

export async function stories(): Promise<readonly StoryListing[]> {
  const answer = await answerTo("/api/stories");
  return ((await answer.json()) as { stories: StoryListing[] }).stories;
}

export async function story(id: string): Promise<Story> {
  const answer = await answerTo(`/api/stories/${id}`);
  const reading = readStory(((await answer.json()) as { draft: unknown }).draft);
  if (reading.kind === "unreadable")
    throw new StageProblem("This story has errors, so it can't be played.");
  return reading.story;
}

export async function casting(storyId: string): Promise<Casting> {
  const answer = await answerTo(`/api/stories/${storyId}/casting`);
  return (await answer.json()) as Casting;
}

export async function audition(storyId: string, role: string): Promise<readonly TakeToHear[]> {
  const answer = await answerTo(`/api/stories/${storyId}/roles/${role}/auditions`, {
    method: "POST",
  });
  return ((await answer.json()) as { takes: TakeToHear[] }).takes;
}

export async function cast(
  storyId: string,
  role: string,
  voice: { take: string } | { voice: string },
): Promise<void> {
  await answerTo(`/api/stories/${storyId}/roles/${role}/voice`, {
    method: "PUT",
    body: JSON.stringify(voice),
  });
}

export async function recording(storyId: string, line: SaidLine): Promise<Blob> {
  const answer = await answerTo(
    `/api/stories/${storyId}/beats/${line.beat}/lines/${line.index}/recording`,
  );
  return answer.blob();
}

async function answerTo(path: string, request?: RequestInit): Promise<Response> {
  const answer = await fetch(path, request);
  if (answer.ok) return answer;
  const problem = (await answer.json().catch(() => ({}))) as {
    detail?: string;
    reason?: VoicesFailure;
  };
  throw new StageProblem(problem.detail ?? `The stage answered ${answer.status}.`, problem.reason);
}
