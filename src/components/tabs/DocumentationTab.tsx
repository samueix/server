import React, { useMemo, useState } from 'react';
import {
  Activity, BookOpen, Camera, Check, CheckCircle2, Clock, Copy, Cpu, FlaskConical,
  Folder, GitBranch, Globe, Key, Layers, LayoutDashboard, Lock, Network, Radio,
  RotateCcw, Router, ScrollText, Server, Shield, ShieldAlert, ShieldCheck, Terminal
} from 'lucide-react';
import { ArchitectureDiagram } from '../ArchitectureDiagram';

type MaturityStatus = 'implementado' | 'experimental' | 'planejado';

type DocTab = {
  id: string;
  name: string;
  icon: React.ElementType;
  status: MaturityStatus;
  statusNote?: string;
  summary: string;
  purpose: string;
  whatYouCanDo: string[];
  indicators: { label: string; desc: string }[];
  apis: string;
  permissions: string;
  troubleshooting: string;
};

type SectionId = 'all' | 'overview' | 'tabs' | 'ops' | 'update';

const LAST_REVIEW = '2026-12-06';

const MATURITY_META: Record<MaturityStatus, { label: string; cls: string; icon: React.ElementType }> = {
  implementado: {
    label: 'Implementado',
    cls: 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35',
    icon: CheckCircle2,
  },
  experimental: {
    label: 'Experimental',
    cls: 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35',
    icon: FlaskConical,
  },
  planejado: {
    label: 'Planejado',
    cls: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/35',
    icon: Clock,
  },
};

