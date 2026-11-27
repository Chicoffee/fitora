import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Alert, AppState } from "react-native";
import { useAuth } from "./auth";
import { supportingRepository } from "../repositories";
import { canUseCustomerFeatures } from "../lib/account-access";
type Store = {
  favorites: string[];
  favoritesLoading: boolean;
  favoritesError: string | null;
  refreshFavorites: () => void;
  toggleFavorite: (id: string) => void;
  messages: string[];
  send: (text: string) => void;
  name: string;
  setName: (name: string) => void;
  reset: () => void;
};
const Context = createContext<Store | null>(null);
export function StoreProvider({ children }: React.PropsWithChildren) {
  const { profile } = useAuth();
  const userId = canUseCustomerFeatures(profile?.role)
    ? (profile?.id ?? "")
    : "";
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesLoading, setLoading] = useState(true);
  const [favoritesError, setError] = useState<string | null>(null);
  const inFlight = useRef(new Set<string>());
  const revision = useRef(0);
  const alive = useRef(true);
  const [messages, setMessages] = useState<string[]>([]);
  const [name, setName] = useState("Test user");
  const refreshFavorites = useCallback(() => {
    if (!userId) return;
    const current = ++revision.current;
    void supportingRepository()
      .favorites(userId)
      .then((ids) => {
        if (alive.current && revision.current === current) {
          setFavorites(ids);
          setError(null);
        }
      })
      .catch((e) => {
        if (alive.current && revision.current === current)
          setError(
            e instanceof Error ? e.message : "Unable to load favorites.",
          );
      })
      .finally(() => {
        if (alive.current) setLoading(false);
      });
  }, [userId]);
  useEffect(() => {
    alive.current = true;
    refreshFavorites();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshFavorites();
    });
    return () => {
      alive.current = false;
      listener.remove();
    };
  }, [refreshFavorites]);
  const toggleFavorite = (id: string) => {
    if (!userId || favoritesLoading || inFlight.current.has(id)) return;
    inFlight.current.add(id);
    const saved = !favorites.includes(id);
    void supportingRepository()
      .setFavorite(userId, id, saved)
      .then(() => {
        if (alive.current) {
          revision.current++;
          setError(null);
          setFavorites((prev) =>
            saved ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
          );
        }
      })
      .catch((e) => {
        if (alive.current) {
          const message =
            e instanceof Error ? e.message : "Unable to save favorite.";
          setError(message);
          Alert.alert("Favorite not saved", message);
        }
      })
      .finally(() => inFlight.current.delete(id));
  };
  return (
    <Context.Provider
      value={{
        favorites,
        favoritesLoading,
        favoritesError,
        refreshFavorites,
        toggleFavorite,
        messages,
        name: profile?.first_name || name,
        setName,
        send: (text) => setMessages((prev) => [...prev, text]),
        reset: () => {
          setMessages([]);
          setName("Test user");
          refreshFavorites();
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useStore() {
  const store = useContext(Context);
  if (!store) throw new Error("Missing StoreProvider");
  return store;
}
