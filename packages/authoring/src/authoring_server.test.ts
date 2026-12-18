import { expect, test } from "bun:test";
import { join } from "node:path";
import type { Library } from "@apuntador/application";
import { InMemoryLibrary } from "@apuntador/application/fakes";
import { aBeat, aMeter, anOption, aRole, aStory } from "@apuntador/test-data";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { authoringServer } from "./authoring_server.ts";

async function anAgentAt(library: Library, formatGuide = "A format guide."): Promise<Client> {
  const server = authoringServer({ library, formatGuide });
  const [agentEnd, serverEnd] = InMemoryTransport.createLinkedPair();
  const agent = new Client({ name: "a-test-agent", version: "1.0.0" });
  await server.connect(serverEnd);
  await agent.connect(agentEnd);
  return agent;
}

async function answerTo(agent: Client, tool: string, input: Record<string, unknown> = {}) {
  const result = await agent.callTool({ name: tool, arguments: input });
  const [said] = result.content as { text: string }[];
  return { isError: result.isError === true, text: said?.text };
}

function shortShift() {
  return aStory()
    .withId("short-shift")
    .titled("Short Shift")
    .withSynopsis("A triage unit gets an order.")
    .withRole("maite", aRole().named("Maite"))
    .withFlag("told-the-truth", "You told her the truth.")
    .withoutBeats()
    .openingWith("bedside")
    .withBeat(
      "bedside",
      aBeat()
        .saying("narrator", "She looks up.")
        .saying("maite", "Go faster.", { delivery: "not looking up" })
        .offeringFor(
          20,
          "say-nothing",
          anOption("tell-her")
            .labelled("Tell her the number.")
            .setting("told-the-truth")
            .goingTo("order"),
          anOption("say-nothing").labelled("Say nothing.").goingTo("order"),
        ),
    )
    .withBeat(
      "order",
      aBeat()
        .saying("narrator", "The order arrives.")
        .offering(
          anOption("carry-it-out").labelled("Carry it out.").goingTo("the-move"),
          anOption("ask-her")
            .labelled("Ask her.")
            .requiring({ flag: "told-the-truth" })
            .goingTo("the-asking"),
        ),
    )
    .withBeat("the-move", aBeat().saying("narrator", "It is done.").endingAs("By the Protocol"))
    .withBeat("the-asking", aBeat().saying("narrator", "She answers.").endingAs("Her Choice"));
}

function aLibraryWithShortShift(): InMemoryLibrary {
  return new InMemoryLibrary().holding("short-shift", shortShift().draft());
}

test("the server tells an agent how its tools work together", async () => {
  const agent = await anAgentAt(new InMemoryLibrary());

  const instructions = agent.getInstructions();

  expect(instructions).toEqual(
    "Apuntador plays interactive stories written as YAML, and voices them. To write one: call story_format once and follow it; write the story to stories/<id>.yaml, or keep it as text; call story_check until it finds no errors, and settle its warnings; then draw it with story_map and hear each path the way a player will with story_walk. Every tool takes either `story`, the id of a story in the library, or `draft`, the YAML itself. The tools only read: none of them writes a file or spends voice credits.",
  );
});

test("the server offers five tools, each one read-only and closed to the outside world", async () => {
  const agent = await anAgentAt(new InMemoryLibrary());

  const { tools } = await agent.listTools();

  expect(tools).toMatchObject([
    { name: "story_format", annotations: { readOnlyHint: true, openWorldHint: false } },
    { name: "story_list", annotations: { readOnlyHint: true, openWorldHint: false } },
    { name: "story_check", annotations: { readOnlyHint: true, openWorldHint: false } },
    { name: "story_map", annotations: { readOnlyHint: true, openWorldHint: false } },
    { name: "story_walk", annotations: { readOnlyHint: true, openWorldHint: false } },
  ]);
});

test("story_format gives the format guide", async () => {
  const agent = await anAgentAt(new InMemoryLibrary(), "A story is a mapping of beats.");

  const answer = await answerTo(agent, "story_format");

  expect(answer).toEqual({ isError: false, text: "A story is a mapping of beats." });
});

