import React, { useState, useEffect } from 'react';
import { 
  Key, 
  Lock, 
  User, 
  Server, 
  Shield, 
  Save, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  Plus, 
  Trash2, 
  Eye, 
  EyeOff, 
  FileJson,
  Layers,
  Workflow,
  Bot
} from 'lucide-react';
import { getAuthHeaders } from '../../services/authService';

interface CustomVar {
  id: string;
  key: string;
  value: string;
  description: string;
}

interface ServerConfig {
  ubuntu: {
    user: string;
    password?: string;
    sshPort: number;
    description?: string;
  };
  adguard: {
    url: string;
    username: string;
    password?: string;
    description?: string;
  };
  auth: {
    adminUser: string;
    adminPass: string;
    userUser: string;
    userPass: string;
    description?: string;
  };
  n8n: {
    url: string;
    apiKey?: string;
    description?: string;
  };
  telegram: {
    enabled: boolean;
    botToken?: string;
    chatId?: string;
    aiModel?: string;
    notifyOnLoginFailure: boolean;
    notifyOnLoginSuccess: boolean;
    notifyOnBlockIp: boolean;
    description?: string;
  };
  ai?: {
    provider: string;
    googleApiKey?: string;
    model: string;
    description?: string;
  };
  customVariables: CustomVar[];
}

