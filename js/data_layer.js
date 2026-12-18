/**
 * HepsiKomisyon v2 — Core Data & Realtime Sync Layer
 *
 * Preserves 100% of core business logic:
 * - Zero shipping / zero address / zero bank card POS
 * - Instant Principal Refund + Direct Balance Commission on every purchase
 * - 3-Mode Hybrid Product Access: 'hybrid' | 'balance_range' | 'assigned_only'
 * - Full Supabase Realtime + LocalStorage/BroadcastChannel dual-engine
 * - Extended with: 48 real-photo products, frozen_balance, withdrawal & deposit approvals,
 *   multi-product assignments with priority, site CMS/banners/VIP rules, maintenance mode,
 *   order cancellation/clawback, bulk actions, JSON backup/restore & 7-day analytics.
 */
(function (global) {
  'use strict';

  const CFG = global.HB_CONFIG || {};
  const STORAGE_KEY = CFG.STORAGE_KEY || 'hb_komisyon_platform_db_v2';
  const SESSION_MEMBER = CFG.SESSION_KEY_MEMBER || 'hb_komisyon_member_session_v2';
  const SESSION_ADMIN = CFG.SESSION_KEY_ADMIN || 'hb_komisyon_admin_session_v2';
  const CHANNEL_NAME = CFG.BROADCAST_CHANNEL || 'hb_komisyon_realtime_sync_v2';

  function tr(key, params, fallback) {
    if (global.HBI18n && typeof global.HBI18n.t === 'function') {
      const val = global.HBI18n.t(key, params);
      if (val !== key) return val;
    }
    return fallback || key;
  }

  // ---------------------------------------------------------------------------
  // 1. CATEGORIES & MEGA MENU
  // ---------------------------------------------------------------------------
  const CATEGORIES = [
    {
      id: 'Elektronik',
      name: 'Elektronik',
      icon: '💻',
      color: '#FF5A00',
      subcategories: [
        'Akıllı Telefonlar', 'Dizüstü Bilgisayarlar', 'Tabletler', 'Bluetooth Kulaklıklar',
        'Akıllı Saatler', 'Televizyon & Görüntü', 'Oyun Konsolları', 'Fotoğraf & Kamera', 'Oyuncu Monitörleri'
      ]
    },
    {
      id: 'Moda',
      name: 'Moda',
      icon: '⌚',
      color: '#7C3AED',
      subcategories: [
        'Lüks Saatler', 'Spor Ayakkabı', 'Mont & Kaban', 'Omuz & Sırt Çantası',
        'Güneş Gözlüğü', 'Premium Giyim', 'Aksesuar'
      ]
    },
    {
      id: 'Ev & Yaşam',
      name: 'Ev & Yaşam',
      icon: '🏠',
      color: '#059669',
      subcategories: [
        'Airfryer & Fritöz', 'Kahve Makineleri', 'Robot & Dikey Süpürge',
        'Tencere & Pişirme', 'Hava Temizleyici', 'Ev Tekstili'
      ]
    },
    {
      id: 'Kozmetik',
      name: 'Kozmetik',
      icon: '✨',
      color: '#F43F5E',
      subcategories: [
        'Lüks Parfümler', 'Cilt Bakım Serumları', 'Saç Şekillendirici', 'Epilasyon & IPL'
      ]
    },
    {
      id: 'Spor & Outdoor',
      name: 'Spor & Outdoor',
      icon: '🏋️',
      color: '#0EA5E9',
      subcategories: [
        'Koşu Bandı & Fitness', 'Bisiklet & Scooter', 'Outdoor Saat & Ekipman', 'Termos & Matara'
      ]
    },
    {
      id: 'Oto & Bahçe',
      name: 'Oto & Bahçe',
      icon: '🚗',
      color: '#D97706',
      subcategories: [
        'Basınçlı Yıkama', 'Akülü Matkap & Takım', 'Araç İçi Kamera'
      ]
    },
    {
      id: 'Anne & Bebek',
      name: 'Anne & Bebek',
      icon: '🍼',
      color: '#EC4899',
      subcategories: [
        'Bebek Arabaları', 'Oto Koltukları', 'Bebek Kamerası'
      ]
    },
    {
      id: 'Süpermarket',
      name: 'Süpermarket',
      icon: '🛒',
      color: '#F59E0B',
      subcategories: [
        'Çekirdek & Filtre Kahve', 'Zeytinyağı & Gurme', 'Çamaşır & Deterjan'
      ]
    }
  ];

  // Brand Fallback SVG (only used if a custom user-entered URL fails onerror)
  function generateBrandFallback(brand, title) {
    const b = String(brand || 'HEPSIKOMISYON').slice(0, 16).replace(/[<>&'"]/g, '');
    const t = String(title || '').slice(0, 26).replace(/[<>&'"]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">
      <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0B1026"/><stop offset="100%" stop-color="#1E2952"/></linearGradient>
      <linearGradient id="ac" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#FF5A00"/><stop offset="100%" stop-color="#FFD166"/></linearGradient></defs>
      <rect width="600" height="600" fill="url(#bg)"/>
      <circle cx="300" cy="255" r="110" fill="url(#ac)" fill-opacity="0.14"/>
      <rect x="190" y="218" width="220" height="74" rx="22" fill="url(#ac)"/>
      <text x="300" y="264" text-anchor="middle" font-family="Outfit,Segoe UI,sans-serif" font-size="26" font-weight="800" fill="#FFFFFF">${b}</text>
      <text x="300" y="346" text-anchor="middle" font-family="Plus Jakarta Sans,Segoe UI,sans-serif" font-size="18" font-weight="600" fill="#CBD5E1">${t}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg.replace(/\s+/g, ' ').trim());
  }

  // ---------------------------------------------------------------------------
  // 2. 48 REAL-PHOTO LUXURY & FLAGSHIP PRODUCTS (₺250 - ₺95.000)
  // ---------------------------------------------------------------------------
  function buildSeedProducts() {
    // [id, title, brand, category, subcategory, price, old_price, rating, reviews, custom_rate, badge]
    const raw = [
      ['p-001', 'Jacobs Monarch Gold Çözünebilir Kahve 200gr + 2\'li Ekonomik Paket', 'Jacobs', 'Süpermarket', 'Çekirdek & Filtre Kahve', 250, 329, 4.8, 2410, null, 'bestseller'],
      ['p-002', 'La Roche-Posay Effaclar Arındırıcı Yüz Temizleme Jeli 400ml', 'La Roche-Posay', 'Kozmetik', 'Cilt Bakım Serumları', 320, 415, 4.9, 1890, null, ''],
      ['p-003', 'Komili Riviera Sızma Zeytinyağı 2 Litre Teneke Özel Seri', 'Komili', 'Süpermarket', 'Zeytinyağı & Gurme', 450, 560, 4.7, 1520, null, ''],
      ['p-004', 'Stanley Klasik Vakumlu Paslanmaz Çelik Termos Mug 0.47L', 'Stanley', 'Spor & Outdoor', 'Termos & Matara', 590, 749, 4.9, 3140, null, 'bestseller'],
      ['p-005', 'Finish Quantum Ultimate 100\'lü Bulaşık Makinesi Kapsülü Seti', 'Finish', 'Süpermarket', 'Çamaşır & Deterjan', 750, 949, 4.8, 4210, null, ''],
      ['p-006', 'Xiaomi Mi Band 8 Active Akıllı Bileklik + Ekstra Kordon', 'Xiaomi', 'Elektronik', 'Akıllı Saatler', 890, 1149, 4.7, 1980, null, 'flash'],
      ['p-007', 'Tefal Titanium 6X Unlimited 28cm Yapışmaz Granit Tava', 'Tefal', 'Ev & Yaşam', 'Tencere & Pişirme', 1200, 1549, 4.8, 1340, null, ''],
      ['p-008', 'L\'Oreal Paris Revitalift Hyaluronik Asit Tam Bakım Seti (3\'lü)', 'L\'Oreal Paris', 'Kozmetik', 'Cilt Bakım Serumları', 1450, 1890, 4.8, 920, null, ''],
      ['p-009', 'Bosch IXO 7. Nesil Akülü Vidalama & 32 Parça Uç Seti', 'Bosch', 'Oto & Bahçe', 'Akülü Matkap & Takım', 1750, 2190, 4.9, 860, null, ''],

      // Exact ₺2.000 flagship mid-entry item (E2E verified!)
      ['p-010', 'JBL Tune 770NC Adaptive Noise Cancelling Bluetooth Kulaklık', 'JBL', 'Elektronik', 'Bluetooth Kulaklıklar', 2000, 2699, 4.9, 2875, null, 'flash'],
      ['p-011', 'Philips Essential Airfryer 4.1L Rapid Air Yağsız Fritöz', 'Philips', 'Ev & Yaşam', 'Airfryer & Fritöz', 2350, 2999, 4.8, 3620, null, 'bestseller'],
      ['p-012', 'Nike Revolution 7 Günlük Koşu & Yürüyüş Spor Ayakkabı', 'Nike', 'Moda', 'Spor Ayakkabı', 2800, 3499, 4.7, 1740, null, 'bestseller'],
      ['p-013', 'Dior Sauvage Eau de Parfum 100ml Lüks Erkek Parfüm', 'Dior', 'Kozmetik', 'Lüks Parfümler', 3200, 3950, 4.9, 1410, 5.5, 'vip'],
      ['p-014', 'Adidas Ultraboost Light Koşu Ayakkabısı - Core Black', 'Adidas', 'Moda', 'Spor Ayakkabı', 3800, 4699, 4.8, 1180, null, ''],
      ['p-015', 'Nespresso Essenza Mini + Aeroccino 3 Süt Köpürtücü Seti', 'Nespresso', 'Ev & Yaşam', 'Kahve Makineleri', 4400, 5299, 4.9, 1090, null, 'flash'],
      ['p-016', 'Karcher K3 Power Control Yüksek Basınçlı Yıkama Makinesi', 'Karcher', 'Oto & Bahçe', 'Basınçlı Yıkama', 4950, 5890, 4.8, 760, null, ''],
      ['p-017', 'Ray-Ban RB3025 Aviator Polarize Klasik Güneş Gözlüğü', 'Ray-Ban', 'Moda', 'Güneş Gözlüğü', 5600, 6690, 4.9, 640, null, ''],

      ['p-018', 'Chicco Seat4Fix Air Isofix 0-36kg Dönen Bebek Oto Koltuğu', 'Chicco', 'Anne & Bebek', 'Oto Koltukları', 6400, 7790, 4.8, 530, null, ''],
      ['p-019', 'Sony WH-1000XM5 Kablosuz Gürültü Engelleyici Stüdyo Kulaklık', 'Sony', 'Elektronik', 'Bluetooth Kulaklıklar', 7500, 8999, 4.9, 2140, 6.0, 'bestseller'],
      ['p-020', 'Michael Kors Jet Set Deri Kadın Omuz Çantası - Camel', 'Michael Kors', 'Moda', 'Omuz & Sırt Çantası', 8400, 9990, 4.8, 410, null, 'vip'],
      ['p-021', 'DeLonghi Magnifica Start Tam Otomatik Çekirdek Espresso Makinesi', 'DeLonghi', 'Ev & Yaşam', 'Kahve Makineleri', 9200, 11490, 4.9, 890, 6.0, 'flash'],
      ['p-022', 'The North Face 1996 Retro Nuptse Kaz Tüyü Outdoor Mont', 'The North Face', 'Moda', 'Mont & Kaban', 10500, 12490, 4.8, 580, null, ''],
      ['p-023', 'Philips Lumea Prestige BRI958 SenseIQ IPL Lazer Epilasyon', 'Philips', 'Kozmetik', 'Epilasyon & IPL', 11800, 13990, 4.9, 1320, null, ''],
      ['p-024', 'Samsung Galaxy Watch 7 Ultra 47mm Titanyum Akıllı Saat', 'Samsung', 'Elektronik', 'Akıllı Saatler', 12400, 14499, 4.8, 790, null, 'flash'],
      ['p-025', 'Roborock Q8 Max+ Otomatik Boşaltma İstasyonlu Robot Süpürge', 'Roborock', 'Ev & Yaşam', 'Robot & Dikey Süpürge', 13900, 16499, 4.9, 1650, null, 'bestseller'],
      ['p-026', 'Dyson Airwrap Multi-Styler Complete Long Saç Şekillendirici', 'Dyson', 'Kozmetik', 'Saç Şekillendirici', 14900, 17990, 4.9, 2390, 6.5, 'vip'],

      // Exact ₺15.000 item
      ['p-027', 'Apple iPad 10. Nesil 10.9" 64GB Wi-Fi Tablet - Gümüş', 'Apple', 'Elektronik', 'Tabletler', 15000, 17499, 4.9, 3210, null, 'bestseller'],
      ['p-028', 'Cybex Balios S Lux Travel Sistem Bebek Arabası Seti', 'Cybex', 'Anne & Bebek', 'Bebek Arabaları', 17500, 20900, 4.9, 470, null, ''],
      ['p-029', 'Voit T800 Katlanabilir Otomatik Eğimli Koşu Bandı', 'Voit', 'Spor & Outdoor', 'Koşu Bandı & Fitness', 19900, 23900, 4.7, 380, null, ''],
      ['p-030', 'PlayStation 5 Slim 1TB Digital Edition + DualSense Bundle', 'Sony', 'Elektronik', 'Oyun Konsolları', 22500, 26499, 4.9, 2940, 6.5, 'flash'],
      ['p-031', 'Dyson V15 Detect Absolute Kablosuz Lazer Dikey Süpürge', 'Dyson', 'Ev & Yaşam', 'Robot & Dikey Süpürge', 24800, 28990, 4.9, 2780, 6.5, 'bestseller'],
      ['p-032', 'Carraro Sportive 227 28 Jant Hidrolik Disk Şehir Bisikleti', 'Carraro', 'Spor & Outdoor', 'Bisiklet & Scooter', 26500, 30900, 4.8, 315, null, ''],
      ['p-033', 'Samsung 65" 4K QLED UHD Quantum HDR Smart Televizyon', 'Samsung', 'Elektronik', 'Televizyon & Görüntü', 29500, 34999, 4.8, 1460, null, 'flash'],
      ['p-034', 'Apple MacBook Air M2 13.6" 16GB RAM 256GB SSD Laptop', 'Apple', 'Elektronik', 'Dizüstü Bilgisayarlar', 32000, 37499, 4.9, 1890, 7.0, 'bestseller'],

      ['p-035', 'DJI Mini 4 Pro Fly More Combo Plus (RC 2 Ekranlı Kumanda)', 'DJI', 'Elektronik', 'Fotoğraf & Kamera', 36500, 42900, 4.9, 620, 7.0, ''],
      ['p-036', 'Bosch GSR 18V-90C + GBH 18V Profesyonel 5\'li Akülü Atölye Seti', 'Bosch', 'Oto & Bahçe', 'Akülü Matkap & Takım', 39900, 46500, 4.9, 290, null, ''],
      ['p-037', 'LG 65" OLED Evo C4 4K 120Hz WebOS Smart Televizyon', 'LG', 'Elektronik', 'Televizyon & Görüntü', 44500, 51999, 4.9, 870, 7.5, 'vip'],
      ['p-038', 'Samsung Galaxy S24 Ultra 512GB Titanyum Gri Akıllı Telefon', 'Samsung', 'Elektronik', 'Akıllı Telefonlar', 48500, 55999, 4.9, 2150, 7.5, 'bestseller'],
      ['p-039', 'Sony Alpha A7 IV 28-70mm Full Frame Aynasız Fotoğraf Makinesi', 'Sony', 'Elektronik', 'Fotoğraf & Kamera', 52000, 59900, 4.9, 430, 7.5, 'vip'],
      ['p-040', 'Apple iPhone 16 Pro 256GB Çöl Titanyum Akıllı Telefon', 'Apple', 'Elektronik', 'Akıllı Telefonlar', 58000, 64999, 4.9, 3420, 8.0, 'flash'],
      ['p-041', 'Apple MacBook Pro M3 Pro 14" 18GB RAM 512GB SSD Uzay Siyahı', 'Apple', 'Elektronik', 'Dizüstü Bilgisayarlar', 65000, 73999, 5.0, 940, 8.5, 'vip'],

      ['p-042', 'Garmin Fenix 7 Pro Solar Sapphire Outdoor GPS Akıllı Saat', 'Garmin', 'Spor & Outdoor', 'Outdoor Saat & Ekipman', 21400, 24990, 4.9, 390, null, ''],
      ['p-043', '70mai A810 4K HDR Starvis 2 Ön & Arka Araç İçi Kamera', '70mai', 'Oto & Bahçe', 'Araç İçi Kamera', 5200, 6290, 4.8, 910, null, ''],
      ['p-044', 'Philips Avent SCD923 Bağlantılı Akıllı Bebek İzleme Kamerası', 'Philips Avent', 'Anne & Bebek', 'Bebek Kamerası', 7900, 9490, 4.8, 610, null, ''],

      // 4 Iconic Flagship / Luxury Editions (Total 48 products)
      ['p-045', 'Apple Watch Ultra 2 49mm Titanyum Kasa + Alpine Loop', 'Apple', 'Elektronik', 'Akıllı Saatler', 34900, 39999, 5.0, 1280, 7.0, 'vip'],
      ['p-046', 'ASUS ROG Swift OLED PG32UCDM 32" 4K 240Hz Oyuncu Monitörü', 'ASUS ROG', 'Elektronik', 'Oyuncu Monitörleri', 46900, 53900, 4.9, 640, 7.5, 'flash'],
      ['p-047', 'Apple iPhone 16 Pro Max 1TB Çöl Titanyum VIP Özel Seri', 'Apple', 'Elektronik', 'Akıllı Telefonlar', 72500, 81999, 5.0, 2910, 8.5, 'vip'],
      ['p-048', 'Rolex Submariner Date Oystersteel 41mm Lüks Otomatik Saat', 'Rolex', 'Moda', 'Lüks Saatler', 95000, 108500, 5.0, 415, 10.0, 'vip']
    ];

    const now = new Date().toISOString();
    return raw.map((r, idx) => {
      const mainImg = `assets/products/${r[0]}.webp`;
      const alt1 = `assets/products/${raw[(idx + 3) % raw.length][0]}.webp`;
      return {
        id: r[0],
        sku: r[0].toUpperCase(),
        title: r[1],
        brand: r[2],
        category: r[3],
        subcategory: r[4],
        price: r[5],
        old_price: r[6],
        rating: r[7],
        review_count: r[8],
        custom_commission_rate: r[9],
        badge: r[10] || '',
        image_url: mainImg,
        gallery: [mainImg, alt1],
        is_active: true,
        created_at: now,
        updated_at: now
      };
    });
  }

  function buildDefaultSiteSettings() {
    return {
      site_name: 'HepsiKomisyon',
      site_tagline: 'Ultra-Premium Kazanç Vitrini',
      announcement: '⚡ Anında Ana Para İadesi · Kargo & Kart Yok · VIP Üyelere Özel %10\'a Varan Doğrudan Bakiye Komisyonu!',
      default_commission_rate: 5,
      default_daily_limit: 30,
      maintenance_mode: false,
      maintenance_message: '',
      banners: [
        {
          id: 'bn-1',
          tag_key: 'hero.slide1_tag',
          title_key: 'hero.slide1_title',
          sub_key: 'hero.slide1_sub',
          cta_key: 'hero.slide1_cta',
          tag: '',
          title: '',
          sub: '',
          cta: '',
          category: 'Elektronik',
          image_url: 'assets/banners/hero-1.webp',
          accent: '#FF5A00'
        },
        {
          id: 'bn-2',
          tag_key: 'hero.slide2_tag',
          title_key: 'hero.slide2_title',
          sub_key: 'hero.slide2_sub',
          cta_key: 'hero.slide2_cta',
          tag: '',
          title: '',
          sub: '',
          cta: '',
          category: 'Moda',
          image_url: 'assets/banners/hero-2.webp',
          accent: '#FFD166'
        },
        {
          id: 'bn-3',
          tag_key: 'hero.slide3_tag',
          title_key: 'hero.slide3_title',
          sub_key: 'hero.slide3_sub',
          cta_key: 'hero.slide3_cta',
          tag: '',
          title: '',
          sub: '',
          cta: '',
          category: 'Ev & Yaşam',
          image_url: 'assets/banners/hero-3.webp',
          accent: '#00C853'
        },
        {
          id: 'bn-4',
          tag_key: 'hero.slide4_tag',
          title_key: 'hero.slide4_title',
          sub_key: 'hero.slide4_sub',
          cta_key: 'hero.slide4_cta',
          tag: '',
          title: '',
          sub: '',
          cta: '',
          category: 'Elektronik',
          image_url: 'assets/banners/hero-4.webp',
          accent: '#7C3AED'
        }
      ],
      vip_tiers: [
        { level: 'Standart', default_rate: 4.5, default_limit: 20, min_balance: 500 },
        { level: 'Silver', default_rate: 5.0, default_limit: 25, min_balance: 2500 },
        { level: 'Gold', default_rate: 6.0, default_limit: 30, min_balance: 7500 },
        { level: 'Platinum', default_rate: 7.5, default_limit: 40, min_balance: 20000 },
        { level: 'Diamond', default_rate: 9.0, default_limit: 60, min_balance: 50000 }
      ]
    };
  }

  function buildSeedState() {
    const now = new Date();
    const nowIso = now.toISOString();
    const dayOffset = (daysAgo, hour) => {
      const d = new Date(now.getTime() - daysAgo * 86400000);
      d.setHours(hour || 14, 22, 0, 0);
      return d.toISOString();
    };

    const products = buildSeedProducts();
    const users = [
      {
        id: 'u-admin',
        username: 'admin',
        password: '123456',
        full_name: 'Sistem Yöneticisi',
        phone: '0500 000 00 01',
        role: 'admin',
        balance: 0,
        frozen_balance: 0,
        total_commission: 0,
        commission_rate: 0,
        daily_limit: 999,
        product_access_mode: 'hybrid',
        min_product_price: 0,
        max_product_price: 1000000,
        vip_level: 'Admin',
        is_active: true,
        created_at: dayOffset(30, 9),
        updated_at: nowIso
      },
      {
        id: 'u-uye1',
        username: 'uye1',
        password: '123456',
        full_name: 'Ahmet Yılmaz',
        phone: '0532 412 88 10',
        role: 'member',
        balance: 2500,
        frozen_balance: 0,
        total_commission: 0,
        commission_rate: 5,
        daily_limit: 30,
        product_access_mode: 'hybrid',
        min_product_price: 0,
        max_product_price: 100000,
        vip_level: 'Gold',
        is_active: true,
        created_at: dayOffset(14, 11),
        updated_at: nowIso
      },
      {
        id: 'u-uye2',
        username: 'uye2',
        password: '123456',
        full_name: 'Selin Kaya',
        phone: '0544 785 22 94',
        role: 'member',
        balance: 12000,
        frozen_balance: 0,
        total_commission: 0,
        commission_rate: 7,
        daily_limit: 30,
        product_access_mode: 'assigned_only',
        min_product_price: 0,
        max_product_price: 100000,
        vip_level: 'Platinum',
        is_active: true,
        created_at: dayOffset(12, 15),
        updated_at: nowIso
      },
      {
        id: 'u-uye3',
        username: 'uye3',
        password: '123456',
        full_name: 'Mert Demir',
        phone: '0535 619 44 12',
        role: 'member',
        balance: 8500,
        frozen_balance: 1500,
        total_commission: 1640,
        commission_rate: 6,
        daily_limit: 30,
        product_access_mode: 'hybrid',
        min_product_price: 0,
        max_product_price: 50000,
        vip_level: 'Gold',
        is_active: true,
        created_at: dayOffset(10, 10),
        updated_at: nowIso
      },
      {
        id: 'u-uye4',
        username: 'uye4',
        password: '123456',
        full_name: 'Zeynep Arslan',
        phone: '0553 901 77 33',
        role: 'member',
        balance: 36500,
        frozen_balance: 0,
        total_commission: 5480,
        commission_rate: 8.5,
        daily_limit: 50,
        product_access_mode: 'hybrid',
        min_product_price: 0,
        max_product_price: 150000,
        vip_level: 'Diamond',
        is_active: true,
        created_at: dayOffset(20, 12),
        updated_at: nowIso
      }
    ];

    const user_assigned_products = [
      {
        id: 'asg-demo-1',
        user_id: 'u-uye2',
        product_id: 'p-014',
        custom_commission_rate: 8.5,
        usage_type: 'unlimited',
        max_uses: null,
        used_count: 0,
        priority: 20,
        is_active: true,
        note: 'VIP haftalık özel görev ürünü',
        assigned_by: 'admin',
        assigned_at: dayOffset(2, 10)
      },
      {
        id: 'asg-demo-2',
        user_id: 'u-uye2',
        product_id: 'p-019',
        custom_commission_rate: 9.5,
        usage_type: 'single',
        max_uses: 1,
        used_count: 0,
        priority: 30,
        is_active: true,
        note: 'Tek seferlik yüksek komisyonlu atama',
        assigned_by: 'admin',
        assigned_at: dayOffset(1, 16)
      },
      {
        id: 'asg-demo-3',
        user_id: 'u-uye4',
        product_id: 'p-045',
        custom_commission_rate: 11,
        usage_type: 'single',
        max_uses: 1,
        used_count: 0,
        priority: 25,
        is_active: true,
        note: 'Diamond VIP Apple Watch Ultra 2 görevi',
        assigned_by: 'admin',
        assigned_at: dayOffset(0, 10)
      }
    ];

    // Seed historical 7-day orders for uye3 & uye4 so dashboard analytics & ticker shine immediately
    const orders = [
      {
        id: 'ord-seed-1', order_no: 'HBK-20261212-A1B2C', user_id: 'u-uye4', product_id: 'p-030',
        product_title: 'PlayStation 5 Slim 1TB Digital Edition + DualSense Bundle', product_brand: 'Sony',
        product_price: 22500, refunded_amount: 22500, commission_rate: 8.5, commission_amount: 1912.5,
        balance_before: 31000, balance_after: 32912.5, is_assigned_order: false, assignment_id: null,
        status: 'completed', created_at: dayOffset(6, 15)
      },
      {
        id: 'ord-seed-2', order_no: 'HBK-20261213-D3E4F', user_id: 'u-uye3', product_id: 'p-019',
        product_title: 'Sony WH-1000XM5 Kablosuz Gürültü Engelleyici Stüdyo Kulaklık', product_brand: 'Sony',
        product_price: 7500, refunded_amount: 7500, commission_rate: 6, commission_amount: 450,
        balance_before: 7800, balance_after: 8250, is_assigned_order: false, assignment_id: null,
        status: 'completed', created_at: dayOffset(5, 13)
      },
      {
        id: 'ord-seed-3', order_no: 'HBK-20261214-G5H6J', user_id: 'u-uye4', product_id: 'p-031',
        product_title: 'Dyson V15 Detect Absolute Kablosuz Lazer Dikey Süpürge', product_brand: 'Dyson',
        product_price: 24800, refunded_amount: 24800, commission_rate: 8.5, commission_amount: 2108,
        balance_before: 32912.5, balance_after: 35020.5, is_assigned_order: false, assignment_id: null,
        status: 'completed', created_at: dayOffset(4, 17)
      },
      {
        id: 'ord-seed-4', order_no: 'HBK-20261215-K7L8M', user_id: 'u-uye3', product_id: 'p-021',
        product_title: 'DeLonghi Magnifica Start Tam Otomatik Çekirdek Espresso Makinesi', product_brand: 'DeLonghi',
        product_price: 9200, refunded_amount: 9200, commission_rate: 6, commission_amount: 552,
        balance_before: 9400, balance_after: 9952, is_assigned_order: false, assignment_id: null,
        status: 'completed', created_at: dayOffset(3, 12)
      },
      {
        id: 'ord-seed-5', order_no: 'HBK-20261216-N9P1Q', user_id: 'u-uye4', product_id: 'p-026',
        product_title: 'Dyson Airwrap Multi-Styler Complete Long Saç Şekillendirici', product_brand: 'Dyson',
        product_price: 14900, refunded_amount: 14900, commission_rate: 8.5, commission_amount: 1266.5,
        balance_before: 35020.5, balance_after: 36287, is_assigned_order: true, assignment_id: null,
        status: 'completed', created_at: dayOffset(2, 18)
      },
      {
        id: 'ord-seed-6', order_no: 'HBK-20261217-R2S3T', user_id: 'u-uye3', product_id: 'p-015',
        product_title: 'Nespresso Essenza Mini + Aeroccino 3 Süt Köpürtücü Seti', product_brand: 'Nespresso',
        product_price: 4400, refunded_amount: 4400, commission_rate: 6, commission_amount: 264,
        balance_before: 9736, balance_after: 10000, is_assigned_order: false, assignment_id: null,
        status: 'completed', created_at: dayOffset(1, 14)
      },
      {
        id: 'ord-seed-7', order_no: 'HBK-20261218-U4V5W', user_id: 'u-uye4', product_id: 'p-034',
        product_title: 'Apple MacBook Air M2 13.6" 16GB RAM 256GB SSD Laptop', product_brand: 'Apple',
        product_price: 32000, refunded_amount: 32000, commission_rate: 7, commission_amount: 2240,
        balance_before: 34260, balance_after: 36500, is_assigned_order: false, assignment_id: null,
        status: 'completed', created_at: dayOffset(0, 11)
      }
    ];

    const wallet_logs = [
      {
        id: 'wl-seed-1', user_id: 'u-uye1', order_id: null, type: 'admin_deposit',
        amount: 2500, balance_before: 0, balance_after: 2500,
        note: 'Hoş geldin başlangıç bakiyesi', created_by: 'admin', created_at: dayOffset(14, 11)
      },
      {
        id: 'wl-seed-2', user_id: 'u-uye2', order_id: null, type: 'admin_deposit',
        amount: 12000, balance_before: 0, balance_after: 12000,
        note: 'VIP Platinum başlangıç bakiyesi', created_by: 'admin', created_at: dayOffset(12, 15)
      },
      {
        id: 'wl-seed-3', user_id: 'u-uye4', order_id: 'ord-seed-7', type: 'principal_refund',
        amount: 32000, balance_before: 34260, balance_after: 34260,
        note: 'HBK-20261218-U4V5W · Apple MacBook Air M2 ana tutarı anında iade edildi',
        created_by: 'system', created_at: dayOffset(0, 11)
      },
      {
        id: 'wl-seed-4', user_id: 'u-uye4', order_id: 'ord-seed-7', type: 'commission',
        amount: 2240, balance_before: 34260, balance_after: 36500,
        note: 'HBK-20261218-U4V5W · %7 komisyon kazancı (+₺2.240) bakiyeye eklendi',
        created_by: 'system', created_at: dayOffset(0, 11)
      }
    ];

    const withdrawal_requests = [
      {
        id: 'req-seed-1',
        request_no: 'WD-20261218-8841',
        user_id: 'u-uye3',
        request_type: 'withdrawal',
        method: 'IBAN',
        account_info: 'TR48 0006 2000 1234 0006 2988 12 · Mert Demir',
        amount: 1500,
        note: 'Haftalık komisyon çekimi',
        admin_note: '',
        status: 'pending',
        reviewed_by: null,
        reviewed_at: null,
        created_at: dayOffset(0, 12)
      }
    ];

    return {
      version: 2,
      users,
      products,
      user_assigned_products,
      orders,
      wallet_logs,
      withdrawal_requests,
      site_settings: buildDefaultSiteSettings()
    };
  }

  // ---------------------------------------------------------------------------
  // 3. HELPERS
  // ---------------------------------------------------------------------------
  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function formatTRY(amount, showDecimals) {
    const val = Number(amount || 0);
    const hasFraction = Math.abs(val % 1) > 0.001;
    const digits = showDecimals === true ? 2 : showDecimals === false ? 0 : hasFraction ? 2 : 0;
    return (
      '₺' +
      val.toLocaleString('tr-TR', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      })
    );
  }

  function formatTRYExact(amount) {
    return formatTRY(amount, true);
  }

  function formatDateTime(iso) {
    if (global.HBI18n && typeof global.HBI18n.formatDateTime === 'function') {
      return global.HBI18n.formatDateTime(iso);
    }
    if (!iso) return '-';
    return new Date(iso).toLocaleString('tr-TR');
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isSameDay(isoA, dateB) {
    if (!isoA) return false;
    const a = new Date(isoA);
    const b = dateB || new Date();
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  // ---------------------------------------------------------------------------
  // 4. 3-MODE HYBRID ACCESS & COMMISSION ENGINE (PRESERVED EXACTLY)
  // ---------------------------------------------------------------------------
  function getActiveAssignmentForProduct(userId, productId, assignments) {
    if (!userId || !Array.isArray(assignments)) return null;
    const matches = assignments.filter(
      (a) =>
        a.user_id === userId &&
        a.product_id === productId &&
        a.is_active &&
        (a.usage_type === 'unlimited' || (a.used_count || 0) < (a.max_uses || 1))
    );
    if (!matches.length) return null;
    matches.sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0));
    return matches[0];
  }

  function evaluateProductAccess(user, product, assignments) {
    const price = Number(product.price || 0);
    if (!user) {
      const rate = Number(product.custom_commission_rate != null ? product.custom_commission_rate : 5);
      return {
        isActive: false,
        isAssigned: false,
        assignment: null,
        effectiveCommissionRate: rate,
        commissionAmount: round2((price * rate) / 100),
        lockReason: 'login_required',
        lockLabel: tr('card.login_to_buy', null, 'Giriş Yapın'),
        missingBalance: 0
      };
    }

    const assignment = getActiveAssignmentForProduct(user.id, product.id, assignments);
    const isAssigned = Boolean(assignment);

    const effectiveRate = Number(
      isAssigned && assignment.custom_commission_rate != null
        ? assignment.custom_commission_rate
        : product.custom_commission_rate != null
        ? product.custom_commission_rate
        : user.commission_rate
    );
    const commissionAmount = round2((price * effectiveRate) / 100);
    const balance = Number(user.balance || 0);
    const hasBalance = balance >= price;
    const missingBalance = hasBalance ? 0 : round2(price - balance);
    const mode = user.product_access_mode || 'hybrid';
    const minP = Number(user.min_product_price || 0);
    const maxP = Number(user.max_product_price != null ? user.max_product_price : 1000000);

    // 1. Admin special assignment overrides price range & assigned_only mode when balance is enough
    if (isAssigned) {
      if (hasBalance) {
        return {
          isActive: true,
          isAssigned: true,
          assignment,
          effectiveCommissionRate: effectiveRate,
          commissionAmount,
          lockReason: null,
          lockLabel: null,
          missingBalance: 0
        };
      }
      return {
        isActive: false,
        isAssigned: true,
        assignment,
        effectiveCommissionRate: effectiveRate,
        commissionAmount,
        lockReason: 'insufficient_balance',
        lockLabel: tr('card.insufficient', { amount: formatTRY(missingBalance) }, `Bakiye Yetersiz (Eksik: ${formatTRY(missingBalance)})`),
        missingBalance
      };
    }

    // 2. No active assignment -> evaluate access mode
    if (mode === 'assigned_only') {
      return {
        isActive: false,
        isAssigned: false,
        assignment: null,
        effectiveCommissionRate: effectiveRate,
        commissionAmount,
        lockReason: 'access_closed',
        lockLabel: tr('card.access_closed', null, 'Erişim Kapalı'),
        missingBalance
      };
    }

    // hybrid or balance_range
    if (!hasBalance) {
      return {
        isActive: false,
        isAssigned: false,
        assignment: null,
        effectiveCommissionRate: effectiveRate,
        commissionAmount,
        lockReason: 'insufficient_balance',
        lockLabel: tr('card.insufficient', { amount: formatTRY(missingBalance) }, `Bakiye Yetersiz (Eksik: ${formatTRY(missingBalance)})`),
        missingBalance
      };
    }

    const upperBound = Math.min(balance, maxP);
    if (price < minP || price > upperBound) {
      return {
        isActive: false,
        isAssigned: false,
        assignment: null,
        effectiveCommissionRate: effectiveRate,
        commissionAmount,
        lockReason: 'access_closed',
        lockLabel: tr('card.access_closed', null, 'Erişim Kapalı'),
        missingBalance: 0
      };
    }

    return {
      isActive: true,
      isAssigned: false,
      assignment: null,
      effectiveCommissionRate: effectiveRate,
      commissionAmount,
      lockReason: null,
      lockLabel: null,
      missingBalance: 0
    };
  }

  // ---------------------------------------------------------------------------
  // 5. LOCAL STORAGE + BROADCASTCHANNEL & SUPABASE ADAPTER
  // ---------------------------------------------------------------------------
  let supabaseClient = null;
  let broadcastChannel = null;
  const listeners = new Set();

  function hasSupabaseConfig() {
    return Boolean(
      CFG.SUPABASE_URL &&
        CFG.SUPABASE_ANON_KEY &&
        String(CFG.SUPABASE_URL).trim().length > 10 &&
        String(CFG.SUPABASE_ANON_KEY).trim().length > 10
    );
  }

  function ensureStateShape(parsed) {
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.products)) {
      return buildSeedState();
    }
    parsed.users.forEach((u) => {
      if (typeof u.frozen_balance !== 'number') u.frozen_balance = 0;
    });
    if (!Array.isArray(parsed.user_assigned_products)) parsed.user_assigned_products = [];
    if (!Array.isArray(parsed.orders)) parsed.orders = [];
    if (!Array.isArray(parsed.wallet_logs)) parsed.wallet_logs = [];
    if (!Array.isArray(parsed.withdrawal_requests)) parsed.withdrawal_requests = [];
    if (!parsed.site_settings) parsed.site_settings = buildDefaultSiteSettings();
    return parsed;
  }

  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = buildSeedState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      return ensureStateShape(JSON.parse(raw));
    } catch (_e) {
      const seed = buildSeedState();
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(seed)); } catch (_err) {}
      return seed;
    }
  }

  function saveLocalState(state, eventMeta) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    const payload = {
      type: 'db_updated',
      timestamp: Date.now(),
      meta: eventMeta || {}
    };
    if (broadcastChannel) {
      try { broadcastChannel.postMessage(payload); } catch (_e) {}
    }
    notifyListeners(payload);
  }

  function notifyListeners(payload) {
    listeners.forEach((cb) => {
      try { cb(payload); } catch (_e) {}
    });
  }

  async function init() {
    if (typeof BroadcastChannel !== 'undefined' && !broadcastChannel) {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
      broadcastChannel.onmessage = (ev) => {
        notifyListeners(ev.data || { type: 'db_updated' });
      };
    }

    global.addEventListener('storage', (ev) => {
      if (ev.key === STORAGE_KEY) {
        notifyListeners({ type: 'db_updated', source: 'storage', timestamp: Date.now() });
      }
    });

    if (hasSupabaseConfig() && global.supabase && typeof global.supabase.createClient === 'function') {
      supabaseClient = global.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
      supabaseClient
        .channel('hb-komisyon-realtime-v2')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, (p) => notifyListeners({ type: 'realtime', table: 'users', payload: p }))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, (p) => notifyListeners({ type: 'realtime', table: 'products', payload: p }))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'user_assigned_products' }, (p) => notifyListeners({ type: 'realtime', table: 'user_assigned_products', payload: p }))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (p) => notifyListeners({ type: 'realtime', table: 'orders', payload: p }))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'wallet_logs' }, (p) => notifyListeners({ type: 'realtime', table: 'wallet_logs', payload: p }))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'withdrawal_requests' }, (p) => notifyListeners({ type: 'realtime', table: 'withdrawal_requests', payload: p }))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, (p) => notifyListeners({ type: 'realtime', table: 'site_settings', payload: p }))
        .subscribe();
    } else {
      loadLocalState();
    }
  }

  function isSupabaseMode() {
    return Boolean(supabaseClient);
  }

  function subscribe(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  }

  // ---------------------------------------------------------------------------
  // 6. READ OPERATIONS
  // ---------------------------------------------------------------------------
  async function getUsers() {
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('users').select('*').order('created_at', { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    }
    return loadLocalState().users;
  }

  async function getMembers() {
    const users = await getUsers();
    return users.filter((u) => u.role === 'member');
  }

  async function getUserById(userId) {
    if (!userId) return null;
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('users').select('*').eq('id', userId).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    }
    return loadLocalState().users.find((u) => u.id === userId) || null;
  }

  async function getProducts(includeInactive) {
    if (supabaseClient) {
      let q = supabaseClient.from('products').select('*').order('price', { ascending: true });
      if (!includeInactive) q = q.eq('is_active', true);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data || [];
    }
    const list = loadLocalState().products;
    return includeInactive ? list : list.filter((p) => p.is_active);
  }

  async function getAssignments(userId) {
    if (supabaseClient) {
      let q = supabaseClient.from('user_assigned_products').select('*').order('priority', { ascending: false }).order('assigned_at', { ascending: false });
      if (userId) q = q.eq('user_id', userId);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data || [];
    }
    let list = (loadLocalState().user_assigned_products || []).slice();
    list.sort((a, b) => (Number(b.priority || 0) - Number(a.priority || 0)) || (new Date(b.assigned_at) - new Date(a.assigned_at)));
    return userId ? list.filter((a) => a.user_id === userId) : list;
  }

  async function getOrders(filters) {
    const f = filters || {};
    if (supabaseClient) {
      let q = supabaseClient.from('orders').select('*').order('created_at', { ascending: false });
      if (f.userId) q = q.eq('user_id', f.userId);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return filterByDate(data || [], f);
    }
    let list = (loadLocalState().orders || []).slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (f.userId) list = list.filter((o) => o.user_id === f.userId);
    if (f.status && f.status !== 'all') list = list.filter((o) => o.status === f.status);
    return filterByDate(list, f);
  }

  async function getWalletLogs(filters) {
    const f = filters || {};
    if (supabaseClient) {
      let q = supabaseClient.from('wallet_logs').select('*').order('created_at', { ascending: false });
      if (f.userId) q = q.eq('user_id', f.userId);
      if (f.type && f.type !== 'all') q = q.eq('type', f.type);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return filterByDate(data || [], f);
    }
    let list = (loadLocalState().wallet_logs || []).slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (f.userId) list = list.filter((l) => l.user_id === f.userId);
    if (f.type && f.type !== 'all') list = list.filter((l) => l.type === f.type);
    return filterByDate(list, f);
  }

  async function getFinanceRequests(filters) {
    const f = filters || {};
    if (supabaseClient) {
      let q = supabaseClient.from('withdrawal_requests').select('*').order('created_at', { ascending: false });
      if (f.userId) q = q.eq('user_id', f.userId);
      if (f.requestType && f.requestType !== 'all') q = q.eq('request_type', f.requestType);
      if (f.status && f.status !== 'all') q = q.eq('status', f.status);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data || [];
    }
    let list = (loadLocalState().withdrawal_requests || []).slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (f.userId) list = list.filter((r) => r.user_id === f.userId);
    if (f.requestType && f.requestType !== 'all') list = list.filter((r) => r.request_type === f.requestType);
    if (f.status && f.status !== 'all') list = list.filter((r) => r.status === f.status);
    return list;
  }

  async function getSiteSettings() {
    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('site_settings').select('*').eq('id', 'default').maybeSingle();
      if (!error && data) return { ...buildDefaultSiteSettings(), ...data };
    }
    const s = loadLocalState().site_settings;
    return { ...buildDefaultSiteSettings(), ...(s || {}) };
  }

  function filterByDate(items, f) {
    let result = items;
    if (f.dateFrom) {
      const fromTs = new Date(f.dateFrom + 'T00:00:00').getTime();
      result = result.filter((x) => new Date(x.created_at).getTime() >= fromTs);
    }
    if (f.dateTo) {
      const toTs = new Date(f.dateTo + 'T23:59:59.999').getTime();
      result = result.filter((x) => new Date(x.created_at).getTime() <= toTs);
    }
    return result;
  }

  async function getTodayStatsForUser(userId) {
    const orders = await getOrders({ userId });
    const now = new Date();
    const completed = orders.filter((o) => o.status !== 'cancelled');
    const todayOrders = completed.filter((o) => isSameDay(o.created_at, now));
    const todayCommission = round2(todayOrders.reduce((s, o) => s + Number(o.commission_amount || 0), 0));
    return {
      todayCount: todayOrders.length,
      todayCommission,
      totalOrders: completed.length
    };
  }

  async function getAdminKPIs() {
    const [members, orders, assignments, requests] = await Promise.all([
      getMembers(),
      getOrders(),
      getAssignments(),
      getFinanceRequests()
    ]);
    const now = new Date();
    const totalBalance = round2(members.reduce((s, u) => s + Number(u.balance || 0) + Number(u.frozen_balance || 0), 0));
    const totalCommission = round2(members.reduce((s, u) => s + Number(u.total_commission || 0), 0));
    const todayCompleted = orders.filter((o) => o.status !== 'cancelled' && isSameDay(o.created_at, now));
    const todayOrderCount = todayCompleted.length;
    const todayOrderVolume = round2(todayCompleted.reduce((s, o) => s + Number(o.product_price || 0), 0));
    const pendingRequests = requests.filter((r) => r.status === 'pending').length;
    const activeAssignments = assignments.filter(
      (a) => a.is_active && (a.usage_type === 'unlimited' || (a.used_count || 0) < (a.max_uses || 1))
    ).length;

    return {
      totalMembers: members.length,
      totalBalance,
      totalCommission,
      todayOrderCount,
      todayOrderVolume,
      pendingRequests,
      activeAssignments
    };
  }

  async function getAnalytics7Days() {
    const orders = (await getOrders()).filter((o) => o.status !== 'cancelled');
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const dayOrders = orders.filter((o) => isSameDay(o.created_at, d));
      const volume = round2(dayOrders.reduce((s, o) => s + Number(o.product_price || 0), 0));
      const commission = round2(dayOrders.reduce((s, o) => s + Number(o.commission_amount || 0), 0));
      const label = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
      days.push({ label, count: dayOrders.length, volume, commission });
    }
    return days;
  }

  // ---------------------------------------------------------------------------
  // 7. SESSIONS
  // ---------------------------------------------------------------------------
  async function loginMember(username, password) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();
    const users = await getUsers();
    const found = users.find(
      (u) => u.username.toLowerCase() === cleanUser && u.password === cleanPass && u.role === 'member'
    );
    if (!found) throw new Error('Kullanıcı adı veya şifre hatalı / Invalid credentials.');
    if (!found.is_active) throw new Error('Hesabınız dondurulmuştur / Account disabled.');
    localStorage.setItem(SESSION_MEMBER, JSON.stringify({ userId: found.id, username: found.username }));
    return found;
  }

  async function getCurrentMember() {
    try {
      const raw = localStorage.getItem(SESSION_MEMBER);
      if (!raw) return null;
      const sess = JSON.parse(raw);
      if (!sess || !sess.userId) return null;
      const user = await getUserById(sess.userId);
      if (!user || !user.is_active) return null;
      return user;
    } catch (_e) {
      return null;
    }
  }

  function logoutMember() {
    localStorage.removeItem(SESSION_MEMBER);
  }

  async function loginAdmin(username, password) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();
    const users = await getUsers();
    const found = users.find(
      (u) => u.username.toLowerCase() === cleanUser && u.password === cleanPass && u.role === 'admin'
    );
    if (!found) throw new Error('管理员账号或密码错误 / Invalid admin credentials.');
    localStorage.setItem(SESSION_ADMIN, JSON.stringify({ userId: found.id, username: found.username }));
    return found;
  }

  async function getCurrentAdmin() {
    try {
      const raw = localStorage.getItem(SESSION_ADMIN);
      if (!raw) return null;
      const sess = JSON.parse(raw);
      if (!sess || !sess.userId) return null;
      const user = await getUserById(sess.userId);
      if (!user || user.role !== 'admin') return null;
      return user;
    } catch (_e) {
      return null;
    }
  }

  function logoutAdmin() {
    localStorage.removeItem(SESSION_ADMIN);
  }

  // ---------------------------------------------------------------------------
  // 8. ATOMIC ORDER: INSTANT PRINCIPAL REFUND + DIRECT COMMISSION
  // ---------------------------------------------------------------------------
  async function executeCommissionOrder(userId, productId) {
    if (supabaseClient) {
      const { data, error } = await supabaseClient.rpc('execute_commission_order', {
        p_user_id: userId,
        p_product_id: productId
      });
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'order_completed', userId, data });
      return data;
    }

    const state = loadLocalState();
    const user = state.users.find((u) => u.id === userId);
    if (!user || !user.is_active) throw new Error('Account inactive or not found.');

    const product = state.products.find((p) => p.id === productId);
    if (!product || !product.is_active) throw new Error('Product unavailable.');

    const now = new Date();
    const todayOrders = (state.orders || []).filter(
      (o) => o.user_id === userId && o.status !== 'cancelled' && isSameDay(o.created_at, now)
    ).length;

    if (todayOrders >= Number(user.daily_limit || 30)) {
      throw new Error(tr('card.limit_reached', { used: todayOrders, limit: user.daily_limit }, `Günlük işlem limitine (${todayOrders}/${user.daily_limit}) ulaştınız.`));
    }

    const evalResult = evaluateProductAccess(user, product, state.user_assigned_products || []);
    if (!evalResult.isActive) {
      throw new Error(evalResult.lockLabel || 'Bu ürün şu an satın alınamaz.');
    }

    const price = round2(product.price);
    const rate = evalResult.effectiveCommissionRate;
    const commission = evalResult.commissionAmount;
    const balanceBefore = round2(user.balance);
    // CORE BUSINESS RULE: Principal refunded instantly + Commission added directly to balance
    const balanceAfter = round2(balanceBefore + commission);
    const nowIso = now.toISOString();
    const orderNo = 'HBK-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
    const orderId = uid('ord');

    user.balance = balanceAfter;
    user.total_commission = round2(Number(user.total_commission || 0) + commission);
    user.updated_at = nowIso;

    if (evalResult.isAssigned && evalResult.assignment) {
      const targetAsg = state.user_assigned_products.find((a) => a.id === evalResult.assignment.id);
      if (targetAsg) {
        targetAsg.used_count = Number(targetAsg.used_count || 0) + 1;
        if (targetAsg.usage_type === 'single' && targetAsg.used_count >= Number(targetAsg.max_uses || 1)) {
          targetAsg.is_active = false;
        }
      }
    }

    state.orders.push({
      id: orderId,
      order_no: orderNo,
      user_id: userId,
      product_id: productId,
      product_title: product.title,
      product_brand: product.brand,
      product_price: price,
      refunded_amount: price,
      commission_rate: rate,
      commission_amount: commission,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      is_assigned_order: evalResult.isAssigned,
      assignment_id: evalResult.assignment ? evalResult.assignment.id : null,
      status: 'completed',
      created_at: nowIso
    });

    // Log 1: Instant Principal Refund
    state.wallet_logs.push({
      id: uid('wl'),
      user_id: userId,
      order_id: orderId,
      type: 'principal_refund',
      amount: price,
      balance_before: balanceBefore,
      balance_after: balanceBefore,
      note: `${orderNo} · ${product.title} (${formatTRY(price)} ana tutar anında iade edildi / 本金即时退还)`,
      created_by: 'system',
      created_at: nowIso
    });

    // Log 2: Direct Commission Earned
    state.wallet_logs.push({
      id: uid('wl'),
      user_id: userId,
      order_id: orderId,
      type: 'commission',
      amount: commission,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      note: `${orderNo} · %${rate} komisyon kazancı (+${formatTRY(commission)}) bakiyeye eklendi`,
      created_by: 'system',
      created_at: new Date(now.getTime() + 1).toISOString()
    });

    saveLocalState(state, { action: 'order_completed', userId, orderId });

    return {
      success: true,
      order_id: orderId,
      order_no: orderNo,
      product_title: product.title,
      product_price: price,
      refunded_amount: price,
      commission_rate: rate,
      commission_amount: commission,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      is_assigned_order: evalResult.isAssigned,
      today_orders: todayOrders + 1,
      daily_limit: user.daily_limit
    };
  }

  async function adminCancelOrder(orderId, adminUsername) {
    const state = loadLocalState();
    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status === 'cancelled') throw new Error('Order not found or already cancelled.');
    const user = state.users.find((u) => u.id === order.user_id);
    if (!user) throw new Error('Member not found.');

    const comm = round2(order.commission_amount || 0);
    const balBefore = round2(user.balance);
    const balAfter = round2(Math.max(0, balBefore - comm));
    const nowIso = new Date().toISOString();

    order.status = 'cancelled';
    user.balance = balAfter;
    user.total_commission = round2(Math.max(0, Number(user.total_commission || 0) - comm));
    user.updated_at = nowIso;

    state.wallet_logs.push({
      id: uid('wl'),
      user_id: user.id,
      order_id: order.id,
      type: 'order_cancelled',
      amount: -comm,
      balance_before: balBefore,
      balance_after: balAfter,
      note: `${order.order_no} · Sipariş iptali / 订单取消佣金回冲 (-${formatTRY(comm)})`,
      created_by: adminUsername || 'admin',
      created_at: nowIso
    });

    saveLocalState(state, { action: 'order_cancelled', orderId });
    return order;
  }

  // ---------------------------------------------------------------------------
  // 9. WITHDRAWAL & DEPOSIT REQUESTS (MEMBER + ADMIN APPROVAL)
  // ---------------------------------------------------------------------------
  async function submitWithdrawalRequest(userId, payload) {
    const amount = round2(payload.amount);
    const method = String(payload.method || 'IBAN').trim();
    const accountInfo = String(payload.account_info || '').trim();
    const note = String(payload.note || '').trim();
    if (!amount || amount <= 0) throw new Error(tr('wallet.err_amount'));
    if (!accountInfo) throw new Error(tr('wallet.err_account'));

    const state = loadLocalState();
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw new Error('Member not found.');
    if (Number(user.balance || 0) < amount) throw new Error(tr('wallet.err_balance'));

    const nowIso = new Date().toISOString();
    const balBefore = round2(user.balance);
    const balAfter = round2(balBefore - amount);
    const reqNo = 'WD-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000);

    user.balance = balAfter;
    user.frozen_balance = round2(Number(user.frozen_balance || 0) + amount);
    user.updated_at = nowIso;

    const record = {
      id: uid('req'),
      request_no: reqNo,
      user_id: userId,
      request_type: 'withdrawal',
      method,
      account_info: accountInfo,
      amount,
      note,
      admin_note: '',
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      created_at: nowIso
    };
    state.withdrawal_requests.unshift(record);

    state.wallet_logs.push({
      id: uid('wl'),
      user_id: userId,
      order_id: null,
      type: 'withdrawal_request',
      amount: -amount,
      balance_before: balBefore,
      balance_after: balAfter,
      note: `${reqNo} · ${method} (${accountInfo})`,
      created_by: user.username,
      created_at: nowIso
    });

    saveLocalState(state, { action: 'withdrawal_submitted', userId, requestId: record.id });
    return record;
  }

  async function submitDepositNotice(userId, payload) {
    const amount = round2(payload.amount);
    const method = String(payload.method || 'IBAN').trim();
    const accountInfo = String(payload.account_info || '').trim();
    const note = String(payload.note || '').trim();
    if (!amount || amount <= 0) throw new Error(tr('wallet.err_amount'));
    if (!accountInfo) throw new Error(tr('wallet.err_account'));

    const state = loadLocalState();
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw new Error('Member not found.');

    const nowIso = new Date().toISOString();
    const reqNo = 'DP-' + nowIso.slice(0, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000);

    const record = {
      id: uid('req'),
      request_no: reqNo,
      user_id: userId,
      request_type: 'deposit',
      method,
      account_info: accountInfo,
      amount,
      note,
      admin_note: '',
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      created_at: nowIso
    };
    state.withdrawal_requests.unshift(record);
    saveLocalState(state, { action: 'deposit_submitted', userId, requestId: record.id });
    return record;
  }

  async function adminReviewFinanceRequest(requestId, action, adminNote, adminUsername) {
    if (supabaseClient) {
      const { data, error } = await supabaseClient.rpc('review_finance_request', {
        p_request_id: requestId,
        p_action: action,
        p_admin_note: adminNote || '',
        p_admin_username: adminUsername || 'admin'
      });
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'finance_reviewed', requestId, data });
      return data;
    }

    const state = loadLocalState();
    const req = state.withdrawal_requests.find((r) => r.id === requestId);
    if (!req || req.status !== 'pending') throw new Error('Request not found or already processed.');
    const user = state.users.find((u) => u.id === req.user_id);
    if (!user) throw new Error('Member not found.');

    const nowIso = new Date().toISOString();
    const amt = round2(req.amount);
    const balBefore = round2(user.balance);
    const frozenBefore = round2(user.frozen_balance || 0);

    if (req.request_type === 'withdrawal') {
      if (action === 'approve') {
        user.frozen_balance = round2(Math.max(0, frozenBefore - amt));
        state.wallet_logs.push({
          id: uid('wl'),
          user_id: user.id,
          order_id: null,
          type: 'withdrawal_approved',
          amount: -amt,
          balance_before: balBefore,
          balance_after: balBefore,
          note: `${req.request_no} · ${adminNote || '提现审核通过 / Çekim onaylandı'}`,
          created_by: adminUsername || 'admin',
          created_at: nowIso
        });
      } else {
        user.frozen_balance = round2(Math.max(0, frozenBefore - amt));
        user.balance = round2(balBefore + amt);
        state.wallet_logs.push({
          id: uid('wl'),
          user_id: user.id,
          order_id: null,
          type: 'withdrawal_rejected',
          amount: amt,
          balance_before: balBefore,
          balance_after: user.balance,
          note: `${req.request_no} · ${adminNote || '提现驳回退还 / Çekim reddedildi & iade'}`,
          created_by: adminUsername || 'admin',
          created_at: nowIso
        });
      }
    } else if (req.request_type === 'deposit') {
      if (action === 'approve') {
        user.balance = round2(balBefore + amt);
        state.wallet_logs.push({
          id: uid('wl'),
          user_id: user.id,
          order_id: null,
          type: 'deposit_approved',
          amount: amt,
          balance_before: balBefore,
          balance_after: user.balance,
          note: `${req.request_no} · ${adminNote || '充值审核入账 / Yükleme onaylandı'}`,
          created_by: adminUsername || 'admin',
          created_at: nowIso
        });
      }
    }

    req.status = action === 'approve' ? 'approved' : 'rejected';
    req.admin_note = String(adminNote || '').trim();
    req.reviewed_by = adminUsername || 'admin';
    req.reviewed_at = nowIso;
    user.updated_at = nowIso;

    saveLocalState(state, { action: 'finance_reviewed', requestId, status: req.status });
    return req;
  }

  // ---------------------------------------------------------------------------
  // 10. ADMIN MEMBER & BALANCE ACTIONS
  // ---------------------------------------------------------------------------
  async function adminAdjustBalance(userId, amount, operation, note, adminUsername) {
    const cleanAmount = round2(amount);
    if (!cleanAmount || cleanAmount <= 0) throw new Error('Amount must be greater than zero.');

    if (supabaseClient) {
      const { data, error } = await supabaseClient.rpc('admin_adjust_balance', {
        p_user_id: userId,
        p_amount: cleanAmount,
        p_operation: operation,
        p_note: note || '',
        p_admin_username: adminUsername || 'admin'
      });
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'balance_adjusted', userId, data });
      return data;
    }

    const state = loadLocalState();
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw new Error('Member not found.');

    const balanceBefore = round2(user.balance);
    const frozenBefore = round2(user.frozen_balance || 0);
    let balanceAfter = balanceBefore;
    let frozenAfter = frozenBefore;
    let logType = 'admin_deposit';
    let logAmount = cleanAmount;

    if (operation === 'deposit') {
      balanceAfter = round2(balanceBefore + cleanAmount);
      logType = 'admin_deposit';
      logAmount = cleanAmount;
    } else if (operation === 'withdraw') {
      if (balanceBefore < cleanAmount) throw new Error('可用余额不足 / Insufficient balance.');
      balanceAfter = round2(balanceBefore - cleanAmount);
      logType = 'admin_withdraw';
      logAmount = -cleanAmount;
    } else if (operation === 'freeze') {
      if (balanceBefore < cleanAmount) throw new Error('可用余额不足 / Insufficient balance to freeze.');
      balanceAfter = round2(balanceBefore - cleanAmount);
      frozenAfter = round2(frozenBefore + cleanAmount);
      logType = 'freeze';
      logAmount = -cleanAmount;
    } else if (operation === 'unfreeze') {
      if (frozenBefore < cleanAmount) throw new Error('冻结余额不足 / Insufficient frozen balance.');
      frozenAfter = round2(frozenBefore - cleanAmount);
      balanceAfter = round2(balanceBefore + cleanAmount);
      logType = 'unfreeze';
      logAmount = cleanAmount;
    } else {
      throw new Error('Invalid operation.');
    }

    const nowIso = new Date().toISOString();
    user.balance = balanceAfter;
    user.frozen_balance = frozenAfter;
    user.updated_at = nowIso;

    state.wallet_logs.push({
      id: uid('wl'),
      user_id: userId,
      order_id: null,
      type: logType,
      amount: logAmount,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      note: String(note || '').trim() || tr('log.' + logType, null, logType),
      created_by: adminUsername || 'admin',
      created_at: nowIso
    });

    saveLocalState(state, { action: 'balance_adjusted', userId, operation, amount: cleanAmount, balanceAfter });
    return {
      success: true,
      user_id: userId,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      frozen_balance: frozenAfter,
      amount: cleanAmount,
      type: logType
    };
  }

  async function adminBulkDeposit(userIds, amount, note, adminUsername) {
    const cleanAmount = round2(amount);
    if (!Array.isArray(userIds) || !userIds.length || !cleanAmount || cleanAmount <= 0) {
      throw new Error('Select members and enter a valid amount.');
    }
    let count = 0;
    for (const id of userIds) {
      await adminAdjustBalance(id, cleanAmount, 'deposit', note || '批量充值 / Toplu bakiye yükleme', adminUsername);
      count++;
    }
    return count;
  }

  async function adminBulkCommissionRate(userIds, rate) {
    const cleanRate = Math.max(0, Number(rate));
    if (!Array.isArray(userIds) || !userIds.length || isNaN(cleanRate)) {
      throw new Error('Select members and enter a valid commission rate.');
    }
    const state = loadLocalState();
    const nowIso = new Date().toISOString();
    let count = 0;
    state.users.forEach((u) => {
      if (userIds.includes(u.id) && u.role === 'member') {
        u.commission_rate = cleanRate;
        u.updated_at = nowIso;
        count++;
      }
    });
    saveLocalState(state, { action: 'bulk_rate_updated', count });
    return count;
  }

  async function adminCreateMember(payload) {
    const username = String(payload.username || '').trim();
    const fullName = String(payload.full_name || '').trim();
    const password = String(payload.password || '').trim();
    if (!username || !fullName || !password) throw new Error('Username, full name and password are required.');

    const initialBalance = Math.max(0, round2(payload.balance || 0));
    const record = {
      username,
      password,
      full_name: fullName,
      phone: String(payload.phone || '').trim(),
      role: 'member',
      balance: initialBalance,
      frozen_balance: 0,
      total_commission: 0,
      commission_rate: Math.max(0, Number(payload.commission_rate || 5)),
      daily_limit: Math.max(1, parseInt(payload.daily_limit || 30, 10)),
      product_access_mode: payload.product_access_mode || 'hybrid',
      min_product_price: Math.max(0, round2(payload.min_product_price || 0)),
      max_product_price: Math.max(0, round2(payload.max_product_price || 100000)),
      vip_level: payload.vip_level || 'Standart',
      is_active: true
    };

    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('users').insert(record).select().single();
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'member_created', userId: data.id });
      return data;
    }

    const state = loadLocalState();
    if (state.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      throw new Error('Username already exists.');
    }
    const nowIso = new Date().toISOString();
    const created = { id: uid('u'), ...record, created_at: nowIso, updated_at: nowIso };
    state.users.push(created);

    if (initialBalance > 0) {
      state.wallet_logs.push({
        id: uid('wl'),
        user_id: created.id,
        order_id: null,
        type: 'admin_deposit',
        amount: initialBalance,
        balance_before: 0,
        balance_after: initialBalance,
        note: '新会员初始充值 / Yeni üye başlangıç bakiyesi',
        created_by: 'admin',
        created_at: nowIso
      });
    }
    saveLocalState(state, { action: 'member_created', userId: created.id });
    return created;
  }

  async function adminUpdateMember(userId, patch) {
    const cleanPatch = {
      full_name: patch.full_name != null ? String(patch.full_name).trim() : undefined,
      phone: patch.phone != null ? String(patch.phone).trim() : undefined,
      commission_rate: patch.commission_rate != null ? Math.max(0, Number(patch.commission_rate)) : undefined,
      daily_limit: patch.daily_limit != null ? Math.max(1, parseInt(patch.daily_limit, 10)) : undefined,
      product_access_mode: patch.product_access_mode || undefined,
      min_product_price: patch.min_product_price != null ? Math.max(0, round2(patch.min_product_price)) : undefined,
      max_product_price: patch.max_product_price != null ? Math.max(0, round2(patch.max_product_price)) : undefined,
      vip_level: patch.vip_level || undefined,
      is_active: typeof patch.is_active === 'boolean' ? patch.is_active : undefined,
      updated_at: new Date().toISOString()
    };
    if (patch.password && String(patch.password).trim()) cleanPatch.password = String(patch.password).trim();
    Object.keys(cleanPatch).forEach((k) => cleanPatch[k] === undefined && delete cleanPatch[k]);

    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('users').update(cleanPatch).eq('id', userId).select().single();
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'member_updated', userId });
      return data;
    }

    const state = loadLocalState();
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw new Error('Member not found.');
    Object.assign(user, cleanPatch);
    saveLocalState(state, { action: 'member_updated', userId });
    return user;
  }

  async function adminDeleteMember(userId) {
    if (supabaseClient) {
      const { error } = await supabaseClient.from('users').delete().eq('id', userId);
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'member_deleted', userId });
      return true;
    }
    const state = loadLocalState();
    state.users = state.users.filter((u) => u.id !== userId);
    state.user_assigned_products = state.user_assigned_products.filter((a) => a.user_id !== userId);
    saveLocalState(state, { action: 'member_deleted', userId });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 11. ASSIGNMENTS & PRODUCTS CMS
  // ---------------------------------------------------------------------------
  async function adminAssignProduct(payload) {
    const userId = payload.user_id;
    const productIds = Array.isArray(payload.product_ids) && payload.product_ids.length
      ? payload.product_ids
      : payload.product_id ? [payload.product_id] : [];
    if (!userId || !productIds.length) throw new Error('Member and at least one product are required.');

    const rateVal = payload.custom_commission_rate !== '' && payload.custom_commission_rate != null
      ? Math.max(0, Number(payload.custom_commission_rate))
      : null;
    const mode = payload.usage_type === 'unlimited' ? 'unlimited' : 'single';
    const basePriority = parseInt(payload.priority || 10, 10) || 10;

    const state = loadLocalState();
    const createdList = [];
    const nowIso = new Date().toISOString();

    productIds.forEach((pid, idx) => {
      const record = {
        id: uid('asg'),
        user_id: userId,
        product_id: pid,
        custom_commission_rate: rateVal,
        usage_type: mode,
        max_uses: mode === 'single' ? 1 : null,
        used_count: 0,
        priority: basePriority + (productIds.length - idx),
        is_active: true,
        note: String(payload.note || '').trim(),
        assigned_by: payload.assigned_by || 'admin',
        assigned_at: nowIso
      };
      state.user_assigned_products.unshift(record);
      createdList.push(record);
    });

    saveLocalState(state, { action: 'product_assigned', userId, count: createdList.length });
    return createdList;
  }

  async function adminRemoveAssignment(assignmentId) {
    if (supabaseClient) {
      const { error } = await supabaseClient.from('user_assigned_products').delete().eq('id', assignmentId);
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'assignment_removed', assignmentId });
      return true;
    }
    const state = loadLocalState();
    state.user_assigned_products = (state.user_assigned_products || []).filter((a) => a.id !== assignmentId);
    saveLocalState(state, { action: 'assignment_removed', assignmentId });
    return true;
  }

  async function adminSaveProduct(payload) {
    const title = String(payload.title || '').trim();
    const brand = String(payload.brand || '').trim();
    const category = String(payload.category || '').trim() || 'Elektronik';
    const price = round2(payload.price);
    if (!title || !brand || !price || price <= 0) throw new Error('Title, brand and valid price are required.');

    const oldPrice = payload.old_price ? round2(payload.old_price) : round2(price * 1.18);
    const customRate = payload.custom_commission_rate !== '' && payload.custom_commission_rate != null
      ? Math.max(0, Number(payload.custom_commission_rate))
      : null;
    const rawImg = String(payload.image_url || '').trim();
    const badge = String(payload.badge || '').trim();

    const state = loadLocalState();
    const nowIso = new Date().toISOString();
    if (payload.id) {
      const existing = state.products.find((p) => p.id === payload.id);
      if (!existing) throw new Error('Product not found.');
      existing.title = title;
      existing.brand = brand;
      existing.category = category;
      existing.subcategory = String(payload.subcategory || existing.subcategory || '').trim();
      existing.price = price;
      existing.old_price = oldPrice;
      existing.custom_commission_rate = customRate;
      existing.rating = Number(payload.rating || existing.rating || 4.8);
      existing.review_count = parseInt(payload.review_count || existing.review_count || 120, 10);
      existing.badge = badge;
      existing.is_active = payload.is_active !== false;
      existing.image_url = rawImg || existing.image_url || 'assets/products/p-040.webp';
      existing.gallery = [existing.image_url, ...(existing.gallery || []).slice(1)];
      existing.updated_at = nowIso;
      saveLocalState(state, { action: 'product_updated', productId: existing.id });
      return existing;
    } else {
      const imgUrl = rawImg || 'assets/products/p-040.webp';
      const created = {
        id: uid('p'),
        sku: 'HB-' + Math.floor(1000 + Math.random() * 9000),
        title,
        brand,
        category,
        subcategory: String(payload.subcategory || '').trim(),
        price,
        old_price: oldPrice,
        rating: Number(payload.rating || 4.9),
        review_count: parseInt(payload.review_count || 180, 10),
        custom_commission_rate: customRate,
        badge,
        image_url: imgUrl,
        gallery: [imgUrl],
        is_active: payload.is_active !== false,
        created_at: nowIso,
        updated_at: nowIso
      };
      state.products.unshift(created);
      saveLocalState(state, { action: 'product_created', productId: created.id });
      return created;
    }
  }

  async function adminCloneProduct(productId) {
    const state = loadLocalState();
    const src = state.products.find((p) => p.id === productId);
    if (!src) throw new Error('Product not found.');
    const nowIso = new Date().toISOString();
    const clone = {
      ...src,
      id: uid('p'),
      sku: 'HB-' + Math.floor(1000 + Math.random() * 9000),
      title: src.title + ' (Copy)',
      gallery: Array.isArray(src.gallery) ? src.gallery.slice() : [src.image_url],
      created_at: nowIso,
      updated_at: nowIso
    };
    state.products.unshift(clone);
    saveLocalState(state, { action: 'product_cloned', productId: clone.id });
    return clone;
  }

  async function adminDeleteProduct(productId) {
    const state = loadLocalState();
    state.products = state.products.filter((p) => p.id !== productId);
    saveLocalState(state, { action: 'product_deleted', productId });
    return true;
  }

  async function adminToggleProduct(productId) {
    const state = loadLocalState();
    const product = state.products.find((p) => p.id === productId);
    if (!product) throw new Error('Product not found.');
    product.is_active = !product.is_active;
    product.updated_at = new Date().toISOString();
    saveLocalState(state, { action: 'product_toggled', productId });
    return product;
  }

  async function adminBulkUpdateProducts(category, pricePct, newCommRate) {
    const state = loadLocalState();
    const pct = Number(pricePct || 0);
    const hasRate = newCommRate !== '' && newCommRate != null && !isNaN(Number(newCommRate));
    const nowIso = new Date().toISOString();
    let count = 0;

    state.products.forEach((p) => {
      if (category && category !== 'all' && p.category !== category) return;
      if (pct !== 0 && !isNaN(pct)) {
        const mult = Math.max(0.1, 1 + pct / 100);
        p.price = round2(Math.max(10, p.price * mult));
        if (p.old_price) p.old_price = round2(Math.max(p.price * 1.05, p.old_price * mult));
      }
      if (hasRate) {
        p.custom_commission_rate = Math.max(0, Number(newCommRate));
      }
      p.updated_at = nowIso;
      count++;
    });

    saveLocalState(state, { action: 'products_bulk_updated', count });
    return count;
  }

  // ---------------------------------------------------------------------------
  // 12. SITE SETTINGS, ADMIN SECURITY, BACKUP & DIAGNOSTICS
  // ---------------------------------------------------------------------------
  async function adminSaveSiteSettings(patch) {
    const state = loadLocalState();
    state.site_settings = {
      ...buildDefaultSiteSettings(),
      ...(state.site_settings || {}),
      ...patch,
      updated_at: new Date().toISOString()
    };
    saveLocalState(state, { action: 'site_settings_updated' });
    return state.site_settings;
  }

  async function adminChangePassword(adminId, newPass) {
    const clean = String(newPass || '').trim();
    if (clean.length < 4) throw new Error('Password must be at least 4 characters.');
    const state = loadLocalState();
    const admin = state.users.find((u) => u.id === adminId && u.role === 'admin') || state.users.find((u) => u.role === 'admin');
    if (!admin) throw new Error('Admin user not found.');
    admin.password = clean;
    admin.updated_at = new Date().toISOString();
    saveLocalState(state, { action: 'admin_password_changed' });
    return true;
  }

  function exportFullBackup() {
    return JSON.stringify(loadLocalState(), null, 2);
  }

  function importFullBackup(jsonString) {
    const parsed = JSON.parse(jsonString);
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.products)) {
      throw new Error('Invalid backup JSON structure.');
    }
    const clean = ensureStateShape(parsed);
    saveLocalState(clean, { action: 'backup_restored' });
    return clean;
  }

  async function testSupabaseConnection() {
    if (!hasSupabaseConfig()) {
      return {
        connected: false,
        mode: 'local',
        message: 'LocalStorage + BroadcastChannel Realtime Sync Active (Supabase URL not configured in js/config.js)'
      };
    }
    try {
      const { error } = await supabaseClient.from('users').select('id').limit(1);
      if (error) return { connected: false, mode: 'supabase_error', message: error.message };
      return { connected: true, mode: 'supabase', message: 'Supabase Cloud Connected & Realtime Active' };
    } catch (e) {
      return { connected: false, mode: 'supabase_error', message: e.message };
    }
  }

  function resetDemoData() {
    const seed = buildSeedState();
    saveLocalState(seed, { action: 'demo_reset' });
    return seed;
  }

  global.HBDataLayer = {
    CATEGORIES,
    init,
    isSupabaseMode,
    subscribe,
    generateBrandFallback,
    evaluateProductAccess,
    formatTRY,
    formatTRYExact,
    formatDateTime,
    escapeHtml,
    getUsers,
    getMembers,
    getUserById,
    getProducts,
    getAssignments,
    getOrders,
    getWalletLogs,
    getFinanceRequests,
    getSiteSettings,
    getTodayStatsForUser,
    getAdminKPIs,
    getAnalytics7Days,
    loginMember,
    getCurrentMember,
    logoutMember,
    loginAdmin,
    getCurrentAdmin,
    logoutAdmin,
    executeCommissionOrder,
    adminCancelOrder,
    submitWithdrawalRequest,
    submitDepositNotice,
    adminReviewFinanceRequest,
    adminAdjustBalance,
    adminBulkDeposit,
    adminBulkCommissionRate,
    adminCreateMember,
    adminUpdateMember,
    adminDeleteMember,
    adminAssignProduct,
    adminRemoveAssignment,
    adminSaveProduct,
    adminCloneProduct,
    adminDeleteProduct,
    adminToggleProduct,
    adminBulkUpdateProducts,
    adminSaveSiteSettings,
    adminChangePassword,
    exportFullBackup,
    importFullBackup,
    testSupabaseConnection,
    resetDemoData
  };
})(window);
