import React, { createContext, useContext, useState } from 'react';
import type { CartItem, MenuItem } from '../types';

interface CartContextValue {
  items: CartItem[];
  isDrawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addItem: (menu: MenuItem) => void;
  updateQuantity: (menuId: string, nextQty: number) => void;
  removeItem: (menuId: string) => void;
  clearCart: () => void;
  getQuantity: (menuId: string) => number;
  totalItems: number;
  totalAmount: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isDrawerOpen, setDrawerOpen] = useState(false);

  const addItem = (menu: MenuItem) => {
    if (!menu.is_available || menu.stock <= 0) return;
    setItems((prev) => {
      const existing = prev.find((i) => i.menu.id === menu.id);
      if (existing) {
        if (existing.quantity >= menu.stock) return prev;
        return prev.map((i) =>
          i.menu.id === menu.id ? { ...i, menu, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { menu, quantity: 1 }];
    });
  };

  const updateQuantity = (menuId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((i) => i.menu.id !== menuId));
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (i.menu.id !== menuId) return i;
        const clamped = Math.min(nextQty, i.menu.stock);
        return { ...i, quantity: clamped };
      })
    );
  };

  const removeItem = (menuId: string) => {
    setItems((prev) => prev.filter((i) => i.menu.id !== menuId));
  };

  const clearCart = () => {
    setItems([]);
  };

  const getQuantity = (menuId: string) => {
    return items.find((i) => i.menu.id === menuId)?.quantity || 0;
  };

  const totalItems = items.reduce((acc, item) => acc + item.quantity, 0);
  const totalAmount = items.reduce((acc, item) => acc + item.menu.price * item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        isDrawerOpen,
        setDrawerOpen,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        getQuantity,
        totalItems,
        totalAmount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
