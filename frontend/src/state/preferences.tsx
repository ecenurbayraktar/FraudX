import { createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

export interface Preferences {
  theme: "light" | "dark" | "system";
  motion: "system" | "full" | "reduced";
  name: string;
  collapsed: boolean;
}
const DEFAULTS: Preferences = { theme: "light", motion: "system", name: "", collapsed: false };
const KEY = "fraudx.preferences";

interface Value extends Preferences {
  dark: boolean;
  reduced: boolean;
  update: (changes: Partial<Preferences>) => void;
}
const Context = createContext<Value | null>(null);

function load(): Preferences {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return DEFAULTS;
  }
}

function useMedia(query: string) {
  const subscribe = useCallback((notify: () => void) => {
    const list = matchMedia(query);
    list.addEventListener("change", notify);
    return () => list.removeEventListener("change", notify);
  }, [query]);
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(load);
  const systemDark = useMedia("(prefers-color-scheme: dark)");
  const systemReduced = useMedia("(prefers-reduced-motion: reduce)");
  const dark = preferences.theme === "dark" || (preferences.theme === "system" && systemDark);
  const reduced = preferences.motion === "reduced" || (preferences.motion === "system" && systemReduced);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.dataset.motion = reduced ? "reduced" : "full";
  }, [dark, reduced]);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(preferences));
    } catch {
      // Private windows can refuse storage. The choice still applies to this visit.
    }
  }, [preferences]);

  const update = useCallback((changes: Partial<Preferences>) => setPreferences((old) => ({ ...old, ...changes })), []);
  const value = useMemo(() => ({ ...preferences, dark, reduced, update }), [preferences, dark, reduced, update]);
  return <Context value={value}>{children}</Context>;
}

export function usePreferences() {
  const value = use(Context);
  if (!value) throw new Error("usePreferences needs PreferencesProvider");
  return value;
}