test("the story in the format guide of this repository reads without errors or warnings", async () => {
  const formatGuide = await Bun.file(join(import.meta.dir, "../../../docs/story-format.md")).text();
  const [, storyInTheGuide] = formatGuide.split(/^```(?:yaml)?$/m);
  const agent = await anAgentAt(new InMemoryLibrary());

  const answer = await answerTo(agent, "story_check", { draft: storyInTheGuide });

  expect(answer.text)
    .toEqual(`"Last Train" reads as a story: 7 beats, 3 endings and 494 spoken characters in all.

The shortest way to each ending:
- The Depot (staying): sit-down → let-him-stay, 336 spoken characters
- A Nod (remembered): sit-down → send-him-off, 333 spoken characters
- Nobody (forgotten): knock → send-him-off, 274 spoken characters

No warnings.`);
});

test("story_list names each story in the library, and says which ones don't read yet", async () => {
  const library = aLibraryWithShortShift().holding(
    "half-written",
    aStory().without("title").without("synopsis").draft(),
  );
  const agent = await anAgentAt(library);

  const answer = await answerTo(agent, "story_list");

  expect(answer).toEqual({
    isError: false,
    text: `The library holds 2 stories.

- short-shift: "Short Shift" (en). A triage unit gets an order.
- half-written: doesn't read as a story yet, with 2 errors. Call story_check to see them.`,
  });
});

test("story_list of an empty library says how to start a story", async () => {
  const agent = await anAgentAt(new InMemoryLibrary());

  const answer = await answerTo(agent, "story_list");

  expect(answer).toEqual({
    isError: false,
    text: "The library holds no stories yet. Call story_format, then write one to stories/<id>.yaml.",
  });
});

test("story_check sums up a story that reads, with the shortest way to each ending", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_check", { story: "short-shift" });

  expect(answer).toEqual({
    isError: false,
    text: `"Short Shift" reads as a story: 4 beats, 2 endings and 78 spoken characters in all.

The shortest way to each ending:
- By the Protocol (the-move): tell-her → carry-it-out, 66 spoken characters
- Her Choice (the-asking): tell-her → ask-her, 67 spoken characters

No warnings.`,
  });
});

test("story_check lists the warnings of a story that reads, each with what to do about it", async () => {
  const library = new InMemoryLibrary().holding(
    "short-shift",
    shortShift().withMeter("adherence", aMeter().labelled("Adherence")).draft(),
  );
  const agent = await anAgentAt(library);

  const answer = await answerTo(agent, "story_check", { story: "short-shift" });

  expect(answer.text).toEndWith(`
2 warnings. The story plays, but a warning usually marks a slip:
- meters.adherence: Nothing moves the meter \`adherence\`. Raise or lower it in an option's \`effects\`, or remove it.
- meters.adherence: Nothing reads the meter \`adherence\`. Moving it changes nothing. Read it in a \`when\` or a \`requires\`, or remove it.`);
});

test("story_check lists the errors of a story that doesn't read, each with where it is", async () => {
  const library = new InMemoryLibrary().holding(
    "short-shift",
    shortShift().without("title").without("synopsis").draft(),
  );
  const agent = await anAgentAt(library);

  const answer = await answerTo(agent, "story_check", { story: "short-shift" });

  expect(answer).toEqual({
    isError: false,
    text: `This doesn't read as a story yet. It has 2 errors:
- title: \`title\` is missing. It takes text.
- synopsis: \`synopsis\` is missing. It takes text.

Fix them and call story_check again. The reader stops at the first kind of error it meets, so others may follow.`,
  });
});

test("story_check keeps the warnings of a story back until its errors are fixed", async () => {
  const library = new InMemoryLibrary().holding(
    "short-shift",
    shortShift()
      .withMeter("adherence", aMeter().labelled("Adherence"))
      .withBeat("the-lobby", aBeat().endingAs("Nobody Gets Here"))
      .draft(),
  );
  const agent = await anAgentAt(library);

  const answer = await answerTo(agent, "story_check", { story: "short-shift" });

  expect(answer).toEqual({
    isError: false,
    text: `This doesn't read as a story yet. It has 1 error:
- beats.the-lobby: No playthrough reaches the beat \`the-lobby\`. Nothing goes to it. Point an option, a route or a \`goes_to\` at it, or remove it.

Fix them and call story_check again. The reader stops at the first kind of error it meets, so others may follow.`,
  });
});

