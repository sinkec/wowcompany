# WowCompany – varnost

Stanje 1. 12. 2026. Sistem: addon (v igri) → Companion (namizje) → Convex (baza + HTTP API) ← portal (SvelteKit na
Vercelu) → Discord (webhook, bot, slash ukazi). Pravila, ki jih mora upoštevati vsaka sprememba, so v [RULES.md](RULES.md) §2, §5–§7.

## 1. Pregled po zahtevah

| Zahteva | Stanje | Kje |
|---|---|---|
| API ključi skriti | ✅ samo Convex env + tabela `secrets` (berejo jo samo interne funkcije); v gitu in zgodovini jih ni | §2 |
| HTTPS obvezen | ✅ Vercel + Convex samo https; HSTS 2 leti; Companion zavrne http (razen localhost) | §3 |
| Gesla | ✅ jih ni: prijava samo z Googlom (Better Auth); Companion ima naključen žeton, v bazi samo SHA-256 | §4 |
| Validacija na strežniku | ✅ Convex validatorji na vsaki javni funkciji + ročne meje (dolžine, regex, `checkRun`) | §5 |
| XSS | ✅ brez `{@html}`, Svelte ubeži vse; CSP z nonce; Discord `allowed_mentions: []` | §6 |
| Dnevnik in nadzor | ✅ `securityLog` + Office → System → Security | §7 |
| Admin poti zaščitene | ✅ vsaka admin funkcija `requireAdmin`; stran `/admin` brez vloge ne dobi podatkov | §8 |
| Parametrizirane poizvedbe | ✅ ni SQL-a: Convex indeksi (`withIndex`) in validatorji; Companion SQLite samo `params![]` | §5 |
| Env spremenljivke | ✅ v brskalnik gre samo `PUBLIC_CONVEX_URL` / `PUBLIC_CONVEX_SITE_URL` | §2 |
| Rate limiting | ✅ `@convex-dev/rate-limiter`, en seznam v `lib/rateLimit.ts` | §9 |
| CORS | ✅ brez `Access-Control-Allow-Origin` → brskalniki tujih strani ne morejo klicati API-ja | §10 |
| Varnostne glave | ✅ `hooks.server.ts` + CSP v `vite.config.ts` | §3 |
| Session piškotki | ✅ `httpOnly`, `SameSite=Lax`, `Secure` (https) | §4 |
| CSRF | ✅ SvelteKit preveri Origin; Convex prek websocketa + JWT; Companion Bearer; Discord podpis | §10 |
| Ranljivosti odvisnosti | ✅ popravljene, kjer obstaja popravek; ostanki opisani | §12 |
| Neuporabljeni paketi | ✅ odstranjen `@tauri-apps/plugin-opener` (in capability `opener:default`) | §11 |
| Izpostavljene datoteke | ✅ `static/` samo ikone, slike, `robots.txt`; `.env*` in logi v `.gitignore` | §2 |

## 2. Skrivnosti in okolje

| Spremenljivka | Kje | Opomba |
|---|---|---|
| `BLIZZARD_CLIENT_ID`, `BLIZZARD_CLIENT_SECRET`, `BLIZZARD_GUILD_SLUG` | Convex env | |
| `BETTER_AUTH_SECRET`, `SITE_URL` | Convex env | `SITE_URL` določa tudi `trustedOrigins` in `Secure` piškotke |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Convex env | |
| `DISCORD_WEBHOOK_URL`, `DISCORD_BOT_TOKEN`, `DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`, `DISCORD_GUILD_ID` | Convex env | samo rezerva – glavni vir je Office → Discord → Connection (tabela `secrets`) |
| `CONVEX_DEPLOY_KEY` | Vercel | edina skrivnost na Vercelu |
| `PUBLIC_CONVEX_URL`, `PUBLIC_CONVEX_SITE_URL` | Vercel / `web/.env.local` | javni, gresta v brskalnik |
| `TAURI_SIGNING_PRIVATE_KEY` (+ geslo) | GitHub Actions secrets | kopija v `~/.tauri/wowcompany-updater.key` – **varnostna kopija, nikoli v git** |

