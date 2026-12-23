# Ask a desk from your own site

Every desk answers searches from any site. There are two ways in, and both give the same rough
matches. The addresses here are the live demo desks, so you can try them as they are.

## From code

A desk's profile says where to search and how long it keeps things. Both addresses can be read
from any origin, with no key.

```js
const desk = "https://riverton-transit.olpk.workers.dev";
const { search } = await (await fetch(`${desk}/.well-known/olpk-desk.json`)).json();

const query = new URLSearchParams({
  category: "umbrella",
  colour_family: "blue",
  lost_from: "2026-12-14T00:00",
  lost_to: "2026-12-14T23:59",
});
const { candidates, error } = await (await fetch(`${search}?${query}`)).json();
```

The demo's dates move forward every week, so use last Monday's date to find something. A search
needs a category and at most 14 days. A refusal comes back as `error`, a sentence you can show.

If a candidate's `status` is `moved`, ask the desk in `moved_to` next. Its `custody` record is
signed: [`verifyRecord`](../olpk-spec/custody.js) checks it against the `keys` in the profile of
the desk that sent the item.

## From an agent

[`examples/ask-a-desk`](../examples/ask-a-desk) is a whole site that does this: a hostel's helper
that asks the transit desk about things its guests left on the bus. It uses none of Backtrack's
code, and the desk has never heard of it.

```shell
npm run example
```

Open http://127.0.0.1:8130/ and add a model key in its settings. Four things make it work:

1. **The desk's network address is one of the agent's tools.** The visitor gets a consent card
   before anything is sent.

   ```
   "tools": ["website_describe_loss", "https://riverton-transit.olpk.workers.dev/riverton_transit_desk"]
   ```

2. **The site's own action builds the search.** `describe_loss` in
   [`site-actions.js`](../examples/ask-a-desk/site-actions.js) turns "blue umbrella, Monday" into
   a `search_query` and hands it over as private context. The model never copies out a date.

3. **The agent may pass on that field and no other.** The results come back the same way.

   ```
   "allow": {
       "to_downstream": { "sly_data": ["search_query"] },
       "from_downstream": { "sly_data": ["results_transit"] }
   }
   ```

4. **The manifest allows the desk's origin**, and nobody else's, in `allowed_peers`. If your pages
   have a Content-Security-Policy, add the desk to `connect-src` and `frame-src` too.

## Claims

Searching is open to everyone. Claims, reports and pickups are not: a desk opens those windows
only for the sites it lists. Until a desk lists yours, send people to the `page` in its profile,
where they can claim for themselves.
