# WowCompany – addon v igri

Addon `WowCompany` (Lua, Interface 16001, `addon/WowCompany/`) je neobvezen: brez njega Companion in portal delujeta.
Z njim: meter v igri, samodejno logiranje, povzetek runa, kdo v partyju snema, in podatki, ki jih combat log nima
(item level, kakovost lootu, opisi predmetov, koledar). Pravila: [RULES.md](RULES.md) §2, §4.

## 1. Dejstva o WoW Forever (preverjeno v igri – preberi pred spremembo addona)

- Forever teče na **retail (Midnight) odjemalcu**, Interface 16000–16999. Veljajo skrite vrednosti
  (`issecretvalue`, `C_Secrets.HasSecretRestrictions()` = true).
- **`COMBAT_LOG_EVENT*` je za addone zaprt**: registracija sproži `ADDON_ACTION_FORBIDDEN` (okno »blocked«).
  `CombatLogGetCurrentEventInfo` ne obstaja. `UNIT_COMBAT` pride, znesek je skrit.
- **`C_DamageMeter` je odprt** (Blizzardov meter): `GetAvailableCombatSessions`, `GetCombatSessionFromType/ID`,
  `GetCombatSessionSourceFromType/ID` (uroki: `combatSpells[]` s `spellID, totalAmount, amountPerSecond, overkillAmount,
  isAvoidable, isDeadly, creatureName, combatSpellDetails{…}`), `GetSessionDurationSeconds(tip seje)`,
  `ResetAllCombatSessions`. `Enum.DamageMeterSessionType` Overall 0, Current 1, Expired 2; `Enum.DamageMeterType`
  DamageDone 0, Dps 1, HealingDone 2, Hps 3, Absorbs 4, Interrupts 5, Dispels 6, DamageTaken 7, AvoidableDamageTaken 8,
  Deaths 9, EnemyDamageTaken 10.
- **Med bojem** je v `C_DamageMeter` vse skrito (imena, GUID, zneski, trajanje) razen razreda; **po boju** je vse navadno.
  Overall traja od prijave (DPS tam ni smiseln).
- `LoggingCombat(true)` in `LoggingChat(true)` iz addona delujeta.
- `UnitFullName("player")` vrne ime **in** priimek. `UnitIsGroupLeader` izven skupine vrže napako (`pcall`).
- `GetItemInfo` ne obstaja → `C_Item.GetItemInfo`; `C_Item.GetDetailedItemLevelInfo(link)` da item level;
  `C_TooltipInfo.GetItemByID` opis predmeta. `CHAT_MSG_LOOT` ima povezave `|Hitem:` (itemId, kakovost).
- **V instanci addon ne dobi lastne pozicije** (`UnitPosition` samo ID instance, `C_Map.GetBestMapForUnit` = nil) →
  replay je samo iz advanced combat loga.
- **Ob `PLAYER_LOGOUT` igra ne vrne opreme in statistik** (vse 0).
- SavedVariables: `_forever_/WTF/Account/<RAČUN>/SavedVariables/WowCompany.lua`, na disk ob `/reload`, odjavi, izhodu.
  Igra med igranjem ne bere datotek → `CompanionData.lua` se prebere samo ob nalaganju.
- Nov addon (nova datoteka v `.toc`) igra prepozna šele ob **ponovnem zagonu**, ne ob `/reload`.
- `C_Calendar` deluje; časi so realm čas.
- Details! na Forever (`Details_Camelot.toc`, `parser_nocleu.lua`) večinoma prikaže igrin meter – ista pot kot naša.

## 2. Datoteke

| Datoteka | Naloga |
|---|---|
| `Core.lua` | `ns`, nastavitve (`WowCompanyDB`), dogodki (`ns.on` zavrne CLEU), `/wowco` |
| `Meter.lua` | branje `C_DamageMeter`; `Visible` (zasebnost, vrne tudi število skritih), `PartyLive` (party med bojem v odprtem svetu) |
| `Window.lua` | majhno okno metra (Details! slog): segment, prikaz, razčlenitev urokov, poročilo |
| `Summary.lua` | ob izhodu iz dungeona povzetek runa v chat; `/wowco report` v /party |
| `Logging.lua` | samodejni combat/chat log v dungeonu (izklop 20 min po izhodu, samo če ga je vklopil addon), zavihek chata »WowCompany« |
| `Export.lua` | vrstice za Companion (§4) |
| `Party.lua` | kdo v partyju snema (§5) |
| `Calendar.lua` | prazniki in sistemska obvestila iz `C_Calendar` (nikoli dogodki igralcev ali guilda) |
| `Probe.lua` | `/wowco probe` – vzorči odprta vprašanja, poročilo v `WowCompanyDB.probe` |
| `Options.lua`, `Minimap.lua` | nastavitve v Options → AddOns, minimap gumb |
| `CompanionData.lua` | ograda; Companion jo zamenja z osebnimi rekordi |

