// What other sites' assistants can do here. Reads are open to every site, because they
// return no more than the public search form does. Forms open only for the sites this
// desk lists, in this desk's own window.

import { deskActions } from "../js/actions.js";
import { DESK } from "../js/desk.js";
import { deskForms, windowSurface } from "../js/forms.js";

export function registerActions(actions) {
  const { reads, writes } = deskActions(deskForms(windowSurface()));
  for (const action of reads) actions.register({ ...action, availability: "bridge", callerOrigins: ["*"] });
  for (const action of writes) {
    actions.register({ ...action, availability: "bridge", callerOrigins: DESK.callers, confirmsInWindow: true });
  }
}
