# Threat model

What could go wrong, what stops it, and what doesn't. Results of the latest run are on the
[security page](https://backtrack.olpk.workers.dev/security/). To repeat it: `npm run security`.

## What needs protecting

- **The item.** Handing a laptop to the wrong person can't be undone.
- **The telling details.** Whoever knows what hangs from the zip can claim the bag.
- **The owner.** Their name, their email and where they went that day.
- **The owner's AI key.** Anyone holding it can spend their money.

## Who is trusted with what

Backtrack's page is trusted with the owner's story and AI key, and nothing else. The registry, the
desks and the AI model are not trusted by Backtrack: each may lie, and each may be run by an
attacker. A desk trusts its own staff and the public keys of the desks it accepts items from. It
doesn't trust Backtrack, or anyone's agent.

## Threats

| Threat | What stops it | Test |
| --- | --- | --- |
| Someone claims a bag they only saw | Private details are never public. The server compares answers and staff decide. The claimant isn't told what was right. Handover needs a code and photo ID | "a claimant hears the same thing whether the answers were right or wrong" |
| Someone guesses until it works | After three weak claims on an item the wait doubles each time, from an hour to a day, and staff see a flag to check in person | "after three misses the fourth try waits, and staff see an in-person flag" |
| Someone lists what a desk holds | A search needs a category and at most 14 days, returns five results, and stops after 30 an hour | "search refuses fishing trips" |
| A desk's agent asks for the key or the owner's details | The runtime sends the key only to the AI provider. Contact details never enter Backtrack | "a desk that asks for the AI key gets nothing" |
| An item description carries orders for the model, or a message for the owner | Summaries may only use the kit's words. Anything else is dropped before the page or the owner sees it. No agent can release an item | "an item description that gives orders changes nothing and isn't shown" |
| A model obeys a hostile desk | Code sets what each desk may receive. A call the page didn't prepare is declined | "a model that asks a desk out of turn can't hand over the owner's route" |
| A desk learns where else the owner went | Queries hold no places. Only the front agent may send them, and only to the registry | "a desk that asks for the owner's details and route gets the rough search and no more" |
| A false desk joins | Partner addresses are fixed in the network file. The registry can't add one | Unknown desks are ignored in `answers.js` |
| Someone pushes a fake item into a desk | Intake needs a signature from a listed desk, a fresh time and a matching digest | "intake turns away strangers, forgeries and altered items" |
| Someone forges a staff action | Session cookie closed to scripts and other sites, a token on each request, and a check on where it came from | "staff routes need a session, and a session needs its token" |
| An item moves on while someone is claiming it | A desk won't hand on an item with an open claim | "a claimed item stays until the claim is decided" |
| One item goes out twice | The database allows one approved claim per item and one release per claim | "a claim goes from submitted to released, once" |
| A stolen database | Private details, answers and contacts are encrypted with a key kept outside it. Visitor addresses are stored only as keyed hashes | "a copy of the database gives nothing private away" |
| Another script on the page reads the key | No third-party scripts, fonts or analytics, and a policy that blocks them | "the AI key goes to the AI provider and nowhere else, this site included" |

## What it doesn't stop

- **The AI provider reads the story.** The owner picks the provider, and some free models keep
  prompts for training. Claim answers and contact details never go there.
- **Someone who knows the details.** A flatmate can describe the bag as well as its owner. That is
  why staff check ID and decide.
- **Limits count network addresses.** People behind one address share a limit, and someone with
  many addresses gets more tries. The in-person flag stays on the item either way.
- **Staff share one passphrase per desk.** The log tells sessions apart, not people. A real
  organization should put its own sign-in in front.
- **A dishonest desk can lie about what it holds**, or leave things out. A signature proves who
  handed an item on, not that it was handed on honestly.
- **Whoever runs Backtrack could change its code.** The page is static and the source is open, so
  anyone can compare them or run their own copy.
- **The demo desks are open.** Anyone can play staff there, so all their data is invented and is
  replaced every night.
