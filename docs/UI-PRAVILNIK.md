# UI/UX pravilnik

Velja za spletno stran in Tauri aplikacijo. Cilj: miren, pregleden, dosleden vmesnik, kjer ima vsak podatek eno mesto.

## 0. WowCompany – prilagoditve (veljajo pred spodnjimi pravili)

Pravilnik je splošen; za ta repozitorij veljajo te poti in izjeme (odločitve, 1. 12. 2026):

| Splošno | Pri nas |
|---|---|
| `src/`, `src/app.css` | portal `web/src/`, teme v `web/src/routes/layout.css`; Companion `desktop/src/`, `desktop/src/app.css` |
| `src-tauri/` | `desktop/src-tauri/` (Rust logike se UI prenova ne dotika) |
| `npm run …` | `bun run …` (`web/`: `check`, `test`, `lint`; koren: `bun run check:all`) |
| `src/lib/format.ts` | `web/src/lib/format.ts` (števila, odstotki, trajanje); datumi in ure ostanejo v `web/src/lib/datetime.svelte.ts` (uporabnikove nastavitve časa) |
| `src/lib/motion.ts` | `web/src/lib/motion.ts` |

Izjeme (zavestne, zaradi identitete in [RULES.md](RULES.md) §1):

1. **Jezik in zapis številk:** UI je v angleščini → števila in datumi v angleškem zapisu (`1,234`, `12.5%`), ne sl-SI.
2. **Pisave:** Inter (sans) za vse besedilo + JetBrains Mono za kodo/ID-je; **Cinzel** ostane kot *display* pisava samo
   za naslove (h1–h3, `.page-title`, `.section-title`, `.card-title`) in znamko – to je WoW identiteta. Vse lokalno (fontsource).
3. **Tema:** samo **temna** (WoW kamen + zlato). Svetle teme ni; tokeni so v `:root` in `.dark` enaki, `color-scheme: dark`.
   Točka »svetli način« v §10 za ta projekt odpade, kontrast se preverja za temno temo.
4. **Podatkovne barve igre** (barve razredov, kakovost predmetov, barve parsov) niso dekoracija: so tokeni
   `--class-*`, `--quality-*`, `--parse-*` v `layout.css` in se uporabljajo prek `lib/wow.ts` (ena preslikava).
   Dinamične širine/barve iz podatkov (dolžina črte metra, barva razreda junaka) smejo biti v `style=` kot `var(--…)` ali %.
5. **Okvir WoW:** `.wow-frame` / `.panel` (zlati rob, gradient) je dovoljena izjema pri sencah – to je kartica znamke.
6. **Javne strani** (`/`, `/heroes`, `/runs` …) in **Office/Settings** (gostejši, `text-sm`) – oboje na `max-w-7xl` okvirju.
7. **Hero domače strani:** kompozicija junakov (rem pozicije, `drop-shadow`) in počasen premik ozadja `.drift` (30 s,
   dekoracija, izklopljen ob `prefers-reduced-motion`) sta izjemi od poljubnih vrednosti oz. ≤ 300 ms.
8. **Kanonične barve razredov** shaman / death knight / demon hunter imajo na kartici kontrast 3.1–3.7:1 – ostanejo
   (identiteta igre).

---

## 1. Struktura in podatki (brez podvajanja)
- **Ena stran = en namen.** Vsaka stran odgovori na eno glavno vprašanje uporabnika. Če stran počne dve stvari, jo razdeli ali uporabi zavihke (`Tabs`).
- **Isti podatek se na zaslonu pojavi enkrat.** Če je KPI prikazan v kartici, ga ne ponavljaj v naslovu, grafu in tabeli hkrati. Graf prikazuje trend, kartica trenutno vrednost, tabela podrobnosti.
- **Ena komponenta za en vzorec.** Če se isti blok (npr. kartica statistike, prazno stanje, glava strani) pojavi na 2+ mestih, je to ena skupna komponenta v `src/lib/components/`.
- **En vir podatkov.** Isti podatek se pridobi enkrat (load / store / Tauri `invoke`) in deli s propsi ali kontekstom. Formatiranje (datumi, valute, števila) je v eni datoteki `src/lib/format.ts`.
- **Navigacija**: vsaka stran je dosegljiva iz enega jasnega mesta. Brez podvojenih povezav v sidebarju in glavi.

