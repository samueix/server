import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  GitBranch,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
} from 'lucide-react';

type LayerId = 'all' | 'entry' | 'ui' | 'client' | 'server' | 'host';

interface ArchNode {
  id: string;
  label: string;
  file: string;
  layer: Exclude<LayerId, 'all'>;
  kind?: 'circle' | 'rect' | 'db';
  x: number;
  y: number;
  w: number;
  h: number;
  summary: string;
  details: string[];
  protocols?: string;
}

interface ArchEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  path: string;
  labelX?: number;
  labelY?: number;
}

const LAYER_META: Record<
  Exclude<LayerId, 'all'>,
  {
    name: string;
    fill: string;
    headerFill: string;
    badgeBg: string;
    textColor: string;
    borderAccent: string;
  }
> = {
  entry: {
    name: 'Entrada & Proxy',
    fill: '#1B1F27',
    headerFill: '#E5E7EB',
    badgeBg: 'bg-white/[0.14] text-white border-white/[0.24]',
    textColor: '#D1D5DB',
    borderAccent: '#E5E7EB',
  },
  ui: {
    name: 'Dashboard UI (src/)',
    fill: '#17212B',
    headerFill: '#38BDF8',
    badgeBg: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/35',
    textColor: '#7DD3FC',
    borderAccent: '#38BDF8',
  },
  client: {
    name: 'Serviços Client (src/services/)',
    fill: '#242017',
    headerFill: '#F59E0B',
    badgeBg: 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35',
    textColor: '#FDE68A',
    borderAccent: '#F59E0B',
  },
  server: {
    name: 'Servidor Node.js (server.ts + server/)',
    fill: '#231C22',
    headerFill: '#A78BFA',
    badgeBg: 'bg-white/[0.14] text-[#E5E7EB] border-white/[0.24]',
    textColor: '#C4B5FD',
    borderAccent: '#A78BFA',
  },
  host: {
    name: 'Host Ubuntu, Daemons & Fallback',
    fill: '#16241F',
    headerFill: '#22C55E',
    badgeBg: 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35',
    textColor: '#6EE7B7',
    borderAccent: '#22C55E',
  },
};