test("story_check reads a draft given as YAML, without the library", async () => {
  const agent = await anAgentAt(new InMemoryLibrary());

  const answer = await answerTo(agent, "story_check", { draft: "title: Short Shift\nbeats: 12\n" });

  expect(answer.text).toStartWith("This doesn't read as a story yet. It has ");
});

test("story_check of a draft that is not YAML says where it breaks", async () => {
  const agent = await anAgentAt(new InMemoryLibrary());

  const answer = await answerTo(agent, "story_check", {
    draft: "title: Short Shift\ntitle: Long Shift\n",
  });

  expect(answer).toEqual({
    isError: false,
    text: `This doesn't read as a story yet. It has 1 error:
- line 2, column 1: The file is not valid YAML: Map keys must be unique. Fix the YAML there, then check the story again.

Fix them and call story_check again. The reader stops at the first kind of error it meets, so others may follow.`,
  });
});

test("a story the library doesn't hold is an error that names the ones it holds", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_check", { story: "shrt-shift" });

  expect(answer).toEqual({
    isError: true,
    text: 'The library holds no story "shrt-shift". It holds: short-shift. To check a story that is not in a file yet, give its YAML as `draft`.',
  });
});

test("a story asked of an empty library is an error that says the library is empty", async () => {
  const agent = await anAgentAt(new InMemoryLibrary());

  const answer = await answerTo(agent, "story_check", { story: "short-shift" });

  expect(answer).toEqual({
    isError: true,
    text: 'The library holds no story "short-shift". It holds no stories yet. To check a story that is not in a file yet, give its YAML as `draft`.',
  });
});

test("giving neither a story nor a draft is an error that says what to give", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_check", {});

  expect(answer).toEqual({
    isError: true,
    text: "Give one of `story`, the id of a story in the library, or `draft`, the YAML of a story. This call gave neither.",
  });
});

test("giving both a story and a draft is an error that says what to give", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_map", {
    story: "short-shift",
    draft: "title: Short Shift\n",
  });

  expect(answer).toEqual({
    isError: true,
    text: "Give one of `story`, the id of a story in the library, or `draft`, the YAML of a story. This call gave both.",
  });
});

test("story_map draws each beat with the ways out of it", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_map", { story: "short-shift" });

  expect(answer).toEqual({
    isError: false,
    text: `"Short Shift" opens with bedside.

bedside (2 lines), a decision:
  tell-her "Tell her the number." → order
  say-nothing "Say nothing." → order
order (1 line), a decision:
  carry-it-out "Carry it out." → the-move
  ask-her "Ask her." → the-asking, once its requirement holds
the-move (1 line), the ending "By the Protocol"
the-asking (1 line), the ending "Her Choice"`,
  });
});

test("story_map draws where a beat goes on to, and its routes", async () => {
  const library = new InMemoryLibrary().holding(
    "short-shift",
    aStory()
      .withId("short-shift")
      .titled("Short Shift")
      .withFlag("lied", "You lied in the log.")
      .withoutBeats()
      .openingWith("the-log")
      .withBeat(
        "the-log",
        aBeat().offering(
          anOption("log-a-lie").labelled("Log a lie.").setting("lied").goingTo("the-night-goes-on"),
          anOption("log-the-truth").labelled("Log the truth.").goingTo("the-night-goes-on"),
        ),
      )
      .withBeat("the-night-goes-on", aBeat().goingTo("morning"))
      .withBeat(
        "morning",
        aBeat()
          .withoutLines()
          .routing({ when: { flag: "lied" }, goes_to: "the-first-lie" }, { goes_to: "recalled" }),
      )
      .withBeat("the-first-lie", aBeat().endingAs("The First Lie"))
      .withBeat("recalled", aBeat().endingAs("Recalled"))
      .draft(),
  );
  const agent = await anAgentAt(library);

  const answer = await answerTo(agent, "story_map", { story: "short-shift" });

  expect(answer.text).toEndWith(`
the-night-goes-on (1 line) → morning
morning (0 lines), routes:
  → the-first-lie, when its condition holds
  → recalled, otherwise
the-first-lie (1 line), the ending "The First Lie"
recalled (1 line), the ending "Recalled"`);
});

