import { Avatar, avatarIds } from "../components/Avatar";
import { Alert, Button, Field } from "../components/ui";
import { ageGroupLabels } from "../lib/ages";
import { api, type Profile } from "../lib/api";
import { profileSchema } from "../lib/schemas";
import { useForm } from "../lib/useForm";

export function ProfileForm({
  profile,
  onDone,
  onCancel,
}: {
  profile?: Profile;
  onDone: () => void;
  onCancel: () => void;
}) {
  const form = useForm(profileSchema, async (input) => {
    if (profile) await api.updateProfile(profile.id, input);
    else await api.createProfile(input);
    onDone();
  });

  return (
    <form onSubmit={form.onSubmit} noValidate aria-label={profile ? "Edit child" : "Add child"}>
      {form.failure && <Alert>{form.failure}</Alert>}
      <Field label="Nickname" name="nickname" defaultValue={profile?.nickname} maxLength={20} error={form.errors.nickname} />
      <Field label="Age" name="age" type="number" min={4} max={12} defaultValue={profile?.age} error={form.errors.age} />
      <label className="mb-4 block text-sm font-medium">
        Games for
        <select
          name="ageGroup"
          defaultValue={profile?.ageGroupOverridden ? profile.ageGroup : ""}
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
        >
          <option value="">Match their age</option>
          {Object.entries(ageGroupLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <fieldset className="mb-4">
        <legend className="text-sm font-medium">Picture</legend>
        <div className="flex flex-wrap gap-2">
          {[...new Set([...avatarIds, profile?.avatar ?? "fox"])].map((id) => (
            <label key={id} className="cursor-pointer rounded-xl border-4 border-transparent has-checked:border-indigo-500">
              <input
                type="radio"
                name="avatar"
                value={id}
                aria-label={id}
                className="sr-only"
                defaultChecked={id === (profile?.avatar ?? "fox")}
              />
              <Avatar id={id} size={56} />
            </label>
          ))}
        </div>
      </fieldset>
      <Button type="submit" disabled={form.busy}>
        <span aria-hidden>✅</span>Save
      </Button>
      <p className="mt-3 text-center">
        <Button variant="link" onClick={onCancel}>Cancel</Button>
      </p>
    </form>
  );
}
