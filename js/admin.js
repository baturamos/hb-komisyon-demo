/**
 * HepsiKomisyon v2 — Executive Admin Command Center Controller (8 Modules)
 * - Defaults strictly to 'zh-CN' (简体中文) via HBI18n.init('zh-CN', 'hb_lang_admin')
 * - Zero untranslated strings across all 8 modules, modals, badges, charts & toasts
 * - GSAP + Lenis smooth scroll + zero-layout-thrash 3D KPI tilt
 * - Full CRUD & atomic finance operations with realtime sync to index.html
 */
(function () {
  'use strict';

  const DL = window.HBDataLayer;
  const I18N = window.HBI18n;
  const $ = (id) => document.getElementById(id);

  const state = {
    admin: null,
    activeModule: 'dashboard',
    members: [],
    products: [],
    assignments: [],
    orders: [],
    walletLogs: [],
    financeRequests: [],
    siteSettings: null,
    kpis: null,
    analytics7d: [],
    selectedMemberIds: new Set(),
    selectedProductIdsForAssign: new Set(),
    balOp: 'deposit',
    financeFilter: 'all',
    logsSubtab: 'orders',
    cmsBannersDraft: [],
    cmsVipDraft: [],
    lenis: null
  };

  function t(key, params) {
    return I18N.t(key, params);
  }

  function showToast(msg, isError) {
    const stack = $('admToastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'adm-toast' + (isError ? ' error' : '');
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  // ---------------------------------------------------------------------------
  // 1. MOTION ENGINE: GSAP + LENIS + 3D KPI TILT
  // ---------------------------------------------------------------------------
  function initMotion() {
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced && typeof window.Lenis === 'function' && typeof window.gsap !== 'undefined') {
      const lenis = new window.Lenis({ duration: 1.0, smoothWheel: true });
      state.lenis = lenis;
      window.gsap.ticker.add((time) => lenis.raf(time * 1000));
      window.gsap.ticker.lagSmoothing(0);
    }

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
          card.style.transform = `perspective(900px) rotateX(${((0.5 - py) * 6).toFixed(2)}deg) rotateY(${((px - 0.5) * 6).toFixed(2)}deg)`;
          if (glare) {
            glare.style.background = `radial-gradient(circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.18), transparent 60%)`;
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

  // ---------------------------------------------------------------------------
  // 2. AUTH & SHELL SWITCH
  // ---------------------------------------------------------------------------
  async function checkAuth() {
    state.admin = await DL.getCurrentAdmin();
    const isLogged = Boolean(state.admin);
    $('adminLoginView').classList.toggle('hidden', isLogged);
    $('adminDashboardView').classList.toggle('hidden', !isLogged);
    if (isLogged) {
      await refreshAllData();
    } else {
      applyStaticI18n();
    }
  }

  function applyStaticI18n() {
    document.title = t('admin.page_title');
    I18N.applyDOM();
  }

  // ---------------------------------------------------------------------------
  // 3. LOAD ALL DATA & RENDER ACTIVE VIEWS
  // ---------------------------------------------------------------------------
  async function refreshAllData() {
    const [members, products, assignments, orders, walletLogs, financeRequests, siteSettings, kpis, analytics7d] =
      await Promise.all([
        DL.getMembers(),
        DL.getProducts(true),
        DL.getAssignments(),
        DL.getOrders(),
        DL.getWalletLogs(),
        DL.getFinanceRequests(),
        DL.getSiteSettings(),
        DL.getAdminKPIs(),
        DL.getAnalytics7Days()
      ]);

    state.members = members;
    state.products = products;
    state.assignments = assignments;
    state.orders = orders;
    state.walletLogs = walletLogs;
    state.financeRequests = financeRequests;
    state.siteSettings = siteSettings;
    state.kpis = kpis;
    state.analytics7d = analytics7d;

    renderEverything();
  }

  function renderEverything() {
    applyStaticI18n();
    renderSyncAndBadges();
    renderModule1Dashboard();
    renderModule2Members();
    renderModule3Assignments();
    renderModule4Products();
    renderModule5Finance();
    renderModule6Logs();
    renderModule7Cms();
    renderModule8System();
  }

  function switchModule(modId) {
    state.activeModule = modId;
    document.querySelectorAll('.adm-module').forEach((m) => {
      const active = m.id === 'mod-' + modId;
      m.classList.toggle('hidden', !active);
      m.classList.toggle('active', active);
    });
    document.querySelectorAll('.sb-item').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-module') === modId);
    });
    // Close mobile sidebar if open
    $('admSidebar').classList.remove('mobile-open');
    $('sidebarBackdrop').classList.add('hidden');
  }

  function renderSyncAndBadges() {
    const syncEl = $('adminSyncBadge');
    if (syncEl) {
      const txt = DL.isSupabaseMode() ? t('common.sync_supabase') : t('common.sync_live');
      syncEl.innerHTML = `<span class="sync-dot"></span><span>${DL.escapeHtml(txt)}</span>`;
    }
    const pending = (state.kpis && state.kpis.pendingRequests) || 0;
    const badge = $('navPendingBadge');
    if (badge) {
      badge.textContent = String(pending);
      badge.classList.toggle('hidden', pending <= 0);
    }
  }

  function memberNameById(uid) {
    const m = state.members.find((u) => u.id === uid);
    return m ? `${m.full_name} (@${m.username})` : uid;
  }

  function productById(pid) {
    return state.products.find((p) => p.id === pid) || null;
  }

  // ---------------------------------------------------------------------------
  // MODULE 1: DASHBOARD & 7-DAY ANALYTICS SVG CHART
  // ---------------------------------------------------------------------------
  function renderModule1Dashboard() {
    const k = state.kpis;
    if (!k) return;
    $('kpiTotalMembers').textContent = String(k.totalMembers);
    $('kpiTotalBalance').textContent = DL.formatTRY(k.totalBalance);
    $('kpiTotalCommission').textContent = DL.formatTRY(k.totalCommission);
    $('kpiTodayVolume').textContent = DL.formatTRY(k.todayOrderVolume);
    $('kpiTodayOrdersSub').textContent = t('dash.kpi_today_orders', { count: k.todayOrderCount });
    $('kpiPendingReq').textContent = String(k.pendingRequests);
    $('kpiActiveAssignments').textContent = String(k.activeAssignments);

    // 7-Day Dual-Bar SVG Chart
    const days = state.analytics7d || [];
    const maxVol = Math.max(1000, ...days.map((d) => d.volume));
    const W = 680;
    const H = 220;
    const padL = 42;
    const padB = 34;
    const plotH = H - padB - 18;
    const slotW = (W - padL - 20) / Math.max(days.length, 1);

    const barsSvg = days
      .map((d, i) => {
        const x = padL + i * slotW + slotW * 0.16;
        const barW = Math.min(24, slotW * 0.3);
        const hVol = Math.max(4, Math.round((d.volume / maxVol) * plotH));
        const hCom = Math.max(4, Math.round(((d.commission * 6) / maxVol) * plotH));
        const yVol = H - padB - hVol;
        const yCom = H - padB - Math.min(plotH, hCom);
        return `
          <g>
            <rect x="${x.toFixed(1)}" y="${yVol}" width="${barW.toFixed(1)}" height="${hVol}" rx="6" fill="url(#barSunset)">
              <title>${d.label}: ${DL.formatTRY(d.volume)}</title>
            </rect>
            <rect x="${(x + barW + 5).toFixed(1)}" y="${yCom}" width="${barW.toFixed(1)}" height="${Math.min(plotH, hCom)}" rx="6" fill="url(#barEmerald)">
              <title>${d.label}: +${DL.formatTRY(d.commission)}</title>
            </rect>
            <text x="${(x + barW + 2).toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="#94A3B8" font-size="11" font-weight="700">${d.label}</text>
          </g>`;
      })
      .join('');

    $('analytics7DayChart').innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" style="display:block;">
        <defs>
          <linearGradient id="barSunset" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FF8A00"/><stop offset="100%" stop-color="#FF5A00"/>
          </linearGradient>
          <linearGradient id="barEmerald" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#34D399"/><stop offset="100%" stop-color="#059669"/>
          </linearGradient>
        </defs>
        <line x1="${padL}" y1="${H - padB}" x2="${W - 12}" y2="${H - padB}" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>
        <line x1="${padL}" y1="${Math.round((H - padB) * 0.5)}" x2="${W - 12}" y2="${Math.round((H - padB) * 0.5)}" stroke="rgba(148,163,184,0.10)" stroke-dasharray="4 4"/>
        ${barsSvg}
      </svg>`;

    // Top Earning Members
    const topMembers = state.members
      .slice()
      .sort((a, b) => Number(b.total_commission || 0) - Number(a.total_commission || 0))
      .slice(0, 5);
    $('topMembersList').innerHTML = topMembers.length
      ? topMembers
          .map(
            (m, i) => `
          <div class="rank-item">
            <div class="rank-left">
              <span class="rank-num">${i + 1}</span>
              <div>
                <span class="cell-main">${DL.escapeHtml(m.full_name)}</span>
                <span class="cell-sub">@${DL.escapeHtml(m.username)} · ${DL.escapeHtml(m.vip_level)}</span>
              </div>
            </div>
            <strong class="tabular" style="color:#34D399;">+${DL.formatTRY(m.total_commission)}</strong>
          </div>`
          )
          .join('')
      : `<div class="cell-sub">${DL.escapeHtml(t('common.no_data'))}</div>`;

    // Recent Activity Stream
    const recentLogs = state.walletLogs.slice(0, 8);
    $('recentActivityList').innerHTML = recentLogs.length
      ? recentLogs
          .map((l) => {
            const plus = Number(l.amount) >= 0;
            return `
              <div class="act-item">
                <div>
                  <span class="pill ${plus ? 'pill-green' : 'pill-orange'}">${DL.escapeHtml(I18N.translateLogType(l.type))}</span>
                  <strong style="margin-left:8px;">${DL.escapeHtml(memberNameById(l.user_id))}</strong>
                  <span class="cell-sub" style="margin-top:3px;">${DL.escapeHtml(l.note)}</span>
                </div>
                <div style="text-align:right;">
                  <strong class="tabular" style="color:${plus ? '#34D399' : '#FDA4AF'}">${plus ? '+' : ''}${DL.formatTRY(l.amount)}</strong>
                  <span class="cell-sub">${DL.formatDateTime(l.created_at)}</span>
                </div>
              </div>`;
          })
          .join('')
      : `<div class="cell-sub">${DL.escapeHtml(t('common.no_data'))}</div>`;
  }

  // ---------------------------------------------------------------------------
  // MODULE 2: MEMBERS & BALANCE MANAGEMENT
  // ---------------------------------------------------------------------------
  function renderModule2Members() {
    const q = ($('memberSearchInput').value || '').trim().toLowerCase();
    const modeF = $('memberModeFilter').value;
    const statusF = $('memberStatusFilter').value;

    let list = state.members.slice();
    if (q) {
      list = list.filter(
        (m) =>
          m.username.toLowerCase().includes(q) ||
          m.full_name.toLowerCase().includes(q) ||
          (m.phone || '').toLowerCase().includes(q) ||
          (m.vip_level || '').toLowerCase().includes(q)
      );
    }
    if (modeF !== 'all') list = list.filter((m) => m.product_access_mode === modeF);
    if (statusF === 'active') list = list.filter((m) => m.is_active);
    if (statusF === 'inactive') list = list.filter((m) => !m.is_active);

    const tbody = $('membersTableBody');
    tbody.innerHTML = list.length
      ? list
          .map((m) => {
            const checked = state.selectedMemberIds.has(m.id) ? 'checked' : '';
            const statusPill = m.is_active
              ? `<span class="pill pill-green">${DL.escapeHtml(t('status.active'))}</span>`
              : `<span class="pill pill-red">${DL.escapeHtml(t('status.inactive'))}</span>`;
            return `
              <tr data-member-row="${DL.escapeHtml(m.id)}">
                <td><input type="checkbox" class="member-cb" data-mid="${DL.escapeHtml(m.id)}" ${checked}></td>
                <td>
                  <span class="cell-main">${DL.escapeHtml(m.full_name)} <span class="pill pill-gold">${DL.escapeHtml(m.vip_level)}</span></span>
                  <span class="cell-sub">@${DL.escapeHtml(m.username)} · ${DL.escapeHtml(m.phone || '-')}</span>
                </td>
                <td>
                  <strong class="cell-main tabular" style="color:#FFD166;">${DL.formatTRY(m.balance)}</strong>
                  <span class="cell-sub tabular">${DL.escapeHtml(t('bento.frozen_balance'))}: ${DL.formatTRY(m.frozen_balance || 0)}</span>
                </td>
                <td>
                  <strong class="cell-main tabular" style="color:#34D399;">+${DL.formatTRY(m.total_commission)}</strong>
                  <span class="cell-sub tabular">${DL.escapeHtml(t('mem.f_rate'))}: %${m.commission_rate}</span>
                </td>
                <td>
                  <span class="pill pill-purple">${DL.escapeHtml(I18N.translateAccessMode(m.product_access_mode, true))}</span>
                  <span class="cell-sub tabular" style="margin-top:4px;">${DL.formatTRY(m.min_product_price)} — ${DL.formatTRY(m.max_product_price)}</span>
                </td>
                <td class="tabular"><strong>${m.daily_limit}</strong></td>
                <td>${statusPill}</td>
                <td>
                  <div class="act-row">
                    <button type="button" class="btn-emerald-sm" data-act-bal="${DL.escapeHtml(m.id)}">${DL.escapeHtml(t('mem.act_balance'))}</button>
                    <button type="button" class="btn-purple-sm" data-act-asg="${DL.escapeHtml(m.id)}">${DL.escapeHtml(t('mem.act_assign'))}</button>
                    <button type="button" class="btn-glass-sm" data-act-det="${DL.escapeHtml(m.id)}">${DL.escapeHtml(t('mem.act_detail'))}</button>
                    <button type="button" class="btn-sunset-sm" data-act-edit="${DL.escapeHtml(m.id)}">${DL.escapeHtml(t('mem.act_edit'))}</button>
                    <button type="button" class="btn-glass-sm" data-act-pw="${DL.escapeHtml(m.id)}">${DL.escapeHtml(t('mem.act_reset_pw'))}</button>
                    <button type="button" class="btn-glass-sm" data-act-tog="${DL.escapeHtml(m.id)}">${DL.escapeHtml(t('mem.act_toggle'))}</button>
                    <button type="button" class="btn-ruby-sm" data-act-del="${DL.escapeHtml(m.id)}">${DL.escapeHtml(t('mem.act_delete'))}</button>
                  </div>
                </td>
              </tr>`;
          })
          .join('')
      : `<tr><td colspan="8" style="text-align:center;padding:28px;color:#94A3B8;">${DL.escapeHtml(t('common.no_data'))}</td></tr>`;

    updateBulkBar();
  }

  function updateBulkBar() {
    const cnt = state.selectedMemberIds.size;
    $('memberBulkBar').classList.toggle('hidden', cnt === 0);
    $('bulkSelectedCount').textContent = t('mem.bulk_selected', { count: cnt });
  }

  function openMemberModal(memberId) {
    const m = memberId ? state.members.find((u) => u.id === memberId) : null;
    $('memberModalTitle').textContent = m ? t('mem.modal_edit') : t('mem.modal_create');
    $('mfId').value = m ? m.id : '';
    $('mfUsername').value = m ? m.username : '';
    $('mfUsername').disabled = Boolean(m);
    $('mfFullName').value = m ? m.full_name : '';
    $('mfPhone').value = m ? m.phone || '' : '';
    $('mfPassword').value = '';
    $('mfPassword').required = !m;
    $('mfBalanceWrap').classList.toggle('hidden', Boolean(m));
    $('mfBalance').value = m ? m.balance : 2500;
    $('mfRate').value = m ? m.commission_rate : (state.siteSettings && state.siteSettings.default_commission_rate) || 5;
    $('mfLimit').value = m ? m.daily_limit : (state.siteSettings && state.siteSettings.default_daily_limit) || 30;
    $('mfVip').value = m ? m.vip_level : 'Standart';
    $('mfMode').value = m ? m.product_access_mode : 'hybrid';
    $('mfMinPrice').value = m ? m.min_product_price : 0;
    $('mfMaxPrice').value = m ? m.max_product_price : 100000;
    $('memberModal').classList.remove('hidden');
  }

  function openBalanceModal(memberId) {
    const m = state.members.find((u) => u.id === memberId);
    if (!m) return;
    $('balUserId').value = m.id;
    state.balOp = 'deposit';
    document.querySelectorAll('[data-bal-op]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-bal-op') === 'deposit'));
    $('balMemberInfo').innerHTML = `
      <div><strong>${DL.escapeHtml(m.full_name)}</strong> <span class="cell-sub">@${DL.escapeHtml(m.username)}</span></div>
      <div class="tabular">
        <span>${DL.escapeHtml(t('bal.current_avail'))}: <strong style="color:#FFD166;">${DL.formatTRY(m.balance)}</strong></span> ·
        <span>${DL.escapeHtml(t('bal.current_frozen'))}: <strong>${DL.formatTRY(m.frozen_balance || 0)}</strong></span>
      </div>`;
    $('balAmountInput').value = '';
    $('balNoteInput').value = '';
    $('balanceModal').classList.remove('hidden');
  }

  async function openMemberDetailDrawer(memberId) {
    const m = state.members.find((u) => u.id === memberId);
    if (!m) return;
    $('mdetHeading').textContent = `${m.full_name} (@${m.username})`;
    const [orders, logs, reqs] = await Promise.all([
      DL.getOrders({ userId: m.id }),
      DL.getWalletLogs({ userId: m.id }),
      DL.getFinanceRequests({ userId: m.id })
    ]);

    $('memberDetailBody').innerHTML = `
      <div class="mdet-block">
        <div class="form-row-3">
          <div><span class="cell-sub">${DL.escapeHtml(t('bal.current_avail'))}</span><strong class="tabular" style="color:#FFD166;font-size:17px;">${DL.formatTRY(m.balance)}</strong></div>
          <div><span class="cell-sub">${DL.escapeHtml(t('bal.current_frozen'))}</span><strong class="tabular" style="font-size:17px;">${DL.formatTRY(m.frozen_balance || 0)}</strong></div>
          <div><span class="cell-sub">${DL.escapeHtml(t('bento.total_commission'))}</span><strong class="tabular" style="color:#34D399;font-size:17px;">+${DL.formatTRY(m.total_commission)}</strong></div>
        </div>
      </div>

      <div class="mdet-block">
        <h4>${DL.escapeHtml(t('mdet.orders'))} (${orders.length})</h4>
        ${orders.length ? orders.slice(0, 12).map((o) => `
          <div class="act-item" style="margin-bottom:6px;">
            <div><span class="cell-main">${DL.escapeHtml(o.product_title)}</span><span class="cell-sub">${DL.escapeHtml(o.order_no)} · ${DL.formatDateTime(o.created_at)}</span></div>
            <strong class="tabular" style="color:#34D399;">+${DL.formatTRY(o.commission_amount)}</strong>
          </div>`).join('') : `<span class="cell-sub">${DL.escapeHtml(t('common.no_data'))}</span>`}
      </div>

      <div class="mdet-block">
        <h4>${DL.escapeHtml(t('mdet.requests'))} (${reqs.length})</h4>
        ${reqs.length ? reqs.map((r) => `
          <div class="act-item" style="margin-bottom:6px;">
            <div><span class="cell-main">${DL.escapeHtml(r.request_no)} · ${DL.escapeHtml(r.method)}</span><span class="cell-sub">${DL.escapeHtml(r.account_info)}</span></div>
            <span class="pill ${r.status === 'approved' ? 'pill-green' : r.status === 'rejected' ? 'pill-red' : 'pill-gold'}">${DL.escapeHtml(I18N.translateStatus(r.status))} · ${DL.formatTRY(r.amount)}</span>
          </div>`).join('') : `<span class="cell-sub">${DL.escapeHtml(t('common.no_data'))}</span>`}
      </div>

      <div class="mdet-block">
        <h4>${DL.escapeHtml(t('mdet.logs'))} (${logs.length})</h4>
        ${logs.length ? logs.slice(0, 15).map((l) => `
          <div class="act-item" style="margin-bottom:6px;">
            <div><span class="pill pill-purple">${DL.escapeHtml(I18N.translateLogType(l.type))}</span><span class="cell-sub" style="margin-top:3px;">${DL.escapeHtml(l.note)}</span></div>
            <strong class="tabular">${Number(l.amount) >= 0 ? '+' : ''}${DL.formatTRY(l.amount)}</strong>
          </div>`).join('') : `<span class="cell-sub">${DL.escapeHtml(t('common.no_data'))}</span>`}
      </div>
    `;

    $('memberDetailDrawer').classList.remove('hidden');
  }

  // ---------------------------------------------------------------------------
  // MODULE 3: EXCLUSIVE PRODUCT ASSIGNMENTS (专属派单)
  // ---------------------------------------------------------------------------
  function renderModule3Assignments() {
    const memberSel = $('asgMemberSelect');
    const prevSel = memberSel.value;
    memberSel.innerHTML = state.members
      .map((m) => `<option value="${DL.escapeHtml(m.id)}">${DL.escapeHtml(m.full_name)} (@${DL.escapeHtml(m.username)}) — ${DL.formatTRY(m.balance)}</option>`)
      .join('');
    if (prevSel && state.members.some((m) => m.id === prevSel)) memberSel.value = prevSel;

    const filterSel = $('asgFilterMember');
    const prevF = filterSel.value || 'all';
    filterSel.innerHTML =
      `<option value="all">${DL.escapeHtml(t('logs.filter_member'))}</option>` +
      state.members.map((m) => `<option value="${DL.escapeHtml(m.id)}">${DL.escapeHtml(m.full_name)} (@${DL.escapeHtml(m.username)})</option>`).join('');
    filterSel.value = prevF;

    renderAsgProductPicker();
    renderAssignmentsTable();
  }

  function renderAsgProductPicker() {
    const q = ($('asgProductSearch').value || '').trim().toLowerCase();
    const activeProds = state.products.filter((p) => p.is_active);
    const filtered = q
      ? activeProds.filter((p) => p.title.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q))
      : activeProds;

    $('asgProductPicker').innerHTML = filtered
      .map((p) => {
        const chk = state.selectedProductIdsForAssign.has(p.id) ? 'checked' : '';
        return `
          <label class="picker-row">
            <input type="checkbox" class="asg-prod-cb" value="${DL.escapeHtml(p.id)}" ${chk}>
            <img src="${DL.escapeHtml(p.image_url)}" alt="">
            <span class="pr-title">${DL.escapeHtml(p.title)}</span>
            <span class="pr-price tabular">${DL.formatTRY(p.price)}</span>
          </label>`;
      })
      .join('');
  }

  function renderAssignmentsTable() {
    const fMember = $('asgFilterMember').value || 'all';
    let list = state.assignments.slice();
    if (fMember !== 'all') list = list.filter((a) => a.user_id === fMember);

    $('assignmentsTableBody').innerHTML = list.length
      ? list
          .map((a) => {
            const p = productById(a.product_id);
            const usageTxt = a.usage_type === 'unlimited' ? `${t('common.unlimited')} (${a.used_count || 0})` : `${t('common.single_use')} (${a.used_count || 0}/${a.max_uses || 1})`;
            const statusPill = a.is_active
              ? `<span class="pill pill-green">${DL.escapeHtml(t('status.active'))}</span>`
              : `<span class="pill pill-gray">${DL.escapeHtml(t('status.completed'))}</span>`;
            return `
              <tr>
                <td><span class="cell-main">${DL.escapeHtml(memberNameById(a.user_id))}</span><span class="cell-sub">${DL.escapeHtml(a.note || '-')}</span></td>
                <td>
                  <div class="prod-cell">
                    ${p ? `<img class="prod-thumb" src="${DL.escapeHtml(p.image_url)}" alt="">` : ''}
                    <div>
                      <span class="cell-main">${DL.escapeHtml(p ? p.title : a.product_id)}</span>
                      <span class="cell-sub tabular">${p ? DL.formatTRY(p.price) : ''}</span>
                    </div>
                  </div>
                </td>
                <td class="tabular"><span class="pill pill-gold">${a.custom_commission_rate != null ? '%' + a.custom_commission_rate : '-'}</span></td>
                <td class="tabular">${DL.escapeHtml(usageTxt)}</td>
                <td class="tabular"><strong>#${a.priority || 10}</strong></td>
                <td>${statusPill}</td>
                <td><button type="button" class="btn-ruby-sm" data-del-asg="${DL.escapeHtml(a.id)}">${DL.escapeHtml(t('common.delete'))}</button></td>
              </tr>`;
          })
          .join('')
      : `<tr><td colspan="7" style="text-align:center;padding:26px;color:#94A3B8;">${DL.escapeHtml(t('common.no_data'))}</td></tr>`;
  }

  // ---------------------------------------------------------------------------
  // MODULE 4: PRODUCT CATALOG & VISUAL CMS (商品库管理)
  // ---------------------------------------------------------------------------
  function renderModule4Products() {
    const catSel = $('productCategoryFilter');
    const prevCat = catSel.value || 'all';
    catSel.innerHTML =
      `<option value="all">${DL.escapeHtml(t('common.all'))}</option>` +
      DL.CATEGORIES.map((c) => `<option value="${DL.escapeHtml(c.id)}">${c.icon} ${DL.escapeHtml(I18N.translateCategory(c.id))}</option>`).join('');
    catSel.value = prevCat;

    const pfCat = $('pfCategory');
    if (pfCat) {
      const prev = pfCat.value;
      pfCat.innerHTML = DL.CATEGORIES.map((c) => `<option value="${DL.escapeHtml(c.id)}">${DL.escapeHtml(I18N.translateCategory(c.id))}</option>`).join('');
      if (prev) pfCat.value = prev;
    }

    const bpCat = $('bpCategory');
    if (bpCat) {
      bpCat.innerHTML =
        `<option value="all">${DL.escapeHtml(t('common.all'))}</option>` +
        DL.CATEGORIES.map((c) => `<option value="${DL.escapeHtml(c.id)}">${DL.escapeHtml(I18N.translateCategory(c.id))}</option>`).join('');
    }

    const q = ($('productSearchInput').value || '').trim().toLowerCase();
    let list = state.products.slice();
    if (prevCat !== 'all') list = list.filter((p) => p.category === prevCat);
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      );
    }

    $('productsTableBody').innerHTML = list.length
      ? list
          .map((p) => {
            const disc = p.old_price > p.price ? Math.round(((p.old_price - p.price) / p.old_price) * 100) : 0;
            const badgeLbl = p.badge ? t('card.badge_' + p.badge) : '-';
            return `
              <tr>
                <td>
                  <div class="prod-cell">
                    <img class="prod-thumb" src="${DL.escapeHtml(p.image_url)}" alt="">
                    <div>
                      <span class="cell-main">${DL.escapeHtml(p.title)}</span>
                      <span class="cell-sub">${DL.escapeHtml(p.brand)} · ${DL.escapeHtml(p.sku || '')}</span>
                    </div>
                  </div>
                </td>
                <td><span class="pill pill-purple">${DL.escapeHtml(I18N.translateCategory(p.category))}</span></td>
                <td class="tabular">
                  <strong class="cell-main" style="color:#FFD166;">${DL.formatTRY(p.price)}</strong>
                  <span class="cell-sub">${p.old_price > p.price ? DL.formatTRY(p.old_price) + ` (-%${disc})` : '-'}</span>
                </td>
                <td class="tabular">${p.custom_commission_rate != null ? `<span class="pill pill-green">%${p.custom_commission_rate}</span>` : '-'}</td>
                <td>${p.badge ? `<span class="pill pill-orange">${DL.escapeHtml(badgeLbl)}</span>` : '-'}</td>
                <td><span class="pill ${p.is_active ? 'pill-green' : 'pill-gray'}">${DL.escapeHtml(p.is_active ? t('status.active') : t('status.inactive'))}</span></td>
                <td>
                  <div class="act-row">
                    <button type="button" class="btn-sunset-sm" data-edit-prod="${DL.escapeHtml(p.id)}">${DL.escapeHtml(t('common.edit'))}</button>
                    <button type="button" class="btn-glass-sm" data-clone-prod="${DL.escapeHtml(p.id)}">${DL.escapeHtml(t('common.clone'))}</button>
                    <button type="button" class="btn-glass-sm" data-tog-prod="${DL.escapeHtml(p.id)}">${DL.escapeHtml(t('mem.act_toggle'))}</button>
                    <button type="button" class="btn-ruby-sm" data-del-prod="${DL.escapeHtml(p.id)}">${DL.escapeHtml(t('common.delete'))}</button>
                  </div>
                </td>
              </tr>`;
          })
          .join('')
      : `<tr><td colspan="7" style="text-align:center;padding:28px;color:#94A3B8;">${DL.escapeHtml(t('common.no_data'))}</td></tr>`;
  }

  function openProductModal(productId) {
    const p = productId ? productById(productId) : null;
    $('productModalTitle').textContent = p ? t('prod.modal_edit') : t('prod.modal_create');
    $('pfId').value = p ? p.id : '';
    $('pfTitle').value = p ? p.title : '';
    $('pfBrand').value = p ? p.brand : '';
    $('pfCategory').value = p ? p.category : 'Elektronik';
    $('pfPrice').value = p ? p.price : '';
    $('pfOldPrice').value = p ? p.old_price || '' : '';
    $('pfRate').value = p && p.custom_commission_rate != null ? p.custom_commission_rate : '';
    $('pfRating').value = p ? p.rating || 4.9 : 4.9;
    $('pfReviews').value = p ? p.review_count || 180 : 180;
    $('pfBadge').value = p ? p.badge || '' : '';
    const img = p ? p.image_url : 'assets/products/p-040.webp';
    $('pfImgUrl').value = img;
    $('pfPreviewImg').src = img;
    $('productModal').classList.remove('hidden');
  }

  // ---------------------------------------------------------------------------
  // MODULE 5: WITHDRAWAL & DEPOSIT APPROVALS (提现与充值审核)
  // ---------------------------------------------------------------------------
  function renderModule5Finance() {
    let list = state.financeRequests.slice();
    if (state.financeFilter === 'pending') list = list.filter((r) => r.status === 'pending');
    else if (state.financeFilter === 'withdrawal') list = list.filter((r) => r.request_type === 'withdrawal');
    else if (state.financeFilter === 'deposit') list = list.filter((r) => r.request_type === 'deposit');

    $('financeTableBody').innerHTML = list.length
      ? list
          .map((r) => {
            const isWd = r.request_type === 'withdrawal';
            const stCls = r.status === 'approved' ? 'pill-green' : r.status === 'rejected' ? 'pill-red' : 'pill-gold';
            const acts =
              r.status === 'pending'
                ? `<div class="act-row">
                     <button type="button" class="btn-emerald-sm" data-fin-approve="${DL.escapeHtml(r.id)}">✓ ${DL.escapeHtml(t('fin.approve'))}</button>
                     <button type="button" class="btn-ruby-sm" data-fin-reject="${DL.escapeHtml(r.id)}">✕ ${DL.escapeHtml(t('fin.reject'))}</button>
                   </div>`
                : `<span class="cell-sub">${DL.escapeHtml(r.admin_note || r.reviewed_by || '-')}</span>`;
            return `
              <tr data-fin-row="${DL.escapeHtml(r.id)}">
                <td>
                  <span class="cell-main tabular">${DL.escapeHtml(r.request_no)}</span>
                  <span class="pill ${isWd ? 'pill-orange' : 'pill-purple'}" style="margin-top:4px;">${DL.escapeHtml(isWd ? t('fin.type_withdraw') : t('fin.type_deposit'))}</span>
                </td>
                <td><span class="cell-main">${DL.escapeHtml(memberNameById(r.user_id))}</span></td>
                <td class="tabular"><strong style="font-size:15px;color:#FFD166;">${DL.formatTRY(r.amount)}</strong></td>
                <td>
                  <span class="cell-main">${DL.escapeHtml(r.method)}</span>
                  <span class="cell-sub">${DL.escapeHtml(r.account_info)}</span>
                  ${r.note ? `<span class="cell-sub">📝 ${DL.escapeHtml(r.note)}</span>` : ''}
                </td>
                <td><span class="pill ${stCls}">${DL.escapeHtml(I18N.translateStatus(r.status))}</span></td>
                <td class="tabular cell-sub">${DL.formatDateTime(r.created_at)}</td>
                <td>${acts}</td>
              </tr>`;
          })
          .join('')
      : `<tr><td colspan="7" style="text-align:center;padding:28px;color:#94A3B8;">${DL.escapeHtml(t('common.no_data'))}</td></tr>`;
  }

  // ---------------------------------------------------------------------------
  // MODULE 6: ORDERS & FINANCIAL LEDGER + CSV EXPORT (订单与资金明细)
  // ---------------------------------------------------------------------------
  function getFilteredLogsAndOrders() {
    const memberId = $('logMemberFilter').value || 'all';
    const type = $('logTypeFilter').value || 'all';
    const dateFrom = $('logDateFrom').value;
    const dateTo = $('logDateTo').value;

    const applyDate = (items) => {
      let out = items;
      if (dateFrom) {
        const ts = new Date(dateFrom + 'T00:00:00').getTime();
        out = out.filter((x) => new Date(x.created_at).getTime() >= ts);
      }
      if (dateTo) {
        const ts = new Date(dateTo + 'T23:59:59.999').getTime();
        out = out.filter((x) => new Date(x.created_at).getTime() <= ts);
      }
      return out;
    };

    let orders = state.orders.slice();
    if (memberId !== 'all') orders = orders.filter((o) => o.user_id === memberId);
    orders = applyDate(orders);

    let logs = state.walletLogs.slice();
    if (memberId !== 'all') logs = logs.filter((l) => l.user_id === memberId);
    if (type !== 'all') logs = logs.filter((l) => l.type === type);
    logs = applyDate(logs);

    return { orders, logs };
  }

  function renderModule6Logs() {
    const memSel = $('logMemberFilter');
    const prev = memSel.value || 'all';
    memSel.innerHTML =
      `<option value="all">${DL.escapeHtml(t('logs.filter_member'))}</option>` +
      state.members.map((m) => `<option value="${DL.escapeHtml(m.id)}">${DL.escapeHtml(m.full_name)} (@${DL.escapeHtml(m.username)})</option>`).join('');
    memSel.value = prev;

    const { orders, logs } = getFilteredLogsAndOrders();

    $('ordersTableBody').innerHTML = orders.length
      ? orders
          .map((o) => {
            const cancelled = o.status === 'cancelled';
            return `
              <tr>
                <td><span class="cell-main tabular">${DL.escapeHtml(o.order_no)}</span><span class="cell-sub">${DL.formatDateTime(o.created_at)}</span></td>
                <td>${DL.escapeHtml(memberNameById(o.user_id))}</td>
                <td><span class="cell-main">${DL.escapeHtml(o.product_title)}</span></td>
                <td class="tabular">${DL.formatTRY(o.product_price)}</td>
                <td class="tabular"><strong style="color:#34D399;">+${DL.formatTRY(o.commission_amount)}</strong> <span class="cell-sub">(%${o.commission_rate})</span></td>
                <td class="tabular cell-sub">${DL.formatTRY(o.balance_before)} → ${DL.formatTRY(o.balance_after)}</td>
                <td><span class="pill ${cancelled ? 'pill-red' : 'pill-green'}">${DL.escapeHtml(I18N.translateStatus(o.status))}</span></td>
                <td>
                  ${!cancelled ? `<button type="button" class="btn-ruby-sm" data-cancel-order="${DL.escapeHtml(o.id)}">${DL.escapeHtml(t('logs.cancel_order'))}</button>` : '-'}
                </td>
              </tr>`;
          })
          .join('')
      : `<tr><td colspan="8" style="text-align:center;padding:28px;color:#94A3B8;">${DL.escapeHtml(t('common.no_data'))}</td></tr>`;

    $('walletLogsTableBody').innerHTML = logs.length
      ? logs
          .map((l) => {
            const plus = Number(l.amount) >= 0;
            return `
              <tr>
                <td class="tabular cell-sub">${DL.formatDateTime(l.created_at)}</td>
                <td>${DL.escapeHtml(memberNameById(l.user_id))}</td>
                <td><span class="pill ${plus ? 'pill-green' : 'pill-orange'}">${DL.escapeHtml(I18N.translateLogType(l.type))}</span></td>
                <td class="tabular"><strong style="color:${plus ? '#34D399' : '#FDA4AF'}">${plus ? '+' : ''}${DL.formatTRY(l.amount)}</strong></td>
                <td class="tabular cell-sub">${DL.formatTRY(l.balance_before)} → ${DL.formatTRY(l.balance_after)}</td>
                <td>${DL.escapeHtml(l.note)}</td>
                <td><span class="pill pill-gray">${DL.escapeHtml(l.created_by || 'system')}</span></td>
              </tr>`;
          })
          .join('')
      : `<tr><td colspan="7" style="text-align:center;padding:28px;color:#94A3B8;">${DL.escapeHtml(t('common.no_data'))}</td></tr>`;
  }

  function exportCsvReport() {
    const { orders, logs } = getFilteredLogsAndOrders();
    const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    let rows = [];
    if (state.logsSubtab === 'orders') {
      rows.push(['OrderNo', 'Date', 'Member', 'Product', 'PrincipalRefunded', 'Rate%', 'Commission', 'BalanceBefore', 'BalanceAfter', 'Status']);
      orders.forEach((o) =>
        rows.push([o.order_no, o.created_at, memberNameById(o.user_id), o.product_title, o.product_price, o.commission_rate, o.commission_amount, o.balance_before, o.balance_after, o.status])
      );
    } else {
      rows.push(['Date', 'Member', 'Type', 'Amount', 'BalanceBefore', 'BalanceAfter', 'Note', 'Operator']);
      logs.forEach((l) =>
        rows.push([l.created_at, memberNameById(l.user_id), I18N.translateLogType(l.type), l.amount, l.balance_before, l.balance_after, l.note, l.created_by])
      );
    }
    const csv = '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `hepsikomisyon_${state.logsSubtab}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    showToast(t('toast.csv_exported'));
  }

  // ---------------------------------------------------------------------------
  // MODULE 7: SITE CMS, BANNERS & VIP RULES (站点与轮播设置)
  // ---------------------------------------------------------------------------
  function renderModule7Cms() {
    const s = state.siteSettings;
    if (!s) return;
    $('cmsSiteName').value = s.site_name || 'HepsiKomisyon';
    $('cmsSiteTagline').value = s.site_tagline || '';
    $('cmsAnnouncement').value = s.announcement || '';

    state.cmsBannersDraft = (s.banners || []).map((b) => ({ ...b }));
    state.cmsVipDraft = (s.vip_tiers || []).map((v) => ({ ...v }));
    renderCmsBannersEditor();
    renderCmsVipTable();
  }

  function renderCmsBannersEditor() {
    $('cmsBannersEditor').innerHTML = state.cmsBannersDraft
      .map(
        (b, idx) => `
      <div class="banner-edit-card" data-banner-idx="${idx}">
        <img class="banner-edit-preview" src="${DL.escapeHtml(b.image_url || 'assets/banners/hero-1.webp')}" alt="">
        <div class="fg"><label>${DL.escapeHtml(t('cms.banner_tag'))}</label><input type="text" class="adm-input bn-tag" value="${DL.escapeHtml(b.tag || (b.tag_key ? t(b.tag_key) : ''))}"></div>
        <div class="fg"><label>${DL.escapeHtml(t('cms.banner_title'))}</label><input type="text" class="adm-input bn-title" value="${DL.escapeHtml(b.title || (b.title_key ? t(b.title_key) : ''))}"></div>
        <div class="fg"><label>${DL.escapeHtml(t('cms.banner_sub'))}</label><input type="text" class="adm-input bn-sub" value="${DL.escapeHtml(b.sub || (b.sub_key ? t(b.sub_key) : ''))}"></div>
        <div class="form-row-2">
          <div class="fg"><label>${DL.escapeHtml(t('cms.banner_cta'))}</label><input type="text" class="adm-input bn-cta" value="${DL.escapeHtml(b.cta || (b.cta_key ? t(b.cta_key) : ''))}"></div>
          <div class="fg"><label>${DL.escapeHtml(t('cms.banner_img'))}</label><input type="text" class="adm-input bn-img" value="${DL.escapeHtml(b.image_url || '')}"></div>
        </div>
        ${state.cmsBannersDraft.length > 1 ? `<button type="button" class="btn-ruby-sm" data-rm-banner="${idx}">${DL.escapeHtml(t('common.delete'))}</button>` : ''}
      </div>`
      )
      .join('');
  }

  function renderCmsVipTable() {
    $('cmsVipTableBody').innerHTML = state.cmsVipDraft
      .map(
        (v, idx) => `
      <tr data-vip-idx="${idx}">
        <td><span class="pill pill-gold">${DL.escapeHtml(v.level)}</span></td>
        <td><input type="number" class="adm-input tabular vip-rate" value="${v.default_rate}" step="0.1" min="0" max="100"></td>
        <td><input type="number" class="adm-input tabular vip-limit" value="${v.default_limit}" min="1"></td>
        <td><input type="number" class="adm-input tabular vip-minbal" value="${v.min_balance}" min="0"></td>
      </tr>`
      )
      .join('');
  }

  // ---------------------------------------------------------------------------
  // MODULE 8: SYSTEM SETTINGS, SECURITY & BACKUP (系统设置与备份)
  // ---------------------------------------------------------------------------
  function renderModule8System() {
    const s = state.siteSettings;
    if (!s) return;
    $('sysDefaultRate').value = s.default_commission_rate != null ? s.default_commission_rate : 5;
    $('sysDefaultLimit').value = s.default_daily_limit != null ? s.default_daily_limit : 30;
    $('sysMaintToggle').checked = Boolean(s.maintenance_mode);
    $('sysMaintMsg').value = s.maintenance_message || '';

    const sbStatus = DL.isSupabaseMode() ? t('common.sync_supabase') : t('common.sync_local');
    $('supabaseStatusBox').textContent = `● ${sbStatus}`;
  }

  // ---------------------------------------------------------------------------
  // EVENT BINDINGS
  // ---------------------------------------------------------------------------
  function bindEvents() {
    // Language Switcher (works both on Login Screen and Command Center)
    document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        I18N.setLang(btn.getAttribute('data-lang-btn'));
        if (state.admin) renderEverything();
        else applyStaticI18n();
      });
    });

    // Admin Login
    $('fillAdminDemoBtn').addEventListener('click', () => {
      $('adminUsername').value = 'admin';
      $('adminPassword').value = '123456';
    });

    $('adminLoginForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      $('adminLoginError').classList.add('hidden');
      try {
        await DL.loginAdmin($('adminUsername').value, $('adminPassword').value);
        await checkAuth();
      } catch (err) {
        $('adminLoginError').textContent = err.message;
        $('adminLoginError').classList.remove('hidden');
      }
    });

    $('adminLogoutBtn').addEventListener('click', async () => {
      DL.logoutAdmin();
      await checkAuth();
    });

    // Sidebar Navigation & Collapse & Mobile Drawer
    document.querySelectorAll('.sb-item[data-module]').forEach((btn) => {
      btn.addEventListener('click', () => switchModule(btn.getAttribute('data-module')));
    });

    $('sbCollapseBtn').addEventListener('click', () => {
      $('adminDashboardView').classList.toggle('sidebar-collapsed');
    });

    $('mobileMenuBtn').addEventListener('click', () => {
      $('admSidebar').classList.toggle('mobile-open');
      $('sidebarBackdrop').classList.toggle('hidden');
    });
    $('sidebarBackdrop').addEventListener('click', () => {
      $('admSidebar').classList.remove('mobile-open');
      $('sidebarBackdrop').classList.add('hidden');
    });

    // Global Quick Search -> Jumps to Members or Products
    $('globalQuickSearch').addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter') return;
      const val = ev.target.value.trim();
      if (!val) return;
      if (state.members.some((m) => m.username.toLowerCase().includes(val.toLowerCase()) || m.full_name.toLowerCase().includes(val.toLowerCase()))) {
        switchModule('members');
        $('memberSearchInput').value = val;
        renderModule2Members();
      } else {
        switchModule('products');
        $('productSearchInput').value = val;
        renderModule4Products();
      }
    });

    // Dashboard Quick Actions
    $('dashQuickAddMemberBtn').addEventListener('click', () => openMemberModal(null));
    $('dashQuickAssignBtn').addEventListener('click', () => switchModule('assignments'));
    $('kpiPendingCard').addEventListener('click', () => switchModule('finance'));

    // Close Modal Buttons
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => $(btn.getAttribute('data-close-modal')).classList.add('hidden'));
    });
    $('closeMemberDetailBtn').addEventListener('click', () => $('memberDetailDrawer').classList.add('hidden'));

    // Module 2: Members Filters, Checkboxes, Bulk Actions & Row Actions
    $('openCreateMemberBtn').addEventListener('click', () => openMemberModal(null));
    $('memberSearchInput').addEventListener('input', renderModule2Members);
    $('memberModeFilter').addEventListener('change', renderModule2Members);
    $('memberStatusFilter').addEventListener('change', renderModule2Members);

    $('selectAllMembersCb').addEventListener('change', (ev) => {
      if (ev.target.checked) state.members.forEach((m) => state.selectedMemberIds.add(m.id));
      else state.selectedMemberIds.clear();
      renderModule2Members();
    });

    $('membersTableBody').addEventListener('change', (ev) => {
      const cb = ev.target.closest('.member-cb');
      if (!cb) return;
      const id = cb.getAttribute('data-mid');
      if (cb.checked) state.selectedMemberIds.add(id);
      else state.selectedMemberIds.delete(id);
      updateBulkBar();
    });

    $('membersTableBody').addEventListener('click', async (ev) => {
      const balBtn = ev.target.closest('[data-act-bal]');
      if (balBtn) return openBalanceModal(balBtn.getAttribute('data-act-bal'));

      const asgBtn = ev.target.closest('[data-act-asg]');
      if (asgBtn) {
        switchModule('assignments');
        $('asgMemberSelect').value = asgBtn.getAttribute('data-act-asg');
        return;
      }

      const detBtn = ev.target.closest('[data-act-det]');
      if (detBtn) return openMemberDetailDrawer(detBtn.getAttribute('data-act-det'));

      const editBtn = ev.target.closest('[data-act-edit]');
      if (editBtn) return openMemberModal(editBtn.getAttribute('data-act-edit'));

      const pwBtn = ev.target.closest('[data-act-pw]');
      if (pwBtn) {
        const newPw = window.prompt(t('confirm.reset_pw'), '123456');
        if (newPw && newPw.trim()) {
          await DL.adminUpdateMember(pwBtn.getAttribute('data-act-pw'), { password: newPw.trim() });
          showToast(t('toast.pw_reset'));
          await refreshAllData();
        }
        return;
      }

      const togBtn = ev.target.closest('[data-act-tog]');
      if (togBtn) {
        const m = state.members.find((u) => u.id === togBtn.getAttribute('data-act-tog'));
        if (m) {
          await DL.adminUpdateMember(m.id, { is_active: !m.is_active });
          showToast(t('toast.member_updated'));
          await refreshAllData();
        }
        return;
      }

      const delBtn = ev.target.closest('[data-act-del]');
      if (delBtn) {
        if (!window.confirm(t('confirm.delete_member'))) return;
        await DL.adminDeleteMember(delBtn.getAttribute('data-act-del'));
        showToast(t('toast.member_deleted'));
        await refreshAllData();
      }
    });

    $('bulkDepositBtn').addEventListener('click', async () => {
      const val = window.prompt(t('bal.amount_label'), '1000');
      if (!val || Number(val) <= 0) return;
      try {
        const cnt = await DL.adminBulkDeposit(Array.from(state.selectedMemberIds), Number(val), '', state.admin.username);
        state.selectedMemberIds.clear();
        showToast(t('toast.bulk_updated', { count: cnt }));
        await refreshAllData();
      } catch (e) { showToast(e.message, true); }
    });

    $('bulkRateBtn').addEventListener('click', async () => {
      const val = window.prompt(t('mem.f_rate'), '7.5');
      if (val === null || val === '') return;
      try {
        const cnt = await DL.adminBulkCommissionRate(Array.from(state.selectedMemberIds), Number(val));
        state.selectedMemberIds.clear();
        showToast(t('toast.bulk_updated', { count: cnt }));
        await refreshAllData();
      } catch (e) { showToast(e.message, true); }
    });

    // Save Member Form
    $('memberForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const id = $('mfId').value;
        const payload = {
          username: $('mfUsername').value,
          full_name: $('mfFullName').value,
          phone: $('mfPhone').value,
          password: $('mfPassword').value,
          balance: $('mfBalance').value,
          commission_rate: $('mfRate').value,
          daily_limit: $('mfLimit').value,
          vip_level: $('mfVip').value,
          product_access_mode: $('mfMode').value,
          min_product_price: $('mfMinPrice').value,
          max_product_price: $('mfMaxPrice').value
        };
        if (id) {
          await DL.adminUpdateMember(id, payload);
          showToast(t('toast.member_updated'));
        } else {
          await DL.adminCreateMember(payload);
          showToast(t('toast.member_created', { name: payload.full_name }));
        }
        $('memberModal').classList.add('hidden');
        await refreshAllData();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Balance Modal Controls
    $('balOpRadios').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-bal-op]');
      if (!btn) return;
      state.balOp = btn.getAttribute('data-bal-op');
      document.querySelectorAll('[data-bal-op]').forEach((b) => b.classList.toggle('active', b === btn));
    });
    document.querySelectorAll('[data-qa]').forEach((btn) => {
      btn.addEventListener('click', () => { $('balAmountInput').value = btn.getAttribute('data-qa'); });
    });
    $('balanceAdjustForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const res = await DL.adminAdjustBalance(
          $('balUserId').value,
          $('balAmountInput').value,
          state.balOp,
          $('balNoteInput').value,
          state.admin.username
        );
        $('balanceModal').classList.add('hidden');
        showToast(t('toast.balance_ok', { balance: DL.formatTRY(res.balance_after) }));
        await refreshAllData();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Module 3: Assignments
    $('asgProductSearch').addEventListener('input', renderAsgProductPicker);
    $('asgProductPicker').addEventListener('change', (ev) => {
      const cb = ev.target.closest('.asg-prod-cb');
      if (!cb) return;
      if (cb.checked) state.selectedProductIdsForAssign.add(cb.value);
      else state.selectedProductIdsForAssign.delete(cb.value);
    });
    $('asgFilterMember').addEventListener('change', renderAssignmentsTable);

    $('assignmentCreateForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const ids = Array.from(state.selectedProductIdsForAssign);
        if (!ids.length) throw new Error(t('asg.select_products'));
        await DL.adminAssignProduct({
          user_id: $('asgMemberSelect').value,
          product_ids: ids,
          custom_commission_rate: $('asgCustomRate').value,
          usage_type: $('asgUsageType').value,
          priority: $('asgPriority').value,
          note: $('asgNote').value,
          assigned_by: state.admin.username
        });
        state.selectedProductIdsForAssign.clear();
        $('asgCustomRate').value = '';
        $('asgNote').value = '';
        showToast(t('toast.assigned_ok', { count: ids.length }));
        await refreshAllData();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    $('assignmentsTableBody').addEventListener('click', async (ev) => {
      const del = ev.target.closest('[data-del-asg]');
      if (!del) return;
      await DL.adminRemoveAssignment(del.getAttribute('data-del-asg'));
      showToast(t('toast.assignment_deleted'));
      await refreshAllData();
    });

    // Module 4: Products CMS
    $('openCreateProductBtn').addEventListener('click', () => openProductModal(null));
    $('openBulkProductBtn').addEventListener('click', () => $('bulkProductModal').classList.remove('hidden'));
    $('productSearchInput').addEventListener('input', renderModule4Products);
    $('productCategoryFilter').addEventListener('change', renderModule4Products);

    $('pfImgUrl').addEventListener('input', () => {
      const v = $('pfImgUrl').value.trim();
      if (v) $('pfPreviewImg').src = v;
    });
    $('pfImgFile').addEventListener('change', (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        $('pfImgUrl').value = reader.result;
        $('pfPreviewImg').src = reader.result;
      };
      reader.readAsDataURL(file);
    });

    $('productForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        await DL.adminSaveProduct({
          id: $('pfId').value || null,
          title: $('pfTitle').value,
          brand: $('pfBrand').value,
          category: $('pfCategory').value,
          price: $('pfPrice').value,
          old_price: $('pfOldPrice').value,
          custom_commission_rate: $('pfRate').value,
          rating: $('pfRating').value,
          review_count: $('pfReviews').value,
          badge: $('pfBadge').value,
          image_url: $('pfImgUrl').value
        });
        $('productModal').classList.add('hidden');
        showToast(t('toast.product_saved'));
        await refreshAllData();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    $('bulkProductForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const cnt = await DL.adminBulkUpdateProducts($('bpCategory').value, $('bpPricePct').value, $('bpCommRate').value);
        $('bulkProductModal').classList.add('hidden');
        showToast(t('toast.bulk_updated', { count: cnt }));
        await refreshAllData();
      } catch (err) { showToast(err.message, true); }
    });

    $('productsTableBody').addEventListener('click', async (ev) => {
      const ed = ev.target.closest('[data-edit-prod]');
      if (ed) return openProductModal(ed.getAttribute('data-edit-prod'));
      const cl = ev.target.closest('[data-clone-prod]');
      if (cl) {
        await DL.adminCloneProduct(cl.getAttribute('data-clone-prod'));
        showToast(t('toast.product_cloned'));
        return refreshAllData();
      }
      const tg = ev.target.closest('[data-tog-prod]');
      if (tg) {
        await DL.adminToggleProduct(tg.getAttribute('data-tog-prod'));
        showToast(t('toast.product_saved'));
        return refreshAllData();
      }
      const dl = ev.target.closest('[data-del-prod]');
      if (dl) {
        if (!window.confirm(t('confirm.delete_product'))) return;
        await DL.adminDeleteProduct(dl.getAttribute('data-del-prod'));
        showToast(t('toast.product_deleted'));
        return refreshAllData();
      }
    });

    // Module 5: Finance Approvals
    $('financeFilterTabs').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-fin-filter]');
      if (!btn) return;
      state.financeFilter = btn.getAttribute('data-fin-filter');
      document.querySelectorAll('[data-fin-filter]').forEach((b) => b.classList.toggle('active', b === btn));
      renderModule5Finance();
    });

    $('financeTableBody').addEventListener('click', async (ev) => {
      const appBtn = ev.target.closest('[data-fin-approve]');
      if (appBtn) {
        try {
          await DL.adminReviewFinanceRequest(appBtn.getAttribute('data-fin-approve'), 'approve', '', state.admin.username);
          showToast(t('toast.req_approved'));
          await refreshAllData();
        } catch (err) { showToast(err.message, true); }
        return;
      }
      const rejBtn = ev.target.closest('[data-fin-reject]');
      if (rejBtn) {
        try {
          await DL.adminReviewFinanceRequest(rejBtn.getAttribute('data-fin-reject'), 'reject', '', state.admin.username);
          showToast(t('toast.req_rejected'));
          await refreshAllData();
        } catch (err) { showToast(err.message, true); }
      }
    });

    // Module 6: Logs & Orders
    $('logsSubtabs').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-log-subtab]');
      if (!btn) return;
      state.logsSubtab = btn.getAttribute('data-log-subtab');
      document.querySelectorAll('[data-log-subtab]').forEach((b) => b.classList.toggle('active', b === btn));
      $('ordersTablePanel').classList.toggle('hidden', state.logsSubtab !== 'orders');
      $('walletLogsTablePanel').classList.toggle('hidden', state.logsSubtab !== 'wallet');
    });
    $('logMemberFilter').addEventListener('change', renderModule6Logs);
    $('logTypeFilter').addEventListener('change', renderModule6Logs);
    $('logDateFrom').addEventListener('change', renderModule6Logs);
    $('logDateTo').addEventListener('change', renderModule6Logs);
    $('exportCsvBtn').addEventListener('click', exportCsvReport);

    $('ordersTableBody').addEventListener('click', async (ev) => {
      const cancelBtn = ev.target.closest('[data-cancel-order]');
      if (!cancelBtn) return;
      if (!window.confirm(t('confirm.cancel_order'))) return;
      try {
        await DL.adminCancelOrder(cancelBtn.getAttribute('data-cancel-order'), state.admin.username);
        showToast(t('toast.order_cancelled'));
        await refreshAllData();
      } catch (err) { showToast(err.message, true); }
    });

    // Module 7: CMS & Banners & VIP
    $('addBannerSlideBtn').addEventListener('click', () => {
      state.cmsBannersDraft.push({
        id: 'bn-' + Date.now(),
        tag: 'NEW CAMPAIGN',
        title: 'VIP Exclusive Flash Bonus',
        sub: 'Instant principal refund & direct commission',
        cta: 'Explore Now',
        category: 'Elektronik',
        image_url: 'assets/banners/hero-1.webp'
      });
      renderCmsBannersEditor();
    });
    $('cmsBannersEditor').addEventListener('click', (ev) => {
      const rm = ev.target.closest('[data-rm-banner]');
      if (!rm) return;
      state.cmsBannersDraft.splice(parseInt(rm.getAttribute('data-rm-banner'), 10), 1);
      renderCmsBannersEditor();
    });
    $('saveCmsSettingsBtn').addEventListener('click', async () => {
      const banners = [];
      document.querySelectorAll('.banner-edit-card').forEach((card, i) => {
        const orig = state.cmsBannersDraft[i] || {};
        banners.push({
          ...orig,
          tag: card.querySelector('.bn-tag').value.trim(),
          title: card.querySelector('.bn-title').value.trim(),
          sub: card.querySelector('.bn-sub').value.trim(),
          cta: card.querySelector('.bn-cta').value.trim(),
          image_url: card.querySelector('.bn-img').value.trim() || 'assets/banners/hero-1.webp'
        });
      });
      const vipTiers = [];
      document.querySelectorAll('#cmsVipTableBody tr').forEach((row, i) => {
        const orig = state.cmsVipDraft[i] || {};
        vipTiers.push({
          level: orig.level,
          default_rate: Number(row.querySelector('.vip-rate').value || 5),
          default_limit: parseInt(row.querySelector('.vip-limit').value || 30, 10),
          min_balance: Number(row.querySelector('.vip-minbal').value || 0)
        });
      });
      await DL.adminSaveSiteSettings({
        site_name: $('cmsSiteName').value.trim() || 'HepsiKomisyon',
        site_tagline: $('cmsSiteTagline').value.trim(),
        announcement: $('cmsAnnouncement').value.trim(),
        banners,
        vip_tiers: vipTiers
      });
      showToast(t('toast.saved'));
      await refreshAllData();
    });

    // Module 8: System Settings, Password, Backup & Supabase Diagnostics
    $('sysGlobalForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      await DL.adminSaveSiteSettings({
        default_commission_rate: Number($('sysDefaultRate').value || 5),
        default_daily_limit: parseInt($('sysDefaultLimit').value || 30, 10),
        maintenance_mode: $('sysMaintToggle').checked,
        maintenance_message: $('sysMaintMsg').value.trim()
      });
      showToast(t('toast.saved'));
      await refreshAllData();
    });

    $('sysPasswordForm').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const p1 = $('sysNewPass').value;
      const p2 = $('sysConfirmPass').value;
      if (p1 !== p2) return showToast('Passwords do not match', true);
      try {
        await DL.adminChangePassword(state.admin.id, p1);
        $('sysNewPass').value = '';
        $('sysConfirmPass').value = '';
        showToast(t('toast.pw_reset'));
      } catch (err) { showToast(err.message, true); }
    });

    $('exportBackupBtn').addEventListener('click', () => {
      const json = DL.exportFullBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `hepsikomisyon_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      showToast(t('toast.backup_exported'));
    });

    $('importBackupFile').addEventListener('change', (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          DL.importFullBackup(reader.result);
          showToast(t('toast.backup_restored'));
          await refreshAllData();
        } catch (err) { showToast(err.message, true); }
      };
      reader.readAsText(file);
    });

    $('resetDemoBtn').addEventListener('click', async () => {
      if (!window.confirm(t('confirm.reset_demo'))) return;
      DL.resetDemoData();
      showToast(t('toast.demo_reset'));
      await refreshAllData();
    });

    $('testSupabaseBtn').addEventListener('click', async () => {
      const res = await DL.testSupabaseConnection();
      $('supabaseStatusBox').textContent = (res.connected ? '✅ ' : '⚡ ') + res.message;
      showToast(res.message);
    });
  }

  // ---------------------------------------------------------------------------
  // BOOTSTRAP (ADMIN DEFAULTS TO zh-CN / 简体中文)
  // ---------------------------------------------------------------------------
  async function boot() {
    I18N.init('zh-CN', 'hb_lang_admin');
    await DL.init();
    initMotion();
    bindEvents();
    await checkAuth();
    DL.subscribe(() => {
      if (state.admin) refreshAllData();
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
