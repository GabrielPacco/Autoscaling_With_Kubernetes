import { ref, computed } from 'vue'

const token = ref<string | null>(localStorage.getItem('token'))

export const store = {
  token,
  isAuthenticated: computed(() => !!token.value),

  setToken(newToken: string) {
    token.value = newToken
    localStorage.setItem('token', newToken)
  },

  clearToken() {
    token.value = null
    localStorage.removeItem('token')
  },
}
