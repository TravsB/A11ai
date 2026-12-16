import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";

export interface UserPreferences {
  visionMode: string;
  contrast: number;
  fontSize: number;
  lineHeight: number;
  readableFont: boolean;
  highlightLinks: boolean;
}

const STORAGE_KEY = "a11ai_preferences";

const DEFAULTS: UserPreferences = {
  visionMode: "none",
  contrast: 100,
  fontSize: 100,
  lineHeight: 100,
  readableFont: false,
  highlightLinks: false,
};

interface PreferencesContextType {
  prefs: UserPreferences;
  isLoading: boolean;
  isSaving: boolean;
  updatePrefs: (patch: Partial<UserPreferences>) => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextType | null>(null);

async function apiFetch(path: string, options?: RequestInit) {
  return fetch(`/api${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
}

const VISION_FILTERS: Record<string, string> = {
  none: "",
  protanopia: "url(#a11ai-filter-protanopia)",
  deuteranopia: "url(#a11ai-filter-deuteranopia)",
  tritanopia: "url(#a11ai-filter-tritanopia)",
  achromatopsia: "grayscale(100%)",
  lowvision: "contrast(150%) brightness(1.05)",
};

function loadLocalPrefs(): UserPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<UserPreferences>) };
  } catch {
    return DEFAULTS;
  }
}

function saveLocalPrefs(prefs: UserPreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function applyPrefsToDOM(prefs: UserPreferences) {
  const root = document.documentElement;
  const body = document.body;

  const vf = VISION_FILTERS[prefs.visionMode] ?? "";
  const cf = prefs.contrast !== 100 ? `contrast(${prefs.contrast}%)` : "";
  root.style.filter = [vf, cf].filter(Boolean).join(" ");

  root.style.fontSize = prefs.fontSize !== 100 ? `${prefs.fontSize}%` : "";
  body.style.lineHeight =
    prefs.lineHeight !== 100 ? `${prefs.lineHeight / 100}` : "";

  body.style.fontFamily = prefs.readableFont
    ? 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    : "";

  const STYLE_ID = "a11ai-pref-highlight-links";
  let styleEl = document.getElementById(STYLE_ID);
  if (prefs.highlightLinks) {
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      "a { text-decoration: underline !important; text-decoration-thickness: 2px !important; }";
  } else {
    styleEl?.remove();
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<UserPreferences>(loadLocalPrefs);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    applyPrefsToDOM(prefs);
  }, [prefs]);

  useEffect(() => {
    if (!user) {
      setPrefs(loadLocalPrefs());
      return;
    }
    setIsLoading(true);
    apiFetch("/preferences")
      .then(async (res) => {
        if (res.ok) {
          const data = (await res.json()) as { preferences: UserPreferences };
          setPrefs(data.preferences);
          saveLocalPrefs(data.preferences);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [user]);

  const updatePrefs = useCallback(
    async (patch: Partial<UserPreferences>) => {
      const next = { ...prefs, ...patch };
      setPrefs(next);
      saveLocalPrefs(next);
      if (!user) return;

      setIsSaving(true);
      try {
        const res = await apiFetch("/preferences", {
          method: "PUT",
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          const data = (await res.json()) as { preferences: UserPreferences };
          setPrefs(data.preferences);
          saveLocalPrefs(data.preferences);
        }
      } catch {
        // Keep optimistic local update even if network fails
      } finally {
        setIsSaving(false);
      }
    },
    [user, prefs],
  );

  return (
    <PreferencesContext.Provider value={{ prefs, isLoading, isSaving, updatePrefs }}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePreferences must be used inside PreferencesProvider");
  return ctx;
}
