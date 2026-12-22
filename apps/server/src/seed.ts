import type { ShareRole } from "@docx/editor";
import { importFile } from "./import.ts";
import type { Store } from "./store.ts";

export const DEMO_PASSWORD = "docx-demo-2026";
/** Visitors share the demo accounts, so nobody may delete these two for everyone else. */
export const SAMPLE_IDS = ["5a3f0c1e-0000-4000-8000-000000000001", "5a3f0c1e-0000-4000-8000-000000000002"] as const;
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

/** Adds whichever demo people and sample documents are missing. */
export async function seed(store: Store) {
  const ids: string[] = [];
  for (const { email, name } of PEOPLE) {
    ids.push((await store.findByEmail(email) ?? await store.createUser(email, name, DEMO_PASSWORD)).id);
  }
  const [maya, arjun, lena] = ids as [string, string, string];
  const create = async (id: string, owner: string, name: string, markdown: string, shares: [string, ShareRole][]) => {
    if (await store.getRole(owner, id)) return;
    const { title, ydoc } = await importFile(new File([markdown], name));
    await store.createDoc(owner, title, ydoc, id);
    for (const [person, role] of shares) await store.share(id, person, role);
  };
  await create(SAMPLE_IDS[0], maya, "Support handover plan.md", HANDOVER, [[arjun, "editor"], [lena, "viewer"]]);
  await create(SAMPLE_IDS[1], arjun, "Hiring rubric for engineers.md", RUBRIC, [[maya, "viewer"]]);
}
