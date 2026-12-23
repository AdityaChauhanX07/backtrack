# Run your own lost-property desk

You end up with a public page, a page for staff and an agent that other sites can ask, all on
your own address. It runs on Cloudflare's free plan.

You need Node 22.18 or newer and a Cloudflare account.

## 1. Describe your desk

Copy `desks/library.json` to `desks/<your id>.json` and change it. The settings that need some
thought:

| Setting | What it does |
| --- | --- |
| `heading`, `tagline` | The first words on your page, such as `"Left it on the bus?"` |
| `short_name` | What fits on a sign or a phone's top bar |
| `network` | Your agent's name, and the last part of its address. Don't change it later. |
| `covers` | The places you look after, for people to read |
| `matches` | Words in a place name that mean it's yours, such as `"library"` |
| `areas` | Where staff can say an item was found |
| `holding_days`, `after_holding` | How long you keep things, and what happens then |
| `transfers_to` | The id of the desk that takes your items afterwards, or `null` |
| `accepts_from` | The ids of the desks allowed to hand items to you |
| `pickup` | Weekdays (Sunday is 0) and times when people can collect |
| `claim_prefix` | Two letters that start your claim references |
| `theme` | Your colour. White text sits on it, so pick a dark one. |
| `demo` | `false` for a real desk |

With `demo` set to `false`, the desk starts empty and staff sign in with a passphrase.

Add your id to `DESKS` in `scripts/targets.mjs`, and a local port next to the others. Add
`desks/<your id>.seed.json` if you want sample items while you try it out.

## 2. Try it

```shell
npm run dev
```

## 3. Put it online

Put your own addresses in `deploy.json`. The part before the first dot becomes the worker's
name.

```shell
npx wrangler login
```

```shell
npm run deploy -- <your id>
```

The first deploy creates the database, a signing key and the secret that encrypts private
details. They exist only in your Cloudflare account. If the secret is lost, so are the private
details it protects.

To deploy from GitHub instead, save a Cloudflare API token as the repository secret
`CLOUDFLARE_API_TOKEN`. It needs to edit Workers scripts and D1. Then run the Deploy workflow
from the Actions tab.

For a real desk, set the staff passphrase. Use a long one:

```shell
npx wrangler secret put STAFF_PASSPHRASE -c dist/live/<your id>/wrangler.json
```

## 4. Check it

```shell
npm run check-desk -- https://<your address>/
```

To check that private details stay private, log an item with an unlikely phrase in them, then
add `--canary "<the phrase>"`.

## 5. Get listed

Send a pull request that adds your settings file. Once it's merged, the registry lists you and
Backtrack can ask you.

## What the desk stores

- Private details, claim answers and contact details are encrypted before they reach the
  database.
- Personal details are deleted 30 days after an item is collected.
- Visitors' network addresses are never stored. Rate limits use a keyed hash of them.
- Staff actions are kept in an audit log.
