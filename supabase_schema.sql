-- ============================================================================
-- HB Komisyon Platformu v2 — Ultra-Premium Supabase / PostgreSQL Schema & RPC
-- ============================================================================
-- Preserved Core Business Rules:
-- 1. Zero shipping, zero address, zero card POS: Instant Principal Refund + Direct Commission
-- 2. 3-Mode Hybrid Product Access (hybrid | balance_range | assigned_only)
-- 3. Extended Modules: frozen_balance, withdrawal_requests (withdraw + deposit),
--    site_settings (CMS banners, announcements, VIP rules, maintenance mode),
--    order cancellation / commission clawback, and Supabase Realtime broadcast
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. USERS (Members & Admins)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    full_name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
    balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
    frozen_balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (frozen_balance >= 0),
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

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS frozen_balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00;

-- ----------------------------------------------------------------------------
-- 2. PRODUCTS CATALOG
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
    gallery JSONB DEFAULT '[]'::jsonb,
    badge TEXT DEFAULT '',
    rating NUMERIC(3, 1) NOT NULL DEFAULT 4.8,
    review_count INTEGER NOT NULL DEFAULT 150,
    custom_commission_rate NUMERIC(5, 2),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS gallery JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS badge TEXT DEFAULT '';

-- ----------------------------------------------------------------------------
-- 3. EXCLUSIVE ASSIGNED PRODUCTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_assigned_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    custom_commission_rate NUMERIC(5, 2),
    usage_type TEXT NOT NULL DEFAULT 'single' CHECK (usage_type IN ('single', 'unlimited')),
    max_uses INTEGER DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    priority INTEGER NOT NULL DEFAULT 10,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    note TEXT DEFAULT '',
    assigned_by TEXT DEFAULT 'admin',
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_assigned_products ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 10;

CREATE INDEX IF NOT EXISTS idx_uap_user_active
    ON public.user_assigned_products (user_id, is_active, priority DESC);