const NODES: ArchNode[] = [
  // Entrada & Proxy
  {
    id: 'operator',
    label: 'Operador',
    file: 'Admin / Browser',
    layer: 'entry',
    kind: 'circle',
    x: 54,
    y: 18,
    w: 76,
    h: 76,
    summary: 'Administrador acessando o painel via navegador na LAN ou Tailscale.',
    details: [
      'Autentica-se com credenciais de admin/operador em LoginScreen.tsx.',
      'Pode operar telemetria, DNS, arquivos, terminal, câmeras e usar o chat IA flutuante do painel.',
    ],
    protocols: 'HTTPS / HTTP',
  },
  {
    id: 'nginx',
    label: 'Nginx Reverse Proxy',
    file: ':80 / :443 • /var/www/server-panel',
    layer: 'entry',
    x: 204,
    y: 22,
    w: 436,
    h: 68,
    summary: 'Publica o build estático do React/Vite e roteia APIs e WebSockets internos.',
    details: [
      'Serve a SPA compilada em /var/www/server-panel.',
      'Faz proxy de /api/* para Node.js em 127.0.0.1:3000.',
      'Faz proxy de /adguard-api/* para AdGuard Home em 127.0.0.1:8081.',
    ],
    protocols: 'HTTP/1.1, SSE',
  },

  // Dashboard UI (src/)
  {
    id: 'app_shell',
    label: 'Dashboard Shell',
    file: 'App.tsx • Sidebar • Header',
    layer: 'ui',
    x: 40,
    y: 164,
    w: 182,
    h: 64,
    summary: 'Estrutura principal do painel React, navegação entre as abas e barra superior.',
    details: [
      'Orquestra troca de abas sem recarregar a página.',
      'Exibe hostname, status do servidor, ações rápidas e controle de sessão (abas sem recarregar a página).',
    ],
  },
  {
    id: 'login_screen',
    label: 'Tela de Login',
    file: 'LoginScreen.tsx',
    layer: 'ui',
    x: 242,
    y: 164,
    w: 182,
    h: 64,
    summary: 'Porta de entrada autenticada com telemetria pública resumida e validação de usuário.',
    details: [
      'Envia credenciais via authService.ts para obter sessão/token.',
      'Exibe status básico do host (RAM, CPU e IP atualizado) conforme política segura.',
    ],
  },
  {
    id: 'security_vault',
    label: 'Cofre & Ajustes',
    file: 'SecurityVaultContext • SettingsModal',
    layer: 'ui',
    x: 444,
    y: 164,
    w: 182,
    h: 64,
    summary: 'Contexto de desbloqueio de cofre (PIN/senha) e configurações locais da interface.',
    details: [
      'Protege visualização e cópia de credenciais sensíveis na aba Senhas.',
      'Gerencia preferências locais como endpoint e intervalo de atualização.',
    ],
  },
  {
    id: 'tab_telemetry',
    label: 'Visão Geral & Monitor',
    file: 'OverviewTab • MonitoringTab',
    layer: 'ui',
    x: 40,
    y: 252,
    w: 182,
    h: 64,
    summary: 'Painéis de saúde do servidor, carga por núcleo, temperatura, RAM, disco e gráficos.',
    details: [
      'Consome /api/system, /api/metrics e histórico via api.ts.',
      'Renderiza Sparklines e leitura por núcleo de CPU e sensores térmicos.',
    ],
  },
  {
    id: 'tab_network',
    label: 'Rede, Ping & MikroTik',
    file: 'NetworkTab • PingTab • MikroTikTab',
    layer: 'ui',
    x: 242,
    y: 252,
    w: 182,
    h: 64,
    summary: 'Interfaces IPv4/IPv6, Wi-Fi, vendor MAC, ping/traceroute SSE e roteador MikroTik.',
    details: [
      'PingTab recebe saltos ao vivo via SSE (/api/trace/stream); NetworkTab lê Wi-Fi e ARP.',
      'MikroTikTab monitora RB951G-2HnD (API 8728), topologia, DHCP fixo, DNS e firewall.',
    ],
  },
  {
    id: 'tab_system',
    label: 'Sistema, Serviços & Procs',
    file: 'SystemTab • ServicesTab • ProcessesTab',
    layer: 'ui',
    x: 444,
    y: 252,
    w: 182,
    h: 64,
    summary: 'Inventário de daemons systemd, processos ativos e informações de kernel/hardware.',
    details: [
      'Controla reinício/status de serviços autorizados no host.',
      'Lista processos ordenados por CPU/memória com busca rápida.',
    ],
  },
  {
    id: 'tab_adguard',
    label: 'AdGuard DNS & IA',
    file: 'AdGuardHomeTab • AdGuardAiDashboard',
    layer: 'ui',
    x: 40,
    y: 340,
    w: 182,
    h: 64,
    summary: 'Estatísticas de DNS, query log, bloqueios, classificação e detalhes de domínios.',
    details: [
      'Combina adguardService.ts, cliente direto e análises persistidas no backend.',
      'Inclui DualQueryChart e DomainDetailModal para inspeção de tráfego.',
    ],
  },
  {
    id: 'tab_logs_n8n',
    label: 'Logs & Workflows',
    file: 'LogsTab • N8nTab',
    layer: 'ui',
    x: 242,
    y: 340,
    w: 182,
    h: 64,
    summary: 'Leitura de logs do sistema/journalctl e monitoramento de fluxos n8n em Docker.',
    details: [
      'LogsTab filtra eventos por serviço/nível com busca textual.',
      'N8nTab acompanha execuções e status de automações na porta 5678.',
    ],
  },
  {
    id: 'tab_ai',
    label: 'Chat IA Flutuante',
    file: 'FloatingAiChat.tsx',
    layer: 'ui',
    x: 444,
    y: 340,
    w: 182,
    h: 64,
    summary: 'Assistente IA flutuante com contexto da aba atual (Gemini), atalhos rápidos e navegação sugerida.',
    details: [
      'Envia prompt + contexto da aba para /api/ai/chat (Gemini) e mantém histórico local da conversa.',
      'Sugere ações/abas relacionadas e pode indicar quando bloquear domínio com cautela.',
    ],
  },
  {
    id: 'tab_cameras',
    label: 'Câmeras IP',
    file: 'CamerasTab.tsx',
    layer: 'ui',
    x: 40,
    y: 428,
    w: 182,
    h: 64,
    summary: 'Câmeras IP RTSP/ONVIF ao vivo sob demanda (HD/SD, zoom e PTZ).',
    details: [
      'CamerasTab exibe MJPEG ao vivo com seleção HD/SD (padrão HD), zoom digital, áudio, PTZ ONVIF e status LED/SD.',
    ],
  },
  {
    id: 'tab_sec_files',
    label: 'Arquivos, Seg. & Senhas',
    file: 'FilesTab • SecurityTab • CredentialsTab',
    layer: 'ui',
    x: 242,
    y: 428,
    w: 182,
    h: 64,
    summary: 'Gerenciador de arquivos do host, auditoria/UFW/Fail2ban e cofre de credenciais.',
    details: [
      'FilesTab navega e lê/edita caminhos permitidos via fileService.ts.',
      'SecurityTab exibe alertas de invasão e permite limpar histórico autorizado.',
    ],
  },
  {
    id: 'tab_local',
    label: 'Terminal & Docs',
    file: 'CommandsTab • DocumentationTab',
    layer: 'ui',
    x: 444,
    y: 428,
    w: 182,
    h: 64,
    summary: 'Terminal bash interativo no servidor (admin) e manual técnico com diagrama vivo.',
    details: [
      'CommandsTab executa shell interativo no host via POST /api/terminal/exec.',
      'DocumentationTab consolida arquitetura, manual das abas e runbooks operacionais.',
    ],
  },

  // Serviços Frontend (src/services/)
  {
    id: 'svc_auth',
    label: 'Auth Client',
    file: 'authService.ts',
    layer: 'client',
    x: 40,
    y: 618,
    w: 182,
    h: 64,
    summary: 'Gerencia login, token de sessão (TTL 10 min) e cabeçalhos de autorização.',
    details: [
      'Anexa Bearer / Basic / X-API-Key nas requisições autenticadas.',
      'Dispara renovação ou logout seguro quando a sessão expira.',
    ],
  },
  {
    id: 'svc_api',
    label: 'API Telemetria & Rede',
    file: 'api.ts',
    layer: 'client',
    x: 242,
    y: 618,
    w: 182,
    h: 64,
    summary: 'Cliente central para métricas do host, ping, traceroute SSE, Wi-Fi e serviços.',
    details: [
      'Consome /api/system, /api/ping, /api/trace/stream, /api/wifi e /api/mac-vendor.',
      'Normaliza payloads e trata timeouts/erros de conectividade.',
    ],
  },
  {
    id: 'svc_adguard',
    label: 'Clientes AdGuard',
    file: 'adguardService • Direct • Ai • Classifier',
    layer: 'client',
    x: 444,
    y: 618,
    w: 182,
    h: 64,
    summary: 'Camada especializada para consulta de DNS, classificação local e integração AI API.',
    details: [
      'Integra adguardService.ts, adguardDirectClient.ts, adguardApi.ts e adguardAiApi.ts.',
      'Usa adguardClassifier.ts para categorizar domínios consultados.',
    ],
  },

  {
    id: 'svc_files_logs',
    label: 'Arquivos & Logs Client',
    file: 'fileService.ts • logsService.ts',
    layer: 'client',
    x: 342,
    y: 698,
    w: 284,
    h: 64,
    summary: 'Comunicação com endpoints de sistema de arquivos e leitura de logs do servidor.',
    details: [
      'fileService.ts envia listagem, leitura, escrita e upload/download.',
      'logsService.ts consulta journalctl e logs de acesso/segurança.',
    ],
  },

  // Servidor Node.js (server.ts + server/)
  {
    id: 'ts_api',
    label: 'HTTP / SSE Server (:3000)',
    file: 'server.ts • requireAdminAuth • /api/*',
    layer: 'server',
    x: 754,
    y: 164,
    w: 480,
    h: 64,
    summary: 'Núcleo Express em TypeScript rodando na porta 3000 (systemd server-panel.service).',
    details: [
      'Aplica middleware requireAdminAuth em rotas administrativas (/api/*).',
      'Expõe REST API, SSE (/api/trace/stream) e proxy fallback :8000.',
    ],
    protocols: 'Express + SSE',
  },
  {
    id: 'ts_sys',
    label: 'Sistema, Procs & Wi-Fi',
    file: 'systemMonitor • servicesMonitor • wifiMonitor',
    layer: 'server',
    x: 708,
    y: 252,
    w: 180,
    h: 64,
    summary: 'Coleta CPU por núcleo, temperaturas, memória, interfaces Wi-Fi e estado systemd.',
    details: [
      'Lê /proc/*, sensores térmicos, systemctl e wpa_cli/netplan.',
      'Alimenta OverviewTab, MonitoringTab, ServicesTab e NetworkTab.',
    ],
  },
  {
    id: 'ts_net_logs',
    label: 'Ping, Trace, Logs & MikroTik',
    file: 'pingMonitor • logsMonitor • mikrotik',
    layer: 'server',
    x: 904,
    y: 252,
    w: 180,
    h: 64,
    summary: 'Executa ICMP/MTR streaming, coleta logs/journalctl e integra RouterOS API 8728.',
    details: [
      'pingMonitor.ts transmite saltos via SSE; logsMonitor.ts lê journalctl/syslog.',
      'mikrotik.ts e mikrotikMonitor.ts consultam interfaces, DHCP, Wi-Fi, firewall e banda.',
    ],
  },
  {
    id: 'ts_sec',
    label: 'Cofre, Audit & Segurança',
    file: 'credentialsManager • auditLog • securityMonitor',
    layer: 'server',
    x: 1100,
    y: 252,
    w: 180,
    h: 64,
    summary: 'Monitora tentativas de invasão, firewall UFW, trilha de auditoria e cofre.',
    details: [
      'securityMonitor.ts lê auth.log/SSH/UFW e suporta limpeza do histórico.',
      'credentialsManager.ts protege segredos armazenados no servidor.',
    ],
  },
  {
    id: 'ts_files',
    label: 'Explorador de Arquivos',
    file: 'fileExplorer.ts',
    layer: 'server',
    x: 708,
    y: 340,
    w: 180,
    h: 64,
    summary: 'Operações seguras de leitura, listagem e edição no sistema de arquivos do host.',
    details: [
      'Valida caminhos permitidos e metadados (tamanho, permissões, timestamps).',
      'Atende requisições autenticadas de fileService.ts.',
    ],
  },
  {
    id: 'ts_ai',
    label: 'IA Gemini & Telegram Bot',
    file: 'server.ts (/api/ai/chat) • telegramBot.ts',
    layer: 'server',
    x: 904,
    y: 340,
    w: 180,
    h: 64,
    summary: 'Backend do chat IA flutuante (Gemini) e bot Telegram com comandos/alertas automáticos.',
    details: [
      'Endpoint /api/ai/chat envia contexto da aba para Gemini (Google API) e retorna resposta.',
      'telegramBot.ts faz polling de comandos e monitora câmera/MikroTik para alertas offline/online.',
    ],
  },
  {
    id: 'ts_db',
    label: 'Banco Análises DNS',
    file: 'db.ts',
    layer: 'server',
    kind: 'db',
    x: 1100,
    y: 340,
    w: 180,
    h: 64,
    summary: 'Armazena cache e resultados de classificação/análise de domínios DNS.',
    details: [
      'Evita reanálises repetidas de domínios já inspecionados.',
      'Consultado por rotas de análise AdGuard e enriquecimento de logs.',
    ],
  },
  {
    id: 'ts_adguard_n8n',
    label: 'Clientes AdGuard & n8n',
    file: 'adguardClient.ts • n8nClient.ts',
    layer: 'server',
    x: 708,
    y: 428,
    w: 280,
    h: 64,
    summary: 'Conectores server-side para a API do AdGuard Home e workflows Docker do n8n.',
    details: [
      'adguardClient.ts consulta querylog, filtros e estatísticas em :8081.',
      'n8nClient.ts monitora fluxos e status do container em :5678.',
    ],
  },
  {
    id: 'ts_runtime',
    label: 'Terminal & Câmeras',
    file: 'terminalRunner.ts • cameras.ts',
    layer: 'server',
    x: 1000,
    y: 428,
    w: 280,
    h: 64,
    summary: 'Gerencia execução bash no host e streaming/controle de câmeras RTSP/ONVIF.',
    details: [
      'terminalRunner.ts executa comandos no host com registro de auditoria.',
      'cameras.ts gerencia go2rtc/ffmpeg, MJPEG/áudio, PTZ ONVIF e endpoints de câmera.',
    ],
  },

  // Host Ubuntu, Daemons & Fallback Python
  {
    id: 'host_linux',
    label: 'Kernel & Daemons Linux',
    file: '/proc • systemctl • journalctl • ufw • ss',
    layer: 'host',
    x: 708,
    y: 618,
    w: 280,
    h: 64,
    summary: 'Camada base do Ubuntu 26.04.1 LTS (samuelserver, kernel 7.0.0) lida pelo backend.',
    details: [
      'Fornece telemetria de CPU, sensores térmicos, partições, Wi-Fi e logs do sistema.',
      'Gerencia serviços via systemd (server-panel, AdGuardHome, nginx, tailscaled).',
    ],
  },
  {
    id: 'host_daemons',
    label: 'AdGuard Home & n8n Docker',
    file: 'AdGuard :53/:8081 • n8n :5678',
    layer: 'host',
    x: 1000,
    y: 618,
    w: 280,
    h: 64,
    summary: 'Serviços locais de filtragem DNS da rede e automação de workflows.',
    details: [
      'AdGuard Home resolve DNS (:53) e expõe painel/API (:8081).',
      'n8n roda em container Docker na porta :5678.',
    ],
  },
  {
    id: 'host_ai_media',
    label: 'Google Gemini API & ffmpeg',
    file: 'Gemini (API externa) • ffmpeg/ONVIF/RTSP',
    layer: 'host',
    x: 708,
    y: 702,
    w: 280,
    h: 64,
    summary: 'Serviços externos/locais usados sob demanda pelo backend.',
    details: [
      'API Gemini (Google) responde o chat IA do painel (/api/ai/chat).',
      'ffmpeg/go2rtc convertem RTSP para MJPEG/áudio ao vivo sob demanda para CamerasTab.',
    ],
  },
  {
    id: 'host_external',
    label: 'Banco Local, MikroTik & APIs',
    file: 'data/*.db/*.json • RouterOS 8728 • RTSP',
    layer: 'host',
    x: 1000,
    y: 702,
    w: 280,
    h: 64,
    summary: 'Persistência local SQLite/JSON, roteador RB951G-2HnD e serviços externos.',
    details: [
      'data/ guarda histórico MikroTik, sessões do bot, métricas, análises DNS e auditoria.',
      'Integra RouterOS API 8728, câmeras RTSP/ONVIF, Bot Telegram e api.macvendors.com.',
    ],
  },
  {
    id: 'py_fallback',
    label: 'FastAPI Backend Opcional (Fallback :8000)',
    file: 'backend/ [main.py • auth • monitor • services • logs • adguard • n8n]',
    layer: 'host',
    x: 708,
    y: 790,
    w: 572,
    h: 82,
    summary: 'Servidor Python FastAPI mantido como backend alternativo/fallback quando habilitado.',
    details: [
      'Módulos: main.py, auth.py, monitor.py, services.py, logs.py, adguard.py, n8n.py.',
      'server.ts encaminha rotas selecionadas para :8000 apenas quando o fallback Python está ativo.',
    ],
    protocols: 'FastAPI / Uvicorn (:8000)',
  },
];

