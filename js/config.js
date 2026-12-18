/**
 * HB Komisyon Platformu - Yapılandırma Dosyası
 *
 * Canlı Supabase bağlantısı için SUPABASE_URL ve SUPABASE_ANON_KEY alanlarını doldurun.
 * Boş bırakıldığında uygulama otomatik olarak localStorage + BroadcastChannel destekli
 * tam senkronize yerel demo modunda çalışır (Admin <-> Vitrin anlık güncellenir).
 */
window.HB_CONFIG = {
  APP_NAME: 'HepsiKomisyon',
  CURRENCY_SYMBOL: '₺',
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  STORAGE_KEY: 'hb_komisyon_platform_db_v1',
  SESSION_KEY_MEMBER: 'hb_komisyon_member_session_v1',
  SESSION_KEY_ADMIN: 'hb_komisyon_admin_session_v1',
  BROADCAST_CHANNEL: 'hb_komisyon_realtime_sync_v1',
  DEFAULT_DAILY_LIMIT: 30,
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