const TABS_DOCUMENTATION: DocTab[] = [
  {
    id: 'overview',
    name: '1. Visão Geral',
    icon: LayoutDashboard,
    status: 'implementado',
    summary: 'Resumo consolidado de saúde do servidor, recursos, câmeras e status principal.',
    purpose: 'Apresentar rapidamente o estado geral do samuelserver (CPU, memória, disco, rede, MikroTik, segurança, câmeras e Docker) em uma única tela.',
    whatYouCanDo: [
      'Conferir se o painel/backend está online, o relógio sincronizado com o servidor e o uptime do sistema.',
      'Visualizar uso atual de CPU, RAM (em GB reais), disco, temperatura e tráfego de rede.',
      'Inspecionar histórico recente de desempenho, miniatura da câmera ao vivo e disponibilidade do Docker.',
    ],
    indicators: [
      { label: 'Online / Offline', desc: 'Indica se o backend do painel responde às consultas de telemetria.' },
      { label: 'Uso de CPU / RAM / Disco', desc: 'Percentuais e valores em GB reais do host obtidos via GET /api/system.' },
      { label: 'Uptime & Relógio', desc: 'Tempo ativo desde o boot e horário sincronizado com o timezone do Ubuntu Server.' },
    ],
    apis: 'GET /api/system, GET /api/services, GET /api/ping, GET /api/cameras, GET /api/mikrotik/status.',
    permissions: 'Visível para usuários autenticados (admin e operador, conforme política da UI).',
    troubleshooting: 'Se ficar offline, verifique: sudo systemctl status server-panel e sudo journalctl -u server-panel -n 80.',
  },
  {
    id: 'monitoring',
    name: '2. Monitoramento',
    icon: Activity,
    status: 'implementado',
    summary: 'Telemetria detalhada de hardware, núcleos de CPU, temperatura, memória e rede.',
    purpose: 'Acompanhar métricas em tempo real e histórico recente para diagnosticar gargalos de desempenho.',
    whatYouCanDo: [
      'Observar variação de CPU total e por núcleo (CpuCoresChart em linha ou barras com rolagem horizontal).',
      'Analisar uso de memória RAM, buffers/cache e swap, além de temperatura e partições de disco.',
      'Acompanhar vazão de download/upload das interfaces de rede.',
    ],
    indicators: [
      { label: 'Load Average', desc: 'Carga média do sistema em janelas de 1, 5 e 15 minutos.' },
      { label: 'Memória disponível × usada', desc: 'Disponível considera cache/buffers reaproveitáveis; usada reflete consumo efetivo.' },
      { label: 'Temperatura', desc: 'Leitura dos sensores térmicos expostos pelo hardware/lm-sensors.' },
    ],
    apis: 'GET /api/system (telemetria em tempo real) e histórico acumulado no cliente durante a sessão.',
    permissions: 'Visível para usuários autenticados.',
    troubleshooting: 'Sem dados de temperatura: confirme sensores no host (lm-sensors) e permissões de leitura.',
  },
  {
    id: 'adguard',
    name: '3. AdGuard Home',
    icon: Shield,
    status: 'implementado',
    statusNote: 'Classificação por IA e análise em lote são experimentais',
    summary: 'DNS, bloqueios, consultas acumuladas × intervalo selecionado e painel integrado.',
    purpose: 'Gerenciar e monitorar o AdGuard Home (DNS/bloqueio), consultar logs e analisar domínios via banco local.',
    whatYouCanDo: [
      'Diferenciar os totais acumulados do AdGuard Home (KPIs globais) da soma exata no intervalo selecionado no gráfico DualQueryChart.',
      'Inspecionar logs de consultas DNS com paginação, filtros e detecção de origem.',
      'Sincronizar e classificar domínios consultados (análise IA experimental) ou abrir o painel nativo do AdGuard.',
    ],
    indicators: [
      { label: 'Total acumulado (KPIs)', desc: 'Contadores globais reportados pelo AdGuard Home desde o período de retenção configurado.' },
      { label: 'Total no intervalo (Gráfico)', desc: 'Soma das séries de consultas permitidas e bloqueadas dentro da janela selecionada (30m a 30d).' },
      { label: 'Upstreams & Top domínios', desc: 'Resolvedores DNS externos e domínios mais consultados/bloqueados.' },
    ],
    apis: 'GET /api/adguard/status, /api/adguard/stats, /api/adguard/querylog, /api/adguard/domains; POST /api/adguard/analyze, /api/adguard/analyze-batch, /api/adguard/sync, /api/adguard/clear-history (admin); GET/POST /api/adguard/config (admin); proxy /adguard-api/*.',
    permissions: 'Consulta para usuários autenticados; ações administrativas e limpeza exigem perfil admin.',
    troubleshooting: 'Se indisponível: sudo systemctl status AdGuardHome e teste http://127.0.0.1:8081/. Confirme credenciais na aba Credenciais & APIs.',
  },
  {
    id: 'ping',
    name: '4. Ping / Latência',
    icon: Radio,
    status: 'implementado',
    summary: 'Medição de latência (RTT), perda real e disponibilidade pelo servidor ou pelo MikroTik.',
    purpose: 'Avaliar conectividade e qualidade do enlace com gateway e provedores externos, com alternância entre sondas do Ubuntu e do roteador.',
    whatYouCanDo: [
      'Alternar a origem da medição entre Servidor Ubuntu (/api/ping) e Roteador MikroTik (/api/mikrotik/ping).',
      'Acompanhar sonda atual (RTT em ms, inclusive 0 ms válido em LAN) e estatísticas da janela amostrada (mín, méd, máx e perda %).',
      'Visualizar histórico de amostras por destino com registro de falhas sem distorcer a média.',
    ],
    indicators: [
      { label: 'Sonda atual vs Janela amostrada', desc: 'Separa a última leitura de cada alvo das estatísticas calculadas apenas sobre amostras válidas.' },
      { label: 'Perda de pacotes (%)', desc: 'Calculada sobre sondas respondidas × falhas no período ativo.' },
    ],
    apis: 'GET /api/ping (origem Ubuntu) e POST /api/mikrotik/ping (origem MikroTik RouterOS API 8728).',
    permissions: 'Visível para usuários autenticados.',
    troubleshooting: 'Perda no gateway pode indicar bloqueio de ICMP no roteador; verifique a conectividade LAN e regras do firewall.',
  },
  {
    id: 'cameras',
    name: '5. Câmeras IP',
    icon: Camera,
    status: 'experimental',
    statusNote: 'Live MJPEG com HD/SD selecionável (padrão HD); LED/SD proprietário experimental; NVR planejado',
    summary: 'Câmeras RTSP/ONVIF com visualização MJPEG sob demanda, zoom digital, PTZ, áudio e inspeção de dispositivo.',
    purpose: 'Gerenciar câmeras IP (ex.: Yoosee e genéricas RTSP/ONVIF) sem depender do app do fabricante.',
    whatYouCanDo: [
      'Adicionar/remover câmeras, verificar metadados reais do dispositivo via ONVIF e visualizar capacidades por marca.',
      'Assistir ao vivo em MJPEG sob demanda com seleção HD/SD (padrão HD) e zoom digital no player (botões/roda/arrastar).',
      'Acionar PTZ ONVIF, áudio MP3/WAV sob demanda, enviar snapshot ao Telegram e sondar capacidades LED/SD.',
    ],
    indicators: [
      { label: 'Perfil de stream ativo (HD / SD)', desc: 'O player permite alternar entre mainStream (HD) e subStream (SD). HD é o padrão; use SD se houver instabilidade/largura de banda limitada.' },
      { label: 'Zoom digital', desc: 'Zoom no player (até 400%) com rolagem, botões e arraste; não é zoom óptico da lente.' },
      { label: 'Identidade ONVIF / NVR', desc: 'Fabricante/modelo/serial via ONVIF. Gravação NVR no servidor desabilitada intencionalmente (planejado).' },
    ],
    apis: 'GET /api/cameras, GET/POST /api/cameras/config (admin), DELETE /api/cameras/:id/config (admin), POST /api/cameras/start (admin), GET /api/cameras/:id/details, GET /api/cameras/:id/stream.mjpeg, GET /api/cameras/:id/audio.mp3|.wav, POST /api/cameras/:id/ptz (admin), POST /api/cameras/:id/led (admin), GET /api/cameras/:id/recordings.',
    permissions: 'Visualização para autenticados; configuração, PTZ e controles administrativos exigem admin.',
    troubleshooting: 'Sem imagem: valide RTSP/ONVIF, credenciais e rede local. Se HD travar, mude para SD e use Reconectar.',
  },
  {
    id: 'mikrotik',
    name: '6. MikroTik / Network Center',
    icon: Router,
    status: 'implementado',
    summary: 'Topologia interativa, histórico local, bloqueio por MAC, DHCP estático e diagnóstico no roteador.',
    purpose: 'Centralizar a operação da rede no RB951G-2HnD via RouterOS API 8728, reduzindo o processamento no servidor.',
    whatYouCanDo: [
      'Explorar a topologia WAN → Roteador → Portas físicas → Dispositivos com zoom, arraste (mouse/toque) e inspeção de cada nó.',
      'Bloquear/desbloquear por MAC (firewall filter) e fixar leases DHCP com confirmação inline e log de auditoria.',
      'Executar ping, traceroute e DNS direto no roteador e configurar o DNS LAN/DHCP para apontar ao AdGuard.',
    ],
    indicators: [
      { label: 'Árvore da rede & Portas', desc: 'Correlaciona bridge ports/hosts, tabela ARP, leases DHCP, Wi-Fi e rotas.' },
      { label: 'Histórico do roteador', desc: 'Snapshots locais (SQLite) de CPU, RAM, clientes ativos e tráfego.' },
      { label: 'Eventos & Auditoria', desc: 'Registro de alertas de CPU/RAM, dispositivos novos/offline e ações administrativas.' },
    ],
    apis: 'GET /api/mikrotik/status|devices|events|snapshots|dns-settings|logs|bandwidth; POST /api/mikrotik/poll|ping|traceroute|dns|dns-settings|devices/:mac/block|unblock|make-static|nickname (admin para escrita).',
    permissions: 'Leitura para autenticados; ações de escrita/DNS/bloqueio exigem perfil admin e são auditadas.',
    troubleshooting: 'Sem resposta: valide porta API 8728 no MikroTik, firewall e credenciais em Credenciais & APIs.',
  },
  {
    id: 'files',
    name: '7. Arquivos',
    icon: Folder,
    status: 'implementado',
    summary: 'Gerenciador de arquivos do servidor com navegação, leitura e edição controlada.',
    purpose: 'Navegar e manipular arquivos administrativos sem SSH direto, respeitando bloqueios de segurança do backend.',
    whatYouCanDo: [
      'Listar diretórios, ler/visualizar arquivos de texto, código e imagens.',
      'Criar diretórios/arquivos e salvar edições quando permitido pelo sistema.',
    ],
    indicators: [
      { label: 'Permissões & Tamanho', desc: 'Metadados de posse, modo e tamanho no sistema de arquivos.' },
      { label: 'Tipo de conteúdo', desc: 'Pasta, texto/código, imagem ou binário conforme detecção.' },
    ],
    apis: 'GET /api/files/list, /api/files/read, /api/files/raw; POST /api/files/create, /api/files/save (admin).',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'Falhas de leitura/escrita indicam restrição de permissão ou caminho protegido pelo fileExplorer.',
  },
  {
    id: 'security',
    name: '8. Segurança & Ataques',
    icon: ShieldAlert,
    status: 'implementado',
    summary: 'Monitoramento de tentativas de acesso, mapa geográfico de origens e bloqueio via UFW.',
    purpose: 'Auditar atividade suspeita (SSH/HTTP/scan), classificar risco e aplicar bloqueios de IP no firewall.',
    whatYouCanDo: [
      'Visualizar eventos de intrusão, distribuição horária real (com baseline fiel em zero) e mapa geográfico (SecurityAccessMap).',
      'Bloquear/desbloquear IPs no UFW e limpar histórico com perfil admin.',
      'Inspecionar estado das regras UFW e portas expostas.',
    ],
    indicators: [
      { label: 'Nível de ameaça', desc: 'Classificação baseada na frequência e severidade dos eventos recentes.' },
      { label: 'Origem & GeoIP', desc: 'IP, país/cidade estimados, serviço alvo e motivo do evento.' },
    ],
    apis: 'GET /api/security, /api/security/status, /api/security/attack-monitor; POST /api/security/block-ip, /api/security/unblock-ip, /api/security/clear-history (admin).',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'Confirme UFW ativo (sudo ufw status) e permissões de leitura do auth.log / journal pelo backend.',
  },
  {
    id: 'credentials',
    name: '9. Credenciais & APIs',
    icon: Key,
    status: 'implementado',
    summary: 'Gerenciamento centralizado de credenciais e integrações do painel.',
    purpose: 'Configurar parâmetros de autenticação do painel e integrações (AdGuard, n8n, MikroTik, Telegram e IA) sem editar JSON manualmente.',
    whatYouCanDo: [
      'Consultar estado das integrações configuradas com feedback claro em falhas de carregamento.',
      'Atualizar tokens, senhas e endpoints persistidos em configuração local não versionada.',
    ],
    indicators: [
      { label: 'Estado de configuração', desc: 'Indica campos preenchidos/mascarados para cada serviço integrado.' },
    ],
    apis: 'GET /api/credentials, POST /api/credentials (admin).',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'Alterações persistem em server-config.json/.env (não versionados). Nunca exponha segredos em commits ou logs.',
  },
  {
    id: 'processes',
    name: '10. Processos',
    icon: Cpu,
    status: 'implementado',
    summary: 'Lista de processos em execução e consumo instantâneo de CPU e memória.',
    purpose: 'Identificar processos com maior consumo de recursos e apoiar diagnóstico operacional em tempo real.',
    whatYouCanDo: [
      'Listar e filtrar processos por nome, usuário ou PID.',
      'Ordenar por uso de CPU ou RAM e acompanhar resumo no topo.',
    ],
    indicators: [
      { label: 'PID / Usuário', desc: 'Identificador e usuário proprietário do processo.' },
      { label: 'CPU % / Memória', desc: 'Consumo percentual e residente reportado pelo sistema.' },
    ],
    apis: 'GET /api/processes.',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'Dados ausentes podem indicar falha temporária do coletor ou restrição de leitura em /proc.',
  },
  {
    id: 'services',
    name: '11. Serviços',
    icon: ShieldCheck,
    status: 'implementado',
    summary: 'Status dos serviços/daemons do servidor e card resumido do roteador MikroTik.',
    purpose: 'Exibir o estado operacional dos serviços críticos instalados no host.',
    whatYouCanDo: [
      'Ver status (online/offline/erro), inicialização no boot, portas e detalhes da unidade systemd.',
      'Acompanhar o resumo do MikroTik e copiar comandos systemctl prontos para diagnóstico.',
    ],
    indicators: [
      { label: 'ONLINE / OFFLINE', desc: 'Estado detectado via systemd/porta/processo pelo servicesMonitor.' },
      { label: 'Boot habilitado', desc: 'Indica se a unidade está configurada com systemctl enable.' },
    ],
    apis: 'GET /api/services e GET /api/mikrotik/status. Monitora OpenSSH (22), AdGuardHome (53, 8081), Server Panel (3000), Nginx (80, 443), Cron, systemd-resolved (53), UFW, Docker e Tailscale.',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'Use: sudo systemctl status <unidade> --no-pager e sudo journalctl -u <unidade> -n 80.',
  },
  {
    id: 'network',
    name: '12. Rede & MAC',
    icon: Network,
    status: 'implementado',
    summary: 'Interfaces de rede, Wi-Fi (wlo1), escaneamento e consulta de fabricante por MAC (OUI).',
    purpose: 'Inspecionar endereçamento do host, sinal Wi-Fi, conexões ativas e resolver vendors OUI.',
    whatYouCanDo: [
      'Ver interfaces e endereços IPv4/IPv6 (wlo1, tailscale0, docker0, bridges) e métricas de link.',
      'Escanear redes Wi-Fi vizinhas e conectar via netplan (admin).',
      'Consultar fabricante de endereços MAC (lookup OUI).',
    ],
    indicators: [
      { label: 'Interfaces ativas', desc: 'Estado UP/DOWN, IP, máscara e taxa de tráfego.' },
      { label: 'Fabricante (OUI)', desc: 'Identificação do fabricante pelo prefixo MAC (MACs aleatórios/privados não possuem vendor público).' },
    ],
    apis: 'GET /api/network, GET /api/wifi, POST /api/wifi/scan, POST /api/wifi/connect (admin); GET /api/mac-vendor/:mac.',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'MAC localmente administrado (bit LAA) não possui vendor OUI registrado.',
  },
  {
    id: 'logs',
    name: '13. Logs do Sistema',
    icon: ScrollText,
    status: 'implementado',
    summary: 'Visualização unificada de logs do systemd/journal do Ubuntu e do RouterOS MikroTik.',
    purpose: 'Apoiar diagnóstico rápido de falhas, reinícios de serviço e eventos de rede.',
    whatYouCanDo: [
      'Filtrar registros por origem/serviço (systemd, nginx, kernel, painel e RouterOS via API 8728).',
      'Pesquisar mensagens por texto e acompanhar eventos recentes.',
    ],
    indicators: [
      { label: 'Severidade', desc: 'Classificação do evento (info, warn, error) quando fornecida pela fonte.' },
      { label: 'Origem', desc: 'Serviço ou dispositivo emissor do registro.' },
    ],
    apis: 'GET /api/logs (fontes locais/journald) e GET /api/mikrotik/logs (RouterOS /log).',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'Se vazio, confirme permissões do serviço para ler systemd-journald ou conectividade com a API 8728.',
  },
  {
    id: 'n8n',
    name: '14. n8n Workflows',
    icon: GitBranch,
    status: 'implementado',
    summary: 'Monitoramento e controle de workflows do n8n em execução via Docker.',
    purpose: 'Acompanhar disponibilidade do container n8n e ativar/pausar workflows pela interface do painel.',
    whatYouCanDo: [
      'Verificar conectividade com a instância n8n (:5678) e validade da chave API.',
      'Listar workflows e alternar o estado ativo/inativo quando permitido.',
    ],
    indicators: [
      { label: 'Online / API conectada', desc: 'Disponibilidade do n8n e resposta autenticada da API REST.' },
      { label: 'Workflows ativos', desc: 'Contagem e status individual de cada fluxo cadastrado.' },
    ],
    apis: 'GET /api/n8n/status; POST /api/n8n/config, POST /api/n8n/workflows/:id/toggle (admin). Container em http://127.0.0.1:5678.',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'Confira container: docker ps --filter name=n8n e a chave API em Credenciais & APIs.',
  },
  {
    id: 'commands',
    name: '15. Terminal & Shell',
    icon: Terminal,
    status: 'implementado',
    summary: 'Terminal bash interativo no navegador para execução de comandos no servidor.',
    purpose: 'Permitir operações administrativas e manutenção diretamente pelo painel web.',
    whatYouCanDo: [
      'Executar comandos bash livres, pipelines e scripts administrativos com histórico local.',
      'Visualizar stdout, stderr, código de saída e tempo de execução.',
      'Usar presets rápidos de diagnóstico do servidor.',
    ],
    indicators: [
      { label: 'Diretório de trabalho (CWD)', desc: 'Rastreamento persistente de pasta entre execuções (suporte a cd).' },
      { label: 'Código de saída', desc: 'Status numérico de retorno do processo executado.' },
    ],
    apis: 'POST /api/terminal/exec (admin).',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'Erros de permissão ou timeout aparecem diretamente no stderr; verifique limites no terminalRunner.',
  },
  {
    id: 'system',
    name: '16. Sistema',
    icon: Server,
    status: 'implementado',
    summary: 'Detalhes do sistema operacional Ubuntu, kernel, hostname, fuso horário e hardware.',
    purpose: 'Consultar identidade do host, relógio em tempo real no fuso do servidor, partições e recursos disponíveis.',
    whatYouCanDo: [
      'Conferir distribuição, kernel, hostname, arquitetura, IP local e fuso horário real.',
      'Validar uptime e horário sincronizado do servidor a cada segundo.',
    ],
    indicators: [
      { label: 'OS / Kernel', desc: 'Distribuição Ubuntu e versão do kernel Linux em execução.' },
      { label: 'Horário do servidor', desc: 'Calculado com offset real recebido do backend e timezone do sistema.' },
    ],
    apis: 'GET /api/system.',
    permissions: 'Exclusivo para administrador.',
    troubleshooting: 'Caso o horário não atualize, reinicie o painel (sudo systemctl restart server-panel) e valide NTP no host.',
  },
  {
    id: 'documentation',
    name: '17. Documentação',
    icon: BookOpen,
    status: 'implementado',
    summary: 'Manual técnico-operacional vivo do painel, arquitetura e procedimentos.',
    purpose: 'Centralizar referência fiel das abas, maturidade das funcionalidades, arquitetura, APIs e comandos de operação.',
    whatYouCanDo: [
      'Explorar o diagrama interativo de arquitetura com zoom, camadas e detalhes por módulo.',
      'Distinguir funcionalidades Implementadas, Experimentais e Planejadas em cada aba.',
      'Copiar comandos de atualização segura, diagnóstico e rollback.',
    ],
    indicators: [
      { label: 'Matriz de Maturidade', desc: 'Classificação transparente do estágio atual de cada recurso do painel.' },
    ],
    apis: 'N/A (documentação versionada no frontend).',
    permissions: 'Disponível na seção administrativa (conforme configuração da barra lateral).',
    troubleshooting: 'Após atualizar o painel, faça hard refresh (Ctrl+F5) para carregar a versão mais recente.',
  },
];

