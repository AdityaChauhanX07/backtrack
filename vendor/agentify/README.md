From [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) at commit
`6d14439`, folder `skills/agentify-website/` (Apache-2.0). Its documentation and the tools this
project doesn't use are left out. The files kept here are unchanged.

- `runtime/` is the reference browser runtime. The build copies it into every site. It is based
  on the browser runtime from nsdeploy, also Apache-2.0: see `runtime/LICENSE.txt`.
- `scripts/build_network.mjs` compiles and validates the `.hocon` networks.
- `templates/` holds the files that script reads: the action bridge page and a sample network.

To update, copy the same files from a newer commit and change the hash above. Don't edit them here.
