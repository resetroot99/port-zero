const root = document.querySelector<HTMLElement>("[data-city-map]");

if (root) {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-district]"));
  const panels = Array.from(root.querySelectorAll<HTMLElement>("[data-panel]"));

  const select = (id: string, focus = false) => {
    buttons.forEach((button) => {
      const active = button.dataset.district === id;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
      if (active && focus) button.focus();
    });

    panels.forEach((panel) => {
      panel.hidden = panel.dataset.panel !== id;
    });
  };

  buttons.forEach((button, index) => {
    button.addEventListener("click", () => select(button.dataset.district ?? "council"));

    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      const next = (index + direction + buttons.length) % buttons.length;
      select(buttons[next].dataset.district ?? "council", true);
    });
  });
}
