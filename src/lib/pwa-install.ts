export const INSTALL_DISMISSED_KEY = "friday-boyz-golf-install-dismissed";

export function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIosDevice(userAgent: string, platform: string, touchPoints: number): boolean {
  return /iPad|iPhone|iPod/i.test(userAgent) || (platform === "MacIntel" && touchPoints > 1);
}

export function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  return isIosDevice(ua, navigator.platform, navigator.maxTouchPoints) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
}

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface InstallSnapshot {
  ready: boolean;
  hidden: boolean;
  ios: boolean;
  canPrompt: boolean;
}

const serverSnapshot: InstallSnapshot = { ready: false, hidden: true, ios: false, canPrompt: false };
let snapshot = serverSnapshot;
let deferred: InstallEvent | null = null;
let installed = false;
let dismissedInMemory = false;
const listeners = new Set<() => void>();

function refresh() {
  let dismissed = dismissedInMemory;
  try {
    dismissed = dismissed || localStorage.getItem(INSTALL_DISMISSED_KEY) === "1";
  } catch {
    // Use the in-memory dismissal if storage is unavailable.
  }
  snapshot = {
    ready: true,
    hidden: installed || dismissed || isStandalone(),
    ios: isIosSafari(),
    canPrompt: deferred !== null,
  };
  listeners.forEach((listener) => listener());
}

export function startInstallTracking(): () => void {
  const before = (event: Event) => {
    event.preventDefault();
    if (!isIosSafari()) deferred = event as InstallEvent;
    refresh();
  };
  const done = () => {
    installed = true;
    deferred = null;
    refresh();
  };
  const media = window.matchMedia("(display-mode: standalone)");
  const storage = (event: StorageEvent) => {
    if (event.key === INSTALL_DISMISSED_KEY || event.key === null) refresh();
  };
  window.addEventListener("beforeinstallprompt", before);
  window.addEventListener("appinstalled", done);
  window.addEventListener("storage", storage);
  media.addEventListener("change", refresh);
  refresh();
  return () => {
    window.removeEventListener("beforeinstallprompt", before);
    window.removeEventListener("appinstalled", done);
    window.removeEventListener("storage", storage);
    media.removeEventListener("change", refresh);
  };
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const getInstallSnapshot = () => snapshot;
export const getServerInstallSnapshot = () => serverSnapshot;

export function dismissInstall() {
  dismissedInMemory = true;
  try {
    localStorage.setItem(INSTALL_DISMISSED_KEY, "1");
  } catch {
    // Dismissal still applies for this visit.
  }
  refresh();
}

export async function promptInstall() {
  if (!deferred) return;
  const event = deferred;
  deferred = null;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === "accepted") installed = true;
  } catch {
    console.error("Could not open the installation prompt.");
  } finally {
    refresh();
  }
}