- Lokalno: `web/.env` (lastnikovi ključi, `bun run env:push` jih pošlje v Convex) in `web/.env.local` (Convex ga ustvari).
- `integrations.status` vrne brskalniku samo, **ali** je skrivnost nastavljena (webhook: samo ID, bot: zadnji 4 znaki).
- Varnostni dnevnik nikoli ne zapiše žetona, ključa ali telesa zahteve.
- Repozitorij je javen: pred vsakim commitom pregled diffa. Zgodovina je bila pregledana ob objavi (13. 11. 2026).

## 3. HTTPS, glave, CSP

`web/src/hooks.server.ts` (`securityHeaders`, prvi v `sequence`):

| Glava | Vrednost |
|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` (in CSP `frame-ancestors 'none'`) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | kamera, mikrofon, lokacija, plačila, USB izklopljeni |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` (Google prijava odpre okno) |

**CSP** (SvelteKit `kit.csp`, `mode: 'auto'` → nonce za lastne skripte), v `web/vite.config.ts`:
`default-src 'self'`, `script-src 'self'` (+ nonce), `style-src 'self' 'unsafe-inline'` (Svelte prehodi, LayerChart, motion),
`img-src 'self' data: blob: https:` (Blizzard render/CDN), `connect-src 'self' https://*.convex.cloud wss://*.convex.cloud
https://*.convex.site https://api.github.com` (zadnja izdaja Companiona), `frame-ancestors 'none'`, `base-uri 'self'`,
`form-action 'self'`, `object-src 'none'`, `upgrade-insecure-requests`.
Preverjeno v headless Chromu na `/`, `/heroes`, `/c/…`, `/runs`, `/calendar`, `/leaderboards`, `/rankings`: brez kršitev,
websocket se poveže. **Nova zunanja domena v brskalniku = dodaj jo v CSP**, sicer stran tiho ne dela.

**Companion** (`tauri.conf.json`): CSP `default-src 'self'`, `connect-src ipc:` (vse omrežje gre skozi Rust),
strežnik samo `https://` ali `http://localhost|127.0.0.1|[::1]` (`settings::is_safe_base`; drugače prod), tudi za
odpiranje povezav (`open_url`).

## 4. Prijava, seje, naprave

- **Portal:** Better Auth (Convex komponenta) + **samo Google OAuth**. Gesel ni nikjer. Prvi prijavljeni na novi bazi postane
  admin (atomarno v `user.onCreate`), nato je namestitev zaklenjena.
- **Piškotki** (`auth.ts` `advanced`): `httpOnly`, `SameSite=Lax`, `Secure`, kadar je `SITE_URL` https (lokalni razvoj
  na http deluje brez). `trustedOrigins: [SITE_URL]`.
- **Vloge** v tabeli `roles` (`admin` | `member`); obiskovalec nima vrstice. Član = admin je potrdil njegovega junaka.
- **Companion naprava:** `POST /companion/link/start` → koda (10 min) → član odobri na `/link` (prijavljen, preveri se
  vloga) → `link/poll` vrne žeton `wcc_…` **enkrat**. V bazi samo SHA-256 žetona in poll skrivnosti. Žeton na disku
  `device-token` (0600). Preklic: `/settings` → Companion devices ali admin (`revokeMember` prekliče vse naprave).
  Vsaka zahteva: `memberDevice()` – znan žeton, ni preklican, lastnik je še član/admin.

## 5. Validacija vnosov

- **Odločitev: brez Zod / sveltekit-superforms.** Portal nima SvelteKit form actions – vsi obrazci kličejo Convex
  mutacije neposredno. Strežniška validacija je zato **Convex validator** (`v.*`) na vsaki javni funkciji (Convex zavrne
  vse, kar ne ustreza, preden se handler zažene) + ročne meje v handlerju: dolžine (`news` naslov ≤ 140, povzetek ≤ 2000;
  ime junaka 3–64), regex (Discord webhook, Server ID), `checkRun`/`checkPersonal` za Companion (velikost, število
  igralcev, trajanje, starost, samo party). Zod bi bil podvojena plast brez dodatne zaščite.
