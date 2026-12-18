/**
 * HepsiKomisyon v2 — Ultra-Premium Storefront Controller
 * - GSAP + Lenis single-ticker 60-144 FPS smooth scroll
 * - Zero-layout-thrash 3D perspective tilt with specular glass sheen
 * - Real-photo 48+ product catalog + 4-slide Hero Campaign Slider
 * - VIP & Daily Task Bento Card + Live Commission Ticker
 * - Member Wallet Drawer (Logs, Orders, Withdrawal Request, Deposit Notice)
 * - Instant Principal Refund + Direct Commission + 3-Mode Hybrid Access Engine
 * - Full tr / zh-CN / en multi-language support (defaults to 'tr')
 */
(function () {
  'use strict';

  const DL = window.HBDataLayer;
  const I18N = window.HBI18n;
  const $ = (id) => document.getElementById(id);

  const state = {
    user: null,
    todayStats: { todayCount: 0, todayCommission: 0, totalOrders: 0 },
    products: [],
    assignments: [],
    orders: [],
    siteSettings: null,
    filterTab: 'all', // all | purchasable | assigned
    selectedCategory: 'all',
    searchQuery: '',
    sortBy: 'recommended',
    heroIndex: 0,
    heroTimer: null,
    activeProductId: null,
    walletTab: 'logs',
    lenis: null,
    busyOrderId: null
  };

  function t(key, params) {
    return I18N.t(key, params);
  }

  // ---------------------------------------------------------------------------
  // 1. MOTION ENGINE: GSAP + LENIS + ZERO-LAYOUT-THRASH 3D TILT
  // ---------------------------------------------------------------------------
  function initSmoothMotion() {
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced && typeof window.Lenis === 'function' && typeof window.gsap !== 'undefined') {
      const lenis = new window.Lenis({
        duration: 1.05,
        easing: (x) => Math.min(1, 1.001 - Math.pow(2, -10 * x)),
        smoothWheel: true,
        touchMultiplier: 1.5
      });
      state.lenis = lenis;
      window.gsap.ticker.add((time) => {
        lenis.raf(time * 1000);
      });
      window.gsap.ticker.lagSmoothing(0);
    }

    // 3D Tilt strictly on fine-pointer hover devices and non-reduced-motion
    const canHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (canHover && !prefersReduced) {
      document.querySelectorAll('.tilt-card').forEach((card) => {
        let cachedRect = null;
        const glare = card.querySelector('.tilt-glare');

        card.addEventListener('mouseenter', () => {
          cachedRect = card.getBoundingClientRect();
          if (glare) glare.style.opacity = '1';
        });

        card.addEventListener('mousemove', (ev) => {
          if (!cachedRect) cachedRect = card.getBoundingClientRect();
          const px = (ev.clientX - cachedRect.left) / cachedRect.width;
          const py = (ev.clientY - cachedRect.top) / cachedRect.height;
          const rotY = (px - 0.5) * 6;
          const rotX = (0.5 - py) * 5;
          card.style.transform = `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
          if (glare) {
            glare.style.background = `radial-gradient(circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.22), transparent 58%)`;
          }
        });

        card.addEventListener('mouseleave', () => {
          cachedRect = null;
          card.style.transform = '';
          if (glare) glare.style.opacity = '0';
        });
      });
    }
  }

  function showToast(message, type) {
    const stack = $('toastStack');
    if (!stack) return;
    const item = document.createElement('div');
    item.className = 'toast-item' + (type === 'error' ? ' toast-error' : type === 'info' ? ' toast-info' : '');
    item.textContent = message;
    stack.appendChild(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transform = 'translate3d(24px,0,0)';
      item.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      setTimeout(() => item.remove(), 260);
    }, 4200);
  }

  // ---------------------------------------------------------------------------
  // 2. LOAD & REFRESH ALL STOREFRONT DATA
  // ---------------------------------------------------------------------------
  async function loadAllData() {
    const [user, products, orders, settings] = await Promise.all([
      DL.getCurrentMember(),
      DL.getProducts(false),
      DL.getOrders(),
      DL.getSiteSettings()
    ]);

    state.user = user;
    state.products = products;
    state.orders = orders;
    state.siteSettings = settings;

    if (user) {
      const [assignments, todayStats] = await Promise.all([
        DL.getAssignments(user.id),
        DL.getTodayStatsForUser(user.id)
      ]);
      state.assignments = assignments;
      state.todayStats = todayStats;
    } else {
      state.assignments = [];
      state.todayStats = { todayCount: 0, todayCommission: 0, totalOrders: 0 };
    }

    renderAll();
  }

  function renderAll() {
    document.title = t('store.page_title');
    I18N.applyDOM();
    renderSiteBrandingAndMaintenance();
    renderLiveTicker();
    renderHeaderAndWallet();
    renderCategoryRibbon();
    renderHeroSlider();
    renderVipBento();
    renderAssignedSpotlight();
    renderCatalog();
    positionFilterIndicator();
    if (!$('walletDrawerBackdrop').classList.contains('hidden')) {
      renderWalletDrawerContent();
    }
  }

  // ---------------------------------------------------------------------------
  // 3. BRANDING, MAINTENANCE MODE & LIVE EARNINGS TICKER
  // ---------------------------------------------------------------------------
  function renderSiteBrandingAndMaintenance() {
    const s = state.siteSettings || {};
    const maint = $('maintenanceOverlay');
    if (s.maintenance_mode) {
      maint.classList.remove('hidden');
      if (s.maintenance_message) $('maintenanceMsgText').textContent = s.maintenance_message;
    } else {
      maint.classList.add('hidden');
    }

    if (s.announcement && I18N.getLang() === 'tr') {
      $('topAnnouncementText').textContent = s.announcement;
    } else {
      $('topAnnouncementText').textContent = t('store.top_desc');
    }

    const syncEl = $('syncModeBadge');
    if (syncEl) {
      const label = DL.isSupabaseMode() ? t('common.sync_supabase') : t('common.sync_live');
      syncEl.innerHTML = `<span class="live-dot"></span><span>${DL.escapeHtml(label)}</span>`;
    }
  }

  function renderLiveTicker() {
    const track = $('liveTickerTrack');
    if (!track) return;
    const recent = (state.orders || []).filter((o) => o.status !== 'cancelled').slice(0, 8);
    const items = recent.length
      ? recent.map((o, i) => {
          const maskedUser = 'VIP***' + String((i + 1) * 17).slice(0, 2);
          return t('store.ticker_item', {
            user: maskedUser,
            product: o.product_title.slice(0, 34),
            commission: DL.formatTRY(o.commission_amount)
          });
        })
      : [
          t('store.ticker_item', { user: 'VIP***42', product: 'Apple iPhone 16 Pro Max 1TB', commission: DL.formatTRY(6162.5) }),
          t('store.ticker_item', { user: 'VIP***19', product: 'Rolex Submariner Date 41mm', commission: DL.formatTRY(9500) }),
          t('store.ticker_item', { user: 'VIP***88', product: 'Sony WH-1000XM5 Kulaklık', commission: DL.formatTRY(450) }),
          t('store.ticker_item', { user: 'VIP***31', product: 'Dyson V15 Detect Absolute', commission: DL.formatTRY(1612) })
        ];
    const html = items.map((txt) => `<span class="ticker-item">✦ ${DL.escapeHtml(txt)}</span>`).join('');
    track.innerHTML = html + html; // seamless loop
  }

  // ---------------------------------------------------------------------------
  // 4. HEADER, WALLET CAPSULE & CATEGORY RIBBON
  // ---------------------------------------------------------------------------
  function renderHeaderAndWallet() {
    const u = state.user;
    const bal = u ? DL.formatTRY(u.balance) : '₺0';
    const earn = '+' + DL.formatTRY(state.todayStats.todayCommission || 0);
    const quota = `${state.todayStats.todayCount || 0}/${u ? u.daily_limit : 30}`;

    $('headerBalance').textContent = bal;
    $('headerTodayEarn').textContent = earn;
    $('headerDailyQuota').textContent = quota;

    $('mobileBalance').textContent = bal;
    $('mobileTodayEarn').textContent = earn;
    $('mobileDailyQuota').textContent = quota;

    if (u) {
      $('headerAvatar').textContent = (u.full_name || u.username || 'U').slice(0, 1).toUpperCase();
      $('headerAccountLabel').textContent = u.full_name.split(' ')[0];
      $('accDdHeader').innerHTML = `
        <strong>${DL.escapeHtml(u.full_name)} (@${DL.escapeHtml(u.username)})</strong>
        <span>${DL.escapeHtml(u.vip_level)} · %${u.commission_rate} · ${DL.escapeHtml(I18N.translateAccessMode(u.product_access_mode, true))}</span>
      `;
    } else {
      $('headerAvatar').textContent = '?';
      $('headerAccountLabel').textContent = t('store.login');
      $('accDdHeader').innerHTML = `<strong>${DL.escapeHtml(t('store.login'))}</strong><span>HepsiKomisyon VIP</span>`;
    }
  }

  function renderCategoryRibbon() {
    const el = $('categoryRibbonList');
    if (!el) return;
    const allChip = `<button type="button" class="cat-chip ${state.selectedCategory === 'all' ? 'active' : ''}" data-cat="all">✨ ${DL.escapeHtml(t('store.all_categories'))}</button>`;
    const catChips = DL.CATEGORIES.map(
      (c) =>
        `<button type="button" class="cat-chip ${state.selectedCategory === c.id ? 'active' : ''}" data-cat="${DL.escapeHtml(c.id)}">${c.icon} ${DL.escapeHtml(I18N.translateCategory(c.id))}</button>`
    ).join('');
    el.innerHTML = allChip + catChips;
  }

  // ---------------------------------------------------------------------------
  // 5. HERO CAMPAIGN SLIDER & VIP BENTO CARD
  // ---------------------------------------------------------------------------
  function getResolvedBanners() {
    const raw = (state.siteSettings && Array.isArray(state.siteSettings.banners) && state.siteSettings.banners.length)
      ? state.siteSettings.banners
      : [];
    return raw.map((b) => ({
      ...b,
      tagText: b.tag || (b.tag_key ? t(b.tag_key) : ''),
      titleText: b.title || (b.title_key ? t(b.title_key) : ''),
      subText: b.sub || (b.sub_key ? t(b.sub_key) : ''),
      ctaText: b.cta || (b.cta_key ? t(b.cta_key) : t('hero.slide1_cta'))
    }));
  }

  function renderHeroSlider() {
    const banners = getResolvedBanners();
    if (!banners.length) return;
    if (state.heroIndex >= banners.length) state.heroIndex = 0;

    $('heroSlides').innerHTML = banners
      .map(
        (b, idx) => `
      <div class="hero-slide ${idx === state.heroIndex ? 'active' : ''}" data-slide="${idx}">
        <img class="hero-slide-img" src="${DL.escapeHtml(b.image_url)}" alt="${DL.escapeHtml(b.titleText)}">
        <div class="hero-slide-scrim"></div>
        <div class="hero-slide-content">
          <span class="hero-tag-pill">${DL.escapeHtml(b.tagText)}</span>
          <h1>${DL.escapeHtml(b.titleText)}</h1>
          <p>${DL.escapeHtml(b.subText)}</p>
          <button type="button" class="hero-cta-btn" data-hero-cat="${DL.escapeHtml(b.category || 'all')}">
            ${DL.escapeHtml(b.ctaText)} →
          </button>
        </div>
      </div>`
      )
      .join('');

    $('heroDots').innerHTML = banners
      .map(
        (_b, idx) =>
          `<button type="button" class="slider-dot ${idx === state.heroIndex ? 'active' : ''}" data-dot="${idx}" aria-label="Slide ${idx + 1}"></button>`
      )
      .join('');

    restartHeroProgress();
  }

  function goHeroSlide(idx) {
    const banners = getResolvedBanners();
    if (!banners.length) return;
    state.heroIndex = (idx + banners.length) % banners.length;
    document.querySelectorAll('.hero-slide').forEach((s, i) => s.classList.toggle('active', i === state.heroIndex));
    document.querySelectorAll('.slider-dot').forEach((d, i) => d.classList.toggle('active', i === state.heroIndex));
    restartHeroProgress();
  }

  function restartHeroProgress() {
    if (state.heroTimer) clearInterval(state.heroTimer);
    const fill = $('heroProgressFill');
    if (fill) {
      fill.style.transition = 'none';
      fill.style.width = '0%';
      void fill.offsetWidth;
      fill.style.transition = 'width 6s linear';
      fill.style.width = '100%';
    }
    state.heroTimer = setInterval(() => goHeroSlide(state.heroIndex + 1), 6000);
  }

  function renderVipBento() {
    const box = $('vipBentoContent');
    if (!box) return;
    const u = state.user;

    if (!u) {
      box.innerHTML = `
        <div class="bento-guest-wrap">
          <div class="bento-guest-ico">👑</div>
          <h3>${DL.escapeHtml(t('bento.guest_title'))}</h3>
          <p>${DL.escapeHtml(t('bento.guest_desc'))}</p>
          <button type="button" class="btn-luxury-primary btn-full" id="bentoLoginTrigger">${DL.escapeHtml(t('bento.guest_btn'))}</button>
        </div>
      `;
      const btn = $('bentoLoginTrigger');
      if (btn) btn.onclick = openLoginModal;
      return;
    }

    const used = state.todayStats.todayCount || 0;
    const limit = Number(u.daily_limit || 30);
    const pct = Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
    const circumference = 2 * Math.PI * 40;
    const dashOffset = circumference * (1 - pct / 100);

    box.innerHTML = `
      <div>
        <div class="bento-top">
          <span class="vip-badge-gold">👑 ${DL.escapeHtml(u.vip_level)}</span>
          <span class="bento-mode-pill">${DL.escapeHtml(I18N.translateAccessMode(u.product_access_mode, true))}</span>
        </div>

        <div class="bento-ring-row">
          <div class="progress-ring-box">
            <svg viewBox="0 0 96 96">
              <defs>
                <linearGradient id="vipRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#FF5A00"/>
                  <stop offset="100%" stop-color="#FFD166"/>
                </linearGradient>
              </defs>
              <circle class="ring-bg" cx="48" cy="48" r="40"></circle>
              <circle class="ring-fg" cx="48" cy="48" r="40" stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"></circle>
            </svg>
            <div class="ring-center">
              <strong class="tabular">${used}/${limit}</strong>
              <span>${pct}%</span>
            </div>
          </div>

          <div class="bento-main-bal">
            <span>${DL.escapeHtml(t('store.balance'))}</span>
            <strong class="tabular">${DL.formatTRY(u.balance)}</strong>
            <div class="bento-today-sub tabular">${DL.escapeHtml(t('store.today_earn'))}: +${DL.formatTRY(state.todayStats.todayCommission)}</div>
          </div>
        </div>
      </div>

      <div>
        <div class="bento-mini-grid">
          <div class="bento-mini-cell">
            <span>${DL.escapeHtml(t('bento.total_commission'))}</span>
            <strong class="tabular text-emerald">+${DL.formatTRY(u.total_commission)}</strong>
          </div>
          <div class="bento-mini-cell">
            <span>${DL.escapeHtml(t('bento.frozen_balance'))}</span>
            <strong class="tabular">${DL.formatTRY(u.frozen_balance || 0)}</strong>
          </div>
          <div class="bento-mini-cell">
            <span>${DL.escapeHtml(t('bento.commission_rate'))}</span>
            <strong class="tabular text-orange">%${u.commission_rate}</strong>
          </div>
        </div>

        <div class="bento-actions">
          <button type="button" class="btn-bento-gold" id="bentoOpenWalletBtn">💳 ${DL.escapeHtml(t('bento.quick_wallet'))}</button>
          <button type="button" class="btn-bento-glass" id="bentoOpenWithdrawBtn">🏦 ${DL.escapeHtml(t('bento.quick_withdraw'))}</button>
        </div>
      </div>
    `;

    $('bentoOpenWalletBtn').onclick = () => openWalletDrawer('logs');
    $('bentoOpenWithdrawBtn').onclick = () => openWalletDrawer('withdraw');
  }

  // ---------------------------------------------------------------------------
  // 6. PRODUCT CARD RENDERER (REAL PHOTO + STUDIO LIGHTING + HYBRID ACCESS)
  // ---------------------------------------------------------------------------
  function buildProductCardHtml(product, ev) {
    const discountPct =
      product.old_price && product.old_price > product.price
        ? Math.round(((product.old_price - product.price) / product.old_price) * 100)
        : 0;

    let badgeHtml = '';
    if (ev.isAssigned) {
      badgeHtml += `<span class="glass-badge badge-assigned">⭐ ${DL.escapeHtml(t('card.badge_assigned'))}</span>`;
    }
    if (product.badge === 'flash') {
      badgeHtml += `<span class="glass-badge badge-flash">⚡ ${DL.escapeHtml(t('card.badge_flash'))}</span>`;
    } else if (product.badge === 'vip') {
      badgeHtml += `<span class="glass-badge badge-vip">👑 ${DL.escapeHtml(t('card.badge_vip'))}</span>`;
    } else if (product.badge === 'bestseller') {
      badgeHtml += `<span class="glass-badge badge-bestseller">🔥 ${DL.escapeHtml(t('card.badge_bestseller'))}</span>`;
    }

    const fallbackUri = DL.generateBrandFallback(product.brand, product.title);

    let ctaHtml = '';
    if (!state.user) {
      ctaHtml = `<button type="button" class="btn-buy-login" data-open-login="1">${DL.escapeHtml(t('card.login_to_buy'))}</button>`;
    } else if (ev.isActive) {
      const btnCls = ev.isAssigned ? 'btn-buy-active btn-buy-assigned' : 'btn-buy-active';
      ctaHtml = `<button type="button" class="${btnCls}" data-buy-id="${DL.escapeHtml(product.id)}">${DL.escapeHtml(t('card.buy_now'))}</button>`;
    } else {
      ctaHtml = `<button type="button" class="btn-buy-locked" disabled>🔒 ${DL.escapeHtml(ev.lockLabel)}</button>`;
    }

    const noteHtml =
      ev.isAssigned && ev.assignment && ev.assignment.note
        ? `<div class="pc-assigned-note">📌 ${DL.escapeHtml(ev.assignment.note)}</div>`
        : '';

    return `
      <article class="product-card ${ev.isAssigned ? 'is-assigned' : ''} ${!ev.isActive && state.user ? 'is-locked' : ''}" data-product-id="${DL.escapeHtml(product.id)}">
        <div class="pc-media" data-detail-id="${DL.escapeHtml(product.id)}">
          <img
            class="pc-img"
            src="${DL.escapeHtml(product.image_url)}"
            alt="${DL.escapeHtml(product.title)}"
            loading="eager"
            onerror="this.onerror=null;this.src='${fallbackUri}'"
          >
          <div class="pc-badges-top">
            <div class="pc-badge-col">${badgeHtml}</div>
            ${discountPct > 0 ? `<span class="glass-badge badge-discount tabular">-%${discountPct}</span>` : ''}
          </div>
          <span class="pc-comm-float tabular">+${DL.formatTRY(ev.commissionAmount)} (%${ev.effectiveCommissionRate})</span>
        </div>

        <div class="pc-body">
          <div class="pc-meta-top">
            <span class="pc-brand">${DL.escapeHtml(product.brand)}</span>
            <span class="pc-rating tabular"><span class="star">★</span> ${Number(product.rating || 4.8).toFixed(1)} (${product.review_count || 120})</span>
          </div>

          <h3 class="pc-title" data-detail-id="${DL.escapeHtml(product.id)}">${DL.escapeHtml(product.title)}</h3>

          <div class="pc-price-row">
            <strong class="pc-price tabular">${DL.formatTRY(product.price)}</strong>
            ${product.old_price > product.price ? `<span class="pc-old-price tabular">${DL.formatTRY(product.old_price)}</span>` : ''}
          </div>

          <div class="pc-refund-strip">
            <span>⚡ ${DL.escapeHtml(t('card.instant_refund'))}</span>
            <strong class="tabular">+${DL.formatTRY(ev.commissionAmount)}</strong>
          </div>

          ${noteHtml}

          <div class="pc-cta-wrap">${ctaHtml}</div>
        </div>
      </article>
    `;
  }

  function renderAssignedSpotlight() {
    const sec = $('assignedSection');
    const grid = $('assignedProductsGrid');
    if (!sec || !grid) return;
    if (!state.user) {
      sec.classList.add('hidden');
      return;
    }

    const assignedItems = state.products
      .map((p) => ({ p, ev: DL.evaluateProductAccess(state.user, p, state.assignments) }))
      .filter((x) => x.ev.isAssigned)
      .sort((a, b) => Number((b.ev.assignment && b.ev.assignment.priority) || 0) - Number((a.ev.assignment && a.ev.assignment.priority) || 0));

    if (!assignedItems.length) {
      sec.classList.add('hidden');
      return;
    }

    sec.classList.remove('hidden');
    $('assignedCountBadge').textContent = String(assignedItems.length);
    grid.innerHTML = assignedItems.map((x) => buildProductCardHtml(x.p, x.ev)).join('');
  }

  function renderCatalog() {
    const evaluated = state.products.map((p) => ({
      product: p,
      ev: DL.evaluateProductAccess(state.user, p, state.assignments)
    }));

    const purchasableCount = evaluated.filter((x) => x.ev.isActive).length;
    const assignedCount = evaluated.filter((x) => x.ev.isAssigned).length;

    $('countAll').textContent = String(evaluated.length);
    $('countPurchasable').textContent = String(purchasableCount);
    $('countAssigned').textContent = String(assignedCount);

    let list = evaluated.slice();
    if (state.filterTab === 'purchasable') list = list.filter((x) => x.ev.isActive);
    else if (state.filterTab === 'assigned') list = list.filter((x) => x.ev.isAssigned);

    if (state.selectedCategory !== 'all') {
      list = list.filter((x) => x.product.category === state.selectedCategory);
    }

    if (state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      list = list.filter(
        (x) =>
          x.product.title.toLowerCase().includes(q) ||
          x.product.brand.toLowerCase().includes(q) ||
          x.product.category.toLowerCase().includes(q)
      );
    }

    // Sorting
    if (state.sortBy === 'price_asc') {
      list.sort((a, b) => a.product.price - b.product.price);
    } else if (state.sortBy === 'price_desc') {
      list.sort((a, b) => b.product.price - a.product.price);
    } else if (state.sortBy === 'commission_desc') {
      list.sort((a, b) => b.ev.commissionAmount - a.ev.commissionAmount);
    } else if (state.sortBy === 'discount_desc') {
      const disc = (p) => (p.old_price > p.price ? (p.old_price - p.price) / p.old_price : 0);
      list.sort((a, b) => disc(b.product) - disc(a.product));
    } else {
      // Recommended: Assigned first, then active purchasable, then price ascending
      list.sort((a, b) => {
        if (a.ev.isAssigned !== b.ev.isAssigned) return a.ev.isAssigned ? -1 : 1;
        if (a.ev.isActive !== b.ev.isActive) return a.ev.isActive ? -1 : 1;
        return a.product.price - b.product.price;
      });
    }

    $('catalogResultsMeta').textContent = t('store.results_count', { count: list.length });

    // Active filter chips
    const chips = [];
    if (state.selectedCategory !== 'all') {
      chips.push(`<span class="af-chip">${DL.escapeHtml(I18N.translateCategory(state.selectedCategory))} <button type="button" data-clear-cat="1">✕</button></span>`);
    }
    if (state.searchQuery.trim()) {
      chips.push(`<span class="af-chip">"${DL.escapeHtml(state.searchQuery.trim())}" <button type="button" data-clear-search="1">✕</button></span>`);
    }
    const chipRow = $('activeFilterRow');
    if (chips.length) {
      chipRow.classList.remove('hidden');
      chipRow.innerHTML = chips.join('');
    } else {
      chipRow.classList.add('hidden');
      chipRow.innerHTML = '';
    }

    const grid = $('productsGrid');
    const empty = $('emptyCatalogBox');
    if (!list.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
    } else {
      empty.classList.add('hidden');
      grid.innerHTML = list.map((x) => buildProductCardHtml(x.product, x.ev)).join('');
    }
  }

  function positionFilterIndicator() {
    const wrap = $('filterTabsWrap');
    const ind = $('tabSliderIndicator');
    if (!wrap || !ind) return;
    const active = wrap.querySelector('.filter-tab.active');
    if (!active) return;
    const wrapRect = wrap.getBoundingClientRect();
    const btnRect = active.getBoundingClientRect();
    const x = btnRect.left - wrapRect.left - 5;
    ind.style.width = `${btnRect.width}px`;
    ind.style.transform = `translate3d(${x}px, 0, 0)`;
  }

  // ---------------------------------------------------------------------------
  // 7. ORDER EXECUTION (INSTANT PRINCIPAL REFUND + DIRECT COMMISSION)
  // ---------------------------------------------------------------------------
  async function handleBuyProduct(productId) {
    if (!state.user) {
      openLoginModal();
      return;
    }
    if (state.busyOrderId) return;
    state.busyOrderId = productId;
    try {
      const res = await DL.executeCommissionOrder(state.user.id, productId);
      showToast(
        t('card.order_success', {
          price: DL.formatTRY(res.refunded_amount),
          commission: DL.formatTRY(res.commission_amount)
        }),
        'success'
      );
      closeProductDetail();
      await loadAllData();
    } catch (err) {
      showToast(err.message || 'Order error', 'error');
    } finally {
      state.busyOrderId = null;
    }
  }

  // ---------------------------------------------------------------------------
  // 8. PRODUCT DETAIL MODAL (WITH GALLERY SWITCHER)
  // ---------------------------------------------------------------------------
  function openProductDetail(productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    state.activeProductId = productId;
    const ev = DL.evaluateProductAccess(state.user, product, state.assignments);
    const gallery = Array.isArray(product.gallery) && product.gallery.length ? product.gallery : [product.image_url];
    const fallbackUri = DL.generateBrandFallback(product.brand, product.title);
    const projectedBalance = state.user ? Number(state.user.balance || 0) + ev.commissionAmount : ev.commissionAmount;

    let actionBtn = '';
    if (!state.user) {
      actionBtn = `<button type="button" class="btn-luxury-primary btn-full" id="pdLoginBtn">${DL.escapeHtml(t('card.login_to_buy'))}</button>`;
    } else if (ev.isActive) {
      actionBtn = `<button type="button" class="btn-luxury-primary btn-full" id="pdConfirmBuyBtn">${DL.escapeHtml(t('card.buy_now'))} (+${DL.formatTRY(ev.commissionAmount)})</button>`;
    } else {
      actionBtn = `<button type="button" class="btn-buy-locked" disabled>🔒 ${DL.escapeHtml(ev.lockLabel)}</button>`;
    }

    $('productDetailBody').innerHTML = `
      <div>
        <div class="pd-gallery-main">
          <img id="pdMainImg" src="${DL.escapeHtml(gallery[0])}" alt="${DL.escapeHtml(product.title)}" onerror="this.onerror=null;this.src='${fallbackUri}'">
        </div>
        ${gallery.length > 1 ? `
          <div class="pd-thumbs">
            ${gallery.map((g, i) => `<button type="button" class="pd-thumb ${i === 0 ? 'active' : ''}" data-thumb-src="${DL.escapeHtml(g)}"><img src="${DL.escapeHtml(g)}" alt=""></button>`).join('')}
          </div>` : ''}
      </div>
      <div class="pd-info">
        <div class="pc-meta-top">
          <span class="pc-brand">${DL.escapeHtml(product.brand)} · ${DL.escapeHtml(I18N.translateCategory(product.category))}</span>
          <span class="pc-rating tabular"><span class="star">★</span> ${Number(product.rating || 4.8).toFixed(1)} (${product.review_count || 120})</span>
        </div>
        <h2>${DL.escapeHtml(product.title)}</h2>
        <div class="pc-price-row">
          <strong class="pc-price tabular">${DL.formatTRY(product.price)}</strong>
          ${product.old_price > product.price ? `<span class="pc-old-price tabular">${DL.formatTRY(product.old_price)}</span>` : ''}
        </div>
        <div class="pd-calc-card">
          <div class="pd-calc-row">
            <span>${DL.escapeHtml(t('modal.price_label'))}</span>
            <strong class="tabular">${DL.formatTRY(product.price)}</strong>
          </div>
          <div class="pd-calc-row highlight">
            <span>${DL.escapeHtml(t('modal.commission_label'))} (%${ev.effectiveCommissionRate})</span>
            <strong class="tabular">+${DL.formatTRY(ev.commissionAmount)}</strong>
          </div>
          ${state.user ? `
          <div class="pd-calc-row">
            <span>${DL.escapeHtml(t('modal.balance_after'))}</span>
            <strong class="tabular">${DL.formatTRY(projectedBalance)}</strong>
          </div>` : ''}
        </div>
        <div class="pd-zero-ship">⚡ ${DL.escapeHtml(t('modal.no_shipping_note'))}</div>
        ${actionBtn}
      </div>
    `;

    $('productDetailModal').classList.remove('hidden');
    if (state.lenis) state.lenis.stop();

    document.querySelectorAll('.pd-thumb').forEach((btn) => {
      btn.onclick = () => {
        $('pdMainImg').src = btn.getAttribute('data-thumb-src');
        document.querySelectorAll('.pd-thumb').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      };
    });

    const buyBtn = $('pdConfirmBuyBtn');
    if (buyBtn) buyBtn.onclick = () => handleBuyProduct(product.id);
    const lgBtn = $('pdLoginBtn');
    if (lgBtn) lgBtn.onclick = () => { closeProductDetail(); openLoginModal(); };
  }

  function closeProductDetail() {
    $('productDetailModal').classList.add('hidden');
    state.activeProductId = null;
    if (state.lenis) state.lenis.start();
  }

  // ---------------------------------------------------------------------------
  // 9. MEMBER LOGIN MODAL
  // ---------------------------------------------------------------------------
  function openLoginModal() {
    $('memberLoginError').classList.add('hidden');
    $('memberLoginModal').classList.remove('hidden');
    if (state.lenis) state.lenis.stop();
  }

  function closeLoginModal() {
    $('memberLoginModal').classList.add('hidden');
    if (state.lenis) state.lenis.start();
  }

  // ---------------------------------------------------------------------------
  // 10. MEMBER WALLET, LOGS, WITHDRAWAL & DEPOSIT DRAWER
  // ---------------------------------------------------------------------------
  function openWalletDrawer(initialTab) {
    if (!state.user) {
      openLoginModal();
      return;
    }
    state.walletTab = initialTab || 'logs';
    $('walletDrawerBackdrop').classList.remove('hidden');
    if (state.lenis) state.lenis.stop();
    switchWalletTab(state.walletTab);
    renderWalletDrawerContent();
  }

  function closeWalletDrawer() {
    $('walletDrawerBackdrop').classList.add('hidden');
    if (state.lenis) state.lenis.start();
  }

  function switchWalletTab(tab) {
    state.walletTab = tab;
    document.querySelectorAll('.wd-tab').forEach((b) => b.classList.toggle('active', b.getAttribute('data-wd-tab') === tab));
    $('wdPaneLogs').classList.toggle('hidden', tab !== 'logs');
    $('wdPaneOrders').classList.toggle('hidden', tab !== 'orders');
    $('wdPaneWithdraw').classList.toggle('hidden', tab !== 'withdraw');
    $('wdPaneDeposit').classList.toggle('hidden', tab !== 'deposit');
  }

  async function renderWalletDrawerContent() {
    const u = state.user;
    if (!u) return;

    $('wdUserSubtitle').textContent = `${u.full_name} (@${u.username}) · ${u.vip_level}`;
    $('wdAvailableBal').textContent = DL.formatTRY(u.balance);
    $('wdFrozenBal').textContent = DL.formatTRY(u.frozen_balance || 0);
    $('wdTotalComm').textContent = '+' + DL.formatTRY(u.total_commission || 0);

    const [logs, orders, requests] = await Promise.all([
      DL.getWalletLogs({ userId: u.id }),
      DL.getOrders({ userId: u.id }),
      DL.getFinanceRequests({ userId: u.id })
    ]);

    // Logs
    $('wdLogsList').innerHTML = logs.length
      ? logs
          .map((l) => {
            const isPlus = Number(l.amount) >= 0;
            const cls = l.type === 'commission' || l.type === 'admin_deposit' || l.type === 'deposit_approved' ? 'tag-green'
              : l.type === 'principal_refund' ? 'tag-purple'
              : l.type === 'freeze' || l.type === 'withdrawal_request' ? 'tag-gold'
              : 'tag-red';
            return `
              <div class="wd-item">
                <div class="wd-item-top">
                  <span class="wd-type-tag ${cls}">${DL.escapeHtml(I18N.translateLogType(l.type))}</span>
                  <strong class="tabular ${isPlus ? 'text-emerald' : ''}">${isPlus ? '+' : ''}${DL.formatTRY(l.amount)}</strong>
                </div>
                <div class="wd-item-note">${DL.escapeHtml(l.note)}</div>
                <div class="wd-item-time tabular">${DL.formatDateTime(l.created_at)} · ${DL.formatTRY(l.balance_before)} → ${DL.formatTRY(l.balance_after)}</div>
              </div>`;
          })
          .join('')
      : `<div class="wd-item">${DL.escapeHtml(t('common.no_data'))}</div>`;

    // Orders
    $('wdOrdersList').innerHTML = orders.length
      ? orders
          .map(
            (o) => `
          <div class="wd-item">
            <div class="wd-item-top">
              <strong class="tabular">${DL.escapeHtml(o.order_no)}</strong>
              <span class="wd-type-tag ${o.status === 'cancelled' ? 'tag-red' : 'tag-green'}">${DL.escapeHtml(I18N.translateStatus(o.status))}</span>
            </div>
            <div class="wd-item-note"><strong>${DL.escapeHtml(o.product_title)}</strong></div>
            <div class="wd-item-time tabular">${DL.formatTRY(o.product_price)} → +${DL.formatTRY(o.commission_amount)} (%${o.commission_rate}) · ${DL.formatDateTime(o.created_at)}</div>
          </div>`
          )
          .join('')
      : `<div class="wd-item">${DL.escapeHtml(t('common.no_data'))}</div>`;

    // Requests list (shown inside both Withdraw and Deposit tabs)
    const reqHtml = requests.length
      ? requests
          .map((r) => {
            const stCls = r.status === 'approved' ? 'tag-green' : r.status === 'rejected' ? 'tag-red' : 'tag-gold';
            const typeLbl = r.request_type === 'withdrawal' ? t('fin.type_withdraw') : t('fin.type_deposit');
            return `
              <div class="wd-item">
                <div class="wd-item-top">
                  <span><strong>${DL.escapeHtml(r.request_no)}</strong> · ${DL.escapeHtml(typeLbl)}</span>
                  <span class="wd-type-tag ${stCls}">${DL.escapeHtml(I18N.translateStatus(r.status))}</span>
                </div>
                <div class="wd-item-note tabular"><strong>${DL.formatTRY(r.amount)}</strong> · ${DL.escapeHtml(r.method)} · ${DL.escapeHtml(r.account_info)}</div>
                ${r.admin_note ? `<div class="wd-item-note">💬 ${DL.escapeHtml(r.admin_note)}</div>` : ''}
                <div class="wd-item-time">${DL.formatDateTime(r.created_at)}</div>
              </div>`;
          })
          .join('')
      : `<div class="wd-item">${DL.escapeHtml(t('common.no_data'))}</div>`;

    $('wdRequestsList').innerHTML = reqHtml;
    $('dpRequestsList').innerHTML = reqHtml;
  }

  // ---------------------------------------------------------------------------
  // 11. LIVE SEARCH DROPDOWN
  // ---------------------------------------------------------------------------
  function renderSearchDropdown(query) {
    const dd = $('searchDropdown');
    const q = String(query || '').trim().toLowerCase();
    if (!q) {
      dd.classList.add('hidden');
      return;
    }
    const matches = state.products
      .filter((p) => p.title.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      .slice(0, 7);

    dd.classList.remove('hidden');
    if (!matches.length) {
      dd.innerHTML = `<div style="padding:14px;text-align:center;font-size:13px;color:#64748B;">${DL.escapeHtml(t('store.search_empty'))}</div>`;
      return;
    }
    dd.innerHTML = matches
      .map(
        (p) => `
      <button type="button" class="sdd-item" data-sdd-id="${DL.escapeHtml(p.id)}">
        <img class="sdd-thumb" src="${DL.escapeHtml(p.image_url)}" alt="">
        <div class="sdd-info">
          <div class="sdd-title">${DL.escapeHtml(p.title)}</div>
          <div class="sdd-meta">${DL.escapeHtml(p.brand)} · ${DL.escapeHtml(I18N.translateCategory(p.category))}</div>
        </div>
        <strong class="sdd-price tabular">${DL.formatTRY(p.price)}</strong>
      </button>`
      )
      .join('');
  }

  // ---------------------------------------------------------------------------
  // 12. EVENT BINDINGS
  // ---------------------------------------------------------------------------
  function bindEvents() {
    // Language Switcher
    document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        I18N.setLang(btn.getAttribute('data-lang-btn'));
        renderAll();
      });
    });

    // Category Ribbon
    $('categoryRibbonList').addEventListener('click', (ev) => {
      const chip = ev.target.closest('[data-cat]');
      if (!chip) return;
      state.selectedCategory = chip.getAttribute('data-cat');
      renderCategoryRibbon();
      renderCatalog();
    });

    // Hero Slider Arrows, Dots & CTA
    $('heroPrevBtn').addEventListener('click', () => goHeroSlide(state.heroIndex - 1));
    $('heroNextBtn').addEventListener('click', () => goHeroSlide(state.heroIndex + 1));
    $('heroDots').addEventListener('click', (ev) => {
      const dot = ev.target.closest('[data-dot]');
      if (dot) goHeroSlide(parseInt(dot.getAttribute('data-dot'), 10));
    });
    $('heroSlides').addEventListener('click', (ev) => {
      const cta = ev.target.closest('[data-hero-cat]');
      if (!cta) return;
      state.selectedCategory = cta.getAttribute('data-hero-cat') || 'all';
      renderCategoryRibbon();
      renderCatalog();
      $('catalogSection').scrollIntoView({ behavior: 'smooth' });
    });

    // Filter Capsule Tabs
    $('filterTabsWrap').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-filter]');
      if (!btn) return;
      state.filterTab = btn.getAttribute('data-filter');
      document.querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b === btn));
      positionFilterIndicator();
      renderCatalog();
    });

    window.addEventListener('resize', positionFilterIndicator);

    // Sort Select
    $('catalogSortSelect').addEventListener('change', (ev) => {
      state.sortBy = ev.target.value;
      renderCatalog();
    });

    // Active Filter Clear Chips & Empty Reset
    $('activeFilterRow').addEventListener('click', (ev) => {
      if (ev.target.closest('[data-clear-cat]')) {
        state.selectedCategory = 'all';
        renderCategoryRibbon();
        renderCatalog();
      } else if (ev.target.closest('[data-clear-search]')) {
        state.searchQuery = '';
        $('liveSearchInput').value = '';
        $('searchClearBtn').classList.add('hidden');
        renderCatalog();
      }
    });

    $('resetCatalogFiltersBtn').addEventListener('click', () => {
      state.selectedCategory = 'all';
      state.searchQuery = '';
      state.filterTab = 'all';
      $('liveSearchInput').value = '';
      $('searchClearBtn').classList.add('hidden');
      document.querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b.getAttribute('data-filter') === 'all'));
      renderCategoryRibbon();
      renderCatalog();
      positionFilterIndicator();
    });

    // Live Search
    const searchInput = $('liveSearchInput');
    searchInput.addEventListener('input', () => {
      state.searchQuery = searchInput.value;
      $('searchClearBtn').classList.toggle('hidden', !state.searchQuery);
      renderSearchDropdown(state.searchQuery);
      renderCatalog();
    });
    $('searchClearBtn').addEventListener('click', () => {
      searchInput.value = '';
      state.searchQuery = '';
      $('searchClearBtn').classList.add('hidden');
      $('searchDropdown').classList.add('hidden');
      renderCatalog();
    });
    $('searchSubmitBtn').addEventListener('click', () => {
      $('searchDropdown').classList.add('hidden');
      $('catalogSection').scrollIntoView({ behavior: 'smooth' });
    });
    $('searchDropdown').addEventListener('click', (ev) => {
      const item = ev.target.closest('[data-sdd-id]');
      if (!item) return;
      $('searchDropdown').classList.add('hidden');
      openProductDetail(item.getAttribute('data-sdd-id'));
    });

    // Delegated Product Card Actions (both Assigned Spotlight & Catalog Grid)
    const handleCardClick = (ev) => {
      const buyBtn = ev.target.closest('[data-buy-id]');
      if (buyBtn) {
        ev.stopPropagation();
        handleBuyProduct(buyBtn.getAttribute('data-buy-id'));
        return;
      }
      if (ev.target.closest('[data-open-login]')) {
        openLoginModal();
        return;
      }
      const det = ev.target.closest('[data-detail-id]');
      if (det) {
        openProductDetail(det.getAttribute('data-detail-id'));
      }
    };
    $('productsGrid').addEventListener('click', handleCardClick);
    $('assignedProductsGrid').addEventListener('click', handleCardClick);

    // Account Dropdown & Wallet Triggers
    $('walletCapsuleBtn').addEventListener('click', () => openWalletDrawer('logs'));
    $('openWalletDrawerBtn').addEventListener('click', () => openWalletDrawer('logs'));
    $('accountMenuBtn').addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (!state.user) {
        openLoginModal();
        return;
      }
      $('accountDropdown').classList.toggle('hidden');
    });
    document.addEventListener('click', (ev) => {
      if (!ev.target.closest('.account-wrap')) $('accountDropdown').classList.add('hidden');
      if (!ev.target.closest('#searchWrapper')) $('searchDropdown').classList.add('hidden');
    });

    $('ddOpenWalletBtn').addEventListener('click', () => { $('accountDropdown').classList.add('hidden'); openWalletDrawer('logs'); });
    $('ddWithdrawBtn').addEventListener('click', () => { $('accountDropdown').classList.add('hidden'); openWalletDrawer('withdraw'); });
    $('ddFilterAssignedBtn').addEventListener('click', () => {
      $('accountDropdown').classList.add('hidden');
      state.filterTab = 'assigned';
      document.querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b.getAttribute('data-filter') === 'assigned'));
      positionFilterIndicator();
      renderCatalog();
      $('catalogSection').scrollIntoView({ behavior: 'smooth' });
    });
    $('ddSwitchUserBtn').addEventListener('click', () => { $('accountDropdown').classList.add('hidden'); openLoginModal(); });
    $('ddLogoutBtn').addEventListener('click', async () => {
      $('accountDropdown').classList.add('hidden');
      DL.logoutMember();
      await loadAllData();
    });

    // Mobile Dock
    $('dockHomeBtn').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    $('dockAssignedBtn').addEventListener('click', () => {
      state.filterTab = 'assigned';
      document.querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b.getAttribute('data-filter') === 'assigned'));
      positionFilterIndicator();
      renderCatalog();
      $('catalogSection').scrollIntoView({ behavior: 'smooth' });
    });
    $('dockWalletBtn').addEventListener('click', () => openWalletDrawer('logs'));
    $('dockAccountBtn').addEventListener('click', () => (state.user ? openWalletDrawer('withdraw') : openLoginModal()));

    // Modals & Drawer Close
    $('closeProductDetailBtn').addEventListener('click', closeProductDetail);
    $('productDetailModal').addEventListener('click', (ev) => { if (ev.target === $('productDetailModal')) closeProductDetail(); });
    $('closeLoginModalBtn').addEventListener('click', closeLoginModal);
    $('memberLoginModal').addEventListener('click', (ev) => { if (ev.target === $('memberLoginModal')) closeLoginModal(); });
    $('closeWalletDrawerBtn').addEventListener('click', closeWalletDrawer);
    $('walletDrawerBackdrop').addEventListener('click', (ev) => { if (ev.target === $('walletDrawerBackdrop')) closeWalletDrawer(); });

    // Wallet Drawer Tabs
    document.querySelectorAll('.wd-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => switchWalletTab(tabBtn.getAttribute('data-wd-tab')));
    });

    // Member Login Submit + Demo Quick Buttons
    $('memberLoginForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const errBox = $('memberLoginError');
      errBox.classList.add('hidden');
      try {
        await DL.loginMember($('loginUsername').value, $('loginPassword').value);
        closeLoginModal();
        await loadAllData();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    });

    document.querySelectorAll('[data-demo-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        $('loginUsername').value = btn.getAttribute('data-demo-user');
        $('loginPassword').value = btn.getAttribute('data-demo-pass');
        try {
          await DL.loginMember($('loginUsername').value, $('loginPassword').value);
          closeLoginModal();
          await loadAllData();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    // Member Withdrawal Request Form
    $('memberWithdrawForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const errBox = $('wdWithdrawError');
      errBox.classList.add('hidden');
      try {
        await DL.submitWithdrawalRequest(state.user.id, {
          method: $('wdMethod').value,
          account_info: $('wdAccountInfo').value,
          amount: $('wdAmount').value,
          note: $('wdNote').value
        });
        $('wdAmount').value = '';
        $('wdNote').value = '';
        showToast(t('wallet.withdraw_ok'), 'success');
        await loadAllData();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    });

    // Member Deposit Notice Form
    $('memberDepositForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const errBox = $('wdDepositError');
      errBox.classList.add('hidden');
      try {
        await DL.submitDepositNotice(state.user.id, {
          method: $('dpMethod').value,
          amount: $('dpAmount').value,
          account_info: $('dpAccountInfo').value,
          note: $('dpNote').value
        });
        $('dpAmount').value = '';
        $('dpAccountInfo').value = '';
        $('dpNote').value = '';
        showToast(t('wallet.deposit_ok'), 'success');
        await loadAllData();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    });
  }

  // ---------------------------------------------------------------------------
  // 13. BOOTSTRAP
  // ---------------------------------------------------------------------------
  async function boot() {
    I18N.init('tr', 'hb_lang_store');
    await DL.init();
    // Auto-login demo member uye1 on first visit if no session exists so vitrin immediately shines
    if (!localStorage.getItem(window.HB_CONFIG.SESSION_KEY_MEMBER)) {
      try {
        await DL.loginMember('uye1', '123456');
      } catch (_e) {}
    }
    initSmoothMotion();
    bindEvents();
    await loadAllData();
    DL.subscribe(() => {
      loadAllData();
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
