export function canUseCustomerFeatures(role: string | undefined) {
  return role === "customer" || role === "shop_owner";
}
