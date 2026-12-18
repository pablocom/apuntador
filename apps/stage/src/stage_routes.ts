import {
  AuditionRole,
  CastRole,
  GetCasting,
  ListStories,
  PerformLine,
  ReadStory,
  type Recording,
  type Stage,
} from "@apuntador/application";
import { authoringServer } from "@apuntador/authoring";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  lineNotFound,
  notFromThisStage,
  noVoiceGiven,
  roleNotCast,
  roleNotFound,
  storyNotFound,
  storyUnplayable,
  voicesFailed,
} from "./problems.ts";

export type StageParts = Stage & { readonly formatGuide: string };

const NAMES_OF_THIS_COMPUTER = ["localhost", "127.0.0.1", "[::1]"];
const SITES_THE_STAGE_ANSWERS = ["same-origin", "none"];

type Answering<Path extends string> = (request: Bun.BunRequest<Path>) => Promise<Response>;

export function stageRoutes(parts: StageParts) {
  const listStories = new ListStories(parts.library);
  const readStory = new ReadStory(parts.library);
  const getCasting = new GetCasting(parts);
  const auditionRole = new AuditionRole(parts);
  const castRole = new CastRole(parts);
  const performLine = new PerformLine(parts);

  return {
    "/api/stories": {
      GET: fromThisStage(async () => Response.json({ stories: await listStories.handle() })),
    },

    "/api/stories/:story": {
      GET: fromThisStage<"/api/stories/:story">(async ({ params }) => {
        const read = await readStory.handle(params.story);
        if (read.kind === "not-found") return storyNotFound(params.story);
        if (read.reading.kind === "unreadable") return storyUnplayable(params.story);
        return Response.json({ id: params.story, draft: read.draft });
      }),
    },

    "/api/stories/:story/casting": {
      GET: fromThisStage<"/api/stories/:story/casting">(async ({ params }) => {
        const casting = await getCasting.handle(params.story);
        if (casting.kind === "story-not-found") return storyNotFound(params.story);
        if (casting.kind === "story-unplayable") return storyUnplayable(params.story);
        return Response.json({
          isVoicingAvailable: casting.isVoicingAvailable,
          roles: casting.roles,
        });
      }),
    },

    "/api/stories/:story/roles/:role/auditions": {
      POST: fromThisStage<"/api/stories/:story/roles/:role/auditions">(async ({ params }) => {
        const auditioned = await auditionRole.handle(params);
        switch (auditioned.kind) {
          case "auditioned":
            return Response.json({
              takes: auditioned.takes.map((take) => ({
                id: take.id,
                sample: playableInABrowser(take.sample),
              })),
            });
          case "story-not-found":
            return storyNotFound(params.story);
          case "story-unplayable":
            return storyUnplayable(params.story);
          case "role-not-found":
            return roleNotFound(params.story, params.role);
          case "voices-failed":
            return voicesFailed(auditioned.reason, auditioned.detail);
        }
      }),
    },

    "/api/stories/:story/roles/:role/voice": {
      PUT: fromThisStage<"/api/stories/:story/roles/:role/voice">(async (request) => {
        const { params } = request;
        const given = await voiceGivenIn(request);
        if (given === undefined) return noVoiceGiven();

        const cast = await castRole.handle({ ...params, ...given });
        switch (cast.kind) {
          case "cast":
            return Response.json({ voice: cast.voice });
          case "story-not-found":
            return storyNotFound(params.story);
          case "story-unplayable":
            return storyUnplayable(params.story);
          case "role-not-found":
            return roleNotFound(params.story, params.role);
          case "voices-failed":
            return voicesFailed(cast.reason, cast.detail);
        }
      }),
    },

    "/api/stories/:story/beats/:beat/lines/:line/recording": {
      GET: fromThisStage<"/api/stories/:story/beats/:beat/lines/:line/recording">(
        async ({ params }) => {
          const performed = await performLine.handle({
            story: params.story,
            beat: params.beat,
            line: Number(params.line),
          });
          switch (performed.kind) {
            case "performed":
              return new Response(performed.recording.audio, {
                headers: { "content-type": performed.recording.mediaType },
              });
            case "story-not-found":
              return storyNotFound(params.story);
            case "story-unplayable":
              return storyUnplayable(params.story);
            case "line-not-found":
              return lineNotFound(params.story, params.beat, params.line);
            case "role-not-cast":
              return roleNotCast(performed.role);
            case "voices-failed":
              return voicesFailed(performed.reason, performed.detail);
          }
        },
      ),
    },

    "/mcp": fromThisStage(async (request) => {
      const authoring = authoringServer(parts);
      const overHttp = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
      await authoring.connect(overHttp);
      return overHttp.handleRequest(request);
    }),
  };
}

// A page of any other site can make the player's browser call a server on localhost.
// Without this check it could audition voices and perform lines on the player's credits.
function fromThisStage<Path extends string = string>(answer: Answering<Path>): Answering<Path> {
  return async (request) => (isFromThisStage(request) ? answer(request) : notFromThisStage());
}

function isFromThisStage(request: Request): boolean {
  const hostName = URL.parse(`http://${request.headers.get("host")}`)?.hostname ?? "";
  const site = request.headers.get("sec-fetch-site");
  return (
    NAMES_OF_THIS_COMPUTER.includes(hostName) &&
    (site === null || SITES_THE_STAGE_ANSWERS.includes(site))
  );
}

function playableInABrowser(recording: Recording): string {
  return `data:${recording.mediaType};base64,${recording.audio.toBase64()}`;
}

async function voiceGivenIn(
  request: Request,
): Promise<{ take: string } | { voice: string } | undefined> {
  const body: unknown = await request.json().catch(() => undefined);
  if (typeof body !== "object" || body === null) return undefined;
  if ("take" in body && typeof body.take === "string") return { take: body.take };
  if ("voice" in body && typeof body.voice === "string") return { voice: body.voice };
  return undefined;
}
