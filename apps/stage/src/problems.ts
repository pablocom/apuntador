export type ProblemDetails = {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly [extension: string]: unknown;
};

export function problem(details: ProblemDetails): Response {
  return Response.json(details, {
    status: details.status,
    headers: { "content-type": "application/problem+json" },
  });
}

export function storyNotFound(story: string): Response {
  return problem({
    type: "/problems/story-not-found",
    title: "Story not found",
    status: 404,
    detail: `The library holds no story \`${story}\`.`,
  });
}

export function storyUnplayable(story: string): Response {
  return problem({
    type: "/problems/story-unplayable",
    title: "Story has errors",
    status: 409,
    detail: `The story \`${story}\` has errors, so it can't be played. The story_check tool lists them.`,
  });
}

export function roleNotFound(story: string, role: string): Response {
  return problem({
    type: "/problems/role-not-found",
    title: "Role not found",
    status: 404,
    detail: `The story \`${story}\` has no role \`${role}\`.`,
  });
}

export function lineNotFound(story: string, beat: string, line: string): Response {
  return problem({
    type: "/problems/line-not-found",
    title: "Line not found",
    status: 404,
    detail: `The beat \`${beat}\` of \`${story}\` has no line ${line}.`,
  });
}

export function roleNotCast(role: string): Response {
  return problem({
    type: "/problems/role-not-cast",
    title: "Role not cast",
    status: 409,
    detail: `The role \`${role}\` has no voice yet. Cast it, then play the line again.`,
    role,
  });
}

export function voicesFailed(reason: string, detail: string): Response {
  return problem({
    type: "/problems/voices-failed",
    title: "The voices failed",
    status: reason === "no-api-key" ? 503 : 502,
    detail,
    reason,
  });
}

export function noVoiceGiven(): Response {
  return problem({
    type: "/problems/no-voice-given",
    title: "No voice given",
    status: 400,
    detail:
      "Give `take`, a take from an audition, or `voice`, the id of a voice in the ElevenLabs account.",
  });
}

export function notFromThisStage(): Response {
  return problem({
    type: "/problems/not-from-this-stage",
    title: "Not from this stage",
    status: 403,
    detail: "The stage only answers its own pages, on this computer.",
  });
}
