import { create } from 'zustand';
import { Memory } from '../types';
import {
  getMemories,
  getDrafts,
  getTrashedMemories,
  createMemory,
  updateMemory as updateMemoryRemote,
  trashMemory,
  restoreMemory,
  permanentlyDeleteMemory,
} from '../services/db';

interface MemoryStore {
  memories: Memory[];
  /** Mes brouillons (jamais montrés à l'autre). */
  drafts: Memory[];
  trashed: Memory[];
  loading: boolean;
  error: string | null;
  loadMemories: () => Promise<void>;
  loadTrash: () => Promise<void>;
  setMemories: (memories: Memory[]) => void;
  addMemory: (memory: Omit<Memory, 'id'>) => Promise<Memory | undefined>;
  /** Aperçu local d'une photo en cours d'envoi (non enregistré dans le Sheets). */
  setLocalPhoto: (id: string, url: string | undefined) => void;
  updateMemory: (id: string, memory: Partial<Memory>) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  purgeForever: (id: string) => Promise<void>;
}

export const useMemoryStore = create<MemoryStore>((set, get) => ({
  memories: [],
  drafts: [],
  trashed: [],
  loading: false,
  error: null,

  loadMemories: async () => {
    set({ loading: true, error: null });
    try {
      const [memories, drafts] = await Promise.all([getMemories(), getDrafts()]);
      set({ memories, drafts, loading: false });
    } catch (e: any) {
      set({ error: e.message || 'Erreur de chargement', loading: false });
    }
  },

  loadTrash: async () => {
    try {
      // La purge après 30 jours est faite chaque nuit par l'Apps Script.
      const trashed = await getTrashedMemories();
      set({ trashed });
    } catch {
      /* silencieux */
    }
  },

  setMemories: (memories) => set({ memories }),

  addMemory: async (memory) => {
    const tempId = `temp_${Date.now()}`;
    const optimisticMemory = { ...memory, id: tempId } as Memory;
    const key = memory.draft ? 'drafts' : 'memories';
    set((state) => ({ [key]: [optimisticMemory, ...state[key]] }) as Partial<MemoryStore>);
    try {
      const saved = await createMemory(memory);
      set((state) => ({
        [key]: state[key].map((m) => (m.id === tempId ? saved : m)),
      }) as Partial<MemoryStore>);
      return saved;
    } catch (e: any) {
      set((state) => ({
        [key]: state[key].filter((m) => m.id !== tempId),
        error: e.message || "Erreur lors de l'enregistrement",
      }));
      throw e;
    }
  },

  setLocalPhoto: (id, url) =>
    set((state) => ({ memories: state.memories.map((m) => (m.id === id ? { ...m, photo_url: url } : m)) })),

  updateMemory: async (id, memory) => {
    const { memories: previous, drafts: previousDrafts } = get();
    // Un brouillon publié passe dans les instants (et inversement).
    const all = [...previous, ...previousDrafts].map((m) => (m.id === id ? { ...m, ...memory } : m));
    const changed = all.find((m) => m.id === id);
    set({
      memories: (changed && !changed.draft && previousDrafts.some((m) => m.id === id) ? [changed, ...all.filter((m) => !m.draft && m.id !== id)] : all.filter((m) => !m.draft)),
      drafts: all.filter((m) => m.draft),
    });
    try {
      await updateMemoryRemote(id, memory);
    } catch (e: any) {
      set({ memories: previous, drafts: previousDrafts, error: e.message || 'Erreur lors de la mise à jour' });
      throw e;
    }
  },

  // Suppression = passage en corbeille (30 jours), jamais immédiate.
  deleteMemory: async (id) => {
    const { memories: previous, drafts: previousDrafts } = get();
    const item = [...previous, ...previousDrafts].find((m) => m.id === id);
    set((state) => ({ memories: state.memories.filter((m) => m.id !== id), drafts: state.drafts.filter((m) => m.id !== id) }));
    try {
      const trashedItem = await trashMemory(id);
      if (item) set((state) => ({ trashed: [trashedItem, ...state.trashed] }));
    } catch (e: any) {
      set({ memories: previous, drafts: previousDrafts, error: e.message || 'Erreur lors de la suppression' });
      throw e;
    }
  },

  restore: async (id) => {
    const previous = get().trashed;
    set((state) => ({ trashed: state.trashed.filter((m) => m.id !== id) }));
    try {
      const restored = await restoreMemory(id);
      set((state) => (restored.draft ? { drafts: [restored, ...state.drafts] } : { memories: [restored, ...state.memories] }));
    } catch {
      set({ trashed: previous });
    }
  },

  purgeForever: async (id) => {
    const previous = get().trashed;
    set((state) => ({ trashed: state.trashed.filter((m) => m.id !== id) }));
    try {
      await permanentlyDeleteMemory(id);
    } catch {
      set({ trashed: previous });
    }
  },
}));
