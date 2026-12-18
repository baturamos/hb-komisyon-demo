/**
 * HepsiKomisyon v2 — Platform Configuration
 *
 * Leave SUPABASE_URL & SUPABASE_ANON_KEY empty for zero-config localStorage + BroadcastChannel
 * realtime sync between Storefront (index.html) and Executive Admin Panel (admin.html).
 */
window.HB_CONFIG = {
  APP_NAME: 'HepsiKomisyon',
  CURRENCY_SYMBOL: '₺',
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  STORAGE_KEY: 'hb_komisyon_platform_db_v2',
  SESSION_KEY_MEMBER: 'hb_komisyon_member_session_v2',
  SESSION_KEY_ADMIN: 'hb_komisyon_admin_session_v2',
  BROADCAST_CHANNEL: 'hb_komisyon_realtime_sync_v2',
  DEFAULT_DAILY_LIMIT: 30,
  VIP_LEVELS: ['Standart', 'Silver', 'Gold', 'Platinum', 'Diamond'],
  ACCESS_MODES: {
    hybrid: {
      label: 'Hibrit (Bakiye + Özel Atama)',
      shortLabel: 'Hibrit',
      description: 'Bakiye/fiyat aralığındaki ürünler ve adminin özel atadığı ürünler aktif olur.'
    },
    balance_range: {
      label: 'Sadece Bakiye Aralığı',
      shortLabel: 'Bakiye Aralığı',
      description: 'Yalnızca üyenin bakiye ve min-max fiyat aralığındaki ürünler aktif olur.'
    },
    assigned_only: {
      label: 'Sadece Admin Atamaları',
      shortLabel: 'Özel Atama Modu',
      description: 'Yalnızca admin tarafından üyeye özel olarak atanan ürünler aktif olur.'
    }
  }
};
