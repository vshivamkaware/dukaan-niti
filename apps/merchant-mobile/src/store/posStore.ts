import { create } from 'zustand';
import type { PaymentMethod, Product } from '@dukaan-niti/domain';

export interface MobileCartItem {
  product: Product;
  quantity: number;
}

interface PosStoreState {
  cart: MobileCartItem[];
  selectedCustomerId: string;
  discountInr: string;
  method: PaymentMethod;
  addItem: (product: Product) => void;
  decrementItem: (productId: string) => void;
  setSelectedCustomerId: (customerId: string) => void;
  setDiscountInr: (val: string) => void;
  setMethod: (method: PaymentMethod) => void;
  clearCart: () => void;
}

export const usePosStore = create<PosStoreState>((set) => ({
  cart: [],
  selectedCustomerId: '',
  discountInr: '0',
  method: 'cash',

  addItem: (product) =>
    set((state) => {
      const found = state.cart.find((i) => i.product.id === product.id);
      if (found) {
        return {
          cart: state.cart.map((i) =>
            i.product.id === product.id
              ? { ...i, quantity: Number((i.quantity + 1).toFixed(3)) }
              : i,
          ),
        };
      }
      return { cart: [...state.cart, { product, quantity: 1 }] };
    }),

  decrementItem: (productId) =>
    set((state) => ({
      cart: state.cart
        .map((i) =>
          i.product.id === productId ? { ...i, quantity: Number((i.quantity - 1).toFixed(3)) } : i,
        )
        .filter((i) => i.quantity > 0),
    })),

  setSelectedCustomerId: (selectedCustomerId) => set({ selectedCustomerId }),
  setDiscountInr: (discountInr) => set({ discountInr }),
  setMethod: (method) => set({ method }),
  clearCart: () => set({ cart: [], discountInr: '0', selectedCustomerId: '' }),
}));
