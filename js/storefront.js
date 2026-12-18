/**
 * HB Komisyon Platformu — Vitrin (index.html) Uygulama Mantığı
 */
(function () {
  'use strict';

  const DL = window.HBDataLayer;
  const CFG = window.HB_CONFIG || {};

  const state = {
    currentUser: null,
    products: [],
    assignments: [],
    todayStats: { todayCount: 0, todayCommission: 0, totalOrders: 0 },
    filterTab: 'all', // 'all' | 'affordable' | 'assigned'
    selectedCategory: null,
    selectedSubcategory: null,
    searchQuery: '',
    sortBy: 'recommended',
    heroIndex: 0,
    heroTimer: null,
    lastKnownBalance: null,
    lastKnownTodayEarn: null,
    lastKnownAssignedIds: new Set(),
    activeDrawerTab: 'logs',
    megaOpenCategory: null,
    megaCloseTimer: null
  };

  // DOM Yardımcıları
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------------------
  // BAŞLATMA
  // ---------------------------------------------------------------------------
  async function bootstrap() {
    await DL.init();
    updateSyncBadge();
    renderMegaMenuNav();
    renderQuickCircleStrip();
    initHeroSlider();
    bindEvents();

    await refreshAllData({ silent: true });

    // Eğer giriş yapılmamışsa giriş modalını aç
    if (!state.currentUser) {
      openModal('loginModal');
    }

    // Canlı senkronizasyon aboneliği (Admin bakiye/atama yapınca anında günceller)
    DL.subscribe(async (event) => {
      await refreshAllData({ silent: false, event });
    });
  }

  function updateSyncBadge() {
    const el = $('syncModeBadge');
    if (!el) return;
    if (DL.isSupabaseMode()) {
      el.textContent = '● Canlı Supabase Realtime';
    } else {
      el.textContent = '● Anlık Canlı Senkron (Demo)';
    }
  }

  async function refreshAllData(opts) {
    const options = opts || {};
    const prevBalance = state.lastKnownBalance;
    const prevTodayEarn = state.lastKnownTodayEarn;
    const prevAssignedIds = new Set(state.lastKnownAssignedIds);

    state.currentUser = await DL.getCurrentMember();
    state.products = await DL.getProducts(false);

    if (state.currentUser) {
      state.assignments = await DL.getAssignments(state.currentUser.id);
      state.todayStats = await DL.getTodayStatsForUser(state.currentUser.id);
    } else {
      state.assignments = [];
      state.todayStats = { todayCount: 0, todayCommission: 0, totalOrders: 0 };
    }

    const activeAssignedIds = new Set(
      state.assignments
        .filter((a) => a.is_active && (a.usage_type === 'unlimited' || (a.used_count || 0) < (a.max_uses || 1)))
        .map((a) => a.id)
    );

    renderHeaderWallet(prevBalance, prevTodayEarn, !options.silent);
    renderMemberStatusBanner();
    renderAssignedSection();
    renderCatalog();

    // Cüzdan çekmecesi açıksa onu da canlı yenile
    if (!$('walletDrawerBackdrop').classList.contains('hidden')) {
      await renderWalletDrawerContent();
    }

    // Admin tarafından gelen canlı güncellemelerde kullanıcıya bilgi tostu göster
    if (!options.silent && state.currentUser && prevBalance !== null) {
      const currBal = Number(state.currentUser.balance || 0);
      if (Math.abs(currBal - prevBalance) > 0.009) {
        const diff = currBal - prevBalance;
        if (options.event && options.event.meta && options.event.meta.action === 'balance_adjusted') {
          showToast(
            diff > 0
              ? `Bakiyenize ${DL.formatTRY(diff)} yüklendi! Yeni bakiye: ${DL.formatTRY(currBal)}`
              : `Bakiyeniz güncellendi: ${DL.formatTRY(currBal)}`,
            'success'
          );
        }
      }
      // Yeni özel atama geldi mi?
      let newlyAssigned = 0;
      activeAssignedIds.forEach((id) => {
        if (!prevAssignedIds.has(id)) newlyAssigned++;
      });
      if (newlyAssigned > 0 && options.event && options.event.meta && options.event.meta.action === 'product_assigned') {
        showToast('Size özel yeni bir ürün atandı! Vitrinin en üstünden inceleyebilirsiniz.', 'info');
      }
    }

    state.lastKnownBalance = state.currentUser ? Number(state.currentUser.balance || 0) : null;
    state.lastKnownTodayEarn = state.currentUser ? Number(state.todayStats.todayCommission || 0) : null;
    state.lastKnownAssignedIds = activeAssignedIds;
  }

  // ---------------------------------------------------------------------------
  // ANİMASYONLU SAYI ARTIRMA (ÜST BAR BAKİYE & KAZANÇ SAYACI)
  // ---------------------------------------------------------------------------
  function animateValue(el, fromVal, toVal, formatter) {
    if (!el) return;
    if (fromVal === null || fromVal === undefined || Math.abs(toVal - fromVal) < 0.01) {
      el.textContent = formatter(toVal);
      return;
    }
    const duration = 650;
    const start = performance.now();
    function frame(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = fromVal + (toVal - fromVal) * eased;
      el.textContent = formatter(val);
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        el.textContent = formatter(toVal);
      }
    }
    requestAnimationFrame(frame);
  }

  function renderHeaderWallet(prevBal, prevEarn, animate) {
    const u = state.currentUser;
    const bal = u ? Number(u.balance || 0) : 0;
    const earn = u ? Number(state.todayStats.todayCommission || 0) : 0;
    const quotaStr = u ? `${state.todayStats.todayCount}/${u.daily_limit}` : '0/30';

    if (animate && prevBal !== null && Math.abs(bal - prevBal) > 0.009) {
      animateValue($('headerBalance'), prevBal, bal, (v) => DL.formatTRY(v));
      animateValue($('mobileBalance'), prevBal, bal, (v) => DL.formatTRY(v));
      const capsule = $('walletCapsuleBtn');
      if (capsule) {
        capsule.classList.remove('pulse-up');
        void capsule.offsetWidth;
        capsule.classList.add('pulse-up');
      }
    } else {
      $('headerBalance').textContent = DL.formatTRY(bal);
      $('mobileBalance').textContent = DL.formatTRY(bal);
    }

    if (animate && prevEarn !== null && Math.abs(earn - prevEarn) > 0.009) {
      animateValue($('headerTodayEarn'), prevEarn, earn, (v) => '+' + DL.formatTRY(v));
      animateValue($('mobileTodayEarn'), prevEarn, earn, (v) => '+' + DL.formatTRY(v));
    } else {
      $('headerTodayEarn').textContent = '+' + DL.formatTRY(earn);
      $('mobileTodayEarn').textContent = '+' + DL.formatTRY(earn);
    }

    $('headerDailyQuota').textContent = quotaStr;
    $('mobileDailyQuota').textContent = quotaStr;

    if (u) {
      $('headerAccountLabel').textContent = u.username;
      $('mobileLoginQuickBtn').textContent = u.username;
      $('accDdHeader').innerHTML = `
        <strong>${DL.escapeHtml(u.full_name)}</strong>
        <div style="font-size:11.5px;color:#767676;margin-top:2px;">@${DL.escapeHtml(u.username)} · ${DL.escapeHtml(u.vip_level)} · %${u.commission_rate} Komisyon</div>
      `;
      $('ddLogoutBtn').classList.remove('hidden');
    } else {
      $('headerAccountLabel').textContent = 'Giriş Yap';
      $('mobileLoginQuickBtn').textContent = 'Giriş';
      $('accDdHeader').innerHTML = '<strong>Misafir Kullanıcı</strong><div style="font-size:11.5px;color:#767676;">İşlem için üye girişi yapın</div>';
      $('ddLogoutBtn').classList.add('hidden');
    }
  }

  function renderMemberStatusBanner() {
    const banner = $('memberStatusBanner');
    const u = state.currentUser;
    if (!u) {
      banner.classList.add('hidden');
      return;
    }
    const modeInfo = (CFG.ACCESS_MODES && CFG.ACCESS_MODES[u.product_access_mode]) || {
      shortLabel: u.product_access_mode
    };
    const activeCount = state.products.filter(
      (p) => DL.evaluateProductAccess(u, p, state.assignments).isActive
    ).length;

    banner.classList.remove('hidden');
    banner.innerHTML = `
      <div class="msb-left">
        <span class="msb-pill">👤 ${DL.escapeHtml(u.full_name)} (${DL.escapeHtml(u.vip_level)})</span>
        <span class="msb-pill purple">Erişim Modu: ${DL.escapeHtml(modeInfo.shortLabel)}</span>
        <span>Komisyon Oranınız: <strong>%${u.commission_rate}</strong></span>
        <span>•</span>
        <span>Aktif Ürün: <strong>${activeCount} / ${state.products.length}</strong></span>
      </div>
      <div style="font-size:12px;color:#767676;">
        Fiyat Aralığı: <strong>${DL.formatTRY(u.min_product_price)} – ${DL.formatTRY(Math.min(u.balance, u.max_product_price))}</strong>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // KATEGORİ MEGA MENÜ & HIZLI ERİŞİM ŞERİDİ
  // ---------------------------------------------------------------------------
  function renderMegaMenuNav() {
    const navList = $('megaNavList');
    navList.innerHTML = DL.CATEGORIES.map(
      (cat) => `
        <button type="button" class="mega-nav-btn" data-mega-cat="${DL.escapeHtml(cat.id)}">
          <span>${cat.icon}</span>
          <span>${DL.escapeHtml(cat.name)}</span>
        </button>
      `
    ).join('');

    // Mobil kategori listesi
    $('mobileCatList').innerHTML =
      `<button type="button" class="mobile-cat-btn" data-mobile-cat=""><span>🛍️</span> Tüm Kategoriler</button>` +
      DL.CATEGORIES.map(
        (cat) =>
          `<button type="button" class="mobile-cat-btn" data-mobile-cat="${DL.escapeHtml(cat.id)}"><span>${cat.icon}</span> ${DL.escapeHtml(cat.name)}</button>`
      ).join('');
  }

  function showMegaDropdown(catId) {
    clearTimeout(state.megaCloseTimer);
    const cat = DL.CATEGORIES.find((c) => c.id === catId);
    if (!cat) return;
    state.megaOpenCategory = catId;

    const featured = state.products.filter((p) => p.category === catId).slice(0, 2);
    const subLinks = cat.subcategories
      .map(
        (sub) =>
          `<button type="button" class="mega-sub-link" data-mega-sub="${DL.escapeHtml(sub)}" data-mega-parent="${DL.escapeHtml(cat.id)}">${DL.escapeHtml(sub)}</button>`
      )
      .join('');

    const featHtml = featured
      .map((p) => {
        const ev = DL.evaluateProductAccess(state.currentUser, p, state.assignments);
        return `
          <div class="mega-feat-card" data-open-product="${DL.escapeHtml(p.id)}">
            <img src="${p.image_url}" alt="${DL.escapeHtml(p.title)}">
            <div>
              <div style="font-size:11px;font-weight:700;color:#767676;">${DL.escapeHtml(p.brand)}</div>
              <div class="mega-feat-title">${DL.escapeHtml(p.title)}</div>
              <div class="mega-feat-price">${DL.formatTRY(p.price)}</div>
              <div style="font-size:11px;font-weight:700;color:#15803D;">+${DL.formatTRY(ev.commissionAmount)} Komisyon</div>
            </div>
          </div>
        `;
      })
      .join('');

    $('megaDropdownContent').innerHTML = `
      <div>
        <h4 class="mega-sub-title">${cat.icon} ${DL.escapeHtml(cat.name)} Alt Kategorileri</h4>
        <div class="mega-sub-grid">${subLinks}</div>
      </div>
      <div>
        <h4 class="mega-sub-title">🔥 ${DL.escapeHtml(cat.name)} Öne Çıkanlar</h4>
        <div class="mega-featured-cards">${featHtml || '<p style="font-size:13px;color:#767676;">Bu kategoride ürün bulunamadı.</p>'}</div>
      </div>
    `;
    $('megaDropdown').classList.remove('hidden');
  }

  function scheduleMegaClose() {
    clearTimeout(state.megaCloseTimer);
    state.megaCloseTimer = setTimeout(() => {
      $('megaDropdown').classList.add('hidden');
      state.megaOpenCategory = null;
    }, 180);
  }

  function renderQuickCircleStrip() {
    const items = [
      { label: 'Bana Atananlar', icon: '⭐', bg: '#F3E8FF', action: 'filter:assigned' },
      { label: 'Alabileceklerim', icon: '⚡', bg: '#FFF3EB', action: 'filter:affordable' },
      { label: 'Elektronik', icon: '💻', bg: '#EFF6FF', action: 'cat:Elektronik' },
      { label: 'Moda', icon: '👟', bg: '#FDF2F8', action: 'cat:Moda' },
      { label: 'Ev & Yaşam', icon: '🏠', bg: '#ECFDF5', action: 'cat:Ev & Yaşam' },
      { label: 'Kozmetik', icon: '✨', bg: '#FAF5FF', action: 'cat:Kozmetik' },
      { label: 'Oto & Bahçe', icon: '🚗', bg: '#FEFCE8', action: 'cat:Oto & Bahçe' },
      { label: 'Anne & Bebek', icon: '🍼', bg: '#FFF1F2', action: 'cat:Anne & Bebek' },
      { label: 'Spor', icon: '🏋️', bg: '#F0F9FF', action: 'cat:Spor & Outdoor' },
      { label: 'Süpermarket', icon: '🛒', bg: '#FFFBEB', action: 'cat:Süpermarket' }
    ];

    $('quickCircleStrip').innerHTML = items
      .map(
        (it) => `
        <button type="button" class="quick-circle-item" data-qc-action="${DL.escapeHtml(it.action)}">
          <span class="qc-avatar" style="background:${it.bg}">${it.icon}</span>
          <span class="qc-label">${DL.escapeHtml(it.label)}</span>
        </button>
      `
      )
      .join('');
  }

  // ---------------------------------------------------------------------------
  // HERO SLIDER
  // ---------------------------------------------------------------------------
  function initHeroSlider() {
    const slides = document.querySelectorAll('#heroTrack .hero-slide');
    const dotsWrap = $('heroDots');
    dotsWrap.innerHTML = Array.from(slides)
      .map((_, i) => `<button type="button" class="hero-dot ${i === 0 ? 'active' : ''}" data-slide="${i}" aria-label="Slayt ${i + 1}"></button>`)
      .join('');

    const goTo = (idx) => {
      state.heroIndex = (idx + slides.length) % slides.length;
      $('heroTrack').style.transform = `translateX(-${state.heroIndex * 100}%)`;
      dotsWrap.querySelectorAll('.hero-dot').forEach((d, i) => {
        d.classList.toggle('active', i === state.heroIndex);
      });
    };

    $('heroPrev').addEventListener('click', () => goTo(state.heroIndex - 1));
    $('heroNext').addEventListener('click', () => goTo(state.heroIndex + 1));
    dotsWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.hero-dot');
      if (btn) goTo(Number(btn.dataset.slide));
    });

    const startAuto = () => {
      clearInterval(state.heroTimer);
      state.heroTimer = setInterval(() => goTo(state.heroIndex + 1), 5500);
    };
    const slider = $('heroSlider');
    slider.addEventListener('mouseenter', () => clearInterval(state.heroTimer));
    slider.addEventListener('mouseleave', startAuto);
    startAuto();
  }

  // ---------------------------------------------------------------------------
  // ÜRÜN KARTI OLUŞTURMA & VİTRİN RENDER
  // ---------------------------------------------------------------------------
  function buildProductCardHtml(product, evalInfo, options) {
    const opts = options || {};
    const discountPct =
      product.old_price && product.old_price > product.price
        ? Math.round(((product.old_price - product.price) / product.old_price) * 100)
        : 0;

    const cardClasses = ['product-card'];
    if (evalInfo.isAssigned) cardClasses.push('is-assigned');
    if (!evalInfo.isActive) cardClasses.push('is-locked');

    const topLeftBadge = evalInfo.isAssigned
      ? `<span class="badge-assigned">✦ Özel Atama · +%${evalInfo.effectiveCommissionRate} Komisyon</span>`
      : discountPct > 0
      ? `<span class="badge-discount">-%${discountPct}</span>`
      : '';

    const topRightBadge = !evalInfo.isAssigned
      ? `<span class="badge-comm-float">+${DL.formatTRY(evalInfo.commissionAmount)}</span>`
      : '';

    const lockOverlay = !evalInfo.isActive
      ? `
        <div class="pc-lock-overlay">
          <span class="pc-lock-pill ${evalInfo.lockReason === 'insufficient_balance' ? 'insufficient' : 'closed'}">
            🔒 ${DL.escapeHtml(evalInfo.lockLabel || 'Erişim Kapalı')}
          </span>
        </div>
      `
      : '';

    const ctaHtml = evalInfo.isActive
      ? `
        <button type="button" class="pc-buy-btn ${evalInfo.isAssigned ? 'assigned-btn' : ''}" data-quick-buy="${DL.escapeHtml(product.id)}">
          Hemen Al & +${DL.formatTRY(evalInfo.commissionAmount)} Kazan
        </button>
      `
      : `
        <button type="button" class="pc-buy-btn" disabled>
          ${DL.escapeHtml(evalInfo.lockLabel || 'Erişim Kapalı')}
        </button>
      `;

    const starsCount = Math.round(Number(product.rating || 4.8));
    const starsText = '★'.repeat(Math.min(5, starsCount)) + '☆'.repeat(Math.max(0, 5 - starsCount));

    return `
      <article
        class="${cardClasses.join(' ')}"
        data-product-id="${DL.escapeHtml(product.id)}"
        data-product-price="${product.price}"
        data-product-active="${evalInfo.isActive ? 'true' : 'false'}"
        data-product-assigned="${evalInfo.isAssigned ? 'true' : 'false'}"
        data-section="${opts.section || 'main'}"
      >
        <div class="pc-media">
          <div class="pc-top-badges">
            ${topLeftBadge}
            ${topRightBadge}
          </div>
          <img class="pc-img" src="${product.image_url}" alt="${DL.escapeHtml(product.title)}" loading="lazy">
          ${lockOverlay}
        </div>
        <div class="pc-body">
          <div class="pc-brand">${DL.escapeHtml(product.brand)}</div>
          <div class="pc-title">${DL.escapeHtml(product.title)}</div>
          <div class="pc-rating">
            <span class="pc-stars">${starsText}</span>
            <span class="pc-rating-val">${Number(product.rating || 4.8).toFixed(1)}</span>
            <span class="pc-reviews">(${Number(product.review_count || 0).toLocaleString('tr-TR')})</span>
          </div>
          <div class="pc-price-block">
            ${product.old_price > product.price ? `<span class="pc-old-price">${DL.formatTRY(product.old_price)}</span>` : ''}
            <div class="pc-price-row">
              <span class="pc-price">${DL.formatTRY(product.price)}</span>
            </div>
            <div class="pc-commission-line">
              💰 Kazanç: +${DL.formatTRY(evalInfo.commissionAmount)} (%${evalInfo.effectiveCommissionRate})
            </div>
          </div>
          ${ctaHtml}
        </div>
      </article>
    `;
  }

  function renderAssignedSection() {
    const section = $('assignedPrioritySection');
    const grid = $('assignedProductGrid');
    const u = state.currentUser;
    if (!u) {
      section.classList.add('hidden');
      return;
    }

    const assignedEntries = state.products
      .map((p) => ({ product: p, evalInfo: DL.evaluateProductAccess(u, p, state.assignments) }))
      .filter((x) => x.evalInfo.isAssigned);

    if (assignedEntries.length === 0) {
      section.classList.add('hidden');
      return;
    }

    section.classList.remove('hidden');
    $('assignedCountPill').textContent = `${assignedEntries.length} Özel Ürün`;
    grid.innerHTML = assignedEntries
      .map((x) => buildProductCardHtml(x.product, x.evalInfo, { section: 'assigned' }))
      .join('');
  }

  function renderCatalog() {
    const u = state.currentUser;
    const evaluated = state.products.map((p) => ({
      product: p,
      evalInfo: DL.evaluateProductAccess(u, p, state.assignments)
    }));

    // Sekme sayaçları (arama/kategori öncesi genel görünüm)
    $('countAll').textContent = evaluated.length;
    $('countAffordable').textContent = evaluated.filter((x) => x.evalInfo.isActive).length;
    $('countAssigned').textContent = evaluated.filter((x) => x.evalInfo.isAssigned).length;

    // Sekme aktif stili
    document.querySelectorAll('.filter-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === state.filterTab);
    });

    // Aktif kategori rozeti
    const catPill = $('activeCategoryPill');
    if (state.selectedCategory || state.selectedSubcategory || state.searchQuery) {
      const parts = [];
      if (state.selectedCategory) parts.push(state.selectedCategory);
      if (state.selectedSubcategory) parts.push(state.selectedSubcategory);
      if (state.searchQuery) parts.push(`"${state.searchQuery}"`);
      catPill.innerHTML = `${DL.escapeHtml(parts.join(' › '))} <button type="button" id="clearCatFilterBtn" title="Filtreyi kaldır">✕</button>`;
      catPill.classList.remove('hidden');
    } else {
      catPill.classList.add('hidden');
    }

    // Filtreleme
    let list = evaluated;
    if (state.filterTab === 'affordable') {
      list = list.filter((x) => x.evalInfo.isActive);
    } else if (state.filterTab === 'assigned') {
      list = list.filter((x) => x.evalInfo.isAssigned);
    }

    if (state.selectedCategory) {
      list = list.filter((x) => x.product.category === state.selectedCategory);
    }
    if (state.selectedSubcategory) {
      list = list.filter((x) => x.product.subcategory === state.selectedSubcategory);
    }
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      list = list.filter(
        (x) =>
          x.product.title.toLowerCase().includes(q) ||
          x.product.brand.toLowerCase().includes(q) ||
          x.product.category.toLowerCase().includes(q) ||
          (x.product.subcategory || '').toLowerCase().includes(q)
      );
    }

    // Sıralama
    if (state.sortBy === 'price_asc') {
      list = list.slice().sort((a, b) => a.product.price - b.product.price);
    } else if (state.sortBy === 'price_desc') {
      list = list.slice().sort((a, b) => b.product.price - a.product.price);
    } else if (state.sortBy === 'commission_desc') {
      list = list.slice().sort((a, b) => b.evalInfo.commissionAmount - a.evalInfo.commissionAmount);
    } else {
      // Önerilen: önce özel atananlar, sonra aktif olanlar, sonra fiyata göre artan
      list = list.slice().sort((a, b) => {
        if (a.evalInfo.isAssigned !== b.evalInfo.isAssigned) return a.evalInfo.isAssigned ? -1 : 1;
        if (a.evalInfo.isActive !== b.evalInfo.isActive) return a.evalInfo.isActive ? -1 : 1;
        return a.product.price - b.product.price;
      });
    }

    const grid = $('mainProductGrid');
    const empty = $('emptyCatalogState');
    if (list.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      grid.innerHTML = list.map((x) => buildProductCardHtml(x.product, x.evalInfo, { section: 'main' })).join('');
    }
  }

  // ---------------------------------------------------------------------------
  // CANLI ARAMA DROPDOWN
  // ---------------------------------------------------------------------------
  function renderSearchDropdown(query) {
    const dd = $('searchDropdown');
    const q = String(query || '').trim().toLowerCase();
    if (!q) {
      dd.classList.add('hidden');
      return;
    }

    const matchedCats = DL.CATEGORIES.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 4);
    const matchedBrands = Array.from(
      new Set(state.products.map((p) => p.brand).filter((b) => b.toLowerCase().includes(q)))
    ).slice(0, 5);
    const matchedProducts = state.products
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 6);

    if (!matchedCats.length && !matchedBrands.length && !matchedProducts.length) {
      dd.innerHTML = `<div style="padding:14px;text-align:center;font-size:13px;color:#767676;">"${DL.escapeHtml(query)}" için sonuç bulunamadı.</div>`;
      dd.classList.remove('hidden');
      return;
    }

    let html = '';
    if (matchedCats.length || matchedBrands.length) {
      html += `<div class="sd-section-title">Kategoriler & Markalar</div><div class="sd-chips">`;
      matchedCats.forEach((c) => {
        html += `<button type="button" class="sd-chip" data-sd-cat="${DL.escapeHtml(c.id)}">${c.icon} ${DL.escapeHtml(c.name)}</button>`;
      });
      matchedBrands.forEach((b) => {
        html += `<button type="button" class="sd-chip" data-sd-query="${DL.escapeHtml(b)}">🏷️ ${DL.escapeHtml(b)}</button>`;
      });
      html += `</div>`;
    }

    if (matchedProducts.length) {
      html += `<div class="sd-section-title">Ürün Önerileri</div>`;
      matchedProducts.forEach((p) => {
        const ev = DL.evaluateProductAccess(state.currentUser, p, state.assignments);
        html += `
          <button type="button" class="sd-product-item" data-open-product="${DL.escapeHtml(p.id)}">
            <img class="sd-thumb" src="${p.image_url}" alt="">
            <div class="sd-info">
              <div class="sd-title">${DL.escapeHtml(p.title)}</div>
              <div class="sd-meta">
                <span>${DL.escapeHtml(p.brand)}</span>
                <span>•</span>
                <span>${ev.isActive ? '✅ Aktif' : '🔒 ' + DL.escapeHtml(ev.lockLabel)}</span>
              </div>
            </div>
            <div class="sd-price-col">
              <div class="sd-price">${DL.formatTRY(p.price)}</div>
              <div class="sd-comm">+${DL.formatTRY(ev.commissionAmount)}</div>
            </div>
          </button>
        `;
      });
    }

    dd.innerHTML = html;
    dd.classList.remove('hidden');
  }

  // ---------------------------------------------------------------------------
  // ÜRÜN DETAY MODALI & SATIN ALMA AKIŞI
  // ---------------------------------------------------------------------------
  function openProductDetail(productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    const u = state.currentUser;
    const ev = DL.evaluateProductAccess(u, product, state.assignments);
    const currBal = u ? Number(u.balance || 0) : 0;
    const newBal = currBal + ev.commissionAmount;

    $('productDetailBody').innerHTML = `
      <div class="pd-grid">
        <div class="pd-img-box">
          ${ev.isAssigned ? `<div style="position:absolute;top:12px;left:12px;z-index:2;"><span class="badge-assigned">✦ Özel Atama · +%${ev.effectiveCommissionRate} Komisyon</span></div>` : ''}
          <img src="${product.image_url}" alt="${DL.escapeHtml(product.title)}">
        </div>
        <div>
          <span class="pd-brand-tag">${DL.escapeHtml(product.brand)} · ${DL.escapeHtml(product.category)}</span>
          <h2 class="pd-title">${DL.escapeHtml(product.title)}</h2>
          <div class="pc-rating" style="margin-bottom:4px;">
            <span class="pc-stars">★★★★★</span>
            <span class="pc-rating-val">${Number(product.rating || 4.8).toFixed(1)}</span>
            <span class="pc-reviews">(${Number(product.review_count || 0).toLocaleString('tr-TR')} değerlendirme)</span>
          </div>

          <div class="pd-price-line">
            <span class="pd-price-main">${DL.formatTRYExact(product.price)}</span>
            ${product.old_price > product.price ? `<span class="pd-price-old">${DL.formatTRYExact(product.old_price)}</span>` : ''}
          </div>

          <div class="commission-summary-box">
            <h4>Kazanılacak Komisyon Hesap Özeti</h4>
            <div class="cs-row">
              <span>Ürün Tutarı (Anında İade)</span>
              <strong>${DL.formatTRYExact(product.price)}</strong>
            </div>
            <div class="cs-row">
              <span>Uygulanan Komisyon Oranı</span>
              <strong>%${ev.effectiveCommissionRate} ${ev.isAssigned ? '(Özel Atama)' : ''}</strong>
            </div>
            <div class="cs-row highlight">
              <span>Net Komisyon Kazancınız</span>
              <strong>+${DL.formatTRYExact(ev.commissionAmount)}</strong>
            </div>
            <div class="cs-row final-bal">
              <span>İşlem Sonrası Yeni Bakiyeniz</span>
              <strong>${u ? DL.formatTRYExact(newBal) : 'Giriş Gerekli'}</strong>
            </div>
          </div>

          <p class="pd-instant-note">
            ⚡ Kargo, teslimat adresi veya kredi kartı gerektirmez. Onayladığınız anda <strong>${DL.formatTRY(product.price)}</strong> ana tutar iade edilir ve <strong>+${DL.formatTRY(ev.commissionAmount)}</strong> doğrudan bakiyenize eklenir.
          </p>

          ${
            !u
              ? `<button type="button" class="btn-primary-orange btn-full" id="pdLoginBtn">Satın Almak İçin Giriş Yap</button>`
              : ev.isActive
              ? `<button type="button" class="btn-primary-orange btn-full" id="pdConfirmBuyBtn" data-buy-id="${DL.escapeHtml(product.id)}">Satın Al & Komisyon Kazan (+${DL.formatTRY(ev.commissionAmount)})</button>`
              : `<button type="button" class="btn-primary-orange btn-full" disabled>🔒 ${DL.escapeHtml(ev.lockLabel)}</button>`
          }
        </div>
      </div>
    `;

    openModal('productDetailModal');

    const buyBtn = $('pdConfirmBuyBtn');
    if (buyBtn) {
      buyBtn.addEventListener('click', () => handleExecuteOrder(product.id));
    }
    const loginBtn = $('pdLoginBtn');
    if (loginBtn) {
      loginBtn.addEventListener('click', () => {
        closeModal('productDetailModal');
        openModal('loginModal');
      });
    }
  }

  async function handleExecuteOrder(productId) {
    if (!state.currentUser) {
      openModal('loginModal');
      return;
    }

    try {
      const result = await DL.executeCommissionOrder(state.currentUser.id, productId);
      closeModal('productDetailModal');
      await refreshAllData({ silent: false });

      const headline = `Sipariş Onaylandı · ${DL.formatTRY(result.refunded_amount)} Ana Tutar İade Edildi · +${DL.formatTRY(result.commission_amount)} Komisyon Bakiyenize Eklendi`;
      $('orderSuccessHeadline').textContent = headline;
      $('orderSuccessBreakdown').innerHTML = `
        <div class="cs-row">
          <span>Sipariş No</span>
          <strong>${DL.escapeHtml(result.order_no)}</strong>
        </div>
        <div class="cs-row">
          <span>Ürün</span>
          <strong style="max-width:250px;text-align:right;">${DL.escapeHtml(result.product_title)}</strong>
        </div>
        <div class="cs-row">
          <span>Anında İade Edilen Ana Tutar</span>
          <strong>${DL.formatTRYExact(result.refunded_amount)}</strong>
        </div>
        <div class="cs-row highlight">
          <span>Eklenen Komisyon (%${result.commission_rate})</span>
          <strong>+${DL.formatTRYExact(result.commission_amount)}</strong>
        </div>
        <div class="cs-row final-bal">
          <span>Güncel Bakiyeniz</span>
          <strong>${DL.formatTRYExact(result.balance_before)} → ${DL.formatTRYExact(result.balance_after)}</strong>
        </div>
      `;

      openModal('orderSuccessModal');
    } catch (err) {
      showToast(err.message || 'İşlem sırasında bir hata oluştu.', 'error');
    }
  }

  // ---------------------------------------------------------------------------
  // CÜZDAN & İŞLEM GEÇMİŞİ ÇEKMECESİ
  // ---------------------------------------------------------------------------
  async function openWalletDrawer() {
    if (!state.currentUser) {
      openModal('loginModal');
      return;
    }
    $('walletDrawerBackdrop').classList.remove('hidden');
    await renderWalletDrawerContent();
  }

  function closeWalletDrawer() {
    $('walletDrawerBackdrop').classList.add('hidden');
  }

  async function renderWalletDrawerContent() {
    const u = state.currentUser;
    if (!u) return;
    const [logs, orders] = await Promise.all([
      DL.getWalletLogs({ userId: u.id }),
      DL.getOrders({ userId: u.id })
    ]);

    const modeInfo = (CFG.ACCESS_MODES && CFG.ACCESS_MODES[u.product_access_mode]) || { shortLabel: u.product_access_mode };
    $('drawerUserSubtitle').textContent = `${u.full_name} (@${u.username})`;
    $('drawerVipBadge').textContent = u.vip_level;
    $('drawerAccessMode').textContent = modeInfo.shortLabel;
    $('drawerBalance').textContent = DL.formatTRYExact(u.balance);
    $('drawerTotalCommission').textContent = '+' + DL.formatTRYExact(u.total_commission);
    $('drawerTodayCommission').textContent = '+' + DL.formatTRYExact(state.todayStats.todayCommission);
    $('drawerRate').textContent = '%' + u.commission_rate;

    const pct = Math.min(100, Math.round((state.todayStats.todayCount / Math.max(1, u.daily_limit)) * 100));
    $('drawerQuotaText').textContent = `${state.todayStats.todayCount} / ${u.daily_limit}`;
    $('drawerQuotaFill').style.width = `${pct}%`;

    const typeLabels = {
      admin_deposit: 'Admin Yükleme',
      admin_withdraw: 'Admin Düşüm',
      principal_refund: 'Ana Tutar İade',
      commission: 'Komisyon Kazancı'
    };

    $('drawerLogsList').innerHTML = logs.length
      ? logs
          .map((l) => {
            const isRefund = l.type === 'principal_refund';
            const isNeg = Number(l.amount) < 0;
            const amtClass = isRefund ? 'refund' : isNeg ? 'neg' : 'pos';
            const amtPrefix = isRefund ? '↺ ' : isNeg ? '' : '+';
            return `
              <div class="log-card" data-log-type="${DL.escapeHtml(l.type)}">
                <div class="log-card-top">
                  <span class="log-type-badge lt-${DL.escapeHtml(l.type)}">${typeLabels[l.type] || l.type}</span>
                  <span class="log-amount ${amtClass}">${amtPrefix}${DL.formatTRYExact(Math.abs(l.amount))}</span>
                </div>
                <div class="log-note">${DL.escapeHtml(l.note)}</div>
                <div class="log-meta">
                  <span>${DL.formatDateTime(l.created_at)}</span>
                  <span>Bakiye: ${DL.formatTRYExact(l.balance_after)}</span>
                </div>
              </div>
            `;
          })
          .join('')
      : '<div style="text-align:center;padding:24px;color:#767676;font-size:13px;">Henüz cüzdan hareketi bulunmuyor.</div>';

    $('drawerOrdersList').innerHTML = orders.length
      ? orders
          .map(
            (o) => `
            <div class="log-card">
              <div class="log-card-top">
                <span class="log-type-badge ${o.is_assigned_order ? 'lt-principal_refund' : 'lt-commission'}">
                  ${o.is_assigned_order ? '✦ Özel Atama Siparişi' : '✓ Tamamlandı'} · ${DL.escapeHtml(o.order_no)}
                </span>
                <span class="log-amount pos">+${DL.formatTRYExact(o.commission_amount)}</span>
              </div>
              <div class="log-note"><strong>${DL.escapeHtml(o.product_title)}</strong></div>
              <div class="log-meta">
                <span>Tutar: ${DL.formatTRY(o.product_price)} (İade Edildi) · %${o.commission_rate}</span>
                <span>${DL.formatDateTime(o.created_at)}</span>
              </div>
            </div>
          `
          )
          .join('')
      : '<div style="text-align:center;padding:24px;color:#767676;font-size:13px;">Henüz tamamlanan sipariş bulunmuyor.</div>';
  }

  // ---------------------------------------------------------------------------
  // MODAL & TOAST YARDIMCILARI
  // ---------------------------------------------------------------------------
  function openModal(id) {
    const el = $(id);
    if (el) el.classList.remove('hidden');
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.classList.add('hidden');
  }

  function showToast(message, type) {
    const wrap = $('toastContainer');
    const div = document.createElement('div');
    div.className = 'toast ' + (type || 'info');
    div.textContent = message;
    wrap.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s';
      setTimeout(() => div.remove(), 260);
    }, 3600);
  }

  // ---------------------------------------------------------------------------
  // OLAY BAĞLANTILARI
  // ---------------------------------------------------------------------------
  function bindEvents() {
    // Mega Menü Hover & Click
    const megaNav = $('megaNav');
    $('megaNavList').addEventListener('mouseover', (e) => {
      const btn = e.target.closest('.mega-nav-btn');
      if (btn) showMegaDropdown(btn.dataset.megaCat);
    });
    $('megaNavList').addEventListener('click', (e) => {
      const btn = e.target.closest('.mega-nav-btn');
      if (btn) {
        state.selectedCategory = btn.dataset.megaCat;
        state.selectedSubcategory = null;
        $('megaDropdown').classList.add('hidden');
        renderCatalog();
        scrollToCatalog();
      }
    });
    megaNav.addEventListener('mouseleave', scheduleMegaClose);
    $('megaDropdown').addEventListener('mouseenter', () => clearTimeout(state.megaCloseTimer));
    $('megaDropdown').addEventListener('click', (e) => {
      const subBtn = e.target.closest('.mega-sub-link');
      if (subBtn) {
        state.selectedCategory = subBtn.dataset.megaParent;
        state.selectedSubcategory = subBtn.dataset.megaSub;
        $('megaDropdown').classList.add('hidden');
        renderCatalog();
        scrollToCatalog();
        return;
      }
      const featCard = e.target.closest('[data-open-product]');
      if (featCard) {
        $('megaDropdown').classList.add('hidden');
        openProductDetail(featCard.dataset.openProduct);
      }
    });

    // Canlı Arama
    const searchInput = $('liveSearchInput');
    const clearBtn = $('searchClearBtn');
    searchInput.addEventListener('input', () => {
      const v = searchInput.value;
      clearBtn.classList.toggle('hidden', !v);
      renderSearchDropdown(v);
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        state.searchQuery = searchInput.value.trim();
        $('searchDropdown').classList.add('hidden');
        renderCatalog();
        scrollToCatalog();
      }
    });
    $('searchSubmitBtn').addEventListener('click', () => {
      state.searchQuery = searchInput.value.trim();
      $('searchDropdown').classList.add('hidden');
      renderCatalog();
      scrollToCatalog();
    });
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearBtn.classList.add('hidden');
      state.searchQuery = '';
      $('searchDropdown').classList.add('hidden');
      renderCatalog();
    });

    $('searchDropdown').addEventListener('click', (e) => {
      const catChip = e.target.closest('[data-sd-cat]');
      if (catChip) {
        state.selectedCategory = catChip.dataset.sdCat;
        state.selectedSubcategory = null;
        state.searchQuery = '';
        searchInput.value = '';
        $('searchDropdown').classList.add('hidden');
        renderCatalog();
        scrollToCatalog();
        return;
      }
      const qChip = e.target.closest('[data-sd-query]');
      if (qChip) {
        state.searchQuery = qChip.dataset.sdQuery;
        searchInput.value = qChip.dataset.sdQuery;
        clearBtn.classList.remove('hidden');
        $('searchDropdown').classList.add('hidden');
        renderCatalog();
        scrollToCatalog();
        return;
      }
      const prodBtn = e.target.closest('[data-open-product]');
      if (prodBtn) {
        $('searchDropdown').classList.add('hidden');
        openProductDetail(prodBtn.dataset.openProduct);
      }
    });

    // Dışarı tıklayınca dropdown kapat
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#searchWrapper')) {
        $('searchDropdown').classList.add('hidden');
      }
      if (!e.target.closest('.account-menu-wrap')) {
        $('accountDropdown').classList.add('hidden');
      }
    });

    // Hero CTA butonları
    $('heroSlider').addEventListener('click', (e) => {
      const fBtn = e.target.closest('[data-hero-filter]');
      if (fBtn) {
        state.filterTab = fBtn.dataset.heroFilter;
        state.selectedCategory = null;
        state.selectedSubcategory = null;
        renderCatalog();
        scrollToCatalog();
        return;
      }
      const cBtn = e.target.closest('[data-hero-category]');
      if (cBtn) {
        state.selectedCategory = cBtn.dataset.heroCategory;
        state.selectedSubcategory = null;
        renderCatalog();
        scrollToCatalog();
        return;
      }
      const aBtn = e.target.closest('[data-hero-action]');
      if (aBtn && aBtn.dataset.heroAction === 'wallet') {
        openWalletDrawer();
      }
    });

    // Hızlı erişim yuvarlak şerit
    $('quickCircleStrip').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-qc-action]');
      if (!btn) return;
      const [kind, val] = btn.dataset.qcAction.split(':');
      if (kind === 'filter') {
        state.filterTab = val;
        state.selectedCategory = null;
        state.selectedSubcategory = null;
      } else if (kind === 'cat') {
        state.filterTab = 'all';
        state.selectedCategory = val;
        state.selectedSubcategory = null;
      }
      renderCatalog();
      scrollToCatalog();
    });

    // Filtre sekmeleri & sıralama
    document.querySelectorAll('.filter-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filterTab = btn.dataset.filter;
        renderCatalog();
      });
    });

    $('sortSelect').addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderCatalog();
    });

    $('catalogToolbar').addEventListener('click', (e) => {
      if (e.target.id === 'clearCatFilterBtn') {
        state.selectedCategory = null;
        state.selectedSubcategory = null;
        state.searchQuery = '';
        $('liveSearchInput').value = '';
        $('searchClearBtn').classList.add('hidden');
        renderCatalog();
      }
    });

    $('resetFiltersBtn').addEventListener('click', () => {
      state.filterTab = 'all';
      state.selectedCategory = null;
      state.selectedSubcategory = null;
      state.searchQuery = '';
      $('liveSearchInput').value = '';
      $('searchClearBtn').classList.add('hidden');
      renderCatalog();
    });

    // Ürün kartı tıklama (hem özel atama şeridi hem ana vitrin)
    const handleGridClick = (e) => {
      const buyBtn = e.target.closest('[data-quick-buy]');
      if (buyBtn) {
        e.stopPropagation();
        handleExecuteOrder(buyBtn.dataset.quickBuy);
        return;
      }
      const card = e.target.closest('.product-card');
      if (card) {
        openProductDetail(card.dataset.productId);
      }
    };
    $('mainProductGrid').addEventListener('click', handleGridClick);
    $('assignedProductGrid').addEventListener('click', handleGridClick);

    // Header cüzdan & hesap menüsü
    $('walletCapsuleBtn').addEventListener('click', openWalletDrawer);
    $('openWalletDrawerBtn').addEventListener('click', openWalletDrawer);
    $('footerOpenWalletBtn').addEventListener('click', openWalletDrawer);
    $('footerOpenLoginBtn').addEventListener('click', () => openModal('loginModal'));

    $('accountMenuBtn').addEventListener('click', () => {
      if (!state.currentUser) {
        openModal('loginModal');
      } else {
        $('accountDropdown').classList.toggle('hidden');
      }
    });
    $('mobileLoginQuickBtn').addEventListener('click', () => {
      if (!state.currentUser) openModal('loginModal');
      else openWalletDrawer();
    });

    $('ddOpenWalletBtn').addEventListener('click', () => {
      $('accountDropdown').classList.add('hidden');
      openWalletDrawer();
    });
    $('ddFilterAssignedBtn').addEventListener('click', () => {
      $('accountDropdown').classList.add('hidden');
      state.filterTab = 'assigned';
      renderCatalog();
      scrollToCatalog();
    });
    $('ddSwitchUserBtn').addEventListener('click', () => {
      $('accountDropdown').classList.add('hidden');
      openModal('loginModal');
    });
    $('ddLogoutBtn').addEventListener('click', async () => {
      $('accountDropdown').classList.add('hidden');
      DL.logoutMember();
      state.lastKnownBalance = null;
      state.lastKnownTodayEarn = null;
      await refreshAllData({ silent: true });
      showToast('Oturum kapatıldı.', 'info');
      openModal('loginModal');
    });

    // Cüzdan çekmecesi kapatma & sekmeler
    $('closeWalletDrawerBtn').addEventListener('click', closeWalletDrawer);
    $('walletDrawerBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'walletDrawerBackdrop') closeWalletDrawer();
    });
    document.querySelectorAll('.drawer-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeDrawerTab = btn.dataset.drawerTab;
        document.querySelectorAll('.drawer-tab').forEach((b) => b.classList.toggle('active', b === btn));
        $('drawerLogsList').classList.toggle('hidden', state.activeDrawerTab !== 'logs');
        $('drawerOrdersList').classList.toggle('hidden', state.activeDrawerTab !== 'orders');
      });
    });

    // Sipariş başarı modalı butonları
    $('closeSuccessModalBtn').addEventListener('click', () => closeModal('orderSuccessModal'));
    $('successOpenWalletBtn').addEventListener('click', () => {
      closeModal('orderSuccessModal');
      openWalletDrawer();
    });

    // Modal kapatma
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.add('hidden');
      });
    });

    // Üye Giriş Formu
    $('memberLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = $('loginErrorMsg');
      errBox.classList.add('hidden');
      const username = $('loginUsername').value.trim();
      const password = $('loginPassword').value.trim();
      try {
        const user = await DL.loginMember(username, password);
        state.lastKnownBalance = null;
        state.lastKnownTodayEarn = null;
        closeModal('loginModal');
        await refreshAllData({ silent: true });
        showToast(`Hoş geldiniz ${user.full_name}! Güncel bakiyeniz: ${DL.formatTRY(user.balance)}`, 'success');
      } catch (err) {
        errBox.textContent = err.message || 'Giriş başarısız.';
        errBox.classList.remove('hidden');
      }
    });

    document.querySelectorAll('.demo-fill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('loginUsername').value = btn.dataset.demoUser;
        $('loginPassword').value = btn.dataset.demoPass;
        $('loginErrorMsg').classList.add('hidden');
      });
    });

    // Mobil Alt Navigasyon Barı
    $('mobileBottomNav').addEventListener('click', (e) => {
      const btn = e.target.closest('.mbn-item');
      if (!btn) return;
      document.querySelectorAll('.mbn-item').forEach((b) => b.classList.toggle('active', b === btn));
      const action = btn.dataset.mbn;
      if (action === 'home') {
        state.filterTab = 'all';
        state.selectedCategory = null;
        state.selectedSubcategory = null;
        renderCatalog();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (action === 'categories') {
        openModal('mobileCatModal');
      } else if (action === 'affordable') {
        state.filterTab = 'affordable';
        renderCatalog();
        scrollToCatalog();
      } else if (action === 'wallet') {
        openWalletDrawer();
      } else if (action === 'account') {
        openModal('loginModal');
      }
    });

    $('mobileCatList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mobile-cat]');
      if (!btn) return;
      state.selectedCategory = btn.dataset.mobileCat || null;
      state.selectedSubcategory = null;
      closeModal('mobileCatModal');
      renderCatalog();
      scrollToCatalog();
    });
  }

  function scrollToCatalog() {
    const el = $('catalogToolbar');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
