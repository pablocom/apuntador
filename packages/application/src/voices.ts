export type Performance = {
  readonly voice: string;
  readonly text: string;
  readonly delivery?: string;
  readonly language: string;
};

export type Recording = { readonly audio: Uint8Array; readonly mediaType: "audio/mpeg" };

export type Take = { readonly id: string; readonly sample: Recording };

export type VoicesFailure =
  | "no-api-key"
  | "key-refused"
  | "out-of-credits"
  | "voice-not-found"
  | "not-on-this-plan"
  | "too-many-requests"
  | "unavailable";

export class VoicesFailed extends Error {
  readonly reason: VoicesFailure;

  constructor(reason: VoicesFailure, detail: string) {
    super(detail);
    this.name = "VoicesFailed";
    this.reason = reason;
  }
}

export interface Voices {
  readonly areAvailable: boolean;
  perform(performance: Performance): Promise<Recording>;
  audition(voiceDescription: string, sample: string): Promise<readonly Take[]>;
  keep(take: string, name: string, voiceDescription: string): Promise<string>;
}

export interface Recordings {
  find(performance: Performance): Promise<Recording | undefined>;
  keep(performance: Performance, recording: Recording): Promise<void>;
}

export type Casting = Readonly<Record<string, string>>;

export interface Castings {
  of(storyId: string): Promise<Casting>;
  cast(storyId: string, role: string, voice: string): Promise<void>;
}
