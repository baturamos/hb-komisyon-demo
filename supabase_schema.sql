-- ============================================================================
-- HB Komisyon Platformu - Supabase / PostgreSQL Veritabanı Şeması & Atomik RPC
-- ============================================================================
-- Özellikler:
-- 1. Kargo / teslimat / sanal POS yok: Anında Ana Para İadesi + Doğrudan Komisyon
-- 2. Hibrit Ürün Erişim Modu (hybrid | balance_range | assigned_only)
-- 3. Atomik RPC fonksiyonları: admin_adjust_balance, execute_commission_order
-- 4. Supabase Realtime canlı senkronizasyon yayını
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. KULLANICILAR (Üyeler & Adminler)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    full_name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
    balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
    total_commission NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    commission_rate NUMERIC(5, 2) NOT NULL DEFAULT 5.00 CHECK (commission_rate >= 0 AND commission_rate <= 100),
    daily_limit INTEGER NOT NULL DEFAULT 30 CHECK (daily_limit >= 1),
    product_access_mode TEXT NOT NULL DEFAULT 'hybrid'
        CHECK (product_access_mode IN ('hybrid', 'balance_range', 'assigned_only')),
    min_product_price NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (min_product_price >= 0),
    max_product_price NUMERIC(14, 2) NOT NULL DEFAULT 100000.00 CHECK (max_product_price >= 0),
    vip_level TEXT NOT NULL DEFAULT 'Standart',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. ÜRÜN KATALOĞU
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku TEXT UNIQUE,
    title TEXT NOT NULL,
    brand TEXT NOT NULL,
    category TEXT NOT NULL,
    subcategory TEXT DEFAULT '',
    price NUMERIC(14, 2) NOT NULL CHECK (price > 0),
    old_price NUMERIC(14, 2),
    image_url TEXT DEFAULT '',
    rating NUMERIC(3, 1) NOT NULL DEFAULT 4.7,
    review_count INTEGER NOT NULL DEFAULT 120,
    custom_commission_rate NUMERIC(5, 2),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. ÜYEYE ÖZEL ATANAN ÜRÜNLER
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_assigned_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    custom_commission_rate NUMERIC(5, 2),
    usage_type TEXT NOT NULL DEFAULT 'single' CHECK (usage_type IN ('single', 'unlimited')),
    max_uses INTEGER DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    note TEXT DEFAULT '',
    assigned_by TEXT DEFAULT 'admin',
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_uap_user_active
    ON public.user_assigned_products (user_id, is_active);

