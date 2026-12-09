-- =============================================================================
-- MÂY BEAUTY — LƯỢC ĐỒ CƠ SỞ DỮ LIỆU QUAN HỆ CHUẨN (SQL SERVER 2022)
-- Gồm 29 bảng chuẩn hóa 3NF, đầy đủ Primary Key (PK), Foreign Key (FK),
-- Unique Constraint (UQ), Check Constraint (CK) và Index hỗ trợ SSMS Diagram.
-- =============================================================================

IF DB_ID(N'may_beauty') IS NULL
BEGIN
    CREATE DATABASE [may_beauty];
END
GO

USE [may_beauty];
GO

-- =============================================================================
-- NHÓM 1: TÀI KHOẢN, PHIÊN ĐĂNG NHẬP, GIỚI HẠN TẦN SUẤT & NHẬT KÝ HỆ THỐNG
-- =============================================================================

IF OBJECT_ID(N'dbo.accounts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.accounts (
        _id           VARCHAR(64)   NOT NULL,
        email         NVARCHAR(254) NOT NULL,
        name          NVARCHAR(100) NOT NULL,
        password_hash NVARCHAR(255) NOT NULL,
        role          VARCHAR(20)   NOT NULL CONSTRAINT DF_accounts_role DEFAULT ('customer'),
        phone         NVARCHAR(30)  NOT NULL CONSTRAINT DF_accounts_phone DEFAULT (N''),
        address       NVARCHAR(500) NOT NULL CONSTRAINT DF_accounts_address DEFAULT (N''),
        birthday      VARCHAR(10)   NOT NULL CONSTRAINT DF_accounts_birthday DEFAULT (''),
        active        BIT           NOT NULL CONSTRAINT DF_accounts_active DEFAULT (1),
        demo          BIT           NOT NULL CONSTRAINT DF_accounts_demo DEFAULT (0),
        created_at    DATETIME2     NOT NULL CONSTRAINT DF_accounts_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_accounts PRIMARY KEY (_id),
        CONSTRAINT UQ_accounts_email UNIQUE (email),
        CONSTRAINT CK_accounts_role CHECK (role IN ('customer', 'staff', 'admin'))
    );
END
GO

IF OBJECT_ID(N'dbo.sessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.sessions (
        _id     VARCHAR(64)  NOT NULL,
        token   VARCHAR(128) NOT NULL,
        csrf    VARCHAR(128) NOT NULL,
        user_id VARCHAR(64)  NULL,
        expires DATETIME2    NOT NULL,
        CONSTRAINT PK_sessions PRIMARY KEY (_id),
        CONSTRAINT UQ_sessions_token UNIQUE (token),
        CONSTRAINT FK_sessions_accounts FOREIGN KEY (user_id) REFERENCES dbo.accounts(_id) ON DELETE CASCADE
    );
    CREATE INDEX IX_sessions_expires ON dbo.sessions(expires);
END
GO

