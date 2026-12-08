# Guia de Implantação — KANTO

O KANTO é empacotado como um **único arquivo JAR executável** contendo o backend Spring Boot, o frontend React compilado, as migrations Flyway e o servidor WebSocket. O banco de dados oficial de produção é o **Supabase PostgreSQL** (com suporte a H2 em memória para testes rápidos locais).

---

## Pré-requisitos comuns

1. **Java 21+** instalado (`java -version`).
2. **YouTube Data API v3 Key**:
   - Crie um projeto no Google Cloud Console, ative a **YouTube Data API v3** e gere uma API Key.
   - Configure em `YOUTUBE_API_KEY`.
3. **Banco Supabase PostgreSQL** (opcional em testes locais com H2):
   - No painel do Supabase, copie a string de conexão JDBC (`Settings -> Database -> Connection string -> JDBC`).
   - Configure `DATABASE_URL`, `DATABASE_USERNAME` e `DATABASE_PASSWORD`.
   - As tabelas serão criadas automaticamente na primeira inicialização via **Flyway**.

---

## Opção 1 — Execução Local no Windows (Festa via Wi-Fi + TV HDMI)

Ideal para rodar no notebook conectado à TV via HDMI, com os convidados acessando pelo celular na mesma rede Wi-Fi.

### 1. Preparação
1. Copie o JAR compilado (`target/kanto-0.0.1-SNAPSHOT.jar`) para uma pasta dedicada (ex: `C:\kanto\kanto.jar`) junto com `iniciar.bat`, `parar.bat` e `.env.example`.
2. Renomeie `.env.example` para `.env`.
3. Descubra o IP local do computador na rede Wi-Fi:
   ```cmd
   ipconfig
   ```
   Procure por **Endereço IPv4** (exemplo: `192.168.1.50`).
4. Edite o `.env`:
   ```env
   SERVER_PORT=8080
   APP_BASE_URL=http://192.168.1.50:8080
   CORS_ALLOWED_ORIGINS=http://localhost:8080,http://192.168.1.50:8080
   COOKIE_SECURE=false
   YOUTUBE_API_KEY=SUA_CHAVE_AQUI
   ```
   > Se quiser usar o Supabase, preencha `DATABASE_URL`, `DATABASE_USERNAME` e `DATABASE_PASSWORD`. Se quiser testar rapidamente com H2 em memória, deixe essas 3 variáveis comentadas.

### 2. Liberar a porta no Firewall do Windows
Execute o **Prompt de Comando como Administrador** e rode:
```cmd
netsh advfirewall firewall add rule name="KANTO Karaoke 8080" dir=in action=allow protocol=TCP localport=8080
```

### 3. Iniciar e usar na festa
1. Dê duplo clique em **`iniciar.bat`**.
2. No navegador do notebook (conectado à TV via HDMI), abra `http://localhost:8080`, entre na sua conta, crie o grupo e clique em **Abrir Tela da TV**.
3. Clique em **Iniciar karaokê** na TV (isso libera o áudio automático do navegador) e pressione `F11` para tela cheia.
4. Os convidados conectam os celulares no mesmo Wi-Fi e escaneiam o **QR Code** exibido no rodapé da TV (ou acessam `http://192.168.1.50:8080`).
5. Para encerrar ao final da festa, execute **`parar.bat`**.

---

## Opção 2 — Hospedagem Linux / Oracle Cloud Free Tier (ou VPS compatível)

Ideal para acessar pela internet com domínio próprio e HTTPS, sem depender do Wi-Fi local.

### 1. Executar com Docker
Na raiz do projeto:
```bash
docker build -f deploy/Dockerfile -t kanto:latest .
docker run -d --name kanto \
  --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  --env-file deploy/.env \
  kanto:latest
```

### 2. Ou executar diretamente via `systemd` (JAR nativo)
Copie `kanto.jar` para `/opt/kanto/kanto.jar` e `.env` para `/opt/kanto/.env`, depois crie `/etc/systemd/system/kanto.service`:
```ini
[Unit]
Description=KANTO Collaborative Karaoke
After=network.target

[Service]
Type=simple
User=kanto
WorkingDirectory=/opt/kanto
EnvironmentFile=/opt/kanto/.env
ExecStart=/usr/bin/java -XX:MaxRAMPercentage=75.0 -jar /opt/kanto/kanto.jar
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```
Ative com:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now kanto
```

### 3. Domínio e HTTPS automático com Caddy
Instale o Caddy e configure `/etc/caddy/Caddyfile`:
```caddyfile
kanto.seudominio.com.br {
    reverse_proxy 127.0.0.1:8080
}
```
> O Caddy gera e renova certificados TLS Let's Encrypt automaticamente e faz proxy transparente de WebSockets (`/ws`). Em produção HTTPS, defina `COOKIE_SECURE=true`, `APP_BASE_URL=https://kanto.seudominio.com.br` e `CORS_ALLOWED_ORIGINS=https://kanto.seudominio.com.br`.

### 4. Health Check
- Endpoint público leve: `GET /api/health` (retorna HTTP 200 `{ "status": "UP", "app": "KANTO" }`).
- Endpoint Spring Actuator: `GET /actuator/health`.

### 5. Estratégia de Backup (Supabase)
- O Supabase realiza backups diários automáticos (e Point-in-Time Recovery em planos pagos).
- Para backup manual ou agendado via cron antes de grandes eventos:
  ```bash
  pg_dump "postgresql://postgres:SENHA@db.SEU-PROJETO.supabase.co:5432/postgres?sslmode=require" \
    --format=custom --file="kanto-backup-$(date +%Y%m%d).dump"
  ```
