"use client";

import { useState } from "react";

type State = "idle" | "pending" | "ok" | "error";

export function ContactForm({ strings }: { strings?: Record<string, string> }) {
  const [state, setState] = useState<State>("idle");
  const [status, setStatus] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!email || !message) {
      setState("error");
      setStatus("Add your email and a message so we can reply.");
      return;
    }
    setState("pending");
    setStatus("Sending your message…");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, message }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      setState("ok");
      setStatus("Message received. We reply by email.");
      form.reset();
    } catch {
      setState("error");
      setStatus("The message could not be sent. Check your connection and try again.");
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={onSubmit} noValidate>
      <label className="field">
        <span className="field-label">Your email</span>
        <input type="email" name="email" required autoComplete="email" placeholder="you@example.com" />
      </label>
      <label className="field">
        <span className="field-label">Message</span>
        <textarea name="message" rows={5} required placeholder="What happened, and which deck or plan it concerns." />
      </label>
      <button className="ss-btn ss-btn-primary" type="submit" aria-busy={state === "pending"}>
        {state === "pending" ? "Sending…" : "Send message"}
      </button>
      <p data-shipsite-status role="status" aria-live="polite" className={`contact-status contact-${state}`}>
        {status}
      </p>
      <p className="contact-hint">
        {strings?.contactHint ||
          "We use your email only to reply. Messages are stored so we can follow up."}
      </p>
    </form>
  );
}

export default ContactForm;
