# Server Panel — Ubuntu Server Management Dashboard

Painel web completo de monitoramento, diagnóstico e administração para **Ubuntu Server**, construído com **Frontend React + TypeScript + Vite** (estética *Dark Liquid Glass* em tons de grafite, prata e vidro fumê) e **Backend Node.js/Express (`server.ts`, porta `3000`)** com persistência local em **SQLite/JSON**, proxy reverso **Nginx**, integração **AdGuard Home**, **MikroTik RouterOS**, **Câmeras RTSP/ONVIF**, **Docker/n8n**, **UFW/Segurança** e **Lux & Opencode**.

---

## Sumário
1. [Arquitetura Atual](#arquitetura-atual)
2. [Status das Funcionalidades (Implementado / Experimental / Planejado)](#status-das-funcionalidades)
3. [Os 18 Módulos do Painel](#os-18-modulos-do-painel)
4. [Execução Local e Produção (Node.js :3000 + Nginx)](#execucao-local-e-producao)
5. [Configuração de Ambiente e Segurança](#configuracao-de-ambiente-e-seguranca)
6. [Integração com AdGuard Home e MikroTik](#integracao-com-adguard-home-e-mikrotik)
7. [Testando a API com curl](#testando-a-api-com-curl)
8. [Configuração de Nginx (Proxy + HTTPS)](#configuracao-de-nginx)
9. [Comandos de Gerenciamento do systemd](#comandos-de-gerenciamento-do-systemd)
10. [Fallback Opcional Python FastAPI (:8000)](#fallback-opcional-python-fastapi)

---

## Arquitetura Atual

```mermaid
flowchart TD
  Browser["Operador (Browser Desktop/Mobile)"] -->|HTTPS / HTTP| Nginx["Nginx (:80/:443)<br/>/var/www/server-panel"]
  Nginx -->|Estáticos SPA| UI["Frontend React 19 + Vite (src/)<br/>18 Abas + Liquid Glass"]
  Nginx -->|/api/*| Express["Node.js + Express (server.ts :3000)<br/>server-panel.service"]
  Nginx -->|/adguard-api/*| AdGuard["AdGuard Home (:8081 / DNS :53)"]

  Express --> Sys["systemMonitor / servicesMonitor<br/>pingMonitor / logsMonitor / wifiMonitor"]
  Express --> DB[("SQLite & JSON (data/)<br/>server-config.json")]
  Express --> Mk["mikrotik / mikrotikMonitor<br/>RouterOS API :8728"]
  Express --> Cam["cameras.ts (ffmpeg / ONVIF)<br/>subStream MJPEG & PTZ"]
  Express --> Sec["securityMonitor / fileExplorer<br/>terminalRunner / credentialsManager"]
  Express --> Int["adguardClient / n8nClient (:5678)<br/>opencode / telegramBot"]
```

- **Frontend (`src/`):** React 19, TypeScript, Vite, Tailwind CSS e ícones `lucide-react`, com tema *Dark Liquid Glass*, barra lateral com modos recolhido (dock), expandido, oculto e gaveta mobile responsiva (`375px` a `1440px+`).
- **Backend Principal (`server.ts` + `server/`):** Node.js/Express na porta `3000` (gerenciado por `server-panel.service`), responsável por telemetria, autenticação por sessão/perfil (`admin` e `user`), streaming MJPEG sob demanda via `ffmpeg`, API RouterOS `:8728`, proxy/sync do AdGuard, UFW/GeoIP, explorador de arquivos, terminal bash autenticado e bot do Telegram.
- **Persistência Local (`data/`):** Banco SQLite (`better-sqlite3` via `server/db.ts`), snapshots locais do MikroTik e arquivos JSON auxiliares, além de `server-config.json` (não versionado) para integrações configuradas pela UI.

---

## Status das Funcionalidades

| Categoria | Recurso / Módulo | Estágio | Observações |
| :--- | :--- | :--- | :--- |
| Sistema & Rede | Visão Geral, Monitoramento, Processos, Serviços, Sistema, Rede & MAC, Logs | **Implementado** | Telemetria em tempo real, relógio sincronizado com o timezone do host e leitura de sensores/unidades systemd. |
| DNS & Bloqueio | AdGuard Home (`AdGuardHomeTab` + `DualQueryChart`) | **Implementado** | Separa totais acumulados do AdGuard Home (KPIs) da soma exata do intervalo selecionado no gráfico (`30m`–`30d`). |
| Conectividade | Ping / Latência (`PingTab`) | **Implementado** | Alterna origem entre servidor Ubuntu e roteador MikroTik; preserva `0 ms` em LAN e calcula perda/estatísticas sobre amostras válidas. |
| Roteador | MikroTik / Network Center (`MikroTikTab`) | **Implementado** | Topologia interativa (mouse/toque), bloqueio por MAC, DHCP fixo com confirmação inline, ping/traceroute/DNS e histórico SQLite. |
| Segurança & Ops | Segurança & Ataques (`SecurityAccessMap` + UFW), Arquivos, Credenciais, n8n, Terminal, Documentação | **Implementado** | Monitoramento de tentativas, mapa geográfico, bloqueio UFW, gerenciador de arquivos e terminal bash (restrito a `admin`). |
| Câmeras IP | Câmeras RTSP/ONVIF (`CamerasTab`) | **Experimental** | Stream MJPEG ao vivo consome `subStream` (SD) via `ffmpeg`; identidade ONVIF e PTZ implementados; sondagem LED/SD depende do firmware. |
| IA / Automação | AdGuard IA (`analyze-batch`) e Lux & Opencode (`OpencodeTab`) | **Experimental** | Depende de CLI/daemon Opencode e provedores configurados no host/ambiente. |
| Backend Legado | Diretório `backend/` (Python FastAPI `:8000`) | **Experimental** | Mantido apenas como fallback de telemetria leve; não possui os módulos exclusivos do `server.ts` (MikroTik, Câmeras, Terminal, Arquivos). |
| Vídeo / Rede Avançada | Seleção de perfil HD no stream live MJPEG | **Planejado** | Endpoint ao vivo utiliza `subStream` (SD) para menor latência/CPU; alternância para `mainStream` HD está planejada. |
| Vídeo | Gravação NVR contínua no servidor Ubuntu | **Planejado** | Desabilitada intencionalmente por projeto para evitar escrita contínua em disco sem storage dedicado. |
| Roteador | Contabilização histórica de banda por aplicação (L7) | **Planejado** | Atualmente exibe tráfego de interfaces/clientes e snapshots de filas/dispositivos do RouterOS. |

---

## Os 18 Módulos do Painel

1. **Visão geral** — Resumo consolidado de CPU, RAM, disco, temperatura, rede, MikroTik, segurança, miniatura ao vivo e Docker.
2. **Monitoramento** — Histórico de CPU total e por núcleo (`CpuCoresChart`), memória/swap/cache, discos e interfaces.
3. **AdGuard Home** — KPIs acumulados × soma no intervalo (`DualQueryChart`), logs DNS, sincronização local e painel nativo via proxy.
4. **Ping / Latência** — Sondas contínuas pelo Ubuntu ou MikroTik, RTT atual (`>= 0 ms`), estatísticas de amostra e perda real.
5. **Câmeras** *(Experimental)* — Visualização MJPEG sob demanda (`subStream` SD), validação ONVIF de modelo/IP, PTZ, áudio e envio de snapshot ao Telegram.
6. **MikroTik** — Topologia WAN/LAN/Portas/Dispositivos, largura de banda, bloqueio MAC, DHCP estático e diagnósticos no roteador.
7. **Lux & Opencode** *(Experimental, Admin)* — Sessões, modelos e chat operacional integrado ao servidor.
8. **Arquivos** *(Admin)* — Navegação, leitura de texto/imagem e edição controlada de arquivos no host.
9. **Segurança & Ataques** *(Admin)* — Eventos de intrusão, distribuição horária, mapa geográfico de origens e bloqueio via UFW.
10. **Credenciais & APIs** *(Admin)* — Gestão de credenciais e parâmetros das integrações do painel.
11. **Processos** *(Admin)* — Inspeção, busca e ordenação de processos por CPU/RAM/PID.
12. **Serviços** *(Admin)* — Estado de unidades systemd críticas (`OpenSSH`, `AdGuardHome`, `server-panel`, `nginx`, `ufw`, `docker`, `tailscale`) e resumo do MikroTik.
13. **Rede & MAC** *(Admin)* — Interfaces IPv4/IPv6, escaneamento/conexão Wi-Fi (`wlo1`) e consulta OUI de fabricantes MAC.
14. **Logs do Sistema** *(Admin)* — Visualização unificada de `journald`/sistema e logs do RouterOS.
15. **n8n Workflows** *(Admin)* — Conectividade e ativação/desativação de workflows no container Docker `:5678`.
16. **Terminal & Shell** *(Admin)* — Shell bash interativo no navegador com rastreamento de CWD e presets de diagnóstico.
17. **Sistema** *(Admin)* — Informações de OS/kernel/hostname e relógio em tempo real no timezone do servidor.
18. **Documentação** *(Admin)* — Diagrama interativo de arquitetura (`ArchitectureDiagram`), matriz de maturidade e manual das 18 abas.

---

## Execução Local e Produção

### Desenvolvimento local
```bash
npm install
npm run dev
```
O servidor Express com `vite.middlewares` sobe na porta **3000** (`http://127.0.0.1:3000`).

### Build e produção no servidor Ubuntu (`/opt/server-panel`)
```bash
npm install
npm run build
# Gera o bundle do frontend em dist/ e o servidor em dist/server.cjs (conforme scripts do projeto)
```

Para atualização segura em produção no host `samuelserver`:
```bash
cd /opt/server-panel && git fetch origin main && git checkout main && git pull origin main && chmod +x deploy-update.sh && ./deploy-update.sh
```

---

## Configuração de Ambiente e Segurança

- Variáveis de ambiente ficam em `.env` (veja `.env.example` para referência das chaves aceitas, sem incluir segredos no repositório).
- Configurações dinâmicas de integrações (AdGuard, n8n, MikroTik, câmeras, Telegram, Opencode) são gravadas localmente em `server-config.json` (não versionado).
- **Perfis de acesso:** usuários autenticados (`admin` e `user`) respeitam separação na barra lateral e validação nas rotas administrativas do backend; ações destrutivas (bloqueio UFW/MAC, DHCP estático, terminal, escrita em arquivos) exigem perfil `admin`.
- Nunca exponha senhas, tokens, chaves de API ou cookies em logs, commits ou capturas.

---

## Integração com AdGuard Home e MikroTik

### AdGuard Home
1. Garanta que o serviço esteja ativo na máquina host (`http://127.0.0.1:8081` e DNS `:53`).
2. Configure usuário, senha e URL na aba **Credenciais & APIs** (ou `.env`).
3. O painel exibe separadamente:
   - **KPIs globais:** totais acumulados reportados diretamente pelo AdGuard Home.
   - **Gráfico Temporal (`DualQueryChart`):** total exato somado dentro da janela selecionada (`30m` até `30d`).

### MikroTik (RB951G-2HnD)
1. Habilite a **RouterOS API** na porta `8728` com acesso restrito ao IP do servidor Ubuntu.
2. Cadastre host, porta e credenciais em **Credenciais & APIs**.
3. O módulo passa a coletar topologia, ARP/DHCP/Wi-Fi, executar ping/traceroute/DNS direto do roteador e gravar snapshots locais em SQLite.

---

## Testando a API com curl

```bash
# 1. Health check do servidor Node.js (:3000)
curl -i http://127.0.0.1:3000/api/health

# 2. Telemetria do sistema (autenticado via cookie/token de sessão obtido em /api/auth/login)
curl -H "Authorization: Bearer SEU_TOKEN_DE_SESSAO" http://127.0.0.1:3000/api/system

# 3. Ping / Latência
curl -H "Authorization: Bearer SEU_TOKEN_DE_SESSAO" http://127.0.0.1:3000/api/ping
```

---

## Configuração de Nginx

Exemplo de virtual host fazendo proxy do SPA estático, da API Node.js (`:3000`) e do painel AdGuard Home (`:8081`):

```nginx
server {
    listen 80;
    server_name seu-host-ou-dominio;

    root /var/www/server-panel;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400s;
    }

    location /adguard-api/ {
        proxy_pass http://127.0.0.1:8081/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

Teste e recarregue o Nginx após alterações:
```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## Comandos de Gerenciamento do systemd

```bash
# Status e logs do painel principal (Node.js :3000)
sudo systemctl status server-panel --no-pager
sudo journalctl -u server-panel -n 100 --no-pager
sudo systemctl restart server-panel

# Status do AdGuard Home e Nginx
sudo systemctl status AdGuardHome --no-pager
sudo systemctl status nginx --no-pager
```

---

## Fallback Opcional Python FastAPI

O repositório mantém em `backend/` um servidor leve opcional em **Python FastAPI + `psutil`** na porta `8000` para cenários de coleta mínima de sistema/processos/serviços/logs. Em produção padrão do painel completo, o backend oficial é o **Node.js (`server.ts` na porta `3000`)**.

