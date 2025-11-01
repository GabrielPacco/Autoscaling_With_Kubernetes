<template>
  <v-app>
    <NavBar v-if="isAuthenticated" />
    <v-main>
      <router-view />
    </v-main>
  </v-app>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import NavBar from './components/NavBar.vue'
import { store } from './store'

const isAuthenticated = computed(() => store.isAuthenticated.value)
</script>
