import { deskActions } from "./js/actions.js";
import { deskForms, dialogSurface } from "./js/forms.js";

export function registerActions(actions) {
  const { reads, writes } = deskActions(deskForms(dialogSurface()));
  for (const action of [...reads, ...writes]) actions.register(action);
}
