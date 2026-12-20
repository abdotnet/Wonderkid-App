import { useState } from "react";
import { Alert, Button, Card, Field } from "../components/ui";
import { api } from "../lib/api";
import { newPinSchema, pinSchema, resetPinSchema } from "../lib/schemas";
import { useApp } from "../lib/store";
import { useForm } from "../lib/useForm";

const digits = { type: "password", inputMode: "numeric", maxLength: 6, autoComplete: "off" } as const;

export function PinSetup() {
  const go = useApp((s) => s.go);
  const form = useForm(newPinSchema, async (v) => {
    await api.setPin(v.pin);
    // A new family goes straight on to adding a child, without typing the PIN again.
    if ((await api.listProfiles()).length > 0) return go("profiles");
    await api.unlockParent(v.pin);
    useApp.setState({ addingChild: true });
    go("parent");
  });

  return (
    <Card title="Create a parent PIN" mascot="🔒">
      <form onSubmit={form.onSubmit} noValidate>
        <p className="mb-4 text-sm text-slate-600">It keeps children out of the grown-ups' area.</p>
        {form.failure && <Alert>{form.failure}</Alert>}
        <Field label="New PIN" name="pin" error={form.errors.pin} {...digits} />
        <Field label="Repeat PIN" name="confirmPin" error={form.errors.confirmPin} {...digits} />
        <Button type="submit" disabled={form.busy}>Save PIN</Button>
      </form>
    </Card>
  );
}

export function PinEntry() {
  const go = useApp((s) => s.go);
  const [forgot, setForgot] = useState(false);
  const enter = useForm(pinSchema, async (v) => {
    await api.unlockParent(v.pin);
    go("parent");
  });
  const reset = useForm(resetPinSchema, async (v) => {
    await api.resetPin(v.password, v.pin);
    go("parent");
  });
  const form = forgot ? reset : enter;

  return (
    <Card title="Grown-ups only" mascot="🦉">
      <form key={String(forgot)} onSubmit={form.onSubmit} noValidate>
        {form.failure && <Alert>{form.failure}</Alert>}
        {forgot && (
          <Field label="Account password" name="password" type="password" error={form.errors.password} />
        )}
        <Field label={forgot ? "New PIN" : "Parent PIN"} name="pin" error={form.errors.pin} {...digits} />
        <Button type="submit" disabled={form.busy}>{forgot ? "Set new PIN" : "Unlock"}</Button>
      </form>
      <div className="mt-4 flex justify-between">
        <Button variant="link" onClick={() => { useApp.setState({ addingChild: false }); go("profiles"); }}>Back</Button>
        {!forgot && <Button variant="link" onClick={() => setForgot(true)}>Forgot PIN?</Button>}
      </div>
    </Card>
  );
}
