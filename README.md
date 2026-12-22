![](https://img.shields.io/badge/Built%20with%20%E2%9D%A4%EF%B8%8F-at%20Technologiestiftung%20Berlin-blue)

<!-- ALL-CONTRIBUTORS-BADGE:START - Do not remove or modify this section -->

[![All Contributors](https://img.shields.io/badge/all_contributors-6-orange.svg?style=flat-square)](#contributors-)

<!-- ALL-CONTRIBUTORS-BADGE:END -->

# What is AzuKi?

Azuki is an AI-powered app that helps young people in Berlin find a suitable apprenticeship. After answering a few questions about their education, interests, strengths, previous work experience and expectations of their future jobs, a profile is created. Based on this profile, AzuKi suggests suitable apprenticeships and shows available vacancies nearby.

Azuki was built by [CityLAB Berlin](https://citylab-berlin.org/), a project of [Technologiestiftung Berlin](https://www.technologiestiftung-berlin.de/) in collaboration with [JOBLINGE](https://joblinge.de) Berlin. The project was funded by the [Civic Innovation Platform](https://www.civic-innovation.de) of the [Federal Ministry of Labour and Social Affairs](https://www.bmas.de/EN/Home/home.html).

**About this repository.** This is the fork that runs the public AzuKi instance. It is operated by JOBLINGE gAG Berlin (the party responsible for the service, see `/impressum` and `/datenschutz` in the app); fairtrainer and impactfork run it on their behalf on AWS. The original project lives at [technologiestiftung/azuki](https://github.com/technologiestiftung/azuki) and is tracked as `upstream`.

## How does it work?

Choosing a future career is hard: there are hundreds of possible apprenticeships, and
official databases are written for adults who already know what they are looking for.
AzuKi turns that decision into a short and friendly conversation. It asks users about who they
are and what their strengths are rather than which job title they want, and matches these answers against the
catalogue of recognised apprenticeships available in the wider region of Berlin.

- **A guided questionnaire.** Ten steps cover school education, preferred subjects,
  interests, strengths, work expectations, previous work experience, as well as work preferences and
  no-gos - no prior knowledge of any apprenticeship needed.
- **A personal strengths profile.** Answers are turned into an individual profile that is used for
  matching and shown back to the user.
- **Ranked matches.** Every apprenticeship is scored against the
  profile, and the best matches are presented with a plain-language explanation of why
  they fit.
- **Up-to-date vacancies.** Together with the matches AzuKi shows available job vacancies nearby.

## Data sources

AzuKi uses data from the [BERUFENET](https://web.arbeitsagentur.de/berufenet) information portal and the Federal Employment Agency’s [job search service](https://www.arbeitsagentur.de/jobsuche). This way information on apprenticeships and job vacancies can be found all in one place. The photos accompanying the job descriptions also come from BERUFENET. The typical tasks are AI summaries in simple language. The original text of each apprenticeship can be found via the link to BERUFENET.

Further sources: The data on the recommended school-leaving qualification is based on the Trainee Data System ([DAZUBI](https://www.bibb.de/dazubi)) of the Federal Institute for Vocational Education and Training. If this information is missing there, we use the data on BERUFENET. Using figures from the Federal Statistical Office ([Destatis](https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bildung-Forschung-Kultur/Schulen/Publikationen/_publikationen-innen-statistischer-bericht.html)), we calculate how many people are undertaking school-based apprenticeships in Berlin/Brandenburg. The location data comes from [OpenStreetMap](https://www.openstreetmap.org/copyright).

AzuKi is not a service provided by the Federal Employment Agency. The information may be out of date or incomplete. It is best to check important details such as salary or entry requirements on BERUFENET or directly with the employer.

AzuKi was developed by CityLAB Berlin as an open-source project. More information at: https://citylab-berlin.org/projekte/azuki

## Content Licensing

Texts and content available as [CC BY](https://creativecommons.org/licenses/by/3.0/de/).

Third-party data is excluded; see [NOTICE](NOTICE).

## Architecture

AzuKi is a single monorepo with three [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces):

- **`frontend/`** — Vite + React single-page app (Zustand for state). The questionnaire
  UI and results view. In development it proxies `/api` to the backend.
- **`backend/`** — [Hono.js](https://hono.dev/) API server (port `3001`). Hosts the
  matching pipeline and integrations, and validates requests with Zod.
- **`shared/`** — TypeScript types and constants shared by frontend and backend,
  imported as `@azuki/shared`.

The catalogue (about 530 apprenticeships) lives in `backend/src/data/`.

### Matching pipeline

```
POST /api/match (UserProfile)
  → preFilter:  score every occupation against the profile → top 60 candidates
  → AI re-rank: (needs an LLM, see below) → 5 to 20 matches with explanations
  → fallback:   (no LLM, daily budget used up, or rate limit hit) → top matches by score
```

The LLM is either Amazon Bedrock (`LLM_PROVIDER=bedrock`, used in production) or
[OpenRouter](https://openrouter.ai/) (default, needs `OPENROUTER_API_KEY`).

### Pages

| Path                                   | What                                               |
| -------------------------------------- | -------------------------------------------------- |
| `/`                                    | Landing page                                       |
| `/start` and following                 | Questionnaire, results, vacancies, profile         |
| `/impressum`, `/datenschutz`, `/about` | Legal notice, privacy policy, about                |
| `/stats`                               | Usage figures, behind the app password             |
| `/eval`, `/personas`                   | Internal tools, switched off in the AWS deployment |

### API

| Route                                                                                 | What                                                      |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `POST /api/match`                                                                     | Ranking for a profile                                     |
| `POST /api/profile/short-description`, `POST /api/occupations/:id/match-explanations` | LLM texts for profile and occupation                      |
| `GET /api/occupations/:id`, `GET /results/:id`                                        | Occupation data, server-rendered preview for shared links |
| `GET /api/shared-match`, `GET /api/shared-vacancies`                                  | Shared links                                              |
| `POST /api/vacancies`, `GET /api/vacancies/:refnr`                                    | Vacancies via the Arbeitsagentur Jobsuche API             |
| `POST /api/reverse-geocode`                                                           | Postcode for coordinates, via Nominatim                   |
| `GET /api/image-proxy`                                                                | Occupation photos from BERUFENET                          |
| `POST /api/contact`                                                                   | Contact form, forwarded to HubSpot                        |
| `POST /api/event`, `GET /api/stats`                                                   | Anonymous usage counters (write / read with password)     |
| `POST /api/unlock`                                                                    | Password check for `/stats`                               |
| `GET /api/health`                                                                     | Health check                                              |

All public routes are rate limited per client address; request bodies are capped at 256 KB.

### Anonymous usage figures

The app reports only the name of an event (for example `view_start` or `pdf_profile`,
full list in `shared/src/usageEvents.ts`) to `POST /api/event`. The server keeps one
counter per day and event in DynamoDB: no IP address, no identifier, no cookie.
Browsers that send "Do Not Track" or "Global Privacy Control" are not counted.
`/stats` shows the figures and offers a CSV download. Without `USAGE_EVENTS_TABLE`
(local development) nothing is counted.

## Prerequisites

- [Node.js](https://nodejs.org/) `v22.22.0` (see [`.nvmrc`](./.nvmrc) — run `nvm use`)
- npm (ships with Node)

## Installation

```bash
git clone https://github.com/impactfork/azuki.git
cd azuki
npm run install:all
```

`npm install` generates `shared/data/popularity-index.json` and `availability-by-state.json` from the BIBB xlsx (needs devDependencies).

## Environment variables

For local development the backend reads `.env` in the repository root. Copy
`.env.example`, which documents every variable. The ones you are most likely to need:

- `OPENROUTER_API_KEY`, or `LLM_PROVIDER=bedrock` with AWS credentials: enables AI
  ranking and explanations. Without an LLM the pipeline returns the top matches by score.
- `APP_PASSWORD`: protects `/api/stats` (and locally `/api/eval*`, `/api/personas*`).
  Ten wrong attempts from one address lock these routes for ten minutes.
- `HUBSPOT_MOCK_SUBMIT=true`: logs contact requests instead of sending them.

In the AWS deployment these values come from `sst.config.ts` and SST secrets, not from `.env`.

## Development

```bash
npm run dev            # run frontend + backend together
npm run dev:frontend   # Vite dev server only
npm run dev:backend    # backend only (tsx watch)
```

The frontend is served by Vite and proxies `/api` and `/results/<id>` to the backend on port `3001`.

Useful data scripts (regenerate the bundled occupation data):

```bash
npm run data:fetch-berufe                  # refresh the occupation catalogue
npm run data:generate-short-descriptions   # fill in missing short descriptions (needs an LLM)
npm run data:generate-task-bullets         # fill in missing task bullets (needs an LLM)
npm run data:build-dazubi                  # rebuild the DAZUBI-derived data (also runs on npm install)
```

The workflow `.github/workflows/refresh-berufe.yml` runs these every quarter and opens a
pull request with the result. With the repository variable `AWS_BEDROCK_ROLE_ARN` set it
uses Bedrock through GitHub OIDC, otherwise the secret `OPENROUTER_API_KEY`. The pull
request comes from a bot, so its pipeline run has to be approved once ("Approve and run")
before it can be merged.

### Build & format

```bash
npm run build      # build backend + frontend
npm run lint       # ESLint
npm run prettier   # format
```

## Deployment

This fork runs on AWS in `eu-central-1`, defined in [`sst.config.ts`](./sst.config.ts)
([SST](https://sst.dev/) v4):

- one CloudFront distribution: `/api` and `/results` go to a Lambda function, everything
  else to the static frontend
- DynamoDB tables for the daily LLM token budget, rate limits and usage counters
- Amazon Bedrock (EU inference profile) for the LLM calls

Deployment is manual, there is no automatic deployment from `main`:

```bash
npm run aws:deploy   # builds the frontend, then `sst deploy --stage production`
```

You need AWS credentials for the target account. Secrets are set once per stage:

```bash
npx sst secret set AppPassword <value> --stage production            # password for /stats
npx sst secret set OriginSecret <random value> --stage production    # shared secret between CloudFront and the Lambda
npx sst secret set HubspotFormsSubmitUrl <url> --stage production    # contact form target; empty = contact form returns an error
npx sst secret set AlertEmail <address> --stage production           # recipient of alarm and budget mails
```

`AppPassword` and `OriginSecret` are required; the Lambda refuses to start without them.
The internal tools `/eval` and `/personas` are switched off in this deployment
(`INTERNAL_TOOLS=off`); they need the Supabase database of the original project.

### Custom domain

`www.azuki-app.de` is the canonical name; `azuki-app.de` redirects to it. The
domain and its Route 53 zone live in the same AWS account. `sst.config.ts`
attaches both names and a certificate to CloudFront but does not manage the
zone's address records (`dns: false`), so a deploy never moves traffic.

Traffic follows two records in the zone:

| Record             | Points to                                                        |
| ------------------ | ---------------------------------------------------------------- |
| `www.azuki-app.de` | the router distribution (`distributionDomain` in the SST output) |
| `azuki-app.de`     | the redirect distribution SST creates for `redirects`            |

Both are set as alias records (type A and AAAA). To move the domain elsewhere,
point these two records at the new target; nothing in this repository has to
change first.

### Monitoring

`sst.config.ts` sets up mail alerts (to `AlertEmail`, via an SNS topic whose
subscription has to be confirmed once by mail):

- the backend Lambda fails, times out or is throttled
- a contact request did not reach HubSpot
- the daily LLM token budget is used up
- the LLM ranking fails repeatedly and falls back to the rule-based order
- the monthly Bedrock cost for the model passes 50 USD, or is forecast to pass 100 USD

Availability from outside is checked by an external uptime monitor on `/` and
`/api/health`; that monitor is not part of this repository.

The Vercel setup of the original project (`vercel.json`, `api/_handler.ts`,
`scripts/vercel-build.mjs`) is kept unchanged to stay close to upstream, but this fork
does not deploy to Vercel.

## Tests

```bash
npm run test:unit   # Vitest unit tests (run in CI)
npm run test:e2e    # Playwright end-to-end tests
npm run test:a11y   # Playwright + axe accessibility tests
```

The end-to-end tests are still the placeholders of the project template and are not
part of the CI pipeline.

## Contributing

Before you create a pull request, write an issue so we can discuss your changes.

## Contributors

Thanks goes to these wonderful people ([emoji key](https://allcontributors.org/docs/en/emoji-key)):

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/zainab-tariq"><img src="https://avatars.githubusercontent.com/u/15946816?v=4?s=64" width="64px;" alt="Zainab Tariq"/><br /><sub><b>Zainab Tariq</b></sub></a><br /><a href="https://github.com/technologiestiftung/azuki/commits?author=zainab-tariq" title="Code">💻</a> <a href="#a11y-zainab-tariq" title="Accessibility">♿️</a> <a href="https://github.com/technologiestiftung/azuki/pulls?q=is%3Apr+reviewed-by%3Azainab-tariq" title="Reviewed Pull Requests">👀</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/elona-m"><img src="https://avatars.githubusercontent.com/u/177862132?v=4?s=64" width="64px;" alt="Elona Müller"/><br /><sub><b>Elona Müller</b></sub></a><br /><a href="#design-elona-m" title="Design">🎨</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://annaeschenbacher.com"><img src="https://avatars.githubusercontent.com/u/56318362?v=4?s=64" width="64px;" alt="Anna Eschenbacher"/><br /><sub><b>Anna Eschenbacher</b></sub></a><br /><a href="https://github.com/technologiestiftung/azuki/commits?author=aeschi" title="Code">💻</a> <a href="https://github.com/technologiestiftung/azuki/pulls?q=is%3Apr+reviewed-by%3Aaeschi" title="Reviewed Pull Requests">👀</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/nlspnsgen"><img src="https://avatars.githubusercontent.com/u/12913491?v=4?s=64" width="64px;" alt="Niels Poensgen"/><br /><sub><b>Niels Poensgen</b></sub></a><br /><a href="https://github.com/technologiestiftung/azuki/commits?author=nlspnsgen" title="Code">💻</a> <a href="#infra-nlspnsgen" title="Infrastructure (Hosting, Build-Tools, etc)">🚇</a> <a href="https://github.com/technologiestiftung/azuki/pulls?q=is%3Apr+reviewed-by%3Anlspnsgen" title="Reviewed Pull Requests">👀</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/niclasstengeltsberlin"><img src="https://avatars.githubusercontent.com/u/224381257?v=4?s=64" width="64px;" alt="Niclas Stengel"/><br /><sub><b>Niclas Stengel</b></sub></a><br /><a href="#design-niclasstengeltsberlin" title="Design">🎨</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/myrigal"><img src="https://avatars.githubusercontent.com/u/124904583?v=4?s=64" width="64px;" alt="Myrian Rigal"/><br /><sub><b>Myrian Rigal</b></sub></a><br /><a href="#ideas-myrigal" title="Ideas, Planning, & Feedback">🤔</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

This project follows the [all-contributors](https://github.com/all-contributors/all-contributors) specification. Contributions of any kind welcome!

## Credits

<table>
  <tr>
    <td>
      Made by <a href="https://citylab-berlin.org/de/start/">
        <br />
        <br />
        <img width="200" src="https://logos.citylab-berlin.org/logo-citylab-color.svg" alt="Link to the CityLAB Berlin website" />
      </a>
    </td>
    <td>
      A project by <a href="https://www.technologiestiftung-berlin.de/">
        <br />
        <br />
        <img width="150" src="https://logos.citylab-berlin.org/logo-technologiestiftung-berlin-de.svg" alt="Link to the Technologiestiftung Berlin website" />
      </a>
    </td>
    <td>
      Supported by <a href="https://www.berlin.de/rbmskzl/">
        <br />
        <br />
        <img width="80" src="https://logos.citylab-berlin.org/logo-berlin-senatskanzelei-de.svg" alt="Link to the Senate Chancellery of Berlin"/>
      </a>
    </td>
  </tr>
</table>
