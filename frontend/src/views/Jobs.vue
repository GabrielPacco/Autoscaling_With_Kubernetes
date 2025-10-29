<script setup lang="ts">
import { onMounted, ref } from "vue";
import { listJobs } from "../api";

const jobs = ref<any[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    jobs.value = await listJobs();
  } catch (e: any) {
    error.value = e.message ?? String(e);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <main style="padding:24px; font-family: system-ui;">
    <h2>Jobs</h2>
    <p v-if="loading">Cargando…</p>
    <p v-if="error" style="color:#b00">{{ error }}</p>

    <table v-if="jobs.length" border="1" cellspacing="0" cellpadding="6">
      <thead>
        <tr><th>ID</th><th>Status</th><th>Tipo</th><th>Media ID</th></tr>
      </thead>
      <tbody>
        <tr v-for="j in jobs" :key="j.id">
          <td>{{ j.id }}</td>
          <td>{{ j.status }}</td>
          <td>{{ j.type }}</td>
          <td>{{ j.media_id }}</td>
        </tr>
      </tbody>
    </table>

    <p v-else>No hay jobs aún.</p>
  </main>
</template>
