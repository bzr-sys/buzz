<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import type { Notification } from "@bzr/bazaar";

import { useNotificationsStore } from "@/stores/notifications";
import EmptyState from "@/components/EmptyState.vue";
import RelativeTime from "@/components/RelativeTime.vue";

const store = useNotificationsStore();
const router = useRouter();

// New since the list was last opened: highlighted while it stays open
const fresh = ref(new Set<string>());
function readAll() {
  for (const n of store.sorted) if (!n.hidden) fresh.value.add(n.id);
  store.markRead().catch(console.error);
}
onMounted(readAll);
// Arriving while the list is open: seen
const stop = watch(
  () => store.unread,
  (count) => count > 0 && readAll(),
);
onUnmounted(stop);

function open(n: Notification) {
  // Paths look like "/#/u/alice": the router uses the hash
  const route = n.path?.split("#")[1];
  if (route) router.push(route);
  else if (n.path) location.assign(n.path);
}
</script>

<template>
  <div class="flex flex-col gap-3.5 px-3 py-4 md:px-0 md:py-7">
    <div class="flex items-center justify-between gap-3">
      <h1 class="text-2xl font-extrabold tracking-tight">Notifications</h1>
      <button
        v-if="store.sorted.length"
        type="button"
        class="min-h-10 shrink-0 rounded-full border border-line-strong bg-surface px-4 text-sm font-bold hover:bg-subtle"
        @click="store.clear()"
      >
        Clear all
      </button>
    </div>

    <EmptyState v-if="!store.sorted.length" title="Nothing new">
      New posts of people you follow show up here.
    </EmptyState>

    <ul class="flex flex-col gap-3">
      <li v-for="n in store.sorted" :key="n.id">
        <button
          type="button"
          class="flex w-full flex-col gap-1 rounded-2xl border bg-surface px-4 py-3.5 text-left hover:bg-subtle"
          :class="fresh.has(n.id) ? 'border-honey' : 'border-line'"
          @click="open(n)"
        >
          <span class="text-[15px] leading-snug break-words">
            <strong class="font-extrabold">{{
              store.names[n.senderId] || "Someone"
            }}</strong>: {{ n.message }}
          </span>
          <RelativeTime :ts="n.ts" class="text-[13px] text-muted" />
        </button>
      </li>
    </ul>
  </div>
</template>
