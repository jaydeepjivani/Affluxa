import {
  getWhatsAppMemoryStore,
  resetWhatsAppMemoryStore,
  type WhatsAppMemoryStore,
} from '@affluxa/shared';

export function getWhatsAppRuntimeStore(): WhatsAppMemoryStore {
  return getWhatsAppMemoryStore();
}

export function resetWhatsAppRuntimeStore(
  store?: WhatsAppMemoryStore,
): WhatsAppMemoryStore {
  return resetWhatsAppMemoryStore(store);
}
