# Coding style

Code explains itself. A reader understands what it does, and why it is shaped that way, from its structure and names alone.

## Naming

- Name things after what they mean in the domain, not how they are built: `overdueInvoices`, not `filteredList`. Use the project's ubiquitous language when it has one.
- A function name says everything the function does. If the honest name needs "and", split the function.
- Booleans read as questions: `isSettled`, `hasMembers`.
- No abbreviations beyond universal ones (`id`, `url`, `http`). The wider a name's scope, the more descriptive it is.
- When an expression needs explaining, extract it into a well-named variable or function.

## Structure

- Small functions, each at one level of abstraction. The top-level function reads like a summary of the steps.
- Guard clauses and early returns over nesting.
- Use types to make illegal states unrepresentable (discriminated unions, branded types, validating constructors) instead of scattering runtime checks.

## Design patterns

- Patterns are tools to keep in mind, not a goal. Don't go looking for places to fit them. Plain code is the default.
- Reach for one when a problem in front of you is the kind it solves, and using it makes the behavior more obvious: a strategy for interchangeable policies, a builder for objects with many optional parts.
- Default to the clearest structure. Give up clarity for performance only on a measured hot path or a known hard constraint. Keep the faster code contained behind a clear name.

## Comments

- Almost never. Before writing one, try to make it unnecessary by renaming, extracting or restructuring.
- Write one only for context the code cannot carry: an external constraint, a workaround for a third-party bug (with a link), a deliberate performance trade-off (with the measurement), or a surprising invariant.
- Never restate the code, narrate changes ("added X", "fixed Y") or leave commented-out code. History belongs in commit messages and PR bodies.
- Doc comments on public items only when the API is consumed outside the project, e.g. a published library.
- Leave existing comments alone unless they are wrong or your change makes them obsolete.
