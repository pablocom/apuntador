# Story format

A story is one YAML file in `stories/`, named after the story's id: `stories/last-train.yaml` holds the story `last-train`. The reader checks every rule below and says where a draft breaks one, so write the story, run `story_check`, and fix what it reports.

## A complete story

```yaml
format: 1
id: last-train
title: Last Train
language: en
synopsis: A night guard finds a passenger asleep on the last train of the night.

cast:
  narrator:
    name: Narrator
    narrates: true
    voice: A woman in her fifties from Madrid, speaking English with a light Spanish accent. Low, dry and unhurried, like someone who has worked nights for years.
  rafa:
    name: Rafa
    voice: A man in his early twenties from Madrid, speaking English with a Spanish accent. Hoarse from sleep, quick and defensive.

flags:
  woke-him-gently: You woke him gently.

meters:
  trust:
    label: Trust
    starts_at: 2
    min: 0
    max: 5

opens_with: platform

beats:
  platform:
    lines:
      - role: narrator
        text: The last train sits at the end of the line with its doors open. One passenger is still inside, asleep against the glass.
    decision:
      seconds: 15
      on_timeout: knock
      options:
        - id: sit-down
          label: Sit down across from him.
          effects:
            - set: woke-him-gently
            - raise: trust
              by: 2
          goes_to: awake
        - id: knock
          label: Knock on the glass.
          effects:
            - lower: trust
              by: 1
          goes_to: awake

  awake:
    lines:
      - role: rafa
        delivery: startled, half asleep
        text: I wasn't sleeping.
      - role: narrator
        when:
          flag: woke-him-gently
        text: He sees you sitting there, and his shoulders come down.
      - role: rafa
        text: Is this the end of the line?
    decision:
      options:
        - id: send-him-off
          label: “You have to get off.”
          goes_to: leaving
        - id: let-him-stay
          label: “The depot is warm. Nobody checks until six.”
          requires:
            meter: trust
            at_least: 3
          goes_to: staying

  leaving:
    lines:
      - role: rafa
        delivery: flat
        text: Fine. I'm going.
    goes_to: morning

  morning:
    lines: []
    routes:
      - when:
          flag: woke-him-gently
        goes_to: remembered
      - goes_to: forgotten

  staying:
    lines:
      - role: narrator
        text: You ride to the depot together and say nothing. At six he is gone, and the seat is still warm.
    ending:
      title: The Depot

  remembered:
    lines:
      - role: narrator
        text: The next night he is on the platform. He nods at you before he gets on.
    ending:
      title: A Nod

  forgotten:
    lines:
      - role: narrator
        text: You never see him again, and you could not say what he looked like.
    ending:
      title: Nobody
```

## Top level

| Key                 | Takes                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `format`            | The number `1`.                                                                          |
| `id`                | The story's id, the same as its file name without `.yaml`.                               |
| `title`, `synopsis` | Text shown on the title screen.                                                          |
| `language`          | The language the lines are written in, as a code like `en` or `es`. The voices speak it. |
| `cast`              | The roles, by id.                                                                        |
| `flags`             | Optional. The flags, as `id: label`.                                                     |
| `meters`            | Optional. The meters, by id.                                                             |
| `opens_with`        | The id of the beat the story opens with.                                                 |
| `beats`             | The beats, by id.                                                                        |

Every id is lowercase words joined by hyphens: `let-him-stay`. Unknown keys are errors, so a typo like `goes_too` is caught.

## Cast

Each role has a `name` and a `voice`. One role may have `narrates: true`; it is the narrator.

`voice` is a voice description of 20 to 1000 characters. A voice is designed from it, so say how the role sounds: age, gender, accent, pace and temper. Describe the sound, not the plot.

## Flags, meters and memory

A playthrough remembers flags that are set and the level of each meter.

- A flag is `id: label`. The label is shown to the player the moment the flag is set, so write it as a consequence: `You told her the truth.`
- A meter has a `label`, a level it `starts_at`, and a `min` and `max` it stays between.

## Beats

A beat has `lines` and exactly one way out.

A line has a `role`, a `text`, and optionally:

- `delivery`: how it is said, such as `whispering, close to tears`. It directs the voice and is not read aloud.
- `when`: a condition. The line is only said when it holds. This is how a later beat remembers an earlier pick.

The way out is one of:

| Key        | What happens                                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `decision` | The player picks one of its `options`.                                                                                       |
| `goes_to`  | The story goes on to that beat.                                                                                              |
| `routes`   | The story takes the first route whose `when` holds. The last route has no `when`. Only a beat with routes may have no lines. |
| `ending`   | The story ends, under the ending's `title`.                                                                                  |

An option has an `id`, a `label` the player reads, a `goes_to`, and optionally:

- `effects`: what picking it changes.
- `requires`: a condition. While it doesn't hold, the option is offered locked: the player sees it and can't pick it.

A decision with `seconds` and `on_timeout` is timed: when the time runs out, the option named in `on_timeout` is picked. That option can't have `requires`.

## Conditions and effects

| Condition                         | Holds when                  |
| --------------------------------- | --------------------------- |
| `flag: woke-him-gently`           | The flag is set.            |
| `meter: trust` with `at_least: 3` | The meter is at 3 or above. |
| `meter: trust` with `at_most: 1`  | The meter is at 1 or below. |
| `not: <condition>`                | The condition doesn't hold. |
| `all: [<condition>, ...]`         | Every one holds.            |
| `any: [<condition>, ...]`         | At least one holds.         |

| Effect                      | Does                                 |
| --------------------------- | ------------------------------------ |
| `set: woke-him-gently`      | Sets the flag.                       |
| `clear: woke-him-gently`    | Clears the flag.                     |
| `raise: trust` with `by: 2` | Raises the meter, up to its `max`.   |
| `lower: trust` with `by: 1` | Lowers the meter, down to its `min`. |

## What the reader checks

Errors stop a story from playing:

- A key is missing, has the wrong type or is not one the format knows.
- A beat, role, flag, meter or option is named that doesn't exist.
- A beat has no way out, or several.
- A beat can't be reached, or can't reach an ending.
- A line's text holds a direction in brackets, like `[sighs]`. Put it in `delivery`.
- Every option of a decision has `requires`, so a player could have nothing to pick.

Warnings let it play, and usually mark a slip:

- A flag nothing sets or nothing reads, a meter nothing moves or nothing reads.
- A decision whose options all lead to the same story.
- A line, a route or an option whose condition never holds.
- A role with no lines.

## Writing for voices

- Every line is spoken, and the narrator's lines too. Write what should be heard, in short sentences.
- Keep each line to a breath or two. Several short lines play better than one long one, and each line is one recording.
- Put how a line is said in `delivery`, never in the text. `He said angrily` in a narrator's line gets read aloud.
- Spell out what a voice might stumble on: `four in the morning`, not `4:00`; `ninety-one`, not `91`.
- Spoken characters are the budget. `story_check` counts them for the whole story and for the shortest way to each ending.

## Writing consequences

- Acknowledge a pick at once: the first lines of the next beat should sound different because of it.
- Bring it back later. Set a flag, then use `when` on a line two beats on, so the story remembers.
- Show what was missed. A locked option tells the player another playthrough would go differently.
- Set up a hard decision before asking for it: the player needs to know what each option costs.
- Use a timed decision when hesitating is itself an answer, and make `on_timeout` the option that says so.
- Three or four decisions and two or three endings are plenty for a scene. Converge the beats, and let memory carry the difference.
