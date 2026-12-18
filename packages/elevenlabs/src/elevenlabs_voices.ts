import {
  type Performance,
  type Recording,
  type Take,
  type Voices,
  VoicesFailed,
  type VoicesFailure,
} from "@apuntador/application";
import { ElevenLabsClient, ElevenLabsError } from "@elevenlabs/elevenlabs-js";

export type ElevenLabsAccount = {
  readonly apiKey: string;
  readonly model: string;
  readonly voiceDesignModel: string;
  readonly url?: string;
  readonly retries?: number;
};

const AUDIO_FORMAT = "mp3_44100_128";
const AUDIO_MEDIA_TYPE = "audio/mpeg";

// The free plan performs two requests at once and answers 429 to a third:
// https://elevenlabs.io/docs/overview/models#concurrency-and-priority
const MOST_PERFORMANCES_AT_ONCE = 2;

// A voice is designed from a sample of 100 to 1000 characters:
// https://elevenlabs.io/docs/api-reference/text-to-voice/design
const SHORTEST_DESIGN_SAMPLE = 100;
const LONGEST_DESIGN_SAMPLE = 1000;

const MODELS_THAT_FOLLOW_AUDIO_TAGS = /^eleven_v[3-9]/;

const FAILURES_ELEVENLABS_NAMES: Readonly<Record<string, VoicesFailure>> = {
  quota_exceeded: "out-of-credits",
  insufficient_credits: "out-of-credits",
  voice_limit_reached: "not-on-this-plan",
  voice_not_found: "voice-not-found",
};

const FAILURES_BY_HTTP_STATUS: Readonly<Record<number, VoicesFailure>> = {
  401: "key-refused",
  402: "not-on-this-plan",
  404: "voice-not-found",
  429: "too-many-requests",
};

export class ElevenLabsVoices implements Voices {
  readonly areAvailable = true;
  readonly #client: ElevenLabsClient;
  readonly #account: ElevenLabsAccount;
  readonly #waitingToPerform: (() => void)[] = [];
  #performancesUnderWay = 0;

  constructor(account: ElevenLabsAccount) {
    this.#account = account;
    this.#client = new ElevenLabsClient({
      apiKey: account.apiKey,
      ...(account.url === undefined ? {} : { baseUrl: account.url }),
      ...(account.retries === undefined ? {} : { maxRetries: account.retries }),
    });
  }

  async perform(performance: Performance): Promise<Recording> {
    await this.#aTurnToPerform();
    try {
      const audio = await this.#client.textToSpeech.convert(performance.voice, {
        text: this.#whatTheVoiceIsSent(performance),
        modelId: this.#account.model,
        languageCode: performance.language,
        outputFormat: AUDIO_FORMAT,
      });
      return { audio: await new Response(audio).bytes(), mediaType: AUDIO_MEDIA_TYPE };
    } catch (failure) {
      throw voicesFailedFrom(failure);
    } finally {
      this.#giveTheTurnOn();
    }
  }

  async audition(voiceDescription: string, sample: string): Promise<readonly Take[]> {
    try {
      const designed = await this.#client.textToVoice.design({
        voiceDescription,
        modelId: this.#account.voiceDesignModel as "eleven_ttv_v4",
        text: longEnoughToDesignFrom(sample),
        outputFormat: AUDIO_FORMAT,
      });
      return designed.previews.map((preview) => ({
        id: preview.generatedVoiceId,
        sample: {
          audio: Uint8Array.fromBase64(preview.audioBase64),
          mediaType: AUDIO_MEDIA_TYPE,
        },
      }));
    } catch (failure) {
      throw voicesFailedFrom(failure);
    }
  }

  async keep(take: string, name: string, voiceDescription: string): Promise<string> {
    try {
      const voice = await this.#client.textToVoice.create({
        voiceName: name,
        voiceDescription,
        generatedVoiceId: take,
      });
      return voice.voiceId;
    } catch (failure) {
      throw voicesFailedFrom(failure);
    }
  }

  #whatTheVoiceIsSent(performance: Performance): string {
    const followsAudioTags = MODELS_THAT_FOLLOW_AUDIO_TAGS.test(this.#account.model);
    if (performance.delivery === undefined || !followsAudioTags) return performance.text;
    return `[${performance.delivery}] ${performance.text}`;
  }

  async #aTurnToPerform(): Promise<void> {
    if (this.#performancesUnderWay < MOST_PERFORMANCES_AT_ONCE) {
      this.#performancesUnderWay += 1;
      return;
    }
    await new Promise<void>((turn) => this.#waitingToPerform.push(turn));
  }

  #giveTheTurnOn(): void {
    const next = this.#waitingToPerform.shift();
    if (next === undefined) this.#performancesUnderWay -= 1;
    else next();
  }
}

function longEnoughToDesignFrom(sample: string): string {
  let saidAgain = sample;
  while (saidAgain.length < SHORTEST_DESIGN_SAMPLE) saidAgain = `${saidAgain} ${sample}`;
  return saidAgain.slice(0, LONGEST_DESIGN_SAMPLE);
}

function voicesFailedFrom(failure: unknown): VoicesFailed {
  if (failure instanceof VoicesFailed) return failure;
  if (!(failure instanceof ElevenLabsError)) {
    return new VoicesFailed(
      "unavailable",
      failure instanceof Error ? failure.message : String(failure),
    );
  }
  const said = whatElevenLabsSaid(failure.body);
  const reason =
    FAILURES_ELEVENLABS_NAMES[said.status ?? ""] ??
    FAILURES_BY_HTTP_STATUS[failure.statusCode ?? 0] ??
    "unavailable";
  return new VoicesFailed(reason, said.message ?? failure.message);
}

function whatElevenLabsSaid(body: unknown): { status?: string; message?: string } {
  const detail = isRecord(body) ? body.detail : undefined;
  if (typeof detail === "string") return { message: detail };
  if (!isRecord(detail)) return {};
  return {
    ...(typeof detail.status === "string" ? { status: detail.status } : {}),
    ...(typeof detail.message === "string" ? { message: detail.message } : {}),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
