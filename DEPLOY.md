# Gratis på nettet (ca. 15 min.)

Du får en adresse som `https://velo-lager.onrender.com`, som din far kan åbne på telefon og computer.

**Vigtigt:** Render’s gratis server “sovner” efter ca. 15 min. uden besøg. Første åbning tager ~1 minut. Data og billeder gemmes i databasen og går **ikke** tabt.

## 1. Kode på GitHub (gratis)

1. Opret en tom repository på [github.com/new](https://github.com/new) (fx `velo-lager`).
2. I projektmappen på din PC:

```powershell
cd C:\Users\tomny\velo-lager
git add -A
git commit -m "Velo-lager"
git branch -M main
git remote add origin https://github.com/DIT-BRUGERNAVN/velo-lager.git
git push -u origin main
```

`.env` kommer **ikke** med (den er i `.gitignore`).

## 2. Database på Neon (gratis, varig)

1. Gå til [neon.tech](https://neon.tech) og opret en gratis konto.
2. Opret et nyt projekt (vælg EU-region hvis I er i Danmark).
3. Kopiér **connection string** (starter med `postgresql://...`).
4. Gem den til trin 3.

Neon forbliver gratis til hobbybrug og udløber ikke efter 30 dage (i modsætning til Render Postgres).

## 3. Deploy på Render (gratis)

1. Gå til [render.com](https://render.com) og opret konto (kan logge ind med GitHub).
2. **New → Web Service** → vælg dit `velo-lager` repository.
3. Indstillinger:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Plan:** Free
4. Under **Environment Variables**, tilføj:

| Key | Value |
|-----|--------|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | din Neon connection string |
| `APP_PASSWORD` | den adgangskode din far skal bruge (vælg selv) |
| `APP_SECRET` | en lang tilfældig streng (fx 32 tegn) |

5. Klik **Create Web Service** og vent 3–5 minutter.

6. Åbn URL’en (fx `https://velo-lager.onrender.com`) og log ind med `APP_PASSWORD`.

## Efter deploy

- Gem linket som genvej på telefonen.
- Del **kun** adgangskoden med familien.
- For mange store billeder: brug komprimerede billeder (mobilfoto er ofte fint).

## Hvis noget fejler

- **Deploy fejler:** tjek at Build Command og Start Command matcher ovenfor.
- **Tom side efter login:** tjek at `DATABASE_URL` er korrekt i Render.
- **“Ikke logget ind”:** sæt `APP_SECRET` og deploy igen; ryd cookies i browseren.