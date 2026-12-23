# Open Lost Property Kit, version 0.1

OLPK is a small profile for lost-property desks on the open agentic web. It lets any
assistant ask any desk "has something like this been handed in?", follow an item when one
desk hands it to another, and start a claim, without the desk giving away the details that
prove who owns it.

It adds conventions on top of an ordinary agent site. A desk is still one organization, on
its own site, with its own data and its own staff. Nothing here needs a central platform.

The words **must**, **should** and **may** are used as in RFC 2119.

## Who takes part

| Role | What it does |
| --- | --- |
| Desk | Holds found items. Answers searches, takes claims, hands items to other desks. |
| Registry | Lists desks and the places they cover. Holds no items. |
| Owner's assistant | Asks registries and desks on behalf of someone who lost something. |

## What a desk publishes

1. An agent site: a manifest, a network file and an action bridge, as the challenge's
   specification describes. The network URL is the desk's identity in every record.
2. A profile at `/.well-known/olpk-desk.json`, readable from any origin
   ([schema](schemas/desk-profile.schema.json)). It gives the desk's name, how long it keeps
   items, where they go afterwards, its search address and its public signing keys.

## Searching

A search query ([schema](schemas/search-query.schema.json)) says what kind of thing was
lost, its colour family, and when. It **must not** say who lost it or where else they went.

```json
{
  "olpk": "0.1",
  "category": "bag",
  "kind": "backpack",
  "colour_family": ["blue"],
  "lost_from": "2026-12-14T09:00",
  "lost_to": "2026-12-14T18:00"
}
```

Times are wall-clock times where the desk is. Categories, kinds and colour families are
listed in [`vocab.js`](vocab.js), with the everyday words that map to them.

There are two ways to ask, with the same answer:

- **Assistant to assistant.** Call the desk's network. Pass the query as private context
  named `search_query`. The desk's `search_found` action answers in private context named
  `results_<desk>`, so several desks can answer one message without overwriting each other.
- **Plain HTTP.** `GET` the profile's `search` address with the query's fields as URL
  parameters, and `colour_family` joined by commas.

The answer ([schema](schemas/desk-results.schema.json)) holds at most five candidates:

```json
{
  "desk": "https://library.example/hartwell_library_desk",
  "candidates": [
    {
      "item_ref": "itm-7PKB0877FC",
      "match": "possible",
      "summary": "Navy backpack, medium, found Mon 14 Dec, afternoon",
      "status": "moved",
      "moved_to": {
        "name": "Hartwell Campus Security",
        "network": "https://security.example/hartwell_security_desk"
      },
      "custody_ref": "cus-51E1FE6227",
      "custody": {}
    }
  ]
}
```

`match` is always `possible`. Only staff can say more. When `status` is `moved`, the
assistant **should** ask the desk in `moved_to` next, if its owner agrees.

## What a desk may say

These rules are the point of the kit. A desk **must** follow all of them.

1. **Rough answers only.** A candidate has the fields in the schema and no others. Its
   summary is made of colour, kind, size, day and part of day, and no other words
   ([`disclosure.js`](disclosure.js) checks this). An assistant **should** drop a summary
   that breaks the rule, because it could be a message aimed at the owner.
2. **No fishing.** A search needs a category and a window of 14 days or less. The desk
   limits how often one visitor can search.
3. **Private details stay private.** Brand, marks, contents and serial numbers never appear
   in a search, a chat, a network file or anything a model reads.
4. **Questions, not hints.** A claim question names the kind of detail and never its value:
   "What colour is it on the inside?", not "Is the lining red?"
5. **No feedback to claimants.** The claimant hears "submitted" whether the answers were
   right or wrong. Only staff see how well they matched.
6. **People decide.** Nothing is released without a staff member's approval and an ID check.
7. **Personal details go to one desk.** The claimant types them in that desk's own window,
   on its own address. They never pass through the owner's assistant.

## Claims

The desk offers four actions to other sites' assistants. Each one that changes something
opens the desk's own window.

| Action | Reads `claim_context` | Writes `claim_receipt` |
| --- | --- | --- |
| `start_claim` | `item_ref` | `desk`, `item_ref`, `claim_ref`, `state`, `summary` |
| `claim_status` | `claim_ref` | `desk`, `claim_ref`, `state` |
| `book_pickup` | `claim_ref`, `when` | `desk`, `claim_ref`, `state`, `slot`, `code`, `address` |
| `report_lost` | `report`, a search query | `desk`, `report_ref`, `expires_on` |

```
submitted -> under_review -> approved -> pickup_booked -> released
                  |-> rejected
                  |-> more_evidence -> submitted   (once)
```

A claim that nobody finishes becomes `expired`. The desk chooses how long that takes.

A claim reference works like a password: whoever has it can see the claim's state and book
its pickup. An assistant **must** send it only to the desk that issued it, and **must not**
show it to a model. A desk **must** make references that can't be guessed.

## Moving an item

When a desk hands an item on, its server sends the item to the next desk's server, with a
custody record ([schema](schemas/custody-record.schema.json)) signed by the sender:

- The signature is Ed25519 over the record without its `signature` field, as JSON with the
  keys sorted and no spaces. [`custody.js`](custody.js) builds and checks this form.
- `item_digest` is a salted SHA-256 of the item's full details. The two desks can prove the
  item is the one that was sent. Nobody else learns anything from it.
- The receiving desk **must** accept items only from desks it has listed, and only with a
  signature that matches a key in the sender's profile.

A desk **must not** hand on an item while a claim on it is open.

The sending desk keeps a marker, so a search there still finds the item and says where it
went. Anyone can check the record against the sender's profile.

## Registries

A registry publishes `desks.json` ([schema](schemas/registry.schema.json)), readable from
any origin, and may offer a `find_desks` action. That action reads private context named
`journey_places` and answers in `desk_map`. An assistant **should** send places to a
registry and to nobody else.

Being listed is not a promise that a desk is honest. An assistant **should** keep its own
list of the desks it is willing to contact, and ask its owner before each one.

## Checking a desk

```shell
node desk-checker/check.mjs https://desk.example/
```

The checker looks at a desk from outside and reports each rule it can see from there. Rules
5 to 7 need a person or a test account, so the checker leaves them out.

## Versions

Every record that starts an exchange carries `"olpk": "0.1"`. A desk that gets a version it
doesn't know **should** refuse with a plain sentence. New optional fields raise the second
number. Anything that breaks an existing reader raises the first.
