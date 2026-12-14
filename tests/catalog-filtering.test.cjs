const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, existsSync } = require("node:fs");
const { resolve } = require("node:path");
const vm = require("node:vm");

const root = resolve(__dirname, "..");

function load() {
  const context = vm.createContext({
    localStorage: { getItem: () => null, setItem() {} },
    document: { readyState: "loading", addEventListener() {} },
  });
  for (const file of [
    "data/products.js",
    "scripts/shared.js",
    "scripts/filters.js",
  ]) {
    vm.runInContext(readFileSync(resolve(root, file), "utf8"), context);
  }
  return context;
}

function ids(items) {
  return Array.from(items, (item) => item.id);
}

test("demo assortment has unique IDs, all categories and working assets", () => {
  const context = load();
  const products = vm.runInContext("products", context);
  assert.equal(products.length, 24);
  assert.equal(new Set(ids(products)).size, 24);
  const variantIds = products.flatMap((product) =>
    product.variants.map((variant) => variant.id),
  );
  assert.equal(new Set(variantIds).size, variantIds.length);
  for (const category of ["ulun", "green-tea", "black-tea", "white-tea"]) {
    assert.equal(
      products.filter((product) => product.categoryId === category).length,
      6,
    );
  }
  for (const product of products) {
    assert(existsSync(resolve(root, product.image)));
    assert(product.description.length > 0);
  }
});

test("category and price selections use OR within groups and AND across groups", () => {
  const context = load();
  const result = vm.runInContext(
    `filterCatalogProducts(products, {
    categories: ["ulun", "black-tea"], prices: ["0-500", "500-1500"], discountedOnly: true
  })`,
    context,
  );
  assert.deepEqual(ids(result), [1, 4, 14, 16]);
  assert.equal(
    vm.runInContext("filterCatalogProducts(products).length", context),
    24,
  );
});

test("price boundaries belong to exactly one range and use the minimum variant price", () => {
  const context = load();
  context.items = [499.99, 500, 1499.99, 1500, 2999.99, 3000].map(
    (price, id) => ({
      id,
      variants: [{ price: price + 10000 }, { price }],
    }),
  );
  for (const [range, expected] of [
    ["0-500", [0]],
    ["500-1500", [1, 2]],
    ["1500-3000", [3, 4]],
    ["3000+", [5]],
  ]) {
    context.filters = { prices: [range] };
    assert.deepEqual(
      ids(vm.runInContext("filterCatalogProducts(items, filters)", context)),
      expected,
    );
  }
});

test("discount includes any discounted variant and ignores invalid old prices", () => {
  const context = load();
  context.items = [
    { id: 1, variants: [{ price: 100 }, { price: 200, oldPrice: 250 }] },
    { id: 2, variants: [{ price: 100, oldPrice: 100 }] },
    { id: 3, variants: [{ price: 100, oldPrice: 80 }] },
    { id: 4, variants: [{ price: 100, oldPrice: "invalid" }] },
    { id: 5, variants: [] },
  ];
  assert.deepEqual(
    ids(
      vm.runInContext(
        "filterCatalogProducts(items, {discountedOnly: true})",
        context,
      ),
    ),
    [1],
  );
});

test("impossible conditions return an empty list without changing source data", () => {
  const context = load();
  const before = vm.runInContext("JSON.stringify(products)", context);
  assert.equal(
    vm.runInContext(
      `filterCatalogProducts(products, {
    categories: ["ulun"], prices: ["3000+"]
  }).length`,
      context,
    ),
    0,
  );
  assert.equal(vm.runInContext("JSON.stringify(products)", context), before);
});