const EDGES: ArchEdge[] = [
  // Entry -> Proxy -> UI & Server
  {
    id: 'e-op-nginx',
    from: 'operator',
    to: 'nginx',
    label: 'HTTPS',
    path: 'M 130 56 L 204 56',
    labelX: 167,
    labelY: 46,
  },
  {
    id: 'e-nginx-app',
    from: 'nginx',
    to: 'app_shell',
    label: 'SPA estática',
    path: 'M 280 90 L 280 105 L 131 105 L 131 164',
    labelX: 205,
    labelY: 102,
  },
  {
    id: 'e-nginx-server',
    from: 'nginx',
    to: 'ts_api',
    label: 'proxy /api/*',
    path: 'M 640 56 L 994 56 L 994 164',
    labelX: 816,
    labelY: 46,
  },
  {
    id: 'e-nginx-adguard',
    from: 'nginx',
    to: 'host_daemons',
    label: 'proxy /adguard-api/*',
    dashed: true,
    path: 'M 640 38 L 1304 38 L 1304 650 L 1280 650',
    labelX: 1185,
    labelY: 28,
  },

  // UI internal flow
  {
    id: 'e-app-login',
    from: 'app_shell',
    to: 'login_screen',
    label: 'autentica',
    path: 'M 222 196 L 242 196',
  },
  {
    id: 'e-app-vault',
    from: 'app_shell',
    to: 'security_vault',
    label: 'cofre',
    path: 'M 176 164 L 176 155 L 535 155 L 535 164',
    labelX: 356,
    labelY: 152,
  },
  {
    id: 'e-app-tabs',
    from: 'app_shell',
    to: 'tab_telemetry',
    path: 'M 131 228 L 131 252',
  },
  {
    id: 'e-app-net',
    from: 'app_shell',
    to: 'tab_network',
    path: 'M 131 238 L 333 238 L 333 252',
  },
  {
    id: 'e-app-sys',
    from: 'app_shell',
    to: 'tab_system',
    path: 'M 333 238 L 535 238 L 535 252',
  },
  {
    id: 'e-tabs-row3',
    from: 'tab_telemetry',
    to: 'tab_adguard',
    path: 'M 131 316 L 131 340',
  },
  {
    id: 'e-tabs-row4',
    from: 'tab_adguard',
    to: 'tab_cameras',
    path: 'M 131 404 L 131 428',
  },

  // UI -> Client services
  {
    id: 'e-login-auth',
    from: 'login_screen',
    to: 'svc_auth',
    label: 'credenciais',
    path: 'M 256 228 L 232 228 L 232 550 L 131 550 L 131 618',
    labelX: 131,
    labelY: 558,
  },
  {
    id: 'e-telemetry-api',
    from: 'tab_telemetry',
    to: 'svc_api',
    label: 'telemetria',
    path: 'M 222 284 L 232 284 L 232 558 L 333 558 L 333 618',
    labelX: 275,
    labelY: 558,
  },
  {
    id: 'e-adguard-svc',
    from: 'tab_adguard',
    to: 'svc_adguard',
    label: 'DNS & IA',
    path: 'M 222 372 L 434 372 L 434 550 L 535 550 L 535 618',
    labelX: 535,
    labelY: 558,
  },

  {
    id: 'e-secfiles-client',
    from: 'tab_sec_files',
    to: 'svc_files_logs',
    label: 'arquivos/logs',
    path: 'M 333 492 L 333 558 L 484 558 L 484 698',
    labelX: 408,
    labelY: 558,
  },
  {
    id: 'e-auth-api',
    from: 'svc_auth',
    to: 'svc_api',
    label: 'Bearer',
    path: 'M 222 650 L 242 650',
  },

  // Client services -> Node.js server & FastAPI fallback
  {
    id: 'e-api-ts',
    from: 'svc_api',
    to: 'ts_api',
    label: 'REST & SSE',
    path: 'M 424 650 L 664 650 L 664 196 L 754 196',
    labelX: 666,
    labelY: 416,
  },
  {
    id: 'e-api-py',
    from: 'svc_api',
    to: 'py_fallback',
    label: 'fallback :8000',
    dashed: true,
    path: 'M 664 650 L 664 831 L 708 831',
    labelX: 664,
    labelY: 790,
  },

  // Node.js Server internal fan-out
  {
    id: 'e-ts-sys',
    from: 'ts_api',
    to: 'ts_sys',
    path: 'M 994 228 L 994 240 L 798 240 L 798 252',
  },
  {
    id: 'e-ts-net',
    from: 'ts_api',
    to: 'ts_net_logs',
    path: 'M 994 228 L 994 252',
  },
  {
    id: 'e-ts-sec',
    from: 'ts_api',
    to: 'ts_sec',
    path: 'M 994 240 L 1190 240 L 1190 252',
  },
  {
    id: 'e-ts-files',
    from: 'ts_api',
    to: 'ts_files',
    path: 'M 896 240 L 896 328 L 798 328 L 798 340',
  },
  {
    id: 'e-ts-ai',
    from: 'ts_api',
    to: 'ts_ai',
    path: 'M 994 228 L 994 240 L 896 240 L 896 328 L 994 328 L 994 340',
  },
  {
    id: 'e-ts-db',
    from: 'ts_api',
    to: 'ts_db',
    path: 'M 1092 240 L 1092 328 L 1190 328 L 1190 340',
  },
  {
    id: 'e-ai-db',
    from: 'ts_ai',
    to: 'ts_db',
    label: 'DNS',
    dashed: true,
    path: 'M 1084 372 L 1100 372',
  },
  {
    id: 'e-ts-adguard',
    from: 'ts_api',
    to: 'ts_adguard_n8n',
    path: 'M 896 328 L 896 416 L 848 416 L 848 428',
  },
  {
    id: 'e-ts-runtime',
    from: 'ts_api',
    to: 'ts_runtime',
    path: 'M 1092 328 L 1092 416 L 1140 416 L 1140 428',
  },

  // Node.js Server -> Host & Daemons
  {
    id: 'e-sys-linux',
    from: 'ts_sys',
    to: 'host_linux',
    label: '/proc & systemd',
    path: 'M 708 284 L 698 284 L 698 650 L 708 650',
  },
  {
    id: 'e-adguard-daemons',
    from: 'ts_adguard_n8n',
    to: 'host_daemons',
    label: ':8081 / :5678',
    path: 'M 848 492 L 848 552 L 1042 552 L 1042 618',
    labelX: 848,
    labelY: 558,
  },
  {
    id: 'e-ai-gemini',
    from: 'ts_ai',
    to: 'host_ai_media',
    label: 'spawn CLI',
    path: 'M 994 404 L 994 606 L 848 606 L 848 702',
    labelX: 994,
    labelY: 558,
  },
  {
    id: 'e-runtime-media',
    from: 'ts_runtime',
    to: 'host_ai_media',
    dashed: true,
    path: 'M 1140 492 L 1140 692 L 896 692 L 896 702',
  },
  {
    id: 'e-db-ext',
    from: 'ts_db',
    to: 'host_external',
    label: 'data/*.json',
    dashed: true,
    path: 'M 1280 372 L 1290 372 L 1290 734 L 1280 734',
  },
];

