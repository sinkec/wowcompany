# WowCompany – pravila (preberi pred vsakim posegom)

To so **nespremenljivke**: veljajo za vsako spremembo v kateremkoli delu sistema (addon, Companion, portal, Convex,
Discord). Če sprememba katero prelomi, je napačna – tudi če testi gredo skozi. Če pravilo ne drži več, ga najprej
spremeni lastnik, šele nato koda.

## 1. Delo in sporazumevanje

1. Odgovori lastniku so v **slovenščini**; vse besedilo v aplikacijah (portal, Companion, addon, Discord) je v
   **angleščini**, WoW slog, grob in črn humor.
2. **Commit in push samo na zahtevo.** Oznake izdaj (`companion-v*`) pusha lastnik, in to **na HEAD `main`**, ko je vse
   commitano (sicer GitHub Actions ne sme ustvariti izdaje).
3. Zapisi v **produkcijo** (`convex run --prod` z mutacijo, `env:push --prod`) poganja lastnik. Claude bere prod samo prek
   tega, kar lastnik pokaže.
4. Nikoli lažnih klikov ali tipkanja na lastnikovem namizju (XTEST ipd.). Videz preveri s headless brskalnikom.
5. Pred uporabo knjižnice preveri trenutno uradno dokumentacijo. Convex koda po
   `web/src/convex/_generated/ai/guidelines.md`.
6. Pred vsako izjavo »deluje« zaženi preverjanja (§8). Kar ni preverjeno v igri, je v dokumentu označeno kot
   **nepreverjeno**.

## 2. Zasebnost

1. **Nikoli ne prikaži, ne shrani in ne pošlji drugih igralcev, razen članov lastnega partyja.** Addon:
   `Meter.Visible` / `Meter.PartyLive`; Companion: tujci so `"Stranger"`; strežnik: samo spremljani junaki.
2. Surov combat/chat log **nikoli** ne zapusti računalnika – na strežnik gre samo analiza runa.
3. Vzorci logov so v `wowlog/` (gitignore). V testih in fixturih samo izmišljena imena in GUID-i.
4. Vidnost (javno/zasebno, splet/Discord) se filtrira **na strežniku** (Convex poizvedbe, `lib/runsView.ts`,
   `lib/access.ts`), nikoli v brskalniku. Player GUID-i ne gredo v brskalnik.
5. E-pošta in osebni podatki lastnika se ne pošiljajo zunanjim storitvam.

## 3. Viri podatkov

1. **Item level samo iz igre** (addon `GEAR` → Companion → `companion.ingestGear`). Blizzardov API za Forever ga ne daje
   več (od ~23. 11. 2026). Kjer igra pove, prepiše Blizzarda (`lib/gameGear.ts` `withGameGear`); neznano = »–«, nikoli 0.
2. Discord objava seje z novimi predmeti počaka na opremo iz igre (`events.awaitGearUntil`, največ 10 min).
3. **Nobenih podatkov od Warcraft Logs ali Details!** – ne kličemo API-jev, ne strgamo strani, ne beremo njihovih
   SavedVariables. Učimo se samo iz javne dokumentacije in kode; Details! je »All rights reserved« → **nobene kopirane kode**.
4. Številke za parse in rekorde so vedno iz combat loga (Companion); addon je za »v živo« in za prikaz že izračunanega.
5. Blizzard API: samo client credentials, namespace `profile-forever-eu`; slug = `ime-priimek` (male črke).

## 4. Addon (Lua, Interface 16001)

1. **Nikoli** `RegisterEvent("COMBAT_LOG_EVENT*")` (sproži `ADDON_ACTION_FORBIDDEN`). `ns.on` to zavrne.
2. Vsako vrednost iz `C_DamageMeter` preveri z `issecretvalue`; s skritimi vrednostmi se ne računa in ne primerja
   (lahko se jih samo prikaže).
3. `C_Item.GetItemInfo` namesto `GetItemInfo`. `UnitIsGroupLeader` izven skupine vrže napako → `pcall`.
4. Ob `PLAYER_LOGOUT` igra ne vrne opreme in statistik → izvoz ohrani zadnji dobri vrstici (`db.lastChar`, `db.lastGear`).
5. Nova datoteka addona: dodaj jo v `.toc` **in** v seznam `BUNDLED` v `desktop/src-tauri/src/addon.rs` (test preverja).
6. Sporočila med addoni (`WowCoParty`) samo v PARTY/INSTANCE_CHAT, nikoli GUILD; tuja sporočila se sanirajo (dolžina, oblika).
7. Vrstice izvoza imajo predpono `v1|`. Sprememba oblike = sprememba v `Export.lua` **in** `addon.rs` + test na obeh straneh.

