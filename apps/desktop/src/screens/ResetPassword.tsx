import { useState } from "react";
import { Panel, Pill, Scene } from "../components/Scene";
import { Alert, Button, Field } from "../components/ui";
import { api } from "../lib/api";
import { resetSchema } from "../lib/schemas";
import { useApp } from "../lib/store";
import { useForm } from "../lib/useForm";

export function ResetPassword() {
  const go = useApp((s) => s.go);
  const [sent, setSent] = useState(false);
  const form = useForm(resetSchema, async (v) => {
    await api.requestPasswordReset(v.email);
    setSent(true);
  });

  return (
    <Scene>
      <Panel>
      <h1 className="playful mb-4 text-center text-3xl font-bold text-blue-950">Reset your password</h1>
      {sent ? (
        <p className="mb-4">
          If that email has a cloud account, a reset link is on its way. After changing your password,
          sign in here with the new one while connected to the internet.
        </p>
      ) : (
        <form onSubmit={form.onSubmit} noValidate>
          <p className="mb-4 text-sm text-slate-600">This needs an internet connection.</p>
          {form.failure && <Alert>{form.failure}</Alert>}
          <Field label="Email" name="email" type="email" autoComplete="email" icon="mail" placeholder="Enter your email address" error={form.errors.email} />
          <Button type="submit" disabled={form.busy}>Send reset link</Button>
        </form>
      )}
      <p className="mt-4 text-center">
        <Pill icon="back" onClick={() => go("login")}>Back to sign in</Pill>
      </p>
      </Panel>
    </Scene>
  );
}
