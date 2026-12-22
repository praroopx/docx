import { HttpError } from "./errors.ts";
import { importFile } from "./import.ts";
import type { Store } from "./store.ts";

export const DEMO_PASSWORD = "docx-demo-2026";
const PEOPLE = [
  { email: "maya@example.com", name: "Maya Rao" },
  { email: "arjun@example.com", name: "Arjun Mehta" },
  { email: "lena@example.com", name: "Lena Fischer" },
];

const HANDOVER = `# Support handover plan

From January the evening queue moves to the Bengaluru team. This page covers who picks up what, and how we avoid dropping a customer during the switch.

## Before the switch

- Every open ticket gets a **named owner** and a one-line summary
- Arjun shadows two evening shifts
- Billing questions stay with the current team for the first week

## On the day

Both teams stay online for the first two hours. If a customer has been waiting since the morning, they go first, whatever the priority says.

1. Post in the support channel when you take the queue
2. Read the summary before you reply
`;
const RUBRIC = `# Hiring rubric for engineers

Score each area from 1 to 4, and write down *what you saw*, not how you felt about it.

- **Problem solving:** did they ask what mattered before starting?
- **Code:** could a teammate change it next month?
- **Communication:** did they explain a trade-off clearly?
`;

/** Adds the demo people and two shared documents. Does nothing if they already exist. */
export async function seed(store: Store) {
  if (await store.findByEmail(PEOPLE[0]!.email)) return;
  const ids: string[] = [];
  for (const { email, name } of PEOPLE) {
    try {
      ids.push((await store.createUser(email, name, DEMO_PASSWORD)).id);
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      ids.push((await store.findByEmail(email))!.id);
    }
  }
  const [maya, arjun, lena] = ids as [string, string, string];
  const create = async (owner: string, name: string, markdown: string) => {
    const { title, ydoc } = await importFile(new File([markdown], name));
    return store.createDoc(owner, title, ydoc);
  };
  const handover = await create(maya, "Support handover plan.md", HANDOVER);
  await store.share(handover, arjun, "editor");
  await store.share(handover, lena, "viewer");
  const rubric = await create(arjun, "Hiring rubric for engineers.md", RUBRIC);
  await store.share(rubric, maya, "viewer");
}
