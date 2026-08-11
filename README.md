# MassVis

Fristående verksamhetsprototyp för mottagning, attest, provtagning, lagerhållning och spårbarhet av avfall, biprodukter och produkter.

## Roller

- **Transportör** – ser endast det mobilanpassade verktyget för planerad inleverans, ny inleverans och uttag.
- **Läsbehörig** – kan läsa översikter, lager, rapporter och revisionslogg.
- **Anläggningsansvarig** – hanterar planer, attest, prov, behov, lager, behandling, rapportering och rättelser.

Demoinloggningen är endast en prototypsimulering. Produktionsversionen ska använda Microsoft Entra ID och serverkontrollerad behörighet.

## Funktioner

- Separata mottagningsvägar för avfall, biprodukt och inköpt produkt.
- Materialval begränsas av vald avfallskod.
- Hård spärr mot överskridna årstak.
- Attesterade leveransplaner.
- Obligatoriskt provtagningsbeslut vid attest för jord- och stenmassor.
- MRR, KM, MKM, tidigare representativt prov, provtagning ej nödvändig och kompletterande fritextkrav.
- Provtagning räknas inte som utförd förrän ett resultat har bifogats till transport eller hög.
- Kompletterande provkrav kan läggas till i efterhand.
- Behov kan innehålla diarienummer och bilagor.
- Lager kan filtreras mellan avfall och produkter samt grupperas per hög eller avfallskod/produkt.
- Behandlat avfall kan läggas i generellt lager utan koppling till ett projektbehov.
- Periodrapporter för mottagna vikter och volymer.
- Behörighetsstyrda rättelser med revisionslogg.

## Delad pilotdata med Supabase

Prototypen kan köras med delad state i Supabase/PostgreSQL. Utan konfiguration faller den tillbaka till webbläsarens `localStorage`.

1. Skapa ett Supabase-projekt.
2. Kör SQL-filen `supabase/migrations/001_app_state.sql` i Supabase SQL Editor.
3. Fyll i `supabaseUrl` och `supabaseAnonKey` i `app-config.js`.
4. Deploya om appen.

Detta är ett pilotlager som sparar hela prototypens tillstånd i tabellen `app_state`. Nästa steg inför Azure är att normalisera tabellerna och flytta till Azure Database for PostgreSQL, Azure Blob Storage och Microsoft Entra ID.

## Pilotinloggning och roller

Appen kan använda Supabase Auth med e-post och lösenord. Kör `supabase/auth-and-rls.sql` i Supabase SQL Editor efter att `app_state` finns. Scriptet skapar `user_profiles` och skärper RLS så delad data kräver inloggad användare med profil.

För att ge en användare roll:

1. Skapa användaren i Supabase under Authentication -> Users och sätt ett lösenord.
2. Kör exemplet längst ned i `supabase/auth-and-rls.sql` och byt e-post, namn och roll.
3. Låt användaren logga in i appen med e-post och lösenord.

Tillåtna roller är `transportor`, `lasbehorig` och `anlaggningsansvarig`.

### Skapa användare från appen

Anläggningsansvarig kan skapa nya användare under **Inställningar -> Användare**. Funktionen skapar Supabase Auth-kontot, sätter ett tillfälligt lösenord och sparar rollen i `user_profiles`. Samma vy listar inlagda användare och kan uppdatera roller eller ta bort konton. Lösenord visas inte eftersom Supabase bara lagrar dem som skyddade hashvärden.
Appens egen lösenordsgräns för inloggning och nya tillfälliga lösenord är 5 tecken. Kontrollera även Supabase Auth -> Policies om Supabase-projektet har en högre lösenordspolicy.

Riskåtgärder som **Nollställ data** visas bara för e-postadresser i `systemOwnerEmails` i `app-config.js`. Lämna listan tom om ingen ska kunna nollställa pilotdatan från appen.

För att detta ska fungera i Vercel behöver projektet ha miljövariablerna:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_ANON_KEY` (valfri men rekommenderad för verifiering)

Lägg aldrig `SUPABASE_SERVICE_ROLE_KEY` i `app-config.js`; den ska bara finnas som servermiljövariabel. Första anläggningsansvariga användaren behöver fortfarande skapas manuellt med SQL-exemplet ovan.

## Säkerhetskopiering i produktion

Den statiska prototypen är inte en produktionsdatabas. En produktionslösning bör ha:

- PostgreSQL med automatiska dagliga säkerhetskopior och kontinuerlig point-in-time recovery.
- Separat objektlagring för PDF-filer, kartor och tillstånd med versionshantering.
- Krypterad backup i en annan region eller separat lagringsmiljö.
- Regelbundna automatiska återläsningstester.
- Export av historik och nuläge i ett öppet format, exempelvis JSON/CSV plus bilagearkiv.
- Dokumenterade återställningsmål för maximal dataförlust och återställningstid.

## Lokal körning

Öppna `index.html` direkt eller kör en lokal statisk webbserver.
