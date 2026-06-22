function initHeader() {
  const header = document.getElementById("header");
  const menuToggle = document.getElementById("menu-toggle");
  const mobileNav = document.getElementById("mobile-nav");

  if (!header) return;

  const navLinks = [...header.querySelectorAll('.header__nav a[href^="#"], .header__mobile-nav a[href^="#"]')];

  const sectionIds = navLinks
    .map((link) => link.getAttribute("href")?.slice(1))
    .filter(Boolean);

  const closeMobileNav = () => {
    if (!menuToggle || !mobileNav) return;
    mobileNav.classList.remove("is-open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.querySelector(".material-symbols-outlined").textContent = "menu";
    document.body.classList.remove("nav-open");
  };

  const onScroll = () => {
    header.classList.toggle("header--scrolled", window.scrollY > 20);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (menuToggle && mobileNav) {
    menuToggle.addEventListener("click", () => {
      const isOpen = mobileNav.classList.toggle("is-open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.querySelector(".material-symbols-outlined").textContent = isOpen ? "close" : "menu";
      document.body.classList.toggle("nav-open", isOpen);
    });
  }

  navLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      const href = link.getAttribute("href");
      if (!href?.startsWith("#")) return;

      const target = document.getElementById(href.slice(1));
      if (!target) return;

      event.preventDefault();
      closeMobileNav();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  if (sectionIds.length) {
    const sections = sectionIds
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    const setActiveLink = (id) => {
      navLinks.forEach((link) => {
        const isActive = link.getAttribute("href") === `#${id}`;
        link.classList.toggle("is-active", isActive);
        if (isActive) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visible[0]) setActiveLink(visible[0].target.id);
      },
      { rootMargin: "-40% 0px -45% 0px", threshold: [0, 0.25, 0.5] }
    );

    sections.forEach((section) => observer.observe(section));
  }
}

document.addEventListener("components:loaded", initHeader);
