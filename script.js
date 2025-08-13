/* Luxora — script.js
   Responsibilities:
   - Fetch products with Axios
   - Render products & filters
   - Routing to product page via ?id=
   - Cart logic (localStorage)
   - UI interactions (search, sort, category)
*/

(() => {
  const API_BASE = 'https://fakestoreapi.com/products';
  let allProducts = [];
  let filteredProducts = [];
  let cart = loadCart();

  /* ---------- DOM references ---------- */
  const productsGrid = document.getElementById('productsGrid');
  const loadingEl = document.getElementById('loading');
  const emptyState = document.getElementById('emptyState');
  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearch');
  const categorySelect = document.getElementById('categorySelect');
  const sortSelect = document.getElementById('sortSelect');

  const cartToggle = document.getElementById('cartToggle') || document.getElementById('cartToggleTop');
  const cartPanel = document.getElementById('cartPanel');
  const cartItemsEl = document.getElementById('cartItems');
  const cartCountEls = document.querySelectorAll('#cartCount, #cartCount2');
  const cartTotalEl = document.getElementById('cartTotal');
  const closeCartBtn = document.getElementById('closeCart');
  const clearCartBtn = document.getElementById('clearCart');
  const checkoutBtn = document.getElementById('checkoutBtn');
  const toastEl = document.getElementById('toast');

  /* ---------- init on DOM ready ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    // Update cart UI immediately
    updateCartUI();

    // If productsGrid exists, we are on index (home) page — init home
    if (productsGrid) {
      initHome();
    }

    // If product detail area exists, init product page
    if (document.getElementById('productDetailSection')) {
      initProductPage();
    }

    // Wire cart toggles (if present)
    if (cartToggle) cartToggle.addEventListener('click', () => openCart());
    if (closeCartBtn) closeCartBtn.addEventListener('click', () => closeCart());
    if (clearCartBtn) clearCartBtn.addEventListener('click', clearCart);
    if (checkoutBtn) checkoutBtn.addEventListener('click', checkout);
  });

  /* ---------- Helper: localStorage cart ---------- */
  function loadCart() {
    try {
      const raw = localStorage.getItem('luxora_cart_v1');
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      console.error('Failed to load cart', e);
      return {};
    }
  }
  function saveCart() {
    try {
      localStorage.setItem('luxora_cart_v1', JSON.stringify(cart));
    } catch (e) {
      console.error('Failed to save cart', e);
    }
  }

  /* ---------- Home page: fetch & render ---------- */
  async function initHome() {
    wireSearchUI();
    showLoading(true);
    try {
      const resp = await axios.get(API_BASE);
      allProducts = resp.data || [];
      filteredProducts = allProducts.slice();
      populateCategories(allProducts);
      renderProducts(filteredProducts);
    } catch (err) {
      console.error('Failed to fetch products', err);
      loadingEl.querySelector('.loading-text').innerText = 'Failed to load products. Please try again later.';
    } finally {
      showLoading(false);
    }
  }

  function populateCategories(products) {
    const cats = Array.from(new Set(products.map(p => p.category))).sort();
    // clear existing except default
    categorySelect.innerHTML = '<option value="">All categories</option>';
    cats.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c; opt.textContent = capitalize(c);
      categorySelect.appendChild(opt);
    });
    categorySelect.addEventListener('change', applyFilters);
    sortSelect.addEventListener('change', applyFilters);
  }

  function renderProducts(list) {
    productsGrid.innerHTML = '';
    if (!list || list.length === 0) {
      emptyState.style.display = 'block';
      productsGrid.style.display = 'none';
      return;
    }
    emptyState.style.display = 'none';
    productsGrid.style.display = 'grid';

    const frag = document.createDocumentFragment();
    list.forEach(p => {
      const card = document.createElement('article');
      card.className = 'card';
      card.innerHTML = `
        <div class="rating">${(p.rating && p.rating.rate) ? p.rating.rate.toFixed(1) : '—'} <i class="fa-solid fa-star" style="margin-left:6px;color:#ffd36b"></i></div>
        <img class="card-img" src="${p.image}" alt="${escapeHtml(p.title)}" loading="lazy" />
        <h3 title="${escapeHtml(p.title)}">${truncate(p.title, 60)}</h3>
        <div class="desc">${truncate(p.description, 100)}</div>
        <div class="meta">
          <div class="price">$${Number(p.price).toFixed(2)}</div>
          <div class="actions">
            <a class="btn btn-ghost" href="product.html?id=${p.id}">View</a>
            <button class="btn btn-primary add-btn" data-id="${p.id}">Add to Cart</button>
          </div>
        </div>
      `;
      frag.appendChild(card);
    });
    productsGrid.appendChild(frag);

    // Event delegation for Add to Cart (faster than per-button)
    productsGrid.querySelectorAll('.add-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = btn.dataset.id;
        await addToCartById(id);
      });
    });
  }

  function showLoading(flag) {
    if (!loadingEl) return;
    loadingEl.style.display = flag ? 'flex' : 'none';
  }

  function applyFilters() {
    const term = searchInput.value.trim().toLowerCase();
    const cat = categorySelect.value;
    const sort = sortSelect.value;

    let res = allProducts.slice();
    if (term) {
      res = res.filter(p => (p.title + ' ' + p.description).toLowerCase().includes(term));
    }
    if (cat) {
      res = res.filter(p => p.category === cat);
    }
    if (sort === 'price-asc') res.sort((a,b)=>a.price - b.price);
    if (sort === 'price-desc') res.sort((a,b)=>b.price - a.price);
    if (sort === 'rating-desc') res.sort((a,b)=> (b.rating?.rate || 0) - (a.rating?.rate || 0));

    filteredProducts = res;
    renderProducts(filteredProducts);
  }

  function wireSearchUI() {
    if (!searchInput) return;
    searchInput.addEventListener('input', debounce(() => applyFilters(), 220));
    if (clearSearchBtn) {
      clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        applyFilters();
      });
    }
  }

  /* ---------- Product page ---------- */
  async function initProductPage() {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    if (!id) {
      document.getElementById('detailInfo').innerHTML = '<p class="empty-state">Product ID missing.</p>';
      return;
    }
    showDetailLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/${id}`);
      const p = res.data;
      renderProductDetail(p);
    } catch (err) {
      console.error('Failed to fetch product', err);
      document.getElementById('detailInfo').innerHTML = '<p class="empty-state">Failed to load product.</p>';
    } finally {
      showDetailLoading(false);
    }
  }

  function showDetailLoading(flag) {
    const imgWrap = document.getElementById('detailImageWrap');
    const info = document.getElementById('detailInfo');
    if (flag) {
      imgWrap.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
      info.innerHTML = '';
    }
  }

  function renderProductDetail(p) {
    const imgWrap = document.getElementById('detailImageWrap');
    const info = document.getElementById('detailInfo');
    imgWrap.innerHTML = `<img class="detail-image" src="${p.image}" alt="${escapeHtml(p.title)}">`;
    info.innerHTML = `
      <h1>${escapeHtml(p.title)}</h1>
      <div class="detail-price">$${Number(p.price).toFixed(2)}</div>
      <p>${escapeHtml(p.description)}</p>
      <div style="margin-top:16px;display:flex;align-items:center;gap:10px">
        <label style="color:${getComputedStyle(document.documentElement).getPropertyValue('--muted')};font-size:14px">Quantity</label>
        <input id="qtyInput" type="number" min="1" value="1" style="width:80px;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.04);background:transparent;color:inherit">
      </div>
      <div style="margin-top:18px;display:flex;gap:10px">
        <button id="addToCartBtn" class="btn btn-primary">Add to Cart</button>
        <a class="btn btn-ghost" href="index.html#products">Back to Shop</a>
      </div>
    `;

    document.getElementById('addToCartBtn').addEventListener('click', async () => {
      const qty = Math.max(1, Number(document.getElementById('qtyInput').value || 1));
      await addToCart(p, qty);
    });
  }

  /* ---------- Cart logic ---------- */
  function updateCartUI() {
    // count
    const totalCount = Object.values(cart).reduce((s, it) => s + (it.qty || 0), 0);
    cartCountEls.forEach(el => { if (el) el.textContent = totalCount; });

    // items list
    if (cartItemsEl) {
      cartItemsEl.innerHTML = '';
      const frag = document.createDocumentFragment();
      Object.keys(cart).forEach(id => {
        const entry = cart[id];
        const item = document.createElement('div');
        item.className = 'cart-item';
        item.innerHTML = `
          <img src="${entry.product.image}" alt="${escapeHtml(entry.product.title)}">
          <div class="cart-meta" style="flex:1">
            <h4>${truncate(entry.product.title, 50)}</h4>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <div class="qty-controls">
                <button class="icon-btn qty-btn" data-act="dec" data-id="${id}"><i class="fa-solid fa-minus"></i></button>
                <div style="min-width:24px;text-align:center">${entry.qty}</div>
                <button class="icon-btn qty-btn" data-act="inc" data-id="${id}"><i class="fa-solid fa-plus"></i></button>
              </div>
              <div style="min-width:80px;text-align:right;font-weight:700">$${(entry.product.price * entry.qty).toFixed(2)}</div>
            </div>
          </div>
          <div>
            <button class="icon-btn remove-btn" data-id="${id}" title="Remove"><i class="fa-solid fa-trash"></i></button>
          </div>
        `;
        frag.appendChild(item);
      });
      cartItemsEl.appendChild(frag);

      // wire qty and remove handlers
      cartItemsEl.querySelectorAll('.qty-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const id = btn.dataset.id;
          const act = btn.dataset.act;
          if (!cart[id]) return;
          if (act === 'inc') cart[id].qty += 1;
          if (act === 'dec') { cart[id].qty = Math.max(1, cart[id].qty - 1); }
          saveCart(); updateCartUI();
        });
      });
      cartItemsEl.querySelectorAll('.remove-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const id = btn.dataset.id;
          if (cart[id]) {
            delete cart[id];
            saveCart(); updateCartUI();
          }
        });
      });
    }

    // total
    const total = Object.values(cart).reduce((s, it) => s + (it.product.price * it.qty), 0);
    if (cartTotalEl) cartTotalEl.textContent = `$${total.toFixed(2)}`;
  }

  async function addToCartById(id, qty = 1) {
    // try find in allProducts to avoid extra fetch
    let prod = allProducts.find(p => String(p.id) === String(id));
    if (!prod) {
      try {
        const res = await axios.get(`${API_BASE}/${id}`);
        prod = res.data;
      } catch (e) {
        console.error('Failed to fetch product by id', e);
        showToast('Failed to add to cart', true);
        return;
      }
    }
    await addToCart(prod, qty);
  }

  async function addToCart(productObj, qty = 1) {
    const id = String(productObj.id);
    if (!cart[id]) {
      cart[id] = { product: pickProduct(productObj), qty: 0 };
    }
    cart[id].qty += qty;
    saveCart();
    updateCartUI();
    showToast('Added to cart');
    openCartTemporarily();
  }

  function pickProduct(p) {
    // store only necessary fields
    return {
      id: p.id,
      title: p.title,
      price: Number(p.price),
      image: p.image
    };
  }

  function clearCart() {
    if (!confirm('Clear the cart?')) return;
    cart = {};
    saveCart();
    updateCartUI();
  }
  function checkout() {
    if (Object.keys(cart).length === 0) {
      alert('Your cart is empty.');
      return;
    }
    alert('Checkout simulated. Order total: ' + (Object.values(cart).reduce((s, it) => s + it.product.price * it.qty, 0)).toFixed(2));
    cart = {};
    saveCart();
    updateCartUI();
    closeCart();
  }

  function openCart() {
    cartPanel.classList.add('open'); cartPanel.setAttribute('aria-hidden','false');
  }
  function closeCart() {
    cartPanel.classList.remove('open'); cartPanel.setAttribute('aria-hidden','true');
  }
  function openCartTemporarily() {
    openCart();
    setTimeout(() => { closeCart(); }, 1600);
  }

  /* ---------- small UI helpers ---------- */
  function showToast(text, isError = false) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.style.display = 'block';
    toastEl.style.background = isError ? 'rgba(200,40,40,0.96)' : 'linear-gradient(90deg, rgba(30,40,60,0.98), rgba(5,8,15,0.98))';
    setTimeout(()=> { toastEl.style.display = 'none'; }, 1500);
  }

  /* ---------- Product routing helpers ---------- */
  // product.html uses initProductPage() automatically on DOMContentLoaded

  /* ---------- Utilities ---------- */
  function truncate(str, n=80) {
    if (!str) return '';
    return str.length > n ? str.slice(0,n-1) + '…' : str;
  }
  function capitalize(s='') { return s.charAt(0).toUpperCase() + s.slice(1) }
  function escapeHtml(s='') {
    return String(s).replace(/[&<>"'`]/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;', '`':'&#96;'})[m]);
  }
  function debounce(fn, wait=200){ let t; return (...a)=>{ clearTimeout(t); t = setTimeout(()=>fn(...a), wait); }; }
})();
