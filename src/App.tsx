import React, { useState, useEffect, useRef } from 'react';
import { Sofa, Image, Users, Sparkles, HandHeart, Camera, X, UserRound, Plus } from 'lucide-react';
import { Plante } from './components/Plante';
import { BandeauVersion } from './components/Version';
import { UndoToast } from './components/Feedback';
import { QuickAdd } from './components/QuickAdd';
import { useMemoryStore } from './stores/memoryStore';
import { useGameStore } from './stores/gameStore';
import { useBucketStore } from './stores/bucketStore';
import { usePrayerStore } from './stores/prayerStore';
import { useCollectionStore } from './stores/collectionStore';
import { useCustomContentStore } from './stores/customContentStore';
import { HomePage } from './pages/Home';
import { ColorEditor } from './pages/ColorEditor';
// Import direct (pas de chargement différé) : toutes les pages restent
// disponibles hors ligne, même celles jamais ouvertes.
import { InstantsPage } from './pages/Instants';
import { AdeuxPage } from './pages/Adeux';
import { EnviesPage } from './pages/Envies';
import { PrayerPage } from './pages/Prayer';
import { Button, Modal, ErrorBanner } from './components/UI';
import { DEFAULT_GAMES } from './services/adeuxContent';
import { trashPhoto } from './services/db';
import { queuePhotoUpload } from './services/photoUpload';
import { config, refresh, onRefresh } from './services/api';
import { pullSharedSettingsToLocal } from './services/settings';
import { SetupScreen, AccountModal, SyncBadge } from './components/Account';
import { extractPhotoMetadata, reverseGeocodeCity } from './services/photoService';
import { BucketItem, PrayerTopic, Memory } from './types';
import { T, CONTEXT, SOURCE_COLORS, SOURCE_LABELS, ThemeName, THEME_LABELS, THEME_ORDER, applyTheme, chooseTheme, getStoredTheme } from './theme';
import { applyStoredOverrides } from './services/colorOverrides';
import { ImmichPicker } from './components/ImmichPicker';
import { showNotice } from './stores/undoStore';
import { todayKey } from './services/time';
import { LiveInvite } from './components/LiveInvite';
import { OfflineBanner } from './components/OfflineBanner';
import { liveGet, liveJoin, type LiveGame } from './services/live';
import { Moment } from './components/Moment';
import { JoursModal } from './components/Jours';
import { MotsModal, MotReader } from './components/Mots';
import { Retro } from './components/Retro';
import { readLocal, unreadMots, useBulleData, writeLocal, type Mot } from './services/bulle';
import { waitingForMe, dailyAnswers } from './services/daily';
import { quizPending } from './services/quiz';
import { jeuxAMoi } from './services/parties';
import { dessinsToGuess, ideesCommunes } from './services/ensemble';

type Source = 'manual' | 'game' | 'bucket' | 'prayer' | 'thecouple';
type Tab = 'sofa' | 'instants' | 'adeux' | 'envies' | 'priere';

interface MemoryPrefill {
  text?: string;
  source: Source;
  source_id?: string;
  /** Raconter une journée de l'album : date du jour et ses photos proposées. */
  day?: string;
  /** Photo déjà choisie (un dessin gardé, par exemple). */
  photo?: File;
}

function App() {
  const [ready, setReady] = useState(config.isReady());
  if (!ready) return <SetupScreen onDone={() => setReady(true)} />;
  return <AppContent onLogout={() => setReady(false)} />;
}

