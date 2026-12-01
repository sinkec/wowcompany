# WowCompany Companion – namizna aplikacija in combat log

Tauri 2 (Rust + Svelte 5) za **Windows in Linux** (Steam Proton, Lutris, Bottles, Wine). Bere datoteke, ki jih igra
zapiše sama, **na računalniku** zazna dungeon run, izračuna analizo in jo ob koncu runa objavi na portal. Je edini del
sistema, ki pošilja podatke iz igre na strežnik. Pravila: [RULES.md](RULES.md) §2, §5. Varnost: [SECURITY.md](SECURITY.md) §4, §11.

## 1. Kaj igra dovoli

| | Omrežje | Bojni podatki | Loot / chat |
|---|---|---|---|
| Addon | ❌ | samo `C_DamageMeter` (CLEU je zaprt) | ✅ v živo |
| Companion | ✅ | ✅ `Logs/WoWCombatLog-*.txt` | ✅ `Logs/WoWChatLog.txt` |

- Addon na disk piše samo SavedVariables, in to ob `/reload`, odjavi ali izhodu → Companion jih bere z zamikom.
- Logiranje vklopi addon (`LoggingCombat(true)`, `LoggingChat(true)`) ob vstopu v dungeon; brez addona `/combatlog`.
- `/chatlog` zapiše samo, kar prikaže kakšno okno chata → addon ustvari zavihek »WowCompany« (loot, sistem, party).
- ToS: branje lastnih log datotek je dovoljeno (kot WCL uploader). Ne beremo pomnilnika, ne vplivamo na igro.

## 2. Combat log WoW Forever – preverjena dejstva

- Glava: `COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18` (format v22, kot Classic Era).
  `/reload` ne ustvari nove datoteke – v isto se zapiše nova glava.
- Ime: `WoWCombatLog-MMDDYY_HHMMSS.txt`; vrstica `MM/DD/YYYY HH:MM:SS.ffff␠␠EVENT,polja…`; čas = **lokalni čas PC-ja**.
- Napredni blok (19 polj): infoGUID, ownerGUID, curHP, maxHP, AP, SP, armor, absorb, 0, 0, powerType, curPower,
  maxPower, powerCost, X, Y, uiMapID, facing, **level = item level opreme** (ne level lika). Pri `SPELL_DAMAGE`/`RANGE`/
  `PERIODIC`/`SWING_DAMAGE_LANDED` je infoGUID **cilj**, pri `SWING_DAMAGE`/`SPELL_HEAL`/`CAST_SUCCESS` **izvor**.
- Zastavice: `0x511` jaz, `0x512` party, `0x514` raid, `0x518` tujec; peti `0x1112` (party) / `0x1118` (tuj), GUID `Pet-0-…`,
  lastnik iz `ownerGUID`.
- Ob vstopu v dungeon `ZONE_CHANGE,<instanceID>,"Ime",1` (npr. 43 Wailing Caverns); v odprtem svetu ID kontinenta (0/1).
- `ENCOUNTER_START` (encounterID, ime, difficulty, groupSize, instanceID) in `ENCOUNTER_END` (+ success, fightTime) obstajata.
- `COMBATANT_INFO` ob vsakem `ENCOUNTER_START` za vsakega člana: statistike, talenti, **oprema (itemId, ilvl …)**.
- Uid kopije instance = 5. del GUID-a NPC-ja (`Creature-0-6868-43-27750-…`), samo NPC-ji z mape = instanceID.
- `SPELL_CAST_FAILED` je v logu samo za lastnika loga.
- `SWING_DAMAGE_LANDED` je dodatna kopija swinga z vidika cilja → šteje se samo, če v 500 ms ni enakega `SWING_DAMAGE`.
- Šola pri `SPELL_AURA_BROKEN_SPELL` je decimalna. `SPELL_ABSORBED` ima 19 ali 22 polj.
- Imena igralcev `Ime-Priimek-PvP-EU` → slug `ime-priimek`.
- Filtri *Combat Log Config* v igri vplivajo samo na chat, **ne** na datoteko.
- Mapa na Linuxu (Steam): `…/steamapps/compatdata/<id>/pfx/drive_c/Program Files (x86)/World of Warcraft/_forever_/Logs`.
- Seznam dungeonov in bossov (instanceID, encounterID): `crates/wowrun/src/dungeons.rs` (vir KwikTip + naši logi;
  potrjeni WC, RFC, Ruins of Lordaeron z 6 bossi).