IF OBJECT_ID(N'dbo.rate_limits', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.rate_limits (
        _id     VARCHAR(128) NOT NULL,
        [count] INT          NOT NULL CONSTRAINT DF_rate_limits_count DEFAULT (1),
        expires DATETIME2    NOT NULL,
        CONSTRAINT PK_rate_limits PRIMARY KEY (_id)
    );
    CREATE INDEX IX_rate_limits_expires ON dbo.rate_limits(expires);
END
GO

IF OBJECT_ID(N'dbo.audit', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.audit (
        _id        VARCHAR(64)   NOT NULL,
        actor      VARCHAR(64)   NULL,
        [action]   NVARCHAR(100) NOT NULL,
        target     NVARCHAR(100) NOT NULL,
        created_at DATETIME2     NOT NULL CONSTRAINT DF_audit_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_audit PRIMARY KEY (_id),
        CONSTRAINT FK_audit_accounts FOREIGN KEY (actor) REFERENCES dbo.accounts(_id)
    );
END
GO

-- =============================================================================
-- NHÓM 2: DANH MỤC, THƯƠNG HIỆU, LOẠI DA, SẢN PHẨM, ẢNH, YÊU THÍCH & ĐÁNH GIÁ
-- =============================================================================

IF OBJECT_ID(N'dbo.categories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.categories (
        _id        VARCHAR(64)   NOT NULL,
        name       NVARCHAR(150) NOT NULL,
        sub        NVARCHAR(300) NOT NULL CONSTRAINT DF_categories_sub DEFAULT (N''),
        bg         VARCHAR(20)   NOT NULL CONSTRAINT DF_categories_bg DEFAULT ('#f1ebe2'),
        active     BIT           NOT NULL CONSTRAINT DF_categories_active DEFAULT (1),
        created_at DATETIME2     NOT NULL CONSTRAINT DF_categories_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_categories PRIMARY KEY (_id),
        CONSTRAINT UQ_categories_name UNIQUE (name)
    );
END
GO

IF OBJECT_ID(N'dbo.brands', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.brands (
        _id        VARCHAR(64)   NOT NULL,
        name       NVARCHAR(150) NOT NULL,
        active     BIT           NOT NULL CONSTRAINT DF_brands_active DEFAULT (1),
        created_at DATETIME2     NOT NULL CONSTRAINT DF_brands_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_brands PRIMARY KEY (_id),
        CONSTRAINT UQ_brands_name UNIQUE (name)
    );
END
GO

IF OBJECT_ID(N'dbo.skin_types', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.skin_types (
        _id        VARCHAR(64)   NOT NULL,
        name       NVARCHAR(150) NOT NULL,
        active     BIT           NOT NULL CONSTRAINT DF_skin_types_active DEFAULT (1),
        created_at DATETIME2     NOT NULL CONSTRAINT DF_skin_types_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_skin_types PRIMARY KEY (_id)
    );
END
GO

IF OBJECT_ID(N'dbo.products', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.products (
        _id        VARCHAR(64)   NOT NULL,
        slug       VARCHAR(100)  NOT NULL,
        name       NVARCHAR(250) NOT NULL,
        category   VARCHAR(64)   NOT NULL,
        brand      NVARCHAR(150) NOT NULL,
        skin_type  VARCHAR(64)   NOT NULL CONSTRAINT DF_products_skin DEFAULT ('all'),
        price      BIGINT        NOT NULL CONSTRAINT DF_products_price DEFAULT (0),
        old        BIGINT        NOT NULL CONSTRAINT DF_products_old DEFAULT (0),
        size       NVARCHAR(150) NOT NULL CONSTRAINT DF_products_size DEFAULT (N''),
        [desc]     NVARCHAR(MAX) NOT NULL CONSTRAINT DF_products_desc DEFAULT (N''),
        [use]      NVARCHAR(MAX) NOT NULL CONSTRAINT DF_products_use DEFAULT (N''),
        color      VARCHAR(20)   NOT NULL CONSTRAINT DF_products_color DEFAULT ('#eacbd7'),
        bg         VARCHAR(20)   NOT NULL CONSTRAINT DF_products_bg DEFAULT ('#f5e9e8'),
        [type]     VARCHAR(30)   NOT NULL CONSTRAINT DF_products_type DEFAULT ('bottle'),
        label      NVARCHAR(100) NOT NULL CONSTRAINT DF_products_label DEFAULT (N'BEAUTY'),
        badge      NVARCHAR(100) NOT NULL CONSTRAINT DF_products_badge DEFAULT (N''),
        featured   BIT           NOT NULL CONSTRAINT DF_products_featured DEFAULT (0),
        gift_only  BIT           NOT NULL CONSTRAINT DF_products_gift_only DEFAULT (0),
        sold       INT           NOT NULL CONSTRAINT DF_products_sold DEFAULT (0),
        active     BIT           NOT NULL CONSTRAINT DF_products_active DEFAULT (1),
        demo       BIT           NOT NULL CONSTRAINT DF_products_demo DEFAULT (0),
        created_at DATETIME2     NOT NULL CONSTRAINT DF_products_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_products PRIMARY KEY (_id),
        CONSTRAINT UQ_products_slug UNIQUE (slug),
        CONSTRAINT FK_products_categories FOREIGN KEY (category) REFERENCES dbo.categories(_id),
        CONSTRAINT FK_products_brands FOREIGN KEY (brand) REFERENCES dbo.brands(name) ON UPDATE CASCADE,
        CONSTRAINT FK_products_skin_types FOREIGN KEY (skin_type) REFERENCES dbo.skin_types(_id)
    );
END
GO

IF OBJECT_ID(N'dbo.product_images', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.product_images (
        id         INT IDENTITY(1,1) NOT NULL,
        product_id VARCHAR(64)       NOT NULL,
        url        NVARCHAR(1000)    NOT NULL,
        sort_order INT               NOT NULL CONSTRAINT DF_product_images_sort DEFAULT (0),
        CONSTRAINT PK_product_images PRIMARY KEY (id),
        CONSTRAINT FK_product_images_products FOREIGN KEY (product_id) REFERENCES dbo.products(_id) ON DELETE CASCADE
    );
    CREATE INDEX IX_product_images_product ON dbo.product_images(product_id, sort_order);
END
GO

IF OBJECT_ID(N'dbo.favorites', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.favorites (
        user_id    VARCHAR(64)       NOT NULL,
        product_id VARCHAR(64)       NOT NULL,
        sort_order INT IDENTITY(1,1) NOT NULL,
        created_at DATETIME2         NOT NULL CONSTRAINT DF_favorites_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_favorites PRIMARY KEY (user_id, product_id),
        CONSTRAINT FK_favorites_accounts FOREIGN KEY (user_id) REFERENCES dbo.accounts(_id) ON DELETE CASCADE,
        CONSTRAINT FK_favorites_products FOREIGN KEY (product_id) REFERENCES dbo.products(_id) ON DELETE CASCADE
    );
END
GO

IF OBJECT_ID(N'dbo.reviews', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.reviews (
        _id        VARCHAR(64)    NOT NULL,
        user_id    VARCHAR(64)    NOT NULL,
        product_id VARCHAR(64)    NOT NULL,
        name       NVARCHAR(100)  NOT NULL,
        rating     INT            NOT NULL,
        comment    NVARCHAR(1500) NOT NULL,
        status     VARCHAR(20)    NOT NULL CONSTRAINT DF_reviews_status DEFAULT ('pending'),
        demo       BIT            NOT NULL CONSTRAINT DF_reviews_demo DEFAULT (0),
        created_at DATETIME2      NOT NULL CONSTRAINT DF_reviews_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_reviews PRIMARY KEY (_id),
        CONSTRAINT UQ_reviews_user_product UNIQUE (user_id, product_id),
        CONSTRAINT CK_reviews_rating CHECK (rating BETWEEN 1 AND 5),
        CONSTRAINT CK_reviews_status CHECK (status IN ('pending', 'approved', 'rejected')),
        CONSTRAINT FK_reviews_accounts FOREIGN KEY (user_id) REFERENCES dbo.accounts(_id),
        CONSTRAINT FK_reviews_products FOREIGN KEY (product_id) REFERENCES dbo.products(_id)
    );
END
GO

-- =============================================================================
-- NHÓM 3: NHÀ CUNG CẤP, KHO HÀNG, PHIẾU NHẬP, TỒN KHO LÔ/HẠN DÙNG & LỊCH SỬ KHO
-- =============================================================================

IF OBJECT_ID(N'dbo.suppliers', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.suppliers (
        _id        VARCHAR(64)   NOT NULL,
        name       NVARCHAR(200) NOT NULL,
        phone      NVARCHAR(30)  NOT NULL CONSTRAINT DF_suppliers_phone DEFAULT (N''),
        email      NVARCHAR(254) NOT NULL CONSTRAINT DF_suppliers_email DEFAULT (N''),
        address    NVARCHAR(500) NOT NULL CONSTRAINT DF_suppliers_address DEFAULT (N''),
        active     BIT           NOT NULL CONSTRAINT DF_suppliers_active DEFAULT (1),
        demo       BIT           NOT NULL CONSTRAINT DF_suppliers_demo DEFAULT (0),
        created_at DATETIME2     NOT NULL CONSTRAINT DF_suppliers_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_suppliers PRIMARY KEY (_id)
    );
END
GO

IF OBJECT_ID(N'dbo.warehouses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.warehouses (
        _id        VARCHAR(64)   NOT NULL,
        name       NVARCHAR(200) NOT NULL,
        address    NVARCHAR(500) NOT NULL CONSTRAINT DF_warehouses_address DEFAULT (N''),
        active     BIT           NOT NULL CONSTRAINT DF_warehouses_active DEFAULT (1),
        demo       BIT           NOT NULL CONSTRAINT DF_warehouses_demo DEFAULT (0),
        created_at DATETIME2     NOT NULL CONSTRAINT DF_warehouses_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_warehouses PRIMARY KEY (_id)
    );
END
GO

IF OBJECT_ID(N'dbo.purchases', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.purchases (
        _id           VARCHAR(64)   NOT NULL,
        request_id    VARCHAR(100)  NOT NULL,
        supplier_id   VARCHAR(64)   NOT NULL,
        supplier_name NVARCHAR(200) NOT NULL,
        warehouse_id  VARCHAR(64)   NOT NULL,
        total         BIGINT        NOT NULL CONSTRAINT DF_purchases_total DEFAULT (0),
        actor         VARCHAR(64)   NULL,
        demo          BIT           NOT NULL CONSTRAINT DF_purchases_demo DEFAULT (0),
        created_at    DATETIME2     NOT NULL CONSTRAINT DF_purchases_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_purchases PRIMARY KEY (_id),
        CONSTRAINT UQ_purchases_request UNIQUE (request_id),
        CONSTRAINT FK_purchases_suppliers FOREIGN KEY (supplier_id) REFERENCES dbo.suppliers(_id),
        CONSTRAINT FK_purchases_warehouses FOREIGN KEY (warehouse_id) REFERENCES dbo.warehouses(_id),
        CONSTRAINT FK_purchases_accounts FOREIGN KEY (actor) REFERENCES dbo.accounts(_id)
    );
END
GO

IF OBJECT_ID(N'dbo.purchase_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.purchase_items (
        id          INT IDENTITY(1,1) NOT NULL,
        purchase_id VARCHAR(64)       NOT NULL,
        product_id  VARCHAR(64)       NOT NULL,
        name        NVARCHAR(250)     NOT NULL,
        quantity    INT               NOT NULL,
        cost        BIGINT            NOT NULL,
        expiry      VARCHAR(10)       NOT NULL,
        batch       NVARCHAR(100)     NOT NULL,
        CONSTRAINT PK_purchase_items PRIMARY KEY (id),
        CONSTRAINT FK_purchase_items_purchases FOREIGN KEY (purchase_id) REFERENCES dbo.purchases(_id) ON DELETE CASCADE,
        CONSTRAINT FK_purchase_items_products FOREIGN KEY (product_id) REFERENCES dbo.products(_id)
    );
    CREATE INDEX IX_purchase_items_purchase ON dbo.purchase_items(purchase_id);
END
GO

IF OBJECT_ID(N'dbo.inventory', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.inventory (
        _id          VARCHAR(64)   NOT NULL,
        product_id   VARCHAR(64)   NOT NULL,
        warehouse_id VARCHAR(64)   NOT NULL,
        purchase_id  VARCHAR(64)   NULL,
        name         NVARCHAR(250) NULL,
        quantity     INT           NOT NULL CONSTRAINT DF_inventory_qty DEFAULT (0),
        cost         BIGINT        NOT NULL CONSTRAINT DF_inventory_cost DEFAULT (0),
        expiry       VARCHAR(10)   NOT NULL,
        batch        NVARCHAR(100) NOT NULL,
        demo         BIT           NOT NULL CONSTRAINT DF_inventory_demo DEFAULT (0),
        created_at   DATETIME2     NOT NULL CONSTRAINT DF_inventory_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_inventory PRIMARY KEY (_id),
        CONSTRAINT FK_inventory_products FOREIGN KEY (product_id) REFERENCES dbo.products(_id),
        CONSTRAINT FK_inventory_warehouses FOREIGN KEY (warehouse_id) REFERENCES dbo.warehouses(_id),
        CONSTRAINT FK_inventory_purchases FOREIGN KEY (purchase_id) REFERENCES dbo.purchases(_id)
    );
    CREATE INDEX IX_inventory_product_expiry ON dbo.inventory(product_id, expiry);
END
GO

IF OBJECT_ID(N'dbo.movements', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.movements (
        _id        VARCHAR(64)   NOT NULL,
        product_id VARCHAR(64)   NOT NULL,
        batch_id   VARCHAR(64)   NOT NULL,
        delta      INT           NOT NULL,
        reference  NVARCHAR(550) NOT NULL,
        actor      VARCHAR(64)   NULL,
        created_at DATETIME2     NOT NULL CONSTRAINT DF_movements_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_movements PRIMARY KEY (_id),
        CONSTRAINT FK_movements_products FOREIGN KEY (product_id) REFERENCES dbo.products(_id),
        CONSTRAINT FK_movements_inventory FOREIGN KEY (batch_id) REFERENCES dbo.inventory(_id),
        CONSTRAINT FK_movements_accounts FOREIGN KEY (actor) REFERENCES dbo.accounts(_id)
    );
    CREATE INDEX IX_movements_product_created ON dbo.movements(product_id, created_at DESC);
END
GO

-- =============================================================================
-- NHÓM 4: GIỎ HÀNG, MÃ KHUYẾN MÃI, ĐƠN HÀNG, PHÂN BỔ LÔ FEFO & ĐỔI TRẢ
-- =============================================================================

IF OBJECT_ID(N'dbo.carts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.carts (
        _id        VARCHAR(64) NOT NULL,
        updated_at DATETIME2   NOT NULL CONSTRAINT DF_carts_updated DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_carts PRIMARY KEY (_id),
        CONSTRAINT FK_carts_accounts FOREIGN KEY (_id) REFERENCES dbo.accounts(_id) ON DELETE CASCADE
    );
END
GO

IF OBJECT_ID(N'dbo.cart_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.cart_items (
        id         INT IDENTITY(1,1) NOT NULL,
        user_id    VARCHAR(64)       NOT NULL,
        product_id VARCHAR(64)       NOT NULL,
        qty        INT               NOT NULL,
        sort_order INT               NOT NULL CONSTRAINT DF_cart_items_sort DEFAULT (0),
        CONSTRAINT PK_cart_items PRIMARY KEY (id),
        CONSTRAINT UQ_cart_items_user_product UNIQUE (user_id, product_id),
        CONSTRAINT CK_cart_items_qty CHECK (qty BETWEEN 1 AND 99),
        CONSTRAINT FK_cart_items_carts FOREIGN KEY (user_id) REFERENCES dbo.carts(_id) ON DELETE CASCADE,
        CONSTRAINT FK_cart_items_products FOREIGN KEY (product_id) REFERENCES dbo.products(_id)
    );
END
GO

IF OBJECT_ID(N'dbo.promotions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.promotions (
        _id        VARCHAR(64)   NOT NULL,
        code       VARCHAR(40)   NOT NULL,
        name       NVARCHAR(200) NOT NULL,
        [percent]  INT           NOT NULL,
        cap        BIGINT        NOT NULL CONSTRAINT DF_promotions_cap DEFAULT (0),
        minimum    BIGINT        NOT NULL CONSTRAINT DF_promotions_min DEFAULT (0),
        [limit]    INT           NOT NULL CONSTRAINT DF_promotions_limit DEFAULT (1),
        used       INT           NOT NULL CONSTRAINT DF_promotions_used DEFAULT (0),
        [start]    VARCHAR(10)   NOT NULL,
        [end]      VARCHAR(10)   NOT NULL,
        active     BIT           NOT NULL CONSTRAINT DF_promotions_active DEFAULT (1),
        demo       BIT           NOT NULL CONSTRAINT DF_promotions_demo DEFAULT (0),
        created_at DATETIME2     NOT NULL CONSTRAINT DF_promotions_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_promotions PRIMARY KEY (_id),
        CONSTRAINT UQ_promotions_code UNIQUE (code),
        CONSTRAINT CK_promotions_percent CHECK ([percent] BETWEEN 0 AND 100)
    );
END
GO

IF OBJECT_ID(N'dbo.orders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.orders (
        _id                  VARCHAR(64)    NOT NULL,
        user_id              VARCHAR(64)    NOT NULL,
        request_id           VARCHAR(100)   NOT NULL,
        customer_name        NVARCHAR(100)  NOT NULL,
        customer_phone       NVARCHAR(30)   NOT NULL,
        customer_address     NVARCHAR(500)  NOT NULL,
        customer_note        NVARCHAR(500)  NOT NULL CONSTRAINT DF_orders_note DEFAULT (N''),
        subtotal             BIGINT         NOT NULL CONSTRAINT DF_orders_subtotal DEFAULT (0),
        discount             BIGINT         NOT NULL CONSTRAINT DF_orders_discount DEFAULT (0),
        shipping             BIGINT         NOT NULL CONSTRAINT DF_orders_shipping DEFAULT (0),
        total                BIGINT         NOT NULL CONSTRAINT DF_orders_total DEFAULT (0),
        cost                 BIGINT         NOT NULL CONSTRAINT DF_orders_cost DEFAULT (0),
        code                 VARCHAR(40)    NOT NULL CONSTRAINT DF_orders_code DEFAULT (''),
        payment_method       VARCHAR(20)    NOT NULL,
        payment_status       VARCHAR(30)    NOT NULL CONSTRAINT DF_orders_pay_status DEFAULT ('unpaid'),
        payment_bank_details NVARCHAR(1000) NOT NULL CONSTRAINT DF_orders_bank DEFAULT (N''),
        payment_reference    NVARCHAR(200)  NULL,
        payment_confirmed_at DATETIME2      NULL,
        payment_confirmed_by VARCHAR(64)    NULL,
        status               VARCHAR(20)    NOT NULL CONSTRAINT DF_orders_status DEFAULT ('pending'),
        delivered_at         DATETIME2      NULL,
        demo                 BIT            NOT NULL CONSTRAINT DF_orders_demo DEFAULT (0),
        created_at           DATETIME2      NOT NULL CONSTRAINT DF_orders_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_orders PRIMARY KEY (_id),
        CONSTRAINT UQ_orders_user_request UNIQUE (user_id, request_id),
        CONSTRAINT FK_orders_accounts FOREIGN KEY (user_id) REFERENCES dbo.accounts(_id),
        CONSTRAINT FK_orders_confirmed_by FOREIGN KEY (payment_confirmed_by) REFERENCES dbo.accounts(_id)
    );
    CREATE INDEX IX_orders_created_status ON dbo.orders(created_at DESC, status);
END
GO

IF OBJECT_ID(N'dbo.order_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.order_items (
        id         INT IDENTITY(1,1) NOT NULL,
        order_id   VARCHAR(64)       NOT NULL,
        product_id VARCHAR(64)       NOT NULL,
        name       NVARCHAR(250)     NOT NULL,
        quantity   INT               NOT NULL,
        price      BIGINT            NOT NULL CONSTRAINT DF_order_items_price DEFAULT (0),
        gift       BIT               NOT NULL CONSTRAINT DF_order_items_gift DEFAULT (0),
        CONSTRAINT PK_order_items PRIMARY KEY (id),
        CONSTRAINT FK_order_items_orders FOREIGN KEY (order_id) REFERENCES dbo.orders(_id) ON DELETE CASCADE,
        CONSTRAINT FK_order_items_products FOREIGN KEY (product_id) REFERENCES dbo.products(_id)
    );
    CREATE INDEX IX_order_items_order ON dbo.order_items(order_id);
END
GO

IF OBJECT_ID(N'dbo.order_allocations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.order_allocations (
        id            INT IDENTITY(1,1) NOT NULL,
        order_item_id INT               NOT NULL,
        batch_id      VARCHAR(64)       NOT NULL,
        quantity      INT               NOT NULL,
        cost          BIGINT            NOT NULL CONSTRAINT DF_order_allocations_cost DEFAULT (0),
        CONSTRAINT PK_order_allocations PRIMARY KEY (id),
        CONSTRAINT FK_order_allocations_items FOREIGN KEY (order_item_id) REFERENCES dbo.order_items(id) ON DELETE CASCADE,
        CONSTRAINT FK_order_allocations_inventory FOREIGN KEY (batch_id) REFERENCES dbo.inventory(_id)
    );
    CREATE INDEX IX_order_allocations_item ON dbo.order_allocations(order_item_id);
END
GO

IF OBJECT_ID(N'dbo.order_history', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.order_history (
        id       INT IDENTITY(1,1) NOT NULL,
        order_id VARCHAR(64)       NOT NULL,
        status   VARCHAR(20)       NOT NULL,
        [at]     DATETIME2         NOT NULL CONSTRAINT DF_order_history_at DEFAULT (SYSUTCDATETIME()),
        actor    VARCHAR(64)       NULL,
        CONSTRAINT PK_order_history PRIMARY KEY (id),
        CONSTRAINT FK_order_history_orders FOREIGN KEY (order_id) REFERENCES dbo.orders(_id) ON DELETE CASCADE,
        CONSTRAINT FK_order_history_accounts FOREIGN KEY (actor) REFERENCES dbo.accounts(_id)
    );
    CREATE INDEX IX_order_history_order ON dbo.order_history(order_id, id);
END
GO

IF OBJECT_ID(N'dbo.redemptions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.redemptions (
        _id        VARCHAR(64) NOT NULL,
        user_id    VARCHAR(64) NOT NULL,
        [key]      VARCHAR(64) NOT NULL,
        order_id   VARCHAR(64) NOT NULL,
        created_at DATETIME2   NOT NULL CONSTRAINT DF_redemptions_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_redemptions PRIMARY KEY (_id),
        CONSTRAINT UQ_redemptions_user_key UNIQUE (user_id, [key]),
        CONSTRAINT FK_redemptions_accounts FOREIGN KEY (user_id) REFERENCES dbo.accounts(_id),
        CONSTRAINT FK_redemptions_orders FOREIGN KEY (order_id) REFERENCES dbo.orders(_id)
    );
END
GO

IF OBJECT_ID(N'dbo.returns', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.returns (
        _id        VARCHAR(64)    NOT NULL,
        order_id   VARCHAR(64)    NOT NULL,
        user_id    VARCHAR(64)    NOT NULL,
        kind       VARCHAR(20)    NOT NULL,
        reason     NVARCHAR(1500) NOT NULL,
        status     VARCHAR(20)    NOT NULL CONSTRAINT DF_returns_status DEFAULT ('pending'),
        response   NVARCHAR(1500) NOT NULL CONSTRAINT DF_returns_response DEFAULT (N''),
        restocked  BIT            NULL,
        demo       BIT            NOT NULL CONSTRAINT DF_returns_demo DEFAULT (0),
        created_at DATETIME2      NOT NULL CONSTRAINT DF_returns_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_returns PRIMARY KEY (_id),
        CONSTRAINT UQ_returns_order UNIQUE (order_id),
        CONSTRAINT CK_returns_kind CHECK (kind IN ('refund', 'exchange')),
        CONSTRAINT CK_returns_status CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
        CONSTRAINT FK_returns_orders FOREIGN KEY (order_id) REFERENCES dbo.orders(_id),
        CONSTRAINT FK_returns_accounts FOREIGN KEY (user_id) REFERENCES dbo.accounts(_id)
    );
END
GO

IF OBJECT_ID(N'dbo.return_allocations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.return_allocations (
        id            INT IDENTITY(1,1) NOT NULL,
        return_id     VARCHAR(64)       NOT NULL,
        product_id    VARCHAR(64)       NOT NULL,
        name          NVARCHAR(250)     NOT NULL,
        item_quantity INT               NOT NULL,
        price         BIGINT            NOT NULL CONSTRAINT DF_return_alloc_price DEFAULT (0),
        batch_id      VARCHAR(64)       NOT NULL,
        quantity      INT               NOT NULL,
        cost          BIGINT            NOT NULL CONSTRAINT DF_return_alloc_cost DEFAULT (0),
        CONSTRAINT PK_return_allocations PRIMARY KEY (id),
        CONSTRAINT FK_return_allocations_returns FOREIGN KEY (return_id) REFERENCES dbo.returns(_id) ON DELETE CASCADE,
        CONSTRAINT FK_return_allocations_products FOREIGN KEY (product_id) REFERENCES dbo.products(_id),
        CONSTRAINT FK_return_allocations_inventory FOREIGN KEY (batch_id) REFERENCES dbo.inventory(_id)
    );
    CREATE INDEX IX_return_allocations_return ON dbo.return_allocations(return_id);
END
GO

-- =============================================================================
-- NHÓM 5: HỖ TRỢ KHÁCH HÀNG, NỘI DUNG (BANNER/BÀI VIẾT) & CẤU HÌNH CỬA HÀNG
-- =============================================================================

IF OBJECT_ID(N'dbo.support', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.support (
        _id        VARCHAR(64)    NOT NULL,
        user_id    VARCHAR(64)    NULL,
        name       NVARCHAR(100)  NOT NULL,
        email      NVARCHAR(254)  NOT NULL,
        message    NVARCHAR(2500) NOT NULL,
        status     VARCHAR(20)    NOT NULL CONSTRAINT DF_support_status DEFAULT ('open'),
        response   NVARCHAR(2500) NOT NULL CONSTRAINT DF_support_response DEFAULT (N''),
        demo       BIT            NOT NULL CONSTRAINT DF_support_demo DEFAULT (0),
        created_at DATETIME2      NOT NULL CONSTRAINT DF_support_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_support PRIMARY KEY (_id),
        CONSTRAINT CK_support_status CHECK (status IN ('open', 'answered')),
        CONSTRAINT FK_support_accounts FOREIGN KEY (user_id) REFERENCES dbo.accounts(_id)
    );
END
GO

IF OBJECT_ID(N'dbo.content', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.content (
        _id        VARCHAR(64)    NOT NULL,
        name       NVARCHAR(250)  NOT NULL,
        kind       VARCHAR(20)    NOT NULL,
        body       NVARCHAR(MAX)  NOT NULL CONSTRAINT DF_content_body DEFAULT (N''),
        image      NVARCHAR(1000) NOT NULL CONSTRAINT DF_content_image DEFAULT (N''),
        active     BIT            NOT NULL CONSTRAINT DF_content_active DEFAULT (1),
        demo       BIT            NOT NULL CONSTRAINT DF_content_demo DEFAULT (0),
        created_at DATETIME2      NOT NULL CONSTRAINT DF_content_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_content PRIMARY KEY (_id),
        CONSTRAINT CK_content_kind CHECK (kind IN ('banner', 'article'))
    );
END
GO

IF OBJECT_ID(N'dbo.settings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.settings (
        _id              VARCHAR(64)    NOT NULL,
        birthday_percent INT            NULL,
        birthday_cap     BIGINT         NULL,
        gift_threshold   BIGINT         NULL,
        gift_product_id  VARCHAR(64)    NULL,
        gift_enabled     BIT            NULL,
        birthday_enabled BIT            NULL,
        shipping_fee     BIGINT         NULL,
        free_shipping    BIGINT         NULL,
        low_stock        INT            NULL,
        expiry_days      INT            NULL,
        return_days      INT            NULL,
        phone            NVARCHAR(100)  NULL,
        email            NVARCHAR(254)  NULL,
        address          NVARCHAR(500)  NULL,
        bank_details     NVARCHAR(1000) NULL,
        cod_enabled      BIT            NULL,
        bank_enabled     BIT            NULL,
        [version]        INT            NULL,
        created_at       DATETIME2      NULL CONSTRAINT DF_settings_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_settings PRIMARY KEY (_id),
        CONSTRAINT FK_settings_products FOREIGN KEY (gift_product_id) REFERENCES dbo.products(_id)
    );
END
GO
