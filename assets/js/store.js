/* =========================================================
   NovaPrint — store.js  (لایه داده و قوانین فروشگاه)

   این سایت سرور ندارد. همه اطلاعات (کاربران، سبد، سفارش‌ها و ...)
   داخل مرورگر در localStorage ذخیره می‌شود و فایل‌های پیوست در IndexedDB.

   این فایل سه بخش دارد:
     ۱) پایگاه داده مرورگر   : خواندن / نوشتن / داده اولیه
     ۲) اعتبارسنجی           : بررسی ورودی‌های کاربر
     ۳) عملیات فروشگاه       : ورود، سبد، سفارش، سفارش اختصاصی، مدیریت

   صفحه‌ها (main.js و pages.js) فقط با window.NovaAPI کار می‌کنند
   و هیچ‌وقت مستقیم به localStorage دست نمی‌زنند.
   ========================================================= */
(() => {
  'use strict';

  /* =======================================================
     ۱) پایگاه داده مرورگر
     ======================================================= */
  const DB_KEY = 'novaprint_db';

  // حساب‌های نمایشی. چون سایت سرور ندارد، این حساب‌ها فقط برای نمایش پروژه هستند.
  const DEMO_USERS = [
    { email: 'admin@novaprint.local', password: 'Admin12345', name: 'مدیر نواپرینت', role: 'admin' },
    { email: 'customer@novaprint.local', password: 'Customer12345', name: 'مشتری نمایشی', role: 'customer' }
  ];

  const currentLang = () => {
    try { return JSON.parse(localStorage.getItem('np_lang')) === 'en' ? 'en' : 'fa'; } catch (_) { return 'fa'; }
  };

  // ساخت خطا با پیام دوزبانه؛ صفحه‌ها فقط error.message را نمایش می‌دهند.
  function fail(en, fa) {
    return new Error(currentLang() === 'en' ? en : (fa || 'اطلاعات نامعتبر است. لطفاً دوباره بررسی کنید.'));
  }

  const newId = prefix => prefix + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();

  // رمز عبور به‌صورت خام ذخیره نمی‌شود؛ فقط هش آن (SHA-256 همراه با salt) نگه داشته می‌شود.
  async function hashPassword(password, salt) {
    const input = salt + ':' + password;
    if (window.crypto && crypto.subtle) {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // مرورگرهای خیلی قدیمی: یک هش ساده جایگزین
    let h = 5381;
    for (let i = 0; i < input.length; i++) h = ((h << 5) + h + input.charCodeAt(i)) >>> 0;
    return 'simple' + h.toString(16);
  }
  const newSalt = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

  // اولین بار که سایت باز می‌شود، داده اولیه از data.js و i18n.js ساخته می‌شود (Seed).
  async function seed() {
    const db = { users: [], categories: [], products: [], cart: [], orders: [], customOrders: [], reviews: [], session: { userId: null } };
    db.categories = window.CATEGORIES.map(c => ({
      id: c.id, icon: c.icon, image: c.image,
      nameFa: window.I18N.fa['cat.' + c.id + '.title'], nameEn: window.I18N.en['cat.' + c.id + '.title']
    }));
    db.products = window.PRODUCTS.map(p => ({ ...p, badge: p.badge || '', stock: 20, active: true }));
    for (const demo of DEMO_USERS) {
      const salt = newSalt();
      db.users.push({ id: newId('U'), email: demo.email, name: demo.name, phone: '', address: '', role: demo.role, salt, passwordHash: await hashPassword(demo.password, salt) });
    }
    return db;
  }

  function load() {
    try { return JSON.parse(localStorage.getItem(DB_KEY)); } catch (_) { return null; }
  }
  function save(db) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
    catch (_) { throw fail('The browser storage is full or disabled.', 'حافظه مرورگر پر یا غیرفعال است.'); }
  }

  // هر عملیات: داده را می‌خواند، کار را انجام می‌دهد و فقط در صورت موفقیت ذخیره می‌کند.
  // اگر وسط کار خطایی رخ دهد هیچ تغییری ذخیره نمی‌شود (همه یا هیچ).
  // عملیات‌ها به نوبت و پشت سر هم اجرا می‌شوند تا دو تغییر هم‌زمان داده یکدیگر را خراب نکنند.
  let queue = Promise.resolve();
  function transaction(work) {
    const run = queue.then(async () => {
      let db = load();
      if (!db) db = await seed();
      const result = await work(db);
      save(db);
      return result;
    });
    queue = run.catch(() => {});
    return run;
  }

  /* ---------- فایل‌های پیوست سفارش اختصاصی (IndexedDB) ---------- */
  function openFiles() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(fail('This browser cannot store attachments.', 'این مرورگر امکان ذخیره فایل پیوست را ندارد.'));
      const open = indexedDB.open('novaprint_files', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('files');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(fail('This browser cannot store attachments.', 'این مرورگر امکان ذخیره فایل پیوست را ندارد.'));
    });
  }
  async function fileAction(mode, action) {
    const idb = await openFiles();
    return new Promise((resolve, reject) => {
      const request = action(idb.transaction('files', mode).objectStore('files'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(fail('The attachment could not be saved.', 'ذخیره فایل پیوست ممکن نشد.'));
    });
  }
  const saveFile = (id, file) => fileAction('readwrite', s => s.put(file, id));
  const readFile = id => fileAction('readonly', s => s.get(id));

  /* =======================================================
     ۲) اعتبارسنجی ورودی‌ها
     ======================================================= */
  function text(value, labelEn, labelFa, min = 1, max = 200) {
    if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max)
      throw fail(`${labelEn} must contain ${min}–${max} characters.`, `${labelFa}: طول متن باید بین ${min} و ${max} نویسه باشد.`);
    return value.trim();
  }
  function integer(value, labelEn, labelFa, min = 0, max = 1000000000) {
    const n = Number(value);
    if (value === '' || value == null || !Number.isSafeInteger(n) || n < min || n > max)
      throw fail(`${labelEn} must be a whole number between ${min} and ${max}.`, `${labelFa} باید عدد صحیح بین ${min} و ${max} باشد.`);
    return n;
  }
  function dimension(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0 || n > 10000) throw fail('Dimensions must be positive and at most 10,000 mm.', 'ابعاد باید مثبت و حداکثر ۱۰۰۰۰ میلی‌متر باشند.');
    return n;
  }
  function oneOf(value, choices) {
    if (!choices.includes(value)) throw fail('Invalid choice.', 'گزینه انتخاب‌شده معتبر نیست.');
    return value;
  }
  function localImage(value) {
    const path = text(value, 'Image path', 'مسیر تصویر');
    if (!/^assets\/img\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(path)) throw fail('Choose an existing image under assets/img.', 'یکی از تصاویر موجود در پوشه assets/img را وارد کنید.');
    return path;
  }
  function identifier(value) {
    const id = text(value, 'Identifier', 'شناسه', 2, 100);
    if (!/^[a-z0-9-]+$/.test(id)) throw fail('Use lowercase letters, digits and dashes for identifiers.', 'شناسه فقط می‌تواند حروف کوچک انگلیسی، عدد و خط تیره باشد.');
    return id;
  }
  function credentials(body, register) {
    const email = text(body.email, 'Email', 'ایمیل', 3, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail('Enter a valid email address.', 'ایمیل معتبر وارد کنید.');
    return { email, password: text(body.password, 'Password', 'رمز عبور', register ? 8 : 1, 128) };
  }
  function productInput(db, b) {
    const category = text(b.category, 'Category', 'دسته‌بندی');
    if (!db.categories.some(c => c.id === category)) throw fail('This category does not exist.', 'این دسته‌بندی وجود ندارد.');
    return {
      category,
      name: { fa: text(b.nameFa, 'Persian name', 'نام فارسی'), en: text(b.nameEn, 'English name', 'نام انگلیسی') },
      desc: { fa: text(b.descFa, 'Persian description', 'توضیح فارسی', 1, 3000), en: text(b.descEn, 'English description', 'توضیح انگلیسی', 1, 3000) },
      time: { fa: text(b.timeFa, 'Persian production time', 'زمان ساخت فارسی'), en: text(b.timeEn, 'English production time', 'زمان ساخت انگلیسی') },
      price: integer(b.price, 'Price', 'قیمت', 1), stock: integer(b.stock, 'Stock', 'موجودی', 0, 100000),
      image: localImage(b.image), material: text(b.material, 'Material', 'متریال'), size: text(b.size, 'Size', 'ابعاد'),
      badge: oneOf(b.badge || '', ['', 'new', 'best']), active: b.active !== false
    };
  }
  function categoryInput(b) {
    return { nameFa: text(b.nameFa, 'Persian name', 'نام فارسی'), nameEn: text(b.nameEn, 'English name', 'نام انگلیسی'), image: localImage(b.image), icon: /^bi-[a-z0-9-]+$/.test(b.icon) ? b.icon : 'bi-box' };
  }

  // بررسی فایل پیوست: نوع مجاز، حداکثر ۲ مگابایت و تطابق محتوای واقعی فایل با پسوند آن.
  async function checkFile(file) {
    const ext = (file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.pdf', '.stl', '.obj'].includes(ext)) throw fail('Unsupported file type.', 'نوع فایل مجاز نیست.');
    if (file.size > 2 * 1024 * 1024) throw fail('Upload one supported file, at most 2 MB.', 'یک فایل مجاز با حجم حداکثر ۲ مگابایت ارسال کنید.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const start = (...values) => values.every((v, i) => bytes[i] === v);
    const content = new TextDecoder().decode(bytes.subarray(0, 200000));
    const triangles = bytes.length >= 84 ? new DataView(bytes.buffer).getUint32(80, true) : -1;
    const valid =
      (['.jpg', '.jpeg'].includes(ext) && start(255, 216, 255)) ||
      (ext === '.png' && start(137, 80, 78, 71, 13, 10, 26, 10)) ||
      (ext === '.pdf' && content.startsWith('%PDF-')) ||
      (ext === '.stl' && (bytes.length === 84 + triangles * 50 || (/^\s*solid\b/i.test(content) && /facet\s+normal/i.test(content)))) ||
      (ext === '.obj' && !bytes.includes(0) && /^v\s+[-+.\d]+\s+[-+.\d]+\s+[-+.\d]+/m.test(content));
    if (!valid) throw fail('File contents do not match the selected format.', 'محتوای فایل با نوع انتخاب‌شده مطابقت ندارد.');
  }

  /* =======================================================
     ۳) عملیات فروشگاه
     ======================================================= */
  const ORDER_STATUSES = ['submitted', 'production', 'completed', 'cancelled'];
  const REQUEST_STATUSES = ['submitted', 'review', 'quote', 'accepted', 'rejected', 'production', 'completed'];

  const publicUser = u => ({ id: u.id, email: u.email, name: u.name, phone: u.phone, address: u.address, role: u.role });
  const requestView = r => ({ ...r, date: r.createdAt, fileUrl: r.fileName ? '#attachment-' + r.id : '' });
  const cartView = db => db.cart.map(row => ({ id: row.productId, qty: row.qty, product: db.products.find(p => p.id === row.productId) })).filter(row => row.product);
  const newestFirst = rows => [...rows].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  function find(list, id, en, fa) {
    const item = list.find(x => x.id === id);
    if (!item) throw fail(en, fa);
    return item;
  }

  // فهرست همه عملیات. هر سطر: روش + مسیر + چه کسی اجازه دارد + تابع انجام کار.
  // access: 'all' همه بازدیدکنندگان | 'user' فقط کاربر واردشده | 'admin' فقط مدیر
  const routes = [
    /* ---------- حساب کاربری ---------- */
    ['GET', '/auth/me', 'all', ({ user }) => (user ? publicUser(user) : null)],
    ['POST', '/auth/register', 'all', async ({ db, body }) => {
      const { email, password } = credentials(body, true);
      const name = text(body.name, 'Full name', 'نام و نام خانوادگی', 2, 100);
      if (db.users.some(u => u.email === email)) throw fail('This email is already in use.', 'این ایمیل قبلاً ثبت شده است.');
      const salt = newSalt();
      // نقش همیشه «مشتری» است؛ هیچ‌کس نمی‌تواند هنگام ثبت‌نام خودش را مدیر کند.
      const user = { id: newId('U'), email, name, phone: '', address: '', role: 'customer', salt, passwordHash: await hashPassword(password, salt) };
      db.users.push(user);
      db.session.userId = user.id;          // سبد مهمان برای کاربر حفظ می‌شود
      return publicUser(user);
    }],
    ['POST', '/auth/login', 'all', async ({ db, body }) => {
      const { email, password } = credentials(body, false);
      const user = db.users.find(u => u.email === email);
      if (!user || user.passwordHash !== await hashPassword(password, user.salt)) throw fail('Incorrect email or password.', 'ایمیل یا رمز عبور اشتباه است.');
      db.session.userId = user.id;
      return publicUser(user);
    }],
    ['POST', '/auth/logout', 'all', ({ db }) => { db.session.userId = null; db.cart = []; return { ok: true }; }],
    ['PATCH', '/profile', 'user', ({ user, body }) => {
      user.name = text(body.name, 'Name', 'نام', 2, 100);
      user.phone = text(body.phone || '', 'Phone', 'تلفن', 0, 40);
      user.address = text(body.address || '', 'Address', 'آدرس', 0, 1000);
      return publicUser(user);
    }],

    /* ---------- کاتالوگ ---------- */
    ['GET', '/categories', 'all', ({ db }) => db.categories],
    ['GET', '/products', 'all', ({ db, user, query }) =>
      db.products.filter(p => p.active || (query.get('all') === '1' && user && user.role === 'admin'))],

    /* ---------- سبد خرید ---------- */
    ['GET', '/cart', 'all', ({ db }) => cartView(db)],
    ['PUT', '/cart/:id', 'all', ({ db, id, body }) => {
      const qty = integer(body.qty, 'Quantity', 'تعداد', 0, 99);
      db.cart = db.cart.filter(row => row.productId !== id);
      if (qty > 0) {
        const product = db.products.find(p => p.id === id);
        if (!product || !product.active) throw fail('Product is unavailable.', 'محصول در دسترس نیست.');
        if (qty > product.stock) throw fail('Not enough stock for this quantity.', 'موجودی برای این تعداد کافی نیست.');
        db.cart.push({ productId: id, qty });
      }
      return cartView(db);
    }],

    /* ---------- سفارش خرید ---------- */
    ['POST', '/orders', 'user', ({ db, user, body }) => {
      const order = {
        id: newId('NP'), userId: user.id, status: 'submitted', payment: 'simulated', createdAt: new Date().toISOString(),
        name: text(body.name, 'Full name', 'نام و نام خانوادگی', 2, 100), phone: text(body.phone, 'Phone', 'شماره تماس', 8, 40),
        address: text(body.address, 'Address', 'آدرس', 5, 1000), postal: text(body.postal, 'Postal code', 'کد پستی', 5, 20),
        total: 0, items: []
      };
      const rows = cartView(db);
      if (!rows.length) throw fail('Your cart is empty.', 'سبد خرید خالی است.');
      for (const row of rows) {
        const product = row.product;
        if (!product.active || row.qty > product.stock) throw fail('A cart product is unavailable or out of stock.', 'یکی از محصولات سبد موجودی کافی ندارد.');
        product.stock -= row.qty;                           // کم کردن موجودی
        order.total += product.price * row.qty;             // قیمت همیشه از اطلاعات محصول خوانده می‌شود
        // نام و قیمت همان لحظه در سفارش کپی می‌شود تا تغییر بعدی قیمت، سفارش قدیمی را عوض نکند.
        order.items.push({ productId: product.id, nameFa: product.name.fa, nameEn: product.name.en, image: product.image, price: product.price, qty: row.qty });
      }
      db.orders.push(order);
      db.cart = [];
      return order;
    }],
    ['GET', '/orders', 'user', ({ db, user }) => newestFirst(db.orders.filter(o => o.userId === user.id))],

    /* ---------- سفارش ساخت اختصاصی ---------- */
    ['POST', '/custom-orders', 'user', async ({ db, user, body }) => {
      const request = {
        id: newId('CR'), userId: user.id, status: 'submitted', quote: null, reviewNote: '', fileName: '', createdAt: new Date().toISOString(),
        name: text(body.name, 'Name', 'نام', 2, 100), contact: text(body.contact, 'Contact', 'شماره تماس', 5, 100),
        title: text(body.title, 'Title', 'نام قطعه', 2, 200), description: text(body.description, 'Description', 'توضیحات', 10, 3000),
        material: oneOf(body.material, ['PLA', 'PLA+', 'PETG', 'ABS', 'Need advice', 'نیاز به مشاوره']),
        length: dimension(body.length), width: dimension(body.width), height: dimension(body.height),
        quantity: integer(body.quantity, 'Quantity', 'تعداد', 1, 999),
        color: text(body.color || '', 'Color', 'رنگ', 0, 100), notes: text(body.notes || '', 'Notes', 'یادداشت', 0, 2000)
      };
      if (body.model instanceof File && body.model.size > 0) {
        await checkFile(body.model);
        await saveFile(request.id, body.model);
        request.fileName = body.model.name.slice(0, 200);
      }
      db.customOrders.push(request);
      return requestView(request);
    }],
    ['GET', '/custom-orders', 'user', ({ db, user }) => newestFirst(db.customOrders.filter(r => r.userId === user.id)).map(requestView)],
    ['PATCH', '/custom-orders/:id/decision', 'user', ({ db, user, id, body }) => {
      const status = oneOf(body.status, ['accepted', 'rejected']);
      const request = db.customOrders.find(r => r.id === id && r.userId === user.id && r.status === 'quote' && r.quote != null);
      if (!request) throw fail('Only your pending quotation can be accepted or declined.', 'فقط پیشنهاد قیمت در انتظار پاسخ قابل تأیید یا رد است.');
      request.status = status;
      return { ok: true };
    }],

    /* ---------- نظرات ---------- */
    ['GET', '/products/:id/reviews', 'all', ({ db, id }) =>
      newestFirst(db.reviews.filter(r => r.productId === id)).map(r => ({ id: r.id, name: (db.users.find(u => u.id === r.userId) || {}).name || '', rating: r.rating, comment: r.comment, createdAt: r.createdAt }))],
    ['POST', '/products/:id/reviews', 'user', ({ db, user, id, body }) => {
      const product = db.products.find(p => p.id === id);
      if (!product || !product.active) throw fail('Product not found.', 'محصول پیدا نشد.');
      const data = { rating: integer(body.rating, 'Rating', 'امتیاز', 1, 5), comment: text(body.comment, 'Comment', 'دیدگاه', 3, 1500), createdAt: new Date().toISOString() };
      // هر کاربر برای هر محصول فقط یک نظر دارد؛ نظر دوم جایگزین قبلی می‌شود.
      const old = db.reviews.find(r => r.productId === id && r.userId === user.id);
      if (old) return Object.assign(old, data);
      const review = { id: newId('R'), productId: id, userId: user.id, ...data };
      db.reviews.push(review);
      return review;
    }],

    /* ---------- پنل مدیریت ---------- */
    ['GET', '/admin/orders', 'admin', ({ db }) => newestFirst(db.orders)],
    ['PATCH', '/admin/orders/:id', 'admin', ({ db, id, body }) => {
      const status = oneOf(body.status, ORDER_STATUSES);
      const order = find(db.orders, id, 'Order not found.', 'سفارش پیدا نشد.');
      if (['cancelled', 'completed'].includes(order.status) && status !== order.status) throw fail('Final orders cannot be reopened.', 'سفارش نهایی‌شده قابل تغییر نیست.');
      if (status === 'cancelled' && order.status !== 'cancelled')       // لغو سفارش موجودی را برمی‌گرداند
        for (const item of order.items) { const p = db.products.find(x => x.id === item.productId); if (p) p.stock += item.qty; }
      order.status = status;
      return order;
    }],
    ['GET', '/admin/custom-orders', 'admin', ({ db }) => newestFirst(db.customOrders).map(requestView)],
    ['PATCH', '/admin/custom-orders/:id', 'admin', ({ db, id, body }) => {
      const status = oneOf(body.status, REQUEST_STATUSES);
      const quote = body.quote === '' || body.quote == null ? null : integer(body.quote, 'Quote', 'قیمت پیشنهادی', 1);
      const reviewNote = text(body.reviewNote || '', 'Review note', 'توضیح تولیدکننده', 0, 2000);
      const request = find(db.customOrders, id, 'Request not found.', 'درخواست پیدا نشد.');
      if (status === 'quote' && quote == null) throw fail('A quoted request must have a proposed price.', 'قیمت پیشنهادی را وارد کنید.');
      if (status === 'accepted' && request.status !== 'accepted') throw fail('Only the customer can accept a quote.', 'فقط مشتری می‌تواند پیشنهاد قیمت را تأیید کند.');
      if (status === 'production' && !['accepted', 'production'].includes(request.status)) throw fail('The customer must accept the quote before production.', 'پیش از شروع تولید، مشتری باید قیمت را تأیید کند.');
      if (status === 'completed' && !['production', 'completed'].includes(request.status)) throw fail('Production must start before completion.', 'پیش از تکمیل، تولید باید شروع شده باشد.');
      Object.assign(request, { status, quote, reviewNote });
      return requestView(request);
    }],
    ['POST', '/admin/products', 'admin', ({ db, body }) => {
      const id = identifier(body.id);
      if (db.products.some(p => p.id === id)) throw fail('This identifier is already in use.', 'این شناسه قبلاً ثبت شده است.');
      const product = { id, ...productInput(db, body) };
      db.products.push(product);
      return product;
    }],
    ['PUT', '/admin/products/:id', 'admin', ({ db, id, body }) =>
      Object.assign(find(db.products, id, 'Product not found.', 'محصول پیدا نشد.'), productInput(db, body))],
    // محصول حذف نمی‌شود، فقط غیرفعال می‌شود تا سفارش‌های قدیمی سالم بمانند.
    ['DELETE', '/admin/products/:id', 'admin', ({ db, id }) => {
      const product = find(db.products, id, 'Product not found.', 'محصول پیدا نشد.');
      product.active = false;
      db.cart = db.cart.filter(row => row.productId !== id);
      return product;
    }],
    ['POST', '/admin/categories', 'admin', ({ db, body }) => {
      const id = identifier(body.id);
      if (db.categories.some(c => c.id === id)) throw fail('This identifier is already in use.', 'این شناسه قبلاً ثبت شده است.');
      const category = { id, ...categoryInput(body) };
      db.categories.push(category);
      return category;
    }],
    ['PUT', '/admin/categories/:id', 'admin', ({ db, id, body }) =>
      Object.assign(find(db.categories, id, 'Category not found.', 'دسته‌بندی پیدا نشد.'), categoryInput(body))],
    ['DELETE', '/admin/categories/:id', 'admin', ({ db, id }) => {
      find(db.categories, id, 'Category not found.', 'دسته‌بندی پیدا نشد.');
      if (db.products.some(p => p.category === id)) throw fail('This category still has products. Move or remove them first.', 'این دسته‌بندی هنوز محصول دارد.');
      db.categories = db.categories.filter(c => c.id !== id);
      return { ok: true };
    }]
  ];

  // مسیر درخواست را با فهرست بالا تطبیق می‌دهد؛ «:id» یعنی هر شناسه‌ای.
  function matchRoute(method, parts) {
    for (const [routeMethod, pattern, access, handler] of routes) {
      const wanted = pattern.split('/').filter(Boolean);
      if (routeMethod !== method || wanted.length !== parts.length) continue;
      let id = null;
      if (wanted.every((piece, i) => (piece === ':id' ? ((id = parts[i]), true) : piece === parts[i]))) return { access, handler, id };
    }
    return null;
  }

  /* =======================================================
     رابطی که صفحه‌ها از آن استفاده می‌کنند: window.NovaAPI
     ======================================================= */
  const api = {
    user: null,   // کاربر واردشده (یا null)
    cart: [],     // ردیف‌های سبد خرید

    async request(url, method = 'GET', body) {
      const [pathPart, queryPart = ''] = url.split('?');
      const parts = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
      const route = matchRoute(method, parts);
      if (!route) throw fail('This action is not available.', 'این عملیات در دسترس نیست.');
      const data = body instanceof FormData ? Object.fromEntries(body) : (body || {});
      return transaction(db => {
        const user = db.users.find(u => u.id === db.session.userId) || null;
        // کنترل دسترسی بر اساس نقش کاربر
        if (route.access !== 'all' && !user) throw fail('Please sign in to continue.', 'برای ادامه وارد حساب کاربری شوید.');
        if (route.access === 'admin' && user.role !== 'admin') throw fail('Administrator access required.', 'دسترسی مدیر لازم است.');
        return route.handler({ db, user, id: route.id, body: data, query: new URLSearchParams(queryPart) });
      });
    },

    setCart(rows) {
      api.cart = rows;
      // به همه بخش‌های صفحه خبر می‌دهد که سبد عوض شده است (الگوی Observer).
      document.dispatchEvent(new CustomEvent('novaprint-cart'));
      return rows;
    },
    async refreshCart() { return api.setCart(await api.request('/cart')); },
    async authenticate(mode, values) {
      api.user = await api.request('/auth/' + mode, 'POST', values);
      await api.refreshCart();
      return api.user;
    },
    async logout() { await api.request('/auth/logout', 'POST', {}); api.user = null; await api.refreshCart(); }
  };

  // تغییرهای سبد پشت سر هم انجام می‌شوند تا کلیک‌های سریع با هم تداخل نکنند.
  let changes = Promise.resolve();
  api.changeCart = (id, delta, absolute = false) => {
    const work = changes.then(async () => {
      const current = (api.cart.find(r => r.id === id) || {}).qty || 0;
      const qty = absolute ? delta : Math.max(0, current + delta);
      return api.setCart(await api.request('/cart/' + encodeURIComponent(id), 'PUT', { qty }));
    });
    changes = work.catch(() => {});
    return work;
  };

  // آماده‌سازی اولیه: کاربر فعلی، محصولات، دسته‌ها و سبد.
  api.ready = (async () => {
    // برای شروع دوباره نمایش، نشانی سایت را با ‎?reset=1‎ باز کنید تا همه داده‌ها به حالت اول برگردد.
    if (new URLSearchParams(location.search).get('reset') === '1') {
      localStorage.removeItem(DB_KEY);
      history.replaceState(null, '', location.pathname);
    }
    api.user = await api.request('/auth/me');
    window.PRODUCTS = await api.request('/products');
    window.CATEGORIES = await api.request('/categories');
    window.CATEGORIES.forEach(c => { window.I18N.fa['cat.' + c.id + '.title'] = c.nameFa; window.I18N.en['cat.' + c.id + '.title'] = c.nameEn; });
    await api.refreshCart();
  })();
  api.ready.catch(() => {});

  // دانلود فایل پیوست سفارش اختصاصی: فقط صاحب درخواست یا مدیر.
  document.addEventListener('click', async event => {
    const link = event.target.closest('a[href^="#attachment-"]');
    if (!link) return;
    event.preventDefault();
    const id = link.getAttribute('href').slice('#attachment-'.length);
    const db = load() || {};
    const request = (db.customOrders || []).find(r => r.id === id);
    const allowed = request && api.user && (api.user.role === 'admin' || api.user.id === request.userId);
    const file = allowed ? await readFile(id).catch(() => null) : null;
    if (!file) return;
    const download = document.createElement('a');
    download.href = URL.createObjectURL(file);
    download.download = request.fileName;
    download.click();
    setTimeout(() => URL.revokeObjectURL(download.href), 1000);
  });

  window.NovaAPI = api;
})();
