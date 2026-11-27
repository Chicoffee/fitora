import { Text } from "../components/typography";
import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";

import { Button, Page } from "../components/ui";
import { authClient } from "../lib/supabase";
import { useAuth } from "../state/auth";
import { roleHome } from "../lib/role-home";

let exchange:
  | {
      code: string;
      task: ReturnType<
        ReturnType<typeof authClient>["auth"]["exchangeCodeForSession"]
      >;
    }
  | undefined;
export default function AuthCallback() {
  const params = useLocalSearchParams<{
    code?: string;
    error_description?: string;
  }>();
  const { session, recovery, loading, profile } = useAuth();
  const [exchangeError, setError] = useState("");
  const error =
    exchangeError ||
    params.error_description ||
    (!params.code
      ? "Return to login after confirming your email. Open email links on the same device where you requested them."
      : "");
  useEffect(() => {
    if (!params.code) return;
    let active = true;
    if (exchange?.code !== params.code)
      exchange = {
        code: params.code,
        task: authClient().auth.exchangeCodeForSession(params.code),
      };
    void exchange.task
      .then((result) => {
        if (active && result.error) setError(result.error.message);
      })
      .catch(() => {
        if (active)
          setError("Could not verify this link. Please request a new one.");
      });
    return () => {
      active = false;
    };
  }, [params.code, params.error_description]);
  useEffect(() => {
    if (session && profile && !loading)
      router.replace(recovery ? "/reset-password" : roleHome(profile.role));
  }, [session, profile, recovery, loading]);
  return (
    <Page title="Verify account">
      <Text className="mb-5">{error || "Verifying your email link…"}</Text>
      {!!error && (
        <Button
          title="Continue"
          onPress={() =>
            router.replace(session ? roleHome(profile?.role) : "/")
          }
        />
      )}
    </Page>
  );
}
