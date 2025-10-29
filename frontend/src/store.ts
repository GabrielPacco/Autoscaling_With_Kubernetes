import { reactive, computed } from "vue";

const state = reactive({ token: localStorage.getItem("token") });

export const useStore = () => {
  const isAuthed = computed(() => !!state.token);
  function saveToken(t: string) { state.token = t; localStorage.setItem("token", t); }
  function logout() { state.token = null as any; localStorage.removeItem("token"); }
  return { state, isAuthed, saveToken, logout };
};
