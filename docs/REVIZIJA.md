# UI revizija (faza 1) in plan prenove

Po [UI-PRAVILNIK.md](UI-PRAVILNIK.md) (z izjemami v §0). Datum: 1. 12. 2026. Obseg: portal `web/src` (16 strani,
~50 lastnih komponent) in Companion `desktop/src` (8 zaslonov).

## Povzetek

- Osnova je dobra: shadcn-svelte povsod, ena tema v `layout.css`, tipografski razredi (`.page-title` …), `PageHeader`,
  `SortHead`, `ask()`, en vir časa (`datetime.svelte.ts`), podatki iz Convex poizvedb (en `useQuery` na blok).
- **Barve mimo tokenov:** 70 hex vrednosti (večina barve razredov/kakovosti v `lib/wow.ts`), 24 Tailwind barv palete
  (`text-red-300`, `bg-emerald-500/80` …), `text-[#1eff00]` kot »uspeh« na 6 mestih; ni tokenov `--success/--warning/--info`.
- **Podvojeno:** značka rezultata runa (RunCard + stran runa), barve tonov (RunRow, RunCard, stran runa), prazna stanja
  (4 različne izvedbe), formatiranje števil v treh datotekah (`runs.ts`, `wow.ts`, `LineChart`).
- **Tipografija:** 13 poljubnih velikosti (`text-[11px]`, `text-[0.68rem]` …), 23 × `font-bold` (pravilnik: 400/500/600).
- **Grafi:** Chart.js (2 komponenti); pravilnik zahteva shadcn `chart` + LayerChart in barve `--chart-1…5`.
- **Okvir strani:** `max-w-6xl` (pravilnik `max-w-7xl`), domača stran nima `h1`.
- **Stanja:** večina seznamov ima prazno stanje; nalaganje pogosto kot ležeč tekst namesto `Skeleton`; napake prek toasta.
- **Animacije:** brez knjižnice; `prefers-reduced-motion` upoštevan samo v grafih.
- **Companion:** ista tema, 20 × `font-bold`, 9 hex barv, okno `minWidth` 760 (pravilnik 960).

## Strani → podatki → viri

| Stran | Podatki | Vir |
|---|---|---|
| `/` | hero (3 junaki, statistika), Coming up, zadnji runi, novice | `site.home`, `players.list`, `calendar.upcoming`, `runs.list`, `news.list` |
| `/heroes` | roster, Tavern Gossip | `players.list`, `events.recent` |
| `/leaderboards` | lestvice, sestava | `players.list` (izračun v brskalniku), `runs.topRecords` |
| `/c/[slug]` | junak, oprema, talenti, napredek (grafi), runi, parsi, rekordi, feed | `players.get`, `runs.forHero`, `runs.heroLogs`, `events.recent` |
| `/runs` | seznam runov (paginacija) | `runs.page` |
| `/runs/[id]` | run: meter, bossi, smrti, časovnica, loot, replay | `runs.get`, `runs.bossDetail`, `runs.gear` (replay v `runs.get`) |
| `/rankings` | lestvice parsov, speed, All-Stars, best value | `runs.rankings` |
| `/calendar` | dogodki, prazniki, RSVP | `calendar.range`, `calendar.upcoming`, `calendar.rsvp` |
| `/link` | povezava Companiona, prenos | `companion.linkInfo`, `claims.mine`, GitHub API |
| `/settings` | profil, junaki, naprave, čas | `profile.mine`, `companion.myDevices`, `profile.*` |
| `/admin` | Office (13 pogledov) | `admin.*`, `integrations.status`, `security.recent` … |
| `/join`, `/archive`, `/privacy`, `/terms` | prošnja, arhiv, besedilo | `claims.*`, `roster.members`, `realms.list/contents` |
| Companion | Live, Runs (+ poročilo), Records, Guide, Settings | Tauri `invoke` (`commands.rs`) |

Isti podatek se na zaslonu ne ponavlja (preverjeno na `/`, `/heroes`, `/c/[slug]`, `/runs/[id]`).

## Težave

