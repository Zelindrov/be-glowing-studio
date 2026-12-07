# Be Glowing Joias & Glam Beauty Studio

Plataforma full-stack para o e-commerce de semijoias e prata 925 **Be Glowing** integrado ao estúdio de maquiagem **Glam Beauty Studio** (por Beatriz Junqueira), com agendamento inteligente, venda cruzada de joias, pedidos sob encomenda e painel administrativo completo.

## Funcionalidades Principais

- **Vitrine de Joias (Be Glowing):** catálogo responsivo com filtros por categoria, busca em tempo real, visualização em `4:5`, modal de detalhes técnicos, sacola lateral persistida e finalização direta via WhatsApp.
- **Peças Sob Encomenda & Alianças:** formulário para solicitação de peças personalizadas em Prata 925 ou Ouro 18k com mensagem formatada para WhatsApp.
- **Studio de Maquiagem & Agendamento (Glam Beauty Studio):** consulta automática de horários disponíveis (`08:00` às `20:00` em intervalos de 30 minutos), atendimento no studio ou a domicílio com aviso de taxa de deslocamento e seleção de joias em cross-sell (*Complete sua produção*).
- **Painel Administrativo (`admin.html`):** autenticação JWT, dashboard com indicadores e alerta de estoque baixo, gestão de agenda (status e exclusão individual/em lote com confirmação em duas etapas), CRUD de joias e serviços de maquiagem, upload direto de imagens e PDFs (convertidos em Data URL WebP no banco de dados) e personalização da capa da loja.

## Estrutura do Projeto

- `backend/` — API FastAPI, SQLAlchemy 2.0, autenticação Argon2 + JWT, upload com Pillow/PyMuPDF e seed inicial.
- `frontend/` — Interface estática em HTML, Tailwind CSS (CDN), JavaScript modular e painel administrativo.
- `database/schema.sql` — Espelho SQL das tabelas relacionais.

## Como Rodar Localmente

### 1. Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Confira ou ajuste as variáveis em `backend/.env` (usando `backend/.env.example` como referência) e inicie a API:

```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

A API estará disponível em `http://127.0.0.1:8000` (healthchecks em `/health` e `/ping`).

### 2. Frontend

Sirva a pasta `frontend/` com um servidor estático local (por exemplo, Live Server na porta `5500` ou Python):

```powershell
cd frontend
python -m http.server 5500
```

Acesse `http://127.0.0.1:5500/index.html` para a vitrine pública e `http://127.0.0.1:5500/admin.html` para o painel administrativo.

## Deploy em Produção

- **Banco de Dados:** Neon PostgreSQL (`DATABASE_URL` normalizada automaticamente para `postgresql+psycopg://`).
- **Backend (Render):** configure `ENVIRONMENT="production"`, `DATABASE_URL`, `SECRET_KEY`, `FRONTEND_ORIGINS`, `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD`. Em produção, `/docs` e `/redoc` são desativados automaticamente e a API aplica cabeçalhos de segurança e limite de tentativas no login.
- **Frontend (Vercel):** atualize `PRODUCTION_API_URL` em `frontend/js/api.js` com a URL pública do backend no Render antes do deploy.
