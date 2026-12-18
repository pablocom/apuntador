import { type Library, ListStories, ReadStory, readingOf } from "@apuntador/application";
import type { Reading, Story } from "@apuntador/domain";
import { storyFileFrom } from "@apuntador/files";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { checkOf, errorsCountedIn, listingOf, mapDrawnOf, walkToldOf } from "./answers.ts";

export type AuthoringDesk = { readonly library: Library; readonly formatGuide: string };

const INSTRUCTIONS =
  "Apuntador plays interactive stories written as YAML, and voices them. To write one: call story_format once and follow it; write the story to stories/<id>.yaml, or keep it as text; call story_check until it finds no errors, and settle its warnings; then draw it with story_map and hear each path the way a player will with story_walk. Every tool takes either `story`, the id of a story in the library, or `draft`, the YAML itself. The tools only read: none of them writes a file or spends voice credits.";

const ONLY_READS = { readOnlyHint: true, openWorldHint: false } as const;

const WHICH_STORY = {
  story: z
    .string()
    .optional()
    .describe("The id of a story in the library, as story_list names it. Give this or `draft`."),
  draft: z
    .string()
    .optional()
    .describe(
      "The YAML of a story that is not in the library, or not saved yet. Give this or `story`.",
    ),
};

const WHAT_TO_GIVE =
  "Give one of `story`, the id of a story in the library, or `draft`, the YAML of a story.";

type WhichStory = { readonly story?: string | undefined; readonly draft?: string | undefined };

type Found<Thing> =
  | { readonly kind: "found"; readonly found: Thing }
  | { readonly kind: "refused"; readonly why: string };

export function authoringServer(desk: AuthoringDesk): McpServer {
  const server = new McpServer(
    { name: "apuntador", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );
  const readStory = new ReadStory(desk.library);
  const listStories = new ListStories(desk.library);

  server.registerTool(
    "story_format",
    {
      title: "Story format guide",
      description:
        "The format a story is written in: every key, the rules the reader enforces, advice on writing for voices and on consequences, and a complete example. Call it once before writing or editing a story.",
      annotations: ONLY_READS,
    },
    () => said(desk.formatGuide),
  );

  server.registerTool(
    "story_list",
    {
      title: "List the stories",
      description:
        "The stories in the library, which is the stories/ folder: the ones that read as a story, and the ones that have errors.",
      annotations: ONLY_READS,
    },
    async () => said(listingOf(await listStories.handle())),
  );

  server.registerTool(
    "story_check",
    {
      title: "Check a story",
      description:
        "Reads a story and reports every problem: errors that stop it from playing, each with where it is and how to fix it, and warnings such as a flag nothing reads or a decision that changes nothing. For a story that reads, it sums up the beats, the endings and the shortest way to each ending. Call it after every edit.",
      inputSchema: WHICH_STORY,
      annotations: ONLY_READS,
    },
    async (whichStory) => {
      const reading = await readingOfThe(whichStory, readStory);
      return reading.kind === "refused" ? refused(reading.why) : said(checkOf(reading.found));
    },
  );

  server.registerTool(
    "story_map",
    {
      title: "Draw a story's map",
      description:
        "Draws the shape of a story that reads: each beat, how many lines it has, and the ways out of it, which are options, routes and endings. Use it to see the branching at a glance and to find a beat that deserves another way out.",
      inputSchema: WHICH_STORY,
      annotations: ONLY_READS,
    },
    async (whichStory) => {
      const story = await storyOfThe(whichStory, readStory);
      return story.kind === "refused" ? refused(story.why) : said(mapDrawnOf(story.found));
    },
  );

  server.registerTool(
    "story_walk",
    {
      title: "Walk a path of a story",
      description:
        "Plays a story that reads along the picks you give, and tells what a player hears and is offered at each step: the lines with their delivery, what each pick changed, the options that are locked, and the ending. Use it to proofread a path the way it will sound.",
      inputSchema: {
        ...WHICH_STORY,
        picks: z
          .array(z.string())
          .describe(
            "The ids of the options to pick, in order, one for each decision on the way. An empty list tells the story up to its first decision.",
          ),
      },
      annotations: ONLY_READS,
    },
    async ({ picks, ...whichStory }) => {
      const story = await storyOfThe(whichStory, readStory);
      return story.kind === "refused" ? refused(story.why) : said(walkToldOf(story.found, picks));
    },
  );

  return server;
}

async function storyOfThe(whichStory: WhichStory, readStory: ReadStory): Promise<Found<Story>> {
  const reading = await readingOfThe(whichStory, readStory);
  if (reading.kind === "refused") return reading;
  if (reading.found.kind === "unreadable") {
    const errors = errorsCountedIn(reading.found.problems);
    return {
      kind: "refused",
      why: `This doesn't read as a story yet: it has ${errors}. Call story_check to see what to fix.`,
    };
  }
  return { kind: "found", found: reading.found.story };
}

async function readingOfThe(
  { story, draft }: WhichStory,
  readStory: ReadStory,
): Promise<Found<Reading>> {
  if (story !== undefined && draft !== undefined) {
    return { kind: "refused", why: `${WHAT_TO_GIVE} This call gave both.` };
  }
  if (draft !== undefined) return { kind: "found", found: readingOf(storyFileFrom(draft)) };
  if (story === undefined)
    return { kind: "refused", why: `${WHAT_TO_GIVE} This call gave neither.` };

  const read = await readStory.handle(story);
  if (read.kind === "not-found") {
    const held =
      read.stories.length === 0
        ? "It holds no stories yet."
        : `It holds: ${read.stories.join(", ")}.`;
    return {
      kind: "refused",
      why: `The library holds no story "${story}". ${held} To check a story that is not in a file yet, give its YAML as \`draft\`.`,
    };
  }
  return { kind: "found", found: read.reading };
}

function said(text: string): CallToolResult {
  return { content: [{ type: "text", text }] };
}

function refused(why: string): CallToolResult {
  return { content: [{ type: "text", text: why }], isError: true };
}
