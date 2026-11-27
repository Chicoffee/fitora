import { LogoLoadingOverlay } from "../components/logo-loading";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { mediaRepository } from "../repositories";
import { AppState, Platform } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { authClient, configurationError, supabase } from "../lib/supabase";
import {
  createProfileRepository,
  type Profile,
  type ProfileEdit,
} from "../repositories/profiles";
export type { Profile, ProfileEdit } from "../repositories/profiles";
type AuthState = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  recovery: boolean;
  finishRecovery: () => void;
  retry: () => void;
  signOut: () => Promise<void>;
  updateProfile: (changes: ProfileEdit) => Promise<void>;
  updateAvatar: (path: string) => Promise<void>;
  refreshProfile: () => Promise<Profile>;
};
const Context = createContext<AuthState | null>(null);
export function AuthProvider({ children }: React.PropsWithChildren) {
  const [signingOut, setSigningOut] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(!!supabase);
  const [error, setError] = useState<string | null>(configurationError);
  const [recovery, setRecovery] = useState(false);
  const [revision, setRevision] = useState(0);
  const currentUser = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    // Never await API calls inside an Auth event callback.
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, next) => {
      if (currentUser.current !== next?.user.id) {
        setProfile(null);
        setError(null);
        setLoading(!!next);
      }
      currentUser.current = next?.user.id;
      setSession(next);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (!next) {
        setProfile(null);
        setRecovery(false);
        setLoading(false);
      }
    });
    const refresh = (state: string | null | undefined) => {
      if (state === "active") client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    };
    if (Platform.OS !== "web") refresh(AppState.currentState);
    const listener =
      Platform.OS !== "web"
        ? AppState.addEventListener("change", refresh)
        : null;
    return () => {
      subscription.unsubscribe();
      listener?.remove();
      client.auth.stopAutoRefresh();
    };
  }, []);
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId || !supabase) return;
    let cancelled = false;
    const client = supabase;
    void (async () => {
      try {
        const verified = await client.auth.getUser();
        if (verified.error) throw verified.error;
        if (verified.data.user.id !== userId)
          throw new Error("Session changed. Please retry.");
        const data = await createProfileRepository(client).get(userId);
        if (!cancelled) setProfile(data);
      } catch (e) {
        if (!cancelled)
          setError(
            e instanceof Error
              ? e.message
              : "Could not load your profile. Please retry.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, revision]);
  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      const { error } = await authClient().auth.signOut({ scope: "local" });
      if (error) throw error;
      setProfile(null);
      setSession(null);
      setError(null);
    } finally {
      setSigningOut(false);
    }
  }, []);
  const refreshProfile = useCallback(async () => {
    const id = currentUser.current;
    if (!id) throw new Error("Please sign in again.");
    const data = await createProfileRepository(authClient()).get(id);
    if (currentUser.current !== id)
      throw new Error("Your account changed. Please try again.");
    setProfile(data);
    return data;
  }, []);
  const updateProfile = useCallback(async (changes: ProfileEdit) => {
    const id = currentUser.current;
    if (!id) throw new Error("Please log in again.");
    const data = await createProfileRepository(authClient()).update(
      id,
      changes,
    );
    if (currentUser.current === id) setProfile(data);
  }, []);
  const updateAvatar = useCallback(async (path: string) => {
    const id = currentUser.current;
    if (!id || !path.startsWith(id + "/"))
      throw new Error("Your account changed. Please select the photo again.");
    const data = await mediaRepository().avatar(id, path);
    if (currentUser.current === id) setProfile(data);
  }, []);
  return (
    <Context.Provider
      value={{
        session,
        profile,
        loading,
        error,
        recovery,
        finishRecovery: () => setRecovery(false),
        retry: () => {
          setLoading(true);
          setError(null);
          setProfile(null);
          setRevision((v) => v + 1);
        },
        signOut,
        updateProfile,
        updateAvatar,
        refreshProfile,
      }}
    >
      {children}
      <LogoLoadingOverlay visible={signingOut} label="Logging out?" />
    </Context.Provider>
  );
}
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing AuthProvider");
  return value;
}
