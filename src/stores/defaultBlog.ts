import { ref, computed } from "vue";
import { defineStore } from "pinia";

import { bzr } from "@/bazaar";
import {
  PermissionType,
  GranteeType,
  OrderByType,
  arrayMirrorSubscribeListener,
  isUserDoesNotExistError,
  BazaarError,
  ErrorTypes,
  type BazaarContext,
  type Doc,
  type User,
} from "@bzr/bazaar";
import type { Post } from "@/types";
import { toDate } from "@/utils/time";
import { useAuthStore } from "./auth";

export const DEFAULT_BLOG_COLLECTION_NAME = "default_blog";
// Who follows you, so a new post can notify them. A doc's id is the follower's
// user id; each follower adds and removes only their own.
export const FOLLOWERS_COLLECTION_NAME = "followers";

export function newestFirst<T extends Pick<Post, "ts">>(a: T, b: T) {
  return toDate(b.ts).getTime() - toDate(a.ts).getTime();
}

/** Result of reading someone else's posts. */
export type BlogResult =
  | { status: "ok"; posts: Post[] }
  | { status: "not-on-buzz" }
  | { status: "not-found" }
  | { status: "error" };

export const useDefaultBlogStore = defineStore("defaultBlog", () => {
  // Your own public posts
  const defaultBlog = ref([] as Post[]);
  const sortedDefaultBlog = computed(() =>
    defaultBlog.value.slice().sort(newestFirst),
  );

  const defaultBlogC = bzr.collection<Post>(DEFAULT_BLOG_COLLECTION_NAME, {
    onCreate: async () => {
      await bzr.permissions.create({
        collectionName: DEFAULT_BLOG_COLLECTION_NAME,
        granteeType: GranteeType.ANY,
        types: [PermissionType.READ],
      });
    },
  });
  let defaultBlogU = undefined as (() => Promise<string>) | undefined;

  const followersC = bzr.collection<Doc>(FOLLOWERS_COLLECTION_NAME, {
    onCreate: async () => {
      await bzr.permissions.create({
        collectionName: FOLLOWERS_COLLECTION_NAME,
        granteeType: GranteeType.ANY,
        types: [
          PermissionType.READ,
          PermissionType.INSERT,
          PermissionType.DELETE,
        ],
        filter: { id: "$user" },
      });
    },
  });

  async function sync(): Promise<void> {
    // Creates the followers collection, so people can sign up for your posts
    await followersC
      .getAll({ id: "" })
      .catch((err) => console.log("Cannot set up followers:", err));
    if (!defaultBlogU) {
      defaultBlog.value = [];
      defaultBlogU = await defaultBlogC.subscribeAll(
        {},
        arrayMirrorSubscribeListener(defaultBlog.value),
      );
    }
  }

  /** Notifies everyone who follows you; their devices show it if they turned push on */
  async function notifyFollowers(me: User, text: string) {
    const followers = await followersC.getAll();
    const message = text.length > 250 ? `${text.slice(0, 249)}…` : text;
    // The router uses the hash
    const path = `${import.meta.env.BASE_URL}#/u/${me.handle}`;
    await Promise.allSettled(
      followers
        .filter((f) => f.id !== me.id)
        .map((f) =>
          bzr.notifications.create({ recipientId: f.id, message, path }),
        ),
    );
  }

  /** Posts to your public blog. Returns false if it failed. */
  async function postDefaultBlog(text: string): Promise<boolean> {
    const trimmed = text.trim();
    if (!trimmed) {
      return false;
    }
    try {
      await defaultBlogC.insertOne({ text: trimmed, ts: new Date() });
      notifyFollowers(useAuthStore().user, trimmed).catch((err) =>
        console.log("Cannot notify followers:", err),
      );
      return true;
    } catch (err) {
      console.log("Cannot post to default blog:", err);
      return false;
    }
  }

  /** Reads another user's public posts, newest first. */
  async function getDefaultBlog(userId: string): Promise<BlogResult> {
    let ctx: BazaarContext | undefined;
    try {
      ctx = await bzr.createContext({ ownerId: userId });
      const posts = await ctx
        .collection<Post>(DEFAULT_BLOG_COLLECTION_NAME)
        .getAll({}, { orderBy: { ts: OrderByType.DESC } });
      return { status: "ok", posts };
    } catch (err) {
      if (
        err instanceof BazaarError &&
        err.type === ErrorTypes.DatabaseDoesNotExist
      ) {
        return { status: "not-on-buzz" };
      }
      if (
        err instanceof BazaarError &&
        err.type === ErrorTypes.CollectionDoesNotExist
      ) {
        // Opened Buzz but never posted
        return { status: "ok", posts: [] };
      }
      if (isUserDoesNotExistError(err)) {
        return { status: "not-found" };
      }
      console.log("Cannot read blog:", err);
      return { status: "error" };
    } finally {
      void ctx?.close();
    }
  }

  return {
    // state
    sortedDefaultBlog,

    // actions
    sync,
    postDefaultBlog,
    getDefaultBlog,
  };
});
