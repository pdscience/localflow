import { defineStore } from "pinia";
import { ref } from "vue";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/utils/supabase";
import type { AccessRole } from "@/utils/roles";

export const useAuthStore = defineStore("auth", () => {
  const user = ref<User | null>(null);
  const loading = ref(true);
  const error = ref("");
  const role = ref<AccessRole>("none");
  const portalClientId = ref<string | null>(null);
  // Authoritative source: the client_access.must_change_password column only.
  // user_metadata is user-editable, so it is deliberately not consulted here;
  // clearing the column after a password change is a server-side mechanism
  // (Task 6). A successful local updatePassword clears this local flag.
  const mustChangePassword = ref(false);

  let accessInFlight: { userId: string; promise: Promise<AccessRole> } | null = null;

  const resetAccess = () => {
    role.value = "none";
    portalClientId.value = null;
    mustChangePassword.value = false;
  };

  // Access state belongs to the previous identity: whenever the user id
  // changes, drop it synchronously. Otherwise the new user would be paired
  // with the predecessor's role (e.g. "manager") until their own resolution
  // finishes, and App.vue's watch would bootstrap the manager store for them.
  const setUser = (nextUser: User | null) => {
    if (nextUser?.id !== user.value?.id) resetAccess();
    user.value = nextUser;
  };

  const resolveAccess = (): Promise<AccessRole> => {
    const currentUser = user.value;
    if (!currentUser) {
      resetAccess();
      return Promise.resolve("none");
    }
    // Share one in-flight resolution per user: init(), signIn() and the auth
    // state listener can all ask at once (e.g. INITIAL_SESSION right after
    // subscribing) and every awaiter must observe the finished role.
    if (accessInFlight?.userId === currentUser.id) return accessInFlight.promise;
    const userId = currentUser.id;
    const promise = (async (): Promise<AccessRole> => {
      try {
        const { data: access } = await supabase
          .from("client_access")
          .select("client_id, must_change_password, active")
          .eq("user_id", userId)
          .maybeSingle();

        if (user.value?.id !== userId) return role.value;

        if (access?.active) {
          role.value = "client";
          portalClientId.value = access.client_id;
          mustChangePassword.value = !!access.must_change_password;
          return "client";
        }

        // Manager ownership: a settings row, or any client/plan owned by the user.
        // clients/plans can match many rows, hence limit(1) instead of maybeSingle.
        const [settingsResult, clientsResult, plansResult] = await Promise.all([
          supabase.from("settings").select("user_id").eq("user_id", userId).maybeSingle(),
          supabase.from("clients").select("user_id").eq("user_id", userId).limit(1),
          supabase.from("plans").select("user_id").eq("user_id", userId).limit(1),
        ]);

        if (user.value?.id !== userId) return role.value;

        const isManager =
          !!settingsResult.data || (clientsResult.data?.length ?? 0) > 0 || (plansResult.data?.length ?? 0) > 0;
        role.value = isManager ? "manager" : "none";
        portalClientId.value = null;
        mustChangePassword.value = false;
        return role.value;
      } catch {
        // Fail closed: an unresolved user gets no role rather than the manager shell.
        if (user.value?.id === userId) resetAccess();
        return "none";
      }
    })();
    accessInFlight = { userId, promise };
    void promise.finally(() => {
      if (accessInFlight?.promise === promise) accessInFlight = null;
    });
    return promise;
  };

  let initPromise: Promise<void> | null = null;
  const init = () => {
    if (!initPromise) {
      initPromise = (async () => {
        const { data } = await supabase.auth.getUser();
        setUser(data.user);
        supabase.auth.onAuthStateChange((event, session) => {
          setUser(session?.user ?? null);
          if (!user.value) {
            resetAccess();
          } else if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "PASSWORD_RECOVERY") {
            // USER_UPDATED / TOKEN_REFRESHED keep the role already resolved;
            // re-resolving after updatePassword would resurrect the local
            // must-change flag that updatePassword just cleared (until the
            // server-side clearing mechanism of Task 6 lands).
            void resolveAccess();
          }
        });
        if (user.value) {
          await resolveAccess();
        } else {
          resetAccess();
        }
        loading.value = false;
      })();
    }
    return initPromise;
  };

  const signIn = async (email: string, password: string) => {
    error.value = "";
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password });
    if (authError) {
      error.value = "E-mail ou senha incorretos.";
      return false;
    }
    setUser(data.user);
    if (user.value) await resolveAccess();
    return true;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    user.value = null;
    resetAccess();
  };

  const requestPasswordReset = async (email: string) => {
    error.value = "";
    const redirectTo =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin + "/reset-password"
        : undefined;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email,
      redirectTo ? { redirectTo } : undefined,
    );
    if (resetError) {
      error.value = "Não foi possível enviar o e-mail de redefinição.";
      return false;
    }
    return true;
  };

  const updatePassword = async (password: string) => {
    error.value = "";
    const { data, error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      error.value = "Não foi possível trocar a senha.";
      return false;
    }
    if (data.user) setUser(data.user);
    mustChangePassword.value = false;
    return true;
  };

  return {
    user,
    loading,
    error,
    role,
    portalClientId,
    mustChangePassword,
    init,
    signIn,
    signOut,
    resolveAccess,
    requestPasswordReset,
    updatePassword,
  };
});
