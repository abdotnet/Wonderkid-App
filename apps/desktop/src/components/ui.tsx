import { motion } from "framer-motion";
import { Icon, type IconName } from "./Icon";
import { Bob } from "./Playground";
import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

export function Card({
  title,
  wide,
  back,
  mascot = "🌟",
  children,
}: {
  title: string;
  /** The picture that greets you on this page. */
  mascot?: string;
  wide?: boolean;
  /** Shows a way back at the top of the card. */
  back?: { label: string; onClick: () => void };
  children: ReactNode;
}) {
  return (
    <motion.main
      className="flex min-h-screen flex-col p-3 pt-18 sm:p-5 sm:pt-18"
      initial={{ opacity: 0, rotateX: -14, scale: 0.94 }}
      animate={{ opacity: 1, rotateX: 0, scale: 1 }}
      transition={{ type: "spring", bounce: 0.35, duration: 0.6 }}
      style={{ transformPerspective: 1200 }}
    >
      {/* The panel fills the window; its contents stay a readable width in the middle. */}
      <div className="relative flex flex-1 flex-col overflow-hidden rounded-3xl border-4 border-indigo-200 bg-white p-6 shadow-xl sm:p-8">
        {/* Floating toys live in the margins, so only where the window has room for them. */}
        <div aria-hidden className={`pointer-events-none absolute inset-0 hidden select-none ${wide ? "2xl:block" : "lg:block"}`}>
          {["left-[4%] top-[14%]", "right-[5%] top-[24%]", "left-[7%] bottom-[16%]", "right-[6%] bottom-[10%]"].map((at, i) => (
            <Bob key={at} delay={i * 0.6} className={`absolute text-5xl ${at}`}>
              {["🎈", "⭐", "🧩", "🚀"][i]}
            </Bob>
          ))}
        </div>
        <div className={`relative m-auto w-full ${wide ? "max-w-5xl" : "max-w-2xl"}`}>
        {/* A page with a way back keeps it beside the title, to leave more room below. */}
        <div className={`flex flex-wrap items-center gap-3 ${back ? "mb-3" : "mb-6"}`}>
          {back && (
            <Button variant="link" onClick={back.onClick}>
              <span aria-hidden className="mr-1">⬅</span>
              {back.label}
            </Button>
          )}
          <motion.span
            aria-hidden
            className="inline-block text-5xl"
            animate={{ rotateY: [0, 0, 360], y: [0, -6, 0] }}
            transition={{ duration: 4, times: [0, 0.6, 1], repeat: Infinity, ease: "easeInOut" }}
          >
            {mascot}
          </motion.span>
          <h1 className="playful text-3xl font-bold text-indigo-900">{title}</h1>
        </div>
        {children}
        </div>
      </div>
    </motion.main>
  );
}

export function Field({
  label,
  error,
  icon,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  error?: string;
  /** A rounded box with this picture inside; the label is then only read aloud. */
  icon?: IconName;
}) {
  const errorId = `${input.name}-error`;
  // Typing a hidden password or PIN is a common stumble, so it can be shown.
  const [shown, setShown] = useState(false);
  const secret = input.type === "password";
  if (icon) {
    return (
      <div className="mb-3">
        <label className="sr-only" htmlFor={input.name}>
          {label}
        </label>
        <div className="flex min-h-14 items-center gap-3 rounded-full border-2 border-blue-200 bg-white px-5 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
          <Icon name={icon} className="size-7 text-blue-700" />
          <input
            id={input.name}
            className="w-full min-w-0 bg-transparent py-3 text-lg outline-none"
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
            {...input}
            type={secret && shown ? "text" : input.type}
          />
          {secret && (
            <button
              type="button"
              aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
              aria-pressed={shown}
              onClick={() => setShown(!shown)}
              className="cursor-pointer rounded-full bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"
            >
              <Icon name={shown ? "eyeOff" : "eye"} />
            </button>
          )}
        </div>
        {error && (
          <p id={errorId} className="mt-1 px-4 text-sm text-rose-700">
            {error}
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="mb-4">
      <label className="block text-sm font-medium" htmlFor={input.name}>
        {label}
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id={input.name}
          className="min-h-12 w-full rounded-2xl border-2 border-indigo-200 px-4 py-2 text-lg focus:border-indigo-500 focus:outline-2 focus:outline-indigo-300"
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          {...input}
          type={secret && shown ? "text" : input.type}
        />
        {secret && (
          <Button variant="link" aria-pressed={shown} onClick={() => setShown(!shown)}>
            {shown ? "Hide" : "Show"}
          </Button>
        )}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-sm text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function Button({
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "link" }) {
  const style =
    variant === "primary"
      ? "flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-b-4 border-indigo-800 bg-indigo-600 px-6 py-3 text-lg font-bold text-white shadow-md transition-transform hover:-translate-y-0.5 hover:bg-indigo-500 active:translate-y-0.5 active:border-b-2 disabled:cursor-default disabled:opacity-50"
      : "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-indigo-100 px-4 py-2 text-sm font-bold text-indigo-800 hover:bg-indigo-200 disabled:cursor-default disabled:opacity-40";
  return <button type="button" className={style} {...props} />;
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mb-4 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">
      {children}
    </p>
  );
}

export function Remember() {
  return (
    <label className="playful mb-4 flex items-center gap-3 font-bold text-blue-950">
      <input type="checkbox" name="remember" className="size-6 accent-blue-600" />
      Keep me signed in on this device
    </label>
  );
}
