# Prisväljaren den 22 december 2026

Jämförelsen gäller kundens leveranser `Filer 20261211` och `Filer 20261222`
samt prisväljaren i ADinQ före den här ändringen. Filerna i leveranserna är
referensmaterial. Prisväljaren körs i Nuxt och Nitro med samma inloggning,
behörighetskontroller, databas och e-posttjänst som tidigare.

## Vad som har ändrats i underlaget

| Del | Skillnad från 11 december | Hur sajten hanterar det |
| --- | --- | --- |
| Formulär och tema | Ny HTML och ändrad `theme-dark.css`. Den ljusa bokningsportalen har en bred arbetsyta, kort och säljverktyg överst. | Säljare och administratörer får portalen efter intern inloggning. Besökare, mottagare av kundlänkar och förhandsgranskare behåller sajtens layout. |
| Butiksdata | Exporten innehåller samma 239 butiker och 19 storbildsplatser som den nya HTML-filen. Inga tillkommande eller borttagna platser. | D1 är fortsatt källa. Profil, postnummer, systemtyp för Butiks-TV och maxlängd för Storbild ryms i `details`. |
| Willys | `900905` PP – Tempo Sävsjö har bytt kedja från Willys till Tempo. Rikspaketet väljer på profil och utesluter Power Pictures. | Migreringen rättar den tidigare raden och fyller i saknade Willys-profiler på kända Willys-rader. Servern kräver hela det behöriga urvalet. Den befintliga kalendern stödjer enskilda dagar och hela måndag–söndag-veckor. |
| Storbild | `5246` Rojan Food har fått stillbildsformaten jpg och png. | Migreringen fyller i formatet om det saknas. Övriga platsuppgifter och prislistor ligger kvar. |
| Bilder och beläggning | Extra negativ logotyp. De 18 platsbilderna, tidigare logotyper, bakgrund, beläggningsfil och tillhörande PHP-fil är oförändrade. | Lokal logotyp för respektive tema. Platsbilder går via CMS och R2. Beläggningen läses från privat D1. |
| Offertregister | Nya `offert.php` och nya reglage för namn, nummer, sökning, uppdatering, länk, radering och orderstatus. | Nitro hanterar offerterna. D1 lagrar krypterat underlag och krypterade uppgifter för listan. Årsserien och versionskontrollen hanteras atomiskt i D1. |
| Försäljningsregler | Två paket med ljud, och en prisfaktor för halv visningsandel på Butiks-TV. | Reglerna finns i `price_picker_rules`. Samma serverberäkning används för kalkyl, offert och inskick. |
| Instruktioner och drift | Ett nytt överlämningsdokument ersätter tidigare separat material i leveransen. | De befintliga integrationerna är kvar. Inga konton, nycklar, klientskript eller PHP-tjänster har importerats. |

## Så fungerar de nya valen

- **Fastpris** gäller i en butik utan provision för fem sekunders visning.
  Kunden levererar en bild på 1920 × 1080 pixlar. Ljudläggning och
  kvalitetssäkring ingår en gång i priset. Bindningstiden är sex eller
  tolv månader. Belopp och prisfaktorer hämtas ur det privata prisunderlaget.
  Perioden är sammanhängande. Egna scheman, alternativa visningsandelar och
  ytterligare prisjusteringar kan inte kombineras med paketen.
- **Datum** i mockens gränssnitt styr sändningsperiod och offertens giltighet.
  Inga datum för när paketpriserna får säljas anges. Båda kan därför väljas
  direkt. CMS-fälten för fastpris under **Prisväljaren – inställningar**
  begränsar vid behov nyförsäljningen för båda paketen. Gränserna gäller
  inklusive angivna dagar i svensk tid. Redan utfärdade offerter följer sitt
  eget giltighetsdatum och de ordinarie priskontrollerna.
