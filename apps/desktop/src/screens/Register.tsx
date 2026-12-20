import { Icon } from "../components/Icon";
import { Panel, Pill, Scene } from "../components/Scene";
import { Alert, Button, Field, Remember } from "../components/ui";
import { api } from "../lib/api";
import { registerSchema } from "../lib/schemas";
import { useApp } from "../lib/store";
import { useForm } from "../lib/useForm";

export function Register() {
  const { go, signedIn } = useApp();
  const form = useForm(registerSchema, async (v, data) => {
    signedIn(await api.register(v.name, v.email, v.password, data.has("remember")), false);
  });

  return (
    <Scene>
      <Panel>
        <h1 className="playful mb-4 text-center text-3xl font-bold text-blue-950">Create your parent account</h1>
        <form onSubmit={form.onSubmit} noValidate>
          {form.failure && <Alert>{form.failure}</Alert>}
          <Field label="Your name" name="name" autoComplete="name" icon="user" placeholder="Your name" error={form.errors.name} />
          <Field label="Email" name="email" type="email" autoComplete="email" icon="mail" placeholder="Email address" error={form.errors.email} />
          <Field label="Password" name="password" type="password" autoComplete="new-password" icon="lock" placeholder="Password" error={form.errors.password} />
          <Field label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" icon="lock" placeholder="Type the password again" error={form.errors.confirmPassword} />
          <Remember />
          <Button type="submit" disabled={form.busy}>
            <Icon name="arrow" />
            {form.busy ? "Creating…" : "Create account"}
          </Button>
        </form>
        <div className="mt-4 flex flex-wrap justify-between gap-3">
          <Pill icon="back" onClick={() => go("welcome")}>Back</Pill>
          <Pill icon="people" tone="purple" onClick={() => go("login")}>I already have an account</Pill>
        </div>
      </Panel>
    </Scene>
  );
}
