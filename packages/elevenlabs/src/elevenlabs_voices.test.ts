import { afterEach, beforeEach, expect, test } from "bun:test";
import { VoicesFailed } from "@apuntador/application";
import { ElevenLabsVoices } from "./elevenlabs_voices.ts";
import { FakeElevenLabs } from "./fake_elevenlabs.ts";

let elevenLabs: FakeElevenLabs;

beforeEach(() => {
  elevenLabs = FakeElevenLabs.start();
});

afterEach(async () => {
  await elevenLabs.stop();
});

function voicesWith(account: { model?: string; voiceDesignModel?: string; url?: string } = {}) {
  return new ElevenLabsVoices({
    apiKey: "a-test-key",
    model: "eleven_v4",
    voiceDesignModel: "eleven_ttv_v4",
    url: elevenLabs.url,
    retries: 0,
    ...account,
  });
}

function spokenBy(recording: { audio: Uint8Array }): string {
  return new TextDecoder().decode(recording.audio);
}

async function failureOf(attempt: Promise<unknown>): Promise<unknown> {
  return attempt.then(
    () => "it did not fail",
    (failure: unknown) =>
      failure instanceof VoicesFailed
        ? { reason: failure.reason, detail: failure.message }
        : failure,
  );
}

test("a line is sent to its voice with the account's key, the model and the story's language", async () => {
  const voices = voicesWith({ model: "eleven_v4" });

  await voices.perform({ voice: "voice-of-maite", text: "Go faster.", language: "en" });

  expect(elevenLabs.requests).toEqual([
    {
      method: "POST",
      path: "/v1/text-to-speech/voice-of-maite",
      query: { output_format: "mp3_44100_128" },
      apiKey: "a-test-key",
      body: { text: "Go faster.", model_id: "eleven_v4", language_code: "en" },
    },
  ]);
});

test("a performance comes back as the audio ElevenLabs answered with", async () => {
  const voices = voicesWith();

  const recording = await voices.perform({
    voice: "voice-of-maite",
    text: "Go faster.",
    language: "en",
  });

  expect({ spoken: spokenBy(recording), mediaType: recording.mediaType }).toEqual({
    spoken: "voice-of-maite says: Go faster.",
    mediaType: "audio/mpeg",
  });
});

test("a delivery goes in front of the text as an audio tag, for a model that follows them", async () => {
  const voices = voicesWith({ model: "eleven_v4" });

  await voices.perform({
    voice: "voice-of-maite",
    text: "Go faster.",
    delivery: "not looking up",
    language: "en",
  });

  expect(elevenLabs.requests[0]?.body).toEqual({
    text: "[not looking up] Go faster.",
    model_id: "eleven_v4",
    language_code: "en",
  });
});

test("a delivery is left out for a model that would read it aloud", async () => {
  const voices = voicesWith({ model: "eleven_flash_v2_5" });

  await voices.perform({
    voice: "voice-of-maite",
    text: "Go faster.",
    delivery: "not looking up",
    language: "en",
  });

  expect(elevenLabs.requests[0]?.body).toEqual({
    text: "Go faster.",
    model_id: "eleven_flash_v2_5",
    language_code: "en",
  });
});

test("at most two performances are under way at once, as the free plan allows", async () => {
  const voices = voicesWith();
  elevenLabs.holdingPerformancesBack();

  const performances = [
    voices.perform({ voice: "voice-of-maite", text: "One.", language: "en" }),
    voices.perform({ voice: "voice-of-maite", text: "Two.", language: "en" }),
    voices.perform({ voice: "voice-of-maite", text: "Three.", language: "en" }),
  ];
  await Bun.sleep(50);
  elevenLabs.letPerformancesGo();
  const recordings = await Promise.all(performances);

  expect({ performed: recordings.length, atOnce: elevenLabs.mostPerformancesAtOnce }).toEqual({
    performed: 3,
    atOnce: 2,
  });
});

test("a key ElevenLabs refuses fails the performance, with what ElevenLabs said", async () => {
  const voices = voicesWith();
  elevenLabs.answeringEverythingWith(401, {
    detail: { status: "invalid_api_key", message: "Invalid API key" },
  });

  const failure = await failureOf(
    voices.perform({ voice: "voice-of-maite", text: "Go.", language: "en" }),
  );

  expect(failure).toEqual({ reason: "key-refused", detail: "Invalid API key" });
});

test("an account out of credits fails the performance", async () => {
  const voices = voicesWith();
  elevenLabs.answeringEverythingWith(402, {
    detail: { status: "insufficient_credits", message: "You have 12 credits left, this needs 40." },
  });

  const failure = await failureOf(
    voices.perform({ voice: "voice-of-maite", text: "Go.", language: "en" }),
  );

  expect(failure).toEqual({
    reason: "out-of-credits",
    detail: "You have 12 credits left, this needs 40.",
  });
});

test("a quota that ElevenLabs reports as unauthorized is still out of credits", async () => {
  const voices = voicesWith();
  elevenLabs.answeringEverythingWith(401, {
    detail: { status: "quota_exceeded", message: "This request exceeds your quota." },
  });

  const failure = await failureOf(
    voices.perform({ voice: "voice-of-maite", text: "Go.", language: "en" }),
  );

  expect(failure).toEqual({ reason: "out-of-credits", detail: "This request exceeds your quota." });
});

