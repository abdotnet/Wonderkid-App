import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { pinSchema } from "../lib/schemas";
import { useApp } from "../lib/store";
import { useForm } from "../lib/useForm";
import { Alert, Button, Field } from "./ui";

/** A way to sign out from every signed-in screen. A child still needs the grown-up's PIN. */
export function SignOut() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="absolute top-4 right-4 z-40">
        <Button variant="link" onClick={() => setOpen(true)}>
          <span aria-hidden className="mr-1">🚪</span>Sign out
        </Button>
      </div>
      {open && <Confirm onClose={() => setOpen(false)} />}
    </>
  );
}

function Confirm({ onClose }: { onClose: () => void }) {
  const signedOut = useApp((s) => s.signedOut);
  const client = useQueryClient();
  const [needsPin, setNeedsPin] = useState(false);
  const [failure, setFailure] = useState<string>();

  async function signOut() {
    await api.logout();
    client.removeQueries();
    signedOut();
  }

  async function confirm() {
    setFailure(undefined);
    try {
      await signOut();
    } catch (error) {
      if ((error as { code?: string }).code === "parent_locked") setNeedsPin(true);
      else setFailure(errorMessage(error));
    }
  }

  const form = useForm(pinSchema, async (v) => {
    await api.unlockParent(v.pin);
    await signOut();
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign out"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-auto bg-indigo-950/60 p-4"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <motion.div
        className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
        initial={{ opacity: 0, scale: 0.7, rotateX: -30 }}
        animate={{ opacity: 1, scale: 1, rotateX: 0 }}
        transition={{ type: "spring", bounce: 0.4 }}
        style={{ transformPerspective: 900 }}
      >
        <p aria-hidden className="text-6xl">👋</p>
        <h2 className="playful my-3 text-2xl font-bold text-indigo-900">
          {needsPin ? "Ask a grown-up" : "Sign out?"}
        </h2>
        {(failure || form.failure) && <Alert>{failure ?? form.failure}</Alert>}
        {needsPin ? (
          <form onSubmit={form.onSubmit} noValidate className="text-left">
            <Field
              label="Parent PIN"
              name="pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoComplete="off"
              autoFocus
              error={form.errors.pin}
            />
            <Button type="submit" disabled={form.busy}>Yes, sign out</Button>
          </form>
        ) : (
          <Button onClick={confirm}>Yes, sign out</Button>
        )}
        <p className="mt-3">
          <Button variant="link" autoFocus={!needsPin} onClick={onClose}>No, stay here</Button>
        </p>
      </motion.div>
    </div>
  );
}