**Chat log:** `MM/DD HH:MM:SS.mmm` brez letnice; `You receive loot: X` / `Ime Priimek receives loot: X.` – brez povezav
(kakovost in itemID iz addona ali `companion.enrichItems`). Rolli (`Loot: X has selected Greed for: …`, `… won: …`),
vodja (`X is now the group leader`, `[Party Leader] X:` – samo ime), napredek snemalca (XP, denar, reputacija, veščine).

## 3. Zgradba

```
crates/wowlog    parser vrstic (event.rs, unit.rs, fields.rs, time.rs, reader.rs) + chat.rs (loot, rolli, vodja, napredek)
crates/wowrun    detector.rs (run), analyzer.rs (agregati), summary.rs (shema za strežnik), personal.rs (rekordi), dungeons.rs
desktop/src-tauri/src
  settings.rs    nastavitve JSON, žeton `device-token` (0600), api_base (samo https / localhost)
  locate.rs      iskanje mape Logs (Steam knjižnice, Flatpak/Snap, Lutris, Bottles, ~/.wine, Windows C–Z; `_forever_` prvi)
  tail.rs        sledenje datoteki (0,5 s, delne vrstice, menjava/skrajšanje)
  engine.rs      niti watcher/uploader/linker, Pipeline, pošiljanje opreme/koledarja/rekordov ob spremembi
  queue.rs       SQLite `runs.sqlite` (pending/uploaded/failed, backoff 30 s → 1 h)
  api.rs         ureq + rustls; 401/403 → ponovna povezava, 429/5xx → ponovni poskus, drugi 4xx → Rejected
  addon.rs       vgrajen addon (`BUNDLED`), namestitev/posodobitev, branje SavedVariables (`v1|…`), CompanionData.lua
  cleanup.rs     brisanje logov, `game_running()`
  commands.rs    Tauri ukazi za UI
desktop/src      Svelte: Live, Runs (+ RunReport), Records, Guide (How to log), Settings, LinkPanel, UpdateBanner
```

## 4. Run

- **Začetek:** prvi boj skupine (party/mine zastavice) po `ZONE_CHANGE` v dungeon (rezervi `MAP_CHANGE`, `ENCOUNTER_START`).
- **Corpse run:** izhod run parkira; povratek v isti dungeon v 15 min ga nadaljuje. Drug uid instance → `instanceReset`, nov run.
- **Konec:** `leftInstance`, `newInstance`, `instanceReset`, `inactivity` (10 min), `endOfLog`, `manual`.
- Run z manj kot 2 igralcema skupine se zavrže (solo farmanje).
- **runKey** (FNV-1a 64): `instanceID | uid | lokalni dan` → enak za vse snemalce (strežnik združi); brez uid
  `instanceID | začetek/5 min | GUID-i`. Strežnik združi tudi isti run z drugim ključem (instanca + čas + skupni člani).
- **DPS/HPS** = vrednost / **čas boja skupine** (`combatMs`, vrzeli ≤ 3,5 s, kot »effective time«); bossi po trajanju boja.
- **Zasebnost:** v povzetku samo igralci skupine; tujci `"Stranger"` / `"Stranger's pet"`.
- Analiza (shema 4): igralci (dmg/heal/overheal/absorb/taken/smrti/interrupti/dispeli/crit, top uroki, tarče, casti,
  napoji, friendly fire, CC breaks, moč), segmenti boss/trash, po bossu razčlenitev in uptime, smrti z recapom,
  časovnica 10 s, replay (x/y vsaki 2 s), loot, rolli, napredek snemalca (XP, zlato, neuspeli casti), rekordi, oprema iz
  `COMBATANT_INFO`, vodja (chat log ali addon). WC 59 min s 5 igralci ≈ 120 KB.
- `RunSummary::fit_size`: JSON ≤ 800 KB (grobejša časovnica, krajši recap, manj urokov) – run se nikoli ne zavrne zaradi velikosti.

## 5. Strežnik (Convex HTTP, `companionHttp.ts`)

| Pot | Telo | Opomba |
|---|---|---|
| `POST /companion/link/start` | `{deviceName, appVersion}` | koda `MURLOC-4821`, `pollToken`, `linkUrl`, 10 min |
| `POST /companion/link/poll` | `{pollToken}` | `pending / approved {token} / claimed / denied / expired / unknown`; žeton samo enkrat |
| `POST /companion/runs` | RunSummary (shema 1–4) | 201 nov, 200 obstoječ (`recorderAdded`, `replaced`) |
| `POST /companion/records` | osebni rekordi (odprt svet) | samo lastnikov spremljan junak, samo večja številka |
| `POST /companion/gear` | `{schema:1, characters}` | item level + oprema iz igre (samo ob spremembi, `gear-sent.json`) |
| `POST /companion/calendar` | prazniki iz igre | samo ob spremembi (`calendar-sent.json`) |
| `POST /companion/diagnostics` | poročilo »Help development« | |