test("story_map of a story that doesn't read says to check it first", async () => {
  const library = new InMemoryLibrary().holding(
    "short-shift",
    shortShift().without("title").draft(),
  );
  const agent = await anAgentAt(library);

  const answer = await answerTo(agent, "story_map", { story: "short-shift" });

  expect(answer).toEqual({
    isError: true,
    text: "This doesn't read as a story yet: it has 1 error. Call story_check to see what to fix.",
  });
});

test("story_walk tells what a player hears, what each pick changes and what is offered next", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_walk", {
    story: "short-shift",
    picks: ["tell-her", "ask-her"],
  });

  expect(answer).toEqual({
    isError: false,
    text: `Walking "Short Shift": tell-her → ask-her

At the start:
  Narrator: She looks up.
  Maite [not looking up]: Go faster.
  Decision at bedside, 20 seconds and then say-nothing:
    tell-her "Tell her the number."
    say-nothing "Say nothing."

After tell-her:
  Changed: You told her the truth.
  Narrator: The order arrives.
  Decision at order:
    carry-it-out "Carry it out."
    ask-her "Ask her."

After ask-her:
  Narrator: She answers.
  Ending at the-asking: Her Choice`,
  });
});

test("story_walk shows an option the playthrough has not unlocked as locked", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_walk", {
    story: "short-shift",
    picks: ["say-nothing"],
  });

  expect(answer.text).toEndWith(`
After say-nothing:
  Narrator: The order arrives.
  Decision at order:
    carry-it-out "Carry it out."
    ask-her "Ask her." (locked)`);
});

test("story_walk tells how a pick moved a meter", async () => {
  const library = new InMemoryLibrary().holding(
    "short-shift",
    aStory()
      .withId("short-shift")
      .withMeter("adherence", aMeter().labelled("Adherence").startingAt(100).between(0, 100))
      .withoutBeats()
      .openingWith("order")
      .withBeat(
        "order",
        aBeat().offering(
          anOption("refuse").lowering("adherence", 60).goingTo("the-log"),
          anOption("carry-it-out").goingTo("the-log"),
        ),
      )
      .withBeat(
        "the-log",
        aBeat()
          .withoutLines()
          .routing(
            { when: { meter: "adherence", at_most: 50 }, goes_to: "recalled" },
            { goes_to: "kept" },
          ),
      )
      .withBeat("recalled", aBeat().saying("narrator", "They come for you.").endingAs("Recalled"))
      .withBeat("kept", aBeat().endingAs("Kept"))
      .draft(),
  );
  const agent = await anAgentAt(library);

  const answer = await answerTo(agent, "story_walk", { story: "short-shift", picks: ["refuse"] });

  expect(answer.text).toEndWith(`
After refuse:
  Changed: Adherence 100 → 40.
  Narrator: They come for you.
  Ending at recalled: Recalled`);
});

test("story_walk stops at a pick that is locked, and says why", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_walk", {
    story: "short-shift",
    picks: ["say-nothing", "ask-her"],
  });

  expect(answer.text).toEndWith(`
The walk stops here: ask-her is locked, because its requirement doesn't hold on this path.`);
});

test("story_walk stops at a pick the decision doesn't offer, and names the ones it does", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_walk", { story: "short-shift", picks: ["run-away"] });

  expect(answer.text).toEndWith(`
The walk stops here: this decision has no option run-away. It offers tell-her and say-nothing.`);
});

test("story_walk stops at a pick made after the ending", async () => {
  const agent = await anAgentAt(aLibraryWithShortShift());

  const answer = await answerTo(agent, "story_walk", {
    story: "short-shift",
    picks: ["tell-her", "ask-her", "carry-it-out"],
  });

  expect(answer.text).toEndWith(`
The walk stops here: the story had already ended when carry-it-out was picked.`);
});
