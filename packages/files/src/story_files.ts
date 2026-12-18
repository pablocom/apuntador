import { join } from "node:path";
import type { Library, StoryFile } from "@apuntador/application";
import type { Problem } from "@apuntador/domain";
import { LineCounter, parseDocument } from "yaml";

const FILE_EXTENSION = ".yaml";
const STORY_FILES = new Bun.Glob(`*${FILE_EXTENSION}`);

export class StoryFiles implements Library {
  readonly #directory: string;

  constructor(directory: string) {
    this.#directory = directory;
  }

  async storyIds(): Promise<readonly string[]> {
    const fileNames = await Array.fromAsync(STORY_FILES.scan({ cwd: this.#directory }));
    return fileNames.map((fileName) => fileName.slice(0, -FILE_EXTENSION.length)).sort();
  }

  async file(storyId: string): Promise<StoryFile | undefined> {
    const isHeld = (await this.storyIds()).includes(storyId);
    if (!isHeld) return undefined;

    const yaml = await Bun.file(join(this.#directory, `${storyId}${FILE_EXTENSION}`)).text();
    return storyFileFrom(yaml);
  }
}

export function storyFileFrom(yaml: string): StoryFile {
  const lines = new LineCounter();
  const document = parseDocument(yaml, { lineCounter: lines, prettyErrors: false });

  const firstError = document.errors[0];
  if (firstError !== undefined) {
    const { line, col } = lines.linePos(firstError.pos[0]);
    return notYaml(`line ${line}, column ${col}`, firstError.message);
  }
  try {
    return { kind: "draft", draft: document.toJS() };
  } catch (failure) {
    return notYaml("the whole file", failure instanceof Error ? failure.message : String(failure));
  }
}

function notYaml(at: string, reason: string): StoryFile {
  const problem: Problem = {
    severity: "error",
    code: "not-yaml",
    at,
    message: `The file is not valid YAML: ${reason}.`,
    hint: "Fix the YAML there, then check the story again.",
  };
  return { kind: "not-yaml", problem };
}