test("a voice the plan can't use through the API fails the performance", async () => {
  const voices = voicesWith();
  elevenLabs.answeringEverythingWith(402, {
    detail: {
      status: "payment_required",
      message: "Free users cannot use library voices via the API.",
    },
  });

  const failure = await failureOf(
    voices.perform({ voice: "a-library-voice", text: "Go.", language: "en" }),
  );

  expect(failure).toEqual({
    reason: "not-on-this-plan",
    detail: "Free users cannot use library voices via the API.",
  });
});

test("a voice the account doesn't have fails the performance", async () => {
  const voices = voicesWith();
  elevenLabs.answeringEverythingWith(404, {
    detail: { status: "voice_not_found", message: "A voice with that id was not found." },
  });

  const failure = await failureOf(
    voices.perform({ voice: "voice-of-nobody", text: "Go.", language: "en" }),
  );

  expect(failure).toEqual({
    reason: "voice-not-found",
    detail: "A voice with that id was not found.",
  });
});

test("too many requests at once fail the performance", async () => {
  const voices = voicesWith();
  elevenLabs.answeringEverythingWith(429, {
    detail: { status: "too_many_concurrent_requests", message: "Too many concurrent requests." },
  });

  const failure = await failureOf(
    voices.perform({ voice: "voice-of-maite", text: "Go.", language: "en" }),
  );

  expect(failure).toEqual({ reason: "too-many-requests", detail: "Too many concurrent requests." });
});

test("an error ElevenLabs words as plain text is passed on in its words", async () => {
  const voices = voicesWith();
  elevenLabs.answeringEverythingWith(500, { detail: "Something went wrong on our side." });

  const failure = await failureOf(
    voices.perform({ voice: "voice-of-maite", text: "Go.", language: "en" }),
  );

  expect(failure).toEqual({ reason: "unavailable", detail: "Something went wrong on our side." });
});

test("an ElevenLabs that can't be reached fails the performance as unavailable", async () => {
  const voices = voicesWith({ url: "http://127.0.0.1:9" });

  const failure = await failureOf(
    voices.perform({ voice: "voice-of-maite", text: "Go.", language: "en" }),
  );

  expect(failure).toMatchObject({ reason: "unavailable" });
});

test("an audition asks for voices designed from the description, speaking the sample", async () => {
  const voices = voicesWith({ voiceDesignModel: "eleven_ttv_v4" });
  const sample =
    "I've seen it. I know what it says. I can't be the one. Not with her sitting there. You do it, Seven.";

  await voices.audition("A night nurse, hoarse and brisk.", sample);

  expect(elevenLabs.requests).toEqual([
    {
      method: "POST",
      path: "/v1/text-to-voice/design",
      query: { output_format: "mp3_44100_128" },
      apiKey: "a-test-key",
      body: {
        voice_description: "A night nurse, hoarse and brisk.",
        model_id: "eleven_ttv_v4",
        text: sample,
      },
    },
  ]);
});

test("an audition gives each designed voice as a take, with its sample", async () => {
  const voices = voicesWith();
  const sample =
    "I've seen it. I know what it says. I can't be the one. Not with her sitting there. You do it, Seven.";

  const takes = await voices.audition("A night nurse, hoarse and brisk.", sample);

  expect(
    takes.map((take) => ({
      id: take.id,
      sample: spokenBy(take.sample),
      mediaType: take.sample.mediaType,
    })),
  ).toEqual([
    { id: "generated-1", sample: "the first take", mediaType: "audio/mpeg" },
    { id: "generated-2", sample: "the second take", mediaType: "audio/mpeg" },
  ]);
});

test("a sample shorter than the hundred characters a design needs is said again until it is long enough", async () => {
  const voices = voicesWith();

  await voices.audition(
    "A night nurse, hoarse and brisk.",
    "I'll sign it. You don't get to say no. Seven.",
  );

  expect(elevenLabs.requests[0]?.body).toMatchObject({
    text: "I'll sign it. You don't get to say no. Seven. I'll sign it. You don't get to say no. Seven. I'll sign it. You don't get to say no. Seven.",
  });
});

test("keeping a take asks for a voice made from it, with its name and description", async () => {
  const voices = voicesWith();

  await voices.keep("generated-2", "Night Shift: Maite", "A night nurse, hoarse and brisk.");

  expect(elevenLabs.requests).toEqual([
    {
      method: "POST",
      path: "/v1/text-to-voice",
      query: {},
      apiKey: "a-test-key",
      body: {
        voice_name: "Night Shift: Maite",
        voice_description: "A night nurse, hoarse and brisk.",
        generated_voice_id: "generated-2",
      },
    },
  ]);
});

test("keeping a take gives the id of the voice ElevenLabs made", async () => {
  const voices = voicesWith();

  const voice = await voices.keep(
    "generated-2",
    "Night Shift: Maite",
    "A night nurse, hoarse and brisk.",
  );

  expect(voice).toEqual("voice-kept-by-elevenlabs");
});

test("an account with no room for another voice fails to keep the take", async () => {
  const voices = voicesWith();
  elevenLabs.answeringEverythingWith(400, {
    detail: {
      status: "voice_limit_reached",
      message: "You have reached your maximum amount of custom voices (3 / 3).",
    },
  });

  const failure = await failureOf(
    voices.keep("generated-2", "Night Shift: Maite", "A night nurse."),
  );

  expect(failure).toEqual({
    reason: "not-on-this-plan",
    detail: "You have reached your maximum amount of custom voices (3 / 3).",
  });
});
