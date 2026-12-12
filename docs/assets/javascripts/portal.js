(() => {
  const panel = document.querySelector(".md-sidebar--primary");
  const button = document.querySelector(".portal-drawer");
  const drawer = document.getElementById("__drawer");
  const desktop = matchMedia("(min-width: 76.25em)");
  const homepage = document.querySelector(".portal-hero");
  const base = document.querySelector(".portal-brand").pathname;

  // Material navigates one branch at a time in the mobile drawer.
  // Remember manually opened branches only in the desktop tree.
  const stored = (key, value) => {
    try {
      if (value === undefined) return sessionStorage.getItem(base + key) === "1";
      sessionStorage.setItem(base + key, value ? "1" : "0");
    } catch { /* Navigation also works without storage. */ }
  };
  if (panel && button && drawer) {
    panel.id = "portal-tree";
    button.setAttribute("aria-controls", panel.id);
    let collapsed = homepage ? true : stored("collapsed");
    const branches = Array.from(panel.querySelectorAll(".md-nav__item--nested > input"));
    branches.forEach((input) => {
      const label = document.getElementById(input.id + "_label");
      if (!label) return;
      const title = input.parentElement.querySelector("nav > .md-nav__title");
      if (title) label.setAttribute("aria-label", title.textContent.trim());
      label.setAttribute("role", "button");
      const expanded = () => label.setAttribute("aria-expanded", String(input.checked));
      input.addEventListener("change", expanded);
      label.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          input.click();
        }
      });
    });
    const sync = () => {
      const visible = desktop.matches ? !collapsed : drawer.checked;
      document.body.classList.toggle("portal-collapsed", desktop.matches && collapsed);
      button.setAttribute("aria-expanded", String(visible));
      button.setAttribute("title", visible ? "Свернуть разделы" : "Показать разделы");
    };
    const restore = () => {
      branches.forEach((input) => {
        input.checked = input.defaultChecked || (desktop.matches && stored(input.id));
        input.dispatchEvent(new Event("change"));
      });
      sync();
    };
    panel.addEventListener("change", (event) => {
      if (desktop.matches && branches.includes(event.target)) {
        stored(event.target.id, event.target.checked);
      }
    });
    button.addEventListener("click", () => {
      if (desktop.matches) {
        collapsed = !collapsed;
        if (!homepage) stored("collapsed", collapsed);
      } else {
        drawer.click();
      }
      sync();
    });
    desktop.addEventListener("change", restore);
    drawer.addEventListener("change", sync);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && drawer.checked) {
        drawer.click();
        button.focus();
      }
    });
    restore();
  }

  const initFaqSearch = () => {
    const article = document.querySelector("article:has(#chastye-voprosy)");
    if (!article || article.querySelector(".portal-faq-search")) return;
    const questions = Array.from(article.querySelectorAll("h3")).map((heading) => {
      const elements = [heading];
      let next = heading.nextElementSibling;
      while (next && !next.matches("h2, h3, .md-source-file")) {
        elements.push(next);
        next = next.nextElementSibling;
      }
      return { heading, elements, text: elements.map((element) => element.textContent).join(" ").toLocaleLowerCase("ru") };
    });
    const groups = Array.from(article.querySelectorAll("h2")).map((heading) => {
      const members = [];
      let next = heading.nextElementSibling;
      while (next && !next.matches("h2")) {
        if (next.matches("h3")) members.push(next);
        next = next.nextElementSibling;
      }
      return { heading, members };
    });
    const form = document.createElement("form");
    form.className = "portal-faq-search";
    form.setAttribute("role", "search");
    form.setAttribute("aria-label", "Поиск по FAQ");
    form.innerHTML = '<label for="portal-faq-query">Поиск по этой странице</label><div class="portal-faq-search-controls"><input id="portal-faq-query" type="search" placeholder="Введите вопрос или слово из ответа" autocomplete="off"><button type="reset">Сбросить</button></div><p role="status" aria-live="polite" hidden></p>';
    article.querySelector("h1")?.after(form);
    const input = form.querySelector("input");
    const status = form.querySelector('[role="status"]');
    const filter = () => {
      const terms = input.value.trim().toLocaleLowerCase("ru").split(/\s+/).filter(Boolean);
      let count = 0;
      questions.forEach((question) => {
        const matches = terms.every((term) => question.text.includes(term));
        question.elements.forEach((element) => { element.hidden = !matches; });
        if (matches) count += 1;
      });
      groups.forEach((group) => { group.heading.hidden = !group.members.some((heading) => !heading.hidden); });
      status.hidden = terms.length === 0;
      status.textContent = count ? `Найдено вопросов: ${count} из ${questions.length}` : "Ничего не найдено. Попробуйте другое слово или сбросьте поиск.";
    };
    input.addEventListener("input", filter);
    window.addEventListener("hashchange", () => { input.value = ""; filter(); });
    form.addEventListener("submit", (event) => { event.preventDefault(); filter(); });
    form.addEventListener("reset", () => { input.value = ""; filter(); input.focus(); });
    const tocLinks = document.querySelectorAll('.md-sidebar--secondary a[href^="#"], .portal-mobile-toc a[href^="#"]');
    tocLinks.forEach((link) => link.addEventListener("click", () => {
      input.value = "";
      filter();
    }));
  };
  const openSearch = () => {
    const toggle = document.getElementById("__search");
    const input = document.querySelector('[data-md-component="search-query"]');
    if (!toggle || !input) return;
    toggle.checked = true;
    toggle.dispatchEvent(new Event("change", { bubbles: true }));
    input.focus();
  };

  document.addEventListener("click", (event) => {
    const tocLink = event.target.closest('.portal-mobile-toc a[href^="#"]');
    if (tocLink) tocLink.closest(".portal-mobile-toc").open = false;
  });
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.code === "KeyK") {
      event.preventDefault();
      openSearch();
    }
  });
  initFaqSearch();
})();