const MATURITY_SUMMARY: { status: MaturityStatus; title: string; items: string[] }[] = [
  {
    status: 'implementado',
    title: 'Em produção (16 módulos principais)',
    items: [
      'Telemetria em tempo real (Visão Geral, Monitoramento, Processos, Serviços, Sistema, Rede & MAC).',
      'AdGuard Home: métricas acumuladas × janela temporal (DualQueryChart), logs e painel nativo via proxy.',
      'Ping/Latência com origem selecionável (Ubuntu ou MikroTik), perda real e histórico por destino.',
      'MikroTik Network Center (topologia, bloqueio MAC, DHCP fixo, ping/traceroute/DNS e histórico SQLite).',
      'Segurança & Ataques (UFW, GeoIP, SecurityAccessMap), Arquivos, Credenciais, Logs, n8n e Terminal.',
    ],
  },
  {
    status: 'experimental',
    title: 'Experimental (sujeito a hardware/API externa)',
    items: [
      'Câmeras IP: stream live MJPEG com seleção HD/SD (padrão HD) e zoom digital; inspeção ONVIF e sondagem proprietária LED/SD.',
      'AdGuard IA: classificação automática/em lote de domínios com persistência em SQLite local.',
      'Fallback opcional em Python FastAPI (:8000, diretório backend/) mantido apenas como alternativa leve.',
    ],
  },
  {
    status: 'planejado',
    title: 'Planejado (não ativo na versão atual)',
    items: [
      'Zoom óptico/PTZ via protocolo da câmera (atualmente zoom digital no player) e replay de gravações microSD quando exposto.',
      'Gravação contínua NVR de câmeras diretamente no servidor Ubuntu (desabilitada por projeto).',
      'Contabilização histórica de banda por aplicação/L7 no MikroTik além das filas e interfaces atuais.',
    ],
  },
];

