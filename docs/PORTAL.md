# WowCompany – portal, Convex, Discord

Osebna, nekomercialna stran za spremljanje WoW Forever junakov skupine prijateljev (~30 igralcev, EU).
Produkcija: https://wowcompany.vercel.app · GitHub `sinkec/wowcompany` (javen) · Convex projekt `wowcompany` (dev + prod).
Vse mora ostati v **brezplačnih paketih** (§8). Varnost: [SECURITY.md](SECURITY.md). Pravila: [RULES.md](RULES.md).

## 1. Sklop

| Del | Izbira |
|---|---|
| Frontend | SvelteKit 3 (Svelte 5) + Tailwind v4 + shadcn-svelte, `@sveltejs/adapter-vercel`, LayerChart (shadcn `chart`), motion |
| Gostovanje | Vercel Hobby (brez cronov – ves časovni del je v Convexu) |
| Baza, cron, API | Convex Free (`convex-svelte`, klient inicializiran v `src/hooks.ts`) |
| Prijava | Better Auth + Google prek Convex komponente, `@mmailaender/convex-better-auth-svelte` |
| Discord | webhook (objave), bot žeton (objave runov, registracija ukazov), HTTP Interactions (slash ukazi) |
| Viri podatkov | Battle.net API (`profile-forever-eu`), Companion (runi, oprema, rekordi, koledar), Blizzard novice |
| Runtime | Bun |

## 2. Arhitektura

```
Battle.net API ◄── poller (Convex, samonačrtovana veriga, If-Modified-Since → večinoma 304)
                     │
Companion ──https──► Convex HTTP akcije /companion/* (Bearer žeton naprave)
                     │
                 Convex tabele ──► žive naročnine ──► SvelteKit na Vercelu (javno / član / admin)
                     │
                 Discord: webhook (seje, koledar), bot (runi), /api/discord/interactions → Convex /discord/interactions
```

- **Poller** (`poll.ts`): veriga v tabeli `pollChain` (`poll.begin` takoj načrtuje naslednji zagon), `poll watchdog` cron
  (15 min) zažene mrtvo verigo. Interval `settings.pollIntervalSec` (privzeto 60 s), pavza v Office → System → Polling & budget.
  Ena akcija prebere `pollState`, pogojno vpraša Blizzarda za vse junake (≤ 10 hkrati), ob 200 prenese pod-endpointe
  in z eno mutacijo (`poll.apply`) zapiše povzetek, podrobnosti, zgodovino in dogodke – samo ob spremembi.
- **Dev poller je ustavljen** (da Discord objave niso podvojene); za razvoj ga vklopi v dev Office → System → Polling & budget.
- Blizzard posodobi profil **ob odjavi** iz igre → Discord objava je povzetek seje (level, ilvl, kills, deaths, loot …).
- Poizvedbe ne berejo ure – čas pošlje brskalnik (zaokrožen na uro).

## 3. Blizzard API (Forever) – dejstva

- Client credentials, namespaci `profile-forever-eu`, `dynamic-forever-eu`, `static-forever-eu`.
- Liki **nimajo realma**: `/profile/wow/character/{ime}-{priimek}` (male črke), npr. `sinek-helgater`.
- Pod-endpointi: `equipment`, `statistics`, `character-media`, `specializations`, `professions`, `pvp-summary`,
  `achievements/statistics`. `Last-Modified` + `If-Modified-Since` → 304.
- Lik pod levelom 10 ali še ne odjavljen → 404. Guild roster: `/data/wow/guild/{slug}/roster` (cron enkrat na dan).
- **Item level:** od ~23. 11. 2026 profil ne vrača `equipped_item_level`, `average_item_level` ne `level` predmetov →
  item level je **samo iz igre** (ADDON.md §5, RULES.md §3).
- Forever `data/wow/item/{id}` vrne 404; retail `static-eu` in `static-classic-eu` poznata klasične predmete
  (ime, kakovost) → `companion.enrichItems`, cache `itemInfo`. Samo-Forever predmete pozna samo addon (`v1|ITEM`).
- Nekatere ikone na `render.worldofwarcraft.com/forever-eu/…` vrnejo 403 – ista ikona je na `/eu/…`.
- Verzija igre: `static-forever-eu` se razreši v `static-<patch>_<build>-forever-eu` → sezone (STATS.md §4).
- Realm = regija + ruleset (Forever API realmov nima); Office → System → Realm (`realms.ts`).

## 4. Vloge in dostop

