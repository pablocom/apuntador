# Apuntador

A stage for interactive stories. You write a story as one YAML file: beats, lines, decisions and their consequences. Apuntador reads it, checks that it plays, and performs it in the browser with voices made by [ElevenLabs](https://elevenlabs.io). An MCP server lets an AI agent write stories in the format and check its own work.

_Apuntador_ is Spanish for the prompter, the person in the box at the front of the stage who whispers the lines.

It comes with one story, **Night Shift**: Madrid, the fourth night of a heat wave. You are Seven, a triage unit in a public emergency room that has run out of beds. A nurse hands you an order she can't carry out herself. Three decisions, two of them timed, and three endings. It takes about five minutes.

![A timed decision in Night Shift](docs/screenshots/decision.png)

The ending shows the beats you passed and keeps the rest blank, so you know what another playthrough would find.

![The ending screen, with the beats not seen kept blank](docs/screenshots/ending.png)

This is a test project, built to try ElevenLabs text to speech and voice design. Night Shift is an original story in its own world.

## Run it

You need [Bun](https://bun.sh) 1.4 or later.

```sh
bun install
cp .env.example .env    # then put your ElevenLabs API key in it
bun start
```

Open <http://127.0.0.1:4173>.

Without a key the stage still works: the story plays as text, at reading pace.

### Your ElevenLabs key

Create a key at <https://elevenlabs.io/app/settings/api-keys> and put it in `.env`. That file is git-ignored, and the key never leaves the server process: the browser only ever asks the stage for the recording of a line.

- Restrict the key to **Text to Speech** (access), **Voice Generation** (access) and **Voices** (write, to keep the take you cast), and give it a credit limit.
- The free plan is enough. Night Shift is about 4,400 spoken characters across all its paths, and one playthrough is about 2,000. Each line is recorded once and kept in `var/recordings/`, so playing again costs nothing.
- The free plan can't use Voice Library voices through the API, so Apuntador designs its own. On a story's page, audition each role: ElevenLabs designs voices from the role's description, you listen to the takes, and you cast the one you like. Night Shift has three roles, and the free plan has three custom voice slots.
- If you already have voices in your account, cast one by its voice id instead.

![Auditioning a role](docs/screenshots/casting.png)

`var/` is git-ignored. Recordings made on the free plan are for non-commercial use and need attribution to ElevenLabs, so they are not part of this repository.

## Write a story with an agent

The repository registers an MCP server in `.mcp.json`, so Claude Code picks it up when you open the project. Any other MCP client can start it with `bun apps/mcp/src/main.ts`, or reach it over HTTP at `http://127.0.0.1:4173/mcp` while the stage is running.

| Tool           | What it tells the agent                                                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `story_format` | The [format guide](docs/story-format.md): every key, the rules, advice on writing for voices, and a complete example.                                                                   |
| `story_list`   | The stories in `stories/`, and which of them have errors.                                                                                                                               |
| `story_check`  | Every problem in a story, with where it is and how to fix it. For a story that reads: its beats, its endings, the shortest way to each ending and the spoken characters each one costs. |
| `story_map`    | The shape of the story: each beat and the ways out of it.                                                                                                                               |
| `story_walk`   | One path, told the way a player hears it: lines, deliveries, consequences, locked options, the ending.                                                                                  |

Each tool takes a story from the library or a draft as YAML text. They only read: none of them writes a file or spends credits. Try:

> Write a ten-minute story for Apuntador about a lighthouse keeper who gets one phone call. Call story_format first, save it in stories/, and keep checking it until story_check finds nothing.

The reader is strict so that an agent's mistakes come back as instructions. It catches a beat nothing reaches, a decision that changes nothing, a flag nothing reads, an option that can never unlock, a typo in a key (with the nearest name), and a stage direction left in a line's text, where a voice would read it aloud.

## Design

What runs, and what talks to what:

```mermaid
flowchart LR
    player(["Player's browser"])
    agent(["AI agent"])
    elevenlabs(["ElevenLabs"])

    subgraph apuntador["Apuntador, on your computer"]
        stage["Stage<br/>web player and HTTP API"]
        tools["Authoring tools<br/>MCP server"]
        stories[("stories/<br/>YAML files")]
        kept[("var/<br/>recordings and casting")]
    end

    player -- "plays a story" --> stage
    agent -- "writes a story" --> stories
    agent -- "checks it" --> tools
    stage -- "reads" --> stories
    tools -- "reads" --> stories
    stage -- "keeps" --> kept
    stage -- "designs voices, performs lines" --> elevenlabs
```

In the code, the packages depend on each other like this:

```mermaid
flowchart LR
    stage["apps/stage<br/>web player, HTTP API, /mcp"] --> application
    mcp["apps/mcp<br/>MCP over stdio"] --> authoring
    stage --> authoring["packages/authoring<br/>MCP tools"]
    authoring --> application
    stage --> elevenlabs["packages/elevenlabs"]
    stage --> files["packages/files"]
    mcp --> files
    elevenlabs --> application["packages/application<br/>use cases and ports"]
    files --> application
    application --> domain["packages/domain<br/>stories, reading, playthroughs"]
```

Dependencies point inward.

- **`domain`** has no dependencies and does no I/O; its `tsconfig` gives it no runtime types, so it can't. `readStory` is the only way to get a `Story`, and it either returns one that is known to play or the list of problems. To know that it plays, the reader explores every memory a playthrough can be in. A `Playthrough` is immutable: picking an option gives the next one.
- **`application`** holds the use cases and the ports they need: a `Library` of stories, `Voices`, `Recordings` and `Castings`.
- **`files`** and **`elevenlabs`** implement the ports. **`authoring`** is the MCP server, a second way in beside the HTTP API.
- **`apps/stage`** wires them together and serves the player. The browser reads and plays the story with the same domain code the server checks it with.

The words in the code are the ones in the [ubiquitous language](docs/ubiquitous-language.md).

Things the stage is careful about:

- **The key.** It is read from `.env` by the server and sent only to ElevenLabs.
- **Credits.** The stage performs only lines that exist in a story of the library, never text a request brings. A line is recorded once. It listens on `127.0.0.1` only, and refuses requests that another site makes from your browser, so a web page can't spend your credits.
- **The free plan.** At most two requests to ElevenLabs run at once.

## Testing

```sh
bun run verify    # format, lint, types, tests
```

| Kind        | What it covers                                                                                           | How                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Unit        | The domain: reading drafts, memory, playthroughs, maps, walks. The use cases.                            | Test data builders; in-memory fakes of the ports.                         |
| Integration | Story, recording and casting files. The ElevenLabs adapter.                                              | Temporary directories; a fake ElevenLabs HTTP server on a local port.     |
| Component   | The stage's HTTP API. The MCP server.                                                                    | Real HTTP requests to the routes; an MCP client, in memory and over HTTP. |
| Stories     | Night Shift reads without warnings and reaches its three endings. The example in the format guide reads. | The real files in this repository.                                        |

Tests are written first and named after the behavior they show. The screens of the web player have no automated tests; the logic they use does.

## What it was built on

On designing MCP tools for agents:

- Anthropic, [Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)
- Philipp Schmid, [MCP is Not the Problem, It's your Server](https://www.philschmid.de/mcp-best-practices)
- Block, [Block's Playbook for Designing MCP Servers](https://engineering.block.xyz/blog/blocks-playbook-for-designing-mcp-servers)

These shaped the server: a few tools named for the author's workflow, answers written as prose an agent can act on, errors that say what to do next, read-only annotations, and short instructions on how the tools fit together.

On the shape of choice-based stories:

- Sam Kabo Ashwell, [Standard Patterns in Choice-Based Games](https://heterogenoustasks.wordpress.com/2015/01/26/standard-patterns-in-choice-based-games/)
- Emily Short, [Beyond Branching](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/)
- inkle, [Writing with ink](https://github.com/inkle/ink/blob/master/Documentation/WritingWithInk.md)

Night Shift is a gauntlet with a little state: the beats converge, and flags and one meter carry what you did into later lines and into the ending.

## Licence

[MIT](LICENSE) for the code and the story. The typefaces are Alegreya and Alegreya Sans by Huerta Tipográfica, under the SIL Open Font License.
