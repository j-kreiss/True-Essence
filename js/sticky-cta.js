function initStickyCta() {
  const cta = document.getElementById("sticky-cta");
  if (!cta) return;

  const showAfter = window.innerHeight * 0.35;

  const onScroll = () => {
    cta.classList.toggle("is-visible", window.scrollY > showAfter);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

document.addEventListener("components:loaded", initStickyCta);
