import { afterEach, expect, test } from "bun:test";
import { NoVoices } from "@apuntador/application";
import {
  FakeVoices,
  InMemoryCastings,
  InMemoryLibrary,
  InMemoryRecordings,
} from "@apuntador/application/fakes";
import { aBeat, aRole, aStory } from "@apuntador/test-data";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { type StageParts, stageRoutes } from "./stage_routes.ts";

const stagesOpened: Bun.Server<undefined>[] = [];

afterEach(async () => {
  await Promise.all(stagesOpened.splice(0).map((stage) => stage.stop(true)));
});

function nightShift() {
  return aStory()
    .withId("night-shift")
    .titled("Night Shift")
    .withSynopsis("A triage unit is told to do what a nurse can't.")
    .toldIn("en")
    .withRole(
      "narrator",
      aRole().named("Narrator").narrating().sounding("A low, close, unhurried voice."),
    )
    .withRole("maite", aRole().named("Maite").sounding("A night nurse, hoarse and brisk."))
    .withBeat(
      "opening",
      aBeat()
        .saying("narrator", "It is four.")
        .saying("maite", "Go faster.", { delivery: "not looking up" })
        .saying("maite", "I can't be the one."),
    );
}

function aStageOpen(changes: Partial<StageParts> = {}) {
  const parts = {
    library: new InMemoryLibrary().holding("night-shift", nightShift().draft()),
    castings: new InMemoryCastings().with("night-shift", "maite", "voice-of-maite"),
    recordings: new InMemoryRecordings(),
    voices: new FakeVoices(),
    formatGuide: "A format guide.",
    ...changes,
  };
  const stage = Bun.serve({ port: 0, routes: stageRoutes(parts) });
  stagesOpened.push(stage);
  return { ...parts, url: stage.url.origin };
}

async function answered(response: Response) {
  return { status: response.status, body: await response.json() };
}

async function problemIn(response: Response) {
  return { as: response.headers.get("content-type"), problem: await response.json() };
}

test("the stage lists the stories in the library", async () => {
  const stage = aStageOpen();

  const response = await fetch(`${stage.url}/api/stories`);

  expect(await answered(response)).toEqual({
    status: 200,
    body: {
      stories: [
        {
          kind: "playable",
          id: "night-shift",
          title: "Night Shift",
          synopsis: "A triage unit is told to do what a nurse can't.",
          language: "en",
        },
      ],
    },
  });
});

test("a story is served as its draft, for the player's browser to read and play", async () => {
  const draft = nightShift().draft();
  const stage = aStageOpen({ library: new InMemoryLibrary().holding("night-shift", draft) });

  const response = await fetch(`${stage.url}/api/stories/night-shift`);

  expect(await answered(response)).toEqual({ status: 200, body: { id: "night-shift", draft } });
});

test("a story the library doesn't hold is not found", async () => {
  const stage = aStageOpen();

  const response = await fetch(`${stage.url}/api/stories/day-shift`);

  expect(await problemIn(response)).toEqual({
    as: "application/problem+json",
    problem: {
      type: "/problems/story-not-found",
      title: "Story not found",
      status: 404,
      detail: "The library holds no story `day-shift`.",
    },
  });
});

test("a story with errors is not served for playing", async () => {
  const stage = aStageOpen({
    library: new InMemoryLibrary().holding("night-shift", nightShift().without("title").draft()),
  });

  const response = await fetch(`${stage.url}/api/stories/night-shift`);

  expect(await problemIn(response)).toEqual({
    as: "application/problem+json",
    problem: {
      type: "/problems/story-unplayable",
      title: "Story has errors",
      status: 409,
      detail:
        "The story `night-shift` has errors, so it can't be played. The story_check tool lists them.",
    },
  });
});

test("the casting of a story tells which roles have a voice, and whether voicing is available", async () => {
  const stage = aStageOpen();

  const response = await fetch(`${stage.url}/api/stories/night-shift/casting`);

  expect(await answered(response)).toEqual({
    status: 200,
    body: {
      isVoicingAvailable: true,
      roles: [
        {
          role: "narrator",
          name: "Narrator",
          voiceDescription: "A low, close, unhurried voice.",
          isCast: false,
        },
        {
          role: "maite",
          name: "Maite",
          voiceDescription: "A night nurse, hoarse and brisk.",
          isCast: true,
        },
      ],
    },
  });
});

test("an audition is served as takes the browser can play", async () => {
  const stage = aStageOpen();

  const response = await fetch(`${stage.url}/api/stories/night-shift/roles/maite/auditions`, {
    method: "POST",
  });

  expect(await answered(response)).toEqual({
    status: 200,
    body: {
      takes: [
        {
          id: "take-1",
          sample: "data:audio/mpeg;base64,dGFrZSAxOiBHbyBmYXN0ZXIuIEkgY2FuJ3QgYmUgdGhlIG9uZS4=",
        },
        {
          id: "take-2",
          sample: "data:audio/mpeg;base64,dGFrZSAyOiBHbyBmYXN0ZXIuIEkgY2FuJ3QgYmUgdGhlIG9uZS4=",
        },
      ],
    },
  });
});

test("an audition for a role the story doesn't have is not found", async () => {
  const stage = aStageOpen();

  const response = await fetch(`${stage.url}/api/stories/night-shift/roles/lucia/auditions`, {
    method: "POST",
  });

  expect(await problemIn(response)).toEqual({
    as: "application/problem+json",
    problem: {
      type: "/problems/role-not-found",
      title: "Role not found",
      status: 404,
      detail: "The story `night-shift` has no role `lucia`.",
    },
  });
});