Vse z `Authorization: Bearer wcc_…`, telo ≤ 2 MB, `memberDevice()` + rate limit (SECURITY.md §9); napake 400/401/403/429
(`Retry-After`) in zapis v varnostni dnevnik. Strežnik: `checkRun` (≤ 10 igralcev, ≤ 6 h, ≤ 30 dni, loot ≤ 2000),
združevanje po `runKey` (višji `runScore` zamenja podrobnosti), nagrade, `parses`, `heroRecords`, `enrichItems`,
replay vseh snemalcev se združi (`lib/replayMerge.ts`), Discord objava 5 min po prvem uploadu.

## 6. Addon ↔ Companion

- **Addon → Companion:** `WTF/Account/*/SavedVariables/WowCompany.lua`, `WowCompanyDB.export` (vrstice `v1|…`,
  ADDON.md §4). Companion pogleda vsakih 5 s; vodjo, kakovost lootu in predmete doda runom do 48 h nazaj in jih znova naloži.
- **Companion → addon:** `Interface/AddOns/WowCompany/CompanionData.lua` (osebni rekordi); igra ga prebere ob nalaganju.
- **Namestitev addona:** addon je vgrajen v aplikacijo (`include_str!`, `BUNDLED`); Guide ga namesti/posodobi in pove,
  ali zadošča `/reload` ali ponoven zagon igre.

## 7. Logi

**Brisanje** (privzeto vklopljeno): minuto po zaprtju igre in ob izhodu iz aplikacije, ko je log prebran do konca, ni
runa v snemanju in je **vsak shranjen run na portalu** (`logs_still_needed`). *Keep logs for N days* ohrani mlajše.
Gumb *Delete logs now* ignorira N. Briše samo `WoWCombatLog*.txt` in `WoWChatLog*.txt`, nikoli aktivne datoteke.

| Omejitev | Kje |
|---|---|
| loot ≤ 2000, top 25 urokov, recap 20, časovnica 10 s | `wowrun` |
| JSON ≤ 800 KB | `RunSummary::fit_size` |
| loot ≤ 2000, igralci ≤ 10, trajanje ≤ 6 h, starost ≤ 30 dni, telo ≤ 2 MB | strežnik `checkRun` |
| loot vrstic ≤ 1000, runov ≤ 30 | addon |

## 8. Razvoj in izdaja

```bash
cargo test                                              # parser, detektor, Companion
cargo clippy --all-targets
cargo run --bin wowrun -- <log> [--chat <WoWChatLog.txt>] [--compact]
cd desktop && bun install && bunx tauri dev            # WOWCOMPANY_API=<dev>.convex.site za dev strežnik
bun run dev  → http://localhost:1420/mock.html?tab=live|runs|settings&linked=0&pending=1   # UI brez Tauri
cd web && bun scripts/companion-upload.ts <run.json>    # naloži run na dev
```

- Privzeti strežnik: prod `https://laudable-crane-432.eu-west-1.convex.site`; povozi `WOWCOMPANY_API` ali Settings → Advanced.
- **Izdaja:** verzija v `desktop/src-tauri/tauri.conf.json`, `desktop/src-tauri/Cargo.toml`, `desktop/package.json`
  (+ addon `.toc`) → commit + push → lastnik: `git tag companion-vX.Y.Z && git push origin companion-vX.Y.Z` **na HEAD**.
  Workflow `.github/workflows/companion-release.yml` (~15 min): Windows NSIS + Linux AppImage/deb, podpisan `latest.json`,
  nato pobriše starejše izdaje. Samoposodobitev v aplikaciji (Tauri updater).
- Lastnik uporablja AppImage (`~/Applications/`); aplikacijo ustavi po PID-u procesa `wowcompany-companion`
  (ne `pkill -f` – ujame lastno lupino).
- Pasti: `/wowlog/` v `.gitignore` mora biti zasidran na koren (sicer ignorira `crates/wowlog/`).

## 9. Nepreverjeno

- Windows: prava namestitev, pot do Logs, branje med pisanjem (zaklepanje datotek), brisanje logov ob izhodu, `tasklist`.
- Tray ikona v GNOME/KDE.
- Isti run dveh snemalcev z dveh PC-jev: enak `runKey`, združevanje.
- Ali se `ZONE_CHANGE` zapiše ob releasu na graveyard; drugačen uid po resetu instance.
- DPS/HPS proti vgrajenemu metru (±5 %); smrti s Feign Death/Soulstone.
- Dungeoni z več krili na enem instanceID (Scarlet Monastery, Dire Maul, Stratholme, BRD).
