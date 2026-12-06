"use client";

import { useState } from "react";
import { signIn, signUp } from "./actions";

export default function AuthForm({ nextPath }: { nextPath: string }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  return (
    <form className="auth-form" action={mode === "signin" ? signIn : signUp}>
      <input type="hidden" name="next" value={nextPath} />
      <label htmlFor="email">Email address</label>
      <input id="email" type="email" name="email" autoComplete="email" required maxLength={254} />
      <label htmlFor="password">Password</label>
      <input id="password" type="password" name="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={mode === "signin" ? 1 : 10} required />
      <button className="primary-button" type="submit">{mode === "signin" ? "Sign in" : "Create account"}</button>
      <p className="auth-switch">
        {mode === "signin" ? "New to BriefReady?" : "Already have an account?"}
        <button type="button" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Create an account" : "Sign in"}
        </button>
      </p>
      {mode === "signup" && <p className="auth-switch">Use at least 10 characters. We’ll send a confirmation link to your email.</p>}
    </form>
  );
}
