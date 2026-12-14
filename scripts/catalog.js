/*
 * Класс для управления одной карточкой товара в каталоге.
 */
class ProductCard {
  constructor(rootElement, product) {
    this.root = rootElement;
    this.product = product;
    this.currentVariantId = product.variants[0]?.id ?? null;

    this.cacheDom();
    this.bindEvents();
    this.renderVariants();
    this.updatePrice();
    this.renderCartZone();
  }

  cacheDom() {
    this.variantsContainer = this.root.querySelector(
      "[data-variants-container]",
    );
    this.priceEl = this.root.querySelector("[data-active-price]");
    this.oldPriceEl = this.root.querySelector("[data-active-old-price]");
    this.cartBtn = this.root.querySelector("[data-cart-btn]");
    this.cartLabel = this.root.querySelector("[data-cart-label]");
    this.cartCount = this.root.querySelector("[data-cart-count]");
    this.cartCountValue = this.root.querySelector("[data-cart-count-value]");
    this.increaseBtn = this.root.querySelector("[data-cart-count-increase]");
  }

  bindEvents() {
    this.root.addEventListener("click", this.handleCartClick.bind(this));
    this.root.addEventListener("change", this.handleVariantChange.bind(this));
  }

  renderVariants() {
    if (!this.variantsContainer || !this.product.variants.length) return;

    const radioName = `variant-${this.product.id}`;

    this.variantsContainer.innerHTML = this.product.variants
      .map((variant, index) =>
        renderVariantTemplate(variant, index === 0, radioName, "catalog-card"),
      )
      .join("");
  }

  updatePrice() {
    if (!this.priceEl) return;

    const currentVariant = this.product.variants.find(
      (v) => v.id === this.currentVariantId,
    );

    if (!currentVariant) return;

    this.priceEl.textContent = formatPrice(currentVariant.price);

    const showOldPrice = hasValidOldPrice(currentVariant);

    if (this.oldPriceEl) {
      this.oldPriceEl.hidden = !showOldPrice;
      this.oldPriceEl.textContent = showOldPrice
        ? formatPrice(currentVariant.oldPrice)
        : "";
    }
  }

  renderCartZone() {
    const qty = getQty(this.currentVariantId);

    updateCartUI(
      this.cartBtn,
      this.cartLabel,
      this.cartCount,
      this.cartCountValue,
      this.increaseBtn,
      qty,
      "catalog-card__cart-btn--added",
    );
  }

  handleCartClick(event) {
    if (applyCartAction(event.target, this.currentVariantId)) {
      this.renderCartZone();
    }
  }

  handleVariantChange(event) {
    if (!(event.target instanceof Element)) return;
    if (!event.target.matches("[data-variant-input]")) return;

    this.currentVariantId = Number(event.target.value);
    this.updatePrice();
    this.renderCartZone();
  }
}

/*
 * Сколько карточек показывать за один раз.
 */
const PRODUCTS_PER_PAGE = 6;

/*
 * Товары, которые можно показать: нужна хотя бы одна фасовка.
 */
const catalogProducts = products.filter(
  (product) => Array.isArray(product.variants) && product.variants.length > 0,
);

/*
 * Сколько карточек уже показано.
 */
let displayedCount = 0;
let filteredProducts = catalogProducts;

/*
 * Рендерит HTML одной компактной карточки товара.
 */
function renderProductCard(product, globalIndex) {
  const firstVariant = product.variants[0];
  const price = formatPrice(firstVariant.price);

  const loadingStrategy = globalIndex < 4 ? "eager" : "lazy";

  return `
    <li class="catalog-card" data-product-id="${product.id}">
      <div class="catalog-card__layout">
        <a href="pages/product.html?id=${product.id}" class="catalog-card__link">
          <img
            src="${product.image}"
            alt="${product.imageAlt}"
            class="catalog-card__image"
            loading="${loadingStrategy}"
            decoding="async"
          >
          <span class="catalog-card__category">${product.category}</span>
          <h2 class="catalog-card__title">${product.title}</h2>
        </a>

        <fieldset class="catalog-card__variants">
          <legend class="visually-hidden">Выберите фасовку</legend>
          <div class="catalog-card__variants-list" data-variants-container></div>
        </fieldset>

        <div class="catalog-card__summary" aria-live="polite">
          <div class="catalog-card__price-row">
            <del
              class="catalog-card__summary-old-price"
              data-active-old-price
              hidden
            ></del>
            <span class="catalog-card__summary-price" data-active-price>${price}</span>
          </div>
        </div>

        <div class="catalog-card__cart-zone" data-cart-zone>
          <button
            class="catalog-card__cart-btn"
            type="button"
            data-cart-btn
            aria-pressed="false"
          >
            <span class="catalog-card__cart-btn-text" data-cart-label>В корзину</span>
          </button>
          <div
            class="catalog-card__count"
            data-cart-count
            role="group"
            aria-label="Количество товара в корзине"
            hidden
          >
            <button
              class="catalog-card__count-btn"
              data-cart-count-decrease
              type="button"
              aria-label="Уменьшить количество"
            >−</button>
            <span class="catalog-card__count-value" data-cart-count-value aria-live="polite">1</span>
            <button
              class="catalog-card__count-btn"
              data-cart-count-increase
              type="button"
              aria-label="Увеличить количество"
            >+</button>
          </div>
        </div>
      </div>
    </li>
  `;
}

/*
 * Добавляет следующую порцию карточек в конец списка.
 */
function renderMoreProducts() {
  const container = document.querySelector("[data-products-container]");
  if (!container) return;

  const nextSlice = filteredProducts.slice(
    displayedCount,
    displayedCount + PRODUCTS_PER_PAGE,
  );

  if (nextSlice.length === 0) return;

  const fragment = document.createDocumentFragment();

  nextSlice.forEach((product, index) => {
    const globalIndex = displayedCount + index;

    const template = document.createElement("template");
    template.innerHTML = renderProductCard(product, globalIndex).trim();

    const cardElement = template.content.firstElementChild;

    new ProductCard(cardElement, product);
    fragment.appendChild(cardElement);
  });

  container.appendChild(fragment);
  displayedCount += nextSlice.length;

  updateLoadMoreButton();
}

/*
 * Скрывает кнопку, когда показаны все товары.
 */
function updateLoadMoreButton() {
  const btn = document.querySelector("[data-load-more-btn]");
  if (!btn) return;

  btn.hidden = displayedCount >= filteredProducts.length;
}

function applyCatalogFilters(filters = {}) {
  const container = document.querySelector("[data-products-container]");
  if (!container) return;

  filteredProducts = filterCatalogProducts(catalogProducts, filters);
  displayedCount = 0;
  container.replaceChildren();
  renderMoreProducts();
  updateLoadMoreButton();

  const resultCount = document.querySelector("[data-results-count]");
  const emptyState = document.querySelector("[data-catalog-empty]");
  if (resultCount)
    resultCount.textContent = `Найдено товаров: ${filteredProducts.length}`;
  if (emptyState) emptyState.hidden = filteredProducts.length !== 0;
  container.hidden = filteredProducts.length === 0;
}

/*
 * Инициализация каталога: рендерит карточки и создаёт экземпляры ProductCard.
 */
function initCatalog() {
  const container = document.querySelector("[data-products-container]");
  const btn = document.querySelector("[data-load-more-btn]");
  if (!container) return;

  applyCatalogFilters();

  if (btn) btn.addEventListener("click", renderMoreProducts);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCatalog);
} else {
  initCatalog();
}
