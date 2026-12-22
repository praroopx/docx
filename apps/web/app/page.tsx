import Link from "next/link";
import { WakeServer } from "@/components/wake-server";

const tag = (name: string, color: string) => (
  <span className="caret still" style={{ "--c": color } as React.CSSProperties}>
    <b>{name}</b>
  </span>
);

export default function Landing() {
  return (
    <main className="landing">
      <WakeServer />
      <header>
        <span className="brand">Docx</span>
        <Link className="btn quiet" href="/login">Log in</Link>
      </header>
      <section>
        <div>
          <h1>Write it together, in one place.</h1>
          <p>Open a draft or import a file, invite people, and see every edit as it happens. You decide who can edit and who can only read.</p>
          <Link className="btn primary large" href="/login?new">Create an account</Link>
        </div>
        <div className="sample" aria-hidden="true">
          <strong>Support handover plan</strong>
          <p>Every open ticket gets a named owner{tag("Arjun", "var(--arjun)")} and a one-line summary.</p>
          <p>
            <span className="sel" style={{ "--c": "var(--lena)" } as React.CSSProperties}>Customers waiting since the morning go first</span>
            {tag("Lena", "var(--lena)")}
          </p>
        </div>
      </section>
      <footer>Made by <a href="https://github.com/praroopx">Praroop Anand</a></footer>
    </main>
  );
}
