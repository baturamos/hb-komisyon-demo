/**
 * HB Komisyon Platformu — Yönetici Paneli (admin.html) Mantığı
 */
(function () {
  'use strict';

  const DL = window.HBDataLayer;
  const CFG = window.HB_CONFIG || {};

  const state = {
    admin: null,
    activeTab: 'members',
    members: [],
    products: [],
    assignments: [],
    orders: [],
    walletLogs: [],
    balanceModalOp: 'deposit',
    balanceModalUser: null,
    assignModalUser: null
  };

  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------------------
  // BAŞLATMA
  // ---------------------------------------------------------------------------
  async function bootstrap() {
    await DL.init();
    populateCategorySelects();
    bindEvents();

    const syncEl = $('adminSyncBadge');
    if (syncEl) {
      syncEl.textContent = DL.isSupabaseMode()
        ? '● Canlı Supabase Realtime'
        : '● Yerel Canlı Senkron (Demo)';
    }

    state.admin = await DL.getCurrentAdmin();
    if (state.admin) {
      showDashboard();
      await refreshAll();
    } else {
      showLogin();
    }

    DL.subscribe(async () => {
      if (state.admin) {
        await refreshAll();
      }
    });
  }

  function showLogin() {
    $('adminLoginView').classList.remove('hidden');
    $('adminDashboardView').classList.add('hidden');
  }

  function showDashboard() {
    $('adminLoginView').classList.add('hidden');
    $('adminDashboardView').classList.remove('hidden');
  }

  function populateCategorySelects() {
    const opts = DL.CATEGORIES.map(
      (c) => `<option value="${DL.escapeHtml(c.id)}">${DL.escapeHtml(c.name)}</option>`
    ).join('');
    $('productCatFilter').innerHTML = `<option value="">Tüm Kategoriler</option>${opts}`;
    $('pfCategory').innerHTML = opts;
  }

  async function refreshAll() {
    const [kpis, members, products, assignments, orders, walletLogs] = await Promise.all([
      DL.getAdminKPIs(),
      DL.getMembers(),
      DL.getProducts(true),
      DL.getAssignments(),
      DL.getOrders(),
      DL.getWalletLogs()
    ]);

    state.members = members;
    state.products = products;
    state.assignments = assignments;
    state.orders = orders;
    state.walletLogs = walletLogs;

    // KPI Kartları
    $('kpiTotalMembers').textContent = kpis.totalMembers;
    $('kpiTotalBalance').textContent = DL.formatTRY(kpis.totalBalance);
    $('kpiTotalCommission').textContent = DL.formatTRY(kpis.totalCommission);
    $('kpiTodayOrders').textContent = kpis.todayOrderCount;
    $('kpiActiveAssignments').textContent = kpis.activeAssignments;

    // Log üye filtresi güncelle
    const currentMemberFilter = $('logMemberFilter').value;
    $('logMemberFilter').innerHTML =
      `<option value="">Tüm Üyeler</option>` +
      members
        .map((m) => `<option value="${DL.escapeHtml(m.id)}">${DL.escapeHtml(m.full_name)} (@${DL.escapeHtml(m.username)})</option>`)
        .join('');
    $('logMemberFilter').value = currentMemberFilter;

    await renderMembersTable();
    renderProductsTable();
    renderLogsTables();

    if (state.assignModalUser && !$('assignModal').classList.contains('hidden')) {
      renderExistingAssignments(state.assignModalUser.id);
    }
  }

  // ---------------------------------------------------------------------------
  // SEKME 1: ÜYELER & BAKİYE TABLOSU
  // ---------------------------------------------------------------------------
  async function renderMembersTable() {
    const q = ($('memberSearchInput').value || '').trim().toLowerCase();
    const list = state.members.filter(
      (m) =>
        !q ||
        m.username.toLowerCase().includes(q) ||
        m.full_name.toLowerCase().includes(q) ||
        (m.phone || '').toLowerCase().includes(q)
    );

    const rows = await Promise.all(
      list.map(async (m) => {
        const today = await DL.getTodayStatsForUser(m.id);
        const activeAsg = state.assignments.filter(
          (a) => a.user_id === m.id && a.is_active && (a.usage_type === 'unlimited' || (a.used_count || 0) < (a.max_uses || 1))
        ).length;
        const modeInfo = (CFG.ACCESS_MODES && CFG.ACCESS_MODES[m.product_access_mode]) || {
          shortLabel: m.product_access_mode
        };
        const modeBadgeClass =
          m.product_access_mode === 'assigned_only'
            ? 'b-purple'
            : m.product_access_mode === 'balance_range'
            ? 'b-blue'
            : 'b-orange';

        return `
          <tr data-member-id="${DL.escapeHtml(m.id)}" data-member-username="${DL.escapeHtml(m.username)}">
            <td>
              <div class="user-cell">
                <strong>${DL.escapeHtml(m.full_name)} <span class="badge b-gray">${DL.escapeHtml(m.vip_level)}</span></strong>
                <span>@${DL.escapeHtml(m.username)} · ${DL.escapeHtml(m.phone || '-')}</span>
              </div>
            </td>
            <td>
              <strong style="font-size:15px;color:#0F172A;">${DL.formatTRYExact(m.balance)}</strong>
              <div style="font-size:11px;color:#15803D;">Toplam Kazanç: +${DL.formatTRY(m.total_commission)}</div>
            </td>
            <td><span class="badge b-green">%${m.commission_rate}</span></td>
            <td><strong>${today.todayCount} / ${m.daily_limit}</strong></td>
            <td>
              <span class="badge ${modeBadgeClass}">${DL.escapeHtml(modeInfo.shortLabel)}</span>
              <div style="font-size:11px;color:#64748B;margin-top:3px;">${DL.formatTRY(m.min_product_price)} – ${DL.formatTRY(m.max_product_price)}</div>
            </td>
            <td>
              <span class="badge ${activeAsg > 0 ? 'b-purple' : 'b-gray'}">${activeAsg} Aktif</span>
            </td>
            <td>
              <span class="badge ${m.is_active ? 'b-green' : 'b-red'}">${m.is_active ? 'Aktif' : 'Pasif'}</span>
            </td>
            <td>
              <div class="action-row">
                <button type="button" class="btn-sm btn-sm-deposit" data-act="deposit" data-uid="${DL.escapeHtml(m.id)}">+ Bakiye Yükle</button>
                <button type="button" class="btn-sm btn-sm-withdraw" data-act="withdraw" data-uid="${DL.escapeHtml(m.id)}">- Bakiye Düş</button>
                <button type="button" class="btn-sm btn-sm-assign" data-act="assign" data-uid="${DL.escapeHtml(m.id)}">✦ Ürün Ata</button>
                <button type="button" class="btn-sm btn-sm-edit" data-act="edit" data-uid="${DL.escapeHtml(m.id)}">Düzenle</button>
              </div>
            </td>
          </tr>
        `;
      })
    );

    $('membersTableBody').innerHTML = rows.length
      ? rows.join('')
      : `<tr><td colspan="8" style="text-align:center;padding:24px;color:#64748B;">Eşleşen üye bulunamadı.</td></tr>`;
  }

  // ---------------------------------------------------------------------------
  // SEKME 2: ÜRÜN KATALOĞU TABLOSU
  // ---------------------------------------------------------------------------
  function renderProductsTable() {
    const q = ($('productSearchInput').value || '').trim().toLowerCase();
    const cat = $('productCatFilter').value;

    const list = state.products.filter((p) => {
      if (cat && p.category !== cat) return false;
      if (q && !p.title.toLowerCase().includes(q) && !p.brand.toLowerCase().includes(q)) return false;
      return true;
    });

    $('productsTableBody').innerHTML = list.length
      ? list
          .map(
            (p) => `
          <tr>
            <td>
              <div class="prod-cell">
                <img class="prod-thumb" src="${p.image_url}" alt="">
                <div>
                  <strong style="color:#0F172A;">${DL.escapeHtml(p.title)}</strong>
                  <div style="font-size:11.5px;color:#64748B;">${DL.escapeHtml(p.brand)} · ${DL.escapeHtml(p.sku || p.id)}</div>
                </div>
              </div>
            </td>
            <td>
              <span class="badge b-gray">${DL.escapeHtml(p.category)}</span>
              <div style="font-size:11px;color:#64748B;margin-top:2px;">${DL.escapeHtml(p.subcategory || '')}</div>
            </td>
            <td>
              <strong>${DL.formatTRYExact(p.price)}</strong>
              ${p.old_price > p.price ? `<div style="font-size:11px;color:#94A3B8;text-decoration:line-through;">${DL.formatTRYExact(p.old_price)}</div>` : ''}
            </td>
            <td>
              ${p.custom_commission_rate != null ? `<span class="badge b-orange">%${p.custom_commission_rate} Özel</span>` : `<span style="font-size:12px;color:#64748B;">Üye Varsayılanı</span>`}
            </td>
            <td>
              <span class="badge ${p.is_active ? 'b-green' : 'b-red'}">${p.is_active ? 'Aktif' : 'Pasif'}</span>
            </td>
            <td>
              <div class="action-row">
                <button type="button" class="btn-sm btn-sm-edit" data-pact="edit" data-pid="${DL.escapeHtml(p.id)}">Düzenle</button>
                <button type="button" class="btn-sm ${p.is_active ? 'btn-sm-withdraw' : 'btn-sm-deposit'}" data-pact="toggle" data-pid="${DL.escapeHtml(p.id)}">
                  ${p.is_active ? 'Pasif Yap' : 'Aktif Yap'}
                </button>
              </div>
            </td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748B;">Ürün bulunamadı.</td></tr>`;
  }

  // ---------------------------------------------------------------------------
  // SEKME 3: CANLI SİPARİŞ & BAKİYE LOGLARI
  // ---------------------------------------------------------------------------
  function renderLogsTables() {
    const userId = $('logMemberFilter').value;
    const type = $('logTypeFilter').value;
    const dateFrom = $('logDateFrom').value;
    const dateTo = $('logDateTo').value;

    const userMap = new Map(state.members.map((m) => [m.id, m]));

    const filterFn = (item) => {
      if (userId && item.user_id !== userId) return false;
      if (dateFrom) {
        const fromTs = new Date(dateFrom + 'T00:00:00').getTime();
        if (new Date(item.created_at).getTime() < fromTs) return false;
      }
      if (dateTo) {
        const toTs = new Date(dateTo + 'T23:59:59.999').getTime();
        if (new Date(item.created_at).getTime() > toTs) return false;
      }
      return true;
    };

    const filteredOrders = state.orders.filter(filterFn);
    const filteredLogs = state.walletLogs.filter((l) => {
      if (!filterFn(l)) return false;
      if (type !== 'all' && l.type !== type) return false;
      return true;
    });

    $('ordersCountChip').textContent = filteredOrders.length;
    $('walletLogsCountChip').textContent = filteredLogs.length;

    $('ordersTableBody').innerHTML = filteredOrders.length
      ? filteredOrders
          .map((o) => {
            const u = userMap.get(o.user_id);
            return `
              <tr>
                <td>
                  <strong>${DL.escapeHtml(o.order_no)}</strong>
                  <div style="font-size:11px;color:#64748B;">${DL.formatDateTime(o.created_at)}</div>
                </td>
                <td>${u ? `<strong>${DL.escapeHtml(u.username)}</strong>` : o.user_id}</td>
                <td>
                  ${DL.escapeHtml(o.product_title)}
                  ${o.is_assigned_order ? '<span class="badge b-purple" style="margin-left:4px;">Özel Atama</span>' : ''}
                </td>
                <td>${DL.formatTRYExact(o.product_price)} <span style="font-size:11px;color:#7E22CE;">(İade)</span></td>
                <td><strong style="color:#15803D;">+${DL.formatTRYExact(o.commission_amount)} (%${o.commission_rate})</strong></td>
                <td><strong>${DL.formatTRYExact(o.balance_after)}</strong></td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="6" style="text-align:center;padding:20px;color:#64748B;">Kayıtlı sipariş bulunamadı.</td></tr>`;

    const typeMeta = {
      admin_deposit: { label: 'Admin Yükleme', cls: 'b-blue' },
      admin_withdraw: { label: 'Admin Düşüm', cls: 'b-red' },
      principal_refund: { label: 'Ana Tutar İade', cls: 'b-purple' },
      commission: { label: 'Komisyon Kazancı', cls: 'b-green' }
    };

    $('walletLogsTableBody').innerHTML = filteredLogs.length
      ? filteredLogs
          .map((l) => {
            const u = userMap.get(l.user_id);
            const meta = typeMeta[l.type] || { label: l.type, cls: 'b-gray' };
            const isNeg = Number(l.amount) < 0;
            const prefix = l.type === 'principal_refund' ? '↺ ' : isNeg ? '' : '+';
            return `
              <tr>
                <td style="white-space:nowrap;">${DL.formatDateTime(l.created_at)}</td>
                <td>${u ? `<strong>${DL.escapeHtml(u.username)}</strong>` : l.user_id}</td>
                <td><span class="badge ${meta.cls}">${meta.label}</span></td>
                <td><strong style="color:${l.type === 'principal_refund' ? '#7E22CE' : isNeg ? '#DC2626' : '#15803D'};">${prefix}${DL.formatTRYExact(Math.abs(l.amount))}</strong></td>
                <td style="white-space:nowrap;">${DL.formatTRY(l.balance_before)} → <strong>${DL.formatTRY(l.balance_after)}</strong></td>
                <td>${DL.escapeHtml(l.note)}</td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="6" style="text-align:center;padding:20px;color:#64748B;">Bakiye hareketi bulunamadı.</td></tr>`;
  }

  // ---------------------------------------------------------------------------
  // MODAL İŞLEMLERİ: BAKİYE YÜKLE / DÜŞ
  // ---------------------------------------------------------------------------
  function openBalanceModal(userId, operation) {
    const user = state.members.find((m) => m.id === userId);
    if (!user) return;
    state.balanceModalUser = user;
    state.balanceModalOp = operation === 'withdraw' ? 'withdraw' : 'deposit';

    $('balUserId').value = user.id;
    $('balAmountInput').value = '';
    $('balNoteInput').value = '';
    $('balErrorBox').classList.add('hidden');
    $('balUserInfo').innerHTML = `
      <strong>${DL.escapeHtml(user.full_name)} (@${DL.escapeHtml(user.username)})</strong> ·
      Mevcut Bakiye: <strong>${DL.formatTRYExact(user.balance)}</strong>
    `;

    updateBalanceModalUI();
    openModal('balanceModal');
  }

  function updateBalanceModalUI() {
    const isDeposit = state.balanceModalOp === 'deposit';
    $('balanceModalTitle').textContent = isDeposit ? 'Üyeye Bakiye Yükle' : 'Üyeden Bakiye Düş';
    $('opDepositBtn').classList.toggle('active', isDeposit);
    $('opWithdrawBtn').classList.toggle('active', !isDeposit);

    const curr = Number((state.balanceModalUser && state.balanceModalUser.balance) || 0);
    const amt = Number($('balAmountInput').value || 0);
    const next = isDeposit ? curr + amt : curr - amt;
    $('balPreviewStrip').innerHTML =
      amt > 0
        ? `İşlem Sonrası Yeni Bakiye: ${DL.formatTRYExact(curr)} ${isDeposit ? '+' : '-'} ${DL.formatTRYExact(amt)} = <strong>${DL.formatTRYExact(next)}</strong>`
        : `Mevcut Bakiye: <strong>${DL.formatTRYExact(curr)}</strong> · Tutar seçin veya girin.`;
  }

  // ---------------------------------------------------------------------------
  // MODAL İŞLEMLERİ: ÜRÜN ATA
  // ---------------------------------------------------------------------------
  function openAssignModal(userId) {
    const user = state.members.find((m) => m.id === userId);
    if (!user) return;
    state.assignModalUser = user;

    $('assignUserId').value = user.id;
    $('assignCustomRate').value = '';
    $('assignUsageType').value = 'single';
    $('assignNoteInput').value = '';
    $('assignUserInfo').innerHTML = `
      <strong>${DL.escapeHtml(user.full_name)} (@${DL.escapeHtml(user.username)})</strong> ·
      Bakiye: <strong>${DL.formatTRYExact(user.balance)}</strong> ·
      Varsayılan Komisyon: <strong>%${user.commission_rate}</strong>
    `;

    const activeProducts = state.products.filter((p) => p.is_active);
    $('assignProductSelect').innerHTML = activeProducts
      .map(
        (p) =>
          `<option value="${DL.escapeHtml(p.id)}">${DL.formatTRY(p.price)} — ${DL.escapeHtml(p.brand)} ${DL.escapeHtml(p.title)}</option>`
      )
      .join('');

    renderExistingAssignments(user.id);
    openModal('assignModal');
  }

  function renderExistingAssignments(userId) {
    const prodMap = new Map(state.products.map((p) => [p.id, p]));
    const list = state.assignments.filter((a) => a.user_id === userId);

    $('existingAssignmentsList').innerHTML = list.length
      ? list
          .map((a) => {
            const p = prodMap.get(a.product_id);
            const usageTxt = a.usage_type === 'unlimited' ? `Sınırsız (${a.used_count} kez)` : `Tek Seferlik (${a.used_count}/1)`;
            return `
              <div class="asg-item-row">
                <div>
                  <strong>${p ? DL.escapeHtml(p.title) : a.product_id}</strong>
                  <div style="color:#64748B;margin-top:2px;">
                    ${p ? DL.formatTRY(p.price) : ''} ·
                    Komisyon: ${a.custom_commission_rate != null ? '%' + a.custom_commission_rate + ' (Özel)' : 'Üye Oranı'} ·
                    ${usageTxt} ·
                    <span class="badge ${a.is_active ? 'b-green' : 'b-gray'}">${a.is_active ? 'Aktif' : 'Kullanıldı'}</span>
                  </div>
                </div>
                <button type="button" class="btn-sm btn-sm-withdraw" data-remove-asg="${DL.escapeHtml(a.id)}">Kaldır</button>
              </div>
            `;
          })
          .join('')
      : `<div style="font-size:13px;color:#64748B;padding:10px 0;">Bu üye için henüz özel atanmış ürün yok.</div>`;
  }

  // ---------------------------------------------------------------------------
  // MODAL İŞLEMLERİ: ÜYE EKLE / DÜZENLE
  // ---------------------------------------------------------------------------
  function openMemberModal(userId) {
    $('mfErrorBox').classList.add('hidden');
    if (userId) {
      const u = state.members.find((m) => m.id === userId);
      if (!u) return;
      $('memberModalTitle').textContent = `Üye Düzenle (@${u.username})`;
      $('mfUserId').value = u.id;
      $('mfUsername').value = u.username;
      $('mfUsername').disabled = true;
      $('mfFullName').value = u.full_name;
      $('mfPhone').value = u.phone || '';
      $('mfPassword').value = '';
      $('mfPassword').required = false;
      $('mfPassHint').textContent = '(Boş bırakılırsa değişmez)';
      $('mfBalanceGroup').classList.add('hidden');
      $('mfCommissionRate').value = u.commission_rate;
      $('mfDailyLimit').value = u.daily_limit;
      $('mfVipLevel').value = u.vip_level || 'Standart';
      $('mfAccessMode').value = u.product_access_mode || 'hybrid';
      $('mfMinPrice').value = u.min_product_price || 0;
      $('mfMaxPrice').value = u.max_product_price || 100000;
      $('mfActiveGroup').classList.remove('hidden');
      $('mfIsActive').checked = u.is_active !== false;
    } else {
      $('memberModalTitle').textContent = 'Yeni Üye Ekle';
      $('mfUserId').value = '';
      $('mfUsername').value = '';
      $('mfUsername').disabled = false;
      $('mfFullName').value = '';
      $('mfPhone').value = '';
      $('mfPassword').value = '123456';
      $('mfPassword').required = true;
      $('mfPassHint').textContent = '';
      $('mfBalanceGroup').classList.remove('hidden');
      $('mfBalance').value = 2500;
      $('mfCommissionRate').value = 5;
      $('mfDailyLimit').value = 30;
      $('mfVipLevel').value = 'Standart';
      $('mfAccessMode').value = 'hybrid';
      $('mfMinPrice').value = 0;
      $('mfMaxPrice').value = 100000;
      $('mfActiveGroup').classList.add('hidden');
    }
    openModal('memberModal');
  }

  // ---------------------------------------------------------------------------
  // MODAL İŞLEMLERİ: ÜRÜN EKLE / DÜZENLE
  // ---------------------------------------------------------------------------
  function openProductModal(productId) {
    $('pfErrorBox').classList.add('hidden');
    if (productId) {
      const p = state.products.find((x) => x.id === productId);
      if (!p) return;
      $('productModalTitle').textContent = 'Ürünü Düzenle';
      $('pfProductId').value = p.id;
      $('pfTitle').value = p.title;
      $('pfBrand').value = p.brand;
      $('pfCategory').value = p.category;
      $('pfSubcategory').value = p.subcategory || '';
      $('pfPrice').value = p.price;
      $('pfOldPrice').value = p.old_price || '';
      $('pfCustomRate').value = p.custom_commission_rate != null ? p.custom_commission_rate : '';
      $('pfImageUrl').value = (p.image_url || '').startsWith('http') ? p.image_url : '';
      $('pfIsActive').checked = p.is_active !== false;
    } else {
      $('productModalTitle').textContent = 'Yeni Ürün Ekle';
      $('pfProductId').value = '';
      $('pfTitle').value = '';
      $('pfBrand').value = '';
      $('pfCategory').value = 'Elektronik';
      $('pfSubcategory').value = '';
      $('pfPrice').value = '';
      $('pfOldPrice').value = '';
      $('pfCustomRate').value = '';
      $('pfImageUrl').value = '';
      $('pfIsActive').checked = true;
    }
    openModal('productModal');
  }

  // ---------------------------------------------------------------------------
  // YARDIMCILAR
  // ---------------------------------------------------------------------------
  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  function showToast(msg, type) {
    const wrap = $('adminToastContainer');
    const div = document.createElement('div');
    div.className = 'toast ' + (type || 'success');
    div.textContent = msg;
    wrap.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s';
      setTimeout(() => div.remove(), 260);
    }, 3200);
  }

  // ---------------------------------------------------------------------------
  // OLAY BAĞLANTILARI
  // ---------------------------------------------------------------------------
  function bindEvents() {
    // Admin Giriş
    $('fillAdminDemoBtn').addEventListener('click', () => {
      $('adminUsername').value = 'admin';
      $('adminPassword').value = '123456';
      $('adminLoginError').classList.add('hidden');
    });

    $('adminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('adminLoginError').classList.add('hidden');
      try {
        state.admin = await DL.loginAdmin($('adminUsername').value, $('adminPassword').value);
        showDashboard();
        await refreshAll();
        showToast('Yönetici paneline hoş geldiniz.', 'success');
      } catch (err) {
        $('adminLoginError').textContent = err.message || 'Giriş başarısız.';
        $('adminLoginError').classList.remove('hidden');
      }
    });

    $('adminLogoutBtn').addEventListener('click', () => {
      DL.logoutAdmin();
      state.admin = null;
      showLogin();
    });

    $('resetDemoBtn').addEventListener('click', async () => {
      DL.resetDemoData();
      await refreshAll();
      showToast('Demo verileri başlangıç durumuna sıfırlandı.', 'success');
    });

    // Sekme geçişleri
    document.querySelectorAll('.admin-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.dataset.tab;
        document.querySelectorAll('.admin-tab').forEach((b) => b.classList.toggle('active', b === btn));
        $('panelMembers').classList.toggle('hidden', state.activeTab !== 'members');
        $('panelProducts').classList.toggle('hidden', state.activeTab !== 'products');
        $('panelLogs').classList.toggle('hidden', state.activeTab !== 'logs');
      });
    });

    // Arama & Filtreler
    $('memberSearchInput').addEventListener('input', renderMembersTable);
    $('productSearchInput').addEventListener('input', renderProductsTable);
    $('productCatFilter').addEventListener('change', renderProductsTable);
    $('logMemberFilter').addEventListener('change', renderLogsTables);
    $('logTypeFilter').addEventListener('change', renderLogsTables);
    $('logDateFrom').addEventListener('change', renderLogsTables);
    $('logDateTo').addEventListener('change', renderLogsTables);
    $('clearLogFiltersBtn').addEventListener('click', () => {
      $('logMemberFilter').value = '';
      $('logTypeFilter').value = 'all';
      $('logDateFrom').value = '';
      $('logDateTo').value = '';
      renderLogsTables();
    });

    // Üye tablosu hızlı aksiyonlar
    $('membersTableBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const uid = btn.dataset.uid;
      if (act === 'deposit' || act === 'withdraw') openBalanceModal(uid, act);
      else if (act === 'assign') openAssignModal(uid);
      else if (act === 'edit') openMemberModal(uid);
    });

    // Yeni Üye / Ürün butonları
    $('openNewMemberModalBtn').addEventListener('click', () => openMemberModal(null));
    $('openNewProductModalBtn').addEventListener('click', () => openProductModal(null));

    // Ürün tablosu aksiyonlar
    $('productsTableBody').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-pact]');
      if (!btn) return;
      const act = btn.dataset.pact;
      const pid = btn.dataset.pid;
      if (act === 'edit') {
        openProductModal(pid);
      } else if (act === 'toggle') {
        try {
          const updated = await DL.adminToggleProduct(pid);
          await refreshAll();
          showToast(`Ürün ${updated.is_active ? 'aktif' : 'pasif'} yapıldı.`, 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    });

    // Bakiye Modal olayları
    $('opDepositBtn').addEventListener('click', () => {
      state.balanceModalOp = 'deposit';
      updateBalanceModalUI();
    });
    $('opWithdrawBtn').addEventListener('click', () => {
      state.balanceModalOp = 'withdraw';
      updateBalanceModalUI();
    });
    document.querySelectorAll('.quick-amt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('balAmountInput').value = btn.dataset.amt;
        updateBalanceModalUI();
      });
    });
    $('balAmountInput').addEventListener('input', updateBalanceModalUI);

    $('balanceForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('balErrorBox').classList.add('hidden');
      try {
        const res = await DL.adminAdjustBalance(
          $('balUserId').value,
          Number($('balAmountInput').value),
          state.balanceModalOp,
          $('balNoteInput').value,
          state.admin ? state.admin.username : 'admin'
        );
        closeModal('balanceModal');
        await refreshAll();
        showToast(
          `Bakiye güncellendi! Yeni bakiye: ${DL.formatTRYExact(res.balance_after)}`,
          'success'
        );
      } catch (err) {
        $('balErrorBox').textContent = err.message;
        $('balErrorBox').classList.remove('hidden');
      }
    });

    // Ürün Atama Formu & Kaldırma
    $('assignProductForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await DL.adminAssignProduct({
          user_id: $('assignUserId').value,
          product_id: $('assignProductSelect').value,
          custom_commission_rate: $('assignCustomRate').value,
          usage_type: $('assignUsageType').value,
          note: $('assignNoteInput').value,
          assigned_by: state.admin ? state.admin.username : 'admin'
        });
        $('assignCustomRate').value = '';
        $('assignNoteInput').value = '';
        await refreshAll();
        showToast('Özel ürün başarıyla atandı! Vitrine anında yansıdı.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('existingAssignmentsList').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-remove-asg]');
      if (!btn) return;
      await DL.adminRemoveAssignment(btn.dataset.removeAsg);
      await refreshAll();
      showToast('Özel ürün ataması kaldırıldı.', 'success');
    });

    // Üye Ekle / Düzenle Formu
    $('memberForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('mfErrorBox').classList.add('hidden');
      const uid = $('mfUserId').value;
      try {
        if (uid) {
          await DL.adminUpdateMember(uid, {
            full_name: $('mfFullName').value,
            phone: $('mfPhone').value,
            password: $('mfPassword').value,
            commission_rate: Number($('mfCommissionRate').value),
            daily_limit: Number($('mfDailyLimit').value),
            vip_level: $('mfVipLevel').value,
            product_access_mode: $('mfAccessMode').value,
            min_product_price: Number($('mfMinPrice').value),
            max_product_price: Number($('mfMaxPrice').value),
            is_active: $('mfIsActive').checked
          });
          showToast('Üye bilgileri güncellendi.', 'success');
        } else {
          await DL.adminCreateMember({
            username: $('mfUsername').value,
            full_name: $('mfFullName').value,
            phone: $('mfPhone').value,
            password: $('mfPassword').value,
            balance: Number($('mfBalance').value),
            commission_rate: Number($('mfCommissionRate').value),
            daily_limit: Number($('mfDailyLimit').value),
            vip_level: $('mfVipLevel').value,
            product_access_mode: $('mfAccessMode').value,
            min_product_price: Number($('mfMinPrice').value),
            max_product_price: Number($('mfMaxPrice').value)
          });
          showToast('Yeni üye başarıyla oluşturuldu.', 'success');
        }
        closeModal('memberModal');
        await refreshAll();
      } catch (err) {
        $('mfErrorBox').textContent = err.message;
        $('mfErrorBox').classList.remove('hidden');
      }
    });

    // Ürün Ekle / Düzenle Formu
    $('productForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('pfErrorBox').classList.add('hidden');
      try {
        await DL.adminSaveProduct({
          id: $('pfProductId').value || null,
          title: $('pfTitle').value,
          brand: $('pfBrand').value,
          category: $('pfCategory').value,
          subcategory: $('pfSubcategory').value,
          price: Number($('pfPrice').value),
          old_price: $('pfOldPrice').value ? Number($('pfOldPrice').value) : null,
          custom_commission_rate: $('pfCustomRate').value,
          image_url: $('pfImageUrl').value,
          is_active: $('pfIsActive').checked
        });
        closeModal('productModal');
        await refreshAll();
        showToast('Ürün kataloğu güncellendi.', 'success');
      } catch (err) {
        $('pfErrorBox').textContent = err.message;
        $('pfErrorBox').classList.remove('hidden');
      }
    });

    // Modal Kapatma
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.add('hidden');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