function AppContent({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('sofa');
  const [theme, setTheme] = useState<ThemeName>(getStoredTheme());
  const [showCreateMemory, setShowCreateMemory] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftImmich, setDraftImmich] = useState<string[]>([]);
  const [draftLocation, setDraftLocation] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftSource, setDraftSource] = useState<Source>('manual');
  const [draftSourceId, setDraftSourceId] = useState<string | undefined>(undefined);
  const [draftPhotoFile, setDraftPhotoFile] = useState<File | null>(null);
  const [draftPhotoPreview, setDraftPhotoPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showColorEditor, setShowColorEditor] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [initialGame, setInitialGame] = useState<string | null>(null);
  const [joinedLive, setJoinedLive] = useState<LiveGame | null>(null);
  const [openMemoryId, setOpenMemoryId] = useState<string | null>(null); // ouvert depuis une notification
  const [draftsView, setDraftsView] = useState(0); // >0 : Instants s'ouvre sur les brouillons
  const [fromHome, setFromHome] = useState(false); // jeu ouvert depuis l'accueil : on y revient en le fermant
  const [moment, setMoment] = useState<{ only: 'meteo' | null } | null>(null);
  const [jours, setJours] = useState<string | null>(null);
  const [showMots, setShowMots] = useState(false);
  const [readingMot, setReadingMot] = useState<Mot | null>(null);
  const [retro, setRetro] = useState<string | null>(null);
  const dots = useNavDots(tab);
  /** Ouvre un instant depuis n'importe où (accueil, calendrier, moment du jour). */
  const openMemory = (id: string) => { setMoment(null); setJours(null); setOpenMemoryId(id); setTab('instants'); };
  const mainRef = useRef<HTMLElement>(null);
  /** Toucher l'onglet où l'on est déjà fait remonter la page. */
  const goTab = (t: Tab) => {
    if (t === tab) mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    else setTab(t);
  };
  const joinLive = (g: LiveGame) => { setJoinedLive(g); setInitialGame(g.game); setTab('adeux'); };
  // En quittant « À deux », la partie rejointe est oubliée (elle ne se rouvre pas au retour).
  useEffect(() => { if (tab !== 'adeux') { setJoinedLive(null); setFromHome(false); } }, [tab]);

  useEffect(() => {
    applyTheme(theme);
    applyStoredOverrides();
  }, [theme]);

  const [plante, setPlante] = useState(false);
  const cycleTheme = () => {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length];
    chooseTheme(next);
    setTheme(next);
    showNotice(`Thème : ${THEME_LABELS[next]}`, undefined, undefined, 1800);
  };

  // Stores
  const setGames = useGameStore((state) => state.setGames);
  const loadSessions = useGameStore((state) => state.loadSessions);
  const addMemory = useMemoryStore((state) => state.addMemory);
  const memories = useMemoryStore((state) => state.memories);
  const updateMemoryAction = useMemoryStore((state) => state.updateMemory);
  const loadMemories = useMemoryStore((state) => state.loadMemories);
  const loadBucketItems = useBucketStore((state) => state.loadItems);
  const loadPrayerTopics = usePrayerStore((state) => state.loadTopics);
  const loadCollections = useCollectionStore((state) => state.loadCollections);
  const loadCustomContent = useCustomContentStore((state) => state.loadCustomContent);

  useEffect(() => {
    setGames(DEFAULT_GAMES);
    const loadAll = () => {
      loadMemories();
      loadBucketItems();
      loadPrayerTopics();
      loadCollections();
      loadCustomContent();
      loadSessions();
    };
    // 1. Affichage immédiat depuis la copie locale.
    loadAll();
    // 2. Quand le Sheets répond, on recharge tout (y compris les réglages partagés).
    const unsubscribe = onRefresh(() => {
      pullSharedSettingsToLocal();
      setTheme(getStoredTheme());
      applyStoredOverrides();
      loadAll();
    });
    const sync = () => refresh().catch(() => undefined);
    sync();
    // 3. On resynchronise au retour sur l'app et toutes les 2 minutes,
    //    pour voir ce que l'autre a ajouté.
    const onVisible = () => document.visibilityState === 'visible' && sync();
    document.addEventListener('visibilitychange', onVisible);
    const interval = setInterval(() => document.visibilityState === 'visible' && sync(), 120000);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(interval);
    };
  }, [setGames, loadMemories, loadBucketItems, loadPrayerTopics, loadCollections, loadCustomContent, loadSessions]);

  // Ouverture depuis une notification : « ?go=… » au lancement, ou message du service worker.
  useEffect(() => {
    const go = (target: string) => {
      if (target === 'qdj') { setInitialGame('question-du-jour'); setTab('adeux'); }
      else if (target?.startsWith('jeu:')) { setInitialGame(target.slice(4)); setTab('adeux'); refresh().catch(() => undefined); }
      else if (target === 'plante') { setTab('sofa'); setPlante(true); refresh().catch(() => undefined); }
      else if (target === 'dessin') { setInitialGame('dessine'); setTab('adeux'); refresh().catch(() => undefined); }
      else if (target === 'live') {
        // Invitation à une partie à distance : on rejoint directement.
        setTab('adeux');
        liveGet()
          .then((g) => (g && g.status === 'waiting' && g.guest === config.me() ? liveJoin(g.id) : null))
          .then((g) => g && g.status === 'playing' && joinLive(g))
          .catch(() => undefined);
      }
      else if (target === 'mots') {
        // Un mot reçu : on ouvre l'enveloppe dès qu'elle est arrivée sur ce téléphone.
        setTab('sofa');
        refresh().catch(() => undefined).then(() => { const [m] = unreadMots(); if (m) setReadingMot(m); });
      }
      else if (target === 'instants') setTab('instants');
      else if (target.startsWith('instant:')) { setOpenMemoryId(target.slice('instant:'.length)); setTab('instants'); }
      else if (target === 'envies') setTab('envies');
      else if (target === 'priere') setTab('priere');
      else if (target.startsWith('raconter:')) { setTab('sofa'); openCreateMemory({ source: 'manual', day: target.slice('raconter:'.length) }); }
      else setTab('sofa');
    };
    const params = new URLSearchParams(window.location.search);
    const first = params.get('go');
    if (first) {
      go(first);
      window.history.replaceState(null, '', window.location.pathname);
    }
    const onMessage = (e: MessageEvent) => e.data?.type === 'bulle-go' && go(String(e.data.go || 'sofa'));
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreateMemory = (prefill?: MemoryPrefill) => {
    setEditingId(null);
    setEditingDraft(false);
    setDraftText(prefill?.text || '');
    setDraftTitle('');
    setDraftImmich([]);
    setDraftLocation('');
    setDraftDate(prefill?.day || todayKey());
    setDraftSource(prefill?.source || 'manual');
    setDraftSourceId(prefill?.source_id);
    setDraftPhotoFile(null);
    setDraftPhotoPreview(null);
    setRemovePhoto(false);
    setSaveError(null);
    setShowDetails(false);
    setShowCreateMemory(true);
    if (prefill?.photo) handlePhotoSelect(prefill.photo);
  };

  const openEditMemory = (memory: Memory) => {
    setEditingId(memory.id);
    setEditingDraft(!!memory.draft);
    setDraftText(memory.text);
    setDraftTitle(memory.title || '');
    setDraftImmich(Array.isArray(memory.immich_ids) ? memory.immich_ids : []);
    setDraftLocation(memory.location || '');
    setDraftDate(memory.date ? memory.date.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setDraftSource(memory.source);
    setDraftSourceId(memory.source_id);
    setDraftPhotoFile(null);
    setDraftPhotoPreview(memory.photo_url || null);
    setRemovePhoto(false);
    setSaveError(null);
    setShowDetails(true);
    setShowCreateMemory(true);
  };

  const [showDetails, setShowDetails] = useState(false);
  const draftBox = useRef<HTMLTextAreaElement>(null);
  const [locatingPhoto, setLocatingPhoto] = useState(false);

  const handlePhotoSelect = (file: File | null) => {
    setDraftPhotoFile(file);
    setRemovePhoto(file === null);
    if (file) {
      const reader = new FileReader();
      reader.onload = () => setDraftPhotoPreview(reader.result as string);
      reader.readAsDataURL(file);

      // Préremplissage depuis les métadonnées EXIF (date + lieu), sans
      // bloquer l'UI ; l'utilisateur peut toujours corriger ensuite.
      setLocatingPhoto(true);
      extractPhotoMetadata(file)
        .then(async (meta) => {
          if (meta.date) setDraftDate(meta.date.slice(0, 10));
          if (meta.latitude != null && meta.longitude != null) {
            const city = await reverseGeocodeCity(meta.latitude, meta.longitude);
            if (city) setDraftLocation(city);
          }
        })
        .finally(() => setLocatingPhoto(false));
    } else {
      setDraftPhotoPreview(null);
    }
  };

  /** asDraft : garder en brouillon (visible seulement par moi, pas de notification). */
  const handleCreateMemory = async (asDraft = false) => {
    if (!draftText.trim() && !(asDraft && (draftTitle.trim() || draftImmich.length))) return;
    setSaving(true);
    setSaveError(null);
    try {
      // La photo est envoyée en arrière-plan, après l'enregistrement de l'instant.
      const photo_url: string | undefined = undefined;
      const photo_file_id: string | undefined = undefined;
      const photoToSend = draftPhotoFile;
      const previousFileId = editingId ? memories.find((m) => m.id === editingId)?.photo_file_id : undefined;

      if (editingId) {
        const updates: Partial<Memory> = {
          title: (draftTitle.trim() || null) as any,
          immich_ids: draftImmich,
          text: draftText.trim(),
          date: draftDate ? new Date(draftDate).toISOString() : undefined,
          location: draftLocation || undefined,
          source: draftSource,
          source_id: draftSourceId,
          draft: asDraft ? true : (null as any),
          updated_at: new Date().toISOString(),
        };
        // Publier un brouillon : il apparaît comme un nouvel instant pour l'autre.
        if (editingDraft && !asDraft) updates.created_at = new Date().toISOString();
        if (removePhoto && !photoToSend) {
          updates.photo_url = null as any;
          updates.photo_file_id = null as any;
          trashPhoto(previousFileId);
        }
        await updateMemoryAction(editingId, updates);
        if (photoToSend) queuePhotoUpload(editingId, photoToSend, previousFileId);
      } else {
        const memory = {
          title: draftTitle.trim() || undefined,
          immich_ids: draftImmich.length ? draftImmich : undefined,
          text: draftText.trim(),
          date: draftDate ? new Date(draftDate).toISOString() : new Date().toISOString(),
          // L'ambiance n'est plus choisie manuellement : la couleur affichée
          // dépend désormais automatiquement de ce à quoi l'instant est lié
          // (voir SOURCE_COLORS). On garde une valeur neutre par défaut.
          ambiance: 'calme' as any,
          location: draftLocation || undefined,
          source: draftSource,
          source_id: draftSourceId,
          photo_url,
          photo_file_id,
          draft: asDraft || undefined,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        const saved = await addMemory(memory);
        if (photoToSend && saved) queuePhotoUpload(saved.id, photoToSend);
      }
      setShowCreateMemory(false);
      setEditingId(null);
    } catch (e: any) {
      setSaveError(e?.message || "Une erreur est survenue lors de l'enregistrement.");
    }
    setSaving(false);
  };

  const knownLocations = React.useMemo(
    () => Array.from(new Set(memories.map((m) => m.location).filter(Boolean))) as string[],
    [memories]
  );

  const handleCreateMemoryForBucket = (item: BucketItem) => {
    openCreateMemory({ text: item.title, source: 'bucket', source_id: item.id });
  };

  const handleCreateMemoryForPrayer = (topic: PrayerTopic) => {
    openCreateMemory({ text: topic.title, source: 'prayer', source_id: topic.id });
  };

  const handleCreateMemoryForAdeux = (prefill: { text: string; source_id: string; photo?: File }) => {
    openCreateMemory({ photo: prefill.photo, text: prefill.text, source: 'game', source_id: prefill.source_id });
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        background: T.paper,
        fontFamily: T.font,
        // Couleur de l'action principale : celle de la rubrique où l'on est.
        ['--section' as string]: tab === 'sofa' ? 'var(--accent)' : tab === 'adeux' ? CONTEXT.adeux : tab === 'envies' ? CONTEXT.envies : tab === 'priere' ? CONTEXT.priere : CONTEXT.instants,
      }}
    >
      {/* En-tête : titre de la page, bordé d'une frise façon tapis mosaïque */}
      <header className="app-header">
        <h1 className="app-title">{TAB_TITLES[tab]}</h1>
        <div className="row">
          <SyncBadge />
          {/* Le « + » ne sert que sur l'accueil : ailleurs, chaque rubrique a son propre bouton d'ajout. */}
          {tab === 'sofa' && (
            <button onClick={() => setShowQuickAdd(true)} className="icon-btn" aria-label="Ajouter un mot, une envie, une prière ou un instant">
              <Plus size={24} />
            </button>
          )}
          <button onClick={() => setShowAccount(true)} className="icon-btn" aria-label="Vous deux">
            <UserRound size={20} />
          </button>
        </div>
      </header>

      <OfflineBanner />

      {/* Content */}
      <BandeauVersion />
      <main className="app-content" ref={mainRef} key={tab}>
        {tab === 'sofa' && (
          <HomePage
            onNavigate={(t, game) => { setInitialGame(game || null); setTab(t as Tab); setFromHome(!!game); }}
            theme={theme}
            onCycleTheme={cycleTheme}
            onOpenColorEditor={() => setShowColorEditor(true)}
            onRaconter={(day) => openCreateMemory({ source: 'manual', day })}
            onOpenDrafts={() => { setDraftsView((n) => n + 1); setTab('instants'); }}
            onOpenMemory={openMemory}
            onMoment={(only) => setMoment({ only: only || null })}
            onJours={setJours}
            onMots={() => setShowMots(true)}
            onReadMot={setReadingMot}
            onRetro={setRetro}
            onPlante={() => setPlante(true)}
          />
        )}
        {tab === 'instants' && <InstantsPage key={draftsView} onJours={() => setJours(todayKey().slice(0, 7))} showDrafts={draftsView > 0} onRaconter={(day) => openCreateMemory({ source: 'manual', day })} openId={openMemoryId} onOpened={() => setOpenMemoryId(null)} onCreateClick={() => openCreateMemory()} onEditClick={openEditMemory} />}
        {tab === 'adeux' && <AdeuxPage onCreateMemoryFor={handleCreateMemoryForAdeux} initialGame={initialGame} joined={joinedLive} onExit={fromHome ? () => setTab('sofa') : undefined} />}
        {tab === 'envies' && <EnviesPage onCreateMemoryFor={handleCreateMemoryForBucket} />}
        {tab === 'priere' && <PrayerPage onCreateMemoryFor={handleCreateMemoryForPrayer} />}
      </main>

      <UndoToast />
      <LiveInvite onJoin={joinLive} onJoinQuiz={(theme) => { setInitialGame(`tu-preferes:${theme}:${Date.now()}`); setTab('adeux'); }} hiddenId={joinedLive?.id} />
      <QuickAdd
        isOpen={showQuickAdd}
        onClose={() => setShowQuickAdd(false)}
        onInstant={() => { setShowQuickAdd(false); openCreateMemory(); }}
        defaultKind={tab === 'priere' ? 'priere' : tab === 'instants' ? 'instant' : 'envie'}
      />

      {/* Navigation : le « parquet », en lames de bois rayé */}
      <nav className="app-nav" aria-label="Sections">
        <NavButton icon={<Sofa size={21} />} label="Accueil" active={tab === 'sofa'} dot={dots.sofa} onClick={() => goTab('sofa')} />
        <NavButton icon={<Image size={21} />} label="Instants" active={tab === 'instants'} dot={dots.instants} onClick={() => { if (draftsView) setDraftsView(0); goTab('instants'); }} />
        <NavButton icon={<Users size={21} />} label="À deux" active={tab === 'adeux'} dot={dots.adeux} onClick={() => { setInitialGame(null); setFromHome(false); goTab('adeux'); }} />
        <NavButton icon={<Sparkles size={21} />} label="Envies" active={tab === 'envies'} dot={dots.envies} onClick={() => goTab('envies')} />
        <NavButton icon={<HandHeart size={21} />} label="Prière" active={tab === 'priere'} dot={dots.priere} onClick={() => goTab('priere')} />
      </nav>

      {moment && <Moment only={moment.only} onClose={() => setMoment(null)} onOpenMemory={openMemory} onRaconter={(day) => { setMoment(null); openCreateMemory({ source: 'manual', day }); }} />}
      <JoursModal start={jours} onClose={() => setJours(null)} onOpenMemory={openMemory} onRetro={setRetro}
        onRaconter={(day) => { setJours(null); openCreateMemory({ source: 'manual', day }); }} />
      <MotsModal isOpen={showMots} onClose={() => setShowMots(false)} onRead={setReadingMot} />
      <MotReader mot={readingMot} onClose={() => setReadingMot(null)} onReply={() => { setReadingMot(null); setShowMots(true); }} />
      {plante && <Plante onClose={() => setPlante(false)} />}
      {retro && <Retro prefix={retro} onClose={() => setRetro(null)} />}

      {/* Create Memory (Instant) Modal */}
      <Modal isOpen={showCreateMemory} onClose={() => setShowCreateMemory(false)} title={editingDraft ? 'Brouillon' : editingId ? 'Modifier' : draftImmich.length || draftTitle ? 'Raconter' : 'Garder un instant'}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {saveError && <ErrorBanner message={saveError} />}
          <input
            className="field"
            placeholder="Un titre, si tu veux"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            aria-label="Titre"
          />

          <textarea
            ref={draftBox}
            placeholder="Raconte ce moment..."
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            autoFocus
            style={{
              border: `1px solid ${T.border}`,
              borderRadius: T.radius,
              padding: '12px 16px',
              fontFamily: T.font,
              fontSize: 15,
              minHeight: 140,
              outline: 'none',
              resize: 'none',
              color: T.ink,
              background: T.surface,
            }}
          />

          {!draftText.trim() && !editingId && (
            <div className="amorces" aria-label="Pour commencer">
              {AMORCES.map((a) => <button key={a} type="button" onClick={() => { setDraftText(`${a} `); draftBox.current?.focus(); }}>{a}…</button>)}
            </div>
          )}

          <ImmichPicker day={draftDate} selected={draftImmich} onChange={(ids, city) => { setDraftImmich(ids); if (city && !draftLocation.trim()) setDraftLocation(city); }} />

          <div>
            <label style={{ fontSize: 14, color: T.muted, display: 'block', marginBottom: 8 }}>
              Photo du téléphone (optionnelle)
            </label>
            {draftPhotoPreview ? (
              <div style={{ position: 'relative', display: 'inline-block' }}>
                <img
                  src={draftPhotoPreview}
                  alt=""
                  style={{ width: '100%', maxHeight: 180, borderRadius: T.radius, objectFit: 'cover' }}
                />
                <button
                  onClick={() => handlePhotoSelect(null)}
                  style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    background: 'rgba(0,0,0,0.55)',
                    border: 'none',
                    borderRadius: '50%',
                    width: 28,
                    height: 28,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={14} color="#fff" />
                </button>
              </div>
            ) : (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  border: `1px dashed ${T.border}`,
                  borderRadius: T.radius,
                  padding: '16px',
                  color: T.muted,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                <Camera size={18} />
                Ajouter une photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoSelect(e.target.files?.[0] || null)}
                  style={{ display: 'none' }}
                />
              </label>
            )}
          </div>

          {/* La date, le lieu et le lien sont déjà remplis au mieux : on les ouvre pour les changer. */}
          <button className="details-toggle" type="button" aria-expanded={showDetails} onClick={() => setShowDetails((v) => !v)}>
            <span>{draftDate === todayKey() ? "Aujourd'hui" : draftDate ? new Date(`${draftDate}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Sans date'}{locatingPhoto ? ' · lieu en cours…' : draftLocation ? ` · ${draftLocation}` : ''}{draftSource !== 'manual' && SOURCE_LABELS[draftSource as keyof typeof SOURCE_LABELS] ? ` · ${SOURCE_LABELS[draftSource as keyof typeof SOURCE_LABELS]}` : ''}</span>
            <b>{showDetails ? 'Masquer' : 'Date, lieu…'}</b>
          </button>
          {showDetails && <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              type="date"
              value={draftDate}
              onChange={(e) => setDraftDate(e.target.value)}
              style={{
                flex: 1,
                border: `1px solid ${T.border}`,
                borderRadius: T.radius,
                padding: '12px 16px',
                fontFamily: T.font,
                fontSize: 14,
                outline: 'none',
                color: T.ink,
                background: T.surface,
              }}
            />
            <input
              type="text"
              placeholder={locatingPhoto ? 'Détection du lieu...' : 'Lieu (optionnel)'}
              value={draftLocation}
              onChange={(e) => setDraftLocation(e.target.value)}
              list="known-locations"
              style={{
                flex: 1,
                border: `1px solid ${T.border}`,
                borderRadius: T.radius,
                padding: '12px 16px',
                fontFamily: T.font,
                fontSize: 14,
                outline: 'none',
                color: T.ink,
                background: T.surface,
              }}
            />
            <datalist id="known-locations">
              {knownLocations.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          </div>

          <div>
            <label style={{ fontSize: 14, color: T.muted, display: 'block', marginBottom: 8 }}>
              Lié à...
            </label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(Object.keys(SOURCE_LABELS) as (keyof typeof SOURCE_LABELS)[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setDraftSource(s)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 20,
                    border: draftSource === s ? `1px solid ${SOURCE_COLORS[s]}` : `1px solid ${T.border}`,
                    background: draftSource === s ? SOURCE_COLORS[s] : 'transparent',
                    color: draftSource === s ? 'var(--on-tone)' : T.muted,
                    fontSize: 14,
                    fontFamily: T.font,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {SOURCE_LABELS[s]}
                </button>
              ))}
            </div>
          </div>
          </>}

          <div style={{ display: 'flex', gap: 8 }}>
            <Button full variant="secondary" onClick={() => setShowCreateMemory(false)}>
              Annuler
            </Button>
            <Button full onClick={() => handleCreateMemory(false)} disabled={!draftText.trim() || saving}>
              {saving ? 'Enregistrement…' : editingDraft ? 'Publier' : editingId ? 'Enregistrer les modifications' : 'Garder ce moment'}
            </Button>
          </div>
          {(!editingId || editingDraft) && (
            <button className="link-btn quiet" disabled={saving || !(draftText.trim() || draftTitle.trim() || draftImmich.length)} onClick={() => handleCreateMemory(true)}>
              Garder en brouillon <span className="muted small">(visible seulement par toi)</span>
            </button>
          )}
        </div>
      </Modal>
      {showColorEditor && <ColorEditor theme={theme} onClose={() => setShowColorEditor(false)} />}
      <AccountModal isOpen={showAccount} onClose={() => setShowAccount(false)} onLogout={onLogout} />
    </div>
  );
}

/** Débuts de phrase, pour ne jamais rester devant une page blanche. */
const AMORCES = ['Ce que je veux retenir, c’est', 'On a bien ri quand', 'Ce jour-là, tu', 'Je ne m’attendais pas à'];

const TAB_TITLES: Record<string, string> = { sofa: 'Bulle', instants: 'Instants', adeux: 'À deux', envies: 'Envies', priere: 'Prière' };

/** Un point sur un onglet quand l'autre y a laissé du nouveau, ou que quelque chose t'y attend. */
function useNavDots(tab: Tab): Partial<Record<Tab, boolean>> {
  useBulleData();
  const memories = useMemoryStore((s) => s.memories);
  const envies = useBucketStore((s) => s.items);
  const prayers = usePrayerStore((s) => s.topics);
  const [, bump] = useState(0);
  useEffect(() => {
    writeLocal(`bulle_vu_${tab}`, new Date().toISOString());
    bump((n) => n + 1);
    return () => writeLocal(`bulle_vu_${tab}`, new Date().toISOString());
  }, [tab]);
  const me = config.me();
  const fresh = (t: Tab, rows: { author?: string; created_at: string }[]) => {
    let since = readLocal(`bulle_vu_${t}`);
    if (!since) { since = new Date().toISOString(); writeLocal(`bulle_vu_${t}`, since); } // première fois : rien n'est « nouveau »
    return t !== tab && rows.some((r) => r.author && r.author !== me && r.created_at > since!);
  };
  const answers = dailyAnswers();
  return {
    sofa: tab !== 'sofa' && (unreadMots().length > 0 || waitingForMe().length > 0 || (!answers[me] && Object.keys(answers).length > 0)),
    instants: fresh('instants', memories),
    adeux: tab !== 'adeux' && (quizPending().length > 0 || dessinsToGuess().length > 0 || jeuxAMoi().length > 0),
    envies: fresh('envies', envies) || (tab !== 'envies' && ideesCommunes().length > 0),
    priere: fresh('priere', prayers),
  };
}

const NavButton: React.FC<{ icon: React.ReactNode; label: string; active: boolean; dot?: boolean; onClick: () => void }> = ({ icon, label, active, dot, onClick }) => (
  <button className={`nav-btn${active ? ' on' : ''}`} onClick={onClick} aria-current={active ? 'page' : undefined}>
    <span className="nav-pill">{icon}{dot && <i className="nav-dot" aria-label="du nouveau" />}</span>
    {label}
  </button>
);

export default App;
