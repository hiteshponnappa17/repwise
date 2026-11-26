import { cache } from "react";
import { cookies } from "next/headers";

import { auth } from "@/lib/auth";
import { GYM_COOKIE_NAME } from "@/lib/gym-constants";
import { listGymsForUser } from "@/lib/gym-scope";

export type DashboardGym = { id: string; name: string; address: string | null };

export type DashboardContext = {
  userId: string;
  userName: string;
  gyms: DashboardGym[];
  gymId: string | null;
};

/**
 * Session + account + gym resolution for the dashboard shell and its pages.
 *
 * The layout and the page it renders both need this context. Without memoisation each
 * navigation re-ran the account and gym lookups two or three times (5 extra round trips
 * per page view). `cache()` scopes the result to the current server request only, so the
 * session, tenant and authorisation checks still run on every navigation.
 */
export const getDashboardContext = cache(async (): Promise<DashboardContext | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;

  const [gyms, cookieStore] = await Promise.all([
    listGymsForUser(session.user.id),
    cookies(),
  ]);

  const preferredGymId = cookieStore.get(GYM_COOKIE_NAME)?.value ?? null;
  const gymId =
    preferredGymId && gyms.some((gym) => gym.id === preferredGymId)
      ? preferredGymId
      : (gyms[0]?.id ?? null);

  return { userId: session.user.id, userName: session.user.name ?? "", gyms, gymId };
});
