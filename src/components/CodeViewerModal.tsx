import React, { useState } from 'react';
import { X, Copy, Check, Terminal } from 'lucide-react';

interface CodeViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  serverIp?: string;
}

export const CodeViewerModal: React.FC<CodeViewerModalProps> = ({
  isOpen,
  onClose,
  serverIp = 'SEU_IP'
}) => {
  const [activeTab, setActiveTab] = useState<'install' | 'curl' | 'systemd' | 'env' | 'readme'>('install');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch { return false; }
  };

  const copyToClipboard = (text: string, key: string) => {
    void copyTextSafe(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const installScriptCmd = `# Execute no seu Ubuntu Server via SSH:
git clone https://github.com/seu-usuario/server-monitor.git
cd server-monitor
chmod +x install.sh
sudo ./install.sh`;

  const curlTestCmd = `# 1. Teste Health Check público:
curl -i http://${serverIp}:8000/api/health

# 2. Teste autenticado com Basic Auth:
curl -u "admin:sua_senha" http://${serverIp}:8000/api/system

# 3. Teste processos:
curl -u "admin:sua_senha" "http://${serverIp}:8000/api/processes?sort_by=cpu&limit=20"

# 4. Verificar porta aberta no Ubuntu:
sudo ss -tulpn | grep 8000`;

  const systemdServiceText = `[Unit]
Description=Server Monitor - Backend API de Telemetria
After=network.target network-online.target
Wants=network-online.target

[Service]
Type=simple
User=root
Group=root
WorkingDirectory=/opt/server-monitor
EnvironmentFile=/opt/server-monitor/.env
ExecStart=/opt/server-monitor/venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 --workers 1
Restart=always
RestartSec=5s
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true

[Install]
WantedBy=multi-user.target`;

  const envExampleText = `# /opt/server-monitor/.env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=alterar_esta_senha_super_segura
API_KEY=chave_secreta_opcional_para_api
HOST=0.0.0.0
PORT=8000
CORS_ORIGINS=*
ADGUARD_URL=http://127.0.0.1:8081
ADGUARD_USERNAME=
ADGUARD_PASSWORD=`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm select-none glass-backdrop-enter">
      <div className="relative w-full max-w-3xl rounded-t-2xl sm:rounded-2xl bg-[#191C22]/95 backdrop-blur-md border border-b-0 sm:border-b border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] text-[#F3F4F6] overflow-hidden flex flex-col max-h-[90dvh] glass-modal-enter">
        <div className="sm:hidden flex justify-center pt-2 pb-1 shrink-0 bg-white/[0.04]">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-5 py-3 border-b border-white/[0.1] bg-white/[0.04] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Terminal className="w-5 h-5 text-[#E5E7EB] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold font-title text-[#F3F4F6] truncate">Instalação e scripts do Ubuntu Server</h2>
              <p className="text-xs text-[#A1A7B3] truncate">Comandos operacionais para o servidor</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#F3F4F6] hover:bg-[#EF4444]/30 hover:text-white border border-white/[0.14] glass-press shrink-0"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-3.5 sm:px-5 pt-3 pb-2.5 border-b border-white/[0.1] bg-white/[0.03] text-xs font-mono overflow-x-auto shrink-0">
          {[
            { id: 'install', label: 'Instalador (install.sh)' },
            { id: 'curl', label: 'Comandos curl' },
            { id: 'systemd', label: 'systemd service' },
            { id: 'env', label: '.env de configuração' },
            { id: 'readme', label: 'Guia HTTPS' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-xl font-bold glass-press whitespace-nowrap border ${
                activeTab === t.id
                  ? 'bg-white/[0.2] text-white border-white/[0.3]'
                  : 'bg-white/[0.05] text-[#D1D5DB] border-white/[0.12] hover:bg-white/[0.12]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-3.5 sm:p-5 overflow-y-auto overscroll-contain space-y-3.5 font-mono text-xs">
          {activeTab === 'install' && (
            <div className="space-y-3">
              <div className="p-3 bg-white/[0.05] border border-white/[0.1] rounded-xl text-[#D1D5DB] font-sans text-xs">
                O arquivo <code className="font-mono bg-white/[0.1] px-1.5 py-0.5 rounded border border-white/[0.14] text-white font-bold">install.sh</code> cria o venv em <code className="font-mono bg-white/[0.1] px-1.5 py-0.5 rounded border border-white/[0.14] text-white font-bold">/opt/server-monitor</code>, instala as dependências do FastAPI e configura o serviço systemd.
              </div>

              <div>
                <div className="flex items-center justify-between flex-wrap gap-2 text-[#A1A7B3] text-xs mb-1.5 font-sans font-semibold">
                  <span className="min-w-0">Comando de instalação no Ubuntu:</span>
                  <button
                    onClick={() => copyToClipboard(installScriptCmd, 'install')}
                    className="min-h-[36px] sm:min-h-0 flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-[#F3F4F6] glass-press border border-white/[0.14] font-bold shrink-0"
                  >
                    {copiedKey === 'install' ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'install' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3.5 bg-black/40 rounded-xl border border-white/[0.1] text-[#E5E7EB] overflow-x-auto leading-relaxed">
                  {installScriptCmd}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'curl' && (
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between flex-wrap gap-2 text-[#A1A7B3] text-xs mb-1.5 font-sans font-semibold">
                  <span className="min-w-0">Comandos de teste no terminal:</span>
                  <button
                    onClick={() => copyToClipboard(curlTestCmd, 'curl')}
                    className="min-h-[36px] sm:min-h-0 flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-[#F3F4F6] glass-press border border-white/[0.14] font-bold shrink-0"
                  >
                    {copiedKey === 'curl' ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'curl' ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="p-3.5 bg-black/40 rounded-xl border border-white/[0.1] text-[#E5E7EB] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  {curlTestCmd}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'systemd' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2 text-[#A1A7B3] text-xs font-sans font-semibold mb-1">
                <span className="min-w-0 break-all">Arquivo <code className="text-[#F3F4F6] font-mono font-bold">/etc/systemd/system/server-monitor.service</code>:</span>
                <button
                  onClick={() => copyToClipboard(systemdServiceText, 'systemd')}
                  className="min-h-[36px] sm:min-h-0 flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-[#F3F4F6] glass-press border border-white/[0.14] font-bold shrink-0"
                >
                  {copiedKey === 'systemd' ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'systemd' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <pre className="p-3.5 bg-black/40 rounded-xl border border-white/[0.1] text-[#E5E7EB] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                {systemdServiceText}
              </pre>
            </div>
          )}

          {activeTab === 'env' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2 text-[#A1A7B3] text-xs font-sans font-semibold mb-1">
                <span className="min-w-0 break-all">Arquivo <code className="text-[#F3F4F6] font-mono font-bold">/opt/server-monitor/.env</code>:</span>
                <button
                  onClick={() => copyToClipboard(envExampleText, 'env')}
                  className="min-h-[36px] sm:min-h-0 flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-[#F3F4F6] glass-press border border-white/[0.14] font-bold shrink-0"
                >
                  {copiedKey === 'env' ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'env' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <pre className="p-3.5 bg-black/40 rounded-xl border border-white/[0.1] text-[#E5E7EB] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                {envExampleText}
              </pre>
            </div>
          )}

          {activeTab === 'readme' && (
            <div className="space-y-3 font-sans text-xs text-[#D1D5DB]">
              <div className="p-3.5 bg-white/[0.05] rounded-xl border border-white/[0.1] space-y-2">
                <h4 className="font-bold font-title text-[#F3F4F6]">Configurando HTTPS com Nginx & Certbot</h4>
                <pre className="p-3 bg-black/40 rounded-xl border border-white/[0.1] font-mono text-xs text-[#E5E7EB] overflow-x-auto">
{`sudo apt install -y nginx certbot python3-certbot-nginx
sudo certbot --nginx -d monitor.seudominio.com`}
                </pre>
              </div>
            </div>
          )}
        </div>

        <div className="px-3.5 sm:px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-3 border-t border-white/[0.1] bg-white/[0.04] flex items-center justify-end shrink-0">
          <button
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-[#F3F4F6] font-bold text-xs glass-press border border-white/[0.16]"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
