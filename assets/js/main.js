/* =========================================================
   NovaPrint — shared site script (vanilla JS)
   Header, language switcher, search, cart and sign-in (home page).
   Data comes from store.js through window.NovaAPI.
   ========================================================= */
(function () {
  "use strict";

  /* ---------- Future pages: flip to true once each file exists ---------- */
  var PAGES_READY = { product: true, products: true, customOrder: true, cart: true };

  var STORE = { lang: "np_lang", cart: "np_cart",  };

  var state = {
    lang: read(STORE.lang, "fa"),
    cart: [],
    category: "all",
    query: "",
    authMode: "login",
    apiStatus: "loading"
  };

  /* ---------- helpers ---------- */
  function read(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function t(key, vars) {
    var dict = window.I18N[state.lang] || window.I18N.fa;
    var str = dict[key] != null ? dict[key] : (window.I18N.fa[key] || key);
    if (vars) Object.keys(vars).forEach(function (k) { str = str.split("{" + k + "}").join(vars[k]); });
    return str;
  }
  function locale() { return state.lang === "fa" ? "fa-IR" : "en-US"; }
  function num(n) { return Number(n).toLocaleString(locale()); }
  function price(n) { return num(n) + " " + t("common.currency"); }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  /* Normalise Arabic/Persian letter variants, ZWNJ and case for search */
  function normalize(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ة/g, "ه")
      .replace(/[\u200c\u200f\u200e]/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function findProduct(id) {
    return (window.PRODUCTS || []).find(function (p) { return p.id === id; });
  }

  var toast;
  function notify(msg) {
    $("#toastMsg").textContent = msg;
    toast = toast || bootstrap.Toast.getOrCreateInstance($("#appToast"));
    toast.show();
  }

  /* =========================================================
     LANGUAGE
     ========================================================= */
  function applyLanguage(lang) {
    state.lang = lang === "en" ? "en" : "fa";
    write(STORE.lang, state.lang);

    var html = document.documentElement;
    html.lang = state.lang;
    html.dir = state.lang === "fa" ? "rtl" : "ltr";
    $("#bootstrap-css").setAttribute("href",
      state.lang === "fa" ? "assets/vendor/bootstrap.rtl.min.css" : "assets/vendor/bootstrap.min.css");

    $$("[data-i18n]").forEach(function (el) { el.innerHTML = t(el.getAttribute("data-i18n")); });
    $$("[data-i18n-placeholder]").forEach(function (el) { el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder"))); });
    $$("[data-i18n-aria]").forEach(function (el) { el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria"))); });
    $$("[data-i18n-alt]").forEach(function (el) { el.setAttribute("alt", t(el.getAttribute("data-i18n-alt"))); });
    $$(".lang-btn").forEach(function (b) {
      var on = b.getAttribute("data-lang") === state.lang;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });

    document.title = state.lang === "fa"
      ? "نواپرینت | فروشگاه محصولات و سفارش چاپ سه‌بعدی"
      : "NovaPrint | 3D-Printed Products & Custom Printing";

    if (state.apiStatus === "ready") renderAll();
    else renderApiStatus();
  }

  /* =========================================================
     RENDERING
     ========================================================= */
  function renderCategories() {
    var grid = $("#categoryGrid");
    if (!grid) return;
    grid.innerHTML = window.CATEGORIES.map(function (c, i) {
      var count = window.PRODUCTS.filter(function (p) { return p.category === c.id; }).length;
      return '' +
        '<div class="col-6 col-lg-3 reveal" style="--d:' + (i * 80) + 'ms">' +
          '<a href="#featured" class="cat-card" data-filter-category="' + c.id + '">' +
            '<img src="' + c.image + '" alt="" loading="lazy" width="640" height="640" />' +
            '<span class="cat-icon"><i class="bi ' + c.icon + '"></i></span>' +
            '<span class="cat-body">' +
              '<span class="cat-title">' + escapeHtml(t("cat." + c.id + ".title")) + '</span>' +
              '<span class="cat-desc">' + t("cat." + c.id + ".desc") + '</span>' +
              '<span class="cat-foot"><span>' + t("cat.count", { n: num(count) }) + '</span>' +
              '<span class="cat-go">' + t("cat.explore") + ' <i class="bi bi-arrow-left-short dir-arrow"></i></span></span>' +
            '</span>' +
          '</a>' +
        '</div>';
    }).join("");
  }

  function renderPills() {
    var wrap = $("#filterPills");
    if (!wrap || state.apiStatus !== "ready") return;
    var cats = [{ id: "all" }].concat(window.CATEGORIES);
    wrap.innerHTML = cats.map(function (c) {
      var label = c.id === "all" ? t("feat.all") : t("cat." + c.id + ".title");
      var on = state.category === c.id;
      return '<button type="button" class="pill' + (on ? " active" : "") + '" role="tab" aria-selected="' + on + '" data-pill="' + c.id + '">' + escapeHtml(label) + '</button>';
    }).join("");
  }

  function matches(p) {
    if (state.category !== "all" && p.category !== state.category) return false;
    if (!state.query) return true;
    var q = normalize(state.query);
    var hay = normalize([
      p.name.fa, p.name.en, p.desc.fa, p.desc.en, p.material,
      window.I18N.fa["cat." + p.category + ".title"], window.I18N.en["cat." + p.category + ".title"]
    ].join(" "));
    return q.split(" ").every(function (word) { return hay.indexOf(word) !== -1; });
  }

  function renderProducts() {
    var grid = $("#productGrid");
    if (!grid) return;
    if (state.apiStatus !== "ready") { renderApiStatus(); return; }
    var list = window.PRODUCTS.filter(matches);

    grid.innerHTML = list.map(function (p) {
      var badge = p.badge ? '<span class="product-badge badge-' + p.badge + '">' + t("product." + p.badge) + '</span>' : "";
      return '' +
        '<div class="col-12 col-sm-6 col-lg-4 col-xl-3">' +
          '<article class="product-card">' +
            '<div class="product-media">' + badge +
              '<img src="' + p.image + '" alt="' + escapeHtml(p.name[state.lang]) + '" loading="lazy" width="640" height="640" />' +
              '<button type="button" class="quick-add" data-add-to-cart="' + p.id + '" aria-label="' + escapeHtml(t("product.quickAdd") + ": " + p.name[state.lang]) + '"' + (p.stock < 1 ? ' disabled' : '') + '><i class="bi bi-bag-plus"></i></button>' +
            '</div>' +
            '<div class="product-body">' +
              '<span class="product-cat">' + escapeHtml(t("cat." + p.category + ".title")) + '</span>' +
              '<h3 class="product-name">' + escapeHtml(p.name[state.lang]) + '</h3>' +
              '<div class="product-foot">' +
                '<span class="product-price">' + price(p.price) + '<small class="d-block">' + num(p.stock) + (state.lang === 'fa' ? ' موجود' : ' in stock') + '</small></span>' +
                '<a href="product.html?id=' + encodeURIComponent(p.id) + '" class="btn btn-details" data-page="product" data-product-id="' + p.id + '">' + t("product.details") + '</a>' +
              '</div>' +
            '</div>' +
          '</article>' +
        '</div>';
    }).join("");

    $("#emptyState").classList.toggle("d-none", list.length > 0);
    $("#searchStatus").textContent = state.query ? t("feat.results", { n: num(list.length), q: state.query }) : "";
  }

  function renderCart() {
    var items = state.cart.map(function (row) {
      var p = findProduct(row.id); return p ? { p: p, qty: row.qty } : null;
    }).filter(Boolean);

    var count = items.reduce(function (s, i) { return s + i.qty; }, 0);
    var total = items.reduce(function (s, i) { return s + i.qty * i.p.price; }, 0);

    $$("[data-cart-count]").forEach(function (b) {
      b.textContent = num(count);
      b.classList.toggle("show", count > 0);
    });

    var list = $("#cartList");
    if (!list) return;
    list.innerHTML = items.map(function (i) {
      return '' +
        '<li class="cart-item">' +
          '<img src="' + i.p.image + '" alt="" width="64" height="64" />' +
          '<div class="flex-grow-1">' +
            '<div class="cart-name">' + escapeHtml(i.p.name[state.lang]) + '</div>' +
            '<div class="cart-price">' + price(i.p.price) + '</div>' +
            '<div class="qty">' +
              '<button type="button" data-cart-dec="' + i.p.id + '" aria-label="' + t("cart.dec") + '"><i class="bi bi-dash"></i></button>' +
              '<span>' + num(i.qty) + '</span>' +
              '<button type="button" data-cart-inc="' + i.p.id + '" aria-label="' + t("cart.inc") + '"><i class="bi bi-plus"></i></button>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="cart-remove" data-cart-remove="' + i.p.id + '" aria-label="' + t("cart.remove") + '"><i class="bi bi-trash3"></i></button>' +
        '</li>';
    }).join("");
    $("#cartEmpty").classList.toggle("d-none", items.length > 0);
    $("#cartFooter").classList.toggle("d-none", items.length === 0);
    $("#cartTotal").textContent = price(total);
  }

  function renderAuth() {
    var user = window.NovaAPI.user;
    $("#authLabel").textContent = user ? user.name : t("header.login");
    $("#authSignedOut").classList.toggle("d-none", !!user);
    $("#authSignedIn").classList.toggle("d-none", !user);
    if (user) $("#authUserName").textContent = user.name;
    setAuthMode(state.authMode);
  }

  function renderAll() {
    renderCategories();
    renderPills();
    renderProducts();
    renderCart();
    renderAuth();
    observeReveal();
  }

  /* =========================================================
     CART
     ========================================================= */
  async function addToCart(id, qty) {
    try {
      await window.NovaAPI.changeCart(id, qty || 1);
      var p = findProduct(id);
      notify(t("cart.added", { name: p ? p.name[state.lang] : "" }));
    } catch (error) { notify(error.message); }
  }
  async function changeQty(id, delta) {
    try { await window.NovaAPI.changeCart(id, delta === -Infinity ? 0 : delta, delta === -Infinity); }
    catch (error) { notify(error.message); }
  }

  /* =========================================================
     PRODUCT QUICK VIEW (fallback until product.html exists)
     ========================================================= */
  var currentProductId = null;
  function openProduct(id) {
    var p = findProduct(id);
    if (!p) return;
    currentProductId = id;
    $("#pmImg").src = p.image;
    $("#pmImg").alt = p.name[state.lang];
    $("#pmCat").textContent = t("cat." + p.category + ".title");
    $("#productModalTitle").textContent = p.name[state.lang];
    $("#pmDesc").textContent = p.desc[state.lang];
    $("#pmMeta").innerHTML =
      '<li><small>' + t("product.material") + '</small><strong dir="ltr">' + escapeHtml(p.material) + '</strong></li>' +
      '<li><small>' + t("product.size") + '</small><strong dir="ltr">' + escapeHtml(p.size) + '</strong></li>' +
      '<li><small>' + t("product.time") + '</small><strong>' + escapeHtml(p.time[state.lang]) + '</strong></li>';
    $("#pmPrice").textContent = price(p.price);
    bootstrap.Modal.getOrCreateInstance($("#productModal")).show();
  }

  /* =========================================================
     AUTH
     ========================================================= */
  function setAuthMode(mode) {
    state.authMode = mode;
    $$("[data-auth-tab]").forEach(function (b) {
      var on = b.getAttribute("data-auth-tab") === mode;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    $("#nameField").classList.toggle("d-none", mode !== "register");
    $("#authSubmit").textContent = t(mode === "register" ? "auth.registerBtn" : "auth.loginBtn");
    $("#authPass").setAttribute("autocomplete", mode === "register" ? "new-password" : "current-password");
  }

  async function submitAuth(e) {
    e.preventDefault();
    var button = $("#authSubmit");
    button.disabled = true;
    $("#authError").textContent = "";
    try {
      var user = await window.NovaAPI.authenticate(state.authMode, {
        name: $("#authName").value.trim(), email: $("#authEmail").value.trim(), password: $("#authPass").value
      });
      $("#authForm").reset();
      bootstrap.Modal.getOrCreateInstance($("#authModal")).hide();
      renderAuth();
      notify(t("auth.welcome", { name: user.name }));
    } catch (error) { $("#authError").textContent = error.message; }
    finally { button.disabled = false; }
  }

  /* =========================================================
     EVENTS
     ========================================================= */
  function setCategory(cat) {
    state.category = cat || "all";
    renderPills();
    renderProducts();
  }

  function closeMobileMenu() {
    var nav = $("#mainNav");
    if (nav && nav.classList.contains("show")) bootstrap.Collapse.getOrCreateInstance(nav).hide();
  }

  function bindEvents() {
    // Language
    $$(".lang-btn").forEach(function (b) {
      b.addEventListener("click", function () { applyLanguage(b.getAttribute("data-lang")); });
    });

    // Search (live filtering)
    var input = $("#searchInput");
    input.addEventListener("input", function () { state.query = input.value.trim(); renderProducts(); });
    $("#searchForm").addEventListener("submit", function (e) {
      e.preventDefault();
      state.query = input.value.trim();
      renderProducts();
      closeMobileMenu();
      $("#featured").scrollIntoView({ behavior: "smooth" });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
        e.preventDefault(); input.focus();
      }
    });
    $("#clearSearch").addEventListener("click", function () {
      input.value = ""; state.query = ""; setCategory("all");
    });

    // Delegated clicks
    document.addEventListener("click", function (e) {
      var el;

      if ((el = e.target.closest("[data-filter-category]"))) {
        setCategory(el.getAttribute("data-filter-category"));
        closeMobileMenu();
        return; // anchor href scrolls to #featured
      }
      if ((el = e.target.closest("[data-pill]"))) { setCategory(el.getAttribute("data-pill")); return; }
      if ((el = e.target.closest("[data-add-to-cart]"))) { addToCart(el.getAttribute("data-add-to-cart")); return; }
      if ((el = e.target.closest("[data-cart-inc]"))) { changeQty(el.getAttribute("data-cart-inc"), 1); return; }
      if ((el = e.target.closest("[data-cart-dec]"))) { changeQty(el.getAttribute("data-cart-dec"), -1); return; }
      if ((el = e.target.closest("[data-cart-remove]"))) { changeQty(el.getAttribute("data-cart-remove"), -Infinity); return; }

      // Links to pages that are not built yet
      if ((el = e.target.closest("[data-page]"))) {
        var page = el.getAttribute("data-page");
        if (PAGES_READY[page]) return; // follow the real link
        e.preventDefault();
        if (page === "product") { openProduct(el.getAttribute("data-product-id")); return; }
        notify(t("common.soon"));
        return;
      }

      // Close the mobile menu after following an in-page link
      if ((el = e.target.closest("#mainNav a.nav-link:not(.dropdown-toggle)"))) closeMobileMenu();
    });

    $("#pmAdd").addEventListener("click", function () {
      if (currentProductId) addToCart(currentProductId);
      bootstrap.Modal.getOrCreateInstance($("#productModal")).hide();
    });

    // Auth
    $$("[data-auth-tab]").forEach(function (b) {
      b.addEventListener("click", function () { $("#authError").textContent = ""; setAuthMode(b.getAttribute("data-auth-tab")); });
    });
    $("#authForm").addEventListener("submit", submitAuth);
    $("#logoutBtn").addEventListener("click", async function () {
      try {
        await window.NovaAPI.logout();
        bootstrap.Modal.getOrCreateInstance($("#authModal")).hide();
        renderAuth(); notify(t("auth.bye"));
      } catch (error) { notify(error.message); }
    });

    // Header style on scroll
    var header = $("#siteHeader");
    var onScroll = function () { header.classList.toggle("scrolled", window.scrollY > 12); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Reveal-on-scroll animation ---------- */
  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { threshold: 0.12 }) : null;
  function observeReveal() {
    $$(".reveal:not(.in)").forEach(function (el) { if (io) io.observe(el); else el.classList.add("in"); });
  }

  // Shown while products are loading, or if the browser storage cannot be used.
  function renderApiStatus() {
    var status = $("#searchStatus");
    if (!status || state.apiStatus === "ready") return;
    var fa = state.lang === "fa";
    var message = state.apiStatus === "loading"
      ? (fa ? "در حال دریافت محصولات…" : "Loading products…")
      : (fa ? "بارگذاری محصولات ممکن نشد. حافظه مرورگر را بررسی کنید و دوباره تلاش کنید." : "Products could not be loaded. Check the browser storage and retry.");
    status.textContent = message;
    var existing = $("#catalogRetry");
    if (existing) existing.remove();
    if (state.apiStatus === "error") {
      var retry = document.createElement("button");
      retry.id = "catalogRetry";
      retry.className = "btn btn-glass";
      retry.type = "button";
      retry.textContent = fa ? "تلاش مجدد" : "Retry";
      retry.onclick = function () { location.reload(); };
      status.after(retry);
    }
    var categoryGrid = $("#categoryGrid");
    if (categoryGrid) {
      categoryGrid.textContent = "";
      var note = document.createElement("p");
      note.className = "text-muted-soft";
      note.textContent = message;
      categoryGrid.append(note);
    }
  }

  /* ---------- init ---------- */
  document.addEventListener("DOMContentLoaded", async function () {
    // Do not wait for any network request before showing the page or binding controls.
    observeReveal();
    bindEvents();
    applyLanguage(state.lang);
    try {
      await window.NovaAPI.ready;
      state.apiStatus = "ready";
      state.cart = window.NovaAPI.cart;
      var retry = $("#catalogRetry");
      if (retry) retry.remove();
      document.addEventListener('novaprint-cart', function () { state.cart = window.NovaAPI.cart; renderCart(); });
      renderAll();
    } catch (error) {
      state.apiStatus = "error";
      renderApiStatus();
    }
  });

  // Small public API for future pages (e.g. product.html, cart.html)
  window.NovaPrint = { t: t, price: price, addToCart: addToCart, findProduct: findProduct, setLanguage: applyLanguage };
})();