const MERMAID_SOURCE = `flowchart TD
  operator(("Operador / Admin"))
  nginx["Nginx Reverse Proxy\\n[:80 / :443 • /var/www/server-panel]"]

  subgraph group_ui["Dashboard UI (src/)"]
    app["Dashboard Shell\\n[App.tsx • Sidebar • Header]"]
    login["Tela de Login\\n[LoginScreen.tsx]"]
    vault["Cofre & Ajustes\\n[SecurityVaultContext • SettingsModal]"]
    overview["Visão Geral & Monitor\\n[OverviewTab • MonitoringTab]"]
    network["Rede, Ping & MikroTik\\n[NetworkTab • PingTab • MikroTikTab]"]
    system["Sistema, Serviços & Procs\\n[SystemTab • ServicesTab • ProcessesTab]"]
    adguard_ui["AdGuard DNS & IA\\n[AdGuardHomeTab • AdGuardAiDashboard]"]
    logs_n8n["Logs & Workflows\\n[LogsTab • N8nTab]"]
    ai_ui["Chat IA Flutuante\\n[FloatingAiChat.tsx]"]
    cameras_ui["Câmeras IP\\n[CamerasTab.tsx]"]
    sec_files["Arquivos, Seg. & Senhas\\n[FilesTab • SecurityTab • CredentialsTab]"]
    local_ui["Terminal & Docs\\n[CommandsTab • DocumentationTab]"]
  end

  subgraph group_client["Serviços Frontend (src/services/)"]
    auth_cli["Auth Client\\n[authService.ts]"]
    api_cli["API Telemetria & Rede\\n[api.ts]"]
    adguard_cli["Clientes AdGuard\\n[adguardService • Direct • Ai • Classifier]"]
    files_cli["Arquivos & Logs Client\\n[fileService.ts • logsService.ts]"]
  end

  subgraph group_server["Servidor Node.js / Express (server.ts + server/)"]
    ts_api["HTTP / SSE Server (:3000)\\n[server.ts • requireAdminAuth]"]
    ts_sys["Sistema, Procs & Wi-Fi\\n[systemMonitor • servicesMonitor • wifiMonitor]"]
    ts_net["Ping, Trace, Logs & MikroTik\\n[pingMonitor • logsMonitor • mikrotik • mikrotikMonitor]"]
    ts_sec["Cofre, Audit & Segurança\\n[credentialsManager • auditLog • securityMonitor]"]
    ts_files["Explorador de Arquivos\\n[fileExplorer.ts]"]
    ts_ai["IA Gemini & Telegram\\n[/api/ai/chat • telegramBot.ts]"]
    ts_db[("SQLite Análises & MikroTik\\n[db.ts]")]
    ts_integ["AdGuard, n8n & Telegram\\n[adguardClient • n8nClient • telegramBot]"]
    ts_runtime["Terminal & Câmeras\\n[terminalRunner • cameras • telegramBot]"]
  end

  subgraph group_host["Host Ubuntu (samuelserver), Daemons & Fallback"]
    linux["Kernel & Daemons Linux\\n[/proc • systemctl • journalctl • ufw • ss]"]
    daemons["AdGuard Home & n8n Docker\\n[AdGuard :53/:8081 • n8n :5678]"]
    cli_bin["Gemini API & ffmpeg\\n[Google API • RTSP/ONVIF]"]
    ext[("Persistência, MikroTik & APIs\\n[data/*.db/*.json • RouterOS 8728 • macvendors]")]
    py_api["FastAPI Fallback Opcional (:8000)\\n[backend/ main.py • auth • monitor • adguard • n8n]"]
  end

  operator -->|"HTTPS"| nginx
  nginx -->|"SPA estática"| app
  nginx -->|"proxy /api/*"| ts_api
  nginx -.->|"proxy /adguard-api/*"| daemons
  app -->|"autentica"| login
  app -->|"cofre"| vault
  login -->|"credenciais"| auth_cli
  overview & network & system -->|"telemetria"| api_cli
  adguard_ui -->|"DNS & IA"| adguard_cli
  sec_files -->|"arquivos/logs"| files_cli
  auth_cli -->|"Bearer"| api_cli
  api_cli -->|"REST /api/* & SSE"| ts_api
  api_cli -.->|"fallback :8000"| py_api
  ts_api --> ts_sys & ts_net & ts_sec & ts_files & ts_ai & ts_db & ts_integ & ts_runtime
  ts_ai -.->|"contexto/alertas"| ts_db
  ts_sys --> linux
  ts_integ --> daemons
  ts_ai -->|"API Gemini / alertas Telegram"| cli_bin
  ts_runtime -.-> cli_bin
  ts_db -.-> ext`;

