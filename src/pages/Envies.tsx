import React, { useEffect, useState } from 'react';
import { Plus, Check, Trash2, Pencil, MoreHorizontal, ChevronDown, Moon, CalendarDays, BellRing, Heart, Dices } from 'lucide-react';
import { useBucketStore } from '../stores/bucketStore';
import { useMemoryStore } from '../stores/memoryStore';
import { Card, Button, Modal, ErrorBanner, Spinner, ActionSheet } from '../components/UI';
import { SwipeRow } from '../components/Feedback';
import { AuthorTag } from '../components/AuthorTag';
import { showUndo } from '../stores/undoStore';
import { BucketItem, Memory } from '../types';
import { formatDate, todayKey } from '../services/time';
import { CONTEXT } from '../theme';
import { duo, isShared, setWants, useBulleData, wants } from '../services/bulle';

interface EnviesPageProps {
  onCreateMemoryFor?: (item: BucketItem) => void;
}

type Filter = 'tout' | 'ce_soir' | 'plus_tard';
const TIMING_LABEL = { ce_soir: 'Bientôt', plus_tard: 'Un jour' } as const;

export const EnviesPage: React.FC<EnviesPageProps> = ({ onCreateMemoryFor }) => {
  const { items, loading, error, loadItems, addItem, toggleComplete, updateTitle, deleteItem, restoreItem } = useBucketStore();
  const memories = useMemoryStore((s) => s.memories);
  useBulleData();
  const { me, other } = duo();
  const [picking, setPicking] = useState(false);
  const [filter, setFilter] = useState<Filter>('tout');
  const [newTitle, setNewTitle] = useState('');
  const [newTiming, setNewTiming] = useState<'ce_soir' | 'plus_tard'>('plus_tard');
  const [newDue, setNewDue] = useState('');
  const [editDue, setEditDue] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [actionItem, setActionItem] = useState<BucketItem | null>(null);
  const [viewingMemory, setViewingMemory] = useState<Memory | null>(null);
  const [editItem, setEditItem] = useState<BucketItem | null>(null);
  const [editTitle, setEditTitle] = useState('');

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const memoryFor = (id: string) => memories.find((m) => m.source === 'bucket' && m.source_id === id);

  const handleAdd = async () => {
    if (!newTitle.trim()) return;
    await addItem(newTitle.trim(), newTiming, newDue || null);
    setNewTitle('');
    setNewDue('');
    setShowAdd(false);
  };

  const toggle = async (item: BucketItem) => {
    await toggleComplete(item.id);
    showUndo(item.completed ? 'Remise dans la liste.' : 'Bravo, envie réalisée !', () => restoreItem(item));
  };
  const remove = async (item: BucketItem) => {
    await deleteItem(item.id);
    showUndo('Envie supprimée.', () => restoreItem(item));
  };
  const saveEdit = async () => {
    if (!editItem || !editTitle.trim()) return;
    await updateTitle(editItem.id, editTitle.trim(), editDue || null);
    setEditItem(null);
  };

  // Les envies avec une échéance passent en premier, la plus proche d'abord.
  const pending = items
    .filter((i) => !i.completed && (filter === 'tout' || i.timing === filter))
    .sort((a, b) => (a.due_date ? 0 : 1) - (b.due_date ? 0 : 1) || (a.due_date || '').localeCompare(b.due_date || ''));
  // Celles dont vous avez envie tous les deux sont mises en avant, le reste suit.
  const shared = pending.filter(isShared);
  const others = pending.filter((i) => !isShared(i));
  const done = items
    .filter((i) => i.completed)
    .sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''));
  const counts = {
    tout: items.filter((i) => !i.completed).length,
    ce_soir: items.filter((i) => !i.completed && i.timing === 'ce_soir').length,
    plus_tard: items.filter((i) => !i.completed && i.timing === 'plus_tard').length,
  };

  return (
    <div className="stack page">
      {error && <ErrorBanner message={error} />}

      {showAdd ? (
        <Card style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            className="field"
            type="text"
            placeholder="Une envie..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            autoFocus
          />
          <div className="segmented">
            <button className={newTiming === 'ce_soir' ? 'on' : ''} onClick={() => setNewTiming('ce_soir')}>Bientôt</button>
            <button className={newTiming === 'plus_tard' ? 'on' : ''} onClick={() => setNewTiming('plus_tard')}>Un jour</button>
          </div>
          <DueField value={newDue} onChange={setNewDue} />
          <div className="row">
            <Button variant="secondary" full onClick={() => setShowAdd(false)}>Annuler</Button>
            <Button full onClick={handleAdd} style={{ background: CONTEXT.envies, color: '#FBF6EE' }}>Ajouter</Button>
          </div>
        </Card>
      ) : (
        <button className="add-line" onClick={() => setShowAdd(true)}>
          <Plus size={18} /> Une envie ?
        </button>
      )}

      {counts.tout > 1 && (
        <button className="big-action pick" style={{ background: CONTEXT.envies }} onClick={() => setPicking(true)}>
          <span><span className="big-action-title">On fait quoi ?</span><span className="big-action-sub">Bulle choisit une envie pour vous</span></span>
          <Dices size={28} />
        </button>
      )}

      {counts.tout > 0 && (
        <div className="filters" role="tablist">
          {(['tout', 'ce_soir', 'plus_tard'] as Filter[]).map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
              {f === 'tout' ? 'Tout' : TIMING_LABEL[f]} <span className="count">{counts[f]}</span>
            </button>
          ))}
        </div>
      )}

      {loading && items.length === 0 ? (
        <Spinner />
      ) : (
        <>
          <section className="stack-sm">
            {[...shared, ...others].map((item, idx) => (
              <React.Fragment key={item.id}>
              {shared.length > 0 && idx === 0 && <h2 className="section-title">Vous en avez envie tous les deux</h2>}
              {shared.length > 0 && idx === shared.length && <h2 className="section-title" style={{ marginTop: 14 }}>Les autres idées</h2>}
              <SwipeRow onSwipeRight={() => toggle(item)} rightLabel="Fait !" rightColor={CONTEXT.envies} onSwipeLeft={() => setActionItem(item)}>
                <div className="item">
                  <button className="check" style={{ borderColor: CONTEXT.envies }} onClick={() => toggle(item)} aria-label="Marquer comme réalisée" />
                  <div className="item-body">
                    <p className="item-title">{item.title}</p>
                    <p className="item-meta">
                      {item.timing === 'ce_soir' ? <Moon size={12} /> : <CalendarDays size={12} />} {TIMING_LABEL[item.timing]}
                      {item.due_date && <DueTag day={item.due_date} />}
                      <AuthorTag author={item.author} inline />
                    </p>
                  </div>
                  <button className={`envie-heart${wants(item, me) ? ' on' : ''}`} aria-pressed={!!wants(item, me)} aria-label={wants(item, me) ? "J'en ai envie" : "Dire que j'en ai envie aussi"}
                    onClick={() => { const yes = !wants(item, me); setWants(item, yes); if (yes && wants(item, other)) showUndo('Vous en avez envie tous les deux !'); }}>
                    <Heart size={20} fill={wants(item, me) ? 'currentColor' : 'none'} />
                  </button>
                  <button className="icon-btn" onClick={() => setActionItem(item)} aria-label="Options"><MoreHorizontal size={18} /></button>
                </div>
              </SwipeRow>
              </React.Fragment>
            ))}
            {pending.length === 0 && counts.tout > 0 && <p className="empty">Rien dans cette catégorie pour l'instant.</p>}
          </section>

          {items.length === 0 && (
            <p className="empty">Une petite idée aujourd'hui peut devenir un bel instant demain. Glissez une envie vers la droite quand elle est réalisée.</p>
          )}

          {done.length > 0 && (
            <section className="stack-sm">
              <button className="section-toggle" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
                <span>Réalisées ({done.length})</span>
                <ChevronDown size={18} style={{ transform: showDone ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
              </button>
              {showDone &&
                done.map((item) => {
                  const linked = memoryFor(item.id);
                  return (
                    <SwipeRow key={item.id} onSwipeLeft={() => setActionItem(item)}>
                      <div className="item faded">
                        <button className="check done" style={{ background: CONTEXT.envies, borderColor: CONTEXT.envies }} onClick={() => toggle(item)} aria-label="Remettre dans la liste">
                          <Check size={13} />
                        </button>
                        <div className="item-body">
                          <p className="item-title">{item.title}</p>
                          <p className="item-meta">
                            {item.completed_at ? `Le ${formatDate(item.completed_at)}` : 'Réalisée'}
                            {item.completed_by ? `, coché par ${item.completed_by}` : ''}
                          </p>
                          {linked ? (
                            <button className="link-btn" style={{ color: CONTEXT.envies, padding: '4px 0', textAlign: 'left' }} onClick={() => setViewingMemory(linked)}>
                              Voir l'instant
                            </button>
                          ) : (
                            onCreateMemoryFor && (
                              <button className="link-btn" style={{ color: CONTEXT.envies, padding: '4px 0', textAlign: 'left' }} onClick={() => onCreateMemoryFor(item)}>
                                + Garder cet instant
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </SwipeRow>
                  );
                })}
            </section>
          )}
        </>
      )}

      {picking && <PickEnvie items={shared.length > 1 ? shared : pending} onClose={() => setPicking(false)} />}

      <ActionSheet
        isOpen={!!actionItem}
        onClose={() => setActionItem(null)}
        items={
          actionItem
            ? [
                { key: 'edit', icon: <Pencil size={16} />, label: 'Modifier', onClick: () => { setEditItem(actionItem); setEditTitle(actionItem.title); setEditDue(actionItem.due_date || ''); } },
                { key: 'toggle', icon: <Check size={16} />, label: actionItem.completed ? 'Remettre dans la liste' : 'Réalisée', onClick: () => toggle(actionItem) },
                { key: 'delete', icon: <Trash2 size={16} color="var(--rust)" />, label: 'Supprimer', danger: true, onClick: () => remove(actionItem) },
              ]
            : []
        }
      />

      <Modal isOpen={!!editItem} onClose={() => setEditItem(null)} title="Modifier l'envie">
        <div className="stack">
          <input className="field" type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} autoFocus />
          <DueField value={editDue} onChange={setEditDue} />
          <Button full onClick={saveEdit} style={{ background: CONTEXT.envies, color: '#FBF6EE' }}>Enregistrer</Button>
        </div>
      </Modal>

      <Modal isOpen={!!viewingMemory} onClose={() => setViewingMemory(null)} title="Instant">
        {viewingMemory && (
          <div className="stack">
            {viewingMemory.photo_url && <img src={viewingMemory.photo_url} alt="" style={{ width: '100%', maxHeight: 280, borderRadius: 'var(--radius)', objectFit: 'cover' }} />}
            <p className="muted">{viewingMemory.poetic || formatDate(viewingMemory.date)}</p>
            <p className="ink" style={{ fontSize: 17, lineHeight: 1.5, margin: 0 }}>{viewingMemory.text}</p>
            {viewingMemory.location && <p className="muted">{viewingMemory.location}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
};

/** Les envies défilent, puis l'une d'elles s'arrête. */
const PickEnvie: React.FC<{ items: BucketItem[]; onClose: () => void }> = ({ items, onClose }) => {
  const [pool] = useState(items);
  const [n, setN] = useState(0);
  const [spin, setSpin] = useState(0);
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    let turns = 14 + Math.floor(Math.random() * pool.length);
    let timer: ReturnType<typeof setTimeout>;
    setStopped(false);
    const roll = () => {
      setN((x) => x + 1);
      turns--;
      if (turns > 0) timer = setTimeout(roll, 60 + Math.max(0, 9 - turns) * 32);
      else setStopped(true);
    };
    timer = setTimeout(roll, 60);
    return () => clearTimeout(timer);
  }, [spin, pool.length]);
  return (
    <Modal isOpen onClose={onClose} title="On fait quoi ?">
      <div className="stack">
        <p className={`pick-name${stopped ? ' stopped' : ''}`} aria-live="polite">{pool[n % pool.length]?.title}</p>
        <div className="row">
          <Button full variant="secondary" disabled={!stopped} onClick={() => setSpin((x) => x + 1)}>Relancer</Button>
          <Button full disabled={!stopped} style={stopped ? { background: CONTEXT.envies, color: '#FBF6EE' } : undefined} onClick={() => { showUndo('Allez, on le fait !'); onClose(); }}>On le fait !</Button>
        </div>
      </div>
    </Modal>
  );
};

/** Échéance facultative. Un rappel arrive sur vos deux téléphones 3 jours avant. */
const DueField: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <div className="stack-sm">
    <label className="muted small" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <BellRing size={14} /> Échéance (facultatif)
    </label>
    <div className="row">
      <input className="field grow" type="date" value={value} min={todayKey()} onChange={(e) => onChange(e.target.value)} />
      {value && <button className="link-btn quiet" onClick={() => onChange('')}>Retirer</button>}
    </div>
    {value && <p className="muted small" style={{ margin: 0 }}>Rappel 3 jours avant, sur vos deux téléphones.</p>}
  </div>
);

const DueTag: React.FC<{ day: string }> = ({ day }) => {
  const today = todayKey();
  const late = day < today;
  const soon = !late && day <= todayKey(new Date(Date.now() + 3 * 86400000));
  const label = new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return (
    <span style={{ marginLeft: 8, fontWeight: late || soon ? 700 : 500, color: late ? 'var(--rust)' : soon ? 'var(--context-envies)' : undefined }}>
      · {late ? `Échéance passée (${label})` : day === today ? "Aujourd'hui" : `Avant le ${label}`}
    </span>
  );
};