Nova datoteka: v `.toc` **in** v `BUNDLED` v `desktop/src-tauri/src/addon.rs`.

## 3. Zasebnost v addonu

`Meter.Visible(session)` pusti samo tebe, člane skupine (`C_PartyInfo.IsGUIDInGroup`) ali vse, ko si s skupino v
dungeonu (zasebna instanca). Vrstica, ki je ni mogoče preveriti (skrit GUID med bojem), se ne pokaže. Med bojem v
odprtem svetu `Meter.PartyLive` vpraša samo za `player`, `party1..4` (ali `raid1..N`) po njihovih GUID-ih – tujec na
istem mobu nikoli. Skupni seštevki seje samo v dungeonu s skupino. Izvoz vsebuje edino tuje ime: vodjo lastnega partyja.

## 4. Izvoz (`WowCompanyDB.export`)

Vrstice v fiksni obliki (Companion ne potrebuje Lua razčlenjevalnika), bere `desktop/src-tauri/src/addon.rs`:

```
v1|META|<verzija addona>|<epoch>
v1|RUN|<instanceId>|<start>|<end ali 0>|<cona>|<vodja>
v1|LOOT|<epoch>|<itemId>|<kakovost>|<count>|<ime predmeta>       (brez imena igralca)
v1|ITEM|…                                                        (opis predmeta za tooltip na portalu)
v1|CHAR|<ime>|<level>|<crit %>|<AP>|<SP>|<armor>|…
v1|GEAR|<ime>|<equipped ilvl>|<best ilvl>|<reža>:<itemId>:<ilvl>,…|<epoch>
v1|CALWIN|<od>|<do>   v1|CAL|…                                   (koledar, epoch s)
v1|DIAG|…                                                        (poročilo »Help development«)
```

- `GEAR` in `CHAR` se osvežita ob `PLAYER_EQUIPMENT_CHANGED` (2 s zamik) in 5 s po vstopu v svet; ob odjavi se zapišeta
  zadnji dobri (`db.lastChar`, `db.lastGear`).
- Item level teče: addon `GEAR` → Companion `POST /companion/gear` (ob spremembi) → `companion.ingestGear` (samo lastnikovi
  junaki, tabela `gameGear`) → `summaries.ilvlEquipped/ilvlAverage` + `details.equipment`; `poll.apply` isto ob vsakem
  osveževanju (`lib/gameGear.ts`). Igra vedno prepiše Blizzarda.
- Loot: ob vprašanju po dungeonu *Send this run's loot now?* → **Send now** = `/reload` (Companion run dopolni v nekaj s).

## 5. Party (`WowCoParty`)

Sporočila samo v PARTY/INSTANCE_CHAT: `S\tverzija\tcombat\tchat\tadvanced\task`. Ob vstopu v dungeon in spremembi
partyja pozdrav (`ask=1`, največ 1 na 5 s), drugi odgovorijo. Meter: število ob lučki = koliko jih snema; enkrat na
dungeon opozorilo, če nihče ne snema ali ima kdo novejši addon. Tuja sporočila > 64 znakov ali z neveljavno verzijo
se zavržejo. Podatki samo v pomnilniku.

## 6. Ukazi

`/wowco` (okno), `/wowco log on|off|auto|everywhere`, `/wowco advanced`, `/wowco report`,
`/wowco details on|off`, `/wowco ask on|off`, `/wowco chat on|off`, `/wowco minimap`, `/wowco options`,
`/wowco probe`, `/wowco diag`, `/wowco reset`. Neznan ukaz izpiše seznam.

## 7. Preverjanje

`bun run check:addon` (iz korena) = `luac5.1 -p` + `lua5.1 addon/tests/smoke.lua` (lažen WoW API, dogodki, vsi zasloni)
+ `luacheck` (`addon/.luacheckrc`). Smoke test dokazuje samo, da je naša koda zdrava – **vsak addon korak potrdi lastnik
v igri**. Nova WoW funkcija → dodaj jo v `.luacheckrc` in v lažni API v `smoke.lua`.

## 8. Nepreverjeno v igri

- Ali sporočila `WowCoParty` med addoni v dungeonu pridejo (prvi skupni run).
- Ali Forever med bojem odgovori na `GetCombatSessionSourceFrom*` za GUID drugega člana (`PartyLive`).
- Prazniki iz `C_Calendar` (HOLIDAY, `endTime` pri večdnevnem prazniku).
- Živa lastna vrstica v metru, DPS proti vgrajenemu metru, nastavitve addona, `FCF_OpenNewWindow` (zavihek chata).
