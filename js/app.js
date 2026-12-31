const $ = id => document.getElementById(id);
const num = n => Number(n || 0).toLocaleString('en-US');

// عدّل الأسعار من هنا فقط بعد اعتمادها من المطعم.
const BUILDER_PRICES = {
  protein: { 'لحم': 450, 'دجاج كريسبي': 350 },
  extras: { 'جبنة شيدر': 0, 'جبنة إضافية': 0, 'صوص سماش': 0, 'مايونيز': 0, 'باربكيو': 0, 'سبايسي': 0, 'خس': 0, 'طماطم': 0, 'مخلل': 0, 'بصل': 0 }
};

async function init() {
  const [config, rawMenu] = await Promise.all([
    fetch('data/config.json').then(r => r.json()),
    fetch('data/menu.json').then(r => r.json())
  ]);
  const MENU = rawMenu.filter(cat => cat.visible !== false);
  const currency = config.currency || 'ل.س';
  const money = n => `${num(n)} ${currency}`;
  const all = MENU.flatMap(c => c.items);
  const byId = Object.fromEntries(all.map((it, i) => [it.id, i]));

  document.title = `${config.brand} | المنيو`;
  $('splashLogo').src = $('logo').src = config.logo;
  $('shop').src = config.shopImage;

  const acts = [];
  if (config.phone) acts.push(`<a href="tel:${config.phone}" aria-label="اتصال">📞</a>`);
  if (config.whatsapp) acts.push(`<a class="wa" href="https://wa.me/${config.whatsapp}" target="_blank" rel="noopener" aria-label="واتساب">💬</a>`);
  if (config.instagram) acts.push(`<a class="ig" href="${config.instagram}" target="_blank" rel="noopener" aria-label="انستغرام">📷</a>`);
  if (config.location) acts.push(`<a href="${config.location}" target="_blank" rel="noopener" aria-label="الموقع">📍</a>`);
  $('acts').innerHTML = acts.join('');

  const orderTypes = config.orderTypes || ['داخل المطعم', 'سفري', 'دليفري'];
  let orderType = orderTypes[0];
  $('types').innerHTML = orderTypes.map((t, idx) => `<button class="${idx === 0 ? 'on' : ''}">${t}</button>`).join('');

  $('nav').innerHTML = MENU.map((c, idx) => `<a href="#s${idx}">${c.title}</a>`).join('');
  let gi = 0;
  $('menu').innerHTML = MENU.map((c, ci) => `
    <section id="s${ci}"><h2>${c.title}</h2><div class="grid">
      ${c.items.map(it => {
        const i = gi++;
        const out = it.available === false;
        const badge = it.badge ? `<span class="badge">${it.badge}</span>` : '';
        const outTag = out ? `<span class="out-tag">نفذ</span>` : '';
        const minPrice = Math.min(...it.prices.map(p => p[1]));
        return `<article class="card${out ? ' is-out' : ''}" data-i="${i}" data-s="${(it.ar + ' ' + it.en + ' ' + it.desc).toLowerCase()}">
          <div class="pic"><img src="${it.img}" alt="${it.ar}" loading="lazy"></div><h3>${it.ar}${badge}${outTag}</h3><p>${it.desc}</p>
          <div class="foot"><span class="price">${money(minPrice)}</span><button class="plus" type="button" aria-label="إضافة">+</button></div></article>`;
      }).join('')}
    </div></section>`).join('');

  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); }
  }), { threshold: 0.1 });
  document.querySelectorAll('.card').forEach(c => io.observe(c));
  $('q').addEventListener('input', e => {
    const v = e.target.value.trim().toLowerCase();
    document.querySelectorAll('.card').forEach(c => c.style.display = !v || c.dataset.s.includes(v) ? '' : 'none');
  });

  // السلة تدعم المنتجات العادية والبرغر المخصص.
  const cart = new Map();
  let curIdx = 0, curSize = 0, curQty = 1;
  const itemPrice = x => x.custom ? x.price : all[x.i].prices[x.k][1];
  const itemName = x => x.custom ? x.name : all[x.i].ar;
  const updateBar = () => {
    let q = 0, s = 0;
    cart.forEach(x => { q += x.q; s += itemPrice(x) * x.q; });
    $('bar').style.display = q > 0 ? 'block' : 'none';
    $('count').textContent = `السلة (${q})`;
    $('sum').textContent = money(s);
  };

  const openProduct = i => {
    curIdx = i; curSize = 0; curQty = 1;
    const it = all[i];
    $('dImg').src = it.img; $('dName').textContent = it.ar; $('dEn').textContent = it.en; $('dDesc').textContent = it.desc;
    $('dSizes').innerHTML = it.prices.length > 1 ? it.prices.map((p, k) => `<button data-k="${k}" class="${k === 0 ? 'on' : ''}">${p[0]} - ${money(p[1])}</button>`).join('') : '';
    const sync = () => { $('dQty').textContent = curQty; $('addBtn').textContent = `أضف (${money(it.prices[curSize][1] * curQty)})`; };
    sync();
    $('dSizes').onclick = e => { const btn = e.target.closest('button'); if (!btn) return; curSize = +btn.dataset.k; [...$('dSizes').children].forEach(b => b.classList.toggle('on', b === btn)); sync(); };
    $('more').onclick = () => { curQty++; sync(); };
    $('less').onclick = () => { if (curQty > 1) curQty--; sync(); };
    $('addBtn').onclick = () => {
      const key = `regular-${curIdx}-${curSize}`;
      const ex = cart.get(key) || { i: curIdx, k: curSize, q: 0 };
      ex.q += curQty; cart.set(key, ex); updateBar(); $('product').close();
    };
    $('product').showModal();
  };
  $('menu').addEventListener('click', e => {
    const card = e.target.closest('.card');
    if (card && !card.classList.contains('is-out')) openProduct(+card.dataset.i);
  });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

  // منشئ البرغر
  let builderQty = 1;
  const selectedProtein = () => document.querySelector('input[name="protein"]:checked')?.value || '';
  const selectedExtras = () => [...document.querySelectorAll('#builder input[name="extras"]:checked')].map(el => el.value);
  const calculateBuilder = () => {
    const protein = selectedProtein();
    const extras = selectedExtras();
    const price = (BUILDER_PRICES.protein[protein] || 0) + extras.reduce((sum, name) => sum + (BUILDER_PRICES.extras[name] || 0), 0);
    renderLiveBurger(protein, extras);
    $('builderTotal').textContent = money(price * builderQty);
    $('builderQty').textContent = builderQty;
    $('builderSummary').textContent = protein ? `${protein}${extras.length ? ' • ' + extras.join('، ') : ''}` : 'ابدأ باختيار البروتين';
    $('beefPrice').textContent = money(BUILDER_PRICES.protein['لحم']);
    $('chickenPrice').textContent = money(BUILDER_PRICES.protein['دجاج كريسبي']);
    document.querySelectorAll('#builder input[name="extras"]').forEach(el => {
      const price = BUILDER_PRICES.extras[el.value] || 0;
      el.closest('.builder-option').querySelector('b').textContent = price ? `+${money(price)}` : 'ضمن السعر';
    });
    return { protein, extras, price };
  };

  function renderLiveBurger(protein, extras) {
    const stage = $('liveBurger');
    if (!stage) return;
    stage.querySelectorAll('[data-layer]').forEach(layer => {
      const chosen = extras.includes(layer.dataset.layer);
      layer.classList.toggle('is-visible', chosen);
    });
    const meat = $('liveProtein');
    meat.className = 'burger-layer layer-protein';
    if (protein) meat.classList.add(protein === 'لحم' ? 'is-beef' : 'is-chicken');
    $('burgerHint').textContent = protein || extras.length ? 'شاهد برغرك يتكوّن مع كل اختيار' : 'ابدأ باختيار مكونات برغرك';
  }

  $('openBuilder').onclick = () => { builderQty = 1; document.querySelectorAll('#builder input').forEach(el => el.checked = false); calculateBuilder(); $('builder').showModal(); };
  $('builder').addEventListener('change', calculateBuilder);
  $('builderPlus').onclick = () => { builderQty++; calculateBuilder(); };
  $('builderMinus').onclick = () => { if (builderQty > 1) builderQty--; calculateBuilder(); };
  $('addCustomBurger').onclick = () => {
    const { protein, extras, price } = calculateBuilder();
    if (!protein) { alert('يرجى اختيار البروتين أولاً'); return; }
    const details = [protein, ...extras];
    const signature = details.join('|');
    const key = `custom-${signature}`;
    const existing = cart.get(key) || { custom: true, name: 'برغر حسب اختيارك', details, price, q: 0 };
    existing.q += builderQty; cart.set(key, existing);
    updateBar(); $('builder').close();
  };

  $('openCart').onclick = () => {
    let total = 0;
    $('lines').innerHTML = [...cart.values()].map(x => {
      const lineTotal = itemPrice(x) * x.q; total += lineTotal;
      if (x.custom) return `<div class="row"><span><b>${x.name}</b><small>${x.details.join(' • ')}</small> × ${x.q}</span><span class="price">${money(lineTotal)}</span></div>`;
      const it = all[x.i], p = it.prices[x.k];
      return `<div class="row"><span>${it.ar}${p[0] ? ` (${p[0]})` : ''} × ${x.q}</span><span class="price">${money(lineTotal)}</span></div>`;
    }).join('');
    $('total').textContent = money(total); $('cart').showModal();
  };
  $('types').onclick = e => {
    const btn = e.target.closest('button'); if (!btn) return;
    orderType = btn.textContent; [...$('types').children].forEach(b => b.classList.toggle('on', b === btn));
  };
  $('send').onclick = () => {
    if (!cart.size) { $('err').textContent = 'أضف المنتجات إلى السلة أولاً.'; return; }
    const lines = [...cart.values()].map(x => x.custom
      ? `- ${x.name}: ${x.details.join('، ')} × ${x.q} = ${money(x.price * x.q)}`
      : `- ${all[x.i].ar}${all[x.i].prices[x.k][0] ? ` (${all[x.i].prices[x.k][0]})` : ''} × ${x.q} = ${money(itemPrice(x) * x.q)}`);
    const message = [
      `طلب جديد - ${config.brand}`, `نوع الطلب: ${orderType}`,
      $('name').value ? `الاسم: ${$('name').value}` : '',
      $('table').value ? `الطاولة: ${$('table').value}` : '',
      $('address').value ? `العنوان: ${$('address').value}` : '', '', ...lines,
      `الإجمالي: ${$('total').textContent}`, $('note').value ? `ملاحظات: ${$('note').value}` : ''
    ].filter(Boolean).join('\n');
    window.open(`https://wa.me/${config.whatsapp}?text=${encodeURIComponent(message)}`, '_blank');
  };

  const heroIds = (config.hero || []).filter(id => id in byId);
  if (heroIds.length) {
    let hi = 0;
    const showHero = idx => {
      const it = all[byId[heroIds[idx]]]; $('heroImg').src = it.img; $('hName').textContent = it.ar;
      $('hDesc').textContent = it.desc; $('hPrice').textContent = money(it.prices[0][1]);
      $('hAdd').onclick = () => openProduct(byId[heroIds[idx]]);
    };
    showHero(0); setInterval(() => { hi = (hi + 1) % heroIds.length; showHero(hi); }, 4000);
  }
  setTimeout(() => $('splash')?.remove(), 700);
}
init().catch(error => { console.error(error); const splash = $('splash'); if (splash) splash.innerHTML = '<b>تعذر تحميل المنيو</b><p>حدّث الصفحة وحاول مرة أخرى.</p>'; });
