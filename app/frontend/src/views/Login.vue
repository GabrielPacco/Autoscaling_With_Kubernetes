<template>
  <v-container class="fill-height" fluid>
    <v-row align="center" justify="center">
      <v-col cols="12" sm="8" md="4">
        <v-card>
          <v-card-title class="text-h5">
            {{ isRegister ? 'Register' : 'Login' }}
          </v-card-title>
          <v-card-text>
            <v-form @submit.prevent="handleSubmit">
              <v-text-field
                v-model="email"
                label="Email"
                type="email"
                required
                :error-messages="errorMessage"
              ></v-text-field>
              <v-text-field
                v-model="password"
                label="Password"
                type="password"
                required
                :error-messages="errorMessage"
              ></v-text-field>
              <v-btn
                type="submit"
                color="primary"
                block
                :loading="loading"
                class="mt-4"
              >
                {{ isRegister ? 'Register' : 'Login' }}
              </v-btn>
            </v-form>
          </v-card-text>
          <v-card-actions>
            <v-btn
              text
              @click="toggleMode"
            >
              {{ isRegister ? 'Already have an account? Login' : 'Need an account? Register' }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { store } from '../store'

const router = useRouter()

const email = ref('')
const password = ref('')
const isRegister = ref(false)
const loading = ref(false)
const errorMessage = ref('')

function toggleMode() {
  isRegister.value = !isRegister.value
  errorMessage.value = ''
}

async function handleSubmit() {
  loading.value = true
  errorMessage.value = ''

  try {
    if (isRegister.value) {
      await api.register(email.value, password.value)
      // Auto-login after registration
      const response = await api.login(email.value, password.value)
      store.setToken(response.access_token)
      router.push({ name: 'Media' })
    } else {
      const response = await api.login(email.value, password.value)
      store.setToken(response.access_token)
      router.push({ name: 'Media' })
    }
  } catch (error: any) {
    errorMessage.value = error.message || 'Authentication failed'
  } finally {
    loading.value = false
  }
}
</script>
