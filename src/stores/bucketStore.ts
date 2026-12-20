import { upsert, type Row } from '../services/api';
import { create } from 'zustand';
import { BucketItem } from '../types';
import { getBucketItems, createBucketItem, toggleBucketItemComplete, updateBucketItemTitle, deleteBucketItem } from '../services/envieService';

interface BucketStore {
  items: BucketItem[];
  loading: boolean;
  error: string | null;
  loadItems: () => Promise<void>;
  setItems: (items: BucketItem[]) => void;
  addItem: (title: string, timing: 'ce_soir' | 'plus_tard', due_date?: string | null) => Promise<void>;
  toggleComplete: (id: string) => Promise<void>;
  updateTitle: (id: string, title: string, due_date?: string | null) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  /** Remet une envie dans l'état exact d'une copie (pour « Annuler »). */
  restoreItem: (item: BucketItem) => void;
}

export const useBucketStore = create<BucketStore>((set, get) => ({
  items: [],
  loading: false,
  error: null,

  loadItems: async () => {
    set({ loading: true, error: null });
    try {
      const items = await getBucketItems();
      set({ items, loading: false });
    } catch (e: any) {
      set({ error: e.message || 'Erreur de chargement', loading: false });
    }
  },

  setItems: (items) => set({ items }),

  addItem: async (title, timing, due_date) => {
    try {
      const saved = await createBucketItem(title, timing, due_date);
      set((state) => ({ items: [saved, ...state.items] }));
    } catch (e: any) {
      set({ error: e.message || "Erreur lors de l'ajout" });
      throw e;
    }
  },

  toggleComplete: async (id) => {
    const item = get().items.find((i) => i.id === id);
    if (!item) return;
    const previous = get().items;
    set((state) => ({
      items: state.items.map((i) => (i.id === id ? { ...i, completed: !i.completed } : i)),
    }));
    try {
      const saved = await toggleBucketItemComplete(item);
      set((state) => ({ items: state.items.map((i) => (i.id === id ? saved : i)) }));
    } catch (e: any) {
      set({ items: previous, error: e.message || 'Erreur lors de la mise à jour' });
      throw e;
    }
  },

  updateTitle: async (id, title, due_date) => {
    const previous = get().items;
    set((state) => ({ items: state.items.map((i) => (i.id === id ? { ...i, title, ...(due_date !== undefined ? { due_date: due_date || null } : {}) } : i)) }));
    try {
      const saved = await updateBucketItemTitle(id, title, due_date);
      set((state) => ({ items: state.items.map((i) => (i.id === id ? saved : i)) }));
    } catch (e: any) {
      set({ items: previous, error: e.message || 'Erreur lors de la modification' });
      throw e;
    }
  },

  deleteItem: async (id) => {
    const previous = get().items;
    set((state) => ({ items: state.items.filter((i) => i.id !== id) }));
    try {
      await deleteBucketItem(id);
    } catch (e: any) {
      set({ items: previous, error: e.message || 'Erreur lors de la suppression' });
      throw e;
    }
  },

  restoreItem: (item) => {
    upsert('bucket_items', item as unknown as Row);
    set((state) => ({
      items: state.items.some((i) => i.id === item.id)
        ? state.items.map((i) => (i.id === item.id ? item : i))
        : [item, ...state.items],
    }));
  },
}));
