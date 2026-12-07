from decimal import Decimal
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.security import hash_password, verify_password
from app.models import Admin, MakeupAppointment, MakeupService, Product, SiteSetting

DEFAULT_HERO_IMAGE_URL = "https://images.unsplash.com/photo-1617038260897-41a1f14a8ca0?auto=format&fit=crop&w=1920&q=85"
WEAK_ADMIN_PASSWORDS = {
    "BeGlowing2026!",
    "TroqueEssaSenha123!",
    "123456",
    "12345678",
    "admin",
    "password",
}


INITIAL_PRODUCTS = [
    {
        "name": "Anel Solitário Maior",
        "slug": "anel-solitario-maior",
        "category": "aneis",
        "material_details": "Semijoia banhada a ouro 18k com zircônia solitária central, acabamento hipoalergênico níquel free.",
        "warranty_info": "Garantia de 3 meses no banho",
        "price": Decimal("59.90"),
        "installments_count": 3,
        "stock_quantity": 8,
        "image_url": "/assets/images/products/anel-solitario-maior.jpg",
        "hover_image_url": None,
        "is_featured": True,
        "cross_sell_makeup": False,
        "is_active": True,
    },
    {
        "name": "Brinco Orgânico Prata",
        "slug": "brinco-organico-prata",
        "category": "brincos",
        "material_details": "Semijoia banhada a prata, 50 milésimos + verniz alemão, níquel free.",
        "warranty_info": "Garantia de 3 meses",
        "price": Decimal("39.90"),
        "installments_count": 3,
        "stock_quantity": 10,
        "image_url": "/assets/images/products/brinco-organico-prata.jpg",
        "hover_image_url": None,
        "is_featured": True,
        "cross_sell_makeup": True,
        "is_active": True,
    },
    {
        "name": "Aliança Legítima Prata 925",
        "slug": "alianca-legitima-prata-925",
        "category": "aliancas",
        "material_details": "Prata 925 legítima com acabamento polido e conforto anatômico.",
        "warranty_info": "Garantia permanente na autenticidade da prata 925",
        "price": Decimal("149.90"),
        "installments_count": 3,
        "stock_quantity": 5,
        "image_url": "/assets/images/products/alianca-legitima-prata-925.jpg",
        "hover_image_url": None,
        "is_featured": True,
        "cross_sell_makeup": False,
        "is_active": True,
    },
    {
        "name": "Colar Ponto de Luz 18k",
        "slug": "colar-ponto-de-luz-18k",
        "category": "colares",
        "material_details": "Semijoia banhada a ouro 18k com pingente ponto de luz em zircônia cristal, níquel free.",
        "warranty_info": "Garantia de 3 meses no banho",
        "price": Decimal("69.90"),
        "installments_count": 3,
        "stock_quantity": 6,
        "image_url": "/assets/images/products/colar-ponto-de-luz-18k.jpg",
        "hover_image_url": None,
        "is_featured": True,
        "cross_sell_makeup": True,
        "is_active": True,
    },
]

INITIAL_MAKEUP_SERVICES = [
    {
        "name": "Make Express",
        "occasion_tag": "social",
        "description": (
            "Pele leve com poucos produtos, base fluida, correção pontual, pouco contorno, blush e iluminação. "
            "Nos olhos, tom nude ou rosado e cintilante opcional (cílios apenas no cantinho ou sem) e batom ou gloss nude/rosado. "
            "Ideal para eventos informais de dia, encontros, reuniões e gravação de conteúdos. "
            "Não inclui: delineado gatinho/esfumado, lápis na linha d'água, contorno labial, correção de olheiras, camuflagem de espinhas, cílios inteiros, esfumados trabalhados e batom vermelho. "
            "Combo com Babyliss ou finalização com chapinha: R$ 140,00 (Obs: vir com o cabelo limpo e seco)."
        ),
        "includes_lashes": False,
        "duration_minutes": 40,
        "price": Decimal("100.00"),
        "image_url": "/assets/images/makeup/make-express.jpg",
        "is_active": True,
    },
    {
        "name": "Maquiagem Social",
        "occasion_tag": "social",
        "description": (
            "Produção voltada totalmente ao seu gosto pessoal e referências, podendo ser leve ou com mais cobertura, "
            "sempre mantendo a naturalidade e resistência a atrito, água, lágrima e suor. "
            "Perfeita para madrinhas, convidadas de casamento, festas à noite e de dia, formaturas, shows, fotos profissionais, aniversários e eventos corporativos "
            "(inclui opções adicionais não contempladas na Make Express). "
            "Combo com Babyliss ou finalização com chapinha: R$ 170,00 (Obs: vir com o cabelo limpo e seco)."
        ),
        "includes_lashes": True,
        "duration_minutes": 60,
        "price": Decimal("130.00"),
        "image_url": "/assets/images/makeup/maquiagem-social.jpg",
        "is_active": True,
    },
]

