import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
  CalendarHeart, Plus, Search, Clock, CalendarDays, Star, Sparkles as DiscoverIcon,
  Library, History, ChevronLeft, ChevronRight, Trash2, FolderPlus, Copy, Pencil, Undo2, SlidersHorizontal, PencilLine, ArrowUp,
} from 'lucide-react';
import { useMemoryStore } from '../stores/memoryStore';
import { useCollectionStore } from '../stores/collectionStore';
import { Card, Button, Modal, Divider, ErrorBanner, Spinner, LongPressWrapper, Toast } from '../components/UI';
import { Memory } from '../types';
import { memoryPhotos, isRecit, useMemoryPlace, useAlbum, daysToTell, albumPhotoUrl } from '../services/album';
import { RecitView, NameChip } from '../components/RecitView';
import { todayKey } from '../services/time';
import { T, CONTEXT, SOURCE_COLORS, SOURCE_LINK_LABELS } from '../theme';

type TopMode = 'decouvrir' | 'bibliotheque' | 'raconter';
type ViewMode = 'recents' | 'chrono';
type SourceFilter = 'tous' | 'photos' | 'adeux' | 'envies' | 'priere' | 'libres' | 'favoris' | 'brouillons';

interface InstantsPageProps {
  onCreateClick: () => void;
  /** Ouvre le calendrier « Nos jours ». */
  onJours?: () => void;
  onEditClick?: (memory: Memory) => void;
  /** Ouvre directement la liste des brouillons (depuis l'accueil). */
  showDrafts?: boolean;
  /** Raconter une journée de l'album (ouvre l'écriture avec ses photos). */
  onRaconter?: (day: string) => void;
  /** Instant à ouvrir tout de suite (touché depuis une notification). */
  openId?: string | null;
  onOpened?: () => void;
}