| Vloga | Kdo | Vidi |
|---|---|---|
| Admin (Guild Master) | prvi prijavljeni na novi bazi | vse; Office (`/admin`) |
| Član | uporabnik, ki mu je admin potrdil junaka | zasebna polja vseh junakov, runi, koledar |
| Obiskovalec | neprijavljen ali nepotrjen | samo polja, ki jih admin odpre |

- Dodajanje junaka: prijava → »Ime Priimek« (predlogi iz guild rostra) → Blizzard predogled → prošnja (`claims`,
  največ 3 odprte) → admin Accept/Reject v Office → Petitions.
- Alti: `/settings` → Heroes (make main, disown, remove, nov alt = prošnja).
- Brisanje runa: član prosi (`runDeletion.request`), admin potrdi.

## 5. Vidnost

`settings.publicFields` (splet za obiskovalce) in `settings.discordFields` (Discord) – Office → Website → Who sees what.

- Identiteta (ime, priimek, povezava) je vedno javna.
- Povzetek: `level`, `classId`, `race`, `faction`, `guild`, `avatar`, `ilvlEquipped` (privzeto javno), `experience`,
  `ilvlAverage`, `achievementPoints`, `lastLogin`, `kills`, `deaths`, `quests`, `honorableKills`, `counters`, `talents` …
- Sekcije strani lika: `equipment`, `stats`, `professions`, `counters`, `allStats`, `history`.
- Runi: `runs`, `runDetails`, `runDeaths`, `runLoot` (privzeto samo člani). Koledar: `calendar` (prazniki vedno javni).
- `lastLogin` je glavno stikalo za Tavern Gossip (razkrije čas odjave) in za Discord objave sej.
- Filtriranje: `lib/access.ts`, `lib/runsView.ts`; test `bun run check:visibility` (dev, ~9000 preverjanj).

## 6. Strani

| Pot | Vsebina |
|---|---|
| `/` | hero z novico, *Coming up*, zadnji runi, novice |
| `/heroes` | roster (Cards / List, iskanje) + Tavern Gossip |
| `/leaderboards` | Glory / This Week / Hall of Shame, sestava |
| `/c/[slug]` | junak: Gear & Guts, Talents, Progress, Professions, Every Stat Ever, Runs, Logs (parsi), Personal Records |
| `/runs`, `/runs/[id]` | Dungeon Runs: meter, Bosses, Autopsies, Timeline, Combat Log, Loot, Big Numbers, Replay |
| `/rankings` | po dungeonu/bossu top DPS/HPS, Speed demons, All-Stars, Best value, Keyboard Hall of Shame |
| `/calendar` | naši dogodki + prazniki iz igre, RSVP |
| `/link` | povezava Companiona, prenos aplikacije (`GetApp.svelte`) |
| `/settings` | Overview, Heroes, Companion & addon, Account (Time & date) |
| `/archive` | izvoz arhiva po menjavi realma (člani) |
| `/admin` | Office: Community (Petitions, Heroes, Members) · Website (Who sees what, Home page, Events, News, Parse seasons) · Discord (Connection, Posts, Slash commands) · System (Realm, Polling & budget, Diagnostics, Security) |
| `/privacy`, `/terms` | |

UI pravila: shadcn-svelte povsod (`Table` + `SortHead`, `ToggleGroup`, `SimpleSelect`, `Tip`, `ask()`), razredi iz
`routes/layout.css`, časi skozi `lib/datetime.svelte.ts` (uporabnikove nastavitve časa).

## 7. Discord

- **Objave (webhook):** povzetek seje ob odjavi (prazne seje se preskočijo; z novimi predmeti počaka na opremo iz igre,
  največ 10 min), koledar (ob shranjevanju + opomnik uro prej). Ime v nogi `brandName()`.
- **Objava runa (bot):** 5 min po prvem uploadu (`discord.postRun`, enkrat): bossi, čas, party z DPS/HPS in Company Parse,
  nagrade, smrti, kocke.
- **Slash ukazi** (HTTP Interactions): `/roster`, `/hero`, `/leaderboard`, `/parses`, `/events`, `/news`.
  Vercel pot `/api/discord/interactions` posreduje Convex akciji `/discord/interactions`, ki preveri Ed25519 podpis in
  starost (≤ 5 min) in odgovori iz internih poizvedb po Discord vidnosti.
- Nastavitve: Office → Discord (webhook URL, bot žeton – write-only; App ID, Public Key, Server ID samodejno).
  **Po spremembi ukazov:** Office → Discord → Slash commands → **Register commands**.
- Vsa sporočila imajo `allowed_mentions: { parse: [] }`.

## 8. Proračun brezplačnih paketov