LEGACY_SERVICE_NAMES = (
    "Make Glow Express",
    "Make Festa & Formatura",
    "Produção Noiva",
)


def is_weak_admin_password(password: str) -> bool:
    cleaned = (password or "").strip()
    return len(cleaned) < 8 or cleaned in WEAK_ADMIN_PASSWORDS


def seed_initial_data(db: Session) -> None:
    admin_email = settings.initial_admin_email.strip().lower()
    admin_password = settings.initial_admin_password.strip()
    is_production = settings.environment.strip().lower() == "production"
    weak_password = is_weak_admin_password(admin_password)

    existing_admin = db.scalar(
        select(Admin).where(func.lower(Admin.email) == admin_email)
    )
    if existing_admin is None:
        if not (is_production and weak_password):
            db.add(
                Admin(
                    name="Beatriz",
                    email=admin_email,
                    password_hash=hash_password(admin_password),
                    role="owner",
                )
            )
    elif not (is_production and weak_password):
        if not verify_password(admin_password, existing_admin.password_hash):
            existing_admin.password_hash = hash_password(admin_password)

    for product_data in INITIAL_PRODUCTS:
        existing_product = db.scalar(
            select(Product).where(Product.slug == product_data["slug"])
        )
        if existing_product is None:
            db.add(Product(**product_data))

    make_express_existing = db.scalar(
        select(MakeupService).where(MakeupService.name == "Make Express")
    )
    legacy_glow_express = db.scalar(
        select(MakeupService).where(MakeupService.name == "Make Glow Express")
    )
    if make_express_existing is None and legacy_glow_express is not None:
        legacy_glow_express.name = "Make Express"

    db.flush()

    for service_data in INITIAL_MAKEUP_SERVICES:
        existing_service = db.scalar(
            select(MakeupService).where(MakeupService.name == service_data["name"])
        )
        if existing_service is None:
            db.add(MakeupService(**service_data))
        else:
            existing_service.occasion_tag = service_data["occasion_tag"]
            existing_service.description = service_data["description"]
            existing_service.includes_lashes = service_data["includes_lashes"]
            existing_service.duration_minutes = service_data["duration_minutes"]
            existing_service.price = service_data["price"]
            existing_service.image_url = service_data["image_url"]
            existing_service.is_active = service_data["is_active"]

    for legacy_name in LEGACY_SERVICE_NAMES:
        legacy_service = db.scalar(
            select(MakeupService).where(MakeupService.name == legacy_name)
        )
        if legacy_service is not None:
            linked_appointments = (
                db.scalar(
                    select(func.count(MakeupAppointment.id)).where(
                        MakeupAppointment.service_id == legacy_service.id
                    )
                )
                or 0
            )
            if linked_appointments == 0:
                db.delete(legacy_service)
            else:
                legacy_service.is_active = False

    existing_settings = db.scalar(select(SiteSetting))
    if existing_settings is None:
        db.add(SiteSetting(hero_image_url=DEFAULT_HERO_IMAGE_URL))

    db.commit()
