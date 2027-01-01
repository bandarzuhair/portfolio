// The page works without this file. It adds the demo inside the page, a copy button and the contact form.

const screen = document.querySelector(".screen");
const links = [...document.querySelectorAll("[data-demo]")];

// On a phone or a small window the demo opens on its own page, where it has more room.
const hasRoom = () => getComputedStyle(screen).display !== "none";

function showDemo(link) {
  const start = screen.querySelector("[data-start]");
  let frame = screen.querySelector("iframe");
  if (!frame) {
    frame = document.createElement("iframe");
    frame.title = screen.dataset.title;
    frame.hidden = true;
    frame.addEventListener("load", () => {
      frame.hidden = false;
      start?.remove();
    });
    if (start) start.querySelector(".button").textContent = start.dataset.loading;
    screen.append(frame);
  }
  frame.src = link.href;
  for (const other of links) {
    if (other.href === link.href && !other.matches("[data-start]")) other.setAttribute("aria-current", "true");
    else other.removeAttribute("aria-current");
  }
  if (!link.matches("[data-start]")) screen.scrollIntoView({ block: "nearest" });
}

for (const link of links) {
  link.addEventListener("click", (event) => {
    if (!hasRoom() || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    showDemo(link);
  });
}

function showDone(button) {
  const label = button.textContent;
  button.textContent = button.dataset.done;
  button.disabled = true;
  setTimeout(() => {
    button.textContent = label;
    button.disabled = false;
  }, 2000);
}

for (const button of document.querySelectorAll("[data-copy]")) {
  if (!navigator.clipboard) break;
  button.hidden = false;
  button.addEventListener("click", async () => {
    await navigator.clipboard.writeText(button.dataset.copy);
    showDone(button);
  });
}

// The form sends nothing. It opens WhatsApp with the answers written out, or copies them.
for (const box of document.querySelectorAll("[data-write]")) {
  const form = box.querySelector("form");
  const copy = form.querySelector('[value="copy"]');
  box.hidden = false;
  copy.hidden = !navigator.clipboard;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { hello, phone } = form.dataset;
    const answers = [...form.querySelectorAll("[data-line]")]
      .filter((field) => field.value.trim())
      .map((field) => `${field.dataset.line}: ${field.value.trim()}`);
    const text = [hello, ...answers].join("\n\n");
    if (event.submitter === copy) {
      await navigator.clipboard.writeText(text);
      showDone(copy);
    } else {
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    }
  });
}
