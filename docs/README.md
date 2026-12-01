# WowCompany – dokumentacija

**Pred vsakim posegom preberi [RULES.md](RULES.md).** Dokumenti opisujejo trenutno stanje; zgodovina je v `git log`.

| Dokument | Vsebina |
|---|---|
| [RULES.md](RULES.md) | nespremenljivke: zasebnost, viri podatkov, addon, Companion, Convex, skrivnosti, preverjanja, izdaje |
| [SECURITY.md](SECURITY.md) | skrivnosti, HTTPS/CSP, prijava, validacija, rate limiting, varnostni dnevnik, odvisnosti |
| [PORTAL.md](PORTAL.md) | portal (SvelteKit + Convex + Vercel) in Discord: arhitektura, Blizzard API, vloge, vidnost, strani, proračun, ukazi |
| [COMPANION.md](COMPANION.md) | namizna aplikacija: combat log dejstva, run, HTTP API, logi, izdaja |
| [ADDON.md](ADDON.md) | addon v igri: dejstva o Forever API-ju, izvoz, zasebnost, ukazi |
| [STATS.md](STATS.md) | statistika: Company Parses, sezone, nagrade, tabele in DB I/O |
| [UI-PRAVILNIK.md](UI-PRAVILNIK.md) | pravila za UI portala in Companiona: tokeni, tipografija, razmiki, stanja, grafi, animacije (§0 = izjeme) |
| [REVIZIJA.md](REVIZIJA.md) | zadnja UI revizija: strani → podatki → viri, težave, plan prenove in kaj je narejeno |

## Sistem v dveh minutah

```
WoW Forever ─ addon WowCompany ──SavedVariables──┐
     │  (/combatlog, /chatlog – vklopi addon)      ▼
     └──► Logs/*.txt ──────────────────► Companion (Tauri, PC) ──https, Bearer──► Convex (baza, HTTP, croni)
                                                                                   ▲        │
Battle.net API ◄──────────── poller (Convex) ─────────────────────────────────────┘        ▼
                                                              SvelteKit na Vercelu ◄── žive naročnine
                                                              Discord: objave, bot, slash ukazi
```

1. **Addon** (Lua): meter iz `C_DamageMeter`, samodejno logiranje, izvoz (vodja, loot, item level, koledar).
2. **Companion** (Rust + Svelte): bere combat/chat log in SavedVariables, zazna run, izračuna analizo, objavi.
3. **Convex**: poller Blizzarda (profil ob odjavi), Companion API, vidnost, croni, varnostni dnevnik.
4. **Portal** (SvelteKit): junaki, runi, parsi, lestvice, koledar, Office za Guild Mastra.
5. **Discord**: povzetek seje, objava runa, koledar, `/roster /hero /leaderboard /parses /events /news`.

## Stanje (1. 12. 2026)

- Produkcija: https://wowcompany.vercel.app, Companion **0.1.24** z addonom **0.7.3** (GitHub Releases).
- Necommitano/neizdano: varnostna prenova (SECURITY.md) – po commitu Companion 0.1.25 + addon 0.7.4.
- Item level je samo iz igre (Blizzard ga za Forever ne daje več).

## Odprto (potrebuje lastnika)

- Prod Office: Discord → Slash commands → **Register commands**; Discord → Posts → vklopi **Calendar**.
- Prvi skupni run z več snemalci: ali sporočila `WowCoParty` pridejo, združevanje runa in replaya.
- Google Auth Platform → **Publish app** (brez logotipa).
- Windows: preizkus prave namestitve Companiona.
- Nepreverjeno v igri: ADDON.md §8, COMPANION.md §9, PORTAL.md §11.

## Struktura repozitorija

```
web/       portal: SvelteKit + Convex (web/src/convex); Vercel gradi iz korena prek vercel.json
desktop/   Companion: Tauri 2 (desktop/src = Svelte UI, desktop/src-tauri = Rust)
crates/    wowlog (parser combat/chat loga), wowrun (detektor runov + analiza) – Rust workspace v korenu
addon/     WowCompany/ (kopira se v _forever_/Interface/AddOns), tests/smoke.lua, .luacheckrc
docs/      ta dokumentacija
wowlog/    vzorci logov (gitignore – imena igralcev)
```

Ukazi: `bun run check:all` iz korena (vse preverjanje); portal iz `web/` (PORTAL.md §10); Companion COMPANION.md §8;
addon ADDON.md §7. Orodja: `wowrun <log> --chat <WoWChatLog.txt>`, `web/scripts/companion-upload.ts`,
`web/scripts/replay-backfill.ts` (prod poganja lastnik).
