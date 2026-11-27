const { withFinalizedMod } = require("expo/config-plugins");
const fs = require("node:fs/promises");
const path = require("node:path");

// Android masks the outer part of a 108dp adaptive-icon layer. Keep the
// original logo inside the safe area without changing any in-app artwork.
function insetForeground(xml) {
  const foreground = '<foreground android:drawable="@mipmap/ic_launcher_foreground"/>';
  const inset = '<foreground><inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="22%" /></foreground>';
  if (xml.includes(inset)) return xml;
  if (!xml.includes(foreground)) throw new Error("Unexpected adaptive icon format; review FITORA logo inset.");
  return xml.replace(foreground, inset);
}

module.exports = function withLauncherLogoInset(config) {
  return withFinalizedMod(config, ["android", async config => {
    const resourceDir = path.join(config.modRequest.platformProjectRoot, "app/src/main/res/mipmap-anydpi-v26");
    for (const name of ["ic_launcher.xml", "ic_launcher_round.xml"]) {
      const file = path.join(resourceDir, name);
      await fs.writeFile(file, insetForeground(await fs.readFile(file, "utf8")));
    }
    return config;
  }]);
};
module.exports.insetForeground = insetForeground;
