import { expect, test } from "bun:test";
import { aBeat, aRole, aStory } from "@apuntador/test-data";
import { AuditionRole, CastRole, GetCasting } from "./casting.ts";
import { audioOf, FakeVoices, InMemoryCastings, InMemoryLibrary } from "./fakes.ts";
import { NoVoices } from "./no_voices.ts";

function aCastingRoom() {
  const draft = aStory()
    .withId("night-shift")
    .titled("Night Shift")
    .withRole(
      "narrator",
      aRole().named("Narrator").narrating().sounding("A low, close, unhurried voice."),
    )
    .withRole("maite", aRole().named("Maite").sounding("A night nurse, hoarse and brisk."))
    .withBeat(
      "opening",
      aBeat()
        .saying("narrator", "It is four.")
        .saying("maite", "Go faster.")
        .saying("maite", "I can't be the one."),
    )
    .draft();
  return {
    library: new InMemoryLibrary().holding("night-shift", draft),
    castings: new InMemoryCastings(),
    voices: new FakeVoices(),
  };
}

test("the casting of a story tells which of its roles have a voice", async () => {
  const room = aCastingRoom();
  room.castings.with("night-shift", "maite", "voice-of-maite");

  const casting = await new GetCasting(room).handle("night-shift");

  expect(casting).toEqual({
    kind: "casting",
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
  });
});

test("without an API key the casting says the story can't be voiced", async () => {
  const room = { ...aCastingRoom(), voices: new NoVoices() };

  const casting = await new GetCasting(room).handle("night-shift");

  expect(casting).toMatchObject({ kind: "casting", isVoicingAvailable: false });
});

test("the casting of a story the library doesn't hold is not found", async () => {
  const room = aCastingRoom();

  const casting = await new GetCasting(room).handle("day-shift");

  expect(casting).toEqual({ kind: "story-not-found" });
});

test("a role is auditioned from its voice description, speaking its own lines", async () => {
  const room = aCastingRoom();

  await new AuditionRole(room).handle({ story: "night-shift", role: "maite" });

  expect(room.voices.auditions).toEqual([
    {
      voiceDescription: "A night nurse, hoarse and brisk.",
      sample: "Go faster. I can't be the one.",
    },
  ]);
});

test("an audition gives the takes to choose from", async () => {
  const room = aCastingRoom();

  const auditioned = await new AuditionRole(room).handle({ story: "night-shift", role: "maite" });

  expect(auditioned).toEqual({
    kind: "auditioned",
    takes: [
      {
        id: "take-1",
        sample: {
          audio: audioOf("take 1: Go faster. I can't be the one."),
          mediaType: "audio/mpeg",
        },
      },
      {
        id: "take-2",
        sample: {
          audio: audioOf("take 2: Go faster. I can't be the one."),
          mediaType: "audio/mpeg",
        },
      },
    ],
  });
});

test("a role the story doesn't have is not auditioned", async () => {
  const room = aCastingRoom();

  const auditioned = await new AuditionRole(room).handle({ story: "night-shift", role: "lucia" });

  expect(auditioned).toEqual({ kind: "role-not-found" });
});

test("when the voices fail an audition, the reason is passed on", async () => {
  const room = aCastingRoom();
  room.voices.failingWith("not-on-this-plan");

  const auditioned = await new AuditionRole(room).handle({ story: "night-shift", role: "maite" });

  expect(auditioned).toEqual({
    kind: "voices-failed",
    reason: "not-on-this-plan",
    detail: "The fake voices failed.",
  });
});

test("casting a take keeps it as a voice named after the story and the role", async () => {
  const room = aCastingRoom();

  await new CastRole(room).handle({ story: "night-shift", role: "maite", take: "take-2" });

  expect(room.voices.kept).toEqual([
    {
      take: "take-2",
      name: "Night Shift: Maite",
      voiceDescription: "A night nurse, hoarse and brisk.",
    },
  ]);
});

test("casting a take gives the role the voice kept from it", async () => {
  const room = aCastingRoom();

  await new CastRole(room).handle({ story: "night-shift", role: "maite", take: "take-2" });

  expect(await room.castings.of("night-shift")).toEqual({ maite: "voice-kept-from-take-2" });
});

test("casting a voice the account already has gives it the role and keeps nothing", async () => {
  const room = aCastingRoom();

  const cast = await new CastRole(room).handle({
    story: "night-shift",
    role: "maite",
    voice: "a-library-voice",
  });

  expect([cast, await room.castings.of("night-shift"), room.voices.kept]).toEqual([
    { kind: "cast", voice: "a-library-voice" },
    { maite: "a-library-voice" },
    [],
  ]);
});

test("a role the story doesn't have is not cast", async () => {
  const room = aCastingRoom();

  const cast = await new CastRole(room).handle({
    story: "night-shift",
    role: "lucia",
    voice: "a-library-voice",
  });

  expect(cast).toEqual({ kind: "role-not-found" });
});

test("when keeping a take fails, the role stays without a voice", async () => {
  const room = aCastingRoom();
  room.voices.failingWith("out-of-credits");

  const cast = await new CastRole(room).handle({
    story: "night-shift",
    role: "maite",
    take: "take-2",
  });

  expect([cast, await room.castings.of("night-shift")]).toEqual([
    { kind: "voices-failed", reason: "out-of-credits", detail: "The fake voices failed." },
    {},
  ]);
});