export const CredentialsTab: React.FC = () => {
  const [config, setConfig] = useState<ServerConfig | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [telegramNotice, setTelegramNotice] = useState<string | null>(null);
  const [telegramBusy, setTelegramBusy] = useState<string | null>(null);

  // Controle de visibilidade de senhas
  const [showPass, setShowPass] = useState<Record<string, boolean>>({});

  const toggleShowPass = (field: string) => {
    setShowPass(prev => ({ ...prev, [field]: !prev[field] }));
  };

  const loadCredentials = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/credentials', {
        headers: {
          'Accept': 'application/json',
          ...getAuthHeaders()
        }
      });
      if (!res.ok) {
        throw new Error(`Erro ${res.status} ao carregar credenciais.`);
      }
      const data: ServerConfig = await res.json();
      setConfig(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Falha ao ler variáveis do arquivo server-config.json.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCredentials();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setSaveSuccess(null);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/credentials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify(config)
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Erro HTTP ${res.status}`);
      }
      setSaveSuccess('Todas as credenciais e variáveis foram salvas em server-config.json com sucesso!');
      setTimeout(() => setSaveSuccess(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao gravar alterações.');
    } finally {
      setSaving(false);
    }
  };

  const addCustomVariable = () => {
    if (!config) return;
    const newVar: CustomVar = {
      id: `var_${Date.now()}`,
      key: 'NOVA_VARIAVEL',
      value: '',
      description: 'Descrição da variável'
    };
    setConfig({
      ...config,
      customVariables: [...(config.customVariables || []), newVar]
    });
  };

  const updateCustomVariable = (id: string, field: 'key' | 'value' | 'description', val: string) => {
    if (!config) return;
    const updated = config.customVariables.map(v => {
      if (v.id === id) {
        return { ...v, [field]: val };
      }
      return v;
    });
    setConfig({ ...config, customVariables: updated });
  };

  const removeCustomVariable = (id: string) => {
    if (!config) return;
    const filtered = config.customVariables.filter(v => v.id !== id);
    setConfig({ ...config, customVariables: filtered });
  };

  const testTelegram = async (mode: 'test' | 'updates' | 'status') => {
    setTelegramNotice(null);
    setTelegramBusy(mode);
    try {
      if (mode === 'updates') {
        const res = await fetch('/api/telegram/updates', { headers: { 'Accept': 'application/json', ...getAuthHeaders() } });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `Erro ${res.status}`);
        const chats = Array.isArray(data.chats) ? data.chats : [];
        if (chats.length === 0) {
          setTelegramNotice('Nenhum chat detectado ainda. Envie /start para @SAMUEL_MIKROBOT no Telegram (com o bot ativado) — ele deve responder o menu e vincular automaticamente. Depois recarregue/salve se necessário.');
        } else {
          const first = chats[0];
          setConfig(prev => prev ? { ...prev, telegram: { ...prev.telegram, chatId: String(first.id) } } : prev);
          const list = chats.map((c: any) => `${c.id}${c.username ? ' (@'+c.username+')' : ''}${c.title ? ' - '+c.title : ''}`).join(', ');
          setTelegramNotice(`Chats detectados: ${list}. Primeiro chatId preenchido (salve para persistir).`);
        }
      } else if (mode === 'test') {
        const res = await fetch('/api/telegram/test', { method: 'POST', headers: { 'Accept': 'application/json', ...getAuthHeaders() } });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `Erro ${res.status}`);
        setTelegramNotice('Mensagem de teste enviada com sucesso no Telegram. Verifique seu chat.');
      } else {
        const res = await fetch('/api/telegram/status', { headers: { 'Accept': 'application/json', ...getAuthHeaders() } });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || `Erro ${res.status}`);
        setTelegramNotice(`Conexão: ${data.connection}${data.bot?.username ? ' (@'+data.bot.username+')' : ''}${data.chatId ? ' | chatId: '+data.chatId : ' | chatId não configurado'}`);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Falha na operação do Telegram.');
    } finally {
      setTelegramBusy(null);
    }
  };

  if (loading && !config) {
    return (
      <div className="py-24 text-center text-[#A1A7B3] flex flex-col items-center gap-3">
        <RefreshCw className="w-6 h-6 animate-spin text-[#E5E7EB]" />
        <span className="font-mono text-xs font-bold">Carregando arquivo server-config.json...</span>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="p-6 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-[#EF4444]/35 text-[#F3F4F6] space-y-3 font-sans">
        <div className="flex items-center gap-2 text-[#FCA5A5] font-bold text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>Falha ao carregar credenciais do servidor</span>
        </div>
        <p className="text-xs font-mono text-[#D1D5DB]">{errorMsg || 'Arquivo server-config.json indisponível no momento.'}</p>
        <button
          type="button"
          onClick={loadCredentials}
          className="px-4 py-2 min-h-[40px] rounded-xl bg-white/[0.14] hover:bg-white/[0.22] border border-white/[0.2] text-xs font-mono font-bold text-white inline-flex items-center gap-2 cursor-pointer transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Tentar novamente</span>
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Header */}
      <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/[0.1] border border-white/[0.18] flex items-center justify-center text-[#E5E7EB] shrink-0">
            <Key className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-black text-white font-title">
                Gerenciador de Credenciais & Variáveis
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7]">
                <FileJson className="w-3 h-3" />
                server-config.json (Sem .env)
              </span>
            </div>
            <p className="text-xs text-[#A1A7B3] font-medium mt-0.5">
              Edite senhas do Ubuntu, API do AdGuard, logins e crie novas variáveis para o servidor sem precisar configurar arquivos .env.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto justify-end shrink-0 flex-wrap">
          <button
            type="button"
            onClick={loadCredentials}
            disabled={loading}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center p-2 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-[#F3F4F6] transition-colors cursor-pointer"
            title="Recarregar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-white/[0.18] hover:bg-white/[0.26] text-white text-xs font-mono font-bold rounded-xl border border-white/[0.26] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Save className={`w-3.5 h-3.5 ${saving ? 'animate-spin' : ''}`} />
            <span>{saving ? 'Gravando no disco...' : 'Salvar Todas as Variáveis'}</span>
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-3.5 bg-[#22C55E]/15 border border-[#22C55E]/35 rounded-xl text-[#6EE7B7] font-bold text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-[#EF4444]/15 border border-[#EF4444]/35 rounded-xl text-[#FCA5A5] font-bold text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#FCA5A5] shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Grid de Seções */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. Ubuntu Server (Usuário e Senha) */}
        <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-3.5">
          <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.1]">
            <Server className="w-4 h-4 text-[#E5E7EB]" />
            <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">
              1. Ubuntu Server (Sistema Operacional)
            </h2>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
              Usuário do Ubuntu
            </label>
            <input
              type="text"
              value={config?.ubuntu.user || ''}
              onChange={(e) => setConfig(prev => prev ? { ...prev, ubuntu: { ...prev.ubuntu, user: e.target.value } } : null)}
              placeholder="samuel"
              className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
              Senha do Usuário Ubuntu
            </label>
            <div className="relative">
              <input
                type={showPass['ubuntu'] ? 'text' : 'password'}
                value={config?.ubuntu.password || ''}
                onChange={(e) => setConfig(prev => prev ? { ...prev, ubuntu: { ...prev.ubuntu, password: e.target.value } } : null)}
                placeholder="Senha de acesso local do usuário"
                className="w-full pl-3 pr-11 py-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
              />
              <button
                type="button"
                onClick={() => toggleShowPass('ubuntu')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
              >
                {showPass['ubuntu'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
              Porta SSH Padrão
            </label>
            <input
              type="number"
              value={config?.ubuntu.sshPort || 22}
              onChange={(e) => setConfig(prev => prev ? { ...prev, ubuntu: { ...prev.ubuntu, sshPort: Number(e.target.value) || 22 } } : null)}
              className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
          </div>
        </div>

        {/* 2. AdGuard Home (API & Senha) */}
        <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-3.5">
          <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.1]">
            <Shield className="w-4 h-4 text-[#6EE7B7]" />
            <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">
              2. AdGuard Home DNS (API & Autenticação)
            </h2>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
              URL do AdGuard Home (Local)
            </label>
            <input
              type="text"
              value={config?.adguard.url || ''}
              onChange={(e) => setConfig(prev => prev ? { ...prev, adguard: { ...prev.adguard, url: e.target.value } } : null)}
              placeholder="http://127.0.0.1:8081"
              className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
              Usuário da API do AdGuard
            </label>
            <input
              type="text"
              value={config?.adguard.username || ''}
              onChange={(e) => setConfig(prev => prev ? { ...prev, adguard: { ...prev.adguard, username: e.target.value } } : null)}
              placeholder="admin"
              className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
              Senha da API do AdGuard
            </label>
            <div className="relative">
              <input
                type={showPass['adguard'] ? 'text' : 'password'}
                value={config?.adguard.password || ''}
                onChange={(e) => setConfig(prev => prev ? { ...prev, adguard: { ...prev.adguard, password: e.target.value } } : null)}
                placeholder="Senha de acesso da interface web :8081"
                className="w-full pl-3 pr-11 py-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
              />
              <button
                type="button"
                onClick={() => toggleShowPass('adguard')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
              >
                {showPass['adguard'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* 3. Server Panel (Logins e Senhas do Painel Web) */}
        <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-4 md:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/[0.12] border border-white/[0.2] text-white flex items-center justify-center font-bold">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-white font-title uppercase tracking-wider">
                  3. Credenciais de Acesso ao Painel Web (Login & Senhas)
                </h2>
                <p className="text-[11px] text-[#A1A7B3] font-medium">
                  Edite aqui os usuários e senhas utilizados para autenticar na tela de login deste sistema.
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7] self-start sm:self-auto">
              <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
              Sincronização Ativa
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Conta de Administrador */}
            <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black font-title uppercase text-[#F3F4F6] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-white" />
                  Conta de Administrador (Total)
                </span>
                <span className="text-[10px] font-mono font-bold text-[#9CA3AF]">Acesso Completo</span>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
                  Usuário Administrador:
                </label>
                <input
                  type="text"
                  required
                  value={config?.auth.adminUser || ''}
                  onChange={(e) => setConfig(prev => prev ? { ...prev, auth: { ...prev.auth, adminUser: e.target.value } } : null)}
                  placeholder="admin"
                  className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono font-bold text-white focus:outline-none focus:ring-2 focus:ring-white/25"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
                  Senha do Administrador:
                </label>
                <div className="relative">
                  <input
                    type={showPass['adminPass'] ? 'text' : 'password'}
                    required
                    value={config?.auth.adminPass || ''}
                    onChange={(e) => setConfig(prev => prev ? { ...prev, auth: { ...prev.auth, adminPass: e.target.value } } : null)}
                    placeholder="Senha de acesso administrador"
                    className="w-full pl-3 pr-11 py-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono font-bold text-white focus:outline-none focus:ring-2 focus:ring-white/25"
                  />
                  <button
                    type="button"
                    onClick={() => toggleShowPass('adminPass')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
                    title={showPass['adminPass'] ? 'Ocultar senha' : 'Ver senha'}
                  >
                    {showPass['adminPass'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Conta de Usuário Padrão */}
            <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black font-title uppercase text-[#7DD3FC] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                  Conta de Usuário Padrão
                </span>
                <span className="text-[10px] font-mono font-bold text-[#9CA3AF]">Acesso de Leitura</span>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
                  Usuário Padrão:
                </label>
                <input
                  type="text"
                  required
                  value={config?.auth.userUser || ''}
                  onChange={(e) => setConfig(prev => prev ? { ...prev, auth: { ...prev.auth, userUser: e.target.value } } : null)}
                  placeholder="user"
                  className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono font-bold text-white focus:outline-none focus:ring-2 focus:ring-white/25"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
                  Senha do Usuário Padrão:
                </label>
                <div className="relative">
                  <input
                    type={showPass['userPass'] ? 'text' : 'password'}
                    required
                    value={config?.auth.userPass || ''}
                    onChange={(e) => setConfig(prev => prev ? { ...prev, auth: { ...prev.auth, userPass: e.target.value } } : null)}
                    placeholder="Senha de acesso comum"
                    className="w-full pl-3 pr-11 py-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono font-bold text-white focus:outline-none focus:ring-2 focus:ring-white/25"
                  />
                  <button
                    type="button"
                    onClick={() => toggleShowPass('userPass')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
                    title={showPass['userPass'] ? 'Ocultar senha' : 'Ver senha'}
                  >
                    {showPass['userPass'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4. n8n Automation Workflows */}
        <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-3.5">
          <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.1]">
            <Workflow className="w-4 h-4 text-[#7DD3FC]" />
            <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">
              4. n8n Workflow Automation
            </h2>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
              URL do n8n
            </label>
            <input
              type="text"
              value={config?.n8n.url || ''}
              onChange={(e) => setConfig(prev => prev ? { ...prev, n8n: { ...prev.n8n, url: e.target.value } } : null)}
              placeholder="http://127.0.0.1:5678"
              className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
              Chave de API do n8n (Token)
            </label>
            <div className="relative">
              <input
                type={showPass['n8n'] ? 'text' : 'password'}
                value={config?.n8n.apiKey || ''}
                onChange={(e) => setConfig(prev => prev ? { ...prev, n8n: { ...prev.n8n, apiKey: e.target.value } } : null)}
                placeholder="Token de autenticação n8n"
                className="w-full pl-3 pr-11 py-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
              />
              <button
                type="button"
                onClick={() => toggleShowPass('n8n')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
              >
                {showPass['n8n'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Telegram (Bot & Notificações) */}
      <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-3.5 md:col-span-2">
        <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.1] flex-wrap gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/20 text-[#7DD3FC] flex items-center justify-center border border-[#38BDF8]/35 shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">
                5. Telegram (Bot & Notificações)
              </h2>
              <p className="text-[11px] text-[#A1A7B3] font-medium">Bot interativo: menu, status, segurança e chat com IA (Google). Envie /start no Telegram após ativar.</p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 min-h-[40px] rounded-xl bg-white/[0.06] border border-white/[0.14] text-xs font-mono font-bold text-[#E5E7EB] cursor-pointer">
            <input
              type="checkbox"
              checked={config?.telegram?.enabled === true}
              onChange={(e) => setConfig(prev => prev ? { ...prev, telegram: { ...prev.telegram, enabled: e.target.checked } } : prev)}
              className="accent-white"
            />
            <span>{config?.telegram?.enabled ? 'Ativado' : 'Desativado'}</span>
          </label>
        </div>

        {telegramNotice && (
          <div className="p-2.5 bg-[#22C55E]/15 border border-[#22C55E]/35 rounded-xl text-[#6EE7B7] text-xs font-bold">{telegramNotice}</div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">Bot Token</label>
            <div className="relative">
              <input
                type={showPass['telegramToken'] ? 'text' : 'password'}
                value={config?.telegram?.botToken || ''}
                onChange={(e) => setConfig(prev => prev ? { ...prev, telegram: { ...prev.telegram, botToken: e.target.value } } : prev)}
                placeholder="123456:ABC..."
                className="w-full pl-3 pr-11 py-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
              />
              <button type="button" onClick={() => toggleShowPass('telegramToken')} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer">
                {showPass['telegramToken'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1 md:col-span-2">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">Chat ID (usuário/grupo/canal)</label>
            <input
              type="text"
              value={config?.telegram?.chatId || ''}
              onChange={(e) => setConfig(prev => prev ? { ...prev, telegram: { ...prev.telegram, chatId: e.target.value } } : prev)}
              placeholder="Ex: 123456789 ou -100..."
              className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
            <p className="text-[11px] text-[#9CA3AF]">Com o bot ativo, envie /start para @SAMUEL_MIKROBOT: ele responde com menu e vincula o chat automaticamente (se vazio). Ou use “Detectar chat”.</p>
          </div>

          <div className="space-y-1 md:col-span-2">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">Modelo de IA (Google via opencode) para o chat no Telegram</label>
            <input
              type="text"
              value={config?.telegram?.aiModel || 'google/gemini-3.5-flash'}
              onChange={(e) => setConfig(prev => prev ? { ...prev, telegram: { ...prev.telegram, aiModel: e.target.value } } : prev)}
              placeholder="google/gemini-3.5-flash"
              className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
            <p className="text-[11px] text-[#9CA3AF]">Modelo usado quando você fala com a IA pelo Telegram. Sugestões Google: google/gemini-3.5-flash, google/gemini-3.8-flash, google/gemini-3.7-flash. Em falha do Google, tenta fallback automático.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono font-bold text-[#E5E7EB]">
          <label className="flex items-center gap-2 p-2.5 min-h-[42px] rounded-xl bg-white/[0.045] border border-white/[0.12] cursor-pointer">
            <input type="checkbox" checked={config?.telegram?.notifyOnLoginFailure !== false} onChange={(e) => setConfig(prev => prev ? { ...prev, telegram: { ...prev.telegram, notifyOnLoginFailure: e.target.checked } } : prev)} className="accent-white" />
            <span>Falhas de login</span>
          </label>
          <label className="flex items-center gap-2 p-2.5 min-h-[42px] rounded-xl bg-white/[0.045] border border-white/[0.12] cursor-pointer">
            <input type="checkbox" checked={config?.telegram?.notifyOnLoginSuccess === true} onChange={(e) => setConfig(prev => prev ? { ...prev, telegram: { ...prev.telegram, notifyOnLoginSuccess: e.target.checked } } : prev)} className="accent-white" />
            <span>Logins bem-sucedidos</span>
          </label>
          <label className="flex items-center gap-2 p-2.5 min-h-[42px] rounded-xl bg-white/[0.045] border border-white/[0.12] cursor-pointer">
            <input type="checkbox" checked={config?.telegram?.notifyOnBlockIp !== false} onChange={(e) => setConfig(prev => prev ? { ...prev, telegram: { ...prev.telegram, notifyOnBlockIp: e.target.checked } } : prev)} className="accent-white" />
            <span>Bloqueio/Desbloqueio UFW</span>
          </label>
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-1">
          <button type="button" onClick={() => testTelegram('status')} disabled={!!telegramBusy} className="px-3 py-1.5 min-h-[40px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors disabled:opacity-50 cursor-pointer">
            {telegramBusy === 'status' ? 'Verificando...' : 'Verificar conexão'}
          </button>
          <button type="button" onClick={() => testTelegram('updates')} disabled={!!telegramBusy} className="px-3 py-1.5 min-h-[40px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors disabled:opacity-50 cursor-pointer">
            {telegramBusy === 'updates' ? 'Buscando...' : 'Detectar chat'}
          </button>
          <button type="button" onClick={() => testTelegram('test')} disabled={!!telegramBusy} className="px-3 py-1.5 min-h-[40px] bg-[#38BDF8]/20 hover:bg-[#38BDF8]/30 text-[#7DD3FC] border border-[#38BDF8]/35 rounded-xl text-xs font-mono font-bold transition-colors disabled:opacity-50 cursor-pointer">
            {telegramBusy === 'test' ? 'Enviando...' : 'Enviar teste'}
          </button>
          <span className="text-[11px] text-[#9CA3AF]">Salve as alterações para persistir token/chat e preferências.</span>
        </div>
      </div>

      {/* 6. IA do Painel (Google Gemini) */}
      <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.1] flex-wrap gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/20 text-[#7DD3FC] flex items-center justify-center border border-[#38BDF8]/35 shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">6. IA do Painel (Google Gemini)</h2>
              <p className="text-[11px] text-[#A1A7B3] font-medium">Usada pelo chat flutuante do painel. A chave fica salva no server-config.json (gitignored).</p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1 md:col-span-2">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">Google AI API Key (Gemini)</label>
            <div className="relative">
              <input
                type={showPass['googleApiKey'] ? 'text' : 'password'}
                value={config?.ai?.googleApiKey || ''}
                onChange={(e) => setConfig(prev => prev ? { ...prev, ai: { provider: prev.ai?.provider || 'google', model: prev.ai?.model || 'gemini-3.1-flash-lite-preview', ...prev.ai, googleApiKey: e.target.value } } : prev)}
                placeholder="AIza... ou AQ..."
                className="w-full pl-3 pr-11 py-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
              />
              <button type="button" onClick={() => toggleShowPass('googleApiKey')} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer">
                {showPass['googleApiKey'] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">Modelo Gemini</label>
            <input
              type="text"
              value={config?.ai?.model || 'gemini-3.1-flash-lite-preview'}
              onChange={(e) => setConfig(prev => prev ? { ...prev, ai: { provider: prev.ai?.provider || 'google', googleApiKey: prev.ai?.googleApiKey || '', ...prev.ai, model: e.target.value } } : prev)}
              placeholder="gemini-3.1-flash-lite-preview"
              className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
            <p className="text-[11px] text-[#9CA3AF]">Ex: gemini-3.1-flash-lite-preview, gemini-3-flash-preview, gemini-2.5-flash, gemini-2.5-pro.</p>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-mono font-bold text-[#D1D5DB]">Provider</label>
            <input
              type="text"
              value={config?.ai?.provider || 'google'}
              onChange={(e) => setConfig(prev => prev ? { ...prev, ai: { model: prev.ai?.model || 'gemini-3.1-flash-lite-preview', googleApiKey: prev.ai?.googleApiKey || '', ...prev.ai, provider: e.target.value } } : prev)}
              placeholder="google"
              className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
          </div>
        </div>
      </div>

      {/* 7. Variáveis Personalizadas Extras */}
      <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.1] flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#E5E7EB]" />
            <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">
              7. Variáveis de Sistema Personalizadas (Chave e Valor)
            </h2>
          </div>

          <button
            type="button"
            onClick={addCustomVariable}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.16] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-white" />
            <span>Adicionar Nova Variável</span>
          </button>
        </div>

        <p className="text-xs text-[#A1A7B3] font-medium leading-relaxed">
          Adicione portas de outros serviços, caminhos de pastas ou qualquer chave que você precise alterar dinamicamente.
        </p>

        <div className="space-y-2.5">
          {(!config?.customVariables || config.customVariables.length === 0) ? (
            <p className="text-xs text-[#9CA3AF] py-4 text-center font-mono">Nenhuma variável personalizada criada.</p>
          ) : (
            config.customVariables.map((v) => (
              <div key={v.id} className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="w-full sm:w-1/3">
                  <input
                    type="text"
                    value={v.key}
                    onChange={(e) => updateCustomVariable(v.id, 'key', e.target.value)}
                    placeholder="NOME_DA_VARIAVEL"
                    className="w-full p-2 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono font-bold text-white"
                  />
                </div>
                <div className="w-full sm:w-1/3">
                  <input
                    type="text"
                    value={v.value}
                    onChange={(e) => updateCustomVariable(v.id, 'value', e.target.value)}
                    placeholder="Valor"
                    className="w-full p-2 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#F3F4F6]"
                  />
                </div>
                <div className="w-full sm:w-1/3 flex items-center gap-2">
                  <input
                    type="text"
                    value={v.description}
                    onChange={(e) => updateCustomVariable(v.id, 'description', e.target.value)}
                    placeholder="Descrição breve"
                    className="w-full p-2 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono text-[#A1A7B3]"
                  />
                  <button
                    type="button"
                    onClick={() => removeCustomVariable(v.id)}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0 text-[#FCA5A5] hover:bg-[#EF4444]/15 rounded-xl border border-transparent hover:border-[#EF4444]/35 transition-colors cursor-pointer"
                    title="Excluir variável"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </form>
  );
};
