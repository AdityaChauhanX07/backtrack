// Mounts the reference runtime's chat in the page's slots.
export async function startAssistant({ greeting, status }) {
  const base = new URL("../", import.meta.url).href;
  try {
    const { boot } = await import("../runtime/index.js");
    const { engine, trace } = await boot("#agent-app", {
      originUrl: base,
      sandboxWorkerUrl: `${base}runtime/sandbox-worker.js`,
    });
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = greeting;
    const input = document.querySelector("#ns-input");
    input.setAttribute("aria-label", "Message");
    const messages = document.querySelector("#ns-msgs");
    messages.setAttribute("aria-live", "polite");
    messages.tabIndex = 0;
    return { engine, trace, say };
  } catch (error) {
    console.error(error);
    if (status) status.textContent = "The assistant couldn't load. Everything else on this page still works.";
    return null;
  }
}

// Sends a message the way the visitor would, so a button and typed words take one path.
function say(text) {
  const input = document.querySelector("#ns-input");
  const busy = document.querySelector('.ns-inputbar[data-turn-active="true"]');
  if (busy || input.disabled) return false;
  input.value = text;
  document.querySelector("#ns-send").click();
  return true;
}