function catalogHarness() {
  const context = load();
  const listeners = {};
  const container = {
    children: [],
    replaceChildren() {
      this.children = [];
    },
    appendChild(fragment) {
      this.children.push(...fragment.children);
    },
  };
  const loadMore = {
    addEventListener(type, handler) {
      listeners[type] = handler;
    },
  };
  const count = {};
  const empty = {};
  const elements = {
    "[data-products-container]": container,
    "[data-load-more-btn]": loadMore,
    "[data-results-count]": count,
    "[data-catalog-empty]": empty,
  };
  context.document = {
    readyState: "loading",
    addEventListener() {},
    querySelector(selector) {
      return elements[selector] ?? null;
    },
    createDocumentFragment() {
      return {
        children: [],
        appendChild(card) {
          this.children.push(card);
        },
      };
    },
    createElement() {
      return {
        content: {},
        set innerHTML(html) {
          this.content.firstElementChild = {
            id: Number(html.match(/data-product-id="(\d+)"/)[1]),
          };
        },
      };
    },
  };
  vm.runInContext(
    readFileSync(resolve(root, "scripts/catalog.js"), "utf8"),
    context,
  );
  // Здесь проверяем выдачу и пагинацию; внутреннее управление карточкой не требуется.
  vm.runInContext("ProductCard = class {}; initCatalog();", context);
  return { context, container, loadMore, count, empty, elements, listeners };
}

test("load more uses the filtered list and resets pagination on a new filter", () => {
  const h = catalogHarness();
  assert.equal(h.container.children.length, 6);
  assert.equal(h.loadMore.hidden, false);
  h.listeners.click();
  assert.equal(h.container.children.length, 12);
  vm.runInContext(
    'applyCatalogFilters({categories: ["black-tea", "white-tea"]})',
    h.context,
  );
  assert.deepEqual(
    h.container.children.map((item) => item.id),
    [13, 14, 15, 16, 17, 18],
  );
  h.listeners.click();
  assert.deepEqual(
    h.container.children.map((item) => item.id),
    Array.from({ length: 12 }, (_, i) => i + 13),
  );
  assert.equal(h.loadMore.hidden, true);
  vm.runInContext(
    'applyCatalogFilters({categories: ["green-tea"]})',
    h.context,
  );
  assert.deepEqual(
    h.container.children.map((item) => item.id),
    [5, 8, 9, 10, 11, 12],
  );
});

test("empty state and reset restore the count, first page and persisted cart", () => {
  const h = catalogHarness();
  vm.runInContext(
    'setQty(1306, 3); applyCatalogFilters({categories: ["ulun"], prices: ["3000+"]})',
    h.context,
  );
  assert.equal(h.container.children.length, 0);
  assert.equal(h.container.hidden, true);
  assert.equal(h.empty.hidden, false);
  assert.equal(h.loadMore.hidden, true);
  assert.equal(h.count.textContent, "Найдено товаров: 0");
  vm.runInContext("applyCatalogFilters()", h.context);
  assert.equal(h.container.children.length, 6);
  assert.equal(h.container.hidden, false);
  assert.equal(h.empty.hidden, true);
  assert.equal(h.loadMore.hidden, false);
  assert.equal(h.count.textContent, "Найдено товаров: 24");
  assert.equal(vm.runInContext("getQty(1306)", h.context), 3);
});

test("form submission applies checked values; both reset buttons clear the filter", () => {
  const h = catalogHarness();
  const events = {};
  const form = {
    values: {
      category: ["white-tea"],
      price: ["3000+"],
      discount: ["on-sale"],
    },
    addEventListener(type, handler) {
      events[type] = handler;
    },
    reset() {
      events.reset();
      this.values = {};
    },
  };
  let resetEmpty;
  h.elements["[data-filters-form]"] = form;
  h.elements["[data-catalog-reset]"] = {
    addEventListener(type, handler) {
      resetEmpty = handler;
    },
  };
  h.context.FormData = class {
    constructor(form) {
      this.values = form.values;
    }
    getAll(key) {
      return this.values[key] ?? [];
    }
    has(key) {
      return key in this.values;
    }
  };
  vm.runInContext("initCatalogFilters()", h.context);
  let prevented = false;
  events.submit({
    preventDefault() {
      prevented = true;
    },
  });
  assert(prevented);
  assert.deepEqual(
    h.container.children.map((item) => item.id),
    [24],
  );
  resetEmpty();
  assert.equal(h.count.textContent, "Найдено товаров: 24");
  assert.deepEqual(form.values, {});
  form.reset();
  assert.equal(h.container.children.length, 6);
});
