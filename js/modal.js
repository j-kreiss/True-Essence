function initModal() {
  const modal = document.getElementById("contact-modal");
  const form = document.getElementById("contact-form");
  const formContent = document.getElementById("modal-form-content");
  const successContent = document.getElementById("modal-success");
  const dialog = modal?.querySelector(".modal__dialog");

  if (!modal || !dialog) return;

  let lastFocusedElement = null;
  const steps = [...form?.querySelectorAll(".form__step") ?? []];

  const focusableSelector =
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

  const getFocusableElements = () =>
    [...dialog.querySelectorAll(focusableSelector)].filter(
      (el) => !el.hidden && el.offsetParent !== null && !el.closest("[hidden]")
    );

  const trapFocus = (event) => {
    if (!modal.classList.contains("is-open") || event.key !== "Tab") return;

    const focusable = getFocusableElements();
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const showStep = (index) => {
    steps.forEach((step, i) => {
      const active = i === index;
      step.classList.toggle("is-active", active);
      step.hidden = !active;
    });
  };

  const openModal = () => {
    lastFocusedElement = document.activeElement;
    document.body.classList.remove("nav-open");
    document.getElementById("mobile-nav")?.classList.remove("is-open");
    document.getElementById("menu-toggle")?.setAttribute("aria-expanded", "false");
    const menuIcon = document.querySelector("#menu-toggle .material-symbols-outlined");
    if (menuIcon) menuIcon.textContent = "menu";

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    showStep(0);

    const firstInput = modal.querySelector("#contact-name");
    if (firstInput) firstInput.focus();
  };

  const closeModal = () => {
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";

    if (lastFocusedElement) lastFocusedElement.focus();
  };

  const resetForm = () => {
    if (form) form.reset();
    if (formContent) formContent.hidden = false;
    if (successContent) successContent.hidden = true;
    showStep(0);
  };

  document.querySelectorAll("[data-modal-open]").forEach((trigger) => {
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      resetForm();
      openModal();
    });
  });

  modal.querySelectorAll("[data-modal-close]").forEach((trigger) => {
    trigger.addEventListener("click", closeModal);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal.classList.contains("is-open")) {
      closeModal();
    }
    trapFocus(event);
  });

  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();

      const name = form.querySelector("#contact-name");
      const email = form.querySelector("#contact-email");

      if (!name?.value.trim() || !email?.checkValidity()) {
        showStep(0);
        form.reportValidity();
        return;
      }

      formContent.hidden = true;
      successContent.hidden = false;
      successContent.querySelector(".form__success-close")?.focus();
    });
  }
}

document.addEventListener("components:loaded", initModal);
