/**
 * Lädt HTML-Partials aus components/ und sections/
 */
async function loadPartial(url, target) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load ${url}`);
  const html = await response.text();
  target.insertAdjacentHTML("beforeend", html);
}

function removeSkeleton() {
  const skeleton = document.getElementById("page-skeleton");
  skeleton?.remove();
}

async function loadComponents() {
  const headerSlot = document.getElementById("header-slot");
  const mainSlot = document.getElementById("main-content");
  const footerSlot = document.getElementById("footer-slot");
  const modalSlot = document.getElementById("modal-slot");

  await Promise.all([
    loadPartial("components/header.html", headerSlot),
    loadPartial("components/footer.html", footerSlot),
    loadPartial("components/modal-form.html", modalSlot),
  ]);

  await loadPartial("sections/hero.html", mainSlot);

  const remainingSections = [
    "sections/problems.html",
    "sections/process.html",
    "sections/nervous-system.html",
    "sections/quote.html",
    "sections/steps.html",
    "sections/about.html",
    "sections/about-work.html",
    "sections/about-nonduality.html",
    "sections/about-why.html",
    "sections/about-essence.html",
    "sections/about-mantra.html",
    "sections/about-closing.html",
    "sections/testimonials.html",
    "sections/faq.html",
    "sections/cta.html",
  ];

  for (const url of remainingSections) {
    await loadPartial(url, mainSlot);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  try {
    await loadComponents();
    removeSkeleton();
    document.dispatchEvent(new CustomEvent("components:loaded"));
  } catch (error) {
    console.error("Fehler beim Laden der Komponenten:", error);
    removeSkeleton();
    const main = document.getElementById("main-content");
    if (main) {
      main.insertAdjacentHTML(
        "beforeend",
        `<section class="section" style="padding: 2rem; text-align: center;">
          <h2>Website konnte nicht geladen werden</h2>
          <p>Bitte starte einen lokalen Server und öffne <strong>http://localhost:5500</strong></p>
          <p style="color: var(--color-text-secondary); font-size: 0.875rem;">Die Seite funktioniert nicht per Doppelklick auf index.html.</p>
        </section>`
      );
    }
  }
});
