import type { ReactNode } from "react";
import { Workspace } from "@/components/workspace";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <Workspace>{children}</Workspace>;
}