const SECTIONS: { id: SectionId; label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: 'overview', label: 'Visão Geral & Maturidade' },
  { id: 'tabs', label: 'Abas (1-17)' },
  { id: 'ops', label: 'Operação & Recuperação' },
  { id: 'update', label: 'Atualização' },
];

const UPDATE_CMD =
  'cd /opt/server-panel && git fetch origin main && git checkout main && git pull origin main && chmod +x deploy-update.sh && ./deploy-update.sh';

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback abaixo
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

const MaturityBadge: React.FC<{ status: MaturityStatus }> = ({ status }) => {
  const meta = MATURITY_META[status];
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.cls}`}>
      <Icon className="w-3 h-3" />
      {meta.label}
    </span>
  );
};

const Panel: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] ${className}`}>
    {children}
  </div>
);

export const DocumentationTab: React.FC = () => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<SectionId>('all');
  const [expandedTab, setExpandedTab] = useState<string | null>('overview');
  const [statusFilter, setStatusFilter] = useState<'all' | MaturityStatus>('all');

  const filteredTabs = useMemo(
    () => TABS_DOCUMENTATION.filter((t) => statusFilter === 'all' || t.status === statusFilter),
    [statusFilter]
  );

  const counts = useMemo(() => ({
    implementado: TABS_DOCUMENTATION.filter((t) => t.status === 'implementado').length,
    experimental: TABS_DOCUMENTATION.filter((t) => t.status === 'experimental').length,
    planejado: TABS_DOCUMENTATION.filter((t) => t.status === 'planejado').length,
  }), []);

  const copy = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (!ok) return;
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      <Panel>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/[0.1] border border-white/[0.18] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-[#E5E7EB]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-black font-title text-white">Manual Operacional &amp; Documentação Técnica</h1>
              <p className="text-xs text-[#A1A7B3] font-medium">
                samuelserver • Ubuntu Server • Node.js/Express (:3000) • Nginx • AdGuard Home • MikroTik • Docker/n8n • Tailscale
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-[#E5E7EB] bg-white/[0.08] border border-white/[0.14] px-3 py-1.5 rounded-xl self-start sm:self-auto shrink-0">
            Revisão: {LAST_REVIEW}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-3 text-xs">
          <span className="text-[#A1A7B3] font-bold mr-1">Seções:</span>
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              onClick={() => setActiveSection(s.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border font-bold transition-colors cursor-pointer ${
                activeSection === s.id
                  ? 'bg-white/[0.18] text-white border-white/[0.28]'
                  : 'bg-white/[0.06] text-[#A1A7B3] hover:text-white border-white/[0.12]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </Panel>

      {(activeSection === 'all' || activeSection === 'update') && (
        <Panel className="space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.1] flex-wrap gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="w-4 h-4 text-[#E5E7EB] shrink-0" />
              <h2 className="text-xs font-black font-title uppercase tracking-wider text-white">
                Atualização Segura (backup, build, deploy, health-check, rollback)
              </h2>
            </div>
            <button
              onClick={() => void copy(UPDATE_CMD, 'update')}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold bg-white/[0.16] hover:bg-white/[0.24] text-white border border-white/[0.24] transition-colors cursor-pointer shrink-0"
            >
              {copiedKey === 'update' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar comando</span>
                </>
              )}
            </button>
          </div>

          <p className="text-xs text-[#A1A7B3]">
            Execute em <code className="font-mono font-bold text-white">samuelserver</code> como usuário com sudo. O script preserva configs locais
            (<code className="font-mono font-bold text-white">.env</code>/<code className="font-mono font-bold text-white">server-config.json</code>),
            cria backup em <code className="font-mono font-bold text-white">/var/backups/server-panel</code>, compila e publica em{' '}
            <code className="font-mono font-bold text-white">/var/www/server-panel</code>, valida nginx/API e faz rollback em falha.
          </p>

          <pre className="p-4 rounded-xl bg-[#0D0F13]/90 border border-white/[0.12] text-xs font-mono font-bold text-[#E5E7EB] overflow-x-auto">
            {UPDATE_CMD}
          </pre>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              ['1. Backup', 'Snapshot em /var/backups/server-panel e .bak'],
              ['2. Sync & Build', 'git pull + npm install/build (frontend e dist/server.cjs)'],
              ['3. Publicação', 'Copia dist para /var/www/server-panel, nginx -t, restart/reload'],
              ['4. Validação', 'Health-check API e rollback automático em erro'],
            ].map(([title, desc]) => (
              <div key={title} className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                <span className="font-bold text-white block">{title}</span>
                <p className="text-[#A1A7B3] mt-0.5 font-sans">{desc}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {(activeSection === 'all' || activeSection === 'overview') && (
        <Panel className="space-y-4">
          <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.1]">
            <Layers className="w-5 h-5 text-[#7DD3FC] shrink-0" />
            <h2 className="text-xs font-black font-title uppercase tracking-wider text-white">Visão Geral da Arquitetura &amp; Maturidade</h2>
          </div>

          <ArchitectureDiagram />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] space-y-2">
              <h3 className="font-bold text-sm text-white flex items-center gap-2"><Server className="w-4 h-4 text-[#E5E7EB]" />Stack e execução</h3>
              <p className="text-[#A1A7B3] leading-relaxed">
                Frontend React + Vite (SPA com 17 abas) servido pelo Nginx a partir de <code className="font-mono text-white">/var/www/server-panel</code>.
                Backend Node.js/Express (<code className="font-mono text-white">server.ts</code> / <code className="font-mono text-white">dist/server.cjs</code>)
                na porta <b>3000</b> com persistência local em SQLite/JSON (<code className="font-mono text-white">data/</code>) e{' '}
                <code className="font-mono text-white">server-config.json</code>.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] space-y-2">
              <h3 className="font-bold text-sm text-white flex items-center gap-2"><Network className="w-4 h-4 text-[#6EE7B7]" />Proxy e integrações</h3>
              <p className="text-[#A1A7B3] leading-relaxed">
                Nginx publica o painel e faz proxy de <code className="font-mono text-white">/api/</code> para{' '}
                <code className="font-mono text-white">127.0.0.1:3000</code> e <code className="font-mono text-white">/adguard-api/</code> para{' '}
                <code className="font-mono text-white">127.0.0.1:8081</code>. Integra MikroTik (:8728), Câmeras RTSP/ONVIF, AdGuard Home (:53/:8081) e n8n em Docker (:5678).
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.1] space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Matriz de Maturidade: Implementado × Experimental × Planejado</h3>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
              {MATURITY_SUMMARY.map((block) => {
                const meta = MATURITY_META[block.status];
                const Icon = meta.icon;
                return (
                  <div key={block.status} className="p-3.5 rounded-xl bg-white/[0.04] border border-white/[0.1] space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${meta.cls}`}>
                        <Icon className="w-3.5 h-3.5" />
                        {meta.label}
                      </span>
                      <span className="text-[11px] font-bold text-white">{block.title}</span>
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-[#A1A7B3] leading-relaxed">
                      {block.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.1] space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Identidade e conectividade do host</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
              <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]"><span className="text-[#9CA3AF] text-[10px] block font-bold">Hostname</span><span className="font-bold text-sm text-white">samuelserver</span></div>
              <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]"><span className="text-[#9CA3AF] text-[10px] block font-bold">IPv4 LAN (wlo1)</span><span className="font-bold text-sm text-white">192.168.100.23/24</span></div>
              <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]"><span className="text-[#9CA3AF] text-[10px] block font-bold">Tailscale</span><span className="text-[#7DD3FC] font-bold text-sm">100.97.208.102</span></div>
              <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]"><span className="text-[#9CA3AF] text-[10px] block font-bold">Backend Principal</span><span className="text-[#6EE7B7] font-bold text-[11px]">Node.js :3000 (Fallback Py :8000)</span></div>
            </div>
            <p className="text-xs text-[#A1A7B3]">
              <b>Serviços monitorados:</b> OpenSSH (22), AdGuard Home (53, 8081), Server Panel (3000), Nginx (80, 443), Cron, systemd-resolved (53), UFW, Docker e Tailscale
              (além da aba n8n Workflows para o container Docker :5678 e card MikroTik RouterOS :8728).
            </p>
          </div>
        </Panel>
      )}

      {(activeSection === 'all' || activeSection === 'tabs') && (
        <Panel className="space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.1] flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#E5E7EB] shrink-0" />
              <h2 className="text-xs font-black font-title uppercase tracking-wider text-white">Manual das Abas (1–17, ordem real do painel)</h2>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              {([
                { id: 'all' as const, label: `Todas (${TABS_DOCUMENTATION.length})` },
                { id: 'implementado' as const, label: `Implementado (${counts.implementado})` },
                { id: 'experimental' as const, label: `Experimental (${counts.experimental})` },
                { id: 'planejado' as const, label: `Planejado (${counts.planejado})` },
              ]).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setStatusFilter(f.id)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border font-bold transition-colors cursor-pointer ${
                    statusFilter === f.id
                      ? 'bg-white/[0.18] text-white border-white/[0.28]'
                      : 'bg-white/[0.05] text-[#A1A7B3] hover:text-white border-white/[0.1]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTabs.length === 0 ? (
            <div className="p-6 rounded-xl bg-white/[0.03] border border-white/[0.1] text-center space-y-2">
              <p className="text-xs text-[#A1A7B3]">
                Nenhuma aba inteira está classificada como <b className="text-white">Planejado</b>; itens planejados individuais (zoom óptico, gravação NVR e banda L7) estão detalhados na Matriz de Maturidade acima.
              </p>
              <button
                onClick={() => setStatusFilter('all')}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/[0.12] hover:bg-white/[0.2] text-white text-xs font-bold border border-white/[0.2] cursor-pointer"
              >
                Mostrar todas as abas
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTabs.map((tab) => {
                const Icon = tab.icon;
                const open = expandedTab === tab.id;
                return (
                  <div key={tab.id} className="rounded-xl border border-white/[0.12] bg-white/[0.03] overflow-hidden">
                    <button
                      onClick={() => setExpandedTab(open ? null : tab.id)}
                      className="w-full p-3.5 bg-white/[0.04] hover:bg-white/[0.08] text-left flex items-center justify-between flex-wrap sm:flex-nowrap gap-2.5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-[#E5E7EB]" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold font-title text-sm text-white">{tab.name}</span>
                            <MaturityBadge status={tab.status} />
                          </div>
                          <span className="text-xs text-[#A1A7B3] font-medium block mt-0.5">{tab.summary}</span>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-bold bg-white/[0.08] text-[#E5E7EB] px-2.5 py-1.5 rounded-lg border border-white/[0.14] shrink-0">
                        {open ? 'Recolher ▲' : 'Detalhes ▼'}
                      </span>
                    </button>

                    {open && (
                      <div className="p-3.5 sm:p-4 space-y-3.5 text-xs border-t border-white/[0.1]">
                        {tab.statusNote && (
                          <div className="px-3 py-2 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#FDE68A] font-medium">
                            Observação de maturidade: {tab.statusNote}
                          </div>
                        )}

                        <div>
                          <strong className="text-[#A1A7B3] uppercase tracking-wider block mb-1">Finalidade</strong>
                          <p className="leading-relaxed bg-white/[0.045] p-2.5 rounded-lg border border-white/[0.1] text-[#E5E7EB]">{tab.purpose}</p>
                        </div>

                        <div>
                          <strong className="text-[#A1A7B3] uppercase tracking-wider block mb-1">O que você pode fazer</strong>
                          <ul className="list-disc pl-5 space-y-1 text-[#D1D5DB]">
                            {tab.whatYouCanDo.map((item) => <li key={item}>{item}</li>)}
                          </ul>
                        </div>

                        <div>
                          <strong className="text-[#A1A7B3] uppercase tracking-wider block mb-1">Indicadores</strong>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {tab.indicators.map((ind) => (
                              <div key={ind.label} className="p-2.5 rounded-lg bg-white/[0.045] border border-white/[0.1]">
                                <span className="font-bold text-white block">{ind.label}</span>
                                <span className="text-[#A1A7B3]">{ind.desc}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/[0.1] font-mono text-[11px]">
                          <div className="p-2.5 rounded-lg bg-[#38BDF8]/12 border border-[#38BDF8]/30 text-[#7DD3FC] min-w-0">
                            <strong className="block text-[10px] uppercase">APIs / Fonte</strong>
                            <span className="text-[#E5E7EB] font-medium break-words break-all sm:break-words">{tab.apis}</span>
                          </div>
                          <div className="p-2.5 rounded-lg bg-[#22C55E]/12 border border-[#22C55E]/30 text-[#6EE7B7] min-w-0">
                            <strong className="block text-[10px] uppercase">Permissões</strong>
                            <span className="text-[#E5E7EB] font-medium break-words">{tab.permissions}</span>
                          </div>
                          <div className="p-2.5 rounded-lg bg-[#EF4444]/12 border border-[#EF4444]/30 text-[#FCA5A5] min-w-0">
                            <strong className="block text-[10px] uppercase">Diagnóstico</strong>
                            <span className="text-[#E5E7EB] font-medium break-words">{tab.troubleshooting}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      )}

      {(activeSection === 'all' || activeSection === 'ops') && (
        <Panel className="space-y-4">
          <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.1]">
            <Terminal className="w-5 h-5 text-[#6EE7B7] shrink-0" />
            <h2 className="text-xs font-black font-title uppercase tracking-wider text-white">Operação &amp; Recuperação</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs font-mono">
            <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] space-y-2">
              <span className="font-bold text-sm font-sans text-white flex items-center gap-1.5"><Shield className="w-4 h-4 text-[#E5E7EB]" />AdGuard Home</span>
              <pre className="p-2.5 rounded-lg bg-[#0D0F13]/90 border border-white/[0.12] text-[11px] text-[#E5E7EB] overflow-x-auto">{`sudo systemctl status AdGuardHome --no-pager\nsudo systemctl restart AdGuardHome\ncurl -I http://127.0.0.1:8081/`}</pre>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] space-y-2">
              <span className="font-bold text-sm font-sans text-white flex items-center gap-1.5"><Globe className="w-4 h-4 text-[#7DD3FC]" />Nginx &amp; Painel</span>
              <pre className="p-2.5 rounded-lg bg-[#0D0F13]/90 border border-white/[0.12] text-[11px] text-[#E5E7EB] overflow-x-auto">{`sudo nginx -t && sudo systemctl reload nginx\nsudo systemctl status server-panel --no-pager\ncurl -s -o /dev/null -w '%{http_code}\\n' http://127.0.0.1:3000/api/health`}</pre>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] space-y-2">
              <span className="font-bold text-sm font-sans text-white flex items-center gap-1.5"><GitBranch className="w-4 h-4 text-[#FDE68A]" />n8n (Docker)</span>
              <pre className="p-2.5 rounded-lg bg-[#0D0F13]/90 border border-white/[0.12] text-[11px] text-[#E5E7EB] overflow-x-auto">{`docker ps --filter name=n8n\ncd /home/samuel/n8n && docker compose ps\n# reinício: docker compose restart n8n`}</pre>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] space-y-2">
              <span className="font-bold text-sm font-sans text-white flex items-center gap-1.5"><RotateCcw className="w-4 h-4 text-[#FCA5A5]" />Deploy manual / rollback</span>
              <pre className="p-2.5 rounded-lg bg-[#0D0F13]/90 border border-white/[0.12] text-[11px] text-[#E5E7EB] overflow-x-auto">{`# publicar dist já compilada\nsudo cp -a dist/. /var/www/server-panel/ && sudo chown -R www-data:www-data /var/www/server-panel\nsudo nginx -t && sudo systemctl restart server-panel && sudo systemctl reload nginx\n# rollback: restaurar backup em /var/backups/server-panel`}</pre>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-xs text-[#FDE68A] flex gap-2">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              <b>Segurança:</b> <code className="font-mono">.env</code> e <code className="font-mono">server-config.json</code> contêm segredos e não devem ser commitados.
              Não exponha senhas/tokens/cookies em logs. Acesso SSH: usuário <code className="font-mono">samuel</code> (LAN 192.168.100.23, Tailscale 100.97.208.102).
            </p>
          </div>
        </Panel>
      )}
    </div>
  );
};
