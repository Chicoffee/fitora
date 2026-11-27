This folder contains assets used by the current application:

- `logo.png`: account registration logo and web favicon.
- `logo-white.png`: login and logo loading screens.
- `launcher-logo.png`: Android/iOS app icon.
- `google.png`: the Google sign-in button artwork.
- `dress.png` and `tuxedo.png`: fallback photos for the two exact seeded product
  image paths in `CatalogImage`. Keep them until those fallbacks are retired.

The original product photos and logo were extracted from the supplied Fitora PDF.
Visible image attribution is preserved. Unused Expo starter icons, the old
welcome background, and the unused splash image have been removed. Photo-upload
tests use `tests/fixtures/photo.png`, outside the runtime assets folder.

`launcher-logo.png` is a square, transparent launcher variant generated from the
current `logo.png` with imagegen for Expo icon validation. The original in-app
logo is preserved. Android's existing inset plugin keeps the launcher artwork
inside the adaptive-icon mask.
