import { useState, type FormEvent } from "react";
import type { z } from "zod";
import { errorMessage } from "./api";
import { fieldErrors } from "./schemas";

/** Validates the submitted form with Zod, then runs the action once at a time. */
export function useForm<T>(schema: z.ZodType<T>, action: (values: T, data: FormData) => Promise<void>) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = schema.safeParse(Object.fromEntries(data));
    setFailure(undefined);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setBusy(true);
    try {
      await action(parsed.data, data);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return { errors, failure, busy, onSubmit };
}
