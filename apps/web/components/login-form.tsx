"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { WakeServer } from "./wake-server";

// Public on purpose: these accounts exist so reviewers can try sharing without signing up.
const DEMO_PASSWORD = "docx-demo-2026";
const DEMO = [
  { name: "Maya", email: "maya@example.com", color: "var(--maya)" },
  { name: "Arjun", email: "arjun@example.com", color: "var(--arjun)" },
  { name: "Lena", email: "lena@example.com", color: "var(--lena)" },
];

export function LoginForm({ startWithSignUp }: { startWithSignUp: boolean }) {
  const router = useRouter();
  const [signUp, setSignUp] = useState(startWithSignUp);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);

  async function enter(path: string, body: object) {
    setBusy(true);
    setError("");
    const timer = setTimeout(() => setSlow(true), 4000);
    try {
      await api("POST", path, body);
      router.push("/docs");
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    } finally {
      clearTimeout(timer);
      setSlow(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void enter(signUp ? "/signup" : "/session", Object.fromEntries(new FormData(event.currentTarget)));
  }

  return (
    <main className="login">
      <WakeServer />
      <Link className="brand" href="/">Docx</Link>
      <h1>{signUp ? "Create your account" : "Log in"}</h1>
      <form onSubmit={submit}>
        {signUp && (
          <label>
            Name
            <input name="name" autoComplete="name" required maxLength={60} />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete={signUp ? "new-password" : "current-password"} required minLength={signUp ? 8 : undefined} maxLength={128} />
          {signUp && <small>At least 8 characters</small>}
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary large" disabled={busy}>{busy ? "One moment" : signUp ? "Create account" : "Log in"}</button>
      </form>
      <p>
        {signUp ? "Already have an account?" : "New here?"}{" "}
        <button className="link" onClick={() => { setSignUp(!signUp); setError(""); }}>{signUp ? "Log in" : "Create an account"}</button>
      </p>
      <p role="status">{slow && "The server is waking up. This can take up to a minute."}</p>
      <section className="demo">
        <h2>Just looking? Use a demo account</h2>
        <div>
          {DEMO.map((person) => (
            <button key={person.email} className="btn quiet" disabled={busy} onClick={() => enter("/session", { email: person.email, password: DEMO_PASSWORD })}>
              <span className="av" style={{ background: person.color }}>{person.name[0]}</span>
              {person.name}
            </button>
          ))}
        </div>
        <p>To see live editing, open a second browser profile and log in as someone else.</p>
      </section>
    </main>
  );
}