| P | Težava | Kje |
|---|---|---|
| P1 | Barve razredov/kakovosti trdo kodirane (hex) | `lib/wow.ts:3-29`, `RunTimeline.svelte` (FALLBACK) |
| P1 | »Uspeh/opozorilo« kot paleta ali hex namesto tokena | `RunCard.svelte:20-74`, `runs/[id]/+page.svelte:313-1512`, `RunRow.svelte:11`, `SecurityLog.svelte:16-17`, `settings/+page.svelte:312`, `admin/+page.svelte:541`, `EventsAdmin.svelte:214`, `TalentTree.svelte:26-43`, `CharacterCard.svelte:65` |
| P1 | Vrste dogodkov v koledarju s Tailwind paleto | `lib/calendar.ts:13-28` |
| P1 | Grafi v Chart.js, barve mimo `--chart-*` | `ChartCanvas`, `LineChart`, `RunTimeline`, `lib/chart.ts` |
| P2 | Podvojena značka rezultata runa | `RunCard.svelte:19-23` = `runs/[id]/+page.svelte:312-316` |
| P2 | Formatiranje števil na treh mestih | `lib/runs.ts`, `lib/wow.ts:99`, `LineChart.svelte` |
| P2 | 4 izvedbe praznega stanja | `ItemSlot`, `Locked`, `SecurityLog`, `runs/[id]` |
| P2 | Nalaganje kot tekst namesto `Skeleton` | `SecurityLog`, `runs/[id]`, `calendar`, `rankings` |
| P2 | Poljubne velikosti pisave (13 različnih) in `font-bold` (23) | `HomeHero`, `RosterTable`, `heroes`, `runs/[id]` … |
| P2 | Okvir `max-w-6xl` | `routes/+layout.svelte:49,74,78` |
| P3 | Domača stran brez `h1` (hero naslov je `div`) | `HomeHero.svelte` |
| P3 | Brez skupnih animacij, `prefers-reduced-motion` samo v grafih | – |
| P3 | Companion: `font-bold`, hex, `minWidth` 760 | `desktop/src/**`, `tauri.conf.json` |

## Predlog strukture

Navigacija ostane (Home · Company ▾ · Dungeons ▾ · Calendar; Office in Settings v meniju avatarja) – vsaka stran je
dosegljiva z enega mesta, podvojenih povezav ni. Strani se ne združujejo; »dashboard« je domača stran:

```
┌ Hero (h1 + opis + 1 primarna akcija · 3 KPI: Adventurers / Average level / Levels this week) ┐
├ Coming up (8/12)                         │ Latest runs (4/12)                                 ┤
├ News from Azeroth (polna širina)                                                           ┘
```

## Plan izvedbe

- [x] **Faza 1** – revizija (ta dokument).
- [x] **Faza 2** – tokeni v `layout.css`: `--success/--warning/--info` (+ `-foreground`), `--danger-text`, `--class-*`,
      `--quality-0…7`, `--parse-*`, `--event-*`, `--gold`, `--bubble`; JetBrains Mono; `lib/format.ts`, `lib/motion.ts`,
      `lib/tones.ts`; okvir `max-w-7xl`. Kontrast (temna tema): glavni pari ≥ 5.9:1, `destructive` 4.85:1, izjeme v
      pravilniku §0.8. Companion: isti statusni, zlati in `--quality-*` tokeni v `desktop/src/app.css`.
- [x] **Faza 3** – `components/common/`: `ResultBadge` (RunRow, RunCard, stran runa), `EmptyState`, `LoadingBlock`,
      `StatTile`; formatiranje števil samo v `format.ts` (`runs.ts`/`wow.ts` ga re-exportata).
- [x] **Faza 4** – barve palete in hex → tokeni (tudi tooltipi predmetov, TalentTree, koledar); vse poljubne velikosti
      pisave → lestvica, `font-bold` → `font-semibold`; `LoadingBlock` namesto `animate-pulse` blokov in »loading…«
      besedila (11 mest); `EmptyState` (SecurityLog, RunReplay, archive, GossipFeed, Locked, grafi); `StatTile` (hero KPI,
      settings); en `h1` na stran (preverjeno, `h1` v ločenih vejah `{#if}`); mobilna glava brez prelivanja (Join).
      Companion: brez hex in `font-bold`, `text-danger-text`, `minWidth` 960.
- [x] **Faza 5** – shadcn `chart` + LayerChart 2.11.0: `LineChart` (napredek junaka, stopnice + preliv) in `RunTimeline`
      (metrika, 30 s povprečje, boss segmenti, replay kazalec + vlečenje, legenda z vsotami in skrivanjem). Chart.js,
      `lib/chart.ts` in `ChartCanvas` odstranjeni. Neznan razred → `--chart-1…5`. Domača stran je že po §6
      (hero s KPI → Coming up | Latest runs → novice); runi so vidni le članom.
- [x] **Faza 6** – `motion` prek `lib/motion.ts`, vse spoštuje `prefers-reduced-motion`.

### Animirani elementi (vsi)

| Element | Kje | Animacija |
|---|---|---|
| KPI številke | `StatTile` (hero domače strani, settings) | `countUp` 0 → vrednost, 0.4 s, ob prvem prikazu |
| Plošči Coming up / Latest runs, novice | `routes/+page.svelte` | `rise()` (fade + 8 px, 0.24 s), samo če pridejo v pogled ob drsenju |
| Kartice runov | `routes/runs/+page.svelte` | `rise(i)` z zamikom 40 ms, samo pod pregibom |
| Ozadje heroja | `HomeHero` `.drift` | 30 s počasen premik (izjema §0.7) |
| Hover slik | HomeHero junaki, DungeonImage, NewsSection | `transition` 300 ms |
| Grafi | `LineChart` | `tween` ob spremembi podatkov (izklopljen ob reduce-motion) |

Blok, ki je ob hidraciji že na zaslonu, se ne animira (brez utripa SSR vsebine).
