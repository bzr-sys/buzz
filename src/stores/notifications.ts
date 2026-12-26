import { computed, ref } from "vue";
import { defineStore } from "pinia";
import type { Notification } from "@bzr/bazaar";

import { bzr } from "@/bazaar";

/**
 * Buzz notifications (new posts of people you follow), live while Buzz is
 * open. Read = hidden in Bazaar, so it's the same on every device.
 */
export const useNotificationsStore = defineStore("notifications", () => {
  const items = ref([] as Notification[]);
  /** Sender names by ID, looked up once */
  const names = ref({} as Record<string, string>);

  const sorted = computed(() =>
    [...items.value].sort((a, b) => b.ts.localeCompare(a.ts)),
  );
  const unread = computed(() => items.value.filter((n) => !n.hidden).length);

  async function lookUp(id: string) {
    if (id in names.value) return;
    names.value[id] = "";
    try {
      const user = await bzr.social.getUser({ userId: id });
      names.value[id] = user.name || `@${user.handle}`;
    } catch {
      names.value[id] = "Someone";
    }
  }

  function put(n: Notification) {
    items.value = [...items.value.filter((x) => x.id !== n.id), n];
    lookUp(n.senderId);
  }

  async function start() {
    await bzr.notifications.subscribe(
      { includeHidden: true },
      {
        onInitial: put,
        onAdd: put,
        onChange: (_, n) => put(n),
        onDelete: (n) => {
          items.value = items.value.filter((x) => x.id !== n.id);
        },
      },
    );
  }

  async function markRead() {
    const fresh = items.value.filter((n) => !n.hidden);
    for (const n of fresh) n.hidden = true;
    await Promise.allSettled(fresh.map((n) => bzr.notifications.hide(n.id)));
  }

  async function clear() {
    const all = items.value;
    items.value = [];
    await Promise.allSettled(all.map((n) => bzr.notifications.delete(n.id)));
  }

  return { sorted, names, unread, start, markRead, clear };
});