## 2. Postavitev in razmiki
- **Osnovna enota 4 px.** Dovoljeni razmiki (Tailwind): `1, 2, 3, 4, 6, 8, 12, 16, 24` (4–96 px). Brez poljubnih vrednosti `[..px]`.
- **Ritem**:
  - znotraj komponente (ikona–tekst, label–input): `gap-2`
  - med elementi v kartici / obrazcu: `gap-4`
  - med karticami v mreži: `gap-4` (mobilno) · `gap-6` (desktop)
  - med sekcijami strani: `gap-8` ali `gap-12`
  - notranji rob kartice: `p-4` · `p-6` na večjih zaslonih
- **Okvir strani**: vsebina v vsebniku `mx-auto w-full max-w-7xl px-4 md:px-6 lg:px-8`. Besedilo za branje max `max-w-prose` (~65 znakov).
- **Mreže**: `grid` z `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` za KPI; za vsebino 12-stolpčna logika (8+4, 6+6).
- **Glava strani** (skupna komponenta `PageHeader`): naslov, en stavek opisa, primarna akcija desno. Ena primarna akcija na zaslon.
- **Gostota**: aplikacija (Tauri) sme biti gostejša (`p-4`, `text-sm`), javna stran zračnejša (`py-16`–`py-24` med sekcijami).
- **Odzivnost**: mobile-first; preveri 375 px, 768 px, 1280 px, 1536 px. Tauri okno: minimalna širina 960 px.

## 3. Tipografija
- **Pisave**: ena brezserifna (npr. *Inter Variable* ali *Geist*) + ena monospace za številke/kodo (*Geist Mono* / *JetBrains Mono*). Lokalno prek `@fontsource-variable/*` – brez Google Fonts CDN.
- Definiraj v `app.css` kot `--font-sans` in `--font-mono` v `@theme`.
- **Lestvica** (samo te velikosti):
  | Vloga | Razred |
  |---|---|
  | Naslov strani | `text-2xl md:text-3xl font-semibold tracking-tight` |
  | Naslov sekcije | `text-xl font-semibold tracking-tight` |
  | Naslov kartice | `text-base font-semibold` |
  | Telo | `text-sm` (aplikacija) · `text-base` (stran) |
  | Pomožno / opis | `text-sm text-muted-foreground` |
  | Drobno (oznake, osi) | `text-xs text-muted-foreground` |
  | KPI vrednost | `text-3xl font-semibold tabular-nums` |
- Uteži: samo `400`, `500`, `600`. Brez `font-bold` povsod.
- Števila v tabelah in KPI: `tabular-nums`, desno poravnana.
- Hero na javni strani sme biti večji (`text-4xl md:text-6xl`), a samo tam.

## 4. Barve
- **Samo semantični tokeni shadcn-svelte** (OKLCH v `app.css`): `background, foreground, card, muted, muted-foreground, primary, secondary, accent, destructive, border, input, ring, chart-1…5, sidebar-*`.
- **Ena barva znamke** = `--primary`. Uporablja se za primarne akcije, aktivno stanje, poudarek – ne za dekoracijo. Pravilo 60/30/10: nevtralno ozadje / površine / poudarek.
- **Statusne barve** dodaj kot tokene (`--success`, `--warning`, `--info`) poleg `--destructive`; nikoli `text-green-500` ipd.
- **Temni način** obvezen in enakovreden (`.dark` tokeni). Vsak zaslon preveri v obeh.
- **Kontrast** WCAG 2.2 AA: besedilo ≥ 4.5:1, veliko besedilo in ikone ≥ 3:1. Barva nikoli ni edini nosilec informacije (dodaj ikono ali besedilo).
- Sence zmerno: kartice `border` + največ `shadow-sm`; večje sence samo za plavajoče elemente (popover, dialog).
- Polmer: en `--radius` za celoten projekt.

## 5. Komponente (shadcn-svelte)
- Najprej uporabi obstoječo shadcn komponento; nove dodaj z `npx shadcn-svelte@latest add <ime>`.
- Gumbi: ena `default` (primarna) akcija na sekcijo; ostalo `outline`, `secondary`, `ghost`. Destruktivne akcije vedno s potrditvijo (`AlertDialog`).
- Obrazci: `Label` nad poljem, napaka pod poljem, `gap-2` znotraj, `gap-4` med polji.
- **Vsaka seznam/tabela ima 3 stanja**: nalaganje (`Skeleton`), prazno (skupna komponenta `EmptyState` z akcijo), napaka (`Alert`).
- Obvestila: `Sonner` (toast) za potrditve; `Alert` za trajna sporočila na strani.
- Ikone: samo `@lucide/svelte`, velikost `size-4` (v gumbih/tekstu), `size-5` v navigaciji.

