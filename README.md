# Control Financer · app

Aplicació web (PWA) que fa el mateix que l'Excel Control Financer: moviments, pressupost, estalvis, inversions i resums, amb sincronització entre dispositius.

## Com està feta

- HTML, CSS i JavaScript sense dependències ni compilació. Els fitxers es pugen tal com són.
- `js/calc.js`: tots els càlculs de l'Excel (totals, mitjanes, mes d'inici, pressupost, estat del mes, saldo, patrimoni, inversions).
- `js/store.js`: les dades. Sense configuració, funciona en **mode local** (només al dispositiu). Amb Supabase configurat, demana login i sincronitza.
- `supabase/schema.sql`: les taules i les regles de seguretat (cada usuari només veu les seves dades).
- `sw.js` i `manifest.webmanifest`: permeten instal·lar-la a la pantalla d'inici i obrir-la sense connexió.

## Posar-la en marxa (gratis, uns 20 minuts)

### 1. Base de dades (Supabase)
1. Crea un compte a supabase.com i fes **New project**. Tria la regió **West EU** i guarda la contrasenya de la base de dades.
2. Ves a **SQL Editor > New query**, enganxa tot el contingut de `supabase/schema.sql` i prem **Run**.
3. Ves a **Project Settings > API** i copia la **Project URL** i la clau **anon public**.

### 2. Allotjament (GitHub Pages)
1. Crea un compte a github.com i un repositori nou, per exemple `finances` (ha de ser **Public** perquè Pages sigui gratuït; només s'hi veu el codi, mai les dades).
2. **Add file > Upload files** i arrossega-hi tot el contingut d'aquesta carpeta (no la carpeta, el que hi ha a dins). Prem **Commit changes**.
3. Obre `js/config.js` al repositori, toca el llapis i enganxa la URL i la clau del pas 1.3. **Commit changes**.
4. **Settings > Pages > Branch: main / (root) > Save**. En un minut tindràs l'adreça, del tipus `https://el-teu-usuari.github.io/finances/`.

### 3. Connectar-ho
1. A Supabase, **Authentication > URL Configuration**: posa l'adreça de GitHub Pages a **Site URL**.
2. Obre l'adreça a l'ordinador, toca **Crear un compte nou**, confirma el correu i entra.
3. Tria **Importar una còpia** i selecciona `dades-2026-importar.json`. Ja tens les dades del 2026.

### 4. A l'iPhone
Obre l'adreça a **Safari**, entra amb el mateix correu, toca **Compartir > Afegir a la pantalla d'inici**. S'obrirà a pantalla completa, com una app.

## Coses a saber
- **Pausa de Supabase:** al pla gratuït, si el projecte passa 7 dies sense ús, es posa en pausa. Les dades no es perden: entra a supabase.com i prem **Restore**.
- **Compartir-la:** qualsevol familiar o amic pot crear el seu compte a la mateixa adreça. Cadascú veu només les seves dades.
- **Còpia de seguretat:** a Més > Còpia de seguretat pots descarregar totes les dades en un fitxer.
- **Publicar canvis:** si modifiques el codi, canvia `VERSION` a `sw.js` perquè els mòbils carreguin la versió nova.

## Diferències respecte a l'Excel
- El mes de cada moviment es posa sol (el mes actual) i es pot canviar. Per això ja no hi ha «moviments sense mes».
- A la vista mensual, la mitjana dels mesos anteriors compta des del mes d'inici del control (l'Excel comptava des de gener, amb zeros).
- Un sol selector de període serveix per a Inici i Pressupost (a l'Excel n'hi havia dos).
- Hi ha un sol fitxer per a tots els anys. En crear un any nou, les dades de partida surten del tancament de l'anterior i es copien els pressupostos i les inversions.