| Convex Free | Ocena | Ukrep |
|---|---|---|
| 1 M klicev / mesec | ~100 k (+ Companion ~1 k) | samonačrtovan poller, mutacija samo ob spremembi |
| 1 GB DB I/O / mesec | ~200–300 MB | `pollState` en dokument; povzetki ločeni od podrobnosti; veliki deli runa ločeno |
| 0,5 GB baze | nekaj MB | zgodovina samo sprememb; analiza runa ~30–130 KB |
| 20 GB-ur akcij | < 5 % | 304 odgovori, vzporedni klici |

DB I/O je ozko grlo (Convex šteje vsak prebran dokument v celoti):

| Kaj | Rešitev |
|---|---|
| Junak → Logs | poizvedba samo ob odprtem zavihku; en `parsePools` dokument na skupino |
| Rankings | `parsePools` sezone + majhne vrstice `clears` |
| Run → boss razčlenitev | `runBossDetails`, naloži se ob kliku na igralca |
| Run → oprema | `runs.gear` ob kliku |
| Feed | `events.recent` z indeksom, limit 20 |

Free plan ima trde meje (ob presegu zapisi padejo, računa ni). Poraba: Office → System → Polling & budget in Convex dashboard → Usage. Vercel: samo SSR in slash ukazi.
Battle.net: ~1–2 k zahtev/h od 36 k/h; ob 429 ponovni poskus.

## 9. Convex: datoteke in tabele

| Datoteka | Naloga |
|---|---|
| `poll.ts`, `roster.ts`, `players.ts`, `events.ts` | poller, guild roster, junaki, feed |
| `claims.ts`, `admin.ts`, `profile.ts`, `site.ts` | prošnje, Office, uporabnikove nastavitve, vsebina strani |
| `companion.ts`, `companionHttp.ts`, `runs.ts`, `runDeletion.ts` | Companion API, runi |
| `seasons.ts`, `realms.ts`, `calendar.ts`, `news.ts`, `dungeonMaps.ts`, `diagnostics.ts` | sezone, realm, koledar, novice, karte, diagnostika |
| `discord.ts`, `bot.ts`, `integrations.ts` | objave, slash ukazi, nastavitve Discorda |
| `security.ts`, `lib/securityLog.ts`, `lib/rateLimit.ts`, `lib/devices.ts`, `lib/access.ts` | varnost |
| `lib/gameGear.ts` | item level in oprema iz igre |

Tabele (glavne): `roles`, `profiles`, `claims`, `players`, `summaries`, `details`, `history`, `events`, `settings`,
`pollState`, `pollChain`, `gameGear`, `secrets`, `devices`, `deviceLinks`, `runs`, `runDetails`, `runBossDetails`,
`runParticipants`, `runProgress`, `runReplay`, `heroRecords`, `parses`, `parsePools`, `clears`, `seasons`,
`calendarEvents`, `news`, `siteContent`, `archives`, `dungeonMaps`, `diagnostics`, `securityLog`; predpomnilniki
`itemIcons`, `itemInfo`, `itemDetails`, `talentInfo`, `classSpecs`, `guildRoster`, `guildRosterMeta`.

**Croni** (`crons.ts`): poll watchdog (15 min), guild roster 5:00, companion link cleanup 4:30, game patch 5:15,
wow news 5:45, realm archive purge 4:00, security log purge 4:20.

## 10. Ukazi

```bash
cd web
bunx convex dev                     # dev funkcije (pusti teči)
bun run dev                         # http://localhost:5173
bun run check                       # svelte-check
bun run test                        # enotski testi (bun test tests/)
bunx tsc -p src/convex/tsconfig.json --noEmit
bun run check:visibility            # javno/zasebno na dev
bun run check:companion             # Companion E2E na dev (za sabo pobriše)
bun run env:push [-- --prod]        # web/.env -> Convex env (*_PROD za produkcijo)
bun run discord:register            # slash ukazi (ali gumb v Office)
bunx convex run [--prod] admin:refetchAll && bunx convex run [--prod] poll:run '{"force":true}'
git push origin main                # Vercel: convex deploy (prod) + build (vercel.json v korenu)
```

Prod zapise (`--prod`) poganja lastnik.

## 11. Odprto

- Google Auth Platform → Branding + **Publish app** (brez logotipa – logotip sproži preverjanje blagovne znamke).
- Meritev porabe Convexa po tednu z več Companion uporabniki.
- Na prod nepreverjeno s prijavo: »Edit in the Office« iz koledarja, izbirnik datuma v Events, Time & date.
