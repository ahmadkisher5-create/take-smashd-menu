const $ = id => document.getElementById(id);
const num = n => n.toLocaleString('en-US');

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

  // الهوية والصور
  document.title = `${config.brand} | المنيو`;
  $('splashLogo').src = $('logo').src = config.logo;
  $('shop').src = config.shopImage;

  // روابط التواصل
  const acts = [];
  if (config.phone) acts.push(`<a href="tel:${config.phone}" aria-label="اتصال">📞</a>`);
  if (config.whatsapp) acts.push(`<a class="wa" href="https://wa.me/${config.whatsapp}" target="_blank" rel="noopener" aria-label="واتساب">💬</a>`);
  if (config.instagram) acts.push(`<a class="ig" href="${config.instagram}" target="_blank" rel="noopener" aria-label="انستغرام">📷</a>`);
  if (config.location) acts.push(`<a href="${config.location}" target="_blank" rel="noopener" aria-label="الموقع">📍</a>`);
  $('acts').innerHTML = acts.join('');

  // أنواع الطلب
  const orderTypes = config.orderTypes || ['داخل المطعم', 'سفري', 'دليفري'];
  let orderType = orderTypes[0];
  $('types').innerHTML = orderTypes.map((t, idx) => `<button class="${idx === 0 ? 'on' : ''}">${t}</button>`).join('');

  // عرض الأقسام والبطاقات
  $('nav').innerHTML = MENU.map((c, idx) => `<a href="#s${idx}">${c.title}</a>`).join('');
  let gi = 0;
  $('menu').innerHTML = MENU.map((c, ci) => `
    <section id="s${ci}">
      <h2>${c.title}</h2>
      <div class="grid">
        ${c.items.map(it => {
          const i = gi++;
          const out = it.available === false;
          const badge = it.badge ? `<span class="badge">${it.badge}</span>` : '';
          const outTag = out ? `<span class="out-tag">نفذ</span>` : '';
          const minPrice = Math.min(...it.prices.map(p => p[1]));
          return `<article class="card${out ? ' is-out' : ''}" data-i="${i}" data-s="${(it.ar + ' ' + it.en + ' ' + it.desc).toLowerCase()}">
            <div class="pic"><img src="${it.img}" alt="${it.ar}" loading="lazy"></div>
            <h3>${it.ar}${badge}${outTag}</h3>
            <p>${it.desc}</p>
            <div class="foot"><span class="price">${money(minPrice)}</span><button class="plus" type="button" aria-label="إضافة">+</button></div>
          </article>`;
        }).join('')}
      </div>
    </section>
  `).join('');

  // إظهار البطاقات
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } });
  }, { threshold: 0.1 });
  document.querySelectorAll('.card').forEach(c => io.observe(c));

  // بحث فوري
  $('q').addEventListener('input', e => {
    const v = e.target.value.trim().toLowerCase();
    document.querySelectorAll('.card').forEach(c => {
      c.style.display = !v || c.dataset.s.includes(v) ? '' : 'none';
    });
  });

  // السلة والطلب عبر واتساب
  const cart = new Map();
  let curIdx = 0, curSize = 0, curQty = 1;

  const updateBar = () => {
    let q = 0, s = 0;
    cart.forEach(x => { q += x.q; s += all[x.i].prices[x.k][1] * x.q; });
    $('bar').style.display = q > 0 ? 'block' : 'none';
    $('count').textContent = `السلة (${q})`;
    $('sum').textContent = money(s);
  };

  const openProduct = i => {
    curIdx = i; curSize = 0; curQty = 1;
    const it = all[i];
    $('dImg').src = it.img;
    $('dName').textContent = it.ar;
    $('dEn').textContent = it.en;
    $('dDesc').textContent = it.desc;
    $('dSizes').innerHTML = it.prices.length > 1
      ? it.prices.map((p, k) => `<button data-k="${k}" class="${k === 0 ? 'on' : ''}">${p[0]} - ${money(p[1])}</button>`).join('')
      : '';
    const sync = () => {
      $('dQty').textContent = curQty;
      $('addBtn').textContent = `أضف (${money(it.prices[curSize][1] * curQty)})`;
    };
    sync();
    $('dSizes').onclick = e => {
      const btn = e.target.closest('button'); if (!btn) return;
      curSize = +btn.dataset.k;
      [...$('dSizes').children].forEach(b => b.classList.toggle('on', b === btn));
      sync();
    };
    $('more').onclick = () => { curQty++; sync(); };
    $('less').onclick = () => { if (curQty > 1) { curQty--; sync(); } };
    $('addBtn').onclick = () => {
      const key = `${curIdx}-${curSize}`;
      const ex = cart.get(key) || { i: curIdx, k: curSize, q: 0 };
      ex.q += curQty;
      cart.set(key, ex);
      updateBar();
      $('product').close();
    };
    $('product').showModal();
  };

  $('menu').addEventListener('click', e => {
    const card = e.target.closest('.card');
    if (card && !card.classList.contains('is-out')) openProduct(+card.dataset.i);
  });

  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

  $('openCart').onclick = () => {
    let total = 0;
    $('lines').innerHTML = [...cart.values()].map(x => {
      const it = all[x.i], p = it.prices[x.k];
      total += p[1] * x.q;
      return `<div class="row"><span>${it.ar}${p[0] ? ` (${p[0]})` : ''} × ${x.q}</span><span class="price">${money(p[1] * x.q)}</span></div>`;
    }).join('');
    $('total').textContent = money(total);
    $('cart').showModal();
  };

  $('types').onclick = e => {
    const btn = e.target.closest('button'); if (!btn) return;
    orderType = btn.textContent;
    [...$('types').children].forEach(b => b.classList.toggle('on', b === btn));
  };

  $('send').onclick = () => {
    const lines = [...cart.values()].map(x => {
      const it = all[x.i], p = it.prices[x.k];
      return `- ${it.ar}${p[0] ? ` (${p[0]})` : ''} × ${x.q} = ${money(p[1] * x.q)}`;
    });
    const text = [
      `طلب جديد - ${config.brand}`,
      `نوع الطلب: ${orderType}`,
      $('name').value ? `الاسم: ${$('name').value}` : '',
      $('table').value ? `الطاولة: ${$('table').value}` : '',
      $('address').value ? `العنوان: ${$('address').value}` : '',
      '',
      ...lines,
      `الإجمالي: ${$('total').textContent}`,
      $('note').value ? `ملاحظات: ${$('note').value}` : ''
    ].filter(Boolean).join('\n');
    open(`https://wa.me/${config.whatsapp}?text=${encodeURIComponent(text)}`, '_blank');
  };

  // Hero slider بسيط
  const heroIds = (config.hero || []).filter(id => id in byId);
  if (heroIds.length) {
    let hi = 0;
    const showHero = idx => {
      const it = all[byId[heroIds[idx]]];
      $('heroImg').src = it.img;
      $('hName').textContent = it.ar;
      $('hDesc').textContent = it.desc;
      $('hPrice').textContent = money(it.prices[0][1]);
      $('hAdd').onclick = () => openProduct(byId[heroIds[idx]]);
    };
    showHero(0);
    setInterval(() => { hi = (hi + 1) % heroIds.length; showHero(hi); }, 4000);
  }
  setTimeout(() => $('splash')?.remove(), 700);
}

init();
