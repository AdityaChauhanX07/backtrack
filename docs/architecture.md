# How Backtrack is built

Seven sites on seven origins. Backtrack and the registry are static files. Each desk adds a small
server and its own database. Everything between them happens in the owner's browser, after the
owner agrees, except one step: an item moving from desk to desk.

```mermaid
flowchart TB
  subgraph browser["Owner's browser"]
    page["Backtrack page"]
    runtime["Reference runtime: Backtrack's agents,<br/>and each partner's agent once allowed"]
    frame["Hidden frame on the desk's origin: reads"]
    window["The desk's own window: claims, reports, pickups"]
  end
  router["AI provider the owner picked,<br/>or the demo script"]
  registry["Registry: static files"]
  library["Library desk: server and database"]
  security["Campus security: server and database"]
  page <--> runtime
  runtime -- "prompts, with the owner's key" --> router
  runtime -- "network file" --> registry
  runtime --> frame --> library
  runtime --> window --> security
  library -- "item and signed record" --> security
```

## One message, end to end

"Search these desks" goes like this:

1. The front agent hands over to `finder`, which calls the page's `plan_search` action. Code picks
   the desks from the registry's answer and each desk's holding time, and builds one rough query.
2. For each desk, the runtime shows a consent card. After a yes, it loads that desk's network file
   and runs the desk's agent in this browser, on the owner's model.
3. The desk's agent calls `search_found`. It runs in a hidden frame on the desk's origin and asks
   the desk's server.
4. The matches return as private context, a side channel the model doesn't see, and the page
   draws them. The model gets only the rough descriptions, to put into words.
5. If the library says it moved the item, `finder` asks the next desk. The page checks the
   signature on the custody record against the key on the library's site.

## Who decides what

| Decision | Made by |
| --- | --- |
| What was lost, when and where, from a story | AI model, checked by `save_case` |
| Which desk covers a place | The registry's list |
| Which desks to ask, and in what order | `plan.js` |
| What a desk is told | `plan.js`; the owner sees it on the consent card |
| Whether an item matches | The desk's server |
| How well claim answers fit | The desk's server |
| Whether the claimant gets the item | A person at the desk |

## Private context

References, dates and results travel between sites as named `sly_data` fields, beside the text the
models read. Each agent lists the fields it may pass on:

| Field | From | To | Holds |
| --- | --- | --- | --- |
| `journey_places` | Backtrack | Registry | The places, and nothing about the item |
| `desk_map` | Registry | Backtrack | Which desk covers each place, and how long it keeps things |
| `search_query` | Backtrack | Desks | Kind, colour family, day and hours |
| `results_<desk>` | Each desk | Backtrack | Rough matches and custody records |
| `claim_context` | Backtrack | One desk | An item or claim reference |
| `claim_receipt` | One desk | Backtrack | The claim's state, the pickup time and code |

The network file grants fields to agents, not to desks. So before each call the page also checks
that this desk is the one the step was prepared for, and declines the call if it isn't.

## The desk server

`desk-kit/server/` is a Cloudflare Worker over one D1 database, with no framework.

| Table | Holds |
| --- | --- |
| `items` | Public words in plain columns, private details encrypted in one |
| `custody` | Signed records of items sent and received |
| `claims` | State, evidence, and the claimant's answers and contact, encrypted |
| `reports` | Lost reports: a rough description, and contact, encrypted |
| `pickups` | Slot and a hash of the pickup code |
| `limits` | Counters and cooldowns, by a keyed hash of the visitor's address |
| `audit` | Every staff action and every item received |

The search query names its columns and leaves the encrypted one out. The first request of each day
closes claims that have waited two weeks for a step, and deletes the answers and contact details
of claims that ended 30 days ago. On a demo desk it puts the sample data back instead.

## Limits that shaped it

- The runtime allows four partner calls per message, one per partner. So each step is its own
  message, a search asks three desks at first, and the fourth call is kept for following an item.
- A free Google key allows 15 requests a minute and a free OpenRouter key 50 a day. A search that
  follows a move takes 14, and the whole trip from story to pickup takes 40. So instructions are
  short, code does the deciding, and a small model is enough.
- Partner addresses are part of the published network file. The build writes them there from
  `desks/`, so a new desk means a rebuild, and no unknown desk can add itself.

## Builds

`scripts/build.mjs` writes each site to `dist/<target>/<site>`: pages with their addresses filled
in, the runtime unchanged, the compiled network, the manifest and the security headers. `local`
uses ports on this machine and `live` uses `deploy.json`. `npm run dev` serves the same files with
the same headers, with SQLite in place of D1.