- Companion HTTP: telo ≤ 2 MB, JSON se razčleni v try/catch, nato isti validatorji (`lib/companionSchema.ts`).
- Baza: Convex nima SQL-a – vse poizvedbe so indeksi z vrednostmi (`withIndex('by_x', q => q.eq(...))`), injekcija ni mogoča.
  Companion SQLite (`queue.rs`) uporablja samo parametre `params![]`.
- Addon: sporočila drugih addonov (`WowCoParty`) > 64 znakov ali z neveljavno verzijo se zavržejo.

## 6. XSS

- Svelte ubeži vse izraze; v kodi ni `{@html}` (portal in Companion) – **ne dodajaj ga**.
- Zunanje povezave samo `https:` (novice, Discord, GitHub); slike z Blizzard CDN.
- Discord: vsa sporočila bota in webhooka imajo `allowed_mentions: { parse: [] }` → imena junakov ne morejo pingati `@everyone`.
- Tooltipi predmetov so besedilo, ne HTML.

## 7. Dnevnik in nadzor

Tabela `securityLog` (`lib/securityLog.ts`, `security.ts`), Office → System → **Security** (filter, števci zadnjih 24 h).

| Vrsta | Kdaj |
|---|---|
| `unauthorized` | Companion z neznanim/manjkajočim žetonom |
| `forbidden` | naprava preklicana ali lastnik ni več član |
| `rate_limited` | preseženo omejitev (Companion) |
| `bad_request` | nesmiselno telo / shema (skripta, stara aplikacija) |
| `bad_signature` | Discord interakcija z napačnim podpisom ali starejša od 5 min |
| `admin` | revizija: kdo je kaj spremenil v Office (nastavitve, junaki, člani, prošnje, koledar, novice, realm, sezone, Discord) |

- Zavrnjene zahteve se zapišejo iz HTTP akcije prek ločene mutacije (`internal.security.record`), ker bi napaka mutacije
  razveljavila tudi zapis. Revizija (`audit()`) je v isti mutaciji – če dejanje pade, ni zapisa.
- Poplava: največ 300 zapisov na uro (limiter `securityLog`), da napad ne napolni baze. Vpisi > 30 dni se brišejo
  (cron `security log purge` 4:20).
- Na kaj paziti: > 50 zavrnjenih v 24 h (rdeča značka), `bad_signature` (nekdo ugiba Discord endpoint), `unauthorized`
  iz iste naprave (star žeton – član naj aplikacijo znova poveže).

## 8. Admin zaščita

- Vsaka admin funkcija v Convexu začne z `requireAdmin(ctx)` (ali `assertAdmin` v akcijah `integrations.ts`). Interne
  funkcije (`internal*`) niso dosegljive od zunaj.
- Stran `/admin` (Office) sama po sebi ne vsebuje podatkov – brez vloge admin poizvedbe vrnejo napako/prazno.
- CLI pomočniki (`*Cli`, `approveLinkAs`, `deleteRun`, `refetchAll` …) so `internal` → samo `bunx convex run` z deploy ključem.
- Člani: lastne stvari preveri `ownedPlayer` (`profile.ts`), naprave `memberDevice` (`lib/devices.ts`).

## 9. Rate limiting (`web/src/convex/lib/rateLimit.ts`)

| Ime | Ključ | Meja |
|---|---|---|
| `companionLinkStart` | cela platforma | 30 / h |
| `companionLinkPoll` | povezava | 40 / min (burst 10) |
| `companionUpload` | naprava | 30 / h (burst 10) |
| `companionRecords`, `companionGear` | naprava | 60 / h (burst 10) |
| `companionCalendar` | naprava | 30 / h (burst 5) |
| `companionDiagnostics` | naprava | 10 / h (burst 3) |
| `claimSubmit` | uporabnik | 10 / h (burst 5) – kliče Blizzard |
| `memberAction` | uporabnik | 60 / min (burst 20) – RSVP, profil, prošnja za brisanje, odobritev naprave |
| `securityLog` | globalno | 300 zapisov / h |

