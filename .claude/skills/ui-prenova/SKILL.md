---
name: ui-prenova
description: Revizija in prenova UI spletne strani in Tauri aplikacije (SvelteKit + shadcn-svelte) po docs/UI-PRAVILNIK.md. Uporabi, ko uporabnik želi revizijo, preureditev strani, dashboarda, grafov, razmikov, barv, pisav ali animacij, ali iskanje podvojenih podatkov in komponent.
---

# UI prenova

Delaš po `docs/UI-PRAVILNIK.md` (najprej §0 – prilagoditve za WowCompany). Preberi ga v celoti, preden začneš. Stanje
zadnje prenove: `docs/REVIZIJA.md`. Odgovarjaj v slovenščini.

Delo poteka v fazah. **Po vsaki fazi se ustavi, povzemi in počakaj na potrditev uporabnika**, razen če reče »nadaljuj do konca«.

Argument skilla pove fazo (npr. `/ui-prenova revizija`, `/ui-prenova dashboard`). Brez argumenta začni s fazo 1.

---

## Faza 1 – Revizija (samo branje, NIČ ne spreminjaj)
1. Preglej strukturo: `web/src/routes/**`, `web/src/lib/**`, `web/src/routes/layout.css`, `web/components.json`, `desktop/src/**`, `desktop/src-tauri/src/commands.rs` (samo `#[tauri::command]` funkcije, da veš, kateri podatki pridejo iz Rusta).
2. Naredi zemljevid: vse strani (route) → kateri podatki se tam prikazujejo → iz katerega vira (load, store, `invoke`, fetch).
3. Poišči in zapiši:
   - **Podvojene podatke**: isti podatek pridobljen na več mestih ali prikazan večkrat na istem zaslonu.
   - **Podvojene komponente**: podoben markup/logika v 2+ datotekah (kartice, glave, tabele, prazna stanja, formatiranje).
   - **Podvojene strani/prikaze**: strani ali zavihki, ki kažejo isto.
   - **Kršitve tokenov**: `grep` za `#[0-9a-f]{3,8}`, `rgb(`, `hsl(`, `-\[\d`, `text-(red|green|blue|gray|slate|zinc)-`, `bg-(…)-\d`, `font-bold`, inline `style=`.
   - **Tipografijo**: vse uporabljene velikosti/uteži pisav.
   - **Razmike**: neskladni `gap`/`p`/`m` vzorci med podobnimi bloki.
   - **Grafe**: knjižnica, barve, tip grafa glede na podatek.
   - **Animacije**: kje so, kje manjkajo, `prefers-reduced-motion`.
   - **Stanja**: manjkajoča nalaganja/prazna/napaka stanja.
   - **Dostopnost**: gumbi brez labele, manjkajoči focus, vrstni red naslovov.
4. Zapiši poročilo v `docs/REVIZIJA.md`:
   - povzetek (5–10 alinej),
   - tabela strani → podatki → viri,
   - seznam težav s prioriteto (P1 kritično / P2 pomembno / P3 polish), datoteko in vrstico,
   - **predlog nove strukture** (navigacija, katere strani združiti/razdeliti, nova postavitev dashboarda kot ASCII skica),
   - plan izvedbe po fazah 2–6 z ocenjenim obsegom.
5. Ustavi se. Uporabnik potrdi ali popravi plan.

## Faza 2 – Temelji (design tokeni)
1. `web/src/routes/layout.css` (in `desktop/src/app.css`): uredi `:root` tokene (OKLCH, samo temna tema), dodaj `--success`, `--warning`, `--info` (+ `-foreground`), `--chart-1…5` usklajene z znamko, en `--radius`.
2. Pisave: namesti `@fontsource-variable/<pisava>` (+ mono), uvozi v `layout.css`, nastavi `--font-sans`/`--font-mono` v `@theme`.
3. Ustvari/uskladi skupne datoteke:
   - `web/src/lib/format.ts` – števila, denar, odstotki, trajanja (en-US); datumi in ure v `lib/datetime.svelte.ts`.
   - `web/src/lib/motion.ts` – skupne animacije + `prefersReducedMotion`.
4. Preveri kontrast glavnih parov barv (temna tema) in ga izpiši.

## Faza 3 – Skupne komponente in odstranitev podvajanja
1. Za vsak podvojen vzorec iz revizije naredi eno komponento v `web/src/lib/components/common/` (obstajajo `EmptyState`, `LoadingBlock`, `StatTile`, `ResultBadge`; `PageHeader` in `SortHead` sta v `wow/` in `table/`).
2. Zamenjaj vse pojavitve. Podatke, pridobljene večkrat, prestavi na en vir.
3. Po zamenjavi: `bun run check`, in navedi izbrisane datoteke/vrstice.

## Faza 4 – Strani in postavitev
Stran za stranjo (ena na korak):
- okvir strani, `PageHeader`, ritem razmikov po pravilniku, tipografska lestvica,
- zamenjaj trdo kodirane barve s tokeni,
- dodaj stanja nalaganje/prazno/napaka,
- preveri mobilno širino in temni način.

## Faza 5 – Dashboard in grafi
- Preuredi dashboard po razdelku 6 pravilnika (glava → KPI ≤ 4 → glavni graf → podporni → tabela).
- Grafe prepiši na shadcn-svelte `chart` + LayerChart po razdelku 7 (namesti z `bunx shadcn-svelte@1.8.1 add chart`, če ga še ni; layerchart je pripet na točno verzijo). Preveri, da je tip grafa primeren podatku.
- Filtri na enem mestu.

## Faza 6 – Animacije (zadnje, zmerno)
- Namesti `motion`, če ga še ni.
- Dodaj samo na mesta iz razdelka 8 »Kje DA«. Uporabljaj funkcije iz `web/src/lib/motion.ts` (`rise()`, `countUp()`).
- Na koncu naštej vse animirane elemente (naj jih bo malo).

## Po vsaki fazi
- `cd web && bun run check && bun test tests/` in `cd desktop && bun run check` brez napak.
- Če obstaja Svelte MCP: `svelte-autofixer` na spremenjenih `.svelte` datotekah.
- Kratek povzetek: kaj je spremenjeno, katere datoteke, kaj mora uporabnik vizualno preveriti (`cd web && bun run dev` / `cd desktop && bun run tauri dev`).
- Posodobi kljukice v `docs/REVIZIJA.md`.

## Prepovedano
- Brisanje funkcionalnosti ali podatkov brez potrditve.
- Spreminjanje Rust logike v `desktop/src-tauri/` in `crates/` (razen če uporabnik izrecno prosi).
- Nove UI knjižnice poleg shadcn-svelte, LayerChart in motion.
- Velike spremembe v več fazah hkrati.
