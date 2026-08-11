# Förvaltnings- och driftförutsättningar – MassVis

## 1. Syfte och status

MassVis är ett verksamhetsstöd för mottagning, attest, provtagning, lagerhållning och spårbarhet av avfall, biprodukter och produkter. Lösningen hanterar bland annat leveransplaner, inleveranser, högar, uttag, behandling, provresultat, behov, rapporter och revisionslogg.

Den aktuella versionen är en **pilot/prototyp**. Den är lämplig för att verifiera arbetssätt, behörigheter och informationsbehov, men ska genomgå teknisk och verksamhetsmässig produktionssättning innan den hanterar skarp verksamhetsdata i kommunens förvaltning.

## 2. Nuvarande teknisk lösning

| Del | Nuvarande lösning | Kommentar |
|---|---|---|
| Källkod och versionshantering | Privat GitHub-repo | `main` är huvudgren. |
| Webbapplikation | Statisk HTML, CSS och JavaScript | Ingen klientramverk- eller byggkedja utöver Vercel-build. |
| Publicering | Vercel | Produktionsmiljö med serverfunktion för användaradministration. |
| Data och autentisering | Supabase/PostgreSQL och Supabase Auth | Pilotens delade data och e-post/lösenordsinloggning. |
| Serverfunktion | Vercel API route (`api/admin-users.js`) | Skapar, ändrar och tar bort användare via serverlagrad nyckel. |
| Bilagor | Ingen separat produktionslagring ännu | Bilagehantering behöver beslutas innan skarp drift. |

## 3. Data och informationshantering

I pilotversionen sparas huvuddelen av applikationens delade tillstånd i en JSON-kolumn i posten `public.app_state`. Den omfattar bland annat inleveranser, uttag, högar, lager, behov, provtagning, behandling och revisionslogg.

Detta är avsiktligt enkelt för pilotdrift, men är inte rekommenderad målarkitektur för skarp drift. För produktionsversionen bör data normaliseras till egna tabeller, minst för:

- anläggningar och lagringsplatser,
- högar och materialsaldon,
- leveransplaner och inleveranser,
- uttag, flyttar och behandlingar,
- prover, provkrav och provresultat,
- behov/projekt och tillstånd,
- revisionslogg,
- bilagereferenser.

Saldon ska i första hand kunna härledas från spårbara händelser (inleverans, uttag, flytt och behandling) och inte vara fritt redigerbara värden.

## 4. Behörighet och säkerhet

### Roller i pilotversionen

| Teknisk roll | Verksamhetsbehörighet |
|---|---|
| `transportor` | Registrerar planerade och nya inleveranser samt uttag. |
| `lasbehorig` | Läser översikter, lager, rapporter och revisionslogg. |
| `anlaggningsansvarig` | Hanterar planer, attest, provtagning, lager, behandling, rapportering, rättelser och användare. |

### Säkerhetskrav

- Row Level Security (RLS) ska vara aktiverad för alla exponerade databastabeller.
- Endast autentiserade användare med profil i `public.user_profiles` får läsa pilotens delade data.
- Servernycklar får endast ligga i den serverbaserade miljön, aldrig i källkod, klient eller dokumentation.
- Publishable key får förekomma i klientkonfiguration; den ersätter inte behörighetsregler i databasen.
- Användaradministration ska loggas och begränsas till behörig administratör.
- Produktion bör använda kommunens identitetsplattform, normalt Microsoft Entra ID, i stället för lokala lösenord.

## 5. Konfiguration och hemligheter

Följande konfiguration används i den nuvarande Vercel/Supabase-piloten:

| Variabel | Användning | Hantering |
|---|---|---|
| `SUPABASE_URL` | Projektets API-adress | Vercel-miljövariabel. |
| `SUPABASE_ANON_KEY` | Publishable key för verifiering och klientanrop | Vercel-miljövariabel; publik nyckel får även ligga i klientkonfiguration. |
| `SUPABASE_SERVICE_ROLE_KEY` | Serverbehörighet för användaradministration | Hemlig Vercel-miljövariabel. Får aldrig checkas in. |

Minst produktions- och testmiljö ska ha separata projekt, databaser och nycklar. Miljövariabler ska lagras i kommunens godkända hemlighetshantering vid produktionssättning.

## 6. Drift, backup och återställning

Före produktionssättning ska ansvarig IT-funktion fastställa:

- systemägare, förvaltningsansvarig och tekniskt driftansvar,
- krav på tillgänglighet, supportfönster och incidenthantering,
- databasbackup, retention och regelbundna återläsningstester,
- backup och versionshantering för bilagor,
- övervakning av fel, prestanda och misslyckade inloggningar,
- loggretention och åtkomst till revisionslogg,
- återställningsmål: RPO (maximal dataförlust) och RTO (återställningstid),
- process för säkerhetsuppdateringar och nyckelrotation.

## 7. Personuppgifter och informationssäkerhet

Lösningen kan behandla namn, e-postadress, roll, revisionslogg och verksamhetsrelaterat underlag. Innan produktionsdrift ska kommunen bedöma:

- rättslig grund, informationsklassning och personuppgiftsbiträdesavtal,
- lagringsplats/region och eventuell tredjelandsöverföring,
- gallring och bevarande av användar- och revisionsuppgifter,
- hantering av skyddsvärda bilagor och sekretessbelagd information,
- krav enligt kommunens informationssäkerhetspolicy och arkitekturprinciper.

## 8. Rekommenderad målarkitektur

En möjlig målarkitektur i kommunens IT-miljö är:

- webbapplikation i kommunens godkända driftmiljö,
- Microsoft Entra ID för inloggning och grupp-/rollstyrning,
- Azure Database for PostgreSQL eller annan godkänd relationsdatabas,
- Azure Blob Storage eller annan godkänd objektlagring för bilagor,
- central hemlighetshantering, exempelvis Azure Key Vault,
- central loggning, övervakning och säkerhetsuppföljning,
- CI/CD med separata test- och produktionsmiljöer.

Val av målarkitektur beslutas av kommunens IT- och informationssäkerhetsfunktion. Supabase och Vercel kan fortsatt användas för pilot, om det är förenligt med kommunens krav.

## 9. Inför överlämning till kommunens IT

Följande underlag bör finnas färdigt:

1. Godkänd informationsklassning och kravbild.
2. Normaliserad datamodell och migrationsplan från pilotens `app_state`.
3. Beskrivning av integrationspunkter och API:er.
4. Behörighetsmodell kopplad till verksamhetsroller och Entra ID.
5. Dokumenterad installations-, konfigurations- och releaseprocess.
6. Driftinstruktioner, backup-/återställningsrutin och incidentprocess.
7. Testprotokoll för behörighet, spårbarhet, datakvalitet och återställning.
8. Överlämning av repo, miljöer, domäner, konton och ägarskap.

## 10. Kvarstående beslut

- Ska pilotens Supabase/Vercel-lösning användas under en övergångsperiod?
- Vilken målplattform, databas och filhantering godkänner kommunens IT?
- Vilka data ska bevaras, gallras eller exporteras?
- Vilka roller ska finnas i skarp drift och vem administrerar dem?
- Vilka integrationer krävs mot diarier, kartor, ärendehantering eller andra system?
- Vilka krav gäller för mobil användning ute i fält och eventuell offlinefunktion?

