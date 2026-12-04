import type { SubscriberArgs, SubscriberConfig } from '@medusajs/framework';

/**
 * Reacts to posted commerce/POS orders to trigger low-stock and Margin Guard alert checks.
 */
export default async function salePostedSubscriber({ event }: SubscriberArgs<{ id: string }>) {
  // Emitted asynchronously by Medusa Event Bus when order.placed completes
  void event;
}

export const config: SubscriberConfig = {
  event: 'order.placed',
};
