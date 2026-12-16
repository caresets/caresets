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
      three zips.

**No build for the new version?** The release is probably on a `[skip ci]`
commit. Make a new release with the next number, on the right commit.

## Part 2. Send the pages to RIZIV-INAMI

### Which zip

| Zip | What it is | Send it? |
|---|---|---|
| **`inami-pages.zip`** | The pages to add to the RIZIV-INAMI website, without JavaScript | **Yes, this one** |
| `caresets-minisite-riziv.zip` | The whole CareSets site, with JavaScript, to host as a separate website | Only if they ask for it |
| `caresets-site.zip` | A copy of the GitHub site | No |

You only need to send it when these pages changed: the list of CareSets, their
versions, or the glossary.

### What is in `inami-pages.zip`

| File | Page on their website |
|---|---|
| `fr.html` | [Liste des CareSets publiés](https://www.inami.fgov.be/fr/themes/esante/besafeshare-partage-electronique-et-multidisciplinaire-de-donnees-entre-les-dispensateurs-de-soins-et-avec-le-patient/liste-des-caresets-publies) |
| `nl.html` | [Overzicht van gepubliceerde CareSets](https://www.riziv.fgov.be/nl/thema-s/egezondheid/besafeshare-multidisciplinaire-elektronische-gegevensuitwisseling-tussen-zorgverleners-en-patienten/overzicht-van-gepubliceerde-caresets) |
| `glossaire-fr.html` | Glossaire des CareSets: next to the list in the BeSafeShare menu |
| `woordenlijst-nl.html` | Woordenlijst van de CareSets: next to the list in the BeSafeShare menu |
| `css/caresets.css` | A few styles their own stylesheet does not have |

Their stylesheet is not in the zip, so the pages look unstyled when opened from
it. To see them properly, use the online preview.

### Send it

1. Download it from the release you just made:
   <https://github.com/caresets/caresets/releases/latest/download/inami-pages.zip>
2. Check the version at the bottom of `fr.html`. It is the content version, so
   it stays the same when only the site changed.
3. Send the zip to your contact for the RIZIV-INAMI website, with the message
   below. Replace `v0.10.2` with your version.

**Français**

> Objet : Pages CareSets à publier (v0.10.2)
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
> Aperçu : https://caresets.github.io/caresets/v0.10.2/inami/fr.html
>
> Pourriez-vous nous prévenir lorsque les pages sont en ligne ?
>
> Merci d'avance.

**Nederlands**

> Onderwerp: CareSets-pagina's om te publiceren (v0.10.2)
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
> Voorbeeld: https://caresets.github.io/caresets/v0.10.2/inami/nl.html
>
> Kunt u ons laten weten wanneer de pagina's online staan?
>
> Alvast bedankt.

### When the pages are online

- [ ] The list and the glossary are there, in FR and NL.
- [ ] The glossary is in the BeSafeShare menu, next to the list.
- [ ] The links between the list, the glossary and the other language work.
- [ ] The versions in the overview table match those in the preview.
