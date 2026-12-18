type Answer = { readonly status: number; readonly body: unknown };

export type RequestReceived = {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly apiKey: string | null;
  readonly body: unknown;
};

export class FakeElevenLabs {
  readonly requests: RequestReceived[] = [];
  mostPerformancesAtOnce = 0;
  #performancesUnderWay = 0;
  #answerToEverything: Answer | undefined;
  #untilLetGo: Promise<void> = Promise.resolve();
  #letGo: (() => void) | undefined;
  readonly #server: Bun.Server<undefined>;

  private constructor() {
    this.#server = Bun.serve({
      port: 0,
      routes: {
        "/v1/text-to-speech/:voice": { POST: (request) => this.#perform(request) },
        "/v1/text-to-voice/design": { POST: (request) => this.#design(request) },
        "/v1/text-to-voice": { POST: (request) => this.#keep(request) },
      },
      fetch: () => new Response("The fake ElevenLabs has no such endpoint.", { status: 404 }),
    });
  }

  static start(): FakeElevenLabs {
    return new FakeElevenLabs();
  }

  get url(): string {
    return this.#server.url.origin;
  }

  async stop(): Promise<void> {
    this.letPerformancesGo();
    await this.#server.stop(true);
  }

  answeringEverythingWith(status: number, body: unknown): this {
    this.#answerToEverything = { status, body };
    return this;
  }

  holdingPerformancesBack(): this {
    this.#untilLetGo = new Promise((letGo) => {
      this.#letGo = letGo;
    });
    return this;
  }

  letPerformancesGo(): void {
    this.#letGo?.();
  }

  async #perform(request: Bun.BunRequest<"/v1/text-to-speech/:voice">): Promise<Response> {
    const received = await this.#receive(request);
    if (this.#answerToEverything !== undefined) return answered(this.#answerToEverything);
    this.#performancesUnderWay += 1;
    this.mostPerformancesAtOnce = Math.max(this.mostPerformancesAtOnce, this.#performancesUnderWay);
    await this.#untilLetGo;
    this.#performancesUnderWay -= 1;
    const spoken = (received.body as { text: string }).text;
    return new Response(`${request.params.voice} says: ${spoken}`, {
      headers: { "content-type": "audio/mpeg" },
    });
  }

  async #design(request: Request): Promise<Response> {
    const received = await this.#receive(request);
    if (this.#answerToEverything !== undefined) return answered(this.#answerToEverything);
    const sample = (received.body as { text: string }).text;
    return Response.json({
      text: sample,
      previews: [
        {
          generated_voice_id: "generated-1",
          audio_base_64: btoa("the first take"),
          media_type: "audio/mpeg",
          duration_secs: 3,
        },
        {
          generated_voice_id: "generated-2",
          audio_base_64: btoa("the second take"),
          media_type: "audio/mpeg",
          duration_secs: 3,
        },
      ],
    });
  }

  async #keep(request: Request): Promise<Response> {
    await this.#receive(request);
    if (this.#answerToEverything !== undefined) return answered(this.#answerToEverything);
    return Response.json({ voice_id: "voice-kept-by-elevenlabs" });
  }

  async #receive(request: Request): Promise<RequestReceived> {
    const url = new URL(request.url);
    const received = {
      method: request.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      apiKey: request.headers.get("xi-api-key"),
      body: await request.json(),
    };
    this.requests.push(received);
    return received;
  }
}

function answered(answer: Answer): Response {
  return Response.json(answer.body, { status: answer.status });
}