-- ----------------------------------------------------------------------------
-- 4. COMMISSION ORDERS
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
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_user_created
    ON public.orders (user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. WALLET & COMMISSION LEDGER LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wallet_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN (
        'admin_deposit', 'admin_withdraw', 'principal_refund', 'commission',
        'freeze', 'unfreeze', 'withdrawal_request', 'withdrawal_approved',
        'withdrawal_rejected', 'deposit_approved', 'order_cancelled'
    )),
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
-- 6. WITHDRAWAL & DEPOSIT REQUESTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_no TEXT NOT NULL UNIQUE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    request_type TEXT NOT NULL DEFAULT 'withdrawal' CHECK (request_type IN ('withdrawal', 'deposit')),
    method TEXT NOT NULL DEFAULT 'IBAN',
    account_info TEXT NOT NULL,
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    note TEXT DEFAULT '',
    admin_note TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wr_user_status
    ON public.withdrawal_requests (user_id, status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. SITE SETTINGS, BANNERS, VIP RULES & MAINTENANCE MODE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    site_name TEXT NOT NULL DEFAULT 'HepsiKomisyon',
    site_tagline TEXT NOT NULL DEFAULT 'Ultra-Premium Kazanç Vitrini',
    announcement TEXT NOT NULL DEFAULT '⚡ Anında Ana Para İadesi · Doğrudan Bakiye Komisyonu · VIP Özel %10''a Varan Kazanç Fırsatı',
    banners JSONB NOT NULL DEFAULT '[]'::jsonb,
    vip_tiers JSONB NOT NULL DEFAULT '[]'::jsonb,
    default_commission_rate NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    default_daily_limit INTEGER NOT NULL DEFAULT 30,
    maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
    maintenance_message TEXT DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.site_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 8. ATOMIC RPC: ADMIN BALANCE ADJUST (deposit | withdraw | freeze | unfreeze)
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
    v_new_frozen NUMERIC(14, 2);
    v_log_type TEXT;
    v_log_amount NUMERIC(14, 2);
    v_log_id UUID;
BEGIN
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Amount must be greater than zero.';
    END IF;

    SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Member not found.';
    END IF;

    v_delta := ROUND(p_amount, 2);
    v_new_balance := v_user.balance;
    v_new_frozen := COALESCE(v_user.frozen_balance, 0);

    IF p_operation = 'deposit' THEN
        v_new_balance := v_user.balance + v_delta;
        v_log_type := 'admin_deposit';
        v_log_amount := v_delta;
    ELSIF p_operation = 'withdraw' THEN
        IF v_user.balance < v_delta THEN
            RAISE EXCEPTION 'Insufficient available balance.';
        END IF;
        v_new_balance := v_user.balance - v_delta;
        v_log_type := 'admin_withdraw';
        v_log_amount := -v_delta;
    ELSIF p_operation = 'freeze' THEN
        IF v_user.balance < v_delta THEN
            RAISE EXCEPTION 'Insufficient available balance to freeze.';
        END IF;
        v_new_balance := v_user.balance - v_delta;
        v_new_frozen := v_new_frozen + v_delta;
        v_log_type := 'freeze';
        v_log_amount := -v_delta;
    ELSIF p_operation = 'unfreeze' THEN
        IF v_new_frozen < v_delta THEN
            RAISE EXCEPTION 'Insufficient frozen balance to unfreeze.';
        END IF;
        v_new_frozen := v_new_frozen - v_delta;
        v_new_balance := v_user.balance + v_delta;
        v_log_type := 'unfreeze';
        v_log_amount := v_delta;
    ELSE
        RAISE EXCEPTION 'Invalid operation: %', p_operation;
    END IF;

    UPDATE public.users
    SET balance = v_new_balance,
        frozen_balance = v_new_frozen,
        updated_at = NOW()
    WHERE id = p_user_id;

    INSERT INTO public.wallet_logs (
        user_id, type, amount, balance_before, balance_after, note, created_by
    ) VALUES (
        p_user_id, v_log_type, v_log_amount, v_user.balance, v_new_balance,
        COALESCE(NULLIF(TRIM(p_note), ''), v_log_type),
        COALESCE(p_admin_username, 'admin')
    )
    RETURNING id INTO v_log_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'user_id', p_user_id,
        'balance_before', v_user.balance,
        'balance_after', v_new_balance,
        'frozen_balance', v_new_frozen,
        'amount', v_delta,
        'log_id', v_log_id,
        'type', v_log_type
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. ATOMIC RPC: INSTANT PRINCIPAL REFUND + DIRECT COMMISSION ORDER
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
        RAISE EXCEPTION 'Member account inactive or not found.';
    END IF;

    SELECT * INTO v_product FROM public.products WHERE id = p_product_id;
    IF NOT FOUND OR NOT v_product.is_active THEN
        RAISE EXCEPTION 'Product unavailable or not found.';
    END IF;

    SELECT COUNT(*) INTO v_today_orders
    FROM public.orders
    WHERE user_id = p_user_id
      AND status = 'completed'
      AND created_at >= date_trunc('day', NOW());

    IF v_today_orders >= v_user.daily_limit THEN
        RAISE EXCEPTION 'Daily order limit reached (% / %).', v_today_orders, v_user.daily_limit;
    END IF;

    SELECT * INTO v_assignment
    FROM public.user_assigned_products
    WHERE user_id = p_user_id
      AND product_id = p_product_id
      AND is_active = TRUE
      AND (usage_type = 'unlimited' OR used_count < COALESCE(max_uses, 1))
    ORDER BY priority DESC, assigned_at DESC
    LIMIT 1
    FOR UPDATE;

    v_has_assignment := FOUND;

    IF v_user.balance < v_product.price THEN
        RAISE EXCEPTION 'Insufficient balance. Missing: %', (v_product.price - v_user.balance);
    END IF;

    IF NOT v_has_assignment THEN
        IF v_user.product_access_mode = 'assigned_only' THEN
            RAISE EXCEPTION 'Access restricted to assigned products only.';
        END IF;

        IF v_product.price < v_user.min_product_price
           OR v_product.price > LEAST(v_user.balance, v_user.max_product_price) THEN
            RAISE EXCEPTION 'Product outside allowed balance/price range.';
        END IF;
    END IF;

    v_effective_rate := COALESCE(
        CASE WHEN v_has_assignment THEN v_assignment.custom_commission_rate ELSE NULL END,
        v_product.custom_commission_rate,
        v_user.commission_rate
    );

    v_commission := ROUND((v_product.price * v_effective_rate) / 100.0, 2);
    v_balance_before := v_user.balance;
    v_balance_after := v_balance_before + v_commission;
    v_order_no := 'HBK-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || UPPER(SUBSTRING(gen_random_uuid()::TEXT, 1, 6));

    UPDATE public.users
    SET balance = v_balance_after,
        total_commission = total_commission + v_commission,
        updated_at = NOW()
    WHERE id = p_user_id;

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

    INSERT INTO public.wallet_logs (
        user_id, order_id, type, amount, balance_before, balance_after, note, created_by
    ) VALUES (
        p_user_id, v_order_id, 'principal_refund', v_product.price,
        v_balance_before, v_balance_before,
        v_order_no || ' · ' || v_product.title || ' principal instantly refunded',
        'system'
    );

    INSERT INTO public.wallet_logs (
        user_id, order_id, type, amount, balance_before, balance_after, note, created_by
    ) VALUES (
        p_user_id, v_order_id, 'commission', v_commission,
        v_balance_before, v_balance_after,
        v_order_no || ' · ' || v_effective_rate || '% commission credited',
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
-- 10. ATOMIC RPC: REVIEW WITHDRAWAL / DEPOSIT REQUEST
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_finance_request(
    p_request_id UUID,
    p_action TEXT,
    p_admin_note TEXT DEFAULT '',
    p_admin_username TEXT DEFAULT 'admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_req public.withdrawal_requests%ROWTYPE;
    v_user public.users%ROWTYPE;
    v_new_balance NUMERIC(14, 2);
    v_new_frozen NUMERIC(14, 2);
BEGIN
    SELECT * INTO v_req FROM public.withdrawal_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND OR v_req.status <> 'pending' THEN
        RAISE EXCEPTION 'Request not found or already processed.';
    END IF;

    SELECT * INTO v_user FROM public.users WHERE id = v_req.user_id FOR UPDATE;
    v_new_balance := v_user.balance;
    v_new_frozen := COALESCE(v_user.frozen_balance, 0);

    IF v_req.request_type = 'withdrawal' THEN
        IF p_action = 'approve' THEN
            v_new_frozen := GREATEST(0, v_new_frozen - v_req.amount);
            UPDATE public.users SET frozen_balance = v_new_frozen, updated_at = NOW() WHERE id = v_user.id;
            INSERT INTO public.wallet_logs (user_id, type, amount, balance_before, balance_after, note, created_by)
            VALUES (v_user.id, 'withdrawal_approved', -v_req.amount, v_user.balance, v_user.balance,
                    v_req.request_no || ' · ' || COALESCE(NULLIF(TRIM(p_admin_note), ''), 'Withdrawal approved'), p_admin_username);
        ELSIF p_action = 'reject' THEN
            v_new_frozen := GREATEST(0, v_new_frozen - v_req.amount);
            v_new_balance := v_user.balance + v_req.amount;
            UPDATE public.users SET balance = v_new_balance, frozen_balance = v_new_frozen, updated_at = NOW() WHERE id = v_user.id;
            INSERT INTO public.wallet_logs (user_id, type, amount, balance_before, balance_after, note, created_by)
            VALUES (v_user.id, 'withdrawal_rejected', v_req.amount, v_user.balance, v_new_balance,
                    v_req.request_no || ' · ' || COALESCE(NULLIF(TRIM(p_admin_note), ''), 'Withdrawal rejected & refunded'), p_admin_username);
        ELSE
            RAISE EXCEPTION 'Invalid action: %', p_action;
        END IF;
    ELSIF v_req.request_type = 'deposit' THEN
        IF p_action = 'approve' THEN
            v_new_balance := v_user.balance + v_req.amount;
            UPDATE public.users SET balance = v_new_balance, updated_at = NOW() WHERE id = v_user.id;
            INSERT INTO public.wallet_logs (user_id, type, amount, balance_before, balance_after, note, created_by)
            VALUES (v_user.id, 'deposit_approved', v_req.amount, v_user.balance, v_new_balance,
                    v_req.request_no || ' · ' || COALESCE(NULLIF(TRIM(p_admin_note), ''), 'Deposit approved'), p_admin_username);
        END IF;
    END IF;

    UPDATE public.withdrawal_requests
    SET status = CASE WHEN p_action = 'approve' THEN 'approved' ELSE 'rejected' END,
        admin_note = COALESCE(p_admin_note, ''),
        reviewed_by = COALESCE(p_admin_username, 'admin'),
        reviewed_at = NOW()
    WHERE id = p_request_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'request_id', p_request_id,
        'status', CASE WHEN p_action = 'approve' THEN 'approved' ELSE 'rejected' END,
        'balance_after', v_new_balance,
        'frozen_balance', v_new_frozen
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.users;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_assigned_products;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.wallet_logs;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.withdrawal_requests;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings;
EXCEPTION WHEN OTHERS THEN
    NULL;
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. DEMO ACCOUNTS
-- ----------------------------------------------------------------------------
INSERT INTO public.users (
    username, password, full_name, phone, role, balance, frozen_balance, total_commission,
    commission_rate, daily_limit, product_access_mode, min_product_price, max_product_price, vip_level
) VALUES
    ('admin', '123456', 'Sistem Yöneticisi', '0500 000 00 01', 'admin', 0.00, 0.00, 0.00, 0.00, 999, 'hybrid', 0, 1000000, 'Admin'),
    ('uye1', '123456', 'Ahmet Yılmaz', '0532 412 88 10', 'member', 2500.00, 0.00, 0.00, 5.00, 30, 'hybrid', 0, 100000, 'Gold'),
    ('uye2', '123456', 'Selin Kaya', '0544 785 22 94', 'member', 12000.00, 0.00, 0.00, 7.00, 30, 'assigned_only', 0, 100000, 'Platinum')
ON CONFLICT (username) DO NOTHING;
