import { type Recording, type Take, type Voices, VoicesFailed } from "./voices.ts";

export class NoVoices implements Voices {
  readonly areAvailable = false;

  perform(): Promise<Recording> {
    return Promise.reject(noApiKey());
  }

  audition(): Promise<readonly Take[]> {
    return Promise.reject(noApiKey());
  }

  keep(): Promise<string> {
    return Promise.reject(noApiKey());
  }
}

function noApiKey(): VoicesFailed {
  return new VoicesFailed("no-api-key", "No ElevenLabs API key is set, so nothing can be voiced.");
}
