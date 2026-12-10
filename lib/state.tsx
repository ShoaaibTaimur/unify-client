"use client";

import { useEffect } from "react";
import { configureStore, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { Provider, useDispatch, useSelector } from "react-redux";
import { API_URL, authClient, AuthClientError } from "@/lib/auth-client";
import type { AuthFailure, AuthState, UseAuthReturn, User } from "@/types/auth";
import { serverApi, setPublicDataVersion } from "./api";
import { ConnectionNotice } from "@/components/layout/ConnectionNotice";

const UPDATE_POLL_INTERVAL_MS = 20_000;
const INITIAL_STALENESS_WINDOW_MS = 60_000;
const RESOURCE_TAGS = {
  activity: ["Activity", "Dashboard"],
  organization: ["Organization", "Dashboard", "User"],
  user: ["User", "Dashboard"],
} as const;
type TrackedResource = keyof typeof RESOURCE_TAGS;
type ApiTag = (typeof RESOURCE_TAGS)[TrackedResource][number];

function isTrackedResource(value: string): value is TrackedResource {
  return Object.hasOwn(RESOURCE_TAGS, value);
}

const initialAuthState: AuthState = {
  user: null,
  status: "idle",
  error: null,
  lastVerifiedAt: null,
};

function getAuthFailure(error: unknown): AuthFailure {
  if (error instanceof AuthClientError) {
    return { message: error.message, kind: error.kind };
  }
  return {
    message: error instanceof Error ? error.message : "Authentication failed",
    kind: "server",
  };
}

const authState = createSlice({
  name: "authentication",
  initialState: initialAuthState,
  reducers: {
    checkingSession(state) {
      if (!state.user) state.status = "checking";
      state.error = null;
    },
    sessionLoaded(state, action: PayloadAction<User | null>) {
      state.user = action.payload;
      state.status = action.payload ? "authenticated" : "anonymous";
      state.error = null;
      state.lastVerifiedAt = Date.now();
    },
    sessionFailed(state, action: PayloadAction<AuthFailure>) {
      state.error = action.payload.message;
      state.status = state.user
        ? "authenticated"
        : action.payload.kind === "validation"
          ? "anonymous"
          : "offline";
    },
    clearSession(state) {
      state.user = null;
      state.status = "anonymous";
      state.error = null;
      state.lastVerifiedAt = Date.now();
    },
  },
});

const { checkingSession, sessionLoaded, sessionFailed, clearSession } = authState.actions;

const applicationState = configureStore({
  reducer: {
    authentication: authState.reducer,
    [serverApi.reducerPath]: serverApi.reducer,
  },
  middleware: (defaults) => defaults().concat(serverApi.middleware),
});
setupListeners(applicationState.dispatch);

const useApplicationDispatch = useDispatch.withTypes<typeof applicationState.dispatch>();
async function verifySession(dispatch: typeof applicationState.dispatch) {
  dispatch(checkingSession());
  try {
    const { user } = await authClient.getSession();
    dispatch(sessionLoaded(user));
  } catch (error) {
    dispatch(sessionFailed(getAuthFailure(error)));
  }
}

export function ApplicationProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    void verifySession(applicationState.dispatch);

    const stopAuthenticationSync = authClient.subscribe((event) => {
      applicationState.dispatch(serverApi.util.resetApiState());
      if (event.type === "signed-out") applicationState.dispatch(clearSession());
      else void verifySession(applicationState.dispatch);
    });

    let stopped = false;
    let checking = false;
    let knownVersions: Partial<Record<TrackedResource, number>> | null = null;
    const startedAt = Date.now();

    async function checkForUpdates() {
      if (!API_URL || stopped || checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const response = await fetch(`${API_URL}/api/events/version`, { credentials: "omit" });
        if (!response.ok) return;
        const body = (await response.json()) as { versions?: Record<string, number> };
        const versions = body.versions ?? {};
        const previous = knownVersions;
        const next: Partial<Record<TrackedResource, number>> = { ...previous };
        const tags = new Set<ApiTag>();
        let newest = 0;
        for (const [resource, version] of Object.entries(versions)) {
          if (!isTrackedResource(resource) || typeof version !== "number") continue;
          newest = Math.max(newest, version);
          const seen = previous ? previous[resource] ?? 0 : startedAt - INITIAL_STALENESS_WINDOW_MS;
          if (version > seen) RESOURCE_TAGS[resource].forEach((tag) => tags.add(tag));
          next[resource] = Math.max(version, previous?.[resource] ?? 0);
        }
        knownVersions = next;
        if (newest) setPublicDataVersion(`e${newest}`);
        if (tags.size && !stopped) {
          applicationState.dispatch(serverApi.util.invalidateTags([...tags]));
        }
      } catch {
        return;
      } finally {
        checking = false;
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      void checkForUpdates();
      const verifiedAt = applicationState.getState().authentication.lastVerifiedAt;
      if (!verifiedAt || Date.now() - verifiedAt > 5 * 60_000) {
        void verifySession(applicationState.dispatch);
      }
    }
    function onOnline() {
      void checkForUpdates();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    const pollTimer = setInterval(() => void checkForUpdates(), UPDATE_POLL_INTERVAL_MS);
    void checkForUpdates();

    return () => {
      stopped = true;
      clearInterval(pollTimer);
      stopAuthenticationSync();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return (
    <Provider store={applicationState}>
      {children}
      <ConnectionNotice />
    </Provider>
  );
}

export function useAuth(): UseAuthReturn {
  const dispatch = useApplicationDispatch();
  const state = useSelector((application: { authentication: AuthState }) => application.authentication);

  async function login(email: string, password: string) {
    try {
      const { user } = await authClient.signIn({ email, password });
      dispatch(sessionLoaded(user));
      dispatch(serverApi.util.resetApiState());
      return user;
    } catch (error) {
      dispatch(sessionFailed(getAuthFailure(error)));
      throw error;
    }
  }

  async function logout() {
    try {
      await authClient.signOut();
      dispatch(clearSession());
      dispatch(serverApi.util.resetApiState());
    } catch (error) {
      dispatch(sessionFailed(getAuthFailure(error)));
      throw error;
    }
  }

  async function changePassword(current: string, next: string) {
    await authClient.changePassword(current, next);
    dispatch(clearSession());
    dispatch(serverApi.util.resetApiState());
  }

  async function refetch() {
    await verifySession(dispatch);
  }

  return {
    user: state.user,
    isPending: state.status === "idle" || state.status === "checking",
    isOffline: state.status === "offline",
    error: state.error,
    login,
    logout,
    changePassword,
    refetch,
  };
}