## 5. Companion (Tauri)

1. Strežnik je **samo https** (ali http na localhost za razvoj) – `settings::is_safe_base`; drugače se uporabi prod.
2. Žeton naprave je v datoteki `device-token` s pravicami **0600**; nikoli v URL-ju ali logu.
3. Capabilities samo kar je nujno (`core:default`, `dialog:allow-open`, `updater:default`, `process:allow-restart`).
   Nov Tauri plugin ali dovoljenje = posodobi SECURITY.md.
4. Sprememba sheme runa: dvigni `SCHEMA_VERSION` v `crates/wowrun/src/summary.rs` **in** `web/src/convex/lib/companionSchema.ts`;
   strežnik mora sprejeti tudi starejše sheme (stare aplikacije pri prijateljih).
5. Logi se brišejo samo, ko je vsak run na portalu (`logs_still_needed`).
6. **Izdaja:** dvigni verzijo v `desktop/src-tauri/tauri.conf.json`, `desktop/src-tauri/Cargo.toml`, `desktop/package.json`
   (in addon `.toc`, če se je addon spremenil), commit, push, nato lastnik pusha oznako `companion-vX.Y.Z` na HEAD.
   Workflow po uspešnem buildu pobriše starejše izdaje.

## 6. Portal in Convex

1. Vsaka javna funkcija (`query`, `mutation`, `action`) ima **validatorje argumentov** in preveri vlogo
   (`requireAdmin`, `getViewer`, `canSeePrivate` iz `lib/access.ts`; lastništvo junaka `ownedPlayer` v `profile.ts`).
   Interne stvari so `internal*`.
2. Admin mutacije zapišejo revizijo (`audit()` iz `lib/securityLog.ts`). Mutacije člana gredo skozi `enforce()` (rate limit).
3. Nov Companion endpoint: `memberDevice()` + limiter + napake skozi `rejected()` v `companionHttp.ts` (zapis v varnostni dnevnik).
4. Poizvedbe ne berejo ure (`Date.now()`) – čas pošlje brskalnik (`since`, `now`), zaokrožen na uro.
5. **Brezplačni paketi so trda meja** (Convex Free, Vercel Hobby, GitHub Free). Vsaka nova funkcija ima oceno DB I/O;
   veliki dokumenti se berejo šele ob odprtju zavihka.
6. Convex ne dovoli ne-ASCII ključev objektov (cirilični slugi) → vračaj sezname, ne `Record<slug, …>`.
7. Brez `{@html}`; zunanje povezave samo `https:`. Nove zunanje domene v brskalniku = posodobi CSP v `web/vite.config.ts`.
8. UI uporablja shadcn-svelte komponente in razrede iz `web/src/routes/layout.css` (`.page-title`, `.panel` …);
   časi vedno skozi `lib/datetime.svelte.ts`; potrditve `ask()`, ne `confirm()`.
9. **UI pravilnik je obvezen:** [UI-PRAVILNIK.md](UI-PRAVILNIK.md) (§0 = izjeme za WowCompany) – samo tokeni (tudi barve
   razredov/kakovosti), tipografska lestvica brez poljubnih velikosti in `font-bold`, skupne komponente iz
   `lib/components/common/`, grafi v LayerChart, animacije prek `lib/motion.ts`. Velja tudi za Companion UI.

## 7. Skrivnosti

1. Skrivnosti so samo v Convex env (ali tabeli `secrets`, ki jo berejo samo interne funkcije) in v `web/.env` lokalno.
2. Nikoli v kodi, commitih, logih, odgovorih brskalniku. `.env*`, `wowlog/`, `~/.tauri/*.key` se ne commitajo.
3. Pred commitom preglej diff za skrivnosti. Repozitorij je **javen**.

## 8. Preverjanja pred commitom

```bash
bun run check:all                     # iz korena: svelte-check, bun test, addon (luac+smoke+luacheck), cargo test, desktop check
cargo clippy --all-targets            # Rust lint
cd web && bunx tsc -p src/convex/tsconfig.json --noEmit   # tipi Convex funkcij (po novi funkciji najprej `bunx convex codegen`)
```

Ob spremembi vidnosti še `cd web && bun run check:visibility` (dev), ob spremembi Companion API-ja `bun run check:companion`.

## 9. Dokumentacija

1. Dokumenti opisujejo **trenutno stanje**, ne dnevnika. Ob spremembi popravi ustrezni razdelek (ne dodajaj »Novo dne …«).
2. Kar je še nepreverjeno v igri, je v razdelku »Nepreverjeno« ustreznega dokumenta; ko je preverjeno, se premakne v dejstva.
3. Zgodovina je v `git log` – v dokumentih je ni treba ponavljati.