Companion dobi `429` + `Retry-After` in poskusi znova; splet dobi napako »Easy there, speed demon…«.
Branje (poizvedbe) ni omejeno – Convex jih predpomni, porabo nadzira proračun (PORTAL.md §8).

## 10. CORS in CSRF

- Convex HTTP akcije (`/companion/*`, `/discord/interactions`) **ne vračajo CORS glav** → brskalnik s tuje strani jih ne
  more brati. Klienti niso brskalniki (Companion, Discord).
- **CSRF:** SvelteKit privzeto zavrne POST obrazce z drugega Origin (`csrf.checkOrigin`); Better Auth preveri
  `trustedOrigins`; Convex klici gredo prek websocketa z JWT v sporočilu (ne s piškotkom) → CSRF ni mogoč;
  Companion uporablja Bearer žeton; Discord Ed25519 podpis + časovni žig ≤ 5 min (proti ponovitvi).

## 11. Companion in addon

- Tauri capabilities: `core:default`, `dialog:allow-open`, `updater:default`, `process:allow-restart`. Ni shell, ni fs iz UI.
- Posodobitve: Tauri updater, paketi podpisani (minisign), javni ključ v `tauri.conf.json`; `latest.json` z GitHub Releases.
- Windows paketi niso podpisani s certifikatom (SmartScreen opozori) – sprejemljivo za prijatelje, certifikat ni brezplačen.
- Companion bere samo datoteke, ki jih igra piše za to (`Logs/`, `SavedVariables/WowCompany.lua`) in piše samo
  `Interface/AddOns/WowCompany/` (namestitev addona, `CompanionData.lua`); briše samo `WoWCombatLog*.txt` in
  `WoWChatLog*.txt`, ko so runi na portalu. Pomnilnika igre ne bere, igre ne avtomatizira.
- Addon: brez omrežja (igra ne dovoli); podatki na disk samo prek SavedVariables.

## 12. Odvisnosti (1. 12. 2026)

- **Portal** (`bun audit`): 2 zmerni (`glob` 13.0.7, `minimatch` 10.2.6) prek `@sveltejs/adapter-vercel > @vercel/nft` –
  samo ob buildu na lastnih datotekah, ni izpostavljeno uporabnikom. `bun audit fix` ju ne popravi brez nove verzije
  adapterja → počakaj na posodobitev `@vercel/nft`.
- **Desktop JS:** 0 ranljivosti.
- **Rust** (`cargo audit`): brez ranljivosti; opozorila *unmaintained* (`chrono`, `proc-macro-error`, `zbus_names`,
  `zvariant*`) in *unsound* `glib` (VariantStrIter) – vsi pridejo prek Tauri/GTK, naša koda teh poti ne uporablja.
  Popravljeno: `url` 2.5.9, `cookie` 0.18.3, `form_urlencoded` 1.2.3.
- Ponovi: `cd web && bun audit`, `cd desktop && bun audit`, `cargo audit` (iz korena).

## 13. Izpostavljene datoteke

- `web/static/`: ikone, slike, `robots.txt` (`Disallow: /admin /settings /link /api/`). Nič drugega.
- `.gitignore`: `.env*` (razen `.env.example`), `/wowlog/`, `/samples/`, `/target/`, buildi.
- Izdaje Companiona vsebujejo samo aplikacijo in `latest.json` (podpisi). Starejše izdaje workflow pobriše.

## 14. Preverjanje (ponovi ob večji spremembi)

1. `git grep -nE "(sk|pk)_[A-Za-z0-9]{20,}|BEGIN (RSA|OPENSSH) PRIVATE|discord(app)?\.com/api/webhooks/[0-9]{17,}/" -- ':!docs'` → prazno.
2. Vse javne Convex funkcije imajo `args` in preverjanje vloge (pregled `query(`, `mutation(`, `action(`).
3. Headless Chrome brez CSP kršitev na glavnih straneh.
4. `bun audit` (web, desktop), `cargo audit`.
5. Office → System → Security: nenavadni vzorci.
