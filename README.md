# Plano de Visitas

Aplicação web (HTML + JS puro + Supabase) para supervisores registarem visitas a agentes.

## Publicar no GitHub Pages
1. Cria um repositório no GitHub e carrega **todo o conteúdo desta pasta** (incluindo `css/`, `js/`, `sql/` e o ficheiro `.nojekyll`).
2. Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)` → Save.
3. O endereço fica `https://O-TEU-UTILIZADOR.github.io/NOME-DO-REPOSITORIO/`.
4. No Supabase: Authentication → URL Configuration → coloca esse endereço em **Site URL** e em **Redirect URLs**.

## Base de dados (SQL Editor do Supabase), por esta ordem
1. `sql/01_schema.sql`
2. Criar o teu utilizador em Authentication → Users → Add user, e correr `sql/02_primeiro_admin.sql` (com o teu email)
3. Criar os chefes e supervisores em Add user, e correr `sql/03_configurar_utilizadores.sql` (com os emails reais)
4. Opcional: `sql/testes/T1` → `T2` → `T3` → `T4` (testes de segurança com dados fictícios, T4 apaga-os)

Nunca coloques a chave `service_role` no código.
