import { Icon } from "../components/Icon";
import { Panel, Pill, Scene } from "../components/Scene";
import { Alert, Button, Field, Remember } from "../components/ui";
import { api } from "../lib/api";
import { loginSchema } from "../lib/schemas";
import { useApp } from "../lib/store";
import { useForm } from "../lib/useForm";

export function Login() {
  const { go, signedIn } = useApp();
  const form = useForm(loginSchema, async (v, data) => {
    const account = await api.login(v.email, v.password, data.has("remember"));
    signedIn(account, (await api.bootstrap()).hasPin);
  });

  return (
    <Scene>
      <Panel>
        <h1 className="playful mb-4 flex items-center justify-center gap-2 text-3xl font-bold text-blue-950">
          <Icon name="people" className="size-8 text-blue-700" />
          Parent Sign In
        </h1>
        <form onSubmit={form.onSubmit} noValidate>
          {form.failure && <Alert>{form.failure}</Alert>}
          <Field label="Email" name="email" type="email" autoComplete="email" icon="mail" placeholder="Enter your email address" error={form.errors.email} />
          <Field label="Password" name="password" type="password" autoComplete="current-password" icon="lock" placeholder="Enter your password" error={form.errors.password} />
          <Remember />
          <Button type="submit" disabled={form.busy}>
            <Icon name="arrow" />
            {form.busy ? "Signing in…" : "Sign In"}
          </Button>
        </form>
        <div className="mt-4 flex flex-wrap justify-between gap-3">
          <Pill icon="lock" onClick={() => go("reset")}>Forgot password?</Pill>
          <Pill icon="userPlus" tone="purple" onClick={() => go("register")}>Create an account</Pill>
        </div>
      </Panel>
    </Scene>
  );
}