- **Visningsandel** för ordinarie Butiks-TV kan ändras av admin. Kvarts,
  halv, hel och dubbel andel beräknas på servern före avrundning. Egen
  andel avser procent av slingan. Priset utgår från slinglängden i D1
  och beläggningen från respektive spelares slinga.
  Närliggande säljtips visas enbart för admin.
- **Rikspaketet** visar antalet valbara Willys-butiker och ett frånpris
  som servern hämtar ur den aktuella prislistan. Vid kontrollen av den
  här leveransen kunde kunder välja 201 butiker och personal 202.
- **Kampanjsammanställningen** visar platser, skärmar, räckvidd, dagar,
  material och pris för vald period. När det går att jämföra med ett helår
  räknar servern ut årspriset. Ett preliminärt prisförslag kan skrivas
  ut före materialvalet och visar då att material tillkommer.
- **Urval** kan utgå från den första valda butikens ort vid radiesökning.
  Power Pictures finns kvar som enskilda platser med den befintliga
  tillgänglighetsförfrågan. Snabbknappen för hela gruppen har tagits bort.
- **Period och material** har snabbval ovanför datumfälten och en spärr för
  Portalen på Butiks-TV. Endast 5, 8, 10 eller 15 sekunder godtas. Ett
  felaktigt val kan korrigeras direkt. Färdig film beskrivs som MP4 med ljud.
  Valda material ligger kvar vid navigering bakåt. Ledtiden beror på
  faktiskt valda produkter.
- **Offert och utskrift** delar en mall med logotyp, kontaktkort, fyra
  nyckeltal, platstabell och en prisspecifikation med eventuell rabatt.
  Vid utskrift följer befintliga avtalsvillkor och information om
  personuppgifter med på A4.

## Behörighet och kundlänkar

Säljare ser egna sparade offerter. Admin kan se och radera alla samt öppna
en annan säljares offert som kopia. Bara utställaren kan uppdatera en
oanvänd offert på befintligt nummer och befintlig länk. **Släpp aktiv offert**
behåller formulärets val och bryter kopplingen till originalet.

Alla som har kundlänken kan läsa offerten, inklusive företag, kontaktperson,
säljarens kontaktuppgifter och priset för kampanjen. Internt offertnamn,
kundens telefon, e-post och fakturauppgifter ingår inte i länksvaret.
Länken innehåller en slumpnyckel i `#o=`. Webbläsaren skickar därmed inte
nyckeln i sidans URL till servern. `?o=` accepteras för samma D1-nyckel.
Äldre `#offert=`-länkar hanteras enligt tidigare kontroller. Äldre offerter
saknar registerpost och syns därför inte i listan. Lokala utkast innehåller
fortfarande inga kontaktuppgifter.

Preliminära offerter utan material kan läsas och skrivas ut. En beställning
eller förfrågan kräver komplett material och tillåtet startdatum. Efter
inskick visar listan status och ärendereferens. Nya ändringar görs i en
kopia. Utgångna offerter försvinner ur listan och följer befintlig gallring.

## Excel och D1

Arbetsboken saknades i leveransen den 22 december. Vid jämförelsen
stämde exportens 53 prisrader och 20 produktionsartiklar med lokal D1.
Prisväljaren identifierar varje plats med medium och `MP_ID`.
Behåll D1:s mer precisa koordinater och de spelar-ID:n som saknas i exporten.
Beläggning hanteras separat. Filen i leveransen är daterad 4 december.

## Vid driftsättning

Kör migrering `0021_picker_office` på rätt D1-databas före den nya
Worker-versionen. Kontrollera att de två fastprispaketen i `campaigns`,
`butiksTvLoopSeconds` och `butiksTvHalfSovFactor` finns i respektive miljös
privata `price_picker_rules`. Dessa prisuppgifter ingår inte i migreringen.
Behåll nuvarande `NUXT_PICKER_SECRET`. Kontrollera försäljningsdatumen
i CMS om kunden anger ett tidsfönster. Övriga
driftinställningar beskrivs i [README](../README.md#price-picker).