-- ----------------------------------------------------------------------------
-- 4. TAMAMLANAN KOMİSYON SİPARİŞLERİ
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_no TEXT NOT NULL UNIQUE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    product_title TEXT NOT NULL,
    product_brand TEXT DEFAULT '',
    product_price NUMERIC(14, 2) NOT NULL,
    refunded_amount NUMERIC(14, 2) NOT NULL,
    commission_rate NUMERIC(5, 2) NOT NULL,
    commission_amount NUMERIC(14, 2) NOT NULL,
    balance_before NUMERIC(14, 2) NOT NULL,
    balance_after NUMERIC(14, 2) NOT NULL,
    is_assigned_order BOOLEAN NOT NULL DEFAULT FALSE,
    assignment_id UUID REFERENCES public.user_assigned_products(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'completed',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_user_created
    ON public.orders (user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. CÜZDAN & KOMİSYON HAREKET LOGLARI
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wallet_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('admin_deposit', 'admin_withdraw', 'principal_refund', 'commission')),
    amount NUMERIC(14, 2) NOT NULL,
    balance_before NUMERIC(14, 2) NOT NULL,
    balance_after NUMERIC(14, 2) NOT NULL,
    note TEXT DEFAULT '',
    created_by TEXT DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_logs_user_created
    ON public.wallet_logs (user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. ATOMİK RPC: ADMİN BAKİYE YÜKLEME / DÜŞME
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_adjust_balance(
    p_user_id UUID,
    p_amount NUMERIC,
    p_operation TEXT DEFAULT 'deposit',
    p_note TEXT DEFAULT '',
    p_admin_username TEXT DEFAULT 'admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user public.users%ROWTYPE;
    v_delta NUMERIC(14, 2);
    v_new_balance NUMERIC(14, 2);
    v_log_type TEXT;
    v_log_id UUID;
BEGIN
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Tutar sıfırdan büyük olmalıdır.';
    END IF;

    SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Üye bulunamadı.';
    END IF;

    IF p_operation = 'deposit' THEN
        v_delta := ROUND(p_amount, 2);
        v_new_balance := v_user.balance + v_delta;
        v_log_type := 'admin_deposit';
    ELSIF p_operation = 'withdraw' THEN
        v_delta := ROUND(p_amount, 2);
        IF v_user.balance < v_delta THEN
            RAISE EXCEPTION 'Üye bakiyesi düşülecek tutardan az.';
        END IF;
        v_new_balance := v_user.balance - v_delta;
        v_log_type := 'admin_withdraw';
    ELSE
        RAISE EXCEPTION 'Geçersiz işlem türü: %', p_operation;
    END IF;

    UPDATE public.users
    SET balance = v_new_balance,
        updated_at = NOW()
    WHERE id = p_user_id;

    INSERT INTO public.wallet_logs (
        user_id, type, amount, balance_before, balance_after, note, created_by
    ) VALUES (
        p_user_id,
        v_log_type,
        CASE WHEN v_log_type = 'admin_withdraw' THEN -v_delta ELSE v_delta END,
        v_user.balance,
        v_new_balance,
        COALESCE(NULLIF(TRIM(p_note), ''),
            CASE WHEN v_log_type = 'admin_deposit' THEN 'Admin bakiye yükleme' ELSE 'Admin bakiye düşümü' END),
        COALESCE(p_admin_username, 'admin')
    )
    RETURNING id INTO v_log_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'user_id', p_user_id,
        'balance_before', v_user.balance,
        'balance_after', v_new_balance,
        'amount', v_delta,
        'log_id', v_log_id,
        'type', v_log_type
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. ATOMİK RPC: ANINDA ANA PARA İADESİ + DOĞRUDAN KOMİSYON SİPARİŞİ
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.execute_commission_order(
    p_user_id UUID,
    p_product_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_user public.users%ROWTYPE;
    v_product public.products%ROWTYPE;
    v_assignment public.user_assigned_products%ROWTYPE;
    v_has_assignment BOOLEAN := FALSE;
    v_today_orders INTEGER := 0;
    v_effective_rate NUMERIC(5, 2);
    v_commission NUMERIC(14, 2);
    v_balance_before NUMERIC(14, 2);
    v_balance_after NUMERIC(14, 2);
    v_order_no TEXT;
    v_order_id UUID;
BEGIN
    SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
    IF NOT FOUND OR NOT v_user.is_active THEN
        RAISE EXCEPTION 'Üye hesabı aktif değil veya bulunamadı.';
    END IF;

    SELECT * INTO v_product FROM public.products WHERE id = p_product_id;
    IF NOT FOUND OR NOT v_product.is_active THEN
        RAISE EXCEPTION 'Ürün satışa açık değil veya bulunamadı.';
    END IF;

    -- Günlük işlem limiti kontrolü
    SELECT COUNT(*) INTO v_today_orders
    FROM public.orders
    WHERE user_id = p_user_id
      AND created_at >= date_trunc('day', NOW());

    IF v_today_orders >= v_user.daily_limit THEN
        RAISE EXCEPTION 'Günlük işlem limitine (% / %) ulaşıldı.', v_today_orders, v_user.daily_limit;
    END IF;

    -- Aktif özel atama kontrolü
    SELECT * INTO v_assignment
    FROM public.user_assigned_products
    WHERE user_id = p_user_id
      AND product_id = p_product_id
      AND is_active = TRUE
      AND (usage_type = 'unlimited' OR used_count < COALESCE(max_uses, 1))
    ORDER BY assigned_at DESC
    LIMIT 1
    FOR UPDATE;

    v_has_assignment := FOUND;

    -- Bakiye yeterliliği kontrolü
    IF v_user.balance < v_product.price THEN
        RAISE EXCEPTION 'Bakiye yetersiz. Eksik tutar: % TL', (v_product.price - v_user.balance);
    END IF;

    -- Hibrit erişim modu doğrulaması
    IF NOT v_has_assignment THEN
        IF v_user.product_access_mode = 'assigned_only' THEN
            RAISE EXCEPTION 'Erişim kapalı: Hesabınız yalnızca admin atamalı ürünlere açıktır.';
        END IF;

        IF v_product.price < v_user.min_product_price
           OR v_product.price > LEAST(v_user.balance, v_user.max_product_price) THEN
            RAISE EXCEPTION 'Erişim kapalı: Ürün fiyat aralığınız dışında.';
        END IF;
    END IF;

    -- Komisyon oranı önceliği: Özel Atama > Ürün Özel Oranı > Üye Varsayılan Oranı
    v_effective_rate := COALESCE(
        CASE WHEN v_has_assignment THEN v_assignment.custom_commission_rate ELSE NULL END,
        v_product.custom_commission_rate,
        v_user.commission_rate
    );

    v_commission := ROUND((v_product.price * v_effective_rate) / 100.0, 2);
    v_balance_before := v_user.balance;
    -- Ana tutar anında iade edilmiş kabul edilip komisyon doğrudan ana bakiyeye eklenir
    v_balance_after := v_balance_before + v_commission;
    v_order_no := 'HBK-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || UPPER(SUBSTRING(gen_random_uuid()::TEXT, 1, 6));

    UPDATE public.users
    SET balance = v_balance_after,
        total_commission = total_commission + v_commission,
        updated_at = NOW()
    WHERE id = p_user_id;

    -- Özel atama kullanım sayacını güncelle
    IF v_has_assignment THEN
        UPDATE public.user_assigned_products
        SET used_count = used_count + 1,
            is_active = CASE
                WHEN usage_type = 'single' AND (used_count + 1) >= COALESCE(max_uses, 1) THEN FALSE
                ELSE TRUE
            END
        WHERE id = v_assignment.id;
    END IF;

    INSERT INTO public.orders (
        order_no, user_id, product_id, product_title, product_brand,
        product_price, refunded_amount, commission_rate, commission_amount,
        balance_before, balance_after, is_assigned_order, assignment_id, status
    ) VALUES (
        v_order_no, p_user_id, p_product_id, v_product.title, v_product.brand,
        v_product.price, v_product.price, v_effective_rate, v_commission,
        v_balance_before, v_balance_after, v_has_assignment,
        CASE WHEN v_has_assignment THEN v_assignment.id ELSE NULL END,
        'completed'
    )
    RETURNING id INTO v_order_id;

    -- 1. Log: Ana Tutar Anında İade Kaydı
    INSERT INTO public.wallet_logs (
        user_id, order_id, type, amount, balance_before, balance_after, note, created_by
    ) VALUES (
        p_user_id, v_order_id, 'principal_refund', v_product.price,
        v_balance_before, v_balance_before,
        v_order_no || ' · ' || v_product.title || ' ana tutarı anında iade edildi',
        'system'
    );

    -- 2. Log: Komisyon Kazancı Kaydı
    INSERT INTO public.wallet_logs (
        user_id, order_id, type, amount, balance_before, balance_after, note, created_by
    ) VALUES (
        p_user_id, v_order_id, 'commission', v_commission,
        v_balance_before, v_balance_after,
        v_order_no || ' · %' || v_effective_rate || ' komisyon kazancı bakiyeye eklendi',
        'system'
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'order_id', v_order_id,
        'order_no', v_order_no,
        'product_title', v_product.title,
        'product_price', v_product.price,
        'refunded_amount', v_product.price,
        'commission_rate', v_effective_rate,
        'commission_amount', v_commission,
        'balance_before', v_balance_before,
        'balance_after', v_balance_after,
        'is_assigned_order', v_has_assignment,
        'today_orders', v_today_orders + 1,
        'daily_limit', v_user.daily_limit
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. REALTIME YAYINI (Admin değişikliği vitrine anında yansır)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.users;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_assigned_products;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.wallet_logs;
EXCEPTION WHEN OTHERS THEN
    NULL;
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. HAZIR DEMO HESAPLARI
-- ----------------------------------------------------------------------------
INSERT INTO public.users (
    username, password, full_name, phone, role, balance, total_commission,
    commission_rate, daily_limit, product_access_mode, min_product_price, max_product_price, vip_level
) VALUES
    ('admin', '123456', 'Sistem Yöneticisi', '0500 000 00 01', 'admin', 0.00, 0.00, 0.00, 999, 'hybrid', 0, 1000000, 'Admin'),
    ('uye1', '123456', 'Ahmet Yılmaz', '0532 412 88 10', 'member', 2500.00, 0.00, 5.00, 30, 'hybrid', 0, 100000, 'Gold'),
    ('uye2', '123456', 'Selin Kaya', '0544 785 22 94', 'member', 12000.00, 0.00, 7.00, 30, 'assigned_only', 0, 100000, 'VIP Platinum')
ON CONFLICT (username) DO NOTHING;
