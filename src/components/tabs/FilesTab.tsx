import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Folder, 
  FileText, 
  Image as ImageIcon, 
  Video, 
  Music, 
  Code, 
  Archive, 
  File, 
  Search, 
  ArrowUp, 
  ArrowDown, 
  LayoutGrid, 
  List, 
  RefreshCw, 
  CornerLeftUp, 
  ChevronRight, 
  Eye, 
  Copy, 
  Check, 
  X, 
  AlertCircle, 
  HardDrive,
  Info,
  Calendar,
  Layers,
  FileCode,
  ShieldAlert,
  FilePlus,
  Edit3,
  Save,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCw
} from 'lucide-react';
import { FileItem, FileExplorerResponse, FileReadResponse } from '../../types';
import { fetchDirectory, fetchFileContent, fetchFileRaw, createFile, saveFile } from '../../services/fileService';

type SortField = 'name' | 'date' | 'size' | 'type';
type SortDirection = 'asc' | 'desc';

export const FilesTab: React.FC = () => {
  const [currentPath, setCurrentPath] = useState<string>('/home/samuel');
  const [data, setData] = useState<FileExplorerResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  
  // Ordenação
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // Modal de Leitura / Edição de Arquivo (Bloco de Notas)
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);
  const [fileContent, setFileContent] = useState<FileReadResponse | null>(null);
  const [readingFile, setReadingFile] = useState<boolean>(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copiedContent, setCopiedContent] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [editedText, setEditedText] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [imageZoom, setImageZoom] = useState<number>(1);
  const [imageRotation, setImageRotation] = useState<number>(0);

  // Modal de Criação de Novo Arquivo (Bloco de Notas)
  const [isCreatingModalOpen, setIsCreatingModalOpen] = useState<boolean>(false);
  const [newFileName, setNewFileName] = useState<string>('notas.txt');
  const [newFileContent, setNewFileContent] = useState<string>('');
  const [targetCreateDir, setTargetCreateDir] = useState<string>('/home/samuel');
  const [creatingFile, setCreatingFile] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const readSeqRef = useRef<number>(0);
  const previewUrlRef = useRef<string | null>(null);

  const clearPreviewUrl = () => {
    if (previewUrlRef.current) {
      try { URL.revokeObjectURL(previewUrlRef.current); } catch {}
      previewUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearPreviewUrl();
  }, []);

  const loadFolder = async (targetPath: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDirectory(targetPath);
      setData(res);
      setCurrentPath(res.currentPath);
    } catch (err: any) {
      setError(err.message || 'Falha ao carregar o diretório.');
      // Se falhar (ex: /home/samuel não existir), tenta raiz /
      if (targetPath !== '/') {
        try {
          const fallbackRes = await fetchDirectory('/');
          setData(fallbackRes);
          setCurrentPath(fallbackRes.currentPath);
          setError(null);
        } catch {}
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFolder(currentPath);
  }, []);

  const handleOpenItem = (item: FileItem) => {
    if (item.isDirectory) {
      loadFolder(item.path);
    } else {
      handleReadFile(item);
    }
  };

  const handleGoUp = () => {
    if (data?.parentPath) {
      loadFolder(data.parentPath);
    }
  };

  const handleReadFile = async (item: FileItem) => {
    const seq = ++readSeqRef.current;
    setSelectedFile(item);
    setReadingFile(true);
    setFileError(null);
    clearPreviewUrl();
    setFileContent(null);
    setCopiedContent(false);
    setImageZoom(1);
    setImageRotation(0);
    setIsEditing(false);

    try {
      if (item.typeCategory === 'image') {
        try {
          const { blob, mimeType } = await fetchFileRaw(item.path);
          if (readSeqRef.current !== seq) return;
          const url = URL.createObjectURL(blob);
          previewUrlRef.current = url;
          setFileContent({
            name: item.name,
            path: item.path,
            size: item.size,
            content: `[Imagem ${item.name}]`,
            isBinary: true,
            isImage: true,
            mimeType: mimeType || 'image/*',
            dataUrl: url,
            truncated: false,
            mtime: item.mtime
          });
          return;
        } catch {
          if (readSeqRef.current !== seq) return;
          // fallback para leitura padrão (base64/texto) se raw falhar
        }
      }

      const contentRes = await fetchFileContent(item.path);
      if (readSeqRef.current !== seq) return;
      if (contentRes.dataUrl && contentRes.dataUrl.startsWith('blob:')) {
        previewUrlRef.current = contentRes.dataUrl;
      }
      setFileContent(contentRes);
      setEditedText(contentRes.content || '');
    } catch (err: any) {
      if (readSeqRef.current !== seq) return;
      if (err.message && (err.message.includes('diretório') || err.message.includes('pasta'))) {
        setSelectedFile(null);
        loadFolder(item.path);
        return;
      }
      setFileError(err.message || 'Não foi possível ler o arquivo.');
    } finally {
      if (readSeqRef.current === seq) {
        setReadingFile(false);
      }
    }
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

  const handleCopyFileContent = () => {
    const textToCopy = isEditing ? editedText : fileContent?.content;
    if (textToCopy) {
      void copyTextSafe(textToCopy);
      setCopiedContent(true);
      setTimeout(() => setCopiedContent(false), 2000);
    }
  };

  const handleStartEdit = () => {
    if (fileContent && !fileContent.isBinary) {
      setEditedText(fileContent.content);
      setIsEditing(true);
    }
  };

  const handleSaveFileEdit = async () => {
    if (!selectedFile) return;
    setSavingEdit(true);
    setFileError(null);
    try {
      await saveFile(selectedFile.path, editedText);
      setFileContent(prev => prev ? { ...prev, content: editedText } : null);
      setIsEditing(false);
      setActionNotice(`Arquivo "${selectedFile.name}" salvo com sucesso!`);
      setTimeout(() => setActionNotice(null), 3500);
      loadFolder(currentPath);
    } catch (err: any) {
      setFileError(err.message || 'Erro ao salvar alterações no arquivo.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateNewFile = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingFile(true);
    setCreateError(null);
    const destination = (targetCreateDir || currentPath || '/home/samuel').trim();
    try {
      await createFile(destination, newFileName.trim(), newFileContent);
      setIsCreatingModalOpen(false);
      const createdName = newFileName.trim();
      setNewFileName('notas.txt');
      setNewFileContent('');
      setActionNotice(`Arquivo "${createdName}" criado com sucesso em ${destination}!`);
      setTimeout(() => setActionNotice(null), 3500);
      loadFolder(destination);
    } catch (err: any) {
      setCreateError(err.message || 'Falha ao criar arquivo no servidor.');
    } finally {
      setCreatingFile(false);
    }
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Filtragem e Ordenação
  const processedItems = useMemo(() => {
    if (!data?.items) return [];

    let list = [...data.items];

    // Busca
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      list = list.filter(item => 
        item.name.toLowerCase().includes(term) ||
        (item.extension && item.extension.toLowerCase().includes(term))
      );
    }

    // Ordenação
    list.sort((a, b) => {
      // Pastas sempre vêm antes
      if (a.isDirectory && !b.isDirectory) return -1;
      if (!a.isDirectory && b.isDirectory) return 1;

      let comparison = 0;
      if (sortField === 'name') {
        comparison = a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
      } else if (sortField === 'date') {
        comparison = new Date(a.mtime).getTime() - new Date(b.mtime).getTime();
      } else if (sortField === 'size') {
        comparison = a.size - b.size;
      } else if (sortField === 'type') {
        comparison = (a.extension || '').localeCompare(b.extension || '');
      }

      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return list;
  }, [data?.items, searchTerm, sortField, sortDirection]);

  // Breadcrumb parts
  const breadcrumbParts = useMemo(() => {
    if (!currentPath) return [];
    if (currentPath === '/') return [{ name: 'Raiz (/)', path: '/' }];

    const segments = currentPath.split('/').filter(Boolean);
    const parts = [{ name: 'Raiz (/)', path: '/' }];
    let accPath = '';

    for (const seg of segments) {
      accPath += `/${seg}`;
      parts.push({ name: seg, path: accPath });
    }

    return parts;
  }, [currentPath]);

  // Ícone e Cor por tipo de arquivo
  const renderItemVisual = (item: FileItem) => {
    if (item.isDirectory) {
      return (
        <div className="w-12 h-12 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/35 flex items-center justify-center text-[#FBBF24]">
          <Folder className="w-6 h-6 fill-[#F59E0B]/30 text-[#FBBF24]" />
        </div>
      );
    }

    switch (item.typeCategory) {
      case 'image':
        return (
          <div className="w-12 h-12 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/35 flex items-center justify-center text-[#7DD3FC]">
            <ImageIcon className="w-6 h-6" />
          </div>
        );
      case 'video':
        return (
          <div className="w-12 h-12 rounded-xl bg-[#A855F7]/15 border border-[#A855F7]/35 flex items-center justify-center text-[#D8B4FE]">
            <Video className="w-6 h-6" />
          </div>
        );
      case 'audio':
        return (
          <div className="w-12 h-12 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/35 flex items-center justify-center text-[#FCA5A5]">
            <Music className="w-6 h-6" />
          </div>
        );
      case 'code':
        return (
          <div className="w-12 h-12 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/35 flex items-center justify-center text-[#6EE7B7]">
            <Code className="w-6 h-6" />
          </div>
        );
      case 'archive':
        return (
          <div className="w-12 h-12 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/35 flex items-center justify-center text-[#FDE68A]">
            <Archive className="w-6 h-6" />
          </div>
        );
      case 'document':
        return (
          <div className="w-12 h-12 rounded-xl bg-white/[0.1] border border-white/[0.2] flex items-center justify-center text-[#E5E7EB]">
            <FileText className="w-6 h-6" />
          </div>
        );
      default:
        return (
          <div className="w-12 h-12 rounded-xl bg-white/[0.06] border border-white/[0.14] flex items-center justify-center text-[#A1A7B3]">
            <File className="w-6 h-6" />
          </div>
        );
    }
  };

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Top Header Card */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/35 flex items-center justify-center text-[#FBBF24] shrink-0">
            <Folder className="w-6 h-6 fill-[#F59E0B]/30" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-black text-white font-title">Arquivos do Ubuntu</h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7]">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                Somente Leitura
              </span>
            </div>
            <p className="text-xs text-[#A1A7B3] font-medium mt-0.5">
              Navegue pelas pastas e visualize arquivos do sistema Ubuntu sem risco de alteração.
            </p>
          </div>
        </div>

        {/* Quick Shortcuts */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold font-title uppercase tracking-wider text-[#9CA3AF] hidden sm:inline">
            Atalhos:
          </span>
          <button
            onClick={() => loadFolder('/home/samuel')}
            className={`px-2.5 py-1.5 min-h-[36px] text-xs font-mono font-bold rounded-xl border transition-colors cursor-pointer ${
              currentPath === '/home/samuel' ? 'bg-white/[0.18] text-white border-white/[0.28]' : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'
            }`}
          >
            /home/samuel
          </button>
          <button
            onClick={() => loadFolder('/var/log')}
            className={`px-2.5 py-1.5 min-h-[36px] text-xs font-mono font-bold rounded-xl border transition-colors cursor-pointer ${
              currentPath === '/var/log' ? 'bg-white/[0.18] text-white border-white/[0.28]' : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'
            }`}
          >
            /var/log
          </button>
          <button
            onClick={() => loadFolder('/etc')}
            className={`px-2.5 py-1.5 min-h-[36px] text-xs font-mono font-bold rounded-xl border transition-colors cursor-pointer ${
              currentPath === '/etc' ? 'bg-white/[0.18] text-white border-white/[0.28]' : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'
            }`}
          >
            /etc
          </button>
          <button
            onClick={() => loadFolder('/opt')}
            className={`px-2.5 py-1.5 min-h-[36px] text-xs font-mono font-bold rounded-xl border transition-colors cursor-pointer ${
              currentPath === '/opt' ? 'bg-white/[0.18] text-white border-white/[0.28]' : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'
            }`}
          >
            /opt
          </button>
          <button
            onClick={() => loadFolder('/')}
            className={`px-2.5 py-1.5 min-h-[36px] text-xs font-mono font-bold rounded-xl border transition-colors cursor-pointer ${
              currentPath === '/' ? 'bg-white/[0.18] text-white border-white/[0.28]' : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'
            }`}
          >
            / (Raiz)
          </button>
        </div>
      </div>

      {/* Breadcrumb Navigation Bar */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 min-w-0 text-xs font-mono font-bold">
          <button
            onClick={handleGoUp}
            disabled={!data?.parentPath}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-white/[0.14] bg-white/[0.06] hover:bg-white/[0.14] disabled:opacity-40 disabled:cursor-not-allowed shrink-0 transition-colors cursor-pointer"
            title="Subir um nível (pasta pai)"
          >
            <CornerLeftUp className="w-4 h-4 text-[#E5E7EB]" />
          </button>

          <span className="text-[#9CA3AF] px-1 font-sans text-xs shrink-0">Caminho:</span>

          <div className="flex items-center gap-1 overflow-x-auto py-1 min-w-0">
            {breadcrumbParts.map((part, idx) => (
              <React.Fragment key={part.path}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />}
                <button
                  onClick={() => loadFolder(part.path)}
                  className={`px-2.5 py-1 rounded-lg border transition-colors truncate shrink-0 cursor-pointer ${
                    part.path === currentPath
                      ? 'bg-white/[0.16] text-white border-white/[0.24] font-black'
                      : 'bg-white/[0.04] hover:bg-white/[0.1] text-[#D1D5DB] border-transparent font-medium'
                  }`}
                >
                  {part.name}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          <button
            onClick={() => {
              setNewFileName('notas.txt');
              setNewFileContent('');
              setCreateError(null);
              setIsCreatingModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-white/[0.24] bg-white/[0.16] hover:bg-white/[0.24] text-white text-xs font-mono font-bold transition-colors cursor-pointer"
            title="Criar novo arquivo de texto / bloco de notas"
          >
            <FilePlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Novo Bloco de Notas</span>
            <span className="sm:hidden">Criar</span>
          </button>

          <button
            onClick={() => loadFolder(currentPath)}
            disabled={loading}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] transition-colors shrink-0 cursor-pointer"
            title="Atualizar pasta"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Aviso de Ação Concluída */}
      {actionNotice && (
        <div className="p-3 bg-[#22C55E]/15 border border-[#22C55E]/35 rounded-xl text-[#6EE7B7] font-bold text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-[#6EE7B7]" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="text-xs font-mono underline hover:text-white cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* Filter and Controls Toolbar */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Sort Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <span className="text-xs font-mono font-bold text-[#9CA3AF] mr-1 hidden md:inline shrink-0">Ordenar:</span>
          
          <button
            onClick={() => toggleSort('name')}
            className={`flex items-center gap-1 px-3 py-1.5 min-h-[36px] shrink-0 whitespace-nowrap rounded-xl border text-xs font-mono font-bold transition-colors cursor-pointer ${
              sortField === 'name' ? 'bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/35' : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'
            }`}
          >
            <span>Nome</span>
            {sortField === 'name' && (sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />)}
          </button>

          <button
            onClick={() => toggleSort('date')}
            className={`flex items-center gap-1 px-3 py-1.5 min-h-[36px] shrink-0 whitespace-nowrap rounded-xl border text-xs font-mono font-bold transition-colors cursor-pointer ${
              sortField === 'date' ? 'bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/35' : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'
            }`}
          >
            <span>Data</span>
            {sortField === 'date' && (sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />)}
          </button>

          <button
            onClick={() => toggleSort('size')}
            className={`flex items-center gap-1 px-3 py-1.5 min-h-[36px] shrink-0 whitespace-nowrap rounded-xl border text-xs font-mono font-bold transition-colors cursor-pointer ${
              sortField === 'size' ? 'bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/35' : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'
            }`}
          >
            <span>Tamanho</span>
            {sortField === 'size' && (sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />)}
          </button>

          <button
            onClick={() => toggleSort('type')}
            className={`flex items-center gap-1 px-3 py-1.5 min-h-[36px] shrink-0 whitespace-nowrap rounded-xl border text-xs font-mono font-bold transition-colors cursor-pointer ${
              sortField === 'type' ? 'bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/35' : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'
            }`}
          >
            <span>Tipo</span>
            {sortField === 'type' && (sortDirection === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />)}
          </button>
        </div>

        {/* Search Input & View Toggle */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar arquivos..."
              className="w-full pl-9 pr-3 py-1.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono font-bold text-[#F3F4F6] placeholder-[#9CA3AF]/70 focus:outline-none focus:ring-2 focus:ring-white/25"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center border border-white/[0.14] rounded-xl overflow-hidden bg-white/[0.04] shrink-0">
            <button
              onClick={() => setViewMode('grid')}
              className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center transition-colors cursor-pointer glass-press ${viewMode === 'grid' ? 'bg-white/[0.18] text-white' : 'bg-transparent text-[#A1A7B3] hover:bg-white/[0.08] hover:text-white'}`}
              title="Visualização em Grade (Cards)"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center transition-colors border-l border-white/[0.12] cursor-pointer glass-press ${viewMode === 'list' ? 'bg-white/[0.18] text-white' : 'bg-transparent text-[#A1A7B3] hover:bg-white/[0.08] hover:text-white'}`}
              title="Visualização em Lista detalhada"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-[#EF4444]/15 border border-[#EF4444]/35 rounded-2xl p-4 text-[#F3F4F6] text-xs flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#FCA5A5] shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-[#FCA5A5] font-title text-sm">Falha ao ler diretório</div>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Directory Summary Info */}
      {data && (
        <div className="flex items-center justify-between flex-wrap gap-2 text-xs font-mono text-[#A1A7B3] px-1 font-bold">
          <span>
            {data.totalFolders} pasta(s), {data.totalFiles} arquivo(s)
            {searchTerm && ` (${processedItems.length} resultado(s) filtrado(s))`}
          </span>
          <span>Tamanho total: {data.totalSizeFormatted}</span>
        </div>
      )}

      {/* Content Area: Grid View or List View */}
      {loading ? (
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-12 text-center">
          <RefreshCw className="w-8 h-8 text-[#E5E7EB] animate-spin mx-auto mb-3" />
          <p className="text-xs font-mono font-bold text-[#A1A7B3]">Lendo diretório no Ubuntu Server...</p>
        </div>
      ) : processedItems.length === 0 ? (
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-12 text-center">
          <Folder className="w-12 h-12 text-[#9CA3AF] mx-auto mb-3 stroke-[1.5]" />
          <h3 className="text-sm font-bold font-title text-white">Diretório vazio</h3>
          <p className="text-xs text-[#A1A7B3] mt-1 font-mono">
            {searchTerm ? 'Nenhum arquivo corresponde ao termo pesquisado.' : 'Esta pasta não contém arquivos legíveis.'}
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        /* GRID VIEW */
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
          {processedItems.map((item) => (
            <div
              key={item.path}
              onClick={() => handleOpenItem(item)}
              className="group bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] hover:border-white/[0.24] hover:bg-white/[0.08] shadow-[0_10px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)] rounded-2xl p-3.5 flex flex-col items-center text-center cursor-pointer transition-colors select-none"
              title={item.name}
            >
              {/* Visual Icon */}
              <div className="mb-2.5 transition-transform duration-150 group-hover:scale-105">
                {renderItemVisual(item)}
              </div>

              {/* Name */}
              <span className="text-xs font-bold font-mono text-[#F3F4F6] truncate w-full group-hover:text-white transition-colors">
                {item.name}
              </span>

              {/* Subtitle / Details */}
              <span className="text-[10px] font-mono text-[#9CA3AF] font-bold mt-1">
                {item.isDirectory ? 'Pasta' : item.sizeFormatted}
              </span>
            </div>
          ))}
        </div>
      ) : (
        /* LIST VIEW */
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs font-mono text-[#E5E7EB]">
              <thead className="bg-white/[0.06] text-[#D1D5DB] border-b border-white/[0.1] font-bold text-xs">
                <tr>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Nome</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Tipo</th>
                  <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Tamanho</th>
                  <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Modificado em</th>
                  <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Permissões</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08]">
                {processedItems.map((item) => (
                  <tr
                    key={item.path}
                    onClick={() => handleOpenItem(item)}
                    className="hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-3.5 flex items-center gap-2.5 max-w-md">
                      <div className="shrink-0">
                        {item.isDirectory ? (
                          <Folder className="w-4 h-4 fill-[#F59E0B]/40 text-[#FBBF24]" />
                        ) : (
                          <FileText className="w-4 h-4 text-[#D1D5DB]" />
                        )}
                      </div>
                      <span className="font-bold text-white truncate">{item.name}</span>
                    </td>
                    <td className="py-2.5 px-3.5 text-[#A1A7B3] font-bold">
                      {item.isDirectory ? 'Pasta' : (item.extension || 'Arquivo')}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-black tabular-nums text-[#F3F4F6]">
                      {item.isDirectory ? '--' : item.sizeFormatted}
                    </td>
                    <td className="py-2.5 px-3.5 text-right text-[#A1A7B3] tabular-nums">
                      {new Date(item.mtime).toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2.5 px-3.5 text-center text-[#D1D5DB]">
                      <span className="bg-white/[0.06] px-2 py-0.5 rounded border border-white/[0.12] text-[10px] font-bold">
                        {item.permissions || '0755'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de Visualização de Arquivo (Somente Leitura) */}
      {selectedFile && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 glass-backdrop-enter">
          <div className="bg-[#191C22]/94 backdrop-blur-md border border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] rounded-t-2xl sm:rounded-2xl w-full max-w-4xl max-h-[90dvh] sm:max-h-[85vh] flex flex-col overflow-hidden glass-modal-enter">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/25 mx-auto mt-2.5 shrink-0" aria-hidden="true" />
            {/* Modal Header */}
            <div className="p-3 sm:p-4 bg-white/[0.04] border-b border-white/[0.1] flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <FileCode className="w-5 h-5 text-[#E5E7EB] shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-black text-white font-title truncate">
                      {selectedFile.name}
                    </h3>
                    <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full shrink-0 border ${
                      isEditing 
                        ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35' 
                        : 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35'
                    }`}>
                      {isEditing ? 'Bloco de Notas (Editando)' : 'Somente Leitura'}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#9CA3AF] block truncate">
                    {selectedFile.path}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {fileContent && !fileContent.isBinary && (
                  <>
                    {isEditing ? (
                      <>
                        <button
                          onClick={handleSaveFileEdit}
                          disabled={savingEdit}
                          className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] bg-[#22C55E]/85 hover:bg-[#22C55E] text-white border border-[#22C55E]/50 rounded-xl text-xs font-mono font-bold transition-colors disabled:opacity-50 cursor-pointer"
                          title="Salvar alterações no arquivo"
                        >
                          <Save className={`w-3.5 h-3.5 ${savingEdit ? 'animate-spin' : ''}`} />
                          <span>{savingEdit ? 'Salvando...' : 'Salvar Alterações'}</span>
                        </button>
                        <button
                          onClick={() => setIsEditing(false)}
                          disabled={savingEdit}
                          className="px-2.5 py-1.5 min-h-[36px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={handleStartEdit}
                        className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] bg-white/[0.16] hover:bg-white/[0.24] text-white border border-white/[0.24] rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer"
                        title="Editar conteúdo no bloco de notas"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                    )}

                    <button
                      onClick={handleCopyFileContent}
                      className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer"
                      title="Copiar conteúdo"
                    >
                      {copiedContent ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">{copiedContent ? 'Copiado!' : 'Copiar'}</span>
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    clearPreviewUrl();
                    setSelectedFile(null);
                    setFileContent(null);
                    setIsEditing(false);
                  }}
                  className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center bg-white/[0.08] hover:bg-[#EF4444]/20 border border-white/[0.14] hover:border-[#EF4444]/40 rounded-xl text-[#F3F4F6] transition-colors cursor-pointer glass-press"
                  title="Fechar visualizador"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-3 sm:p-4 flex-1 overflow-y-auto bg-[#0D0F13]/95 text-[#E5E7EB] font-mono text-xs">
              {readingFile ? (
                <div className="py-16 text-center text-[#A1A7B3]">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#E5E7EB]" />
                  <span>Carregando arquivo...</span>
                </div>
              ) : fileError ? (
                <div className="p-4 bg-[#EF4444]/15 border border-[#EF4444]/35 rounded-xl text-[#FCA5A5]">
                  <strong className="block mb-1">Erro:</strong>
                  {fileError}
                </div>
              ) : fileContent?.isImage && fileContent?.dataUrl ? (
                /* Visualizador de Foto / Imagem */
                <div className="flex flex-col items-center justify-center p-4 bg-[#0D0F13] rounded-xl space-y-4 min-h-[350px]">
                  {/* Controles da Imagem */}
                  <div className="flex items-center gap-2 bg-[#181B20] p-2 rounded-xl border border-white/[0.14] text-white text-xs flex-wrap justify-center">
                    <button
                      onClick={() => setImageZoom(z => Math.max(0.4, Number((z - 0.2).toFixed(1))))}
                      className="p-1.5 hover:bg-white/[0.12] rounded-lg border border-transparent hover:border-white/[0.2] cursor-pointer"
                      title="Diminuir Zoom (-20%)"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-[11px] font-bold px-2">{Math.round(imageZoom * 100)}%</span>
                    <button
                      onClick={() => setImageZoom(z => Math.min(3.5, Number((z + 0.2).toFixed(1))))}
                      className="p-1.5 hover:bg-white/[0.12] rounded-lg border border-transparent hover:border-white/[0.2] cursor-pointer"
                      title="Aumentar Zoom (+20%)"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setImageRotation(r => (r + 90) % 360)}
                      className="p-1.5 hover:bg-white/[0.12] rounded-lg border border-transparent hover:border-white/[0.2] ml-2 cursor-pointer"
                      title="Girar 90 Graus"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => { setImageZoom(1); setImageRotation(0); }}
                      className="px-2.5 py-1 text-[11px] font-mono hover:bg-white/[0.12] rounded-lg ml-1 cursor-pointer"
                      title="Restaurar tamanho original"
                    >
                      Resetar
                    </button>
                    <a
                      href={fileContent.dataUrl}
                      download={selectedFile.name}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="flex items-center gap-1 px-3 py-1.5 bg-white/[0.16] hover:bg-white/[0.24] border border-white/[0.22] rounded-lg text-white text-xs font-mono font-bold ml-2 transition-colors"
                      title="Abrir/baixar imagem original"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Abrir/Baixar</span>
                    </a>
                  </div>

                  {/* Canvas / Container da Imagem */}
                  <div className="w-full max-h-[58vh] overflow-auto flex items-center justify-center p-3 bg-black/50 rounded-xl border border-white/[0.1]">
                    <img
                      src={fileContent.dataUrl}
                      alt={selectedFile.name}
                      style={{
                        transform: `scale(${imageZoom}) rotate(${imageRotation}deg)`,
                        transformOrigin: 'center center',
                        transition: 'transform 0.15s ease-out'
                      }}
                      className="max-h-[50vh] max-w-full rounded-lg border border-white/[0.14] object-contain select-none"
                    />
                  </div>

                  <div className="text-[11px] font-mono text-[#A1A7B3] flex items-center gap-3 flex-wrap justify-center">
                    <span>MIME: {fileContent.mimeType || 'imagem'}</span>
                    <span>•</span>
                    <span>Tamanho: {selectedFile.sizeFormatted}</span>
                    {['image/heic','image/heif','image/avif'].includes((fileContent.mimeType || '').toLowerCase()) && (
                      <span className="text-[#FDE68A]">Se não renderizar no navegador, use “Abrir/Baixar”.</span>
                    )}
                  </div>
                </div>
              ) : fileContent?.isBinary ? (
                <div className="py-12 text-center space-y-2">
                  <Info className="w-8 h-8 text-[#FDE68A] mx-auto" />
                  <p className="font-bold text-white">{fileContent.content}</p>
                </div>
              ) : isEditing ? (
                <div className="h-full flex flex-col space-y-2">
                  <div className="text-[11px] text-[#FDE68A] font-bold">
                    📝 Editando no Bloco de Notas: digite abaixo e clique em "Salvar Alterações".
                  </div>
                  <textarea
                    value={editedText}
                    onChange={(e) => setEditedText(e.target.value)}
                    className="w-full h-80 min-h-[300px] p-3 bg-white/[0.04] border border-white/[0.14] rounded-xl text-[#F3F4F6] font-mono text-base sm:text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-white/25 resize-y selection:bg-white/25"
                    placeholder="Conteúdo do arquivo..."
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  {fileContent?.truncated && (
                    <div className="mb-3 p-2.5 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#FDE68A] text-[11px]">
                      ⚠️ Arquivo muito extenso. Exibindo os primeiros 512 KB em modo de leitura seguro.
                    </div>
                  )}
                  <pre className="whitespace-pre-wrap break-all leading-relaxed selection:bg-white/25 selection:text-white">
                    {fileContent?.content}
                  </pre>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 bg-white/[0.04] border-t border-white/[0.1] flex items-center justify-between flex-wrap gap-1.5 text-[11px] font-mono font-bold text-[#A1A7B3]">
              <span>Tamanho: {selectedFile.sizeFormatted}</span>
              <span>Modificado em: {new Date(selectedFile.mtime).toLocaleString('pt-BR')}</span>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Criação de Novo Arquivo (Bloco de Notas) */}
      {isCreatingModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 glass-backdrop-enter">
          <div className="bg-[#191C22]/94 backdrop-blur-md border border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] rounded-t-2xl sm:rounded-2xl w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden glass-modal-enter">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/25 mx-auto mt-2.5 shrink-0" aria-hidden="true" />
            <div className="p-3 sm:p-4 bg-white/[0.04] border-b border-white/[0.1] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <FilePlus className="w-5 h-5 text-[#E5E7EB] shrink-0" />
                <h3 className="text-sm font-black text-white font-title truncate">
                  Criar Novo Arquivo (Bloco de Notas)
                </h3>
              </div>
              <button
                onClick={() => setIsCreatingModalOpen(false)}
                className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center bg-white/[0.06] hover:bg-[#EF4444]/20 rounded-xl border border-white/[0.12] hover:border-[#EF4444]/40 shrink-0 transition-colors cursor-pointer glass-press"
              >
                <X className="w-4 h-4 text-[#F3F4F6]" />
              </button>
            </div>

            <form onSubmit={handleCreateNewFile} className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5 space-y-4 overflow-y-auto">
              {createError && (
                <div className="p-3 bg-[#EF4444]/15 border border-[#EF4444]/35 rounded-xl text-[#FCA5A5] text-xs font-bold">
                  {createError}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
                    Pasta onde salvar:
                  </label>
                  <div className="flex items-center gap-1.5 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setTargetCreateDir(currentPath)}
                      className="px-2.5 py-1 min-h-[32px] rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F3F4F6] font-bold transition-colors cursor-pointer"
                      title="Usar pasta atual"
                    >
                      Pasta Atual
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetCreateDir('/home/samuel')}
                      className="px-2.5 py-1 min-h-[32px] rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F3F4F6] font-bold transition-colors cursor-pointer"
                      title="Salvar na pasta do usuário samuel"
                    >
                      /home/samuel
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  required
                  value={targetCreateDir}
                  onChange={(e) => setTargetCreateDir(e.target.value)}
                  placeholder="/home/samuel"
                  className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono font-bold text-white placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
                  Nome do arquivo (ex: notas.txt, script.sh, dados.json):
                </label>
                <input
                  type="text"
                  required
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="anotacoes.txt"
                  className="w-full p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono font-bold text-white placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono font-bold text-[#D1D5DB]">
                  Conteúdo inicial (opcional):
                </label>
                <textarea
                  rows={6}
                  value={newFileContent}
                  onChange={(e) => setNewFileContent(e.target.value)}
                  placeholder="Escreva suas anotações ou script aqui..."
                  className="w-full p-3 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs font-mono text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25 resize-y"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-3 border-t border-white/[0.1]">
                <button
                  type="button"
                  onClick={() => setIsCreatingModalOpen(false)}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[38px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer glass-press"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingFile}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[38px] bg-white/[0.18] hover:bg-white/[0.26] text-white border border-white/[0.26] rounded-xl text-xs font-mono font-bold transition-colors disabled:opacity-50 cursor-pointer glass-press"
                >
                  <Save className={`w-3.5 h-3.5 ${creatingFile ? 'animate-spin' : ''}`} />
                  <span>{creatingFile ? 'Criando...' : 'Criar Arquivo'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
