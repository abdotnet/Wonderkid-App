import { useEffect, useState } from "react";
import { api } from "../lib/api";

/** Tells the sync worker when the network returns, and shows a calm note while it is away. */
export function Connectivity() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    const reconnected = () => {
      update();
      // Signed out or cloud trouble: the background worker will try again by itself.
      api.syncNow()?.catch(() => {});
    };
    update();
    window.addEventListener("online", reconnected);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", reconnected);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (online) return null;
  return (
    <p role="status" className="fixed right-3 bottom-3 rounded-full bg-slate-800 px-4 py-2 text-sm text-white">
      📴 Offline. All games still work.
    </p>
  );
}
