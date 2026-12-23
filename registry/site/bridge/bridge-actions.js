// What other sites' assistants can call here. The list is public, so any site may ask.

import { findDesks } from "../js/find-desks.js";

export function registerActions(actions) {
  actions.register({ ...findDesks, availability: "bridge", callerOrigins: ["*"] });
}
