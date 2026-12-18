import { join } from "node:path";
import { authoringServer } from "@apuntador/authoring";
import { StoryFiles } from "@apuntador/files";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const repository = join(import.meta.dir, "../../..");

const server = authoringServer({
  library: new StoryFiles(join(repository, "stories")),
  formatGuide: await Bun.file(join(repository, "docs/story-format.md")).text(),
});

await server.connect(new StdioServerTransport());
