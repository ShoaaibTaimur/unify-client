"use client";

import { useEffect } from "react";
import { configureStore, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { Provider, useDispatch, useSelector } from "react-redux";
import { API_URL, authClient, AuthClientError } from "@/lib/auth-client";
import type { AuthFailure, AuthState, UseAuthReturn, User } from "@/types/auth";
import { LIVE_UPDATE_CLIENT_ID, serverApi } from "./api";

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

    function verifyVisibleSession() {
      const verifiedAt = applicationState.getState().authentication.lastVerifiedAt;
      const expired = !verifiedAt || Date.now() - verifiedAt > 5 * 60_000;
      if (document.visibilityState === "visible" && expired) {
        void verifySession(applicationState.dispatch);
      }
    }
    document.addEventListener("visibilitychange", verifyVisibleSession);

    let updates: EventSource | null = null;
    let lastEventId = "";
    let needsResync = false;
    let reconnectDelay = 3_000;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const resyncAll = () =>
      applicationState.dispatch(
        serverApi.util.invalidateTags(["Activity", "Organization", "User", "Dashboard"])
      );

    function connectUpdates() {
      if (!API_URL || stopped) return;
      const params = new URLSearchParams({ clientId: LIVE_UPDATE_CLIENT_ID });
      if (lastEventId) params.set("lastEventId", lastEventId);
      const source = new EventSource(`${API_URL}/api/events?${params}`, { withCredentials: true });
      updates = source;

      const remember = (message: Event) => {
        const id = (message as MessageEvent).lastEventId;
        if (id) lastEventId = id;
      };

      source.addEventListener("ready", (message) => {
        remember(message);
        reconnectDelay = 3_000;
        if (needsResync) {
          needsResync = false;
          resyncAll();
        }
      });
      source.addEventListener("resync", (message) => {
        remember(message);
        resyncAll();
      });
      source.onerror = () => {
        if (source.readyState !== EventSource.CLOSED) return;
        source.close();
        if (!lastEventId) needsResync = true;
        reconnectTimer = setTimeout(connectUpdates, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, 60_000);
      };
      source.addEventListener("changed", (message) => {
        remember(message);
        try {
          const resource = JSON.parse((message as MessageEvent<string>).data).resource;
          if (resource === "activity") {
            applicationState.dispatch(serverApi.util.invalidateTags(["Activity", "Dashboard"]));
          } else if (resource === "organization") {
            applicationState.dispatch(
              serverApi.util.invalidateTags(["Organization", "Dashboard", "User"])
            );
          } else if (resource === "user") {
            applicationState.dispatch(serverApi.util.invalidateTags(["User", "Dashboard"]));
          }
        } catch {
          // Ignore malformed server notifications.
        }
      });
    }

    connectUpdates();

    return () => {
      stopped = true;
      clearTimeout(reconnectTimer);
      stopAuthenticationSync();
      document.removeEventListener("visibilitychange", verifyVisibleSession);
      updates?.close();
    };
  }, []);

  return <Provider store={applicationState}>{children}</Provider>;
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
