// Значения диапазонов: нижняя граница включается, верхняя — нет.
const PRICE_RANGES = {
  "0-500": [0, 500],
  "500-1500": [500, 1500],
  "1500-3000": [1500, 3000],
  "3000+": [3000, Infinity],
};

function filterCatalogProducts(items, filters = {}) {
  const { categories = [], prices = [], discountedOnly = false } = filters;

  return items.filter((product) => {
    if (!Array.isArray(product.variants) || product.variants.length === 0) {
      return false;
    }

    const minPrice = Math.min(
      ...product.variants.map((variant) => variant.price),
    );
    const matchesCategory =
      categories.length === 0 || categories.includes(product.categoryId);
    const matchesPrice =
      prices.length === 0 ||
      prices.some((rangeId) => {
        const range = PRICE_RANGES[rangeId];
        return range && minPrice >= range[0] && minPrice < range[1];
      });
    const matchesDiscount =
      !discountedOnly || product.variants.some(hasValidOldPrice);

    return matchesCategory && matchesPrice && matchesDiscount;
  });
}

function initFiltersToggle() {
  const toggleBtn = document.querySelector("[data-filters-toggle]");
  const filtersPanel = document.getElementById("filters-panel");

  if (!toggleBtn || !filtersPanel) return;

  const mobileQuery = window.matchMedia("(max-width: 768px)");

  /*
   * Синхронизирует состояние панели с текущей шириной экрана.
   */
  function syncPanelState() {
    const isMobile = mobileQuery.matches;

    filtersPanel.hidden = isMobile;
    toggleBtn.setAttribute("aria-expanded", String(!isMobile));
  }

  function togglePanel() {
    const isExpanded = toggleBtn.getAttribute("aria-expanded") === "true";

    toggleBtn.setAttribute("aria-expanded", String(!isExpanded));
    filtersPanel.hidden = isExpanded;

    if (!isExpanded && !filtersPanel.hidden) {
      const firstFocusable = filtersPanel.querySelector(
        "input, button, a[href]",
      );
      if (firstFocusable) firstFocusable.focus();
    }
  }

  toggleBtn.addEventListener("click", togglePanel);
  mobileQuery.addEventListener("change", syncPanelState);

  syncPanelState();
}

function initCatalogFilters() {
  const form = document.querySelector("[data-filters-form]");
  if (!form) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = new FormData(form);
    applyCatalogFilters({
      categories: values.getAll("category"),
      prices: values.getAll("price"),
      discountedOnly: values.has("discount"),
    });
  });

  form.addEventListener("reset", () => applyCatalogFilters());
  document
    .querySelector("[data-catalog-reset]")
    ?.addEventListener("click", () => {
      form.reset();
    });
}

function initFilters() {
  initFiltersToggle();
  initCatalogFilters();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initFilters);
} else {
  initFilters();
}
