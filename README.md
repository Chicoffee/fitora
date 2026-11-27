<div align="center">

# Fitora

### Rent the outfit. Skip the closet.

A mobile rental platform that connects customers with local clothing rental shops, from browsing to booking to QR-code pickup and return.

![Platform](https://img.shields.io/badge/platform-Android-3DDC97)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)
![Supabase](https://img.shields.io/badge/backend-Supabase-3ECF8E)

[Download the APK](../../releases) · [Test accounts](#try-it-yourself) · [How it works](#how-a-rental-works)

</div>

---

## 1. The problem

Renting clothes for an event usually means messaging shops one by one, guessing whether a size is free on your date, and handing over cash with no record of what was agreed. Shop owners track bookings in chat threads and notebooks, and double bookings and disputes are common.

## 2. The solution

Fitora puts both sides in one app.

- **Customers** browse real inventory, see exactly which dates are free, and get a fixed price before they book.
- **Shop owners** manage stock, approve bookings and hand items over with a QR code, so every rental has a record.
- **The database enforces the rules**, so two people can never book the same last piece for the same dates.

---

## 3. Who uses it

| Role | What they do |
|---|---|
| **Customer** | Browse, favorite, book, pay, pick up with QR, return, review |
| **Shop owner** | Run a shop: inventory, bookings, handovers, returns, reports |
| **Admin** | Reviews shop applications (done by the project operator during beta) |

A customer can apply to **start a business** from their profile. Once approved, the same account gets a shop profile and can switch between the two sides, with no second login.

---

## 4. How a rental works

```mermaid
flowchart LR
    A["Browse and pick<br/>an item and size"] --> B["Choose dates<br/>(live availability)"]
    B --> C["Review price<br/>and pay"]
    C --> D["Owner confirms<br/>the booking"]
    D --> E["Pickup:<br/>owner scans QR"]
    E --> F["Return and<br/>inspection"]
    F --> G["Completed<br/>and review"]
```

A rental moves through these states, tracked in the database:

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> confirmed
    pending --> rejected
    pending --> cancelled
    pending --> expired
    confirmed --> picked_up
    confirmed --> cancelled
    picked_up --> returned
    returned --> completed
    completed --> [*]
```

### Key rules the system enforces
- **Dates:** bookings start tomorrow or later, up to 365 days ahead, for 1 to 90 days.
- **Cleaning buffer:** each item is held on its return date and for one full day after, so shops always have time to clean it. Cleaning days are never charged.
- **Stock:** availability is checked per size and quantity, so spare units can still be rented.
- **Price lock:** the price agreed at booking is saved with the rental and never changes if the shop updates its prices later.
- **QR pickup:** each rental gets a single-use QR code that only the shop can redeem.
- **Late returns:** a late return extends the cleaning hold and the item stays unavailable until the return is recorded.

---

## 5. Feature tour

### Customer app
- Catalog with categories, search and favorites
- Product pages with photos, sizes, reviews and **size guides**
- Calendar that disables unavailable dates for the chosen size and quantity
- Itemized price: rental, service fee, delivery fee and deposit
- Pickup or delivery, saved addresses
- Payment: cash, GCash, Maya or QR Ph (**simulated**, no real money moves)
- Rental tracking, QR code, cancellations and reviews
- In-app notifications and optional reminders

### Shop owner side
- Dashboard with bookings, reports and transactions
- Inventory: items, variants, photos and size guides
- Booking approval and rental detail screens
- QR scanner for pickup, return inspection and penalties
- Reviews, shop profile and settings

---

## 6. System design

```mermaid
flowchart TB
    subgraph App["Fitora app (Expo / React Native)"]
        C["Customer screens"]
        O["Owner screens"]
    end
    subgraph SB["Supabase"]
        API["REST API and Auth"]
        ST["Storage<br/>photos, avatars, receipts"]
        DB[("Postgres<br/>RLS and functions")]
    end
    C --> API
    O --> API
    C --> ST
    O --> ST
    API --> DB
    ST --> DB
```

**Design choices**
- **Business rules live in the database.** Booking, pickup, return and payment steps run as database functions inside one transaction, so a failure can never leave a half-finished rental.
- **Row Level Security everywhere.** Every table limits who can read or write which rows. The app never needs a secret key.
- **Row locks on stock.** Two people booking the last unit at the same moment produce exactly one booking and one clean "dates unavailable" error.
- **One account, two roles.** Roles are granted by the server, not chosen by the user, so nobody can promote themselves.

### Data model

```mermaid
erDiagram
    PROFILES ||--o{ RENTALS : "books"
    SHOPS ||--o{ RENTALS : "receives"
    SHOPS ||--o{ ITEMS : "lists"
    ITEMS ||--o{ ITEM_VARIANTS : "has sizes"
    ITEMS ||--o{ ITEM_IMAGES : "has photos"
    RENTALS ||--o{ RENTAL_ITEMS : "contains"
    ITEM_VARIANTS ||--o{ RENTAL_ITEMS : "reserved as"
    RENTALS ||--o| PAYMENTS : "paid by"
    RENTALS ||--o| RETURNS : "ends with"
    RENTALS ||--o| RENTAL_QR_CODES : "unlocked by"
    ITEMS ||--o{ REVIEWS : "rated in"
```

17 tables in total, including addresses, categories, favorites, notifications, receipts and shop applications.

---

## 7. Security

| Protection | How |
|---|---|
| Row Level Security | Enabled on all 17 tables in the `public` schema |
| Deny by default | All access is revoked, then granted back table by table |
| Privacy | Payments, receipts, addresses and rentals are visible only to the people involved |
| No self-promotion | Users cannot change their own role or account status |
| Server-only functions | Owner and payment functions reject anonymous callers |
| QR codes | Stored in a table with no client access, redeemed only through checked functions |
| Storage | Receipts and avatars are private buckets; catalog photos are public |
| Keys | The app only holds the public publishable key |

---

## 8. Quality

- **39 automated checks** on the database and app logic: 21 checkout tests (dates, quantities, pricing, cleaning buffer, retries, access control), 8 lifecycle tests (pickup, QR replay, returns, late returns) and 10 booking and calendar tests.
- A **live concurrency test** confirmed that simultaneous bookings for one unit produce exactly one winner.
- Supabase Security Advisor passes with no errors.

---

## 9. Try it yourself

**Download:** get the latest `.apk` from [Releases](../../releases). It is Android only, and you may need to allow install from unknown sources.

**Demo accounts** (demo database only, no real personal data):

| Role | Email | Password |
|---|---|---|
| Customer (Mika Santos) | `customer@fitora.example` | `12345678` |
| Customer | `test.customer@fitora.example` | `customer` |
| Customer 2 | `test.customer2@fitora.example` | `customer2` |
| Customer 3 | `test.customer3@fitora.example` | `customer3` |
| Customer 4 | `test.customer4@fitora.example` | `customer4` |
| Customer 5 | `test.customer5@fitora.example` | `customer5` |
| Shop owner | `owner@fitora.example` | `12345678` |
| Shop owner 2 | `test.shop2@fitora.example` | `owner2` |
| Shop owner 3 | `test.shop3@fitora.example` | `owner3` |

**Suggested demo flow**
1. Log in as a customer, open an item and view its size guide.
2. Pick a size and dates, then complete checkout.
3. Log in as the shop owner, find the booking and confirm it.
4. As the customer, open the rental to show the QR code.
5. As the owner, scan the QR to hand over the item, then record the return.
6. As the customer, leave a review.

---

## 10. Tech stack

| Area | Tools |
|---|---|
| App | React Native, Expo SDK 58, Expo Router |
| Language | TypeScript |
| Styling | NativeWind (Tailwind CSS) |
| Backend | Supabase: Postgres, Auth, Storage |
| Builds | EAS Build (Android APK) |

---

## 11. Release history

| Version | Highlights |
|---|---|
| v0.1.0 | Initial APK |
| v0.2.0 | Owner side and QR pickup |
| v0.2.1 | Beta notices |
| v0.2.2 | Minor fixes |
| v0.3.0 | Bug fixes, new logo, presentation-ready |

---

## 12. Roadmap

Not built yet:
- Real payment processing and deposit handling
- Admin panel for reviewing shop applications
- Live map of nearby shops
- Real messaging between customers and owners
- PDF receipts and remote push notifications
- iOS release

---

## Run it locally

```bash
git clone https://github.com/YOUR-USERNAME/Fitora.git
cd Fitora
npm install
cp .env.example .env.local     # add your Supabase URL and publishable key
npm start                      # scan the QR with Expo Go
```

Apply the database in `supabase/migrations` with the [Supabase CLI](https://supabase.com/docs/guides/cli) (`supabase link` then `supabase db push`). Build an APK with:

```bash
eas build -p android --profile preview
```

Useful scripts: `npm run typecheck`, `npm run lint`. Database tests live in `supabase/tests`.

```
src/app/        Screens and routes (customer, owner)
src/components/ Reusable UI
supabase/       Migrations and database tests
assets/         Images, icons, fonts
```

---

## License

See [LICENSE](LICENSE).