<template>
  <v-app-bar color="primary" dark>
    <v-app-bar-title>Media Jobs</v-app-bar-title>
    <v-spacer></v-spacer>
    <v-btn :to="{ name: 'Media' }" text>Media</v-btn>
    <v-btn :to="{ name: 'Jobs' }" text>Jobs</v-btn>
    <v-btn @click="logout" text>Logout</v-btn>
  </v-app-bar>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { store } from '../store'

const router = useRouter()

function logout() {
  store.clearToken()
  router.push({ name: 'Login' })
}
</script>