## 6. Dashboard
Vrstni red od zgoraj navzdol (»od pregleda do podrobnosti«):
1. **Glava** – naslov, časovni filter (obdobje), primarna akcija.
2. **KPI vrstica** – največ 4 kartice: oznaka, vrednost, sprememba (▲/▼ + % in primerjalno obdobje), po želji mini sparkline.
3. **Glavni graf** – en ključni trend čez polno širino ali 8/12.
4. **Podporni grafi / razčlenitve** – 2 stolpca (6+6 ali 8+4).
5. **Tabela / zadnja aktivnost** – podrobnosti s sortiranjem in iskanjem.

Pravila:
- Največ ~7 vizualnih blokov na zaslon; vse ostalo na podstrani ali zavihku.
- Filtri veljajo za celoten dashboard in so na enem mestu (glava), ne v vsaki kartici posebej.
- Vsak blok ima naslov, ki pove, *kaj* kaže in *za katero obdobje*.

## 7. Grafi
- Uporabljaj shadcn-svelte `Chart.Container` + LayerChart, barve **samo** `var(--chart-1)`…`var(--chart-5)`.
- **Izbira grafa**: trend skozi čas → črtni/ploščinski; primerjava kategorij → stolpčni (vodoravni pri dolgih imenih); delež celote → stolpčni ali donut z ≤ 5 deli (sicer stolpci); ena vrednost proti cilju → progress / radialni.
- **Brez**: 3D, pite z več kot 5 deli, dvojnih Y-osi, nepotrebnih legend pri eni seriji.
- Mreža samo vodoravna in diskretna; osi `text-xs text-muted-foreground`; Y-os stolpcev začne pri 0.
- Največ 4–5 serij; poudari glavno serijo, ostale umiri.
- Tooltip s formatiranimi vrednostmi (iz `format.ts`) in enotami.
- Vsak graf ima stanje nalaganja, prazno stanje in `aria-label` / kratek tekstovni povzetek.
- Številke: enote in zaokroževanje dosledni (npr. `1,2 tis.`, `12,5 %`), slovenski zapis.

## 8. Animacije (Motion + Svelte)
- **Namen pred okrasom.** Animacija sme: pokazati vzrok-posledico, usmeriti pozornost, zgladiti spremembo postavitve. Ne sme: zamujati uporabnika ali se ponavljati v neskončnost.
- **Kje DA**: prihod vsebine ob nalaganju strani (rahel fade + `y: 8px`, stagger ≤ 40 ms), odpiranje panelov, preurejanje seznamov (`animate:flip`), štetje KPI vrednosti ob prvem prikazu, hover/press povratna informacija na interaktivnih karticah, prehodi med zavihki.
- **Kje NE**: tabele z veliko vrsticami, besedilo med branjem, vsak element posebej, scroll-jacking, paralaksa v aplikaciji.
- **Trajanje**: mikro-interakcije 120–200 ms, paneli/dialogi 200–300 ms, nikoli > 400 ms. Easing `ease-out` za vstop, `ease-in` za izstop; vzmeti (`type: "spring"`) za gibe, ki jih sproži uporabnik.
- Animiraj samo `opacity` in `transform` (`x`, `y`, `scale`) – ne `width`, `height`, `top`.
- **Obvezno**: spoštuj `prefers-reduced-motion` (skupna util funkcija; ob vklopu brez premikov, samo fade ali nič).
- Tehnika: za preproste vstope/izstope `svelte/transition`; za gibe, gesture, scroll in layout `motion` (`import { animate, inView, hover, press } from "motion"`) prek `{@attach}` (Svelte ≥ 5.29) ali `use:` akcije. Skupne animacije v `src/lib/motion.ts` – ne pišemo istih nastavitev po komponentah.

## 9. Dostopnost in kakovost
- Vse interaktivno dosegljivo s tipkovnico, viden `focus-visible` obroč (`ring`).
- Ikone-gumbi imajo `aria-label` (ali `sr-only` tekst).
- Ciljna površina klika ≥ 24×24 px (priporočeno 40×40 na dotik).
- Slike z `alt`, smiselni naslovi `h1`–`h3` v pravem vrstnem redu, en `h1` na stran.
- Javna stran: Lighthouse ≥ 90 (Performance, Accessibility, Best Practices, SEO).

## 10. Definicija »končano« za vsako spremembo UI
- [ ] Ni trdo kodiranih barv, pisav ali poljubnih razmikov.
- [ ] Ni podvojenega podatka ali komponente.
- [ ] Deluje v svetlem in temnem načinu.
- [ ] Deluje na mobilni širini in v Tauri oknu.
- [ ] Stanja: nalaganje, prazno, napaka.
- [ ] Animacije spoštujejo `prefers-reduced-motion`.
- [ ] `npm run check` brez napak.
