# Fitora

**A clothing rental app for customers and shop owners.**

Browse outfits from local rental shops, pick a size and dates, reserve, pick up with a QR code, and return. Shop owners manage inventory, approve bookings and track rentals from the same app.

![Platform](https://img.shields.io/badge/platform-Android-3DDC97)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)
![Supabase](https://img.shields.io/badge/backend-Supabase-3ECF8E)

<!--:
<p align="center">
  <img src="assets/screenshots/home.png" width="200" />
  <img src="assets/screenshots/product.png" width="200" />
  <img src="assets/screenshots/owner-dashboard.png" width="200" />
</p>
-->

## Download

Grab the latest Android APK from the [Releases](../../releases) page, then open it on your phone. You may need to allow **install from unknown sources**. The app needs an internet connection.

## Features

### For customers
- Sign up, log in, edit your profile and restore your session automatically
- Browse the catalog, filter by category, search and save favorites
- View outfit photos, sizes, size guides and reviews
- Choose dates, check availability and see the full price breakdown before booking
- Pay with cash or a simulated electronic payment
- Track each rental from request to return, with the price you were quoted
- Get a single-use QR code for pickup
- Leave a review after a completed rental
- Receive in-app notifications and optional reminders on your device

### For shop owners
- Dashboard with bookings, reports and transactions
- Add, edit and remove items, variants, photos and size guides
- Approve or decline booking requests
- Scan the customer's QR code at pickup and record return inspections
- Switch between your owner profile and your customer profile on the same account

## Tech stack

| Area | Tools |
|---|---|
| App | React Native, Expo SDK 58, Expo Router |
| Language | TypeScript |
| Styling | NativeWind (Tailwind CSS) |
| Backend | Supabase (Postgres, Auth, Storage) |
| Security | Row Level Security on every table, deny-by-default grants |
| Builds | EAS Build (Android APK) |

## Getting started

### Requirements
- Node.js 20 or newer
- A Supabase project (free tier is fine)
- Expo Go on your phone, or an Android emulator

### 1. Install
```bash
git clone https://github.com/YOUR-USERNAME/Fitora.git
cd Fitora
npm install
```

### 2. Connect to Supabase
Copy the example file and fill in your project's public values:

```bash
cp .env.example .env.local
```

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_KEY
```

Find both under **Project Settings → API** in the Supabase dashboard. Only use the **publishable** key in the app. Never put a secret or `service_role` key in an `EXPO_PUBLIC_` variable.

### 3. Set up the database
The schema lives in [`supabase/migrations`](supabase/migrations). Apply it to your project with the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
supabase link --project-ref YOUR_PROJECT_ID
supabase db push
```

See [`supabase/README.md`](supabase/README.md) for details on tables, policies and storage buckets.

### 4. Run the app
```bash
npm start
```
Scan the QR code with Expo Go, or press `a` to open an Android emulator.

> On Windows PowerShell, use `npm.cmd` if script execution is blocked.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Start the Expo dev server |
| `npm run android` | Start and open on an Android device or emulator |
| `npm run web` | Browser preview (development aid only) |
| `npm run typecheck` | Check TypeScript types |
| `npm run lint` | Run ESLint |
| `npm run export:web` | Build a web export to check the bundle |

## Building the APK

The `preview` profile in [`eas.json`](eas.json) builds a standalone APK that does not need Expo Go or a dev server.

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

When the build finishes, EAS gives you a download link. To share it, create a GitHub Release and attach the `.apk` file.

## Project structure

```
src/
  app/          Screens and routes (Expo Router)
    (tabs)/     Main tab navigation
    owner/      Shop owner screens
  components/   Reusable UI components
  hooks/        Data and UI hooks
  types/        Generated database types
supabase/
  migrations/   Database schema, policies and functions
  tests/        Database and security tests
assets/         Images, icons and fonts
```

## Security

- Row Level Security is enabled on every table in the `public` schema.
- Private data (payments, receipts, addresses, rentals) is only visible to the people involved.
- Users cannot change their own role or account status.
- Owner and payment functions cannot be called without signing in.
- Receipts and avatars are stored in private buckets.

The app only contains the public Supabase URL and publishable key, which are meant to be visible in a client app.

## Roadmap

Not built yet:
- Live maps for nearby shops
- Connected messaging between customers and owners (currently a local demo)
- Real payments and deposit handling
- PDF receipt export
- Remote push notifications
- iOS release

## License

See [LICENSE](LICENSE).