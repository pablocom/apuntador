import type { VoicesFailure } from "@apuntador/application";
import { StageProblem } from "./stage_api.ts";

const WHAT_TO_DO_ABOUT: Readonly<Record<VoicesFailure, string>> = {
  "no-api-key": "No ElevenLabs API key is set. Put yours in .env and start the stage again.",
  "key-refused":
    "ElevenLabs refused the key. Check ELEVENLABS_API_KEY in .env, and that the key may use Text to Speech, Voices and Voice Generation.",
  "out-of-credits": "The ElevenLabs account is out of credits.",
  "voice-not-found": "ElevenLabs has no such voice in this account. Cast the role again.",
  "not-on-this-plan": "The ElevenLabs plan doesn't allow this.",
  "too-many-requests": "ElevenLabs is busy. Try again in a moment.",
  unavailable: "ElevenLabs can't be reached.",
};

export function explained(failure: unknown): string {
  if (!(failure instanceof StageProblem))
    return "The stage didn't answer. Check that it is still running.";
  if (failure.reason === undefined || failure.reason === "no-api-key") {
    return failure.reason === undefined ? failure.message : WHAT_TO_DO_ABOUT[failure.reason];
  }
  return `${WHAT_TO_DO_ABOUT[failure.reason]} ElevenLabs said: “${failure.message}”`;
}
