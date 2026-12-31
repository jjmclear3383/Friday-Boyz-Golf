"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import branding from "@/lib/branding.json";
import {
  dismissInstall,
  getInstallSnapshot,
  getServerInstallSnapshot,
  promptInstall,
  startInstallTracking,
  subscribeInstall,
} from "@/lib/pwa-install";

export default function Pwa() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => startInstallTracking(), []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let cancelled = false;
    let registration: ServiceWorkerRegistration | undefined;
    const container = navigator.serviceWorker;
    const hadController = !!container.controller;

    const sendLoadedAssets = () => {
      const worker = container.controller;
      if (!worker) return;
      const urls = performance.getEntriesByType("resource")
        .map((entry) => entry.name)
        .filter((value) => {
          const url = new URL(value);
          return url.origin === window.location.origin && url.pathname.startsWith("/_next/static/");
        });
      worker.postMessage({ type: "CACHE_LOADED_ASSETS", urls: [...new Set(urls)] });
    };

    let initialController = !hadController;
    const changed = () => {
      sendLoadedAssets();
      if (initialController) {
        initialController = false;
        return;
      }
      // The current page may already have loaded the latest version from the network.
      const controller = container.controller;
      if (controller) {
        const version = new URL(controller.scriptURL).searchParams.get("v");
        if (version === (process.env.NEXT_PUBLIC_PWA_VERSION || "1")) {
          if (!cancelled) setUpdateReady(false);
          return;
        }
      }
      if (!cancelled) setUpdateReady(true);
    };

    const check = () => {
      if (document.visibilityState === "visible" && registration) {
        void registration.update().catch(() => undefined);
      }
    };

    container.addEventListener("controllerchange", changed);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);

    const query = new URLSearchParams({ v: process.env.NEXT_PUBLIC_PWA_VERSION || "1" });
    const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (supabase) {
      try {
        query.set("supabase", new URL(supabase).origin);
      } catch {
        // The worker also recognizes standard Supabase domains.
      }
    }
    container.register("/sw.js?" + query.toString(), { scope: "/", updateViaCache: "none" })
      .then(async (reg) => {
        if (cancelled) return;
        registration = reg;
        await container.ready;
        if (!cancelled) sendLoadedAssets();
      })
      .catch((error) => console.error("Service worker registration failed.", error));

    return () => {
      cancelled = true;
      container.removeEventListener("controllerchange", changed);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, []);

  if (!updateReady) return null;
  return (
    <div role="status" className="pwa-update fixed left-4 right-4 z-50 max-w-md mx-auto bg-green-800 text-white rounded-xl shadow-lg px-4 py-3 flex items-center justify-between gap-3">
      <span className="text-sm">A new version is available.</span>
      <button type="button" onClick={() => window.location.reload()} className="bg-white text-green-800 rounded-lg px-3 py-2 text-sm font-semibold">
        Refresh
      </button>
    </div>
  );
}

export function InstallHint() {
  const state = useSyncExternalStore(subscribeInstall, getInstallSnapshot, getServerInstallSnapshot);
  if (!state.ready || state.hidden || (!state.canPrompt && !state.ios)) return null;
  return (
    <aside aria-label="Install the app" className="bg-green-50 border border-green-200 rounded-xl p-3 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-green-900">Install the app</div>
        <p className="text-xs text-green-800 mt-0.5">
          {state.canPrompt
            ? "Add " + branding.name + " to your home screen."
            : "In Safari, tap Share, then Add to Home Screen."}
        </p>
      </div>
      {state.canPrompt && (
        <button type="button" onClick={() => void promptInstall()} className="shrink-0 bg-green-700 text-white rounded-lg px-3 py-2 text-sm font-semibold">
          Install
        </button>
      )}
      <button type="button" onClick={dismissInstall} aria-label="Dismiss install hint" className="shrink-0 text-slate-600 w-8 h-8 rounded-lg text-xl leading-none">
        ×
      </button>
    </aside>
  );
}
