"use client";
import { useEffect } from "react";

/** The free server sleeps when idle, so it is woken while the visitor is still reading or typing. */
export function WakeServer() {
  useEffect(() => void fetch("/api/health").catch(() => {}), []);
  return null;
}
