"use client";

import { useEffect, useState } from "react";
import { buttonClass, surfaceClass } from "./styles";

const KEY = "callmenow:install-hint-dismissed";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

type Platform = "ios" | "android" | null;

/**
 * A small, dismissible "Add to Home Screen" hint. iPhone: how to do it from
 * Safari's share menu. Android/Chrome: an Install button using the browser's
 * own prompt. Hidden once installed (standalone) or dismissed (remembered).
 */
export function InstallHint() {
  const [platform, setPlatform] = useState<Platform>(null);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || localStorage.getItem(KEY)) return;
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    // Showing the hint is a reaction to the device, known only in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ios) setPlatform("ios");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
      setPlatform("android");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!platform) return null;
  const dismiss = () => {
    localStorage.setItem(KEY, "1");
    setPlatform(null);
  };

  return (
    <aside aria-label="Install the app" className={`${surfaceClass} flex flex-wrap items-center gap-3 px-4 py-3 shadow-rest`} data-testid="install-hint">
      <p className="min-w-0 flex-1 text-[0.9375rem]">
        <strong className="font-semibold">Keep CallMeNow on your home screen.</strong>{" "}
        {platform === "ios" ? (
          <span className="text-ink-muted">In Safari, tap Share, then “Add to Home Screen”.</span>
        ) : (
          <span className="text-ink-muted">It opens like an app, without the browser bars.</span>
        )}
      </p>
      <div className="flex gap-2">
        {platform === "android" && prompt && (
          <button
            type="button"
            className={buttonClass("primary", "h-11 px-4 text-sm")}
            onClick={async () => {
              await prompt.prompt();
              dismiss();
            }}
          >
            Install
          </button>
        )}
        <button type="button" className={buttonClass("quiet", "h-11 px-3 text-sm")} onClick={dismiss}>
          Not now
        </button>
      </div>
    </aside>
  );
}
