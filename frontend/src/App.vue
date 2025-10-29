<script setup lang="ts">
import NavBar from "./components/NavBar.vue";
</script>

<template>
  <div class="app">
    <NavBar />
    <main class="page">
      <router-view />
    </main>
  </div>
</template>

<style scoped>
.app {
  min-height: 100vh;
  background: linear-gradient(135deg, #0ea5e9 0%, #6366f1 50%, #22c55e 100%);
}
.page {
  max-width: 980px;
  margin: 32px auto;
  background: rgba(255,255,255,0.92);
  border-radius: 18px;
  padding: 24px 28px;
  box-shadow: 0 10px 30px rgba(0,0,0,0.12);
  backdrop-filter: blur(3px);
  border: 1px solid rgba(255,255,255,0.5);
}
</style>
