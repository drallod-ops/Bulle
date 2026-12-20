import React, { useMemo } from 'react';
import { useAlbum, photosByDay, albumPhotoUrl } from '../services/album';
import type { Souvenir } from '../services/api';
import { formatDate } from '../services/time';

/**
 * Choix des photos de l'album TS pour un jour donné.
 * Les photos restent dans Immich : on ne garde que leurs identifiants.
 * Ne s'affiche pas du tout là où l'album n'existe pas (version de test).
 */
export const ImmichPicker: React.FC<{ day: string; selected: string[]; onChange: (ids: string[], city?: string) => void }> = ({ day, selected, onChange }) => {
  const album = useAlbum();
  const byDay = useMemo(() => (Array.isArray(album) ? photosByDay(album) : new Map<string, Souvenir[]>()), [album]);

  if (album === 'indisponible') return null;
  if (album === null) return <p className="muted small">Chargement de l'album TS…</p>;

  const photos = (byDay.get(day) || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  // Les photos déjà choisies mais prises un autre jour restent visibles.
  const others = selected.filter((id) => !photos.some((p) => p.id === id));
  // Le lieu est suggéré d'après les photos choisies (le plus fréquent), si aucun lieu n'est saisi.
  const cityOf = (ids: string[]) => {
    const count = new Map<string, number>();
    for (const id of ids) {
      const c = (album as Souvenir[]).find((p) => p.id === id)?.city;
      if (c) count.set(c, (count.get(c) || 0) + 1);
    }
    return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    onChange(next, cityOf(next));
  };

  return (
    <div className="stack-sm">
      <label className="muted small" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>Photos de l'album TS{day ? ` du ${formatDate(day, false)}` : ''}</span>
        {selected.length > 0 && <span>{selected.length} choisie{selected.length > 1 ? 's' : ''}</span>}
      </label>
      {photos.length === 0 && others.length === 0 ? (
        <p className="muted small">Aucune photo de ce jour dans l'album. Change la date pour en voir d'autres.</p>
      ) : (
        // Vignettes compactes : 5 par ligne, et la grille défile si la journée a beaucoup de photos.
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4, maxHeight: 216, overflowY: 'auto', borderRadius: 8 }}>
          {[...others, ...photos.map((p) => p.id)].map((id) => {
            const i = selected.indexOf(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => toggle(id)}
                aria-pressed={i >= 0}
                aria-label={i >= 0 ? `Photo choisie, numéro ${i + 1}` : 'Choisir cette photo'}
                style={{
                  position: 'relative', aspectRatio: '1 / 1', padding: 0, border: 'none', borderRadius: 8, overflow: 'hidden', cursor: 'pointer',
                  background: 'var(--paper2)', outline: i >= 0 ? '3px solid var(--accent)' : 'none', outlineOffset: -3,
                }}
              >
                <img src={`${albumPhotoUrl(id)}?size=thumbnail`} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: i >= 0 ? 1 : 0.85 }} />
                {i >= 0 && (
                  <span style={{
                    position: 'absolute', top: 3, right: 3, width: 18, height: 18, borderRadius: '50%', background: 'var(--accent)', color: 'var(--accent-ink)',
                    fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {i + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
