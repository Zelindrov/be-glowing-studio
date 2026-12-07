CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'editor')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    slug VARCHAR(180) NOT NULL UNIQUE,
    category VARCHAR(50) NOT NULL CHECK (category IN ('aneis', 'brincos', 'colares', 'pulseiras', 'aliancas', 'prata-925', 'banhado-18k')),
    material_details TEXT NOT NULL,
    warranty_info VARCHAR(255) NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    installments_count INTEGER NOT NULL DEFAULT 3 CHECK (installments_count >= 1),
    stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    image_url TEXT NOT NULL,
    hover_image_url TEXT,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    cross_sell_makeup BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS makeup_services (
    id INTEGER PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    occasion_tag VARCHAR(30) NOT NULL CHECK (occasion_tag IN ('social', 'formatura', 'noiva', 'editorial')),
    description TEXT NOT NULL,
    includes_lashes BOOLEAN NOT NULL DEFAULT TRUE,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    image_url TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS makeup_appointments (
    id INTEGER PRIMARY KEY,
    service_id INTEGER NOT NULL REFERENCES makeup_services(id) ON DELETE RESTRICT,
    client_name VARCHAR(160) NOT NULL,
    client_whatsapp VARCHAR(30) NOT NULL,
    appointment_date DATE NOT NULL,
    start_time VARCHAR(5) NOT NULL,
    end_time VARCHAR(5) NOT NULL,
    location_type VARCHAR(20) NOT NULL DEFAULT 'studio' CHECK (location_type IN ('studio', 'domicilio')),
    client_address VARCHAR(300),
    notes TEXT,
    interested_product_ids VARCHAR(500) NOT NULL DEFAULT '[]',
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS custom_jewelry_orders (
    id INTEGER PRIMARY KEY,
    client_name VARCHAR(160) NOT NULL,
    client_whatsapp VARCHAR(30) NOT NULL,
    jewelry_type VARCHAR(100) NOT NULL,
    material VARCHAR(30) NOT NULL CHECK (material IN ('prata-925', 'ouro-18k')),
    engraving_or_details TEXT NOT NULL,
    desired_date DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'quoted', 'in_production', 'delivered')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS site_settings (
    id INTEGER PRIMARY KEY,
    hero_image_url TEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_admins_email ON admins (email);
CREATE INDEX IF NOT EXISTS ix_products_slug ON products (slug);
CREATE INDEX IF NOT EXISTS ix_products_category ON products (category);
CREATE INDEX IF NOT EXISTS ix_makeup_services_occasion_tag ON makeup_services (occasion_tag);
CREATE INDEX IF NOT EXISTS ix_makeup_appointments_service_id ON makeup_appointments (service_id);
CREATE INDEX IF NOT EXISTS ix_makeup_appointments_date ON makeup_appointments (appointment_date);
CREATE INDEX IF NOT EXISTS ix_makeup_appointments_status ON makeup_appointments (status);
CREATE INDEX IF NOT EXISTS ix_custom_jewelry_orders_status ON custom_jewelry_orders (status);
