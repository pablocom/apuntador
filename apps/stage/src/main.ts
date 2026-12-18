import { join } from "node:path";
import { NoVoices } from "@apuntador/application";
import { ElevenLabsVoices } from "@apuntador/elevenlabs";
import { CastingFiles, RecordingFiles, StoryFiles } from "@apuntador/files";
import { stageRoutes } from "./stage_routes.ts";
import web from "./web/index.html";

const repository = join(import.meta.dir, "../../..");
const keptOnThisComputer = join(repository, "var");

const apiKey = Bun.env.ELEVENLABS_API_KEY?.trim() ?? "";
const model = Bun.env.ELEVENLABS_MODEL?.trim() || "eleven_v4";
const voiceDesignModel = Bun.env.ELEVENLABS_VOICE_DESIGN_MODEL?.trim() || "eleven_ttv_v4";
const elevenLabsUrl = Bun.env.ELEVENLABS_URL?.trim() ?? "";

const voices =
  apiKey === ""
    ? new NoVoices()
    : new ElevenLabsVoices({
        apiKey,
        model,
        voiceDesignModel,
        ...(elevenLabsUrl === "" ? {} : { url: elevenLabsUrl }),
      });

const stage = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(Bun.env.APUNTADOR_PORT ?? 4173),
  development: Bun.env.NODE_ENV === "development",
  routes: {
    "/": web,
    ...stageRoutes({
      library: new StoryFiles(join(repository, "stories")),
      castings: new CastingFiles(join(keptOnThisComputer, "casting")),
      recordings: new RecordingFiles(join(keptOnThisComputer, "recordings", model)),
      voices,
      formatGuide: await Bun.file(join(repository, "docs/story-format.md")).text(),
    }),
  },
});

console.log(`The stage is open at ${stage.url}`);
console.log(
  voices.areAvailable
    ? `Voices: ElevenLabs, with ${model}.`
    : "Voices: none. Set ELEVENLABS_API_KEY in .env to hear the stories; until then they play as text.",
);
