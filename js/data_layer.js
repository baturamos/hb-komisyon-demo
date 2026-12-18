/**
 * HB Komisyon Platformu - Veri Katmanı (Supabase + Realtime & LocalStorage + BroadcastChannel)
 *
 * - Supabase URL/Key tanımlıysa canlı Supabase + Realtime + Atomik RPC kullanır.
 * - Boşsa aynı veri şemasıyla localStorage + BroadcastChannel üzerinden anlık senkron çalışır.
 */
(function (global) {
  'use strict';

  const CFG = global.HB_CONFIG || {};
  const STORAGE_KEY = CFG.STORAGE_KEY || 'hb_komisyon_platform_db_v1';
  const SESSION_MEMBER = CFG.SESSION_KEY_MEMBER || 'hb_komisyon_member_session_v1';
  const SESSION_ADMIN = CFG.SESSION_KEY_ADMIN || 'hb_komisyon_admin_session_v1';
  const CHANNEL_NAME = CFG.BROADCAST_CHANNEL || 'hb_komisyon_realtime_sync_v1';

  // ---------------------------------------------------------------------------
  // 1. KATEGORİ & MEGA MENÜ YAPISI
  // ---------------------------------------------------------------------------
  const CATEGORIES = [
    {
      id: 'Elektronik',
      name: 'Elektronik',
      icon: '💻',
      color: '#FF6000',
      subcategories: [
        'Akıllı Telefonlar', 'Dizüstü Bilgisayarlar', 'Tabletler', 'Bluetooth Kulaklıklar',
        'Akıllı Saatler', 'Televizyon & Görüntü', 'Oyun Konsolları', 'Fotoğraf & Kamera'
      ]
    },
    {
      id: 'Moda',
      name: 'Moda',
      icon: '👟',
      color: '#7723DB',
      subcategories: [
        'Spor Ayakkabı', 'Mont & Kaban', 'Omuz & Sırt Çantası', 'Güneş Gözlüğü',
        'Klasik Saat', 'Premium Giyim', 'Valiz & Seyahat', 'Aksesuar'
      ]
    },
    {
      id: 'Ev & Yaşam',
      name: 'Ev & Yaşam',
      icon: '🏠',
      color: '#49C5B1',
      subcategories: [
        'Airfryer & Fritöz', 'Kahve Makineleri', 'Robot & Dikey Süpürge', 'Blender & Mutfak Şefi',
        'Tencere & Pişirme', 'Hava Temizleyici', 'Ev Tekstili', 'Aydınlatma'
      ]
    },
    {
      id: 'Oto & Bahçe',
      name: 'Oto & Bahçe',
      icon: '🚗',
      color: '#57B947',
      subcategories: [
        'Basınçlı Yıkama', 'Akülü Matkap & Takım', 'Araç İçi Kamera', 'Oto Bakım Seti',
        'Bahçe Sulama', 'Jeneratör & Güç', 'Oto Süpürgesi', 'Kamp & Mangal'
      ]
    },
    {
      id: 'Anne & Bebek',
      name: 'Anne & Bebek',
      icon: '🍼',
      color: '#E94E77',
      subcategories: [
        'Bebek Arabaları', 'Oto Koltukları', 'Bebek Kamerası', 'Biberon & Sterilizatör',
        'Oyun Matı & Park', 'Anne Bakım Çantası', 'Bebek Bezi Paketleri', 'Mama Sandalyesi'
      ]
    },
    {
      id: 'Spor & Outdoor',
      name: 'Spor & Outdoor',
      icon: '🏋️',
      color: '#0093E9',
      subcategories: [
        'Koşu Bandı & Fitness', 'Bisiklet & Scooter', 'Kamp Çadırı', 'Dambıl & Ağırlık',
        'Outdoor Sırt Çantası', 'Termos & Matara', 'Tenis & Raket', 'Yoga & Pilates'
      ]
    },
    {
      id: 'Kozmetik',
      name: 'Kozmetik',
      icon: '✨',
      color: '#B538C8',
      subcategories: [
        'Lüks Parfümler', 'Cilt Bakım Serumları', 'Saç Şekillendirici', 'Epilasyon & IPL',
        'Makyaj Setleri', 'Güneş Koruyucular', 'Ağız & Diş Bakımı', 'Erkek Bakım'
      ]
    },
    {
      id: 'Süpermarket',
      name: 'Süpermarket',
      icon: '🛒',
      color: '#F59E0B',
      subcategories: [
        'Çekirdek & Filtre Kahve', 'Zeytinyağı & Gurme', 'Çamaşır & Deterjan', 'Kapsül Kahve Paketleri',
        'Vitamin & Takviye', 'Kedi & Köpek Maması', 'İçecek Kolileri', 'Kağıt & Temizlik'
      ]
    }
  ];

  // ---------------------------------------------------------------------------
  // 2. YÜKSEK KALİTELİ STÜDYO TARZI SVG ÜRÜN GÖRSELİ ÜRETİCİSİ
  //    (Harici ağ hatası olmadan anında yüklenir, 0 konsol hatası garantiler)
  // ---------------------------------------------------------------------------
  const ART_SHAPES = {
    phone: (c1, c2) => `
      <rect x="130" y="42" width="140" height="276" rx="26" fill="#1E232B" stroke="${c1}" stroke-width="5"/>
      <rect x="140" y="54" width="120" height="252" rx="18" fill="url(#g1)"/>
      <rect x="174" y="64" width="52" height="12" rx="6" fill="#11161D"/>
      <circle cx="200" cy="172" r="42" fill="#FFFFFF" fill-opacity="0.16"/>
      <circle cx="200" cy="172" r="24" fill="${c2}" fill-opacity="0.85"/>
      <rect x="164" y="232" width="72" height="10" rx="5" fill="#FFFFFF" fill-opacity="0.55"/>
      <rect x="178" y="250" width="44" height="8" rx="4" fill="#FFFFFF" fill-opacity="0.35"/>`,
    laptop: (c1, c2) => `
      <rect x="68" y="66" width="264" height="172" rx="14" fill="#1F242D" stroke="${c1}" stroke-width="4"/>
      <rect x="80" y="78" width="240" height="148" rx="8" fill="url(#g1)"/>
      <path d="M40 242 H360 L344 266 C340 272 332 276 324 276 H76 C68 276 60 272 56 266 Z" fill="#CBD5E1"/>
      <rect x="165" y="246" width="70" height="8" rx="4" fill="#94A3B8"/>
      <circle cx="200" cy="152" r="34" fill="#FFFFFF" fill-opacity="0.18"/>
      <polygon points="192,138 218,152 192,166" fill="${c2}"/>`,
    tablet: (c1, c2) => `
      <rect x="86" y="46" width="228" height="268" rx="22" fill="#1F242D" stroke="${c1}" stroke-width="5"/>
      <rect x="100" y="60" width="200" height="240" rx="12" fill="url(#g1)"/>
      <circle cx="200" cy="53" r="3" fill="#64748B"/>
      <rect x="122" y="96" width="156" height="92" rx="12" fill="#FFFFFF" fill-opacity="0.22"/>
      <rect x="122" y="206" width="72" height="68" rx="10" fill="${c2}" fill-opacity="0.7"/>
      <rect x="206" y="206" width="72" height="68" rx="10" fill="#FFFFFF" fill-opacity="0.35"/>`,
    headphone: (c1, c2) => `
      <path d="M104 190 C104 106 296 106 296 190" fill="none" stroke="${c1}" stroke-width="22" stroke-linecap="round"/>
      <path d="M112 190 C112 118 288 118 288 190" fill="none" stroke="${c2}" stroke-width="8" stroke-linecap="round" opacity="0.6"/>
      <rect x="82" y="176" width="46" height="92" rx="22" fill="#1F242D" stroke="${c1}" stroke-width="4"/>
      <rect x="272" y="176" width="46" height="92" rx="22" fill="#1F242D" stroke="${c1}" stroke-width="4"/>
      <rect x="118" y="188" width="16" height="68" rx="8" fill="${c2}"/>
      <rect x="266" y="188" width="16" height="68" rx="8" fill="${c2}"/>`,
    watch: (c1, c2) => `
      <rect x="164" y="34" width="72" height="78" rx="16" fill="${c2}"/>
      <rect x="164" y="248" width="72" height="78" rx="16" fill="${c2}"/>
      <rect x="126" y="94" width="148" height="172" rx="38" fill="#1E232B" stroke="${c1}" stroke-width="6"/>
      <rect x="142" y="110" width="116" height="140" rx="26" fill="url(#g1)"/>
      <circle cx="200" cy="180" r="38" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-dasharray="165 60"/>
      <line x1="200" y1="180" x2="200" y2="152" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>
      <line x1="200" y1="180" x2="222" y2="192" stroke="${c2}" stroke-width="5" stroke-linecap="round"/>`,
    tv: (c1, c2) => `
      <rect x="46" y="64" width="308" height="184" rx="10" fill="#181C24" stroke="${c1}" stroke-width="4"/>
      <rect x="56" y="74" width="288" height="164" rx="4" fill="url(#g1)"/>
      <path d="M56 206 Q140 130 220 180 T344 150 L344 238 L56 238 Z" fill="${c2}" fill-opacity="0.45"/>
      <rect x="184" y="248" width="32" height="24" fill="#334155"/>
      <rect x="136" y="268" width="128" height="10" rx="5" fill="#1E293B"/>`,
    console: (c1, c2) => `
      <rect x="126" y="48" width="148" height="246" rx="18" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="4"/>
      <rect x="150" y="54" width="100" height="234" rx="10" fill="#1E232B"/>
      <rect x="195" y="68" width="10" height="206" rx="5" fill="url(#g1)"/>
      <rect x="78" y="220" width="96" height="58" rx="28" fill="#FFFFFF" stroke="${c1}" stroke-width="4"/>
      <circle cx="106" cy="249" r="9" fill="${c1}"/>
      <circle cx="146" cy="249" r="9" fill="${c2}"/>`,
    camera: (c1, c2) => `
      <rect x="148" y="88" width="84" height="32" rx="10" fill="#334155"/>
      <rect x="68" y="108" width="264" height="164" rx="22" fill="#1E232B" stroke="${c1}" stroke-width="4"/>
      <circle cx="206" cy="190" r="58" fill="#0F172A" stroke="${c1}" stroke-width="8"/>
      <circle cx="206" cy="190" r="36" fill="url(#g1)"/>
      <circle cx="194" cy="178" r="10" fill="#FFFFFF" fill-opacity="0.5"/>
      <circle cx="110" cy="144" r="10" fill="${c2}"/>`,
    appliance: (c1, c2) => `
      <rect x="108" y="56" width="184" height="240" rx="34" fill="#1F242D" stroke="${c1}" stroke-width="5"/>
      <rect x="128" y="80" width="144" height="62" rx="14" fill="url(#g1)"/>
      <circle cx="164" cy="111" r="12" fill="#FFFFFF" fill-opacity="0.8"/>
      <circle cx="200" cy="111" r="12" fill="${c2}"/>
      <circle cx="236" cy="111" r="12" fill="#FFFFFF" fill-opacity="0.5"/>
      <rect x="128" y="162" width="144" height="114" rx="18" fill="#2D3542" stroke="#475569" stroke-width="3"/>
      <rect x="172" y="182" width="56" height="14" rx="7" fill="${c1}"/>`,
    coffee: (c1, c2) => `
      <rect x="96" y="54" width="208" height="246" rx="22" fill="#27272A" stroke="${c1}" stroke-width="4"/>
      <rect x="116" y="74" width="168" height="58" rx="12" fill="url(#g1)"/>
      <rect x="134" y="148" width="132" height="122" rx="10" fill="#18181B"/>
      <rect x="176" y="148" width="48" height="26" rx="6" fill="#94A3B8"/>
      <path d="M166 206 H234 L224 260 H176 Z" fill="#F8FAFC" stroke="${c2}" stroke-width="4"/>
      <rect x="116" y="274" width="168" height="12" rx="6" fill="#71717A"/>`,
    vacuum: (c1, c2) => `
      <circle cx="200" cy="196" r="102" fill="#1F242D" stroke="${c1}" stroke-width="8"/>
      <circle cx="200" cy="196" r="76" fill="url(#g1)"/>
      <circle cx="200" cy="196" r="32" fill="#1E293B" stroke="#FFFFFF" stroke-width="4"/>
      <circle cx="200" cy="196" r="11" fill="${c2}"/>
      <rect x="176" y="72" width="48" height="18" rx="9" fill="${c1}"/>`,
    sneaker: (c1, c2) => `
      <path d="M62 232 C62 192 98 166 138 152 L176 112 C188 128 214 148 258 162 C308 176 342 196 342 234 L342 248 H62 Z" fill="url(#g1)" stroke="${c1}" stroke-width="4"/>
      <rect x="58" y="240" width="288" height="28" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
      <path d="M138 174 L214 218" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>
      <path d="M168 158 L234 196" stroke="${c2}" stroke-width="8" stroke-linecap="round"/>`,
    fashion: (c1, c2) => `
      <path d="M140 66 L104 94 L68 144 L106 168 L124 140 L124 286 H276 V140 L294 168 L332 144 L296 94 L260 66 C240 88 160 88 140 66 Z" fill="url(#g1)" stroke="${c1}" stroke-width="4"/>
      <line x1="200" y1="88" x2="200" y2="286" stroke="#FFFFFF" stroke-width="5" stroke-dasharray="10 8"/>
      <rect x="146" y="156" width="36" height="44" rx="8" fill="${c2}" fill-opacity="0.75"/>
      <rect x="218" y="156" width="36" height="44" rx="8" fill="${c2}" fill-opacity="0.75"/>`,
    bag: (c1, c2) => `
      <path d="M150 116 C150 64 250 64 250 116" fill="none" stroke="${c1}" stroke-width="14" stroke-linecap="round"/>
      <rect x="94" y="116" width="212" height="174" rx="26" fill="url(#g1)" stroke="${c1}" stroke-width="5"/>
      <path d="M94 168 H306" stroke="#FFFFFF" stroke-width="5" stroke-opacity="0.5"/>
      <rect x="176" y="152" width="48" height="32" rx="8" fill="${c2}" stroke="#FFFFFF" stroke-width="3"/>`,
    cosmetic: (c1, c2) => `
      <rect x="172" y="54" width="56" height="36" rx="8" fill="#1E293B"/>
      <rect x="184" y="90" width="32" height="24" fill="#CBD5E1"/>
      <rect x="116" y="114" width="168" height="176" rx="28" fill="url(#g1)" stroke="${c1}" stroke-width="4"/>
      <rect x="142" y="154" width="116" height="92" rx="14" fill="#FFFFFF" fill-opacity="0.88"/>
      <rect x="160" y="176" width="80" height="12" rx="6" fill="${c1}"/>
      <rect x="172" y="200" width="56" height="10" rx="5" fill="${c2}"/>`,
    tool: (c1, c2) => `
      <rect x="92" y="102" width="196" height="72" rx="18" fill="url(#g1)" stroke="${c1}" stroke-width="4"/>
      <rect x="288" y="122" width="42" height="32" rx="6" fill="#475569"/>
      <rect x="330" y="132" width="28" height="12" rx="4" fill="#94A3B8"/>
      <path d="M148 174 H204 L186 278 H130 Z" fill="#1E232B" stroke="${c2}" stroke-width="4"/>
      <rect x="118" y="264" width="88" height="26" rx="10" fill="${c2}"/>`,
    baby: (c1, c2) => `
      <path d="M110 176 C110 98 242 98 258 176 Z" fill="url(#g1)" stroke="${c1}" stroke-width="4"/>
      <path d="M98 176 H274 L256 232 H122 Z" fill="${c2}" stroke="${c1}" stroke-width="4"/>
      <path d="M258 176 L300 120 H322" fill="none" stroke="#334155" stroke-width="10" stroke-linecap="round"/>
      <circle cx="144" cy="264" r="26" fill="#1E293B" stroke="#CBD5E1" stroke-width="6"/>
      <circle cx="242" cy="264" r="26" fill="#1E293B" stroke="#CBD5E1" stroke-width="6"/>`,
    sport: (c1, c2) => `
      <circle cx="116" cy="232" r="46" fill="none" stroke="#1E293B" stroke-width="12"/>
      <circle cx="284" cy="232" r="46" fill="none" stroke="#1E293B" stroke-width="12"/>
      <path d="M116 232 L182 146 H244 L284 232 L192 232 Z" fill="none" stroke="${c1}" stroke-width="10" stroke-linejoin="round"/>
      <line x1="164" y1="126" x2="206" y2="126" stroke="${c2}" stroke-width="10" stroke-linecap="round"/>
      <line x1="234" y1="122" x2="266" y2="122" stroke="#1E293B" stroke-width="10" stroke-linecap="round"/>`,
    market: (c1, c2) => `
      <rect x="116" y="74" width="168" height="218" rx="22" fill="url(#g1)" stroke="${c1}" stroke-width="4"/>
      <path d="M116 112 H284" stroke="#FFFFFF" stroke-width="4" stroke-opacity="0.45"/>
      <circle cx="200" cy="196" r="50" fill="#FFFFFF" fill-opacity="0.9"/>
      <circle cx="200" cy="196" r="32" fill="${c2}"/>
      <rect x="158" y="54" width="84" height="24" rx="10" fill="${c1}"/>`
  };

  function generateProductArtwork(product) {
    const shapeKey = product.artType || 'phone';
    const c1 = product.artColor1 || '#FF6000';
    const c2 = product.artColor2 || '#FFB07A';
    const shapeFn = ART_SHAPES[shapeKey] || ART_SHAPES.phone;
    const brandText = String(product.brand || 'HB').slice(0, 14).replace(/[<>&'"]/g, '');
    const catText = String(product.category || '').slice(0, 18).replace(/[<>&'"]/g, '');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 360" width="400" height="360">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FAFAFA"/>
          <stop offset="100%" stop-color="#F1F5F9"/>
        </linearGradient>
        <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </linearGradient>
      </defs>
      <rect width="400" height="360" fill="url(#bg)"/>
      <circle cx="330" cy="60" r="90" fill="${c1}" fill-opacity="0.06"/>
      <circle cx="65" cy="305" r="78" fill="${c2}" fill-opacity="0.08"/>
      <ellipse cx="200" cy="306" rx="110" ry="16" fill="#0F172A" fill-opacity="0.08"/>
      ${shapeFn(c1, c2)}
      <rect x="20" y="316" width="128" height="28" rx="14" fill="#FFFFFF" fill-opacity="0.92"/>
      <text x="84" y="334" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="700" fill="#334155">${brandText}</text>
      <text x="380" y="334" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="600" fill="#94A3B8">${catText}</text>
    </svg>`;

    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg.replace(/\s+/g, ' ').trim());
  }

  // ---------------------------------------------------------------------------
  // 3. 44 GERÇEKÇİ ÜRÜN KATALOĞU (₺250 - ₺65.000 HER BAKİYE KADEMESİ)
  // ---------------------------------------------------------------------------
  function buildSeedProducts() {
    const raw = [
      // Süpermarket & Kozmetik & Düşük Kademe (₺250 - ₺1.750)
      ['p-001', 'Jacobs Monarch Gold Çözünebilir Kahve 200gr + 2\'li Ekonomik Paket', 'Jacobs', 'Süpermarket', 'Çekirdek & Filtre Kahve', 250, 329, 4.8, 2410, null, 'market', '#15803D', '#F59E0B'],
      ['p-002', 'La Roche-Posay Effaclar Arındırıcı Yüz Temizleme Jeli 400ml', 'La Roche-Posay', 'Kozmetik', 'Cilt Bakım Serumları', 320, 415, 4.9, 1890, null, 'cosmetic', '#0284C7', '#38BDF8'],
      ['p-003', 'Komili Riviera Sızma Zeytinyağı 2 Litre Teneke Özel Seri', 'Komili', 'Süpermarket', 'Zeytinyağı & Gurme', 450, 560, 4.7, 1520, null, 'market', '#65A30D', '#A3E635'],
      ['p-004', 'Stanley Klasik Vakumlu Paslanmaz Çelik Termos Mug 0.47L', 'Stanley', 'Spor & Outdoor', 'Termos & Matara', 590, 749, 4.9, 3140, null, 'market', '#0F766E', '#2DD4BF'],
      ['p-005', 'Finish Quantum Ultimate 100\'lü Bulaşık Makinesi Kapsülü Seti', 'Finish', 'Süpermarket', 'Çamaşır & Deterjan', 750, 949, 4.8, 4210, null, 'market', '#1D4ED8', '#60A5FA'],
      ['p-006', 'Xiaomi Mi Band 8 Active Akıllı Bileklik + Ekstra Kordon', 'Xiaomi', 'Elektronik', 'Akıllı Saatler', 890, 1149, 4.7, 1980, null, 'watch', '#FF6000', '#FB923C'],
      ['p-007', 'Tefal Titanium 6X Unlimited 28cm Yapışmaz Granit Tava', 'Tefal', 'Ev & Yaşam', 'Tencere & Pişirme', 1200, 1549, 4.8, 1340, null, 'appliance', '#334155', '#EF4444'],
      ['p-008', 'L\'Oreal Paris Revitalift Hyaluronik Asit Tam Bakım Seti (3\'lü)', 'L\'Oreal Paris', 'Kozmetik', 'Cilt Bakım Serumları', 1450, 1890, 4.8, 920, null, 'cosmetic', '#7C3AED', '#C084FC'],
      ['p-009', 'Bosch IXO 7. Nesil Akülü Vidalama & 32 Parça Uç Seti', 'Bosch', 'Oto & Bahçe', 'Akülü Matkap & Takım', 1750, 2190, 4.9, 860, null, 'tool', '#15803D', '#4ADE80'],

      // Orta-Alt Kademe (₺2.000 - ₺5.600) — E2E için TAM ₺2.000 ürün dahil!
      ['p-010', 'JBL Tune 770NC Adaptive Noise Cancelling Bluetooth Kulaklık', 'JBL', 'Elektronik', 'Bluetooth Kulaklıklar', 2000, 2699, 4.9, 2875, null, 'headphone', '#FF6000', '#FDBA74'],
      ['p-011', 'Philips Essential Airfryer 4.1L Rapid Air Yağsız Fritöz', 'Philips', 'Ev & Yaşam', 'Airfryer & Fritöz', 2350, 2999, 4.8, 3620, null, 'appliance', '#1E293B', '#38BDF8'],
      ['p-012', 'Nike Revolution 7 Günlük Koşu & Yürüyüş Spor Ayakkabı', 'Nike', 'Moda', 'Spor Ayakkabı', 2800, 3499, 4.7, 1740, null, 'sneaker', '#111827', '#FF6000'],
      ['p-013', 'Dior Sauvage Eau de Parfum 100ml Erkek Parfüm', 'Dior', 'Kozmetik', 'Lüks Parfümler', 3200, 3950, 4.9, 1410, null, 'cosmetic', '#1E3A8A', '#60A5FA'],
      ['p-014', 'Adidas Ultraboost Light Koşu Ayakkabısı - Core Black', 'Adidas', 'Moda', 'Spor Ayakkabı', 3800, 4699, 4.8, 1180, null, 'sneaker', '#2563EB', '#93C5FD'],
      ['p-015', 'Nespresso Essenza Mini + Aeroccino 3 Süt Köpürtücü Seti', 'Nespresso', 'Ev & Yaşam', 'Kahve Makineleri', 4400, 5299, 4.9, 1090, null, 'coffee', '#991B1B', '#F87171'],
      ['p-016', 'Karcher K3 Power Control Yüksek Basınçlı Yıkama Makinesi', 'Karcher', 'Oto & Bahçe', 'Basınçlı Yıkama', 4950, 5890, 4.8, 760, null, 'tool', '#EAB308', '#FDE047'],
      ['p-017', 'Ray-Ban RB3025 Aviator Polarize Klasik Güneş Gözlüğü', 'Ray-Ban', 'Moda', 'Güneş Gözlüğü', 5600, 6690, 4.9, 640, null, 'fashion', '#B45309', '#FCD34D'],

      // Orta Kademe (₺6.400 - ₺14.900)
      ['p-018', 'Chicco Seat4Fix Air Isofix 0-36kg Dönen Bebek Oto Koltuğu', 'Chicco', 'Anne & Bebek', 'Oto Koltukları', 6400, 7790, 4.8, 530, null, 'baby', '#DB2777', '#F472B6'],
      ['p-019', 'Sony WH-1000XM5 Kablosuz Gürültü Engelleyici Kulaklık', 'Sony', 'Elektronik', 'Bluetooth Kulaklıklar', 7500, 8999, 4.9, 2140, null, 'headphone', '#334155', '#94A3B8'],
      ['p-020', 'Michael Kors Jet Set Deri Kadın Omuz Çantası - Camel', 'Michael Kors', 'Moda', 'Omuz & Sırt Çantası', 8400, 9990, 4.8, 410, null, 'bag', '#92400E', '#F59E0B'],
      ['p-021', 'DeLonghi Magnifica Start Tam Otomatik Çekirdek Kahve Makinesi', 'DeLonghi', 'Ev & Yaşam', 'Kahve Makineleri', 9200, 11490, 4.9, 890, null, 'coffee', '#3F3F46', '#FB923C'],
      ['p-022', 'North Face 1996 Retro Nuptse Kaz Tüyü Outdoor Mont', 'The North Face', 'Moda', 'Mont & Kaban', 10500, 12490, 4.8, 580, null, 'fashion', '#0F172A', '#FF6000'],
      ['p-023', 'Philips Lumea Prestige BRI958 SenseIQ IPL Lazer Epilasyon', 'Philips', 'Kozmetik', 'Epilasyon & IPL', 11800, 13990, 4.9, 1320, null, 'cosmetic', '#BE185D', '#F9A8D4'],
      ['p-024', 'Samsung Galaxy Watch 7 Ultra 47mm Titanyum Akıllı Saat', 'Samsung', 'Elektronik', 'Akıllı Saatler', 12400, 14499, 4.8, 790, null, 'watch', '#EA580C', '#FDBA74'],
      ['p-025', 'Roborock Q8 Max+ Otomatik Boşaltma İstasyonlu Robot Süpürge', 'Roborock', 'Ev & Yaşam', 'Robot & Dikey Süpürge', 13900, 16499, 4.9, 1650, null, 'vacuum', '#0F172A', '#38BDF8'],
      ['p-026', 'Dyson Airwrap Multi-Styler Complete Long Saç Şekillendirici', 'Dyson', 'Kozmetik', 'Saç Şekillendirici', 14900, 17990, 4.9, 2390, 6.5, 'cosmetic', '#7E22CE', '#F472B6'],

      // Üst-Orta Kademe (₺15.000 - ₺32.000) — E2E için TAM ₺15.000 ürün dahil!
      ['p-027', 'Apple iPad 10. Nesil 10.9" 64GB Wi-Fi Tablet - Gümüş', 'Apple', 'Elektronik', 'Tabletler', 15000, 17499, 4.9, 3210, null, 'tablet', '#2563EB', '#60A5FA'],
      ['p-028', 'Cybex Balios S Lux Travel Sistem Bebek Arabası Seti', 'Cybex', 'Anne & Bebek', 'Bebek Arabaları', 17500, 20900, 4.9, 470, null, 'baby', '#475569', '#F43F5E'],
      ['p-029', 'Voit T800 Katlanabilir Otomatik Eğimli Koşu Bandı', 'Voit', 'Spor & Outdoor', 'Koşu Bandı & Fitness', 19900, 23900, 4.7, 380, null, 'sport', '#0369A1', '#38BDF8'],
      ['p-030', 'PlayStation 5 Slim 1TB Digital Edition + DualSense Bundle', 'Sony', 'Elektronik', 'Oyun Konsolları', 22500, 26499, 4.9, 2940, null, 'console', '#1D4ED8', '#60A5FA'],
      ['p-031', 'Dyson V15 Detect Absolute Kablosuz Dikey Süpürge', 'Dyson', 'Ev & Yaşam', 'Robot & Dikey Süpürge', 24800, 28990, 4.9, 2780, null, 'vacuum', '#6D28D9', '#F59E0B'],
      ['p-032', 'Carraro Sportive 227 28 Jant Hidrolik Disk Şehir Bisikleti', 'Carraro', 'Spor & Outdoor', 'Bisiklet & Scooter', 26500, 30900, 4.8, 315, null, 'sport', '#059669', '#34D399'],
      ['p-033', 'Samsung 65" 4K UHD Crystal Smart LED Televizyon', 'Samsung', 'Elektronik', 'Televizyon & Görüntü', 29500, 34999, 4.8, 1460, null, 'tv', '#1E3A8A', '#818CF8'],
      ['p-034', 'Apple MacBook Air M2 13.6" 16GB RAM 256GB SSD Laptop', 'Apple', 'Elektronik', 'Dizüstü Bilgisayarlar', 32000, 37499, 4.9, 1890, null, 'laptop', '#334155', '#94A3B8'],

      // Premium & VIP Kademe (₺36.500 - ₺65.000)
      ['p-035', 'DJI Mini 4 Pro Fly More Combo Plus (RC 2 Ekranlı Kumanda)', 'DJI', 'Elektronik', 'Fotoğraf & Kamera', 36500, 42900, 4.9, 620, null, 'camera', '#0F172A', '#FF6000'],
      ['p-036', 'Bosch GSR 18V-90C + GBH 18V Profesyonel 5\'li Akülü Atölye Seti', 'Bosch', 'Oto & Bahçe', 'Akülü Matkap & Takım', 39900, 46500, 4.9, 290, null, 'tool', '#1D4ED8', '#38BDF8'],
      ['p-037', 'LG 65" OLED Evo C4 4K 120Hz WebOS Smart Televizyon', 'LG', 'Elektronik', 'Televizyon & Görüntü', 44500, 51999, 4.9, 870, null, 'tv', '#9D174D', '#F472B6'],
      ['p-038', 'Samsung Galaxy S24 Ultra 512GB Titanyum Gri Akıllı Telefon', 'Samsung', 'Elektronik', 'Akıllı Telefonlar', 48500, 55999, 4.9, 2150, null, 'phone', '#334155', '#F59E0B'],
      ['p-039', 'Sony Alpha A7 IV 28-70mm Full Frame Aynasız Fotoğraf Makinesi', 'Sony', 'Elektronik', 'Fotoğraf & Kamera', 52000, 59900, 4.9, 430, 7.5, 'camera', '#1E293B', '#EF4444'],
      ['p-040', 'Apple iPhone 16 Pro 256GB Çöl Titanyum Akıllı Telefon', 'Apple', 'Elektronik', 'Akıllı Telefonlar', 58000, 64999, 4.9, 3420, 8.0, 'phone', '#B45309', '#FCD34D'],
      ['p-041', 'Apple MacBook Pro M3 Pro 14" 18GB RAM 512GB SSD Uzay Siyahı', 'Apple', 'Elektronik', 'Dizüstü Bilgisayarlar', 65000, 73999, 5.0, 940, 8.5, 'laptop', '#0F172A', '#7C3AED'],

      // Ekstra Çeşitlilik (Tüm kategorileri zenginleştirir — toplam 44 ürün)
      ['p-042', 'Garmin Fenix 7 Pro Solar Sapphire Outdoor GPS Akıllı Saat', 'Garmin', 'Spor & Outdoor', 'Outdoor Sırt Çantası', 21400, 24990, 4.9, 390, null, 'watch', '#065F46', '#34D399'],
      ['p-043', '70mai A810 4K HDR Starvis 2 Ön & Arka Araç İçi Kamera', '70mai', 'Oto & Bahçe', 'Araç İçi Kamera', 5200, 6290, 4.8, 910, null, 'camera', '#1E293B', '#22C55E'],
      ['p-044', 'Philips Avent SCD923 Bağlantılı Akıllı Bebek İzleme Kamerası', 'Philips Avent', 'Anne & Bebek', 'Bebek Kamerası', 7900, 9490, 4.8, 610, null, 'baby', '#0284C7', '#7DD3FC']
    ];

    const now = new Date().toISOString();
    return raw.map((r) => {
      const obj = {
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
        artType: r[10],
        artColor1: r[11],
        artColor2: r[12],
        image_url: '',
        is_active: true,
        created_at: now,
        updated_at: now
      };
      obj.image_url = generateProductArtwork(obj);
      return obj;
    });
  }

  function buildSeedState() {
    const now = new Date().toISOString();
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
        total_commission: 0,
        commission_rate: 0,
        daily_limit: 999,
        product_access_mode: 'hybrid',
        min_product_price: 0,
        max_product_price: 1000000,
        vip_level: 'Admin',
        is_active: true,
        created_at: now,
        updated_at: now
      },
      {
        id: 'u-uye1',
        username: 'uye1',
        password: '123456',
        full_name: 'Ahmet Yılmaz',
        phone: '0532 412 88 10',
        role: 'member',
        balance: 2500,
        total_commission: 0,
        commission_rate: 5,
        daily_limit: 30,
        product_access_mode: 'hybrid',
        min_product_price: 0,
        max_product_price: 100000,
        vip_level: 'Gold',
        is_active: true,
        created_at: now,
        updated_at: now
      },
      {
        id: 'u-uye2',
        username: 'uye2',
        password: '123456',
        full_name: 'Selin Kaya',
        phone: '0544 785 22 94',
        role: 'member',
        balance: 12000,
        total_commission: 0,
        commission_rate: 7,
        daily_limit: 30,
        product_access_mode: 'assigned_only',
        min_product_price: 0,
        max_product_price: 100000,
        vip_level: 'VIP Platinum',
        is_active: true,
        created_at: now,
        updated_at: now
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
        is_active: true,
        note: 'VIP haftalık özel görev ürünü',
        assigned_by: 'admin',
        assigned_at: now
      },
      {
        id: 'asg-demo-2',
        user_id: 'u-uye2',
        product_id: 'p-019',
        custom_commission_rate: 9,
        usage_type: 'single',
        max_uses: 1,
        used_count: 0,
        is_active: true,
        note: 'Tek seferlik yüksek komisyonlu atama',
        assigned_by: 'admin',
        assigned_at: now
      }
    ];

    const wallet_logs = [
      {
        id: 'wl-seed-1',
        user_id: 'u-uye1',
        order_id: null,
        type: 'admin_deposit',
        amount: 2500,
        balance_before: 0,
        balance_after: 2500,
        note: 'Hoş geldin başlangıç bakiyesi',
        created_by: 'admin',
        created_at: now
      },
      {
        id: 'wl-seed-2',
        user_id: 'u-uye2',
        order_id: null,
        type: 'admin_deposit',
        amount: 12000,
        balance_before: 0,
        balance_after: 12000,
        note: 'VIP başlangıç bakiyesi',
        created_by: 'admin',
        created_at: now
      }
    ];

    return {
      version: 1,
      users,
      products,
      user_assigned_products,
      orders: [],
      wallet_logs
    };
  }

  // ---------------------------------------------------------------------------
  // 4. YARDIMCI FONKSİYONLAR
  // ---------------------------------------------------------------------------
  function uid(prefix) {
    return (
      prefix +
      '-' +
      Date.now().toString(36) +
      '-' +
      Math.random().toString(36).slice(2, 8)
    );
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
    if (!iso) return '-';
    const d = new Date(iso);
    return d.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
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
  // 5. HİBRİT ÜRÜN AKTİFLİK & KOMİSYON DEĞERLENDİRME MOTORU
  // ---------------------------------------------------------------------------
  function getActiveAssignmentForProduct(userId, productId, assignments) {
    if (!userId || !Array.isArray(assignments)) return null;
    return (
      assignments.find(
        (a) =>
          a.user_id === userId &&
          a.product_id === productId &&
          a.is_active &&
          (a.usage_type === 'unlimited' || (a.used_count || 0) < (a.max_uses || 1))
      ) || null
    );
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
        lockLabel: 'Giriş Yapın',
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

    // 1. Admin özel ataması varsa: fiyat aralığı ve assigned_only kısıtını aşar,
    //    bakiye yeterliyse doğrudan aktif olur.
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
        lockLabel: `Bakiye Yetersiz (Eksik: ${formatTRY(missingBalance)})`,
        missingBalance
      };
    }

    // 2. Özel atama yoksa erişim moduna göre değerlendir
    if (mode === 'assigned_only') {
      return {
        isActive: false,
        isAssigned: false,
        assignment: null,
        effectiveCommissionRate: effectiveRate,
        commissionAmount,
        lockReason: 'access_closed',
        lockLabel: 'Erişim Kapalı',
        missingBalance
      };
    }

    // hybrid veya balance_range
    if (!hasBalance) {
      return {
        isActive: false,
        isAssigned: false,
        assignment: null,
        effectiveCommissionRate: effectiveRate,
        commissionAmount,
        lockReason: 'insufficient_balance',
        lockLabel: `Bakiye Yetersiz (Eksik: ${formatTRY(missingBalance)})`,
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
        lockLabel: 'Erişim Kapalı',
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
  // 6. YEREL DEPOLAMA + BROADCASTCHANNEL & SUPABASE ADAPTÖRÜ
  // ---------------------------------------------------------------------------
  let supabaseClient = null;
  let realtimeSub = null;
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

  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = buildSeedState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.products)) {
        const seed = buildSeedState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      return parsed;
    } catch (_e) {
      return buildSeedState();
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
      try {
        broadcastChannel.postMessage(payload);
      } catch (_e) {}
    }
    notifyListeners(payload);
  }

  function notifyListeners(payload) {
    listeners.forEach((cb) => {
      try {
        cb(payload);
      } catch (_e) {}
    });
  }

  async function init() {
    // BroadcastChannel kurulumu (sekmeler arası anlık canlı senkron)
    if (typeof BroadcastChannel !== 'undefined' && !broadcastChannel) {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
      broadcastChannel.onmessage = (ev) => {
        notifyListeners(ev.data || { type: 'db_updated' });
      };
    }

    // Storage event fallback (farklı sekmeler için)
    global.addEventListener('storage', (ev) => {
      if (ev.key === STORAGE_KEY) {
        notifyListeners({ type: 'db_updated', source: 'storage', timestamp: Date.now() });
      }
    });

    if (hasSupabaseConfig() && global.supabase && typeof global.supabase.createClient === 'function') {
      supabaseClient = global.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
      realtimeSub = supabaseClient
        .channel('hb-komisyon-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, (p) =>
          notifyListeners({ type: 'realtime', table: 'users', payload: p })
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, (p) =>
          notifyListeners({ type: 'realtime', table: 'products', payload: p })
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'user_assigned_products' }, (p) =>
          notifyListeners({ type: 'realtime', table: 'user_assigned_products', payload: p })
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (p) =>
          notifyListeners({ type: 'realtime', table: 'orders', payload: p })
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'wallet_logs' }, (p) =>
          notifyListeners({ type: 'realtime', table: 'wallet_logs', payload: p })
        )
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
  // 7. OKUMA İŞLEMLERİ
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
      return (data || []).map((p) => ({
        ...p,
        image_url: p.image_url || generateProductArtwork(p)
      }));
    }
    const list = loadLocalState().products;
    return includeInactive ? list : list.filter((p) => p.is_active);
  }

  async function getAssignments(userId) {
    if (supabaseClient) {
      let q = supabaseClient
        .from('user_assigned_products')
        .select('*')
        .order('assigned_at', { ascending: false });
      if (userId) q = q.eq('user_id', userId);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return data || [];
    }
    const list = loadLocalState().user_assigned_products || [];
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
    const todayOrders = orders.filter((o) => isSameDay(o.created_at, now));
    const todayCommission = round2(todayOrders.reduce((s, o) => s + Number(o.commission_amount || 0), 0));
    const totalOrders = orders.length;
    return {
      todayCount: todayOrders.length,
      todayCommission,
      totalOrders
    };
  }

  async function getAdminKPIs() {
    const [members, orders, assignments] = await Promise.all([
      getMembers(),
      getOrders(),
      getAssignments()
    ]);
    const now = new Date();
    const totalBalance = round2(members.reduce((s, u) => s + Number(u.balance || 0), 0));
    const totalCommission = round2(members.reduce((s, u) => s + Number(u.total_commission || 0), 0));
    const todayOrderCount = orders.filter((o) => isSameDay(o.created_at, now)).length;
    const activeAssignments = assignments.filter(
      (a) => a.is_active && (a.usage_type === 'unlimited' || (a.used_count || 0) < (a.max_uses || 1))
    ).length;

    return {
      totalMembers: members.length,
      totalBalance,
      totalCommission,
      todayOrderCount,
      activeAssignments
    };
  }

  // ---------------------------------------------------------------------------
  // 8. OTURUM YÖNETİMİ
  // ---------------------------------------------------------------------------
  async function loginMember(username, password) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();
    const users = await getUsers();
    const found = users.find(
      (u) => u.username.toLowerCase() === cleanUser && u.password === cleanPass && u.role === 'member'
    );
    if (!found) {
      throw new Error('Kullanıcı adı veya şifre hatalı.');
    }
    if (!found.is_active) {
      throw new Error('Hesabınız yönetici tarafından pasife alınmıştır.');
    }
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
    if (!found) {
      throw new Error('Yönetici kullanıcı adı veya şifre hatalı.');
    }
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
  // 9. ATOMİK İŞLEMLER (SİPARİŞ + İADE + KOMİSYON & ADMİN AKSİYONLARI)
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
    if (!user || !user.is_active) {
      throw new Error('Üye hesabı aktif değil veya bulunamadı.');
    }

    const product = state.products.find((p) => p.id === productId);
    if (!product || !product.is_active) {
      throw new Error('Ürün bulunamadı veya satışa kapalı.');
    }

    const now = new Date();
    const todayOrders = (state.orders || []).filter(
      (o) => o.user_id === userId && isSameDay(o.created_at, now)
    ).length;

    if (todayOrders >= Number(user.daily_limit || 30)) {
      throw new Error(`Günlük işlem limitine (${todayOrders}/${user.daily_limit}) ulaştınız.`);
    }

    const evalResult = evaluateProductAccess(user, product, state.user_assigned_products || []);
    if (!evalResult.isActive) {
      throw new Error(evalResult.lockLabel || 'Bu ürün şu an satın alınamaz.');
    }

    const price = round2(product.price);
    const rate = evalResult.effectiveCommissionRate;
    const commission = evalResult.commissionAmount;
    const balanceBefore = round2(user.balance);
    // TEMEL İŞ MANTIĞI: Ana tutar anında iade edilir + komisyon doğrudan ana bakiyeye eklenir
    const balanceAfter = round2(balanceBefore + commission);
    const nowIso = now.toISOString();
    const orderNo =
      'HBK-' +
      now.toISOString().slice(0, 10).replace(/-/g, '') +
      '-' +
      Math.random().toString(36).slice(2, 7).toUpperCase();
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

    const orderRecord = {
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
    };
    state.orders.push(orderRecord);

    // 1) Ana Tutar Anında İade Logu
    state.wallet_logs.push({
      id: uid('wl'),
      user_id: userId,
      order_id: orderId,
      type: 'principal_refund',
      amount: price,
      balance_before: balanceBefore,
      balance_after: balanceBefore,
      note: `${orderNo} · ${product.title} (${formatTRY(price)} ana tutar anında iade edildi)`,
      created_by: 'system',
      created_at: nowIso
    });

    // 2) Komisyon Kazancı Logu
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

  async function adminAdjustBalance(userId, amount, operation, note, adminUsername) {
    const cleanAmount = round2(amount);
    if (!cleanAmount || cleanAmount <= 0) {
      throw new Error('Geçerli ve sıfırdan büyük bir tutar girin.');
    }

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
    if (!user) throw new Error('Üye bulunamadı.');

    const balanceBefore = round2(user.balance);
    let balanceAfter = balanceBefore;
    let logType = 'admin_deposit';
    let logAmount = cleanAmount;

    if (operation === 'deposit') {
      balanceAfter = round2(balanceBefore + cleanAmount);
      logType = 'admin_deposit';
      logAmount = cleanAmount;
    } else if (operation === 'withdraw') {
      if (balanceBefore < cleanAmount) {
        throw new Error('Düşülecek tutar üyenin mevcut bakiyesinden büyük olamaz.');
      }
      balanceAfter = round2(balanceBefore - cleanAmount);
      logType = 'admin_withdraw';
      logAmount = -cleanAmount;
    } else {
      throw new Error('Geçersiz işlem türü.');
    }

    const nowIso = new Date().toISOString();
    user.balance = balanceAfter;
    user.updated_at = nowIso;

    state.wallet_logs.push({
      id: uid('wl'),
      user_id: userId,
      order_id: null,
      type: logType,
      amount: logAmount,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      note:
        String(note || '').trim() ||
        (logType === 'admin_deposit' ? 'Admin bakiye yükleme' : 'Admin bakiye düşümü'),
      created_by: adminUsername || 'admin',
      created_at: nowIso
    });

    saveLocalState(state, {
      action: 'balance_adjusted',
      userId,
      operation,
      amount: cleanAmount,
      balanceAfter
    });

    return {
      success: true,
      user_id: userId,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      amount: cleanAmount,
      type: logType
    };
  }

  async function adminCreateMember(payload) {
    const username = String(payload.username || '').trim();
    const fullName = String(payload.full_name || '').trim();
    const password = String(payload.password || '').trim();
    if (!username || !fullName || !password) {
      throw new Error('Kullanıcı adı, ad soyad ve şifre zorunludur.');
    }

    const initialBalance = Math.max(0, round2(payload.balance || 0));
    const record = {
      username,
      password,
      full_name: fullName,
      phone: String(payload.phone || '').trim(),
      role: 'member',
      balance: initialBalance,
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
      if (initialBalance > 0) {
        await supabaseClient.from('wallet_logs').insert({
          user_id: data.id,
          type: 'admin_deposit',
          amount: initialBalance,
          balance_before: 0,
          balance_after: initialBalance,
          note: 'Yeni üye başlangıç bakiyesi',
          created_by: 'admin'
        });
      }
      notifyListeners({ type: 'member_created', userId: data.id });
      return data;
    }

    const state = loadLocalState();
    if (state.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      throw new Error('Bu kullanıcı adı zaten kullanımda.');
    }
    const nowIso = new Date().toISOString();
    const created = {
      id: uid('u'),
      ...record,
      created_at: nowIso,
      updated_at: nowIso
    };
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
        note: 'Yeni üye başlangıç bakiyesi',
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
    if (patch.password && String(patch.password).trim()) {
      cleanPatch.password = String(patch.password).trim();
    }
    Object.keys(cleanPatch).forEach((k) => cleanPatch[k] === undefined && delete cleanPatch[k]);

    if (supabaseClient) {
      const { data, error } = await supabaseClient.from('users').update(cleanPatch).eq('id', userId).select().single();
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'member_updated', userId });
      return data;
    }

    const state = loadLocalState();
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw new Error('Üye bulunamadı.');
    Object.assign(user, cleanPatch);
    saveLocalState(state, { action: 'member_updated', userId });
    return user;
  }

  async function adminAssignProduct(payload) {
    const { user_id, product_id, custom_commission_rate, usage_type, note, assigned_by } = payload;
    if (!user_id || !product_id) throw new Error('Üye ve ürün seçimi zorunludur.');
    const rateVal =
      custom_commission_rate !== '' && custom_commission_rate != null
        ? Math.max(0, Number(custom_commission_rate))
        : null;
    const mode = usage_type === 'unlimited' ? 'unlimited' : 'single';

    const record = {
      user_id,
      product_id,
      custom_commission_rate: rateVal,
      usage_type: mode,
      max_uses: mode === 'single' ? 1 : null,
      used_count: 0,
      is_active: true,
      note: String(note || '').trim(),
      assigned_by: assigned_by || 'admin'
    };

    if (supabaseClient) {
      const { data, error } = await supabaseClient
        .from('user_assigned_products')
        .insert(record)
        .select()
        .single();
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'product_assigned', userId: user_id, productId: product_id });
      return data;
    }

    const state = loadLocalState();
    const created = {
      id: uid('asg'),
      ...record,
      assigned_at: new Date().toISOString()
    };
    state.user_assigned_products.unshift(created);
    saveLocalState(state, { action: 'product_assigned', userId: user_id, productId: product_id });
    return created;
  }

  async function adminRemoveAssignment(assignmentId) {
    if (supabaseClient) {
      const { error } = await supabaseClient
        .from('user_assigned_products')
        .delete()
        .eq('id', assignmentId);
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
    if (!title || !brand || !price || price <= 0) {
      throw new Error('Ürün adı, marka ve geçerli fiyat zorunludur.');
    }

    const oldPrice = payload.old_price ? round2(payload.old_price) : round2(price * 1.18);
    const customRate =
      payload.custom_commission_rate !== '' && payload.custom_commission_rate != null
        ? Math.max(0, Number(payload.custom_commission_rate))
        : null;
    const rawImg = String(payload.image_url || '').trim();

    if (supabaseClient) {
      const dbRow = {
        title,
        brand,
        category,
        subcategory: String(payload.subcategory || '').trim(),
        price,
        old_price: oldPrice,
        image_url: rawImg,
        rating: Number(payload.rating || 4.8),
        review_count: parseInt(payload.review_count || 150, 10),
        custom_commission_rate: customRate,
        is_active: payload.is_active !== false,
        updated_at: new Date().toISOString()
      };
      if (payload.id) {
        const { data, error } = await supabaseClient
          .from('products')
          .update(dbRow)
          .eq('id', payload.id)
          .select()
          .single();
        if (error) throw new Error(error.message);
        notifyListeners({ type: 'product_saved', productId: data.id });
        return data;
      } else {
        const { data, error } = await supabaseClient.from('products').insert(dbRow).select().single();
        if (error) throw new Error(error.message);
        notifyListeners({ type: 'product_saved', productId: data.id });
        return data;
      }
    }

    const state = loadLocalState();
    const nowIso = new Date().toISOString();
    if (payload.id) {
      const existing = state.products.find((p) => p.id === payload.id);
      if (!existing) throw new Error('Ürün bulunamadı.');
      existing.title = title;
      existing.brand = brand;
      existing.category = category;
      existing.subcategory = String(payload.subcategory || '').trim();
      existing.price = price;
      existing.old_price = oldPrice;
      existing.custom_commission_rate = customRate;
      existing.rating = Number(payload.rating || existing.rating || 4.8);
      existing.review_count = parseInt(payload.review_count || existing.review_count || 120, 10);
      existing.is_active = payload.is_active !== false;
      existing.image_url = rawImg || generateProductArtwork(existing);
      existing.updated_at = nowIso;
      saveLocalState(state, { action: 'product_updated', productId: existing.id });
      return existing;
    } else {
      const catColor = (CATEGORIES.find((c) => c.id === category) || {}).color || '#FF6000';
      const created = {
        id: uid('p'),
        sku: 'HB-' + Math.floor(1000 + Math.random() * 9000),
        title,
        brand,
        category,
        subcategory: String(payload.subcategory || '').trim(),
        price,
        old_price: oldPrice,
        rating: Number(payload.rating || 4.8),
        review_count: parseInt(payload.review_count || 125, 10),
        custom_commission_rate: customRate,
        artType: 'appliance',
        artColor1: catColor,
        artColor2: '#FFB07A',
        image_url: rawImg,
        is_active: payload.is_active !== false,
        created_at: nowIso,
        updated_at: nowIso
      };
      if (!created.image_url) {
        created.image_url = generateProductArtwork(created);
      }
      state.products.unshift(created);
      saveLocalState(state, { action: 'product_created', productId: created.id });
      return created;
    }
  }

  async function adminToggleProduct(productId) {
    if (supabaseClient) {
      const products = await getProducts(true);
      const target = products.find((p) => p.id === productId);
      if (!target) throw new Error('Ürün bulunamadı.');
      const { data, error } = await supabaseClient
        .from('products')
        .update({ is_active: !target.is_active, updated_at: new Date().toISOString() })
        .eq('id', productId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      notifyListeners({ type: 'product_toggled', productId });
      return data;
    }

    const state = loadLocalState();
    const product = state.products.find((p) => p.id === productId);
    if (!product) throw new Error('Ürün bulunamadı.');
    product.is_active = !product.is_active;
    product.updated_at = new Date().toISOString();
    saveLocalState(state, { action: 'product_toggled', productId });
    return product;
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
    generateProductArtwork,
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
    getTodayStatsForUser,
    getAdminKPIs,
    loginMember,
    getCurrentMember,
    logoutMember,
    loginAdmin,
    getCurrentAdmin,
    logoutAdmin,
    executeCommissionOrder,
    adminAdjustBalance,
    adminCreateMember,
    adminUpdateMember,
    adminAssignProduct,
    adminRemoveAssignment,
    adminSaveProduct,
    adminToggleProduct,
    resetDemoData
  };
})(window);