export const InstantsPage: React.FC<InstantsPageProps> = ({ onCreateClick, onEditClick, showDrafts, onJours, openId, onOpened, onRaconter }) => {
  const memories = useMemoryStore((state) => state.memories);
  const drafts = useMemoryStore((state) => state.drafts);
  const trashed = useMemoryStore((state) => state.trashed);
  const loading = useMemoryStore((state) => state.loading);
  const storeError = useMemoryStore((state) => state.error);
  const loadTrash = useMemoryStore((state) => state.loadTrash);
  const updateMemory = useMemoryStore((state) => state.updateMemory);
  const deleteMemory = useMemoryStore((state) => state.deleteMemory);
  const restore = useMemoryStore((state) => state.restore);
  const purgeForever = useMemoryStore((state) => state.purgeForever);
  const collections = useCollectionStore((state) => state.collections);
  const addCollection = useCollectionStore((state) => state.addCollection);

  const [topMode, setTopMode] = useState<TopMode>('bibliotheque');
  const [selectedMemory, setSelectedMemory] = useState<Memory | null>(null);
  const [actionMemory, setActionMemory] = useState<Memory | null>(null);
  const [collectionPickerFor, setCollectionPickerFor] = useState<Memory | null>(null);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [showTrash, setShowTrash] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState<Memory | null>(null);
  const [undoToastId, setUndoToastId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('recents');
  // « Depuis le début » touché une deuxième fois : l'ordre s'inverse (du plus récent au plus ancien).
  const [chronoDesc, setChronoDesc] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>(showDrafts ? 'brouillons' : 'tous');
  const [collectionFilter, setCollectionFilter] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // « À raconter » : toutes les journées de l'album avec au moins 6 photos, pas encore racontées.
  const album = useAlbum();
  const toTell = useMemo(() => (Array.isArray(album) ? daysToTell(album, [...memories, ...drafts], todayKey()) : []), [album, memories, drafts]);
  const tellCount = toTell.length;

  // Depuis une notification : on ouvre l'instant dès qu'il est dans la copie locale.
  useEffect(() => {
    if (!openId) return;
    const m = memories.find((x) => x.id === openId);
    if (m) { setSelectedMemory(m); onOpened?.(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, memories]);
  const [copiedFlash, setCopiedFlash] = useState(false);

  const [shuffleKey, setShuffleKey] = useState(0);
  const discoverOrder = useMemo(
    () => [...memories].sort(() => Math.random() - 0.5),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memories.length, shuffleKey]
  );
  const [discoverIndex, setDiscoverIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const goNext = () => setDiscoverIndex((i) => (i + 1) % Math.max(discoverOrder.length, 1));
  const goPrev = () => setDiscoverIndex((i) => (i - 1 + discoverOrder.length) % Math.max(discoverOrder.length, 1));

  const openDiscover = () => {
    setShuffleKey((k) => k + 1);
    setDiscoverIndex(0);
    setTopMode('decouvrir');
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const diff = e.changedTouches[0].clientX - touchStartX.current;
    if (diff > 60) goPrev();
    else if (diff < -60) goNext();
    touchStartX.current = null;
  };

  // Lieux : ceux saisis, et ceux des photos de l'album pour les récits sans lieu.
  const placeOf = useMemoryPlace();
  const locations = useMemo(
    () => (Array.from(new Set(memories.map(placeOf).filter(Boolean))) as string[]).sort((a, b) => a.localeCompare(b, 'fr')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memories, placeOf]
  );

  const filtered = useMemo(() => {
    // Repli sur created_at si "date" est absente ou invalide, pour éviter
    // un tri instable (NaN) qui laissait certains instants "collés" en haut.
    const safeDate = (m: Memory) => {
      const d = new Date(m.date);
      return isNaN(d.getTime()) ? new Date(m.created_at).getTime() : d.getTime();
    };

    const source = sourceFilter === 'brouillons' ? drafts : memories;
    let base =
      viewMode === 'recents'
        ? [...source].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        : [...source].sort((a, b) => (chronoDesc ? safeDate(b) - safeDate(a) : safeDate(a) - safeDate(b)));

    return base.filter((m) => {
      if (searchTerm && !`${searchable(m)} ${(placeOf(m) || '').toLowerCase()}`.includes(searchTerm.toLowerCase())) return false;
      if (collectionFilter && !(m.collection_ids || []).includes(collectionFilter)) return false;
      if (locationFilter && placeOf(m) !== locationFilter) return false;
      if (dateFrom && new Date(m.date) < new Date(dateFrom)) return false;
      if (dateTo && new Date(m.date) > new Date(`${dateTo}T23:59:59`)) return false;
      switch (sourceFilter) {
        case 'photos': return memoryPhotos(m).length > 0;
        case 'adeux': return m.source === 'game';
        case 'envies': return m.source === 'bucket';
        case 'priere': return m.source === 'prayer';
        case 'libres': return m.source === 'manual';
        case 'favoris': return !!m.favorite;
        default: return true;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, chronoDesc, memories, drafts, placeOf, searchTerm, sourceFilter, collectionFilter, locationFilter, dateFrom, dateTo]);

  const FILTERS: { id: SourceFilter; label: string }[] = [
    { id: 'tous', label: 'Tous' },
    { id: 'favoris', label: 'Favoris' },
    { id: 'photos', label: 'Avec photo' },
    { id: 'adeux', label: 'À deux' },
    { id: 'envies', label: 'Envies' },
    { id: 'priere', label: 'Prière' },
    { id: 'libres', label: 'Libres' },
    ...(drafts.length ? [{ id: 'brouillons' as SourceFilter, label: `Mes brouillons (${drafts.length})` }] : []),
  ];

  const handleCreateCollection = async () => {
    if (!newCollectionName.trim()) return;
    await addCollection(newCollectionName.trim());
    setNewCollectionName('');
  };

  const toggleMemoryCollection = (memory: Memory, collectionId: string) => {
    const current = memory.collection_ids || [];
    const next = current.includes(collectionId)
      ? current.filter((id) => id !== collectionId)
      : [...current, collectionId];
    updateMemory(memory.id, { collection_ids: next });
  };

  const handleExport = (memory: Memory) => {
    const text = `${new Date(memory.date).toLocaleDateString('fr-FR')} — ${memory.text}`;
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedFlash(true);
      setTimeout(() => setCopiedFlash(false), 1500);
    });
  };

  const openTrash = () => {
    loadTrash();
    setShowTrash(true);
  };

  const current = discoverOrder[discoverIndex] || null;
  // Version à jour du moment ouvert (après l'ajout d'une version, par exemple).
  const liveSelected = selectedMemory ? [...memories, ...drafts].find((m) => m.id === selectedMemory.id) || selectedMemory : null;

  // « Il y a un an » : les moments du même jour, les années passées.
  const anniversary = useMemo(() => {
    const today = todayKey();
    return memories
      .filter((m) => m.date && m.date.slice(5, 10) === today.slice(5) && m.date.slice(0, 4) < today.slice(0, 4))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((m) => {
        const n = Number(today.slice(0, 4)) - Number(m.date.slice(0, 4));
        return { m, label: `Il y a ${n} an${n > 1 ? 's' : ''}, le ${new Date(m.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` };
      });
  }, [memories]);

  const activeFilterCount =
    (sourceFilter !== 'tous' ? 1 : 0) +
    (collectionFilter ? 1 : 0) +
    (locationFilter ? 1 : 0) +
    (dateFrom || dateTo ? 1 : 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 80 }}>
      {storeError && <ErrorBanner message={storeError} />}
      {loading && memories.length === 0 && <Spinner label="Chargement des instants..." />}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <ModeButton active={topMode === 'bibliotheque'} icon={<Library size={14} />} label="Histoire" onClick={() => setTopMode('bibliotheque')} />
          <ModeButton active={topMode === 'decouvrir'} icon={<DiscoverIcon size={14} />} label="Découvrir" onClick={openDiscover} />
          {tellCount > 0 && <ModeButton active={topMode === 'raconter'} icon={<PencilLine size={14} />} label={`À raconter (${tellCount})`} onClick={() => setTopMode('raconter')} />}
        </div>
        <button className="icon-btn" onClick={onJours} aria-label="Nos jours, le calendrier" title="Nos jours" style={{ marginLeft: 'auto', color: CONTEXT.instants }}><CalendarHeart size={22} /></button>
        <button
          onClick={onCreateClick}
          title="Créer un instant"
          style={{
            width: 32, height: 32, borderRadius: '50%', border: 'none',
            background: CONTEXT.instants, color: '#fff', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}
        >
          <Plus size={18} />
        </button>
      </div>

      {topMode === 'raconter' ? (
        <ToTellList days={toTell} onRaconter={(d) => onRaconter?.(d)} />
      ) : topMode === 'decouvrir' ? (
        memories.length === 0 ? (
          <Card style={{ textAlign: 'center', padding: 40, color: T.muted }}>
            Les plus belles histoires commencent souvent par un premier instant.
          </Card>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
            {current && (
              <Card onClick={() => setSelectedMemory(current)} onContextMenu={(e) => { e.preventDefault(); setActionMemory(current); }} style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column' }}>
                {memoryPhotos(current)[0] && (
                  <img src={memoryPhotos(current)[0]} alt="" style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: T.radiusMd, marginBottom: 10 }} />
                )}
                <p style={{ fontSize: 13, color: T.muted, margin: '0 0 4px 0' }}>
                  {current.poetic || new Date(current.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                </p>
                {current.title && <p style={{ fontFamily: T.display, fontSize: 18, fontWeight: 700, margin: '0 0 4px 0', lineHeight: 1.2 }}>{current.title}</p>}
                {/* Aperçu court : le texte entier s'ouvre en touchant la carte. */}
                <p style={{ fontSize: 15, lineHeight: 1.45, margin: 0, display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{current.text}</p>
                {current.source !== 'manual' && current.source !== 'thecouple' && (
                  <p style={{ fontSize: 13, color: SOURCE_COLORS[current.source], fontWeight: 600, margin: '8px 0 0 0' }}>{SOURCE_LINK_LABELS[current.source]}</p>
                )}
              </Card>
            )}
            {current && (
              <div className="row">
                <Button full variant="secondary" onClick={goNext}>Un autre</Button>
                <Button full onClick={() => setSelectedMemory(current)} style={{ background: CONTEXT.instants, color: '#FBF6EE' }}>Ouvrir ce souvenir</Button>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button onClick={goPrev} style={navBtnStyle}><ChevronLeft size={20} color={T.muted} /></button>
              <p style={{ fontSize: 13, color: T.muted, margin: 0 }}>{discoverIndex + 1} / {discoverOrder.length}</p>
              <button onClick={goNext} style={navBtnStyle}><ChevronRight size={20} color={T.muted} /></button>
            </div>
          </div>
        )
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, background: T.paper2, borderRadius: T.radius, padding: '12px 16px', alignItems: 'center' }}>
            <Search size={16} color={T.muted} />
            <input
              type="text"
              placeholder="Un mot, un lieu, un prénom…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ flex: 1, border: 'none', background: 'transparent', fontFamily: T.font, fontSize: 14, outline: 'none', color: T.ink }}
            />
          </div>

          {anniversary.length > 0 && !searchTerm && (
            <button
              onClick={() => setSelectedMemory(anniversary[0].m)}
              style={{
                display: 'flex', gap: 12, alignItems: 'center', textAlign: 'left', width: '100%', cursor: 'pointer', fontFamily: T.font,
                background: `color-mix(in srgb, ${CONTEXT.instants} 14%, ${T.surface})`, border: 'none', borderRadius: T.radiusMd, padding: '12px 14px', color: T.ink,
              }}
            >
              <History size={20} color={CONTEXT.instants} style={{ flexShrink: 0 }} />
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: CONTEXT.instants }}>{anniversary[0].label}</span>
                <span style={{ fontSize: 15, lineHeight: 1.35 }}>{anniversary[0].m.title || clip(anniversary[0].m.text, 90)}</span>
                {anniversary.length > 1 && <span style={{ fontSize: 13, color: T.muted }}>Et {anniversary.length - 1} autre{anniversary.length > 2 ? 's' : ''} ce jour-là</span>}
              </span>
              {memoryPhotos(anniversary[0].m)[0] && <img src={memoryPhotos(anniversary[0].m)[0]} alt="" style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />}
            </button>
          )}

          <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <ModeButton active={viewMode === 'recents'} icon={<Clock size={14} />} label="Plus récents" onClick={() => setViewMode('recents')} />
              <ModeButton active={viewMode === 'chrono'} icon={chronoDesc && viewMode === 'chrono' ? <ArrowUp size={14} /> : <CalendarDays size={14} />}
                label={viewMode === 'chrono' && chronoDesc ? 'Jusqu’au début' : 'Depuis le début'}
                onClick={() => (viewMode === 'chrono' ? setChronoDesc((d) => !d) : setViewMode('chrono'))} />
            </div>
            <button
              onClick={() => setShowFilters(true)}
              style={{
                display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 20,
                border: `1px solid ${activeFilterCount > 0 ? CONTEXT.instants : T.border}`,
                background: activeFilterCount > 0 ? CONTEXT.instants : 'transparent',
                color: activeFilterCount > 0 ? '#fff' : T.muted,
                fontSize: 13, fontFamily: T.font, fontWeight: 600, cursor: 'pointer',
              }}
            >
              <SlidersHorizontal size={13} />
              Filtres{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
          </div>

          {drafts.length > 0 && (
            <button className="link-btn quiet" style={{ alignSelf: 'flex-start', padding: '2px 0' }}
              onClick={() => setSourceFilter(sourceFilter === 'brouillons' ? 'tous' : 'brouillons')}>
              {sourceFilter === 'brouillons' ? '← Revenir à tous les instants' : `Mes brouillons (${drafts.length})`}
            </button>
          )}
          {sourceFilter === 'brouillons' && <p className="muted small" style={{ margin: 0 }}>Tes brouillons sont visibles seulement par toi, jusqu'à ce que tu les publies.</p>}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {filtered.map((memory, idx) => (
              <React.Fragment key={memory.id}>
              {viewMode === 'chrono' && monthOf(memory) !== (idx > 0 ? monthOf(filtered[idx - 1]) : '') && (
                <MonthHeader month={monthOf(memory)} items={filtered.filter((m) => monthOf(m) === monthOf(memory))} onOpen={setSelectedMemory} />
              )}
              {isRecit(memory) ? (
                <RecitCard key={memory.id} memory={memory} onOpen={() => setSelectedMemory(memory)} onActions={() => setActionMemory(memory)} />
              ) : (
              <Card
                key={memory.id}
                onClick={() => setSelectedMemory(memory)}
                onContextMenu={(e) => { e.preventDefault(); setActionMemory(memory); }}
                style={{ cursor: 'pointer', borderLeft: `4px solid ${SOURCE_COLORS[memory.source]}` }}
              >
                <LongPressWrapper onLongPress={() => setActionMemory(memory)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    {memoryPhotos(memory)[0] && (
                      <img src={memoryPhotos(memory)[0]} alt="" style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover', marginRight: 12, flexShrink: 0 }} />
                    )}
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: SOURCE_COLORS[memory.source], flexShrink: 0 }} />
                        <p style={{ fontSize: 13, color: T.muted, margin: 0 }}>
                          {new Date(memory.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                        </p>
                        {memory.source !== 'manual' && (
                          <span style={{ fontSize: 13, color: SOURCE_COLORS[memory.source], background: `${SOURCE_COLORS[memory.source]}1A`, borderRadius: 20, padding: '2px 8px', fontWeight: 600 }}>
                            {SOURCE_LINK_LABELS[memory.source]}
                          </span>
                        )}
                      </div>
                      <p style={{ margin: 0, fontSize: 14, fontWeight: 500, lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{memory.text}</p>
                    </div>
                    {memory.favorite && (
                      <div style={{ marginLeft: 12, flexShrink: 0 }}>
                        <Star size={14} fill={CONTEXT.envies} color={CONTEXT.envies} />
                      </div>
                    )}
                  </div>
                </LongPressWrapper>
              </Card>
              )}
              </React.Fragment>
            ))}
          </div>

          {filtered.length === 0 && (
            <Card style={{ textAlign: 'center', padding: 40 }}>
              <p style={{ color: T.muted, fontSize: 14 }}>Aucun instant trouvé</p>
            </Card>
          )}
        </>
      )}

      <button
        onClick={openTrash}
        style={{ background: 'none', border: 'none', color: T.muted, fontSize: 13, fontFamily: T.font, cursor: 'pointer', padding: '4px 0' }}
      >
        <Trash2 size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
        Corbeille
      </button>

      <Modal isOpen={!!selectedMemory} onClose={() => setSelectedMemory(null)} title={selectedMemory && isRecit(selectedMemory) ? 'Récit' : 'Instant'}>
        {liveSelected && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <RecitView
              key={liveSelected.id}
              memory={liveSelected}
              onToggleFavorite={() => updateMemory(liveSelected.id, { favorite: !liveSelected.favorite })}
              onSaveVoices={(voices) => updateMemory(liveSelected.id, { voices })}
            />
            {liveSelected.draft && (
              <div className="stack-sm">
                <p className="muted small" style={{ margin: 0 }}>Brouillon : visible seulement par toi.</p>
                <div className="row">
                  <Button full variant="secondary" onClick={() => { onEditClick?.(liveSelected); setSelectedMemory(null); }}>Continuer</Button>
                  <Button full disabled={!liveSelected.text?.trim()} onClick={() => { updateMemory(liveSelected.id, { draft: null, created_at: new Date().toISOString() }); setSelectedMemory(null); }}>Publier</Button>
                </div>
              </div>
            )}
            <Button full variant="secondary" onClick={() => { setActionMemory(liveSelected); setSelectedMemory(null); }}>
              Plus d'actions
            </Button>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!actionMemory} onClose={() => setActionMemory(null)} title="Actions">
        {actionMemory && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <ActionRow icon={<Pencil size={16} />} label="Modifier" onClick={() => { onEditClick?.(actionMemory); setActionMemory(null); }} />
            <ActionRow
              icon={<Star size={16} fill={actionMemory.favorite ? CONTEXT.envies : 'none'} color={CONTEXT.envies} />}
              label={actionMemory.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              onClick={() => { updateMemory(actionMemory.id, { favorite: !actionMemory.favorite }); setActionMemory(null); }}
            />
            <ActionRow icon={<FolderPlus size={16} />} label="Ajouter à une collection" onClick={() => { setCollectionPickerFor(actionMemory); setActionMemory(null); }} />
            <ActionRow icon={<Copy size={16} />} label={copiedFlash ? 'Copié !' : 'Exporter (copier)'} onClick={() => handleExport(actionMemory)} />
            <ActionRow
              icon={<Trash2 size={16} color="#C0392B" />}
              label="Supprimer"
              danger
              onClick={() => {
                deleteMemory(actionMemory.id);
                setUndoToastId(actionMemory.id);
                setActionMemory(null);
              }}
            />
          </div>
        )}
      </Modal>

      <Modal isOpen={!!collectionPickerFor} onClose={() => setCollectionPickerFor(null)} title="Collections">
        {collectionPickerFor && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {collections.map((c) => {
              const active = (collectionPickerFor.collection_ids || []).includes(c.id);
              return (
                <button
                  key={c.id}
                  onClick={() => toggleMemoryCollection(collectionPickerFor, c.id)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: T.radiusMd,
                    border: `1px solid ${active ? T.sage : T.border}`, background: active ? `${CONTEXT.instants}22` : 'transparent',
                    cursor: 'pointer', fontFamily: T.font, fontSize: 14, color: T.ink,
                  }}
                >
                  {c.name}
                  {active && <Star size={14} fill={T.sage} color={T.sage} />}
                </button>
              );
            })}
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                placeholder="Nouvelle collection..."
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                style={{ flex: 1, border: `1px solid ${T.border}`, borderRadius: T.radiusMd, padding: '10px 14px', fontFamily: T.font, fontSize: 14, outline: 'none', color: T.ink, background: T.surface }}
              />
              <Button size="sm" onClick={handleCreateCollection}>Créer</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={showTrash} onClose={() => setShowTrash(false)} title="Corbeille">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 13, color: T.muted, margin: 0 }}>
            Les instants supprimés restent ici 30 jours avant suppression définitive.
          </p>
          {trashed.length === 0 && <p style={{ fontSize: 13, color: T.muted }}>La corbeille est vide.</p>}
          {trashed.map((m) => (
            <Card key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, opacity: 0.75 }}>
              <p style={{ flex: 1, fontSize: 13, margin: 0 }}>{m.text}</p>
              <button onClick={() => restore(m.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }} title="Restaurer">
                <Undo2 size={16} color={T.sage} />
              </button>
              <button onClick={() => setConfirmPurge(m)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }} title="Supprimer définitivement">
                <Trash2 size={16} color="#C0392B" />
              </button>
            </Card>
          ))}
        </div>
      </Modal>

      <Modal isOpen={!!confirmPurge} onClose={() => setConfirmPurge(null)} title="Supprimer définitivement ?">
        {confirmPurge && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 14, color: T.ink, margin: 0 }}>
              "{confirmPurge.text}" sera supprimé pour toujours, sans possibilité de le récupérer.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button full variant="secondary" onClick={() => setConfirmPurge(null)}>Annuler</Button>
              <Button
                full
                style={{ background: '#C0392B' }}
                onClick={() => {
                  purgeForever(confirmPurge.id);
                  setConfirmPurge(null);
                }}
              >
                Supprimer définitivement
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={showFilters} onClose={() => setShowFilters(false)} title="Filtres">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div>
            <p style={{ fontSize: 13, color: T.muted, margin: '0 0 8px 0' }}>Catégorie</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {FILTERS.map((f) => (
                <Button key={f.id} size="sm" variant={sourceFilter === f.id ? 'primary' : 'ghost'} onClick={() => setSourceFilter(f.id)}>
                  {f.label}
                </Button>
              ))}
            </div>
          </div>

          {collections.length > 0 && (
            <div>
              <p style={{ fontSize: 13, color: T.muted, margin: '0 0 8px 0' }}>Collection</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button size="sm" variant={!collectionFilter ? 'primary' : 'ghost'} onClick={() => setCollectionFilter(null)}>
                  Toutes
                </Button>
                {collections.map((c) => (
                  <Button key={c.id} size="sm" variant={collectionFilter === c.id ? 'primary' : 'ghost'} onClick={() => setCollectionFilter(c.id)}>
                    {c.name}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {locations.length > 0 && (
            <div>
              <p style={{ fontSize: 13, color: T.muted, margin: '0 0 8px 0' }}>Lieu</p>
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                style={{
                  width: '100%', border: `1px solid ${T.border}`, borderRadius: T.radiusMd,
                  padding: '10px 14px', fontFamily: T.font, fontSize: 14, color: T.ink, background: T.surface,
                }}
              >
                <option value="">Tous les lieux</option>
                {locations.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <p style={{ fontSize: 13, color: T.muted, margin: '0 0 8px 0' }}>Période</p>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                style={{ flex: 1, border: `1px solid ${T.border}`, borderRadius: T.radiusMd, padding: '10px 12px', fontFamily: T.font, fontSize: 13, color: T.ink, background: T.surface }}
              />
              <span style={{ color: T.muted, fontSize: 13 }}>à</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                style={{ flex: 1, border: `1px solid ${T.border}`, borderRadius: T.radiusMd, padding: '10px 12px', fontFamily: T.font, fontSize: 13, color: T.ink, background: T.surface }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              full
              variant="secondary"
              onClick={() => {
                setSourceFilter('tous');
                setCollectionFilter(null);
                setLocationFilter('');
                setDateFrom('');
                setDateTo('');
              }}
            >
              Réinitialiser
            </Button>
            <Button full onClick={() => setShowFilters(false)}>
              Voir les résultats
            </Button>
          </div>
        </div>
      </Modal>

      {undoToastId && (
        <Toast
          message="Instant supprimé"
          actionLabel="Annuler"
          onAction={() => restore(undoToastId)}
          onDismiss={() => setUndoToastId(null)}
        />
      )}
    </div>
  );
};

const navBtnStyle: React.CSSProperties = {
  background: T.paper2, border: 'none', borderRadius: '50%', width: 40, height: 40,
  display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
};

const ModeButton: React.FC<{ active: boolean; icon: React.ReactNode; label: string; onClick: () => void }> = ({ active, icon, label, onClick }) => (
  <button
    onClick={onClick}
    style={{
      display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 20,
      border: `1px solid ${active ? CONTEXT.instants : T.border}`,
      background: active ? CONTEXT.instants : 'transparent',
      color: active ? '#fff' : T.muted, fontSize: 13, fontFamily: T.font, fontWeight: 600, cursor: 'pointer',
    }}
  >
    {icon}
    {label}
  </button>
);

const ActionRow: React.FC<{ icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }> = ({ icon, label, onClick, danger }) => (
  <button
    onClick={onClick}
    style={{
      display: 'flex', alignItems: 'center', gap: 12, padding: '12px 8px', background: 'none', border: 'none',
      borderBottom: `1px solid ${T.border}`, cursor: 'pointer', fontFamily: T.font, fontSize: 14,
      color: danger ? '#C0392B' : T.ink, textAlign: 'left', width: '100%',
    }}
  >
    {icon}
    {label}
  </button>
);

/** Photo retirée de l'album entre-temps : on masque la case plutôt qu'une image cassée. */
const hideBroken = (e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.visibility = 'hidden'; };

const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n).trimEnd()}…` : t);

/** Texte cherché : titre, récit, versions, lieu et prénoms. */
const searchable = (m: Memory) =>
  [m.title, m.text, m.location, m.author, ...(m.voices || []).flatMap((v) => [v.text, v.author])].filter(Boolean).join(' ').toLowerCase();

/** Carte d'un récit dans le fil : photos, titre, début du texte, qui a écrit. */
const RecitCard: React.FC<{ memory: Memory; onOpen: () => void; onActions: () => void }> = ({ memory, onOpen, onActions }) => {
  const photos = memoryPhotos(memory);
  const authors = [memory.author, ...(memory.voices || []).map((v) => v.author)].filter((a, i, all): a is string => !!a && all.indexOf(a) === i);
  return (
    <Card onClick={onOpen} onContextMenu={(e) => { e.preventDefault(); onActions(); }} style={{ cursor: 'pointer', padding: 0, overflow: 'hidden' }}>
      <LongPressWrapper onLongPress={onActions}>
        <div style={{ display: 'flex', gap: 12, padding: 10, alignItems: 'flex-start' }}>
        {photos.length > 0 && (
          <div style={{ position: 'relative', flexShrink: 0, width: 76, height: 76, borderRadius: 10, overflow: 'hidden', background: T.paper2 }}>
            <img src={photos[0]} alt="" loading="lazy" onError={hideBroken} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            {photos.length > 1 && (
              <span style={{ position: 'absolute', right: 4, bottom: 4, background: 'rgba(51,36,27,0.65)', color: '#FBF6EE', fontSize: 11, fontWeight: 700, borderRadius: 8, padding: '1px 6px' }}>
                {photos.length}
              </span>
            )}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <p style={{ fontSize: 12, color: T.muted, margin: 0 }}>
            {new Date(memory.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
            {memory.location ? ` · ${memory.location}` : ''}
            {memory.favorite && <Star size={12} fill={CONTEXT.envies} color={CONTEXT.envies} style={{ verticalAlign: -1, marginLeft: 6 }} />}
          </p>
          {memory.title && <p style={{ fontFamily: T.display, fontSize: 16, fontWeight: 700, margin: 0, lineHeight: 1.2 }}>{memory.title}</p>}
          <p style={{
            margin: 0, fontSize: 14, lineHeight: 1.35, color: T.ink,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>{memory.text}</p>
          {authors.length > 0 && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 2, flexWrap: 'wrap' }}>
              {authors.map((a) => <NameChip key={a} name={a} />)}
              {authors.length > 1 && <span style={{ fontSize: 12, color: T.muted }}>{authors.length} versions</span>}
            </div>
          )}
        </div>
        </div>
      </LongPressWrapper>
    </Card>
  );
};

/** Liste des journées à raconter (photos de l'album, pas encore de récit). */
const ToTellList: React.FC<{ days: { day: string; photos: { id: string }[] }[]; onRaconter: (day: string) => void }> = ({ days, onRaconter }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <p style={{ fontSize: 13, color: T.muted, margin: 0 }}>Les journées de l'album TS avec plusieurs photos, pas encore racontées.</p>
    {days.map(({ day, photos }) => (
      <Card key={day} onClick={() => onRaconter(day)} style={{ cursor: 'pointer', padding: 10, display: 'flex', gap: 10, alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
          {photos.slice(0, 3).map((p) => (
            <img key={p.id} src={`${albumPhotoUrl(p.id)}?size=thumbnail`} alt="" loading="lazy" style={{ width: 46, height: 46, borderRadius: 8, objectFit: 'cover', background: T.paper2 }} />
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: T.ink }}>
            {new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          <p style={{ margin: 0, fontSize: 13, color: T.muted }}>{photos.length} photos · Raconter</p>
        </div>
        <ChevronRight size={18} color={T.muted} />
      </Card>
    ))}
    {days.length === 0 && <p style={{ fontSize: 14, color: T.muted }}>Tout est raconté pour l'instant.</p>}
  </div>
);

const monthOf = (m: Memory) => (m.date || m.created_at || '').slice(0, 7);

/** Repère de mois dans le fil, avec une bande de vignettes pour retrouver un moment d'un coup d'œil. */
const MonthHeader: React.FC<{ month: string; items: Memory[]; onOpen: (m: Memory) => void }> = ({ month, items, onOpen }) => {
  const label = month ? new Date(`${month}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : 'Sans date';
  const withPhoto = items.filter((m) => memoryPhotos(m)[0]).slice(0, 12);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: T.muted, textTransform: 'capitalize', letterSpacing: 0.2 }}>
        {label} <span style={{ fontWeight: 500 }}>· {items.length}</span>
      </p>
      {withPhoto.length > 1 && (
        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', scrollbarWidth: 'none' }}>
          {withPhoto.map((m) => {
            const url = memoryPhotos(m)[0];
            return (
              <button key={m.id} onClick={() => onOpen(m)} aria-label={m.title || 'Ouvrir'} style={{ padding: 0, border: 'none', background: 'none', cursor: 'pointer', flexShrink: 0 }}>
                <img src={url.startsWith('./souvenirs/') ? `${url}?size=thumbnail` : url} alt="" loading="lazy" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover', display: 'block', background: T.paper2 }} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
