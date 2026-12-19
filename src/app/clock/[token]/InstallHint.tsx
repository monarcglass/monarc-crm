"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type InstallPrompt = Event & { prompt: () => Promise<unknown> };

/**
 * Helps the worker put MONARC Time on their phone. Android offers a one-tap install;
 * an iPhone needs the Share menu. Shows nothing once the page runs as an installed app.
 * An installed app has no reload button, so the page also refreshes itself each time
 * it is brought back to the front: the job list and clocked-on status are never stale.
 */
export function InstallHint() {
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [iphone, setIphone] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    // Newer iPads call themselves a Mac; the touch screen gives them away.
    setIphone(/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;
  if (prompt) {
    return (
      <button type="button" className="secondary install-hint" onClick={() => { void prompt.prompt(); setPrompt(null); }}>
        Install MONARC Time on this phone
      </button>
    );
  }
  return (
    <p className="muted small install-hint" data-testid="install-hint">
      {iphone
        ? "Put this on your phone: in Safari tap Share, then Add to Home Screen."
        : "Put this on your phone: open the browser menu, then Install app or Add to Home screen."}
    </p>
  );
}
