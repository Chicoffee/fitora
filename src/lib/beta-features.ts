// Temporary UI availability switches. Set a feature to false when it is ready.
export const betaFeatures: Record<string, boolean> = {
  Addresses: false,
  "Payment methods": true,
  Reviews: true,
  Reports: true,
  Messaging: true,
  "Help & support": true,
};
export function isBetaFeature(feature: string) {
  return betaFeatures[feature] === true;
}
