# KANTO — Karaokê Colaborativo

Plataforma web monolítica de karaokê colaborativo construída com **Java 21 + Spring Boot**, **React + TypeScript + Tailwind CSS**, **WebSocket (STOMP)** e **Flyway + PostgreSQL (Supabase)** — empacotada em um **único arquivo JAR executável**.

## Principais Funcionalidades

- **Cadastro e Autenticação Segura**: senhas com hash BCrypt, sessões `HttpOnly` e controle de permissões por grupo (`ADMIN` e `PARTICIPANT`).
- **Grupos com Código de Convite e QR Code**: crie salas, convide amigos sem instalar aplicativos e gerencie múltiplos grupos.
- **Pesquisa Real no YouTube (Data API v3)**: filtro `videoEmbeddable=true`, cache com TTL, busca sob demanda (sem gastar cota a cada tecla) e tratamento de erros/cota.
- **Fila Colaborativa com Drag and Drop**: modo separado de organização com alças de arraste (`@dnd-kit`), confirmação explícita (**Salvar nova ordem**) e **controle de concorrência** por versão da fila + lock transacional no banco.
- **Auditoria Completa e Imutável (`queue_audit_log`)**: toda adição, remoção, reorganização, pulo, início/término de música e alteração de configuração fica registrada com autoria na mesma transação do banco, com filtros por participante, evento e período.
- **Sincronização em Tempo Real (WebSocket STOMP)**: eventos isolados por grupo (`/topic/groups/{groupId}`), reconexão automática e ressincronização de estado.
- **Tela Dedicada para Televisão (`/tv/:groupId`)**: layout escuro 16:9 sem menus administrativos, tela de desbloqueio de autoplay (**Iniciar karaokê**), avanço automático ao término do vídeo, recuperação de estado após reload, tratamento de vídeos bloqueados para embed e rodapé com QR Code.
- **Painel Administrativo**: limite de músicas pendentes por participante, permissão de duplicadas, controle de reprodução (iniciar, pular, limpar fila) e gestão de membros.

---

## Executar Localmente (H2 em Memória)

Por padrão, se `DATABASE_URL` não for definida, o KANTO sobe usando **H2 em memória em modo de compatibilidade PostgreSQL** com todas as migrations Flyway aplicadas automaticamente.

```bash
# 1. Compilar o frontend React para src/main/resources/static
cd frontend
npm install
npm run build
cd ..

# 2. Compilar e empacotar o JAR único
./mvnw package

# 3. Executar a aplicação
YOUTUBE_API_KEY="SUA_CHAVE_OPCIONAL" java -jar target/kanto-0.0.1-SNAPSHOT.jar
```

Acesse: **http://localhost:8080**

> Para configurar pesquisa real no YouTube, defina a variável `YOUTUBE_API_KEY`. Sem ela, todas as demais funcionalidades (cadastro, grupos, fila, drag-and-drop, auditoria, TV, WebSocket) funcionam normalmente, e a tela de busca informa claramente que a chave precisa ser configurada.

---

## Executar Testes Automatizados

### Backend (Spring Boot + Flyway + H2 + Cenário completo de festa)
```bash
./mvnw test
```

### Frontend (Vitest + Testing Library)
```bash
cd frontend
npm test
```

---

## Implantação (Windows Local e Linux / Oracle Cloud)

Consulte o guia completo em [deploy/DEPLOY.md](deploy/DEPLOY.md), junto com os scripts `deploy/iniciar.bat`, `deploy/parar.bat`, `deploy/.env.example` e `deploy/Dockerfile`.
