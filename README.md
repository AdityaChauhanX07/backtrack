# Backtrack

Lose a backpack somewhere between two buses, a library and a café, and you have four
lost-property desks to call. Then you find out the library passed it to someone else on
Thursday.

Backtrack turns that into one story. You say what you lost and where you went. It works out
which desks cover your day, asks each one you allow, follows the item when a desk has handed
it on, and helps you claim it. Each desk is a separate organization, on its own site, with its
own agent, data and staff. No platform sits in the middle.

**Try it: [backtrack.olpk.workers.dev](https://backtrack.olpk.workers.dev/)**. The guided demo
needs no key.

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
  L -. "item handed on, signed" .-> S[Campus security]
  B -- rough search --> S
  owner -- "claim answers, in the desk's own window" --> S
```

- **One story in, your day on a map.** The page retraces your steps, shows who looks after each
  stop, and what they said. If the library moved your bag, you watch where it went.
- **Desks vouch for each other.** The library signs a record when it hands an item on.
  Backtrack checks the signature against the key on the library's own site.
- **Proof stays private.** You answer "what hangs from the zip?" in the desk's own window. The
  desk's server compares your answer with its notes, and a person decides. Backtrack gets a
  claim reference, and no AI model sees the answer.
- **Everyone hears only their part.** The registry learns the places, not the item. Desks learn
  the item, not the route. The page lists every message that left it, word for word.

Dates, routes, matching, signatures and permissions are ordinary code. The AI model reads your
story and words the replies, so a small free one is enough. More in
[docs/architecture.md](docs/architecture.md) and the [threat model](docs/threat-model.md).

## The live sites

| Site | What it does |
| --- | --- |
| [Backtrack](https://backtrack.olpk.workers.dev/) | Where an owner tells their story |
| [Open Lost Property Registry](https://olpk-registry.olpk.workers.dev/) | Says which desk covers a place |
| [Riverton Transit Lost Property](https://riverton-transit.olpk.workers.dev/) | Buses, trams and Central Station |
| [Hartwell Library Front Desk](https://hartwell-library.olpk.workers.dev/) | Keeps things 3 days, then hands them on |
| [Juniper Café](https://juniper-cafe.olpk.workers.dev/) | Keeps things 7 days, then hands them on |
| [Hartwell Campus Security](https://hartwell-security.olpk.workers.dev/) | Takes in what the library and the café hand on |
| [Riverton Airport Lost Property](https://riverton-airport.olpk.workers.dev/) | The terminal and its car park |

How it holds up: the [security tests](https://backtrack.olpk.workers.dev/security/) and the
[benchmark](https://backtrack.olpk.workers.dev/benchmark/).

## Try it on your machine

You need Node 22.18 or newer.

```shell
npm install
npm run dev
```

Open http://127.0.0.1:8100/, tap the backpack and press **Retrace my day**. The five sample
things need no key: they run on a script that stands in for the model, and the page says so. To
tell your own story, open the **Assistant** and choose **Use your own AI key**. A free
[Google AI Studio](https://aistudio.google.com/apikey) key works, and so does one from any other
provider in the panel.

## Seven sites, one repository

| Folder | What it is |
| --- | --- |
| `backtrack/` | The owner's site: the map, the agents and their tools |
| `registry/` | The list of desks and the places they cover |
| `desk-kit/` | A complete lost-property desk: public page, staff shelves, agent and server |
| `desks/` | The five demo desks, each one settings file for the kit |
| `olpk-spec/` | The [Open Lost Property Kit spec](olpk-spec/SPEC.md), its JSON Schemas and shared code |
| `desk-checker/` | Tests any desk against the spec, from outside |
| `examples/` | A site from outside the project that asks a desk |
| `bench/` | Sixty lost-item stories, and what Backtrack made of them |
| `demo/`, `demo-llm/` | The sample stories, and the script that plays the model in them |
| `shared/` | The type, the map of the city and the drawings every site uses |
| `vendor/agentify/` | The challenge's reference runtime, unchanged |

## Run your own desk

Any library, café or bus company can run a desk on Cloudflare's free plan. Copy a settings
file, change the words, deploy, and ask to be listed: [docs/run-a-desk.md](docs/run-a-desk.md).

Not using the kit? Follow the [spec](olpk-spec/SPEC.md) and check yourself:

```shell
npm run check-desk -- https://your-desk.example/
```

## Ask a desk from your own site

Any site or assistant can search a desk, with no key and no sign-up.
[docs/call-a-desk.md](docs/call-a-desk.md) shows how, and `examples/ask-a-desk/` is a small working
site that does it.

## Tests

```shell
npm test
npm run test:e2e
npm run security
```

`test:e2e` plays the whole story in a browser, from the first message to the desk handing the
bag over. It then plays it again with one desk running an attacker's code and a model that
obeys every order it reads. `security` runs the attacks and the desk server's tests, and records
the results for the site's security page.

`npm run check-live` plays the same story on the published sites. GitHub runs it twice a day.

## Benchmark

`bench/scenarios.js` holds sixty invented losses: plain ones, items a desk has since handed on,
messy stories, and things nobody handed in. This plays them against the desks' server code and
writes the numbers for the site's benchmark page:

```shell
npm run bench
```

A real model reads the stories in a separate step, because free keys run out quickly.
Its answers are kept in `bench/readings/`, so scoring them again costs nothing. This reads up
to 40 more, with a key from any provider the settings panel knows:

```shell
MODEL_KEY=... npm run bench:read -- --cap 40
```

## Limits

- Matching is by kind, colour and day. A desk that logs a teal bag as green won't match a
  search for blue.
- Backtrack contacts only the desks named in its network file. A new desk joins with a pull
  request, not by itself.
- The runtime allows four partner calls per message, so a long day can need a second search.
- The default model is `gemini-3.5-flash-lite`. A free Google key allows it 15 requests a minute,
  and a search takes 14, so wait a minute after each step.
- A free OpenRouter key allows 50 requests a day, and going from story to pickup takes about 40.
- Only the AI providers in the settings panel work. The page's security policy blocks others.
- Interface and place names are in English. Stories can be told in other languages: we tried one
  each in Hindi and Spanish.

## Licence

Apache 2.0. `vendor/agentify/` comes from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), under the
same licence. The Sofia Sans fonts are under the SIL Open Font License.
