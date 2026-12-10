export interface Template {
  name: string;
  description: string;
  text: string;
}

export const TEMPLATES: Template[] = [
  {
    name: "Meeting notes",
    description: "Agenda, decisions and next steps",
    text: `# Meeting notes

**Date:**
**Present:**

## Agenda

1. 

## Decisions

- 

## Next steps

- [ ] 
`,
  },
  {
    name: "Project README",
    description: "What it is, how to install and use it",
    text: `# Project name

One sentence on what this does and who it is for.

## Install

\`\`\`sh
npm install
\`\`\`

## Use

\`\`\`ts
import { thing } from "project";
\`\`\`

## Contributing

> [!NOTE]
> Open an issue before starting on a large change.
`,
  },
  {
    name: "Decision record",
    description: "The options, the choice and the reasons",
    text: `# Decision: 

**Status:** Proposed

## Context

What is the problem, and why now?

## Options

| Option | For | Against |
| --- | --- | --- |
|  |  |  |

## Decision

## Consequences

`,
  },
];