export const ArchitectureDiagram: React.FC = () => {
  const [activeLayer, setActiveLayer] = useState<LayerId>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('ts_api');
  const [zoom, setZoom] = useState(1);
  const [copiedMermaid, setCopiedMermaid] = useState(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const inspectorRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0, moved: false });
  const didDragRef = useRef(false);
  const hasInteractedRef = useRef(false);
  const userZoomedRef = useRef(false);

  const selectedNode = useMemo(
    () => NODES.find((n) => n.id === selectedNodeId) ?? NODES[0],
    [selectedNodeId]
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, ArchNode>();
    for (const node of NODES) map.set(node.id, node);
    return map;
  }, []);

  const connectedEdges = useMemo(() => {
    const incoming = EDGES.filter((e) => e.to === selectedNode.id);
    const outgoing = EDGES.filter((e) => e.from === selectedNode.id);
    return { incoming, outgoing };
  }, [selectedNode.id]);

  const isNodeHighlighted = (node: ArchNode) =>
    activeLayer === 'all' || node.layer === activeLayer || node.id === selectedNodeId;

  const focusNodeId = hoveredNodeId || selectedNodeId;
  const isEdgeHighlighted = (edge: ArchEdge) => {
    if (activeLayer === 'all') {
      return edge.from === focusNodeId || edge.to === focusNodeId;
    }
    const fromNode = nodeById.get(edge.from);
    const toNode = nodeById.get(edge.to);
    return fromNode?.layer === activeLayer || toNode?.layer === activeLayer;
  };

  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch { return false; }
  };

  const handleCopyMermaid = async () => {
    try {
      await void copyTextSafe(MERMAID_SOURCE);
      setCopiedMermaid(true);
      setTimeout(() => setCopiedMermaid(false), 1800);
    } catch {
      // Clipboard indisponível em contextos sem permissão
    }
  };

  const clampZoom = (z: number) => Math.min(2.8, Math.max(0.45, z));

  const fitToWidth = () => {
    const el = canvasRef.current;
    if (!el) {
      setZoom(1);
      return;
    }
    const available = Math.max(300, el.clientWidth - 20);
    setZoom(clampZoom(available / 1320));
  };

  useEffect(() => {
    fitToWidth();
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!userZoomedRef.current) fitToWidth();
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left + el.scrollLeft;
      const mouseY = e.clientY - rect.top + el.scrollTop;
      const prev = zoom;
      const factor = e.deltaY < 0 ? 1.12 : 0.9;
      const next = clampZoom(prev * factor);
      if (Math.abs(next - prev) < 0.0005) return;
      const ratio = next / prev;
      setZoom(next);
      requestAnimationFrame(() => {
        el.scrollLeft = mouseX * ratio - (e.clientX - rect.left);
        el.scrollTop = mouseY * ratio - (e.clientY - rect.top);
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoom]);

  useEffect(() => {
    if (!hasInteractedRef.current) return;
    inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selectedNodeId]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-node-id]') || target.closest('button, a, input, textarea, select, summary, details')) return;
    const el = canvasRef.current;
    if (!el) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      moved: false,
    };
    didDragRef.current = false;
    try { el.setPointerCapture(e.pointerId); } catch {}
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = canvasRef.current;
    const drag = dragRef.current;
    if (!el || !drag.active) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      didDragRef.current = true;
    }
    if (drag.moved) {
      el.scrollLeft = drag.scrollLeft - dx;
      el.scrollTop = drag.scrollTop - dy;
      e.preventDefault();
    }
  };

  const endPan = (e?: React.PointerEvent<HTMLDivElement>) => {
    const el = canvasRef.current;
    if (e && el) {
      try { if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch {}
    }
    dragRef.current.active = false;
    window.setTimeout(() => { didDragRef.current = false; }, 0);
  };

  const selectNode = (id: string) => {
    if (didDragRef.current) return;
    hasInteractedRef.current = true;
    setSelectedNodeId(id);
  };

  const svgWidth = Math.round(1320 * zoom);
  const svgHeight = Math.round(916 * zoom);

  return (
    <div className="p-3 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] space-y-4 text-[#F3F4F6]">
      {/* Cabeçalho e controles */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-white/[0.1]">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/[0.1] text-[#F3F4F6] border border-white/[0.18] flex items-center justify-center shrink-0">
            <GitBranch className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-sm sm:text-base font-title text-[#F3F4F6]">
              Diagrama de Arquitetura do Painel (samuelserver)
            </h3>
            <p className="text-xs text-[#A1A7B3] font-medium">
              Mapeamento fiel do código atual: Proxy Nginx, 18 rotas React, serviços client, servidor Node.js (:3000) e daemons Ubuntu.
            </p>
          </div>
        </div>

        {/* Controles de zoom */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold text-[#A1A7B3] mr-1 flex items-center gap-1">
            <ZoomIn className="w-3.5 h-3.5" /> Zoom:
          </span>
          {(
            [
              { id: 'fit', label: 'Ajustar', icon: Minimize2, onClick: () => { userZoomedRef.current = false; fitToWidth(); }, active: false },
              { id: 'out', label: '−', icon: null, onClick: () => { userZoomedRef.current = true; setZoom((z) => clampZoom(z / 1.15)); }, active: false },
              { id: 'in', label: '+', icon: null, onClick: () => { userZoomedRef.current = true; setZoom((z) => clampZoom(z * 1.15)); }, active: false },
              { id: 'reset', label: '100%', icon: Layers, onClick: () => { userZoomedRef.current = true; setZoom(1); }, active: Math.abs(zoom - 1) < 0.04 },
            ] as const
          ).map((z) => {
            const Icon = z.icon as any;
            return (
              <button
                key={z.id}
                type="button"
                onClick={z.onClick}
                className={`min-h-[36px] shrink-0 px-2.5 py-1 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  z.active
                    ? 'bg-white/[0.18] text-white border-white/[0.28]'
                    : 'bg-white/[0.06] text-[#D1D5DB] border-white/[0.12] hover:bg-white/[0.12] hover:text-white'
                }`}
                title={z.label === '+' ? 'Ampliar' : z.label === '−' ? 'Reduzir' : z.label}
              >
                {Icon ? <Icon className="w-3 h-3" /> : null}
                {z.label}
              </button>
            );
          })}
          <span className="ml-1 text-[11px] font-mono font-bold text-[#A1A7B3] min-w-[3.5rem] text-right">{Math.round(zoom * 100)}%</span>
        </div>
      </div>

      {/* Filtros por camada */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span className="font-bold text-[#A1A7B3]">Camada:</span>
          {(
            [
              { id: 'all', label: 'Visão Completa', activeClass: 'bg-white/[0.18] text-white border-white/[0.28]' },
              { id: 'entry', label: 'Entrada & Proxy', activeClass: 'bg-white/[0.18] text-white border-white/[0.28]' },
              { id: 'ui', label: 'Dashboard UI', activeClass: 'bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/40' },
              { id: 'client', label: 'Serviços Client', activeClass: 'bg-[#F59E0B]/20 text-[#FDE68A] border-[#F59E0B]/40' },
              { id: 'server', label: 'Servidor Node.js', activeClass: 'bg-white/[0.16] text-white border-white/[0.28]' },
              { id: 'host', label: 'Host & Daemons', activeClass: 'bg-[#22C55E]/20 text-[#6EE7B7] border-[#22C55E]/40' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveLayer(f.id)}
              className={`min-h-[36px] shrink-0 px-2.5 py-1 rounded-xl border font-bold cursor-pointer transition-colors ${
                activeLayer === f.id
                  ? f.activeClass
                  : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.12] hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {activeLayer !== 'all' && (
          <button
            type="button"
            onClick={() => setActiveLayer('all')}
            className="min-h-[36px] shrink-0 px-2.5 py-1 rounded-xl border border-white/[0.14] bg-white/[0.08] text-[#F3F4F6] text-xs font-bold flex items-center gap-1 hover:bg-white/[0.14] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Mostrar tudo
          </button>
        )}
      </div>

      {/* Canvas SVG Interativo */}
      <div
        ref={canvasRef}
        className="rounded-xl border border-white/[0.12] bg-[#0D0F13]/92 overflow-auto p-2 max-h-[60vh] sm:max-h-[75vh] relative cursor-grab active:cursor-grabbing"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onPointerLeave={endPan}
      >
        <svg
          viewBox="0 0 1320 916"
          width={svgWidth}
          height={svgHeight}
          className="block select-none"
          style={{ minWidth: svgWidth, minHeight: svgHeight }}
          role="img"
          aria-label="Diagrama de arquitetura completo do servidor e painel samuelserver"
        >
          <defs>
            <pattern id="neo-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="#FFFFFF" fillOpacity="0.08" />
            </pattern>
            <marker
              id="arrow-dark"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#9CA3AF" />
            </marker>
            <marker
              id="arrow-accent"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#7DD3FC" />
            </marker>
            {NODES.filter((n) => n.kind !== 'circle').map((n) => (
              <clipPath key={`cp-${n.id}`} id={`node-clip-${n.id}`}>
                <rect x={n.x + 12} y={n.y + 4} width={Math.max(20, n.w - 18)} height={n.h - 8} rx="4" />
              </clipPath>
            ))}
          </defs>

          {/* Fundo pontilhado */}
          <rect x="0" y="0" width="1320" height="916" rx="10" fill="#0E1116" />
          <rect x="0" y="0" width="1320" height="916" rx="10" fill="url(#neo-grid)" />

          {/* Containers de Camadas */}
          {/* Grupo 1: Dashboard UI */}
          <g opacity={activeLayer === 'all' || activeLayer === 'ui' ? 1 : 0.45}>
            <rect
              x="24"
              y="120"
              width="616"
              height="424"
              rx="12"
              fill="#131922"
              stroke="rgba(56,189,248,0.28)"
              strokeWidth="1.5"
            />
            <path
              d="M 24 132 Q 24 120 36 120 L 628 120 Q 640 120 640 132 L 640 148 L 24 148 Z"
              fill="rgba(56,189,248,0.16)"
              stroke="rgba(56,189,248,0.28)"
              strokeWidth="1.2"
            />
            <text x="40" y="139" fill="#7DD3FC" fontSize="12" fontWeight="800" fontFamily="Space Grotesk, sans-serif">
              DASHBOARD UI — 18 ABAS REAIS [src/]
            </text>
            <rect x="40" y="506" width="584" height="24" rx="6" fill="rgba(56,189,248,0.08)" stroke="rgba(56,189,248,0.24)" strokeWidth="1" />
            <text x="332" y="522" textAnchor="middle" fill="#7DD3FC" fontSize="10.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
              Terminal & Shell (CommandsTab) envia comandos via POST /api/terminal/exec (admin)
            </text>
          </g>

          {/* Grupo 2: Serviços Frontend */}
          <g opacity={activeLayer === 'all' || activeLayer === 'client' ? 1 : 0.45}>
            <rect
              x="24"
              y="574"
              width="616"
              height="202"
              rx="12"
              fill="#1A1814"
              stroke="rgba(245,158,11,0.28)"
              strokeWidth="1.5"
            />
            <path
              d="M 24 586 Q 24 574 36 574 L 628 574 Q 640 574 640 586 L 640 602 L 24 602 Z"
              fill="rgba(245,158,11,0.16)"
              stroke="rgba(245,158,11,0.28)"
              strokeWidth="1.2"
            />
            <text x="40" y="593" fill="#FDE68A" fontSize="12" fontWeight="800" fontFamily="Space Grotesk, sans-serif">
              SERVIÇOS FRONTEND [src/services/]
            </text>
          </g>

          {/* Grupo 3: Servidor TypeScript / Node.js */}
          <g opacity={activeLayer === 'all' || activeLayer === 'server' ? 1 : 0.45}>
            <rect
              x="692"
              y="120"
              width="604"
              height="424"
              rx="12"
              fill="#171920"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.5"
            />
            <path
              d="M 692 132 Q 692 120 704 120 L 1284 120 Q 1296 120 1296 132 L 1296 148 L 692 148 Z"
              fill="rgba(255,255,255,0.1)"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1.2"
            />
            <text x="708" y="139" fill="#F3F4F6" fontSize="12" fontWeight="800" fontFamily="Space Grotesk, sans-serif">
              SERVIDOR TYPESCRIPT / NODE.JS (:3000) [server.ts + server/]
            </text>
            <rect x="708" y="506" width="572" height="24" rx="6" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
            <text x="994" y="522" textAnchor="middle" fill="#D1D5DB" fontSize="10.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
              systemd: server-panel.service (dist/server.cjs) • Todas as rotas /api/* protegidas por requireAdminAuth
            </text>
          </g>

          {/* Grupo 4: Host Ubuntu, Daemons & Fallback Python */}
          <g opacity={activeLayer === 'all' || activeLayer === 'host' ? 1 : 0.45}>
            <rect
              x="692"
              y="574"
              width="604"
              height="318"
              rx="12"
              fill="#121C18"
              stroke="rgba(34,197,94,0.28)"
              strokeWidth="1.5"
            />
            <path
              d="M 692 586 Q 692 574 704 574 L 1284 574 Q 1296 574 1296 586 L 1296 602 L 692 602 Z"
              fill="rgba(34,197,94,0.16)"
              stroke="rgba(34,197,94,0.28)"
              strokeWidth="1.2"
            />
            <text x="708" y="593" fill="#6EE7B7" fontSize="12" fontWeight="800" fontFamily="Space Grotesk, sans-serif">
              HOST UBUNTU (samuelserver), DAEMONS & FALLBACK PYTHON [backend/]
            </text>
          </g>

          {/* Caixa de Legenda (Inferior Esquerda) */}
          <g>
            <rect
              x="24"
              y="800"
              width="616"
              height="92"
              rx="12"
              fill="#15181E"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1.5"
            />
            <text x="42" y="823" fill="#F3F4F6" fontSize="11.5" fontWeight="800" fontFamily="Space Grotesk, sans-serif">
              LEGENDA & INTERAÇÃO (clique em qualquer bloco para inspecionar rotas e arquivos)
            </text>

            {/* Chips de cores */}
            {[
              { x: 42, color: '#38BDF8', label: 'Dashboard UI' },
              { x: 162, color: '#F59E0B', label: 'Serviços Client' },
              { x: 294, color: '#E5E7EB', label: 'Servidor Node.js' },
              { x: 434, color: '#22C55E', label: 'Host & Daemons' },
            ].map((item) => (
              <g key={item.label}>
                <rect
                  x={item.x}
                  y="836"
                  width="14"
                  height="14"
                  rx="3"
                  fill={item.color}
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="1"
                />
                <text x={item.x + 20} y="847" fill="#D1D5DB" fontSize="10.5" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
                  {item.label}
                </text>
              </g>
            ))}

            {/* Tipos de seta */}
            <line
              x1="42"
              y1="871"
              x2="84"
              y2="871"
              stroke="#9CA3AF"
              strokeWidth="2"
              markerEnd="url(#arrow-dark)"
            />
            <text x="92" y="875" fill="#9CA3AF" fontSize="10.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
              Fluxo principal (HTTP / REST / SSE / WebSocket)
            </text>

            <line
              x1="348"
              y1="871"
              x2="390"
              y2="871"
              stroke="#9CA3AF"
              strokeWidth="2"
              strokeDasharray="5 4"
              markerEnd="url(#arrow-dark)"
            />
            <text x="398" y="875" fill="#9CA3AF" fontSize="10.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
              Fallback opcional / sob demanda / cache
            </text>
          </g>

          {/* Arestas / Conexões */}
          <g>
            {EDGES.map((edge) => {
              const highlighted = isEdgeHighlighted(edge);
              const isSelectedEdge =
                edge.from === selectedNodeId || edge.to === selectedNodeId;
              const isFocusEdge =
                edge.from === focusNodeId || edge.to === focusNodeId;
              const strokeColor = isSelectedEdge ? '#7DD3FC' : isFocusEdge ? '#FDE68A' : '#9CA3AF';
              const opacity =
                activeLayer === 'all'
                  ? isSelectedEdge
                    ? 1
                    : isFocusEdge
                    ? 0.92
                    : 0.45
                  : highlighted
                  ? 0.95
                  : 0.2;

              return (
                <g key={edge.id} opacity={opacity}>
                  <path
                    d={edge.path}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isSelectedEdge ? 2.4 : isFocusEdge ? 2.1 : 1.5}
                    strokeDasharray={edge.dashed ? '5 4' : undefined}
                    strokeLinejoin="round"
                    markerEnd={isSelectedEdge || isFocusEdge ? 'url(#arrow-accent)' : 'url(#arrow-dark)'}
                  />
                  {edge.label && edge.labelX !== undefined && edge.labelY !== undefined && (
                    <g>
                      <rect
                        x={edge.labelX - (edge.label.length * 3.2 + 8)}
                        y={edge.labelY - 9}
                        width={edge.label.length * 6.4 + 16}
                        height={17}
                        rx="4"
                        fill={isSelectedEdge ? '#172635' : isFocusEdge ? '#292216' : '#181B20'}
                        stroke={isSelectedEdge ? '#38BDF8' : isFocusEdge ? '#F59E0B' : 'rgba(255,255,255,0.2)'}
                        strokeWidth="1"
                      />
                      <text
                        x={edge.labelX}
                        y={edge.labelY + 3}
                        textAnchor="middle"
                        fill={isSelectedEdge ? '#7DD3FC' : isFocusEdge ? '#FDE68A' : '#E5E7EB'}
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* Nós */}
          <g>
            {NODES.map((node) => {
              const meta = LAYER_META[node.layer];
              const isSelected = node.id === selectedNodeId;
              const highlighted = isNodeHighlighted(node);
              const opacity = highlighted ? 1 : 0.35;

              if (node.kind === 'circle') {
                const cx = node.x + node.w / 2;
                const cy = node.y + node.h / 2;
                const r = node.w / 2;
                const isHovered = hoveredNodeId === node.id;
                return (
                  <g
                    key={node.id}
                    data-node-id={node.id}
                    opacity={opacity}
                    className="cursor-pointer"
                    onClick={() => selectNode(node.id)}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                  >
                    <title>{`${node.label} — ${node.file}\n${node.summary}`}</title>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={isSelected ? '#232C3B' : isHovered ? '#20242D' : '#181B20'}
                      stroke={isSelected ? '#7DD3FC' : isHovered ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.22)'}
                      strokeWidth={isSelected ? 2.5 : isHovered ? 2 : 1.5}
                    />
                    <text
                      x={cx}
                      y={cy - 2}
                      textAnchor="middle"
                      fill="#F3F4F6"
                      fontSize="11.5"
                      fontWeight="800"
                      fontFamily="Space Grotesk, sans-serif"
                    >
                      {node.label}
                    </text>
                    <text
                      x={cx}
                      y={cy + 12}
                      textAnchor="middle"
                      fill="#A1A7B3"
                      fontSize="8.8"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {node.file}
                    </text>
                  </g>
                );
              }

              const isHovered = hoveredNodeId === node.id;
              return (
                <g
                  key={node.id}
                  data-node-id={node.id}
                  opacity={opacity}
                  className="cursor-pointer"
                  onClick={() => selectNode(node.id)}
                  onMouseEnter={() => setHoveredNodeId(node.id)}
                  onMouseLeave={() => setHoveredNodeId(null)}
                >
                  <title>{`${node.label} — ${node.file}\n${node.summary}`}</title>
                  {/* Corpo do nó */}
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={node.kind === 'db' ? 14 : 10}
                    fill={isSelected ? '#232832' : isHovered ? '#1E232B' : meta.fill}
                    stroke={isSelected ? '#7DD3FC' : isHovered ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.18)'}
                    strokeWidth={isSelected ? 2.5 : isHovered ? 2 : 1.4}
                  />
                  {/* Faixa lateral colorida */}
                  <rect
                    x={node.x + 5}
                    y={node.y + 7}
                    width="4"
                    height={node.h - 14}
                    rx="2"
                    fill={isSelected ? '#7DD3FC' : meta.headerFill}
                  />
                  {/* Ícone de banco para DB */}
                  {node.kind === 'db' && (
                    <ellipse
                      cx={node.x + node.w - 18}
                      cy={node.y + 15}
                      rx="8"
                      ry="3.5"
                      fill="rgba(255,255,255,0.12)"
                      stroke="rgba(255,255,255,0.35)"
                      strokeWidth="1.2"
                    />
                  )}
                  <g clipPath={`url(#node-clip-${node.id})`}>
                    <text
                      x={node.x + 16}
                      y={node.y + (node.h > 70 ? 31 : 27)}
                      fill="#F3F4F6"
                      fontSize="11.5"
                      fontWeight="800"
                      fontFamily="Space Grotesk, sans-serif"
                    >
                      {node.label}
                    </text>
                    <text
                      x={node.x + 16}
                      y={node.y + (node.h > 70 ? 50 : 45)}
                      fill={meta.textColor}
                      fontSize="9.2"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {node.file.length > 34 && node.w < 200
                        ? `${node.file.slice(0, 32)}…`
                        : node.file}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      <p className="text-[11px] font-mono text-[#A1A7B3] -mt-1">Dica: <b className="text-[#F3F4F6]">clique</b> em um bloco para ver a explicação • <b className="text-[#F3F4F6]">arraste</b> para mover • segure <kbd className="px-1.5 py-0.5 border border-white/[0.16] rounded bg-white/[0.08] text-[#F3F4F6] font-bold">Ctrl</kbd> e role o mouse para ampliar/reduzir.</p>

      {/* Painel Inspetor do Bloco Selecionado */}
      <div ref={inspectorRef} className="p-3 sm:p-4 rounded-2xl bg-white/[0.045] border border-white/[0.12] space-y-3 scroll-mt-4 focus-within:ring-2 focus-within:ring-white/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-white/[0.1]">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <span
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                LAYER_META[selectedNode.layer].badgeBg
              }`}
            >
              {LAYER_META[selectedNode.layer].name}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold font-title text-[#F3F4F6]">{selectedNode.label}</h4>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/35 text-[10px] font-bold text-[#6EE7B7]"><Info className="w-3 h-3" /> Explicação</span>
            </div>
            <code className="px-2 py-0.5 rounded-lg bg-white/[0.08] border border-white/[0.12] text-[11px] font-mono font-bold text-[#F3F4F6] break-all">
              {selectedNode.file}
            </code>
          </div>
          {selectedNode.protocols && (
            <span className="text-[11px] font-mono font-bold text-[#7DD3FC] bg-[#38BDF8]/15 border border-[#38BDF8]/30 px-2 py-0.5 rounded-lg self-start sm:self-auto shrink-0">
              {selectedNode.protocols}
            </span>
          )}
        </div>

        <p className="text-xs text-[#D1D5DB] font-medium leading-relaxed flex items-start gap-2">
          <Info className="w-4 h-4 text-[#7DD3FC] shrink-0 mt-0.5" />
          <span>{selectedNode.summary}</span>
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.1] space-y-1.5">
            <span className="font-bold uppercase tracking-wider text-[10px] text-[#9CA3AF] block">
              Responsabilidades no código
            </span>
            <ul className="list-disc pl-4 space-y-1 text-[#D1D5DB]">
              {selectedNode.details.map((detail, idx) => (
                <li key={idx}>{detail}</li>
              ))}
            </ul>
          </div>

          <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.1] space-y-1.5">
            <span className="font-bold uppercase tracking-wider text-[10px] text-[#9CA3AF] block">
              Recebe de ({connectedEdges.incoming.length})
            </span>
            {connectedEdges.incoming.length === 0 ? (
              <p className="text-[#9CA3AF] italic">Ponto inicial do fluxo.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {connectedEdges.incoming.map((edge) => {
                  const source = nodeById.get(edge.from);
                  if (!source) return null;
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => setSelectedNodeId(source.id)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white/[0.08] border border-white/[0.14] hover:bg-white/[0.15] text-[#F3F4F6] font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>{source.label}</span>
                      {edge.label && (
                        <span className="font-mono text-[10px] text-[#9CA3AF]">
                          ({edge.label})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.1] space-y-1.5">
            <span className="font-bold uppercase tracking-wider text-[10px] text-[#9CA3AF] block">
              Envia / aciona ({connectedEdges.outgoing.length})
            </span>
            {connectedEdges.outgoing.length === 0 ? (
              <p className="text-[#9CA3AF] italic">Camada final de execução / persistência.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {connectedEdges.outgoing.map((edge) => {
                  const target = nodeById.get(edge.to);
                  if (!target) return null;
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => setSelectedNodeId(target.id)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white/[0.08] border border-white/[0.14] hover:bg-white/[0.15] text-[#F3F4F6] font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <ArrowRight className="w-3 h-3 text-[#7DD3FC]" />
                      <span>{target.label}</span>
                      {edge.label && (
                        <span className="font-mono text-[10px] text-[#9CA3AF]">
                          ({edge.label})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Código Mermaid atualizado (colapsável) */}
      <details className="text-xs rounded-2xl bg-white/[0.045] border border-white/[0.12] p-3">
        <summary className="cursor-pointer font-bold text-[#F3F4F6] flex items-center justify-between gap-2">
          <span>Código Mermaid atualizado (baseado no repositório real)</span>
        </summary>
        <div className="mt-3 space-y-2">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleCopyMermaid}
              className="min-h-[36px] flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-mono font-bold bg-white/[0.16] text-white border border-white/[0.24] hover:bg-white/[0.24] transition-colors cursor-pointer"
            >
              {copiedMermaid ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Mermaid</span>
                </>
              )}
            </button>
          </div>
          <pre className="p-3 rounded-xl bg-[#0D0F13]/90 border border-white/[0.1] text-[#D1D5DB] overflow-x-auto text-[11px] font-mono whitespace-pre">
            {MERMAID_SOURCE}
          </pre>
        </div>
      </details>
    </div>
  );
};
