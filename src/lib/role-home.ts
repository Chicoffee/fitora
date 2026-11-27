export function roleHome(
  role: string | undefined,
): "/owner" | "/(tabs)" | "/reserved" {
  return role === "shop_owner"
    ? "/owner"
    : role === "customer"
      ? "/(tabs)"
      : "/reserved";
}
