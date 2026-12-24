# Backtrack

[![Live sites](https://github.com/AdityaChauhanX07/backtrack/actions/workflows/check-live.yml/badge.svg)](https://github.com/AdityaChauhanX07/backtrack/actions/workflows/check-live.yml)

Lose a backpack somewhere between two buses, a library and a café, and you have three
lost-property desks to call. Then you find out the library passed it to a fourth on Thursday.

Backtrack takes the story once. It works out which desks cover your day, asks the ones you allow,
follows the item if a desk has handed it on, and helps you claim it. Every desk is a separate
organization on its own origin, with its own agent, data and staff. There is no platform in the
middle.

**[Watch the demo video](https://youtu.be/Xqit7vmaxt4)** (1 min 46 s), or try it at
[backtrack.olpk.workers.dev](https://backtrack.olpk.workers.dev/). The guided demo needs no key.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/backtrack-night.png">
  <img src="docs/images/backtrack-day.png" alt="A map of the owner's day. Transit and the café don't have the backpack. The library passed it on to Campus Security, and its signature has been checked.">
</picture>

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com). The
organizations, items and people in the demo are invented.

## How it works

```mermaid
flowchart LR
  owner([Owner]) --> B[Backtrack]
  B -- places --> R[Registry]
  B -- rough search --> T[Transit desk]
  B -- rough search --> L[Library desk]
  B -- rough search --> C[Café desk]
  L -. "item and signed record" .-> S[Campus security]
  B -- rough search --> S
  owner -- "claim answers, in the desk's own window" --> S
```

1. The registry says which desk covers each place. It hears the places and nothing about the item.
2. Each desk is told the kind of thing, its colour and the time, but not the route. It answers with
   rough matches, such as "Navy backpack, medium, found Mon 14 Dec, afternoon".
3. A desk that passes an item on signs a record of it. Backtrack checks the signature against the
   key on that desk's own site, then asks the next desk.
4. To claim it, the owner answers the desk's questions in the desk's own window. The desk's server
   compares the answers with its private notes, and a person decides. Backtrack gets a claim
   reference, and no model sees the answers.

Dates, routes, matching, signatures and permissions are ordinary code. The model reads the story
and words the replies, so a small free one is enough.

[Architecture](docs/architecture.md) · [Threat model](docs/threat-model.md) ·
[Open Lost Property Kit spec](olpk-spec/SPEC.md)

## Live sites

| Site | Role |
| --- | --- |
| [Backtrack](https://backtrack.olpk.workers.dev/) | The owner's side |
| [Open Lost Property Registry](https://olpk-registry.olpk.workers.dev/) | Which desk covers which place |
| [Riverton Transit Lost Property](https://riverton-transit.olpk.workers.dev/) | Buses, trams and Central Station |
| [Hartwell Library Front Desk](https://hartwell-library.olpk.workers.dev/) | Keeps things 3 days, then hands them on |
| [Juniper Café](https://juniper-cafe.olpk.workers.dev/) | Keeps things 7 days, then hands them on |
| [Hartwell Campus Security](https://hartwell-security.olpk.workers.dev/) | Takes in what the library and the café hand on |
| [Riverton Airport Lost Property](https://riverton-airport.olpk.workers.dev/) | The terminal and its car park |

## Run it locally

You need Node 22.18 or newer.

```shell
npm install
npm run dev
```

Open http://127.0.0.1:8100/, tap the backpack and press **Retrace my day**. All seven sites run on
this machine, each on its own port, with SQLite in place of the hosted database.

The five sample things run on a script that stands in for the model. To tell your own story, open
**Assistant** and choose **Use your own AI key**. A free
[Google AI Studio](https://aistudio.google.com/apikey) key works, as does one from any other
provider in the panel. The key stays in your browser and goes only to that provider.

## Layout

| Path | Contents |
| --- | --- |
| `backtrack/` | The owner's site: the page, its agents and their tools |
| `registry/` | The registry's site and agent |
| `desk-kit/` | A complete desk: public page, staff page, agent, server and database schema |
| `desks/` | One settings file per desk, and sample items |
| `olpk-spec/` | The spec, its JSON Schemas and the code both sides share |
| `desk-checker/` | Tests any desk against the spec, from outside |
| `shared/` | The map, drawings, type and page styles every site uses |
| `demo/`, `demo-llm/` | The sample stories, and the script that plays the model in them |
| `bench/` | Sixty lost-item stories, and what models made of them |
| `examples/` | A site from outside the project that asks a desk |
| `scripts/` | Build, dev server, deploy and live checks |
| `vendor/agentify/` | The parts of the challenge's reference runtime we use, unmodified |

There is no framework and no bundler. The sites are plain ES modules, and the build fills in
addresses, compiles each agent network and writes the security headers.

## Tests

```shell
npm test
npm run typecheck
npx playwright install chromium
npm run test:e2e
```

`test:e2e` plays the story in a browser, from the first message to the desk handing the bag over.
It then plays it again with one desk running an attacker's code and a model that obeys every order
it reads.

| Command | What it does |
| --- | --- |
| `npm run security` | Runs the attacks and the desk server's tests, and records the results for the [security page](https://backtrack.olpk.workers.dev/security/) |
| `npm run bench` | Scores the sixty stories against the desks' server code, for the [benchmark page](https://backtrack.olpk.workers.dev/benchmark/) |
| `npm run bench:read` | Has a real model read the stories. Needs `MODEL_KEY` |
| `npm run check-desk -- <url>` | Tests one desk against the spec |
| `npm run check-live` | Plays the story on the published sites. GitHub runs it twice a day in three browser engines |

`security` also runs the challenge's own conformance check when `AGENTIC_WEB` points to a clone of
[agentic-web](https://github.com/cognizant-ai-labs/agentic-web).

### Benchmark

Of the sixty stories, 55 end with the item at a desk and 16 of those items have been moved since.

| Stories read by | Found | Moved items found | Without following the move |
| --- | --- | --- | --- |
| Perfect reading | 55 of 55 | 16 of 16 | 2 of 16 |
| `gemini-3.5-flash-lite` | 54 of 55 | 15 of 16 | 2 of 16 |
| `gemma-4-26b-a4b-it` | 54 of 55 | 15 of 16 | 2 of 16 |

We wrote the stories and the matching code ourselves, so real losses will be messier than these.

## Deploy

The network runs on Cloudflare's free plan: seven sites and the demo script as Workers, and one D1
database per desk.

1. Put your addresses in `deploy.json`, as `https://<worker name>.<your subdomain>.workers.dev`.
2. Sign in with `npx wrangler login`.
3. Run `npm run deploy`, or `npm run deploy -- library cafe` for some of the sites.

The first deploy creates each desk's database, signing key and encryption secret. They stay in your
Cloudflare account. The **Deploy** workflow does the same from GitHub, with an API token saved as
the `CLOUDFLARE_API_TOKEN` secret.

## Build on it

- [Run your own desk](docs/run-a-desk.md). A library, a café or a bus company can join with one
  settings file.
- [Ask a desk from your own site](docs/call-a-desk.md). It takes no key and no sign-up, and
  `examples/ask-a-desk/` is a small site that does it.
- Write a desk from scratch. Follow the [spec](olpk-spec/SPEC.md), then point `check-desk` at it.

## Limits

- Matching is by kind, colour and day. A desk that logs a teal bag as green won't match a search
  for blue.
- Backtrack contacts only the desks named in its network file. A new desk joins with a pull
  request, not by itself.
- The runtime allows four partner calls per message, so a long day can need a second search.
- A search makes up to 14 model requests, and a free Google key allows 15 a minute. Wait a minute
  between steps. A free OpenRouter key allows 50 a day, which is about one full trip.
- The page's security policy blocks AI providers that aren't in the settings panel.
- Interface and place names are in English. Stories can be told in other languages. We have tried
  Hindi and Spanish.

## Licence

Apache 2.0. `vendor/agentify/` comes from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), under the same
licence. The Sofia Sans fonts are under the [SIL Open Font License](shared/fonts/LICENSE).
