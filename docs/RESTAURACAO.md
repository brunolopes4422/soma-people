# Backup e restauração — Soma People

## Como funciona
Todo dia às 02:30 (Brasília) o GitHub Actions roda `scripts/backup-supabase.sh`, que:
1. exporta o schema `public` (estrutura + dados de todas as tabelas do sistema);
2. exporta os dados de `auth` (usuários/logins) e os metadados do `storage`;
3. valida o resultado, compacta e **criptografa** (AES-256) com a senha `BACKUP_PASSPHRASE`;
4. guarda como artefato do GitHub por 30 dias (aba **Actions** → execução → *Artifacts*) e, se configurado,
   copia também para um storage externo (R2/B2) por 90 dias.

Se o backup falhar, o GitHub manda e-mail de falha. Olhe a aba **Actions** de vez em quando.

## Configuração (uma vez)
Repositório → Settings → Secrets and variables → Actions → New repository secret:
| Secret | Valor |
|---|---|
| `SUPABASE_DB_URL` | Supabase → botão **Connect** → *Session pooler* (porta **5432**, IPv4) — a string completa, com a senha do banco. Não use *Transaction pooler* (6543) nem a conexão direta (o GitHub só tem IPv4). |
| `BACKUP_PASSPHRASE` | uma senha longa (30+ caracteres) que você inventa. **Guarde também fora do computador** (gerenciador de senhas + papel no cofre). Sem ela o backup não abre. |
| `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_KEY_ID`, `BACKUP_S3_SECRET` | opcionais: segundo destino (Cloudflare R2 ou Backblaze B2). |

Depois: aba **Actions** → *Backup Supabase (diário)* → **Run workflow** para testar na hora.

## Restaurar (se o Supabase sumir, for bloqueado ou o banco for corrompido)
Use o **Git Bash** (vem com o Git para Windows) ou WSL. Precisa de `psql`/`pg_restore` do PostgreSQL (mesma versão ou mais nova que a do Supabase).

1. **Baixar** o arquivo `soma-backup-AAAA-MM-DD_HHMM.tar.gz.enc` (e o `.sha256`) em Actions → Artifacts (ou do storage externo).
2. **Criar um projeto Supabase novo** (vazio). Em Connect, copie a string do *Session pooler* → `NOVO_URL`.
3. **Conferir e abrir o arquivo:**
   ```bash
   sha256sum -c soma-backup-*.sha256
   mkdir restaurar && openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in soma-backup-*.tar.gz.enc | tar -xz -C restaurar
   ```
   (pede a `BACKUP_PASSPHRASE`)
4. **Restaurar as tabelas e funções do sistema** (o schema `public` já existe no projeto novo, por isso o filtro):
   ```bash
   cd restaurar
   pg_restore --list public.dump | grep -v -E "SCHEMA - public|COMMENT - SCHEMA public" > filtro.lst
   pg_restore --no-owner --no-privileges -L filtro.lst -d "NOVO_URL" public.dump
   ```
5. **Restaurar usuários/logins e metadados do storage:**
   ```bash
   psql "NOVO_URL" -v ON_ERROR_STOP=1 -f auth_storage_data.sql
   ```
6. **Conferir:** compare com `contagens.txt` (linhas por tabela no dia do backup):
   ```bash
   psql "NOVO_URL" -Atc "select count(*) from colaboradores"
   psql "NOVO_URL" -Atc "select count(*) from auth.users"
   ```
7. **Religar o sistema:**
   - Edge Function `ia-proxy`: criar de novo com o código de `supabase/functions/ia-proxy/index.ts` e o secret `OPENROUTER_API_KEY`;
   - Vercel: trocar `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` pelos do projeto novo e fazer Redeploy;
   - Supabase → Authentication → URL Configuration: colocar o domínio do sistema (Site URL e Redirect URLs, incluindo `/redefinir-senha`) e reconfigurar o SMTP, se houver.

## O que o backup NÃO guarda (cuide à parte)
- **Arquivos do Storage** (fotos, documentos, atestados): o backup só tem os metadados. Se você usa buckets, avise para incluirmos uma cópia dos arquivos.
- **Secrets das Edge Functions** (`OPENROUTER_API_KEY`) e variáveis da Vercel: guarde em um gerenciador de senhas.
- **Configurações do painel Supabase** (Auth, SMTP, templates de e-mail, extensões habilitadas): anote ou tire prints.
- **Código**: está no GitHub (repositório `soma-people`). As migrações SQL devem ficar na pasta `sql/` do repositório.

## Teste de restauração
Backup que nunca foi restaurado não é garantia. Faça o roteiro acima **uma vez agora** e depois a cada 3 meses, em um projeto Supabase de teste (o plano Free permite 2 projetos). Apague o projeto de teste depois — ele contém dados pessoais.

## Segurança do backup
Contém dados pessoais de colaboradores e candidatos (LGPD). O arquivo é criptografado, mas: mantenha o repositório **privado**, limite quem acessa a aba Actions/Settings, e troque a `BACKUP_PASSPHRASE` e a senha do banco se suspeitar de vazamento.