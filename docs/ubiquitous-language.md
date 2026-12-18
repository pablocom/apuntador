# Apuntador: Ubiquitous Language

Apuntador keeps **one term per concept** across conversations, docs, the story format and code.

## Rules

1. **One concept, one term.** Don't use the words in the _Avoid_ column.
2. The story format uses the same terms as the code, in `snake_case`: an option's `goes_to`, a decision's `on_timeout`.
3. A new term enters this document **before** it enters the code or the format.

## How the core terms relate

```mermaid
flowchart LR
    Story -- has a --> Cast
    Cast -- of --> Role
    Story -- is made of --> Beat
    Beat -- holds --> Line
    Role -- says --> Line
    Beat -- ends in a --> Decision
    Beat -- or in an --> Ending
    Decision -- offers --> Option
    Option -- makes --> Effect
    Effect -- changes --> Memory
    Memory -- answers --> Condition
    Condition -- locks --> Option
    Playthrough -- keeps --> Memory
    Playthrough -- shows a --> Moment
    Casting -- gives each --> Role
    Casting -- a --> Voice
    Voice -- performs a line into a --> Recording
```

## Writing a story

| Term                  | Meaning                                                                                                                       | Avoid                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| **Story**             | A complete piece of interactive fiction: its cast, what it remembers and its beats. One file.                                 | game, script, spec            |
| **Draft**             | A story as its author wrote it, before it has been read. It may have problems.                                                | document, input               |
| **Library**           | The stories kept together, one file each, in `stories/`.                                                                      | repository, catalogue, store  |
| **Beat**              | A run of lines that ends one way: in a decision, by going to another beat, by a route, or in an ending.                       | scene, node, passage, knot    |
| **Opening beat**      | The beat every playthrough starts in.                                                                                         | start, root                   |
| **Line**              | One thing one role says: its text and, when it needs one, its delivery. Narration is a line too.                              | dialogue, sentence            |
| **Text**              | The words of a line that are spoken, and nothing else.                                                                        | content                       |
| **Delivery**          | A direction for how a line is spoken, like "barely audible". It is kept apart from the text, so no voice ever reads it aloud. | emotion, tag, stage direction |
| **Conditional line**  | A line said only when its condition holds. It is how a story calls back to what the player did.                               | callback                      |
| **Role**              | Someone who speaks in a story: a name and a voice description.                                                                | character, speaker, actor     |
| **Narrator**          | The role whose lines are shown as prose, without a name. A story has at most one.                                             |                               |
| **Cast**              | The roles of a story.                                                                                                         | characters                    |
| **Voice description** | Prose that says how a role sounds: age, accent, pace, temper. A voice is designed from it.                                    | prompt                        |

## Decisions and their consequences

| Term               | Meaning                                                                                                                                                           | Avoid                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| **Decision**       | The point where a beat stops and offers its options.                                                                                                              | choice, question, prompt |
| **Option**         | One thing the player can pick at a decision: a label, its effects and the beat it goes to.                                                                        | choice, answer           |
| **Requirement**    | The condition an option needs to be picked.                                                                                                                       | gate, guard              |
| **Locked option**  | An option whose requirement doesn't hold. It is offered, so the player sees the way was there, but it can't be picked.                                            | hidden, disabled         |
| **Timed decision** | A decision with a number of seconds. When they run out, its timeout option is picked.                                                                             | timer, countdown         |
| **Flag**           | Something a story remembers happened, set or not, like having told the truth.                                                                                     | boolean, variable, fact  |
| **Meter**          | A number a story keeps between two bounds, like the minutes lost.                                                                                                 | counter, stat, variable  |
| **Memory**         | What a playthrough remembers at a point: the flags that are set and where each meter stands.                                                                      | state, variables         |
| **Effect**         | A change an option makes to the memory: it sets or clears a flag, or raises or lowers a meter.                                                                    | action, mutation         |
| **Condition**      | A question about the memory: whether a flag is set, or a meter is at least or at most a level, alone or combined with all, any and not.                           | predicate, expression    |
| **Route**          | A way out of a beat that is taken when its condition holds. A beat with routes takes the first whose condition holds, and otherwise its last one, which has none. | branch, switch           |
| **Ending**         | A beat where the story stops. It has a title.                                                                                                                     | game over, leaf          |

## Playing

| Term            | Meaning                                                                                                    | Avoid                     |
| --------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------- |
| **Player**      | The person playing.                                                                                        | user, reader              |
| **Stage**       | The web app a story is played on.                                                                          | player, client, front end |
| **Playthrough** | One run through a story from its opening beat: the options picked so far, the beats passed and the memory. | session, run, game        |
| **Moment**      | What a playthrough has to show now: the lines to perform, and the decision or ending they lead to.         | step, screen, state       |

## Checking

| Term                  | Meaning                                                                                                                                                    | Avoid                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| **Reading a story**   | Turning a draft into a story, or into the problems that stop it. Nothing else makes a story.                                                               | parsing, loading, validating |
| **Problem**           | Something wrong with a draft: where it is, what is wrong, and a hint for fixing it. An **error** stops the story from being played. A **warning** doesn't. | issue, violation, diagnostic |
| **Story map**         | Every beat of a story and the ways between them.                                                                                                           | graph, flowchart, tree       |
| **Walk**              | Playing a story by a list of options, with no stage, to read what a player would be shown.                                                                 | simulation, dry run          |
| **Spoken characters** | The characters a voice is asked to speak: a line's text and its delivery. Voices are paid for by them.                                                     | length, tokens               |

## Voices

| Term            | Meaning                                                                                                                                                                       | Avoid                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| **Voice**       | A voice in an ElevenLabs account that can perform lines.                                                                                                                      | speaker, model                |
| **Audition**    | Designing a few candidate voices for a role from its voice description, to hear before casting one.                                                                           | preview, generation           |
| **Take**        | One candidate voice of an audition, with a sample of it speaking the role's own lines.                                                                                        | preview, candidate            |
| **Casting**     | Which voice plays each role of a story. It belongs to one account, so it is never committed. **Casting a role** keeps a take as a voice in the account and gives it the role. | mapping, assignment           |
| **Performance** | A line as a voice is asked to speak it: the voice, the text, the delivery and the story's language.                                                                           | request, synthesis, TTS call  |
| **Recording**   | The audio of a performance. It is kept, so a performance is paid for once.                                                                                                    | audio file, cache entry, clip |
| **Voicing**     | Whether the stage can perform lines at all. Without an API key a story is read, not heard.                                                                                    | audio mode, TTS enabled       |