test("casting a take gives the role the voice kept from it", async () => {
  const stage = aStageOpen();

  const response = await fetch(`${stage.url}/api/stories/night-shift/roles/narrator/voice`, {
    method: "PUT",
    body: JSON.stringify({ take: "take-2" }),
  });

  expect([await answered(response), await stage.castings.of("night-shift")]).toEqual([
    { status: 200, body: { voice: "voice-kept-from-take-2" } },
    { maite: "voice-of-maite", narrator: "voice-kept-from-take-2" },
  ]);
});

test("casting a voice the account already has gives it to the role", async () => {
  const stage = aStageOpen();

  const response = await fetch(`${stage.url}/api/stories/night-shift/roles/narrator/voice`, {
    method: "PUT",
    body: JSON.stringify({ voice: "a-voice-of-my-own" }),
  });

  expect([await answered(response), await stage.castings.of("night-shift")]).toEqual([
    { status: 200, body: { voice: "a-voice-of-my-own" } },
    { maite: "voice-of-maite", narrator: "a-voice-of-my-own" },
  ]);
});

test("casting with neither a take nor a voice is refused", async () => {
  const stage = aStageOpen();

  const response = await fetch(`${stage.url}/api/stories/night-shift/roles/narrator/voice`, {
    method: "PUT",
    body: JSON.stringify({ voise: "a-voice-of-my-own" }),
  });

  expect(await problemIn(response)).toEqual({
    as: "application/problem+json",
    problem: {
      type: "/problems/no-voice-given",
      title: "No voice given",
      status: 400,
      detail:
        "Give `take`, a take from an audition, or `voice`, the id of a voice in the ElevenLabs account.",
    },
  });
});

test("a line's recording is served as audio", async () => {
  const stage = aStageOpen();

  const response = await fetch(
    `${stage.url}/api/stories/night-shift/beats/opening/lines/1/recording`,
  );

  expect({
    status: response.status,
    as: response.headers.get("content-type"),
    heard: await response.text(),
  }).toEqual({
    status: 200,
    as: "audio/mpeg",
    heard: "voice-of-maite says in en (not looking up): Go faster.",
  });
});

test("a line whose role has no voice yet is a conflict that names the role", async () => {
  const stage = aStageOpen();

  const response = await fetch(
    `${stage.url}/api/stories/night-shift/beats/opening/lines/0/recording`,
  );

  expect(await problemIn(response)).toEqual({
    as: "application/problem+json",
    problem: {
      type: "/problems/role-not-cast",
      title: "Role not cast",
      status: 409,
      detail: "The role `narrator` has no voice yet. Cast it, then play the line again.",
      role: "narrator",
    },
  });
});

test("a line the beat doesn't have is not found", async () => {
  const stage = aStageOpen();

  const response = await fetch(
    `${stage.url}/api/stories/night-shift/beats/opening/lines/7/recording`,
  );

  expect(await problemIn(response)).toEqual({
    as: "application/problem+json",
    problem: {
      type: "/problems/line-not-found",
      title: "Line not found",
      status: 404,
      detail: "The beat `opening` of `night-shift` has no line 7.",
    },
  });
});

test("when the voices fail, the recording is a bad gateway that says why", async () => {
  const stage = aStageOpen({ voices: new FakeVoices().failingWith("out-of-credits") });

  const response = await fetch(
    `${stage.url}/api/stories/night-shift/beats/opening/lines/1/recording`,
  );

  expect(await problemIn(response)).toEqual({
    as: "application/problem+json",
    problem: {
      type: "/problems/voices-failed",
      title: "The voices failed",
      status: 502,
      detail: "The fake voices failed.",
      reason: "out-of-credits",
    },
  });
});

test("without an API key, a recording is unavailable", async () => {
  const stage = aStageOpen({ voices: new NoVoices() });

  const response = await fetch(
    `${stage.url}/api/stories/night-shift/beats/opening/lines/1/recording`,
  );

  expect(await problemIn(response)).toEqual({
    as: "application/problem+json",
    problem: {
      type: "/problems/voices-failed",
      title: "The voices failed",
      status: 503,
      detail: "No ElevenLabs API key is set, so nothing can be voiced.",
      reason: "no-api-key",
    },
  });
});

test("a request another site makes from the player's browser is refused, so it can't spend their credits", async () => {
  const voices = new FakeVoices();
  const stage = aStageOpen({ voices });

  const response = await fetch(
    `${stage.url}/api/stories/night-shift/beats/opening/lines/1/recording`,
    {
      headers: { "Sec-Fetch-Site": "cross-site" },
    },
  );

  expect([await problemIn(response), voices.performances]).toEqual([
    {
      as: "application/problem+json",
      problem: {
        type: "/problems/not-from-this-stage",
        title: "Not from this stage",
        status: 403,
        detail: "The stage only answers its own pages, on this computer.",
      },
    },
    [],
  ]);
});

test("a request that reaches the stage under another host name is refused", async () => {
  const stage = aStageOpen();

  const response = await fetch(`${stage.url}/api/stories`, { headers: { Host: "stage.example" } });

  expect(await problemIn(response)).toMatchObject({
    problem: { type: "/problems/not-from-this-stage" },
  });
});

test("the stage serves the authoring tools to agents over MCP", async () => {
  const stage = aStageOpen();
  const agent = new Client({ name: "a-test-agent", version: "1.0.0" });
  await agent.connect(new StreamableHTTPClientTransport(new URL(`${stage.url}/mcp`)));

  const answer = await agent.callTool({ name: "story_format", arguments: {} });

  expect(answer.content).toEqual([{ type: "text", text: "A format guide." }]);
});
