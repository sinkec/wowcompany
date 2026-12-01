# WowCompany – statistika, parsi, sezone

Kako računamo številke na portalu (runi, parsi, rekordi, lestvice). Zgled sta Warcraft Logs (analiza po boju) in
Details! (meter v igri) – **samo kot zgled**, nikoli kot vir (§1). Pravila: [RULES.md](RULES.md) §3.

## 1. WCL in Details! – zgled, ne vir

- Portal, Companion in addon **ne kličejo** WCL API-ja, ne strgajo strani, ne berejo Details! SavedVariables in se ne
  priklapljajo v Details! kot plugin. Vse številke izračunamo sami: combat log (Companion) in `C_DamageMeter` (addon).
- Javno znanje (pravila parsov in All Stars, kako Details! uporablja `C_DamageMeter`, `C_DeathRecap`, `C_CurveUtil`,
  odprtokodni analizatorji, npr. WoWAnalyzer) uporabimo kot vzorec in izboljšamo.
- Details! je »All rights reserved« → **nobene kopirane kode ali grafike**. Imena in logotipa WCL ne uporabljamo;
  barve parsov so splošna konvencija.
- Kje smo boljši: Details! na Forever ne zna crit %, hits, min/max, castov, uptime, overheal – mi iz loga; WCL za
  Forever dungeone nima rankingov – mi imamo Company Parses; brez ročnega nalaganja; prijatelji na enem mestu.
- Če kdo sam nalaga loge na WCL: *Keep logs for N days* v Companionu (sobivanje, ne izmenjava podatkov).

## 2. Trije viri – kaj kateri zmore

| Podatek | Combat log (Companion) | `C_DamageMeter` (addon) | Blizzard API (portal) |
|---|---|---|---|
| Damage/heal/taken po igralcu | ✅ natančno | ✅ (med bojem samo prikaz) | – |
| Po urokih: znesek | ✅ | ✅ | – |
| Casts, hits, crit %, min/max, uptime, overheal | ✅ | ❌ | – |
| Po ciljih, smrti + recap | ✅ | ✅ | – |
| Pozicije (replay) | ✅ advanced log | ❌ (v instanci ni pozicije) | – |
| Oprema ob pullu | ✅ `COMBATANT_INFO` | – | – |
| Item level in oprema zdaj | – | ✅ `GEAR` | ❌ od 23. 11. 2026 |
| Talenti, statistike lika, poklici, dosežki | – | delno (`CHAR`) | ✅ |
| Vodja, kakovost lootu, opisi predmetov | ⚠️ vodja iz chat loga | ✅ | ⚠️ retail/classic predmeti |

**Pravilo:** številke za parse in rekorde so vedno iz loga; addon je za »v živo« in za prikaz že izračunanega.

## 3. Company Parses (`lib/parses.ts`, `lib/parsesDb.ts`, `lib/pools.ts`)

- **Parse** = en boss kill × en spremljan junak. Metrika: **DPS** (škoda / trajanje boja ENCOUNTER_START→END) ali **HPS**
  (efektivno). Tanki: Survival samo informativno, brez barve.
- Skupina za primerjavo: isti `encounterId` + težavnost + vloga (iz talentov), sezona.
- **Percentil** = `100 × (št. parsov z nižjo metriko) / (N − 1)`; pri **N < 5** samo »#2 of 4« in % od najboljšega.
- **Personal %** = metrika / osebni najboljši na tem bossu.
- **Best / Median Perf. Avg** = povprečje najboljših / medianih percentilov čez bosse dungeona.
- **All-Stars:** za vsak boss `120 × metrika / najboljša v skupini`, vsota po dungeonu.
- Barve: 100 zlata, 99 roza, 95 oranžna, 75 vijolična, 50 modra, 25 zelena, sicer siva.
- Vpis ob uploadu runa (samo spremljani junaki); za stare rune `companion:backfillParses`.

## 4. Sezone (`seasons.ts`)

- Forever API nima faz/sezon, ima pa verzijo igre: `static-forever-eu` → `static-<patch>_<build>-forever-eu`.
- Cron `game patch` (5:15) prebere verzijo; ob spremembi **major.minor** admin v Office → Website → Parse seasons dobi
  predlog za novo sezono (samodejno se ne začne). Ročni začetek je vedno na voljo.
- Vsak parse dobi sezono po `startedAt`. Prikaz: trenutna sezona, prejšnje, »All«. Rekordi so vseživljenjski.
- Ob menjavi realma gredo sezone v arhiv in se začne nova.

## 5. Kaj računamo

| Kje | Kaj |
|---|---|
| Run (`/runs/[id]`) | meter (DPS/HPS po času boja skupine), bossi z razčlenitvijo (uroki, heali, casti, tarče, uptime, graf 2 s), smrti z recapom, časovnica, Combat Log kategorije (*My actions*, *What happened to me?*), loot + rolli, napredek snemalca, replay, nagrade |
| Nagrade | Main Character, Floor Inspector, Pyromaniac, Bullet Sponge, Overhealer Supreme, Shut Up Button, Pacifist, Loot Goblin, One-Shot Wonder, neuspeli casti (Keyboard Diarrhea, Shadowboxer, Running on Fumes …) |
| Big Numbers | rekordi runa (crit, hit, heal, prejet udarec), Potion addict, Friendly fire, Sheep breaker, Mana sponge, Damage by spell, Mobs that healed |
| Junak | Logs (parsi po bossih, primerjava z najboljšim), Personal Records (run in odprt svet), Runs |
| `/rankings` | top DPS/HPS po bossu (en vnos na junaka), Speed demons, All-Stars, Best value (XP/zlato na uro), Keyboard Hall of Shame |
| Discord | objava runa s parsi, `/parses <junak>` |

## 6. Podatki in DB I/O

| Tabela | Vsebina | Bere |
|---|---|---|
| `runs` | majhna vrstica za seznam | `/runs`, kartice |
| `runDetails` | analiza runa (5–130 KB) | stran runa |
| `runBossDetails` | razčlenitev po bossu (5–9 KB) | klik na igralca |
| `runReplay` | pozicije (združene iz vseh snemalcev) | zavihek Replay |
| `runProgress` | napredek snemalca | Loot → coin & glory, Best value |
| `parses` | ~250 B na boss kill × junak | vpis, preračun |
| `parsePools` | en dokument na skupino (encounter + vloga + sezona) | Logs, Rankings |
| `clears` | top 5 clearov po dungeonu | Speed demons |
| `heroRecords` | ≤ 6 vrstic na junaka | Personal Records, lestvice |

Veliki dokumenti se berejo šele ob odprtju zavihka ali kliku (PORTAL.md §8).
