import type { ReactNode } from "react";
import "./styles.css";

export const metadata = { title: "WonderKid Games admin" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
