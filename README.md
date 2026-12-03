# LabelLens — know what's in your food

Scan a packaged food's barcode and LabelLens shows a **health score built from the product's real label**, flags harmful additives and ingredients (with sources), warns about your allergies, and suggests healthier alternatives in the same category.

Built with **MongoDB, Express, React and Node.js** (TypeScript, Vite, Tailwind CSS).

---

## Features

- **Barcode scanner** — live camera (ZXing-C++ WebAssembly, or the browser's built-in detector where available), scan from a photo, or type the digits.
- **Real product data** — looked up on [Open Food Facts](https://world.openfoodfacts.org) and cached in MongoDB.
- **Health score (0–100)** — 60% Nutri-Score 2023 nutrition quality, 20% NOVA processing level, 20% ingredient & additive safety. Every point is explained in the "How is this calculated?" view.
- **Ingredient check** — each additive (INS / E-number) and ingredient of concern is matched against EFSA, WHO, IARC and FDA evaluations.
- **Add a missing product** — if a barcode isn't found, users can add it: the app reads label photos (Gemini), matches the product on Open Food Facts by name, or searches the web (Gemini + Google Search), then the user reviews and saves it.
- **Personal profile** — allergies (red / amber / green alerts), diets, goals and health conditions.
- **Healthier alternatives**, **favourites**, **history**, **AI food-scientist analysis** and a **dietitian portal** where registered dietitians review products.

---

## Project structure

```text
├── index.html                  # HTML entry for the React app
├── src/                        # FRONTEND (React)
│   ├── main.tsx                # Picks the shopper app or the /dietitian portal
│   ├── App.tsx                 # Main page: search, scan, results, recent items
│   ├── components/             # Modals and UI (scanner, product details, add product, profile…)
│   ├── lib/barcodeScanner.ts   # Barcode decoding (ZXing WebAssembly / native detector)
│   ├── services/api.ts         # All calls to the backend API
│   ├── types.ts                # Shared TypeScript types for the frontend
│   ├── index.css               # Tailwind CSS
│   └── assets/                 # Images
│
├── server/                     # BACKEND (Express API)
│   ├── index.ts                # Local server entry (npm run dev / npm start)
│   ├── vercelEntry.ts          # Vercel serverless entry
│   ├── app.ts                  # Express app setup
│   ├── db.ts                   # MongoDB connection (falls back to in-memory storage)
│   ├── routes/api.ts           # All /api endpoints
│   ├── middleware/auth.ts      # JWT login tokens
│   ├── models/                 # MongoDB models: User, Product, DietitianReview
│   ├── services/
│   │   ├── openFoodFacts.ts        # Product lookup, search, alternatives
│   │   ├── nutritionAnalyzer.ts    # Health score (Nutri-Score + NOVA + additives)
│   │   ├── ingredientAnalyzer.ts   # Finds additives / ingredients of concern in a label
│   │   ├── productContribution.ts  # "Add a product" pipeline + Gemini helpers
│   │   ├── allergenEngine.ts       # Allergy alerts
│   │   ├── personalizedWarnings.ts # Warnings for diets, goals and health conditions
│   │   └── dietitianOpinion.ts     # Dietitian-style verdict (AI or rule-based)
│   └── data/
│       ├── additiveRisks.ts    # Additive & ingredient risk knowledge base (with sources)
│       └── catalog/            # Built-in demo catalog (approximate, fallback only)
│
├── shared/regions.ts           # Shopping regions, used by frontend and backend
├── scripts/build-vercel.mjs    # Builds the Vercel deployment bundle
├── vercel.json                 # Vercel settings
└── .env.example                # Template for environment variables
```

---

## Running locally

Requires **Node.js 20+**.

```bash
npm install
cp .env.example .env     # then fill in your values (see below)
npm run dev              # http://localhost:3000 (or the PORT in .env)
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the API and the React app with hot reload |
| `npm run build` | Build the frontend into `dist/` |
| `npm start` | Start the server (set `NODE_ENV=production` to serve `dist/`) |
| `npm run build:vercel` | Build the frontend and the Vercel bundle |
| `npm run typecheck` | Check TypeScript types |

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Recommended | MongoDB Atlas connection string. Without it, data is kept in memory and lost on restart. |
| `JWT_SECRET` | **Yes in production** | Long random string used to sign login tokens. |
| `GEMINI_API_KEY` | Optional | Enables AI analysis, AI dietitian opinion, label-photo reading and AI web lookup. Get one at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). |
| `GEMINI_MODEL` | Optional | Override the Gemini model (default `gemini-3.5-flash-lite`, which has a much larger free-tier quota than the full Flash models). |
| `PORT` | Optional | Local server port (default `3000`). |

> Live camera scanning needs **https** or **localhost**. On a phone, use the deployed https link — or "Scan from photo", which works everywhere.

---

## Deploying to Vercel

1. Push to GitHub and import the repository in Vercel (settings come from `vercel.json`).
2. Add `MONGODB_URI`, `JWT_SECRET` and `GEMINI_API_KEY` under **Project → Settings → Environment Variables**.
3. In MongoDB Atlas → **Network Access**, allow `0.0.0.0/0` (Vercel has no fixed IP addresses).
4. Deploy. The frontend is served as static files and `/api/*` runs as a serverless function.

---

## How the health score works

| Part | Weight | Based on |
| --- | --- | --- |
| Nutrition quality | 60% | Official **Nutri-Score 2023** algorithm on the per-100 g nutrition table (energy, sugars, saturated fat, salt vs. protein, fibre, fruit/veg) |
| Processing level | 20% | **NOVA** group 1–4 (from Open Food Facts, or estimated from the ingredients list) |
| Ingredients & additives | 20% | Each additive / ingredient of concern lowers the score by its risk level (high / moderate / low), using EFSA, WHO, IARC and FDA evaluations |

A product containing a high-concern ingredient (e.g. trans fat, titanium dioxide, nitrites) is capped at 40. Missing label data is treated as neutral and listed in the score view.

Grades: **A** ≥ 80 · **B** ≥ 65 · **C** ≥ 45 · **D** ≥ 30 · **E** < 30.

This app gives general information, not medical advice. Always check the physical pack, especially for allergens.
