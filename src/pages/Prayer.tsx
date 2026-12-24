import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Check, BookHeart, MessageSquareText } from 'lucide-react';
import { usePrayerStore } from '../stores/prayerStore';
import { Card, Button, Modal, ErrorBanner, Spinner } from '../components/UI';
import { SwipeRow } from '../components/Feedback';
import { AuthorTag } from '../components/AuthorTag';
import { showUndo } from '../stores/undoStore';
import { PrayerTopic } from '../types';
import { isPrayerTopicArchived } from '../services/prayerService';
import { nouvellesOf } from '../services/ensemble';
import { useBulleData } from '../services/bulle';
import { PrieBtn, PrieSigne, SujetSheet, TempsDePriere, VersetCard } from '../components/Priere';
import { durationBetween, formatDate, monthLabel } from '../services/time';
import { CONTEXT } from '../theme';

interface PrayerPageProps {
  onCreateMemoryFor?: (topic: PrayerTopic) => void;
}

export const PrayerPage: React.FC<PrayerPageProps> = ({ onCreateMemoryFor }) => {
  const { topics, loading, error, loadTopics, addToPortTopic, addRecognitionTopic, markAnswered, archiveNow, deleteTopic, restoreTopic } =
    usePrayerStore();

  useBulleData();
  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  const enCours = topics.filter((t) => t.category === 'toport');
  const recognition = topics.filter((t) => t.category === 'recognition' && !isPrayerTopicArchived(t));
  const answeredAll = topics.filter((t) => t.category === 'recognition');

  const [newTitle, setNewTitle] = useState('');
  const [category, setCategory] = useState<'toport' | 'recognition'>('toport');
  const [showAdd, setShowAdd] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [praying, setPraying] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = topics.find((t) => t.id === openId);

  const handleAdd = async () => {
    if (!newTitle.trim()) return;
    if (category === 'toport') await addToPortTopic(newTitle.trim());
    else await addRecognitionTopic(newTitle.trim());
    setNewTitle('');
    setShowAdd(false);
  };

  const answer = async (topic: PrayerTopic) => {
    await markAnswered(topic.id);
    showUndo('Exaucé, rangé dans la reconnaissance.', () => restoreTopic(topic));
  };
  const archive = async (topic: PrayerTopic) => {
    await archiveNow(topic.id);
    showUndo("Rangé dans l'historique.", () => restoreTopic(topic));
  };
  const remove = async (topic: PrayerTopic) => {
    await deleteTopic(topic.id);
    showUndo('Sujet supprimé.', () => restoreTopic(topic));
  };

  return (
    <div className="stack page">
      {error && <ErrorBanner message={error} />}

      <VersetCard />

      {enCours.length + recognition.length > 0 && (
        <button className="big-action" style={{ background: CONTEXT.priere }} onClick={() => setPraying(true)}>
          <span className="big-action-title">Un temps de prière</span>
          <span className="big-action-sub">Une parole, vos mercis, vos sujets. À deux ou de ton côté.</span>
        </button>
      )}

      {showAdd ? (
        <Card style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="segmented">
            <button className={category === 'toport' ? 'on' : ''} onClick={() => setCategory('toport')}>À porter</button>
            <button className={category === 'recognition' ? 'on' : ''} onClick={() => setCategory('recognition')}>Un merci</button>
          </div>
          <input
            className="field"
            type="text"
            placeholder={category === 'toport' ? 'Pour quoi voulez-vous prier ?' : 'Pour quoi dites-vous merci ?'}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            autoFocus
          />
          <div className="row">
            <Button variant="secondary" full onClick={() => setShowAdd(false)}>Annuler</Button>
            <Button full onClick={handleAdd} style={{ background: CONTEXT.priere, color: 'var(--on-tone)' }}>Ajouter</Button>
          </div>
        </Card>
      ) : (
        <button className="add-line" onClick={() => setShowAdd(true)}>
          <Plus size={18} /> Ajouter un sujet
        </button>
      )}

      {loading && topics.length === 0 ? (
        <Spinner />
      ) : (
        <>
          {enCours.length > 0 && (
            <section className="stack-sm">
              <h2 className="section-title">Entre ses mains</h2>
              {enCours.map((topic) => (
                <SwipeRow key={topic.id} onSwipeRight={() => answer(topic)} rightLabel="Exaucé" rightColor={CONTEXT.priere} onSwipeLeft={() => setOpenId(topic.id)} leftLabel="Ouvrir">
                  <div className="item">
                    <button className="check" style={{ borderColor: CONTEXT.priere }} onClick={() => answer(topic)} aria-label="Marquer comme exaucé" />
                    <div className="item-body" role="button" tabIndex={0} onClick={() => setOpenId(topic.id)} onKeyDown={(e) => e.key === 'Enter' && setOpenId(topic.id)}>
                      <p className="item-title">{topic.title}</p>
                      <p className="item-meta">
                        Porté depuis {durationBetween(topic.created_at, new Date().toISOString())}
                        <AuthorTag author={topic.author} inline />
                      </p>
                      {nouvellesOf(topic.id)[0] && <p className="item-meta"><MessageSquareText size={12} /> {nouvellesOf(topic.id)[0].t}</p>}
                      <PrieSigne topic={topic} />
                    </div>
                    <PrieBtn topic={topic} />
                  </div>
                </SwipeRow>
              ))}
            </section>
          )}

          {recognition.length > 0 && (
            <section className="stack-sm">
              <h2 className="section-title">Reconnaissance</h2>
              {recognition.map((topic) => (
                <SwipeRow key={topic.id} onSwipeRight={() => archive(topic)} rightLabel="Ranger" rightColor={CONTEXT.libre} onSwipeLeft={() => setOpenId(topic.id)} leftLabel="Ouvrir">
                  <div className="item">
                    <span className="check done" style={{ background: CONTEXT.priere, borderColor: CONTEXT.priere }}><Check size={13} /></span>
                    <div className="item-body" role="button" tabIndex={0} onClick={() => setOpenId(topic.id)} onKeyDown={(e) => e.key === 'Enter' && setOpenId(topic.id)}>
                      <p className="item-title">{topic.title}</p>
                      <p className="item-meta">
                        {topic.answered_at ? `Exaucé le ${formatDate(topic.answered_at, false)}` : 'Merci'}
                        {topic.answered_at && topic.created_at < topic.answered_at && `, après ${durationBetween(topic.created_at, topic.answered_at)}`}
                      </p>
                      {onCreateMemoryFor && (
                        <button className="link-btn" style={{ color: CONTEXT.priere, padding: '4px 0', textAlign: 'left' }} onClick={(e) => { e.stopPropagation(); onCreateMemoryFor(topic); }}>
                          + Garder un instant
                        </button>
                      )}
                    </div>
                  </div>
                </SwipeRow>
              ))}
            </section>
          )}

          {topics.length === 0 && (
            <p className="empty">Déposez ici ce que vous portez ensemble. Cochez un sujet quand la prière est exaucée.</p>
          )}
        </>
      )}

      {answeredAll.length > 0 && (
        <button className="add-line quiet" onClick={() => setShowHistory(true)}>
          <BookHeart size={18} /> Journal de reconnaissance ({answeredAll.length})
        </button>
      )}

      {opened && <SujetSheet key={opened.id} topic={opened} onClose={() => setOpenId(null)} onAnswer={answer} onRemove={remove} onArchive={archive} onKeep={onCreateMemoryFor} />}

      <Modal isOpen={showHistory} onClose={() => setShowHistory(false)} title="Journal de reconnaissance">
        <GratitudeJournal topics={answeredAll} />
      </Modal>

      {praying && <TempsDePriere topics={[...enCours, ...recognition]} onAnswer={answer} onClose={() => setPraying(false)} />}
    </div>
  );
};

