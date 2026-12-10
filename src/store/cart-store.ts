import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { addItem, setQuantity, type CartItem } from "@/lib/cart";

type State = {
  items: CartItem[];
  isOpen: boolean;
  add: (item: Omit<CartItem, "quantity" | "key">, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
  open: () => void;
  close: () => void;
};

export const useCart = create<State>()(
  persist(
    (set) => ({
      items: [],
      isOpen: false,
      add: (item, qty = 1) => set((s) => ({ items: addItem(s.items, item, qty), isOpen: true })),
      setQty: (key, qty) => set((s) => ({ items: setQuantity(s.items, key, qty) })),
      clear: () => set({ items: [] }),
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false }),
    }),
    {
      name: "aborigen-cart-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ items: s.items }),
      skipHydration: true, // lo rehidrata <CartDrawer /> en el cliente; evita errores de hidratación
    },
  ),
);
