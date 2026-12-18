# Linares marketing

A static marketing site with HTML templates, validated translation
catalogues, a Node build, and a loopback-only preview serving explicit public files. The layout uses Linares’s
existing three-square mark, cream/charcoal/blue palette and system fonts.

To build the same scrolling experience in another repository, use the
[standalone mobile and desktop guide](./SCROLLING.md). It includes a working
example and a checklist for testing on phones.

## Run locally

Requires Node 22 or newer. Install the site's dependencies from the marketing directory.

```sh
cd marketing
npm ci
npm test
npm run preview
```

Open **http://127.0.0.1:4176/**. Stop with Ctrl-C. Rebuild with `npm run build`
after edits, then refresh. The preview serves only `dist/`, disables caching and
sends `X-Robots-Tag: noindex, nofollow`. It does not expose source files.
English is `/`, Spanish `/es/`, Catalan `/ca/`, German `/de/`, French `/fr/`,
Italian `/it/` and European Portuguese `/pt/`, matching the app’s languages.
The homepage opens with the knight poster and a centered blue play button.
Playback starts with sound on request. Click or tap the film to pause or resume,
or use Space or Enter with the film button focused. Scrolling the film out of
view pauses it until the visitor resumes. A standalone “How it works” title precedes
three illustrated steps, then platform downloads. Scrolling in either direction
fades out the current section and brings the adjacent one into view. With
JavaScript disabled, the video has native controls and all sections remain readable.
Reduced motion disables scroll effects.
The header links to `/faq/` in the current language. All three answers are
visible on that page without JavaScript or scroll effects.
Privacy and terms are at `/privacy/` and `/terms/`, also under every language prefix.
Android and iPhone beta instructions are at `/android/` and `/ios/`, with the
same translated routes. Language switching keeps the current page. Every footer
centers just the privacy and terms links.

## Edit

- `header.html` provides the shared header for `index.html`, `faq.html`,
  `android.html`, `ios.html`, `privacy.html`, `terms.html` and `404.html`.
- `styles.css` provides shared styles. `home.css` and `home.js` handle the film,
  responsive illustrations and scrolling on the homepage.
- The build includes GSAP, ScrollTrigger and ScrollSmoother in the homepage
  script, served locally with their license headers. ScrollTrigger ties both
  fades to the same scroll position. Desktop uses ScrollSmoother and ScrollTrigger
  for smoothing and snapping. On touch devices the browser handles momentum and
  section stops with CSS Scroll Snap. The illustrated sections use the small
  viewport height so hiding the address bar does not move the stops.
- `locales/*.json`: complete translated text. Missing/extra keys and empty values fail the build.
- `assets/` contains the brand vectors, film (`linares.mp4`), poster
  (`knight.jpg`), social preview (`knight-play.jpg`) and three WebP illustrations.
  The build and local preview
  share the public media list in `scripts/build.mjs`. Keep the film project
  and alternate cuts in the ignored `video/` folder at the repository root.
  Only the published film belongs in `marketing/assets/linares.mp4`.
- `site.json`: domain, Android beta group, Android/iPhone downloads, public GitHub repository URL,
  and public contact name/email. Unconfigured values are `null`.

Homepage platform buttons open the localized beta instructions, even while the
final download URLs are unset. Android has two steps:
join the Google Group, then opt into the Play test and install. iPhone has two
steps: install TestFlight, then accept the beta invitation and install Linares.
The first-step links open in another tab so users can return to the instructions.
Final download controls stay disabled with an availability explanation until
their real HTTPS URLs are supplied; missing links remain `null`, never empty
anchors or guessed store destinations. The optional `origin` enables canonical and language metadata once a
domain is selected. It must be a credential-free HTTPS origin. Stylesheet and
script URLs include a content hash to invalidate cached versions after changes.

The Android closed-beta tester group is `linareschess@googlegroups.com`, supplied
by the owner. `androidGroupUrl` points to `https://groups.google.com/g/linareschess`.
Use the email address in Play Console's Google Groups tester setting. Testers
must join the group and opt into the Play test with the same Google account.
The second step links to the configured Google Play listing. The iPhone page
uses the configured TestFlight invitation.

The GitHub mark sits below “Free and open source” on the download screen and links to
`https://github.com/ousia-labs/linares`, configured through `githubUrl`.
Setting that value to null renders an accessible, labelled non-link.
Set `contactName` and `contactEmail` together to add the public
contact to both legal pages. The confirmed contact is Robin Srimal /
`support@ousia-labs.com`.

The privacy and terms text describes the current test build and Cloudflare-hosted
website, including the confirmed operator/contact and support handling. Linares's
own source and this site use the root [MIT license](../LICENSE). ChessQ model
files retain their separate PolyForm Noncommercial terms. Free app usage does not imply free
access to an external conversation provider.

Policy references: [EU privacy information](https://commission.europa.eu/law/law-topic/data-protection/information-individuals_en),
[OpenAI privacy](https://openai.com/policies/privacy-policy/),
[GitHub privacy](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement),
[Cloudflare privacy](https://www.cloudflare.com/privacypolicy/),
and [GitHub licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository).
App behaviour was checked against `src-tauri/src/{auth,agent,store,recognition}.rs`.

The GitHub mark is from [Primer Octicons](https://github.com/primer/octicons/blob/main/icons/mark-github-16.svg).
Its MIT notice is retained in `assets/OCTICONS-LICENSE.txt` and included in the public output.

## Cloudflare publication

Upload only `dist/` to the Cloudflare Pages Direct Upload project `linares`,
production branch `main`. The Pages hostname is `linares-7mn.pages.dev`; the
registered custom domain is `linares.app`. Its proxied apex CNAME points to that
Pages hostname. No `www` hostname is configured. Keep credentials in Wrangler's
existing local login, never in the repository.

With Wrangler available and logged into the owner's Cloudflare account, run:

```sh
npm ci
npm run build
npm test
wrangler pages deploy dist --project-name linares --branch main
```

The first upload used Wrangler 4.152.0 and created deployment `beb55785` on
2026-12-08. Reuse this project for updates;
do not create a Worker or deploy the repository root. `_headers` supplies the
static security policy and prevents indexing of the Pages hostname. The confirmed
`site.json` origin supplies canonical links, alternate languages and a 42-page
sitemap. Builds without an origin block indexing; local previews always send
`X-Robots-Tag: noindex, nofollow`. Cloudflare email-obfuscation exemptions preserve
the contact links without JavaScript. No analytics, remote fonts, account flows
or product APIs are included in this site.

See [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)
and [custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/).
The domain and HTTPS certificate are active. The build generates 42 content pages
and a translated 404 page for each language.
