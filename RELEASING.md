# Publishing a release and sending the pages to RIZIV-INAMI

For the people who maintain the CareSets site. Everything here can be done in
a browser, with write access to this repository.

A release does two things:

- it puts what is in the [development version](https://caresets.github.io/caresets/dev/)
  on the [published site](https://caresets.github.io/caresets/), and keeps a
  copy of it at its own address;
- it builds the zip to send to RIZIV-INAMI, for the pages on their website.

## Part 1. Make the release

### 1. Check what will be published

Look at these; the release publishes what you see there:

- the site: <https://caresets.github.io/caresets/dev/>
- the pages for RIZIV-INAMI: [FR](https://caresets.github.io/caresets/dev/inami/fr.html),
  [NL](https://caresets.github.io/caresets/dev/inami/nl.html), and the glossary
  each one links to

### 2. Choose the version number

Take the next number after the [latest release](https://github.com/caresets/caresets/releases).
Never reuse a number.

- **Only the site changed** (pages, layout): raise the last number, for
  example `v0.10.1` → `v0.10.2`.
- **The glossary or the models changed**: raise the content version too.
  1. Edit `VERSION` and `content_version` in `_config.yml`. Both get the same
     number, without the `v`.
  2. Commit to `main`, and wait until `/dev/` shows the new version.
  3. Use that number for the release, with the `v`.

### 3. Create the release

1. Open [a new release](https://github.com/caresets/caresets/releases/new).
2. **Choose a tag**: type the version, for example `v0.10.2`, then **Create
   new tag**.
3. **Target**: look at the [latest commits on `main`](https://github.com/caresets/caresets/commits/main).
   - If the title of the newest one does not contain `[skip ci]`, keep `main`.
   - If it does, open **Target → Recent commits** and pick the newest commit
     **without** `[skip ci]`. Otherwise GitHub creates the release but never
     builds it. This is normal after a change to the glossary or the models.
4. **Release title**: the version again.
5. **Description**: the release notes, a few lines on what changed for
   readers. They appear as written on the
   [Versions page](https://caresets.github.io/caresets/versions/).
6. Keep **Set as the latest release** ticked and click **Publish release**.

With Claude Code, ask to "cut a release": the
[`cut-release`](.claude/skills/cut-release/SKILL.md) skill follows these steps
and shows you the notes before publishing.

### 4. Check the result

After about 5 minutes:

- [ ] The [build](https://github.com/caresets/caresets/actions/workflows/publish.yml)
      for the new version has a green tick.
- [ ] The footer of the [published site](https://caresets.github.io/caresets/en/)
      shows the new version.
- [ ] The [Versions page](https://caresets.github.io/caresets/versions/) lists
      it first, marked "current".
- [ ] The [release](https://github.com/caresets/caresets/releases/latest) has
      the zip, `inami-pages.zip`.

**No build for the new version?** The release is probably on a `[skip ci]`
commit. Make a new release with the next number, on the right commit.

## Part 2. Send the pages to RIZIV-INAMI

This is the official publication, so the order matters: **verify the pages
online, and only then download and send the zip.** Do it when the list of
CareSets, their versions or the glossary changed.

### 1. Verify the pages online

Open the four published pages. These links always show the latest release, and
the pages are the same as those in its zip. Do not verify on `/dev/`: it can
already contain later changes.

| | List of CareSets | Glossary |
|---|---|---|
| **FR** | [Liste des CareSets publiés](https://caresets.github.io/caresets/inami/fr.html) | [Glossaire des CareSets](https://caresets.github.io/caresets/inami/glossaire-fr.html) |
| **NL** | [Overzicht van gepubliceerde CareSets](https://caresets.github.io/caresets/inami/nl.html) | [Woordenlijst van de CareSets](https://caresets.github.io/caresets/inami/woordenlijst-nl.html) |

**All four pages**

- [ ] The release you are sending is marked "current" on the
      [Versions page](https://caresets.github.io/caresets/versions/). Reload
      the four pages with **Ctrl+F5**, so that you do not see an older copy.
- [ ] There is no yellow "development version" notice at the top.
- [ ] The CareSets version at the bottom is the one in
      [`VERSION`](VERSION), and is the same on all four. It can be lower than
      the release number when only the site changed.
- [ ] The text is complete and readable, and accents show correctly.
- [ ] The link to the other language opens the matching page.

**List of CareSets, FR and NL**

- [ ] Every published CareSet is in the overview table, and has its own section
      below it.
- [ ] For each CareSet, the version and date in the table are those of the
      latest version published by eHealth. The link in the second column opens
      its guide.
- [ ] Each CareSet name in the table opens its business document on the eHealth
      site.
- [ ] The links in each section open the right data model, guide and business
      document.
- [ ] FR and NL show the same CareSets, versions and dates.

**Glossary, FR and NL**

- [ ] The terms added or changed in this release are there, with the approved
      definition.
- [ ] Removed terms are gone.
- [ ] FR and NL have the same terms. A term without a definition in a language
      is left out of that page: Specimen is currently missing in NL for this
      reason.
- [ ] The A–Z letters and the links between terms work.

**Is something wrong? Stop here and do not send anything.** Correct it, make a
new release (Part 1), and verify again from the start with the new version.

### 2. Download the zip

Only when every box above is ticked:

1. Download the zip of the latest release:
   <https://github.com/caresets/caresets/releases/latest/download/inami-pages.zip>
2. Open the zip and check that it holds exactly these five files:

| File | Page on their website |
|---|---|
| `fr.html` | [Liste des CareSets publiés](https://www.inami.fgov.be/fr/themes/esante/besafeshare-partage-electronique-et-multidisciplinaire-de-donnees-entre-les-dispensateurs-de-soins-et-avec-le-patient/liste-des-caresets-publies) |
| `nl.html` | [Overzicht van gepubliceerde CareSets](https://www.riziv.fgov.be/nl/thema-s/egezondheid/besafeshare-multidisciplinaire-elektronische-gegevensuitwisseling-tussen-zorgverleners-en-patienten/overzicht-van-gepubliceerde-caresets) |
| `glossaire-fr.html` | Glossaire des CareSets: next to the list in the BeSafeShare menu |
| `woordenlijst-nl.html` | Woordenlijst van de CareSets: next to the list in the BeSafeShare menu |
| `css/caresets.css` | A few styles their own stylesheet does not have |

The pages look unstyled when opened from the zip, because the RIZIV-INAMI
stylesheet is not in it. That is normal.

### 3. Send it

Send the zip to your contact for the RIZIV-INAMI website, with the message
below. Replace `[version]` with the version you verified.

**Français**

> Objet : Pages CareSets à publier ([version])
>
> Bonjour,
>
> Vous trouverez en annexe la nouvelle version des pages CareSets, en français
> et en néerlandais, à publier sous BeSafeShare :
>
> - `fr.html` et `nl.html` remplacent le contenu des pages « Liste des CareSets
>   publiés » et « Overzicht van gepubliceerde CareSets » ;
> - `glossaire-fr.html` et `woordenlijst-nl.html` sont les pages du glossaire,
>   à placer dans le menu à côté de la liste ;
> - `css/caresets.css` contient quelques styles à ajouter à votre feuille de
>   style.
>
> Le contenu à reprendre se trouve entre `<main>` et `</main>`. Les pages ne
> contiennent pas de JavaScript. Les liens entre ces quatre pages utilisent les
> noms de fichiers : merci de les remplacer par les adresses de votre site.
>
> Aperçu :
>
> - Liste FR : https://caresets.github.io/caresets/inami/fr.html
> - Liste NL : https://caresets.github.io/caresets/inami/nl.html
> - Glossaire FR : https://caresets.github.io/caresets/inami/glossaire-fr.html
> - Glossaire NL : https://caresets.github.io/caresets/inami/woordenlijst-nl.html
>
> Pourriez-vous nous prévenir lorsque les pages sont en ligne ?
>
> Merci d'avance.

**Nederlands**

> Onderwerp: CareSets-pagina's om te publiceren ([version])
>
> Beste,
>
> In bijlage vindt u de nieuwe versie van de CareSets-pagina's, in het Frans en
> het Nederlands, om te publiceren onder BeSafeShare:
>
> - `fr.html` en `nl.html` vervangen de inhoud van de pagina's "Liste des
>   CareSets publiés" en "Overzicht van gepubliceerde CareSets";
> - `glossaire-fr.html` en `woordenlijst-nl.html` zijn de pagina's van de
>   woordenlijst, te plaatsen in het menu naast het overzicht;
> - `css/caresets.css` bevat enkele stijlen om aan uw stylesheet toe te voegen.
>
> De over te nemen inhoud staat tussen `<main>` en `</main>`. De pagina's
> bevatten geen JavaScript. De links tussen deze vier pagina's gebruiken de
> bestandsnamen: gelieve die te vervangen door de adressen op uw site.
>
> Voorbeeld:
>
> - Overzicht NL: https://caresets.github.io/caresets/inami/nl.html
> - Overzicht FR: https://caresets.github.io/caresets/inami/fr.html
> - Woordenlijst NL: https://caresets.github.io/caresets/inami/woordenlijst-nl.html
> - Woordenlijst FR: https://caresets.github.io/caresets/inami/glossaire-fr.html
>
> Kunt u ons laten weten wanneer de pagina's online staan?
>
> Alvast bedankt.

### 4. Check the pages on the RIZIV-INAMI website

When they tell you the pages are online:

- [ ] The list and the glossary are there, in FR and NL.
- [ ] The glossary is in the BeSafeShare menu, next to the list.
- [ ] The links between the list, the glossary and the other language work.
- [ ] The versions in the overview table match those in the preview.