// ─── Journal : une frise des prières exaucées ────────────────
const GratitudeJournal: React.FC<{ topics: PrayerTopic[] }> = ({ topics }) => {
  const groups = useMemo(() => {
    const sorted = [...topics].sort((a, b) => (b.answered_at || b.created_at).localeCompare(a.answered_at || a.created_at));
    const map = new Map<string, PrayerTopic[]>();
    sorted.forEach((t) => {
      const key = monthLabel(t.answered_at || t.created_at);
      map.set(key, [...(map.get(key) || []), t]);
    });
    return [...map.entries()];
  }, [topics]);

  return (
    <div className="timeline">
      {groups.map(([month, items]) => (
        <section key={month}>
          <h3 className="timeline-month">{month}</h3>
          {items.map((t) => (
            <div key={t.id} className="timeline-item">
              <span className="timeline-dot" style={{ background: CONTEXT.priere }} />
              <p className="item-title">{t.title}</p>
              <p className="item-meta">
                {t.answered_at ? `Exaucé le ${formatDate(t.answered_at)}` : formatDate(t.created_at)}
                {t.answered_at && t.created_at < t.answered_at ? `, porté pendant ${durationBetween(t.created_at, t.answered_at)}` : ''}
                {t.answered_by ? `. Coché par ${t.answered_by}.` : ''}
              </p>
              {nouvellesOf(t.id).reverse().map((n) => <p key={n.id} className="item-meta">Le {formatDate(n.at, false)} : {n.t}</p>)}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
};
