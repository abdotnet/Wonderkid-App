/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";

// Everything must be bundled: no CDN, remote font, image or API may be referenced by the UI.
const files = import.meta.glob("./**/*.{ts,tsx,css}", { query: "?raw", import: "default", eager: true });

describe("offline", () => {
  it("references nothing on the internet", () => {
    const remote = Object.entries(files as Record<string, string>)
      .filter(([path]) => !path.includes(".test."))
      .filter(([, source]) => /(https?:)?\/\/[\w-]+\.[a-z]{2,}|\bfetch\(|XMLHttpRequest|WebSocket/i.test(source))
      .map(([path]) => path);
    expect(Object.keys(files).length).toBeGreaterThan(20);
    expect(remote).toEqual([]);
  });
});
