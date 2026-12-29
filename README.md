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
4. `sql/04_correccao_importacao.sql` (só se já tinhas corrido uma versão antiga do 01: corrige a importação do chefe)
5. `sql/05_fotos.sql` (fotos das visitas: coluna, bucket privado e políticas)
6. Opcional: `sql/testes/T1` → `T2` → `T3` → `T4` (testes de segurança com dados fictícios, T4 apaga-os)

Nunca coloques a chave `service_role` no código.

## Ecrãs
- **Supervisor:** Agentes (os meus), detalhe do agente, registar/editar visita.
- **Chefe / Admin:** Painel (visitas planeadas vs feitas, atraso, abaixo da meta, histórico de qualquer agente), Atribuir (individual e em lote), Importar (CSV/XLSX semanal).
